import { describe, expect, it } from 'vitest'
import { midiCcValueToParameter, sanitizeMidiCcBindings } from './midiBindings'

describe('MIDI CC parameter bindings', () => {
  it('maps the complete controller range to parameter limits', () => {
    expect(midiCcValueToParameter(0, 'cutoff')).toBe(40)
    expect(midiCcValueToParameter(127, 'cutoff')).toBe(18000)
    expect(midiCcValueToParameter(64, 'sustain')).toBeCloseTo(0.5, 1)
    expect(midiCcValueToParameter(127, 'fmAlgorithm')).toBe(8)
    expect(midiCcValueToParameter(Number.NaN, 'cutoff')).toBe(40)
  })

  it('drops malformed bindings and keeps one binding per controller', () => {
    expect(
      sanitizeMidiCcBindings([
        { controller: 1, parameter: 'cutoff' },
        { controller: 1, parameter: 'resonance' },
        { controller: 128, parameter: 'cutoff' },
        { controller: 2, parameter: 'not-a-parameter' },
        { controller: 3, parameter: 'toString' },
      ]),
    ).toEqual([{ controller: 1, parameter: 'resonance' }])
  })
})
