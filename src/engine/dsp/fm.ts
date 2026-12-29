import type { ADSRParameters } from '../synthParameters'
import { ADSR } from './primitives'

const TWO_PI = Math.PI * 2
const SINE_TABLE_SIZE = 2048
const SINE_TABLE: number[] = new Array(SINE_TABLE_SIZE + 1)
for (let index = 0; index <= SINE_TABLE_SIZE; index += 1) {
  SINE_TABLE[index] = Math.sin((index / SINE_TABLE_SIZE) * TWO_PI)
}

/** Interpolated wavetable sine keeps dense FM graphs within the audio callback. */
function sine(phase: number): number {
  let wrapped = phase
  if (wrapped >= 1 || wrapped < 0) wrapped -= Math.floor(wrapped)
  const position = wrapped * SINE_TABLE_SIZE
  const index = position | 0
  const fraction = position - index
  return SINE_TABLE[index] + (SINE_TABLE[index + 1] - SINE_TABLE[index]) * fraction
}

/** One DX-style FM operator with its own phase and ADSR envelope. */
export class FMOperator {
  readonly ratio: number
  readonly level: number
  private readonly envelope = new ADSR()
  private phase = 0
  private frequency = 440
  private sampleRate = 44100
  private phaseIncrement = 440 / 44100

  constructor(ratio: number, level: number) {
    this.ratio = ratio
    this.level = level
  }

  setFrequency(frequency: number, sampleRate = this.sampleRate): void {
    this.frequency = Math.max(0, frequency * this.ratio)
    this.sampleRate = sampleRate
    this.phaseIncrement = this.frequency / sampleRate
  }

  noteOn(): void {
    this.envelope.noteOn()
  }

  noteOff(): void {
    this.envelope.noteOff()
  }

  reset(): void {
    this.phase = 0
    this.envelope.reset()
  }

  process(
    sampleRate: number,
    modulation: number,
    modulationIndex: number,
    parameters: ADSRParameters,
    envelopeLevel?: number,
  ): number {
    if (sampleRate !== this.sampleRate) {
      this.sampleRate = sampleRate
      this.phaseIncrement = this.frequency / sampleRate
    }
    // A voice can share its ADSR across operators; standalone operators keep their own.
    const envelope = envelopeLevel ?? this.envelope.process(sampleRate, parameters)
    return this.processWithEnvelope(sampleRate, modulation, modulationIndex, envelope)
  }

  /** Render with an envelope already computed by the owning voice. */
  processWithEnvelope(
    sampleRate: number,
    modulation: number,
    modulationIndex: number,
    envelope: number,
  ): number {
    if (sampleRate !== this.sampleRate) {
      this.sampleRate = sampleRate
      this.phaseIncrement = this.frequency / sampleRate
    }
    const phaseModulation = (modulation * modulationIndex) / TWO_PI
    const output = sine(this.phase + phaseModulation) * this.level * envelope
    this.phase += this.phaseIncrement
    if (this.phase >= 1) {
      this.phase -= this.phaseIncrement < 1 ? 1 : Math.floor(this.phase)
    }
    return output
  }
}
