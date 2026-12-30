import { isValidMidiNote } from '../engine/keyboard'
import {
  defaultModulationMatrix,
  sanitizeModulationMatrix,
  type ModulationMatrix,
} from '../engine/modulation'
import {
  defaultSynthParameters,
  sanitizeParameters,
  type SynthParameters,
} from '../engine/synthParameters'
import type { FaustEngineId } from '../engine/faust'
import { isFaustVoiceId } from '../engine/faust'
import { loadFaustAsset, type FaustAsset } from './faustAssets'
import type { FaustBlockResult, SynthWorkletMessage } from './synthMessages'
import workletUrl from './synth.worklet.ts?worker&url'

const DEFAULT_VOLUME = 0.65
const SHARED_HEADER_BYTES = 8
const SHARED_BLOCK_FRAMES = 128

export type FaustStatus = 'native' | 'loading' | 'ready' | 'error'

interface PendingBlockRequest {
  resolve: (block: Float32Array) => void
  reject: (error: Error) => void
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/** Main-thread AudioContext and MessagePort bridge for native and Faust DSP. */
export class SynthEngine {
  private context: AudioContext | null = null
  private workletNode: AudioWorkletNode | null = null
  private masterGain: GainNode | null = null
  private analyser: AnalyserNode | null = null
  private recordingDestination: MediaStreamAudioDestinationNode | null = null
  private waveformData: Float32Array | null = null
  private spectrumData: Float32Array | null = null
  private initPromise: Promise<void> | null = null
  private parameters: SynthParameters = { ...defaultSynthParameters }
  private modulationMatrix: ModulationMatrix = sanitizeModulationMatrix(defaultModulationMatrix)
  private volume = DEFAULT_VOLUME
  private selectedFaustVoice: FaustEngineId = 'native'
  private faustStatus: FaustStatus = 'native'
  private faustError: string | null = null
  private faustAsset: FaustAsset | null = null
  private faustRequest = 0
  private sharedBlockBuffer: SharedArrayBuffer | null = null
  private lastFaustBlock: Float32Array | null = null
  private nextBlockRequest = 0
  private readonly blockRequests = new Map<number, PendingBlockRequest>()
  private readonly faustListeners = new Set<() => void>()

  subscribeFaustStatus(listener: () => void): () => void {
    this.faustListeners.add(listener)
    listener()
    return () => this.faustListeners.delete(listener)
  }

  private emitFaustStatus(): void {
    for (const listener of this.faustListeners) listener()
  }

  async init(): Promise<void> {
    if (this.context && this.workletNode) {
      if (this.context.state === 'suspended') await this.context.resume()
      return
    }
    if (this.initPromise) return this.initPromise

    this.initPromise = this.doInit()
    try {
      await this.initPromise
    } finally {
      this.initPromise = null
    }
  }

  private async doInit(): Promise<void> {
    // Resume synchronously in the click handler before awaiting module loading.
    const context = new AudioContext({ latencyHint: 'interactive' })
    try {
      if (context.state === 'suspended') await context.resume()
      await context.audioWorklet.addModule(workletUrl)

      const workletNode = new AudioWorkletNode(context, 'neonband-synth', {
        numberOfInputs: 0,
        numberOfOutputs: 1,
        outputChannelCount: [2],
      })
      workletNode.port.onmessage = (
        event: MessageEvent<SynthWorkletMessage | FaustBlockResult>,
      ) => {
        this.handleWorkletMessage(event.data)
      }
      const masterGain = context.createGain()
      masterGain.gain.value = this.volume
      const analyser = context.createAnalyser()
      analyser.fftSize = 2048
      analyser.smoothingTimeConstant = 0.8

      workletNode.connect(masterGain)
      masterGain.connect(analyser)
      analyser.connect(context.destination)
      this.sharedBlockBuffer = this.createSharedBlockBuffer()
      workletNode.port.postMessage({
        type: 'faust-bridge',
        ...(this.sharedBlockBuffer ? { sharedBuffer: this.sharedBlockBuffer } : {}),
      } satisfies SynthWorkletMessage)
      workletNode.port.postMessage({
        type: 'parameters',
        parameters: this.parameters,
      } satisfies SynthWorkletMessage)
      workletNode.port.postMessage({
        type: 'modulation',
        matrix: this.modulationMatrix,
      } satisfies SynthWorkletMessage)

      this.context = context
      this.workletNode = workletNode
      this.masterGain = masterGain
      this.analyser = analyser
      this.waveformData = new Float32Array(analyser.fftSize)
      this.spectrumData = new Float32Array(analyser.frequencyBinCount)

      if (this.selectedFaustVoice === 'native') {
        workletNode.port.postMessage({ type: 'faust-voice', voice: 'native' })
      } else if (this.faustAsset) {
        this.sendFaustAsset(this.faustAsset)
      } else {
        // Loading remains lazy; init never waits for a flagship WASM asset.
        void this.setFaustVoice(this.selectedFaustVoice)
      }
    } catch (error) {
      if (context.state !== 'closed') await context.close().catch(() => undefined)
      throw error
    }
  }

