import { describe, expect, it } from 'vitest'
import {
  BUILT_IN_PRESETS,
  cloneBuiltInPreset,
  createPreset,
  parsePresetJson,
  PRESET_STORAGE_KEY,
  PresetStore,
  sanitizePreset,
  serializePreset,
} from './presets'

function memoryStorage(): Storage {
  const values = new Map<string, string>()
  return {
    get length() {
      return values.size
    },
    clear: () => values.clear(),
    getItem: (key) => values.get(key) ?? null,
    key: (index) => [...values.keys()][index] ?? null,
    removeItem: (key) => values.delete(key),
    setItem: (key, value) => values.set(key, value),
  } as Storage
}

describe('presets', () => {
  it('provides valid, independent built-in presets', () => {
    expect(BUILT_IN_PRESETS.length).toBeGreaterThanOrEqual(3)
    expect(new Set(BUILT_IN_PRESETS.map((preset) => preset.id)).size).toBe(BUILT_IN_PRESETS.length)
    const preset = cloneBuiltInPreset('warm-fm')
    preset.parameters.cutoff = 40
    expect(cloneBuiltInPreset('warm-fm').parameters.cutoff).not.toBe(40)
  })

  it('round-trips JSON and rejects malformed data', () => {
    const preset = createPreset('Test', { cutoff: 1234 })
    expect(parsePresetJson(serializePreset(preset))).toEqual(preset)
    expect(() => parsePresetJson('{')).toThrow('Invalid JSON')
    expect(() => sanitizePreset({ version: 2 })).toThrow()
  })

  it('falls back to localStorage when IndexedDB is unavailable', async () => {
    const storage = memoryStorage()
    const idb = {
      open: () => {
        throw new Error('blocked')
      },
    } as unknown as IDBFactory
    const store = new PresetStore(storage, idb)
    const preset = createPreset('Fallback', {}, undefined, undefined, 'fallback-id')
    await expect(store.save(preset)).resolves.toEqual({ localStorage: true, indexedDB: false })
    await expect(store.list()).resolves.toEqual([preset])
  })

  it('saves, lists, and deletes presets in localStorage', async () => {
    const storage = memoryStorage()
    const store = new PresetStore(storage, null)
    const preset = createPreset('Stored', { reverbMix: 0.4 }, undefined, undefined, 'stored-id')
    await expect(store.save(preset)).resolves.toEqual({ localStorage: true, indexedDB: false })
    expect(storage.getItem(PRESET_STORAGE_KEY)).toContain('stored-id')
    await expect(store.list()).resolves.toEqual([preset])
    await store.delete(preset.id)
    await expect(store.list()).resolves.toEqual([])
  })
})
