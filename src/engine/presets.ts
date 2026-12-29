import {
  defaultModulationMatrix,
  sanitizeModulationMatrix,
  type ModulationMatrix,
} from './modulation'
import { createEmptyPattern, sanitizeSequencerPattern, type SequencerPattern } from './sequencer'
import { defaultSynthParameters, sanitizeParameters, type SynthParameters } from './synthParameters'

export interface SynthPreset {
  version: 1
  id: string
  name: string
  parameters: SynthParameters
  modulation: ModulationMatrix
  pattern: SequencerPattern
}

export const PRESET_STORAGE_KEY = 'neonband.presets.v1'
export const PRESET_DATABASE_NAME = 'neonband-presets'
export const PRESET_OBJECT_STORE = 'presets'

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function makeId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID()
  return `preset-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
}

export function createPreset(
  name: string,
  parameters: Partial<SynthParameters> = {},
  modulation: ModulationMatrix = defaultModulationMatrix,
  pattern: SequencerPattern = createEmptyPattern(),
  id = makeId(),
): SynthPreset {
  return {
    version: 1,
    id,
    name: name.trim() || 'Untitled Preset',
    parameters: sanitizeParameters({ ...defaultSynthParameters, ...parameters }),
    modulation: sanitizeModulationMatrix(modulation),
    pattern: sanitizeSequencerPattern(pattern),
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Accept only versioned preset data; malformed imports never reach the engine. */
export function sanitizePreset(input: unknown): SynthPreset {
  if (!isRecord(input) || input.version !== 1) {
    throw new Error('Not a NeonBand version 1 preset')
  }
  if (typeof input.id !== 'string' || !input.id.trim()) throw new Error('Preset id is missing')
  if (typeof input.name !== 'string' || !input.name.trim())
    throw new Error('Preset name is missing')
  if (!isRecord(input.parameters)) throw new Error('Preset parameters are missing')
  return {
    version: 1,
    id: input.id.slice(0, 200),
    name: input.name.trim().slice(0, 80),
    parameters: sanitizeParameters(input.parameters as Partial<SynthParameters>),
    modulation: sanitizeModulationMatrix(input.modulation),
    pattern: sanitizeSequencerPattern(input.pattern),
  }
}

export function serializePreset(preset: SynthPreset): string {
  return JSON.stringify(sanitizePreset(preset), null, 2)
}

export function parsePresetJson(json: string): SynthPreset {
  let value: unknown
  try {
    value = JSON.parse(json)
  } catch {
    throw new Error('Invalid JSON')
  }
  return sanitizePreset(value)
}

const builtinDefinitions: ReadonlyArray<{
  id: string
  name: string
  parameters: Partial<SynthParameters>
}> = [
  { id: 'init-subtractive', name: 'Init Subtractive', parameters: {} },
  {
    id: 'warm-fm',
    name: 'Warm FM',
    parameters: {
      mode: 'fm',
      fmAlgorithm: 5,
      fmRatio: 1,
      fmModulationIndex: 1.8,
      attack: 0.08,
      decay: 0.8,
      sustain: 0.45,
      release: 1.8,
      cutoff: 5200,
      reverbMix: 0.28,
    },
  },
  {
    id: 'pulse-pluck',
    name: 'Pulse Pluck',
    parameters: {
      oscillator: 'pulse',
      pulseWidth: 0.28,
      detune: 3,
      cutoff: 4200,
      resonance: 3.5,
      attack: 0.005,
      decay: 0.18,
      sustain: 0,
      release: 0.35,
      delayMix: 0.2,
    },
  },
]

export const BUILT_IN_PRESETS: readonly SynthPreset[] = builtinDefinitions.map((definition) =>
  createPreset(
    definition.name,
    definition.parameters,
    defaultModulationMatrix,
    createEmptyPattern(),
    definition.id,
  ),
)

function readLocal(storage: Storage | null): SynthPreset[] {
  if (!storage) return []
  try {
    const raw = storage.getItem(PRESET_STORAGE_KEY)
    if (!raw) return []
    const value: unknown = JSON.parse(raw)
    if (!Array.isArray(value)) return []
    return value.flatMap((entry) => {
      try {
        return [sanitizePreset(entry)]
      } catch {
        return []
      }
    })
  } catch {
    return []
  }
}

function writeLocal(storage: Storage | null, presets: readonly SynthPreset[]): boolean {
  if (!storage) return false
  try {
    storage.setItem(PRESET_STORAGE_KEY, JSON.stringify(presets))
    return true
  } catch {
    return false
  }
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'))
  })
}

function openDatabase(factory: IDBFactory): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = factory.open(PRESET_DATABASE_NAME, 1)
    request.onupgradeneeded = () => {
      const database = request.result
      if (!database.objectStoreNames.contains(PRESET_OBJECT_STORE)) {
        database.createObjectStore(PRESET_OBJECT_STORE, { keyPath: 'id' })
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('Unable to open IndexedDB'))
    request.onblocked = () => reject(new Error('IndexedDB upgrade blocked'))
  })
}

async function withPresetStore<T>(
  factory: IDBFactory,
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const database = await openDatabase(factory)
  try {
    const transaction = database.transaction(PRESET_OBJECT_STORE, mode)
    return await requestResult(operation(transaction.objectStore(PRESET_OBJECT_STORE)))
  } finally {
    database.close()
  }
}

export interface PresetStoreResult {
  localStorage: boolean
  indexedDB: boolean
}

function browserLocalStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null
  } catch {
    return null
  }
}

function browserIndexedDB(): IDBFactory | null {
  try {
    return typeof indexedDB !== 'undefined' ? indexedDB : null
  } catch {
    return null
  }
}

/** Browser persistence with independent localStorage and IndexedDB fallbacks. */
export class PresetStore {
  constructor(
    private readonly local: Storage | null = browserLocalStorage(),
    private readonly idb: IDBFactory | null = browserIndexedDB(),
  ) {}

  async save(input: SynthPreset): Promise<PresetStoreResult> {
    const preset = sanitizePreset(input)
    const localPresets = readLocal(this.local).filter((entry) => entry.id !== preset.id)
    localPresets.push(preset)
    const localStorage = writeLocal(this.local, localPresets)

    let indexedDB = false
    if (this.idb) {
      try {
        await withPresetStore(this.idb, 'readwrite', (store) => store.put(preset))
        indexedDB = true
      } catch {
        // localStorage remains usable when IndexedDB is blocked or unavailable.
      }
    }
    if (!localStorage && !indexedDB) throw new Error('Unable to save preset in browser storage')
    return { localStorage, indexedDB }
  }

  async list(): Promise<SynthPreset[]> {
    const localPresets = readLocal(this.local)
    let indexedPresets: SynthPreset[] = []
    if (this.idb) {
      try {
        const values = await withPresetStore(this.idb, 'readonly', (store) => store.getAll())
        indexedPresets = values.flatMap((value) => {
          try {
            return [sanitizePreset(value)]
          } catch {
            return []
          }
        })
      } catch {
        // A blocked database should not hide presets in localStorage.
      }
    }
    const merged = new Map<string, SynthPreset>()
    for (const preset of [...localPresets, ...indexedPresets]) merged.set(preset.id, preset)
    return [...merged.values()].sort((a, b) => a.name.localeCompare(b.name))
  }

  async delete(id: string): Promise<void> {
    const remaining = readLocal(this.local).filter((preset) => preset.id !== id)
    writeLocal(this.local, remaining)
    if (!this.idb) return
    try {
      await withPresetStore(this.idb, 'readwrite', (store) => store.delete(id))
    } catch {
      // Deleting the local copy is still useful if IndexedDB is unavailable.
    }
  }
}

export function downloadPresetJson(preset: SynthPreset): void {
  const blob = new Blob([serializePreset(preset)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `${preset.name.replace(/[^a-z0-9_-]+/gi, '-') || 'neonband-preset'}.json`
  anchor.click()
  URL.revokeObjectURL(url)
}

export function cloneBuiltInPreset(id: string): SynthPreset {
  const preset = BUILT_IN_PRESETS.find((candidate) => candidate.id === id)
  if (!preset) throw new Error(`Unknown built-in preset: ${id}`)
  return clone(preset)
}