  private createSharedBlockBuffer(): SharedArrayBuffer | null {
    if (!globalThis.crossOriginIsolated || typeof SharedArrayBuffer === 'undefined') return null
    return new SharedArrayBuffer(SHARED_HEADER_BYTES + SHARED_BLOCK_FRAMES * 4)
  }

  private sendFaustAsset(asset: FaustAsset): void {
    if (!this.workletNode) return
    this.workletNode.port.postMessage({ type: 'faust-voice', voice: asset.id })
    this.workletNode.port.postMessage({
      type: 'faust-load',
      voice: asset.id,
      metadata: asset.metadata,
      // Do not transfer the cached buffer: another voice selection may reuse it.
      wasm: asset.bytes.slice().buffer,
    } satisfies SynthWorkletMessage)
    this.workletNode.port.postMessage({
      type: 'parameters',
      parameters: this.parameters,
    } satisfies SynthWorkletMessage)
    this.workletNode.port.postMessage({
      type: 'modulation',
      matrix: this.modulationMatrix,
    } satisfies SynthWorkletMessage)
  }

  private handleWorkletMessage(message: SynthWorkletMessage | FaustBlockResult): void {
    if (message.type === 'faust-block') {
      const request = this.blockRequests.get(message.requestId ?? -1)
      if (!request) return
      this.blockRequests.delete(message.requestId ?? -1)
      const block = message.shared ? this.readSharedBlock() : message.block
      this.lastFaustBlock = block ?? new Float32Array(0)
      request.resolve(this.lastFaustBlock)
      return
    }
    if (message.type === 'faust-error') {
      if (message.voice !== this.selectedFaustVoice) return
      this.faustAsset = null
      this.selectedFaustVoice = 'native'
      this.faustStatus = 'error'
      this.faustError = message.message
      this.workletNode?.port.postMessage({ type: 'faust-voice', voice: 'native' })
      this.emitFaustStatus()
      return
    }
    if (message.type === 'faust-ready' && message.voice === this.selectedFaustVoice) {
      this.faustStatus = 'ready'
      this.faustError = null
      this.emitFaustStatus()
    }
  }

  async setFaustVoice(id: FaustEngineId): Promise<boolean> {
    const request = ++this.faustRequest
    this.selectedFaustVoice = id
    this.faustError = null
    if (id === 'native') {
      this.faustStatus = 'native'
      this.workletNode?.port.postMessage({ type: 'faust-voice', voice: 'native' })
      this.emitFaustStatus()
      return true
    }
    if (!isFaustVoiceId(id)) {
      this.selectedFaustVoice = 'native'
      this.faustStatus = 'error'
      this.faustError = 'Unknown Faust voice'
      this.emitFaustStatus()
      return false
    }

    this.faustStatus = 'loading'
    this.emitFaustStatus()
    try {
      const asset = await loadFaustAsset(id)
      if (request !== this.faustRequest) return false
      this.faustAsset = asset
      this.faustStatus = 'ready'
      this.sendFaustAsset(asset)
      this.emitFaustStatus()
      return true
    } catch (error) {
      if (request !== this.faustRequest) return false
      this.faustAsset = null
      this.selectedFaustVoice = 'native'
      this.faustStatus = 'error'
      this.faustError = errorMessage(error)
      this.workletNode?.port.postMessage({ type: 'faust-voice', voice: 'native' })
      this.emitFaustStatus()
      return false
    }
  }

  getFaustVoice(): FaustEngineId {
    return this.selectedFaustVoice
  }

  getFaustStatus(): FaustStatus {
    return this.faustStatus
  }

  getFaustError(): string | null {
    return this.faustError
  }

  /** Capture one raw Faust mix block for diagnostics without adding an audio hop. */
  requestFaustBlock(): Promise<Float32Array> {
    if (!this.workletNode) return Promise.reject(new Error('Audio engine is not initialized'))
    const requestId = ++this.nextBlockRequest
    return new Promise<Float32Array>((resolve, reject) => {
      this.blockRequests.set(requestId, { resolve, reject })
      this.workletNode?.port.postMessage({ type: 'faust-capture-block', requestId })
    })
  }

