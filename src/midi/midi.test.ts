import { describe, expect, it } from 'vitest'
import { parseMidiMessage } from './midi'

describe('MIDI message parsing', () => {
  it('parses note on and note off messages with their channel', () => {
    expect(parseMidiMessage([0x90, 60, 100])).toEqual({
      type: 'note-on',
      channel: 0,
      note: 60,
      velocity: 100,
    })
    expect(parseMidiMessage([0x92, 64, 0])).toEqual({ type: 'note-off', channel: 2, note: 64 })
    expect(parseMidiMessage([0x80, 60, 0])).toEqual({ type: 'note-off', channel: 0, note: 60 })
  })

  it('recognizes all-notes-off and all-sound-off control messages', () => {
    expect(parseMidiMessage([0xb0, 123, 0])).toEqual({ type: 'all-notes-off', channel: 0 })
    expect(parseMidiMessage([0xb0, 120, 0])).toEqual({ type: 'all-notes-off', channel: 0 })
  })

  it('parses MIDI control-change messages for parameter bindings', () => {
    expect(parseMidiMessage([0xb0, 1, 127])).toEqual({
      type: 'control-change',
      channel: 0,
      controller: 1,
      value: 127,
    })
    expect(parseMidiMessage([0xb2, 20, 64])).toEqual({
      type: 'control-change',
      channel: 2,
      controller: 20,
      value: 64,
    })
  })

  it('ignores incomplete and unrelated messages', () => {
    expect(parseMidiMessage(null)).toBeNull()
    expect(parseMidiMessage([0x90])).toBeNull()
    expect(parseMidiMessage([0x90, 60, 100, 0])).toEqual({
      type: 'note-on',
      channel: 0,
      note: 60,
      velocity: 100,
    })
    expect(parseMidiMessage([0xc0, 10])).toBeNull()
  })
})
