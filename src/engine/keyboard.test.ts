import { describe, expect, it } from 'vitest'
import {
  getComputerKeyOffset,
  midiNoteAt,
  midiNoteToFrequency,
  midiNoteToName,
  WHITE_KEYS,
} from './keyboard'

describe('Phase 1 computer keyboard', () => {
  it('uses the documented A–L white-key layout', () => {
    expect(WHITE_KEYS.map((key) => key.code)).toEqual([
      'KeyA',
      'KeyS',
      'KeyD',
      'KeyF',
      'KeyG',
      'KeyH',
      'KeyJ',
      'KeyK',
      'KeyL',
    ])
    expect(getComputerKeyOffset('KeyA')).toBe(0)
    expect(getComputerKeyOffset('KeyW')).toBe(1)
    expect(getComputerKeyOffset('KeyU')).toBe(10)
    expect(getComputerKeyOffset('Space')).toBeUndefined()
  })

  it('transposes computer keys with the selected octave', () => {
    expect(midiNoteAt(4, 0)).toBe(60)
    expect(midiNoteAt(4, 14)).toBe(74)
    expect(midiNoteAt(5, 0)).toBe(72)
  })

  it('converts MIDI notes to frequencies and display names', () => {
    expect(midiNoteToFrequency(69)).toBe(440)
    expect(midiNoteToFrequency(60)).toBeCloseTo(261.626, 3)
    expect(midiNoteToName(60)).toBe('C4')
    expect(midiNoteToName(61)).toBe('C#4')
    expect(midiNoteToName(127)).toBe('G9')
  })
})
