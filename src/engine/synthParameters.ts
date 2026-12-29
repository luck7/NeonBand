import { FM_ALGORITHM_COUNT } from './fmAlgorithms'

export const SYNTHESIS_MODES = ['subtractive', 'fm'] as const
export const OSCILLATOR_TYPES = ['sawtooth', 'square', 'pulse'] as const

export type SynthesisMode = (typeof SYNTHESIS_MODES)[number]
export type OscillatorType = (typeof OSCILLATOR_TYPES)[number]

export interface ADSRParameters {
  attack: number
  decay: number
  sustain: number
  release: number
}

/**
 * Serializable engine parameters. Keeping this model independent from React
 * and AudioWorklet lets the same values be tested and reused by presets later.
 */
export interface SynthParameters extends ADSRParameters {
  mode: SynthesisMode
  oscillator: OscillatorType
  detune: number
  pulseWidth: number
  cutoff: number
  resonance: number
  fmAlgorithm: number
  fmRatio: number
  fmModulationIndex: number
  delayMix: number
  reverbMix: number
  chorusMix: number
  distortionAmount: number
}

export const PARAMETER_RANGES = {
  detune: { min: 0, max: 50, step: 1 },
  pulseWidth: { min: 0.05, max: 0.95, step: 0.01 },
  cutoff: { min: 40, max: 18000, step: 10 },
  resonance: { min: 0.1, max: 20, step: 0.1 },
  attack: { min: 0.001, max: 5, step: 0.001 },
  decay: { min: 0.001, max: 5, step: 0.001 },
  sustain: { min: 0, max: 1, step: 0.01 },
  release: { min: 0.01, max: 8, step: 0.01 },
  fmAlgorithm: { min: 1, max: 8, step: 1 },
  fmRatio: { min: 0.25, max: 4, step: 0.05 },
  fmModulationIndex: { min: 0, max: 12, step: 0.1 },
  delayMix: { min: 0, max: 1, step: 0.01 },
  reverbMix: { min: 0, max: 1, step: 0.01 },
  chorusMix: { min: 0, max: 1, step: 0.01 },
  distortionAmount: { min: 0, max: 1, step: 0.01 },
} as const

export type ControllableParameter = keyof typeof PARAMETER_RANGES

export const defaultSynthParameters: SynthParameters = {
  mode: 'subtractive',
  oscillator: 'sawtooth',
  detune: 8,
  pulseWidth: 0.5,
  cutoff: 3200,
  resonance: 0.7,
  attack: 0.01,
  decay: 0.25,
  sustain: 0.55,
  release: 0.8,
  fmAlgorithm: 1,
  fmRatio: 1,
  fmModulationIndex: 2.5,
  delayMix: 0.12,
  reverbMix: 0.18,
  chorusMix: 0.08,
  distortionAmount: 0,
}

function finiteNumber(value: unknown, fallback: number, min: number, max: number): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : fallback
}

function enumValue<T extends string>(value: unknown, values: readonly T[], fallback: T): T {
  return values.includes(value as T) ? (value as T) : fallback
}

/** Clamp and validate parameters crossing the UI/worklet boundary. */
export function sanitizeParameters(input: Partial<SynthParameters> = {}): SynthParameters {
  const defaults = defaultSynthParameters
  return {
    mode: enumValue(input.mode, SYNTHESIS_MODES, defaults.mode),
    oscillator: enumValue(input.oscillator, OSCILLATOR_TYPES, defaults.oscillator),
    detune: finiteNumber(input.detune, defaults.detune, 0, 50),
    pulseWidth: finiteNumber(input.pulseWidth, defaults.pulseWidth, 0.05, 0.95),
    cutoff: finiteNumber(input.cutoff, defaults.cutoff, 40, 18000),
    resonance: finiteNumber(input.resonance, defaults.resonance, 0.1, 20),
    attack: finiteNumber(input.attack, defaults.attack, 0.001, 5),
    decay: finiteNumber(input.decay, defaults.decay, 0.001, 5),
    sustain: finiteNumber(input.sustain, defaults.sustain, 0, 1),
    release: finiteNumber(input.release, defaults.release, 0.01, 8),
    fmAlgorithm: Math.round(
      finiteNumber(input.fmAlgorithm, defaults.fmAlgorithm, 1, FM_ALGORITHM_COUNT),
    ),
    fmRatio: finiteNumber(input.fmRatio, defaults.fmRatio, 0.25, 4),
    fmModulationIndex: finiteNumber(input.fmModulationIndex, defaults.fmModulationIndex, 0, 12),
    delayMix: finiteNumber(input.delayMix, defaults.delayMix, 0, 1),
    reverbMix: finiteNumber(input.reverbMix, defaults.reverbMix, 0, 1),
    chorusMix: finiteNumber(input.chorusMix, defaults.chorusMix, 0, 1),
    distortionAmount: finiteNumber(input.distortionAmount, defaults.distortionAmount, 0, 1),
  }
}
