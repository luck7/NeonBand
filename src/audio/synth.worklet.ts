import type { SynthBenchmarkResult, SynthWorkletMessage } from './synthMessages'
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

function benchmarkNow(): number {
  return typeof performance === 'undefined' ? Date.now() : performance.now()
}

/** AudioWorklet entry point for the Phase 2 custom DSP engine. */
class SynthProcessor extends AudioWorkletProcessor {
  private readonly voices = new VoicePool<SynthVoice>(MAX_POLYPHONY)
  private readonly effects = new EffectsProcessor(sampleRate)
  private readonly processorSampleRate = sampleRate
  private parameters: SynthParameters = { ...defaultSynthParameters }
  private readonly modulation = new ModulationEngine()
  private parametersDirty = true
  private modulationWasActive = false
  private mix = new Float32Array(128)
  private nextAge = 0
  private benchmarkEnabled = false
  private benchmarkElapsed = 0
  private benchmarkBlocks = 0

  constructor() {
    super()
    this.effects.setParameters(this.parameters)
    this.port.onmessage = (event: MessageEvent<SynthWorkletMessage>) => {
      this.handleMessage(event.data)
    }
  }

  private handleMessage(message: SynthWorkletMessage): void {
    switch (message.type) {
      case 'note-on': {
        if (!isValidMidiNote(message.note)) return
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
        break
      }
      case 'note-off': {
        if (!isValidMidiNote(message.note)) return
        this.voices.release(message.note)?.noteOff()
        break
      }
      case 'all-notes-off': {
        this.voices.releaseAll().forEach((voice) => voice.noteOff())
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
    }
  }

  process(_inputs: Float32Array[][], outputs: Float32Array[][]): boolean {
    const benchmarkStarted = this.benchmarkEnabled ? benchmarkNow() : 0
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
        this.parametersDirty = false
      }
      this.modulationWasActive = modulationActive
      const effects = this.effects
      let mix = this.mix
      if (mix.length < frameCount) {
        this.mix = new Float32Array(frameCount)
        mix = this.mix
      }
      mix.fill(0, 0, frameCount)

      for (const voice of this.voices.values()) {
        if (!voice.active) continue
        for (let frame = 0; frame < frameCount; frame += 1) {
          mix[frame] += voice.renderSample(parameters, sampleRate)
          if (!voice.active) break
        }
      }

      for (let frame = 0; frame < frameCount; frame += 1) {
        const sample = effects.process(mix[frame])
        for (const channel of output) channel[frame] = sample
      }
    }
    this.voices.cleanup()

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
