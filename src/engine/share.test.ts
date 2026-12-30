import { describe, expect, it } from 'vitest'
import { createPreset } from './presets'
import {
  createPresetShareUrl,
  decodePresetShareToken,
  encodePresetShareToken,
  readSharedPreset,
} from './share'

describe('preset share links', () => {
  it('round-trips Unicode presets and preserves existing URL parameters', () => {
    const preset = createPreset(
      '中文shared preset',
      { cutoff: 4321 },
      undefined,
      undefined,
      'share-id',
    )
    const token = encodePresetShareToken(preset)
    expect(token).toMatch(/^[A-Za-z0-9_-]+$/)
    expect(decodePresetShareToken(token)).toEqual(preset)
    const url = createPresetShareUrl(preset, 'https://example.com/NeonBand/?foo=bar')
    const parsed = new URL(url)
    expect(parsed.searchParams.get('foo')).toBe('bar')
    expect(readSharedPreset(parsed.search)).toEqual(preset)
  })

  it('ignores absent and malformed shared presets', () => {
    expect(readSharedPreset('')).toBeNull()
    expect(readSharedPreset('?preset=not-valid!')).toBeNull()
    expect(() => decodePresetShareToken('not-valid!')).toThrow('Invalid preset share token')
  })
})
