import { describe, expect, it, vi } from 'vitest'
import { NoteManager } from './noteManager'

function createManager(maxPolyphony = 32) {
  const callbacks = {
    onNoteOn: vi.fn(),
    onNoteOff: vi.fn(),
    onChange: vi.fn(),
  }
  return { manager: new NoteManager(callbacks, maxPolyphony), callbacks }
}

describe('NoteManager', () => {
  it('keeps a shared pitch alive until its last input source releases it', () => {
    const { manager, callbacks } = createManager()
    expect(manager.noteOn('computer:KeyA', 60)).toBe(true)
    expect(manager.noteOn('midi:device:0:60', 60, 0.5)).toBe(true)
    expect(callbacks.onNoteOn).toHaveBeenCalledTimes(1)
    expect(callbacks.onNoteOn).toHaveBeenCalledWith(60, 0.8)

    manager.noteOff('computer:KeyA', 60)
    expect(callbacks.onNoteOff).not.toHaveBeenCalled()
    expect(manager.activeNotes).toEqual([60])

    manager.noteOff('midi:device:0:60', 60)
    expect(callbacks.onNoteOff).toHaveBeenCalledWith(60)
    expect(manager.activeNotes).toEqual([])
  })

  it('ignores duplicate attacks and enforces the polyphony limit', () => {
    const { manager, callbacks } = createManager(2)
    expect(manager.noteOn('one', 60)).toBe(true)
    expect(manager.noteOn('one', 60)).toBe(false)
    expect(manager.noteOn('two', 62)).toBe(true)
    expect(manager.noteOn('three', 64)).toBe(false)
    expect(manager.activeNotes).toEqual([60, 62])
    expect(callbacks.onNoteOn).toHaveBeenCalledTimes(2)
  })

  it('releases only the requested input prefix and releases everything on panic', () => {
    const { manager, callbacks } = createManager()
    manager.noteOn('computer:KeyA', 60)
    manager.noteOn('midi:device:0:62', 62)
    manager.releaseSource('midi:')
    expect(manager.activeNotes).toEqual([60])
    expect(callbacks.onNoteOff).toHaveBeenCalledWith(62)

    manager.releaseAll()
    expect(manager.activeNotes).toEqual([])
    expect(callbacks.onNoteOff).toHaveBeenCalledWith(60)
  })

  it('rejects notes outside the MIDI range', () => {
    const { manager } = createManager()
    expect(manager.noteOn('test', -1)).toBe(false)
    expect(manager.noteOn('test', 128)).toBe(false)
    expect(manager.noteOn('test', 60.5)).toBe(false)
  })
})
