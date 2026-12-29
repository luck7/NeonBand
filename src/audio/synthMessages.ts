import type { ModulationMatrix } from '../engine/modulation'
import type { SynthParameters } from '../engine/synthParameters'

export type SynthWorkletMessage =
  | { type: 'note-on'; note: number; velocity: number }
  | { type: 'note-off'; note: number }
  | { type: 'all-notes-off' }
  | { type: 'parameters'; parameters: SynthParameters }
  | { type: 'modulation'; matrix: ModulationMatrix }
  | { type: 'benchmark'; enabled: boolean }

export interface SynthBenchmarkResult {
  type: 'benchmark-result'
  msPerBlock: number
  blocks: number
  sampleRate: number
}
