import type { FaustEngineId, FaustDspMeta, FaustVoiceId } from '../engine/faust'
import type { ModulationMatrix } from '../engine/modulation'
import type { SynthParameters } from '../engine/synthParameters'

export type SynthWorkletMessage =
  | { type: 'note-on'; note: number; velocity: number; frame?: number }
  | { type: 'note-off'; note: number; frame?: number }
  | { type: 'all-notes-off' }
  | { type: 'parameters'; parameters: SynthParameters }
  | { type: 'modulation'; matrix: ModulationMatrix }
  | { type: 'benchmark'; enabled: boolean }
  | { type: 'faust-voice'; voice: FaustEngineId }
  | {
      type: 'faust-load'
      voice: FaustVoiceId
      metadata: FaustDspMeta
      wasm: ArrayBuffer
    }
  | { type: 'faust-bridge'; sharedBuffer?: SharedArrayBuffer }
  | { type: 'faust-capture-block'; requestId: number }
  | { type: 'faust-ready'; voice: FaustVoiceId }
  | { type: 'faust-error'; voice: FaustVoiceId; message: string }

export interface SynthBenchmarkResult {
  type: 'benchmark-result'
  msPerBlock: number
  blocks: number
  sampleRate: number
}

export interface FaustBlockResult {
  type: 'faust-block'
  requestId?: number
  block: Float32Array
  shared: boolean
}
