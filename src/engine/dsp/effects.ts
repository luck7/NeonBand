import type { SynthParameters } from '../synthParameters'
import { clamp } from './primitives'

const TWO_PI = Math.PI * 2

class CombFilter {
  private readonly buffer: Float32Array
  private index = 0
  private damped = 0

  constructor(
    delaySamples: number,
    private readonly feedback: number,
    private readonly damping: number,
  ) {
    this.buffer = new Float32Array(Math.max(1, delaySamples))
  }

  process(input: number): number {
    const output = this.buffer[this.index]
    this.damped = output * (1 - this.damping) + this.damped * this.damping
    this.buffer[this.index] = input + this.damped * this.feedback
    this.index = (this.index + 1) % this.buffer.length
    return output
  }
}

class AllPassFilter {
  private readonly buffer: Float32Array
  private index = 0

  constructor(delaySamples: number) {
    this.buffer = new Float32Array(Math.max(1, delaySamples))
  }

  process(input: number): number {
    const buffered = this.buffer[this.index]
    const output = buffered - input
    this.buffer[this.index] = input + buffered * 0.5
    this.index = (this.index + 1) % this.buffer.length
    return output
  }
}

export function applyDistortion(input: number, amount: number): number {
  const mix = clamp(amount, 0, 1)
  if (mix === 0) return input
  const drive = 1 + mix * 20
  const wet = Math.tanh(input * drive) / Math.tanh(drive)
  return input * (1 - mix) + wet * mix
}

type EffectParameters = Pick<
  SynthParameters,
  'delayMix' | 'reverbMix' | 'chorusMix' | 'distortionAmount'
>

/** A allocation-free, mono effects chain: delay -> reverb -> chorus -> drive. */
export class EffectsProcessor {
  private readonly delayBuffer: Float32Array
  private readonly chorusBuffer: Float32Array
  private readonly combFilters: CombFilter[]
  private readonly allPassFilters: AllPassFilter[]
  private delayIndex = 0
  private chorusIndex = 0
  private chorusPhase = 0
  private delaySamples: number
  private chorusBaseDelay: number
  private chorusDepth: number
  private delayMix = 0
  private reverbMix = 0
  private chorusMix = 0
  private distortionAmount = 0
  private readonly sampleRate: number

  constructor(sampleRate: number) {
    this.sampleRate = sampleRate
    this.delayBuffer = new Float32Array(Math.max(2, Math.floor(sampleRate * 0.5)))
    this.delaySamples = Math.max(1, Math.floor(sampleRate * 0.25))
    this.chorusBuffer = new Float32Array(Math.max(2, Math.floor(sampleRate * 0.1)))
    this.chorusBaseDelay = Math.max(1, Math.floor(sampleRate * 0.02))
    this.chorusDepth = Math.max(1, Math.floor(sampleRate * 0.005))

    const scale = sampleRate / 44100
    this.combFilters = [1557, 1617, 1491, 1422].map(
      (delay) => new CombFilter(Math.max(1, Math.round(delay * scale)), 0.78, 0.2),
    )
    this.allPassFilters = [225, 556].map(
      (delay) => new AllPassFilter(Math.max(1, Math.round(delay * scale))),
    )
  }

  setParameters(parameters: EffectParameters): void {
    this.delayMix = clamp(parameters.delayMix, 0, 1)
    this.reverbMix = clamp(parameters.reverbMix, 0, 1)
    this.chorusMix = clamp(parameters.chorusMix, 0, 1)
    this.distortionAmount = clamp(parameters.distortionAmount, 0, 1)
  }

  private processDelay(input: number): number {
    if (this.delayMix === 0) return input
    const readIndex =
      (this.delayIndex - this.delaySamples + this.delayBuffer.length) % this.delayBuffer.length
    const delayed = this.delayBuffer[readIndex]
    this.delayBuffer[this.delayIndex] = input + delayed * 0.28
    this.delayIndex = (this.delayIndex + 1) % this.delayBuffer.length
    return input * (1 - this.delayMix) + delayed * this.delayMix
  }

  private processReverb(input: number): number {
    if (this.reverbMix === 0) return input
    let wet = 0
    for (const comb of this.combFilters) wet += comb.process(input)
    wet *= 0.25
    wet = this.allPassFilters[0].process(wet)
    wet = this.allPassFilters[1].process(wet)
    return input * (1 - this.reverbMix) + wet * this.reverbMix
  }

  private processChorus(input: number): number {
    if (this.chorusMix === 0) return input
    const lfo = Math.sin(this.chorusPhase)
    const delay = this.chorusBaseDelay + Math.round((lfo + 1) * this.chorusDepth)
    const readIndex =
      (this.chorusIndex - delay + this.chorusBuffer.length) % this.chorusBuffer.length
    const delayed = this.chorusBuffer[readIndex]
    this.chorusBuffer[this.chorusIndex] = input
    this.chorusIndex = (this.chorusIndex + 1) % this.chorusBuffer.length
    this.chorusPhase = (this.chorusPhase + (TWO_PI * 0.8) / this.sampleRate) % TWO_PI
    return input * (1 - this.chorusMix) + delayed * this.chorusMix
  }

  process(input: number): number {
    if (!Number.isFinite(input)) return 0
    const delayed = this.processDelay(input)
    const reverberated = this.processReverb(delayed)
    const chorused = this.processChorus(reverberated)
    return this.distortionAmount > 0 ? applyDistortion(chorused, this.distortionAmount) : chorused
  }
}
