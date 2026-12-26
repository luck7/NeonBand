export type OscillatorType = 'sine' | 'square' | 'sawtooth' | 'triangle'

export interface SynthPreset {
  id: string
  name: string
  oscillator: OscillatorType
  gain: number
}

export const defaultPreset: SynthPreset = {
  id: 'default',
  name: 'Default Sine',
  oscillator: 'sine',
  gain: 0.2,
}
