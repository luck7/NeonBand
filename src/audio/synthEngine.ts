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
import type { SynthWorkletMessage } from './synthMessages'
import workletUrl from './synth.worklet.ts?worker&url'

const DEFAULT_VOLUME = 0.65

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

/** Main-thread AudioContext and message bridge for the custom Worklet DSP. */
export class SynthEngine {
  private context: AudioContext | null = null
  private workletNode: AudioWorkletNode | null = null
  private masterGain: GainNode | null = null
  private analyser: AnalyserNode | null = null
  private waveformData: Float32Array | null = null
  private spectrumData: Float32Array | null = null
  private initPromise: Promise<void> | null = null
  private parameters: SynthParameters = { ...defaultSynthParameters }
  private modulationMatrix: ModulationMatrix = sanitizeModulationMatrix(defaultModulationMatrix)
  private volume = DEFAULT_VOLUME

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
      const masterGain = context.createGain()
      masterGain.gain.value = this.volume
      const analyser = context.createAnalyser()
      analyser.fftSize = 2048
      analyser.smoothingTimeConstant = 0.8

      workletNode.connect(masterGain)
      masterGain.connect(analyser)
      analyser.connect(context.destination)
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
    } catch (error) {
      if (context.state !== 'closed') await context.close().catch(() => undefined)
      throw error
    }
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

  getState(): 'running' | 'uninitialized' {
    return this.workletNode ? 'running' : 'uninitialized'
  }

  /** Audio-context time used by the lookahead sequencer, never Date.now(). */
  getCurrentTime(): number {
    return this.context?.currentTime ?? 0
  }

  dispose(): void {
    this.workletNode?.port.postMessage({ type: 'all-notes-off' })
    this.workletNode?.disconnect()
    this.masterGain?.disconnect()
    this.analyser?.disconnect()
    const context = this.context
    this.context = null
    this.workletNode = null
    this.masterGain = null
    this.analyser = null
    this.waveformData = null
    this.spectrumData = null
    if (context && context.state !== 'closed') void context.close().catch(() => undefined)
  }
}

export const synthEngine = new SynthEngine()
