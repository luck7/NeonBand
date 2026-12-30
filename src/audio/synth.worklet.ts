import type { FaustBlockResult, SynthBenchmarkResult, SynthWorkletMessage } from './synthMessages'
import { FaustVoice, type FaustEngineId, type FaustVoiceOptions } from '../engine/faust'
import { isValidMidiNote, MAX_POLYPHONY } from '../engine/keyboard'
import { EffectsProcessor } from '../engine/dsp/effects'
import { applyModulation, ModulationEngine, sanitizeModulationMatrix } from '../engine/modulation'
import {
  defaultSynthParameters,
  sanitizeParameters,
  type SynthParameters,
} from '../engine/synthParameters'
import { SynthVoice } from '../engine/synthVoice'
import { VoicePool } from '../engine/voicePool'

const BLOCK_SIZE = 128
const SHARED_HEADER_BYTES = 8

function benchmarkNow(): number {
  return typeof performance === 'undefined' ? Date.now() : performance.now()
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/** AudioWorklet entry point for native and lazily loaded Faust DSP engines. */
class SynthProcessor extends AudioWorkletProcessor {
  private voices = new VoicePool<SynthVoice>(MAX_POLYPHONY)
  private faustVoices = new VoicePool<FaustVoice>(MAX_POLYPHONY)
  private faustOptions: FaustVoiceOptions | null = null
  private faustRequested: FaustEngineId = 'native'
  private pendingFaustEvents: SynthWorkletMessage[] = []
  private readonly effects = new EffectsProcessor(sampleRate)
  private readonly processorSampleRate = sampleRate
  private parameters: SynthParameters = { ...defaultSynthParameters }
  private readonly modulation = new ModulationEngine()
  private parametersDirty = true
  private modulationWasActive = false
  private mix = new Float32Array(BLOCK_SIZE)
  private nextAge = 0
  private benchmarkEnabled = false
  private benchmarkElapsed = 0
  private benchmarkBlocks = 0
  private sharedBuffer: SharedArrayBuffer | null = null
  private captureRequestId: number | null = null
  private frame = 0
  private scheduledEvents: Array<{ frame: number; message: SynthWorkletMessage }> = []

  constructor() {
    super()
    this.effects.setParameters(this.parameters)
    this.port.onmessage = (event: MessageEvent<SynthWorkletMessage>) => {
      this.handleMessage(event.data)
    }
  }

  private resetVoicePools(): void {
    this.voices = new VoicePool<SynthVoice>(MAX_POLYPHONY)
    this.faustVoices = new VoicePool<FaustVoice>(MAX_POLYPHONY)
    this.faustOptions = null
    this.pendingFaustEvents = []
  }

  private queueFaustEvent(message: SynthWorkletMessage): boolean {
    if (this.faustRequested === 'native' || this.faustOptions) return false
    // Bound malformed/abandoned event streams without affecting normal playing.
    if (this.pendingFaustEvents.length < 256) this.pendingFaustEvents.push(message)
    return true
  }

  private failFaust(error: unknown): void {
    const voice = this.faustRequested
    if (voice === 'native') return
    this.faustRequested = 'native'
    this.resetVoicePools()
    this.port.postMessage({ type: 'faust-error', voice, message: errorMessage(error) })
  }

  private scheduleEvent(message: SynthWorkletMessage): boolean {
    const frame = 'frame' in message ? message.frame : undefined
    if (frame === undefined) return false
    if (!Number.isInteger(frame) || frame < 0) return true
    const event = { ...message, frame: undefined } as SynthWorkletMessage
    const index = this.scheduledEvents.findIndex((candidate) => candidate.frame > frame)
    if (index < 0) this.scheduledEvents.push({ frame, message: event })
    else this.scheduledEvents.splice(index, 0, { frame, message: event })
    return true
  }

  private applyScheduledEvents(): void {
    while (this.scheduledEvents.length > 0 && this.scheduledEvents[0].frame <= this.frame) {
      const event = this.scheduledEvents.shift()
      if (event) this.handleMessage(event.message)
    }
  }

  private handleMessage(message: SynthWorkletMessage): void {
    switch (message.type) {
      case 'note-on': {
        if (!isValidMidiNote(message.note)) return
        if (this.scheduleEvent(message)) return
        if (this.queueFaustEvent(message)) return
        if (this.faustRequested !== 'native' && this.faustOptions) {
          const options = this.faustOptions
          try {
            this.faustVoices.allocate(message.note, (note) => {
              const voice = new FaustVoice({
                ...options,
                note,
                velocity: message.velocity,
                age: this.nextAge,
                parameters: this.parameters,
              })
              this.nextAge += 1
              return voice
            })
          } catch (error) {
            this.failFaust(error)
          }
        } else {
          this.voices.allocate(message.note, (note) => {
            const voice = new SynthVoice(
              note,
              message.velocity,
              this.parameters,
              sampleRate,
              this.nextAge,
            )
            this.nextAge += 1
            return voice
          })
        }
        break
      }
      case 'note-off': {
        if (!isValidMidiNote(message.note)) return
        if (this.scheduleEvent(message)) return
        if (this.queueFaustEvent(message)) return
        if (this.faustRequested !== 'native' && this.faustOptions) {
          this.faustVoices.release(message.note)?.noteOff()
        } else {
          this.voices.release(message.note)?.noteOff()
        }
        break
      }
      case 'all-notes-off': {
        if (this.queueFaustEvent(message)) return
        if (this.faustRequested !== 'native' && this.faustOptions) {
          this.faustVoices.releaseAll().forEach((voice) => voice.noteOff())
        } else {
          this.voices.releaseAll().forEach((voice) => voice.noteOff())
        }
        break
      }
      case 'parameters': {
        this.parameters = sanitizeParameters(message.parameters)
        this.parametersDirty = true
        break
      }
      case 'modulation': {
        this.modulation.setMatrix(sanitizeModulationMatrix(message.matrix))
        this.parametersDirty = true
        break
      }
      case 'benchmark': {
        this.benchmarkEnabled = message.enabled
        this.benchmarkElapsed = 0
        this.benchmarkBlocks = 0
        break
      }
      case 'faust-voice': {
        this.faustRequested = message.voice
        this.resetVoicePools()
        break
      }
      case 'faust-load': {
        if (message.voice !== this.faustRequested) break
        try {
          const module = new WebAssembly.Module(message.wasm)
          this.faustOptions = {
            module,
            metadata: message.metadata,
            sampleRate: this.processorSampleRate,
            bufferSize: BLOCK_SIZE,
          }
          this.faustVoices = new VoicePool<FaustVoice>(MAX_POLYPHONY)
          const pending = this.pendingFaustEvents
          this.pendingFaustEvents = []
          for (const event of pending) this.handleMessage(event)
          this.port.postMessage({ type: 'faust-ready', voice: message.voice })
        } catch (error) {
          this.failFaust(error)
        }
        break
      }
      case 'faust-bridge': {
        this.sharedBuffer = message.sharedBuffer ?? null
        break
      }
      case 'faust-capture-block': {
        this.captureRequestId = message.requestId
        break
      }
    }
  }

  private renderFaust(frameCount: number, mix: Float32Array): void {
    if (!this.faustOptions) return
    for (let offset = 0; offset < frameCount; offset += BLOCK_SIZE) {
      const count = Math.min(BLOCK_SIZE, frameCount - offset)
      for (const voice of this.faustVoices.values()) {
        if (!voice.active) continue
        const outputs = voice.renderBlock(count)
        const output = outputs[0]
        if (!output) continue
        for (let frame = 0; frame < count; frame += 1) mix[offset + frame] += output[frame]
      }
    }
    this.faustVoices.cleanup()
  }

  private writeSharedBlock(mix: Float32Array, frameCount: number): void {
    if (!this.sharedBuffer || this.sharedBuffer.byteLength < SHARED_HEADER_BYTES + BLOCK_SIZE * 4) {
      return
    }
    const header = new Int32Array(this.sharedBuffer, 0, 2)
    const data = new Float32Array(this.sharedBuffer, SHARED_HEADER_BYTES)
    // Round down to an even sequence so an interrupted writer can recover.
    const sequence = Atomics.load(header, 0) & ~1
    Atomics.store(header, 0, sequence + 1)
    data.fill(0, 0, BLOCK_SIZE)
    data.set(mix.subarray(0, Math.min(frameCount, BLOCK_SIZE)), 0)
    Atomics.store(header, 1, Math.min(frameCount, BLOCK_SIZE))
    Atomics.store(header, 0, sequence + 2)
    Atomics.notify(header, 0)
  }

  private captureBlock(mix: Float32Array, frameCount: number): void {
    if (this.captureRequestId === null) return
    const requestId = this.captureRequestId
    this.captureRequestId = null
    const result: FaustBlockResult = {
      type: 'faust-block',
      requestId,
      block: this.sharedBuffer ? new Float32Array(0) : mix.slice(0, frameCount),
      shared: this.sharedBuffer !== null,
    }
    this.port.postMessage(result)
  }

  process(_inputs: Float32Array[][], outputs: Float32Array[][]): boolean {
    const benchmarkStarted = this.benchmarkEnabled ? benchmarkNow() : 0
    this.applyScheduledEvents()
    const output = outputs[0]
    if (output && output.length > 0) {
      const frameCount = output[0].length
      const sampleRate = this.processorSampleRate
      const modulationActive = this.modulation.active
      const offsets = this.modulation.processBlock(sampleRate, frameCount)
      const parameters = modulationActive
        ? applyModulation(this.parameters, offsets)
        : this.parameters
      if (modulationActive || this.modulationWasActive || this.parametersDirty) {
        this.effects.setParameters(parameters)
        for (const voice of this.voices.values()) {
          voice.updateParameters(parameters, sampleRate)
        }
        for (const voice of this.faustVoices.values()) {
          voice.applyParameters(parameters)
        }
        this.parametersDirty = false
      }
      this.modulationWasActive = modulationActive
      let mix = this.mix
      if (mix.length < frameCount) {
        this.mix = new Float32Array(frameCount)
        mix = this.mix
      }
      mix.fill(0, 0, frameCount)

      if (this.faustRequested === 'native') {
        for (const voice of this.voices.values()) {
          if (!voice.active) continue
          for (let frame = 0; frame < frameCount; frame += 1) {
            mix[frame] += voice.renderSample(parameters, sampleRate)
            if (!voice.active) break
          }
        }
        this.voices.cleanup()
      } else {
        try {
          this.renderFaust(frameCount, mix)
        } catch (error) {
          this.failFaust(error)
          mix.fill(0, 0, frameCount)
        }
      }

      this.writeSharedBlock(mix, frameCount)
      this.captureBlock(mix, frameCount)
      const effects = this.effects
      for (let frame = 0; frame < frameCount; frame += 1) {
        const sample = effects.process(mix[frame])
        for (const channel of output) channel[frame] = sample
      }
      this.frame += frameCount
    }

    if (this.benchmarkEnabled) {
      this.benchmarkElapsed += benchmarkNow() - benchmarkStarted
      this.benchmarkBlocks += 1
      if (this.benchmarkBlocks >= 64) {
        const result: SynthBenchmarkResult = {
          type: 'benchmark-result',
          msPerBlock: this.benchmarkElapsed / this.benchmarkBlocks,
          blocks: this.benchmarkBlocks,
          sampleRate,
        }
        this.port.postMessage(result)
        this.benchmarkEnabled = false
        this.benchmarkElapsed = 0
        this.benchmarkBlocks = 0
      }
    }
    return true
  }
}

registerProcessor('neonband-synth', SynthProcessor)

export {}
