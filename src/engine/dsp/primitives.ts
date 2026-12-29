import type { ADSRParameters, OscillatorType } from '../synthParameters'

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

type EnvelopeStage = 'idle' | 'attack' | 'decay' | 'sustain' | 'release'

/** A sample-accurate ADSR envelope with linear stage timing. */
export class ADSR {
  private stage: EnvelopeStage = 'idle'
  private value = 0
  private releaseStart = 0

  get isActive(): boolean {
    return this.stage !== 'idle'
  }

  get level(): number {
    return this.value
  }

  noteOn(): void {
    this.stage = 'attack'
  }

  noteOff(): void {
    if (this.stage === 'idle') return
    this.releaseStart = this.value
    this.stage = 'release'
  }

  reset(): void {
    this.stage = 'idle'
    this.value = 0
    this.releaseStart = 0
  }

  process(sampleRate: number, parameters: ADSRParameters): number {
    if (this.stage === 'sustain') {
      this.value = clamp(parameters.sustain, 0, 1)
      return this.value
    }
    if (this.stage === 'idle') {
      this.value = 0
      return this.value
    }

    switch (this.stage) {
      case 'attack': {
        const attackSamples = Math.max(1, parameters.attack * sampleRate)
        this.value = Math.min(1, this.value + 1 / attackSamples)
        if (this.value >= 1) this.stage = 'decay'
        break
      }
      case 'decay': {
        const decaySamples = Math.max(1, parameters.decay * sampleRate)
        const target = clamp(parameters.sustain, 0, 1)
        const step = (1 - target) / decaySamples
        this.value = Math.max(target, this.value - step)
        if (this.value <= target || target === 1) {
          this.value = target
          this.stage = 'sustain'
        }
        break
      }
      case 'release': {
        const releaseSamples = Math.max(1, parameters.release * sampleRate)
        const step = this.releaseStart / releaseSamples
        this.value = Math.max(0, this.value - step)
        if (this.value <= 0.0001 || this.releaseStart === 0) {
          this.value = 0
          this.stage = 'idle'
        }
        break
      }
    }
    return this.value
  }
}

/** RBJ-cookbook biquad low-pass filter, implemented without Web Audio nodes. */
export class BiquadFilter {
  private b0 = 1
  private b1 = 0
  private b2 = 0
  private a1 = 0
  private a2 = 0
  private z1 = 0
  private z2 = 0

  setLowpass(cutoff: number, resonance: number, sampleRate: number): void {
    const nyquist = sampleRate / 2
    const frequency = clamp(cutoff, 10, nyquist * 0.95)
    const q = clamp(resonance, 0.1, 30)
    const omega = (2 * Math.PI * frequency) / sampleRate
    const cosine = Math.cos(omega)
    const alpha = Math.sin(omega) / (2 * q)
    const a0 = 1 + alpha

    this.b0 = (1 - cosine) / 2 / a0
    this.b1 = (1 - cosine) / a0
    this.b2 = this.b0
    this.a1 = (-2 * cosine) / a0
    this.a2 = (1 - alpha) / a0
  }

  process(input: number): number {
    // Transposed direct-form II keeps the filter state to two values.
    const output = this.b0 * input + this.z1
    this.z1 = this.b1 * input - this.a1 * output + this.z2
    this.z2 = this.b2 * input - this.a2 * output
    return output
  }

  reset(): void {
    this.z1 = 0
    this.z2 = 0
  }
}

function wrapPhase(value: number): number {
  return value - Math.floor(value)
}

/** PolyBLEP correction softens the discontinuities of the basic waveforms. */
function polyBleap(phase: number, increment: number): number {
  if (increment <= 0 || increment >= 0.5) return 0
  if (phase < increment) {
    const t = phase / increment
    return t + t - t * t - 1
  }
  if (phase > 1 - increment) {
    const t = (phase - 1) / increment
    return t * t + t + t + 1
  }
  return 0
}

export class Oscillator {
  private phase = 0
  private frequency: number
  private waveform: OscillatorType
  private pulseWidth = 0.5
  private sampleRate = 44100
  private phaseIncrement: number

  constructor(frequency = 440, waveform: OscillatorType = 'sawtooth') {
    this.frequency = frequency
    this.waveform = waveform
    this.phaseIncrement = frequency / this.sampleRate
  }

  setFrequency(frequency: number, sampleRate = this.sampleRate): void {
    this.frequency = Math.max(0, frequency)
    this.sampleRate = sampleRate
    this.phaseIncrement = this.frequency / sampleRate
  }

  setWaveform(waveform: OscillatorType): void {
    this.waveform = waveform
  }

  setPulseWidth(width: number): void {
    this.pulseWidth = clamp(width, 0.01, 0.99)
  }

  reset(): void {
    this.phase = 0
  }

  process(sampleRate: number): number {
    if (sampleRate !== this.sampleRate) {
      this.sampleRate = sampleRate
      this.phaseIncrement = this.frequency / sampleRate
    }
    const increment = this.phaseIncrement
    const phase = this.phase
    let value: number

    if (this.waveform === 'sawtooth') {
      value = 2 * phase - 1 - polyBleap(phase, increment)
    } else if (this.waveform === 'square') {
      value = phase < 0.5 ? 1 : -1
      value += polyBleap(phase, increment)
      value -= polyBleap(wrapPhase(phase + 0.5), increment)
    } else {
      value = phase < this.pulseWidth ? 1 : -1
      value += polyBleap(phase, increment)
      value -= polyBleap(wrapPhase(phase + this.pulseWidth), increment)
    }

    this.phase = wrapPhase(phase + increment)
    return clamp(value, -1, 1)
  }
}
