import { describe, expect, it } from 'vitest'
import {
  createEmptyPattern,
  sanitizeSequencerPattern,
  setPatternBpm,
  setPatternNote,
  setStepVelocity,
  STEPS_PER_PATTERN,
  ToneTransport,
  toggleStep,
} from './sequencer'

describe('16-step sequencer', () => {
  it('toggles steps and normalizes note, BPM, and velocity', () => {
    let pattern = createEmptyPattern()
    expect(pattern.notes).toHaveLength(STEPS_PER_PATTERN)
    const toggled = toggleStep(pattern, 3)
    expect(toggled.changed).toBe(true)
    pattern = toggled.pattern
    expect(pattern.notes[3]).toBe(true)
    pattern = setPatternNote(pattern, 999)
    pattern = setPatternBpm(pattern, 999)
    pattern = setStepVelocity(pattern, 3, 999)
    expect(pattern.note).toBe(127)
    expect(pattern.bpm).toBe(240)
    expect(pattern.velocities[3]).toBe(127)
    expect(setStepVelocity(pattern, 3, Number.NaN)).toBe(pattern)
    expect(toggleStep(pattern, -1).changed).toBe(false)
  })

  it('sanitizes imported patterns to exactly 16 steps', () => {
    const pattern = sanitizeSequencerPattern({ notes: [true], velocities: [0], bpm: -10 })
    expect(pattern.notes).toHaveLength(16)
    expect(pattern.notes[0]).toBe(true)
    expect(pattern.notes[1]).toBe(false)
    expect(pattern.velocities[0]).toBe(1)
    expect(pattern.bpm).toBe(30)
  })

  it('schedules note on/off events using audio time and wraps after 16 steps', () => {
    let pattern = createEmptyPattern()
    pattern = setPatternBpm(pattern, 120)
    pattern = setPatternNote(pattern, 64)
    pattern = {
      ...pattern,
      notes: pattern.notes.map((_note, index) => index === 0 || index === 15),
    }
    const transport = new ToneTransport()
    transport.start(1)
    const first = transport.schedule(pattern, 1, 0.01)
    expect(first).toHaveLength(2)
    expect(first[0]).toMatchObject({ step: 0, note: 64, noteOn: true, time: 1 })
    expect(first[1]).toMatchObject({ step: 0, note: 64, noteOn: false })

    transport.start(1, 15)
    const last = transport.schedule(pattern, 1, 0.01)
    expect(last[0]).toMatchObject({ step: 15, note: 64 })
    const wrapped = transport.schedule(pattern, 1.125, 0.01)
    expect(wrapped[0]).toMatchObject({ step: 0, noteOn: true })
    expect(transport.step).toBe(1)
    transport.stop()
    expect(transport.isPlaying).toBe(false)
    expect(transport.schedule(pattern, 2)).toEqual([])
    expect(() => transport.start(-1)).toThrow(RangeError)
    expect(() => transport.start(0, 1.5)).toThrow(RangeError)
    transport.start(0)
    expect(() => transport.schedule(pattern, 0, 0.1, 0)).toThrow(RangeError)
  })
})