  private readSharedBlock(): Float32Array | null {
    if (!this.sharedBlockBuffer) return null
    const header = new Int32Array(this.sharedBlockBuffer, 0, 2)
    const data = new Float32Array(this.sharedBlockBuffer, SHARED_HEADER_BYTES)
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const sequence = Atomics.load(header, 0)
      if (sequence % 2 !== 0) continue
      const count = Math.min(SHARED_BLOCK_FRAMES, Math.max(0, Atomics.load(header, 1)))
      const block = data.slice(0, count)
      if (Atomics.load(header, 0) === sequence) return block
    }
    return this.lastFaustBlock ? this.lastFaustBlock.slice() : new Float32Array(0)
  }

  noteOn(note: number, velocity = 0.8): void {
    if (!this.workletNode || !isValidMidiNote(note)) return
    const safeVelocity = Number.isFinite(velocity) ? clamp(velocity, 0.01, 1) : 0.8
    this.workletNode.port.postMessage({ type: 'note-on', note, velocity: safeVelocity })
  }

  noteOff(note: number): void {
    if (!this.workletNode || !isValidMidiNote(note)) return
    this.workletNode.port.postMessage({ type: 'note-off', note })
  }

  allNotesOff(): void {
    this.workletNode?.port.postMessage({ type: 'all-notes-off' })
  }

  setParameters(patch: Partial<SynthParameters>): void {
    this.parameters = sanitizeParameters({ ...this.parameters, ...patch })
    if (this.workletNode) {
      this.workletNode.port.postMessage({
        type: 'parameters',
        parameters: this.parameters,
      } satisfies SynthWorkletMessage)
    }
  }

  getParameters(): SynthParameters {
    return { ...this.parameters }
  }

  setModulationMatrix(matrix: ModulationMatrix): void {
    this.modulationMatrix = sanitizeModulationMatrix(matrix)
    this.workletNode?.port.postMessage({
      type: 'modulation',
      matrix: this.modulationMatrix,
    } satisfies SynthWorkletMessage)
  }

  getModulationMatrix(): ModulationMatrix {
    return sanitizeModulationMatrix(this.modulationMatrix)
  }

  setVolume(value: number): void {
    this.volume = clamp(value, 0, 1)
    if (this.masterGain) this.masterGain.gain.value = this.volume
  }

  getWaveform(): Float32Array | null {
    if (!this.analyser || !this.waveformData) return null
    this.analyser.getFloatTimeDomainData(this.waveformData)
    return this.waveformData
  }

  getSpectrum(): Float32Array | null {
    if (!this.analyser || !this.spectrumData) return null
    this.analyser.getFloatFrequencyData(this.spectrumData)
    return this.spectrumData
  }

  /** A parallel tap of the master output for MediaRecorder, without changing playback. */
  getRecordingStream(): MediaStream | null {
    if (!this.context || !this.masterGain) return null
    if (
      !this.recordingDestination &&
      typeof this.context.createMediaStreamDestination === 'function'
    ) {
      this.recordingDestination = this.context.createMediaStreamDestination()
      this.masterGain.connect(this.recordingDestination)
    }
    return this.recordingDestination?.stream ?? null
  }

  getContext(): AudioContext | null {
    return this.context
  }

  getState(): 'running' | 'uninitialized' {
    return this.workletNode ? 'running' : 'uninitialized'
  }

  /** Audio-context time used by the lookahead sequencer, never Date.now(). */
  getCurrentTime(): number {
    return this.context?.currentTime ?? 0
  }

  dispose(): void {
    this.faustRequest += 1
    for (const request of this.blockRequests.values()) {
      request.reject(new Error('Audio engine disposed'))
    }
    this.blockRequests.clear()
    this.workletNode?.port.postMessage({ type: 'all-notes-off' })
    if (this.workletNode) this.workletNode.port.onmessage = null
    this.workletNode?.disconnect()
    this.masterGain?.disconnect()
    this.recordingDestination?.disconnect()
    this.analyser?.disconnect()
    const context = this.context
    this.context = null
    this.workletNode = null
    this.masterGain = null
    this.recordingDestination = null
    this.analyser = null
    this.waveformData = null
    this.spectrumData = null
    this.sharedBlockBuffer = null
    this.lastFaustBlock = null
    this.selectedFaustVoice = 'native'
    this.faustStatus = 'native'
    this.faustAsset = null
    this.emitFaustStatus()
    if (context && context.state !== 'closed') void context.close().catch(() => undefined)
  }
}

export const synthEngine = new SynthEngine()
