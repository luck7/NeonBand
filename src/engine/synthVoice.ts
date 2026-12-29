import { midiNoteToFrequency } from './keyboard'
import type { SynthParameters } from './synthParameters'
import { FMOperator } from './dsp/fm'
import { ADSR, BiquadFilter, clamp, Oscillator } from './dsp/primitives'
import {
  FM_OPERATOR_COUNT,
  FM_OPERATOR_LEVELS,
  FM_OPERATOR_RATIOS,
  getFMAlgorithm,
} from './fmAlgorithms'
import type { PoolableVoice } from './voicePool'

const VOICE_GAIN = 0.18

/** Pure per-voice DSP. No React or AudioWorklet globals are required. */
export class SynthVoice implements PoolableVoice {
  held = true
  active = true
  readonly note: number
  readonly age: number
  private readonly frequency: number
  private readonly velocity: number
  private readonly adsr = new ADSR()
  private readonly filter = new BiquadFilter()
  private readonly oscillators: Oscillator[]
  private readonly fmOperators: FMOperator[]
  private readonly fmOutputs = new Float32Array(FM_OPERATOR_COUNT)
  private fmAlgorithm = getFMAlgorithm(1)
  private fmAlgorithmId = 0
  private fmModulationSources: readonly (readonly number[])[] = []
  private updatedParameters: SynthParameters | null = null
  private updatedSampleRate = 0

  constructor(
    note: number,
    velocity: number,
    parameters: SynthParameters,
    sampleRate: number,
    age = 0,
  ) {
    this.note = note
    this.age = age
    this.frequency = midiNoteToFrequency(note)
    this.velocity = clamp(velocity, 0.01, 1)
    this.oscillators = [-1, 0, 1].map(() => new Oscillator())
    this.fmOperators = FM_OPERATOR_RATIOS.map(
      (ratio, index) => new FMOperator(ratio, FM_OPERATOR_LEVELS[index]),
    )
    this.updateParameters(parameters, sampleRate)
    this.adsr.noteOn()
  }

  noteOff(): void {
    this.held = false
    this.adsr.noteOff()
  }

  updateParameters(parameters: SynthParameters, sampleRate: number): void {
    this.updatedParameters = parameters
    this.updatedSampleRate = sampleRate
    if (parameters.fmAlgorithm !== this.fmAlgorithmId) {
      this.fmAlgorithmId = parameters.fmAlgorithm
      this.fmAlgorithm = getFMAlgorithm(parameters.fmAlgorithm)
      this.fmModulationSources = this.fmAlgorithm.matrix.map((row) => {
        const sources: number[] = []
        for (let source = 0; source < row.length; source += 1) {
          if (row[source]) sources.push(source)
        }
        return sources
      })
    }
    const detuneRatio = 2 ** (parameters.detune / 1200)
    const detuneRatios = [1 / detuneRatio, 1, detuneRatio]
    this.oscillators.forEach((oscillator, index) => {
      oscillator.setFrequency(this.frequency * detuneRatios[index], sampleRate)
      oscillator.setWaveform(parameters.oscillator)
      oscillator.setPulseWidth(parameters.pulseWidth)
    })
    this.filter.setLowpass(parameters.cutoff, parameters.resonance, sampleRate)
    this.fmOperators.forEach((operator) => {
      operator.setFrequency(this.frequency * parameters.fmRatio, sampleRate)
    })
  }

  renderSample(parameters: SynthParameters, sampleRate: number): number {
    if (parameters !== this.updatedParameters || sampleRate !== this.updatedSampleRate) {
      this.updateParameters(parameters, sampleRate)
    }
    const envelope = this.adsr.process(sampleRate, parameters)
    const isFM = parameters.mode === 'fm'
    let source: number
    if (isFM) {
      source = this.renderFM(parameters, sampleRate)
    } else {
      source = 0
      for (const oscillator of this.oscillators) source += oscillator.process(sampleRate)
      source /= this.oscillators.length
    }

    const filtered = this.filter.process(source * this.velocity * VOICE_GAIN)
    // Both engines use one voice ADSR after the biquad, avoiding double envelopes and tails.
    const sample = filtered * envelope
    if (!this.adsr.isActive && this.adsr.level === 0) this.active = false
    return sample
  }

  private renderFM(parameters: SynthParameters, sampleRate: number): number {
    if (parameters.fmAlgorithm !== this.fmAlgorithmId) {
      this.updateParameters(parameters, sampleRate)
    }
    const algorithm = this.fmAlgorithm
    for (let operatorIndex = 0; operatorIndex < FM_OPERATOR_COUNT; operatorIndex += 1) {
      let modulation = 0
      // Sources always precede destinations; cache the routes when the algorithm changes.
      for (const sourceIndex of this.fmModulationSources[operatorIndex]) {
        modulation += this.fmOutputs[sourceIndex]
      }
      this.fmOutputs[operatorIndex] = this.fmOperators[operatorIndex].processWithEnvelope(
        sampleRate,
        modulation,
        parameters.fmModulationIndex,
        // The voice ADSR is applied after the filter, so operators use unity here.
        1,
      )
    }

    let output = 0
    for (const carrier of algorithm.carriers) output += this.fmOutputs[carrier]
    return output / Math.max(1, algorithm.carriers.length)
  }
}
