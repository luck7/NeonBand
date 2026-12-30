import type { ModulationMatrix } from './modulation'
import { createPreset, type SynthPreset } from './presets'
import { createEmptyPattern, type SequencerPattern } from './sequencer'

function demoPattern(note: number, bpm: number, steps: readonly number[]): SequencerPattern {
  const pattern = createEmptyPattern()
  pattern.note = note
  pattern.bpm = bpm
  for (const step of steps) {
    pattern.notes[step] = true
    pattern.velocities[step] = 96 + (step % 3) * 8
  }
  return pattern
}

function demoModulation(route?: ModulationMatrix['routes'][number]): ModulationMatrix {
  return {
    lfos: {
      lfo1: { rate: 0.35, shape: 'sine', phase: 0 },
      lfo2: { rate: 3.2, shape: 'triangle', phase: 0.2 },
    },
    routes: route ? [route] : [],
  }
}

/** Curated, self-contained sounds for the Phase 6 demo panel. */
export const DEMO_PRESETS: readonly SynthPreset[] = [
  createPreset(
    'Neon Keys',
    {
      oscillator: 'sawtooth',
      detune: 5,
      cutoff: 3200,
      resonance: 2.4,
      attack: 0.04,
      decay: 0.7,
      sustain: 0.55,
      release: 1.4,
      reverbMix: 0.32,
      delayMix: 0.12,
    },
    demoModulation(),
    demoPattern(60, 112, [0, 2, 4, 7, 8, 11, 14]),
    'demo-neon-keys',
  ),
  createPreset(
    'FM Bell',
    {
      mode: 'fm',
      fmAlgorithm: 5,
      fmRatio: 2.01,
      fmModulationIndex: 2.4,
      attack: 0.005,
      decay: 1.2,
      sustain: 0,
      release: 2.2,
      reverbMix: 0.24,
    },
    demoModulation(),
    demoPattern(72, 96, [0, 4, 8, 12]),
    'demo-fm-bell',
  ),
  createPreset(
    'Analog Drift',
    {
      oscillator: 'sawtooth',
      detune: 9,
      cutoff: 1800,
      resonance: 5.2,
      attack: 0.08,
      decay: 0.5,
      sustain: 0.4,
      release: 0.9,
      chorusMix: 0.28,
    },
    demoModulation({ id: 'demo-analog-lfo', source: 'lfo1', target: 'cutoff', depth: 0.32 }),
    demoPattern(48, 124, [0, 3, 6, 10, 14]),
    'demo-analog-drift',
  ),
]

export const DEMO_PRESET_DESCRIPTIONS: Readonly<Record<string, string>> = {
  'demo-neon-keys': '温暖锯齿波、节奏型延迟与混响',
  'demo-fm-bell': '清脆 FM 钟声与长释放',
  'demo-analog-drift': 'LFO 驱动的模拟滤波漂移',
}
