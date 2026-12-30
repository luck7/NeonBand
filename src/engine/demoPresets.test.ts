import { describe, expect, it } from 'vitest'
import { DEMO_PRESETS, DEMO_PRESET_DESCRIPTIONS } from './demoPresets'
import { sanitizePreset } from './presets'

describe('Phase 6 demo presets', () => {
  it('provides three complete, valid demo sounds', () => {
    expect(DEMO_PRESETS).toHaveLength(3)
    expect(new Set(DEMO_PRESETS.map((preset) => preset.id)).size).toBe(3)
    for (const preset of DEMO_PRESETS) {
      expect(sanitizePreset(preset)).toEqual(preset)
      expect(preset.pattern.notes.some(Boolean)).toBe(true)
      expect(DEMO_PRESET_DESCRIPTIONS[preset.id]).toBeTruthy()
    }
    expect(DEMO_PRESETS.some((preset) => preset.modulation.routes.length > 0)).toBe(true)
  })
})
