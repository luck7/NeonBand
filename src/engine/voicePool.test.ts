import { describe, expect, it } from 'vitest'
import { VoicePool, type PoolableVoice } from './voicePool'

function makeVoice(note: number, age: number): PoolableVoice {
  return { note, age, held: true, active: true }
}

describe('VoicePool', () => {
  it('does not allocate a second voice for an already held pitch', () => {
    const pool = new VoicePool<PoolableVoice>(2)
    const first = pool.allocate(60, (note) => makeVoice(note, 1))
    const duplicate = pool.allocate(60, (note) => makeVoice(note, 2))
    expect(first.created).toBe(true)
    expect(duplicate.created).toBe(false)
    expect(duplicate.voice).toBe(first.voice)
    expect(pool.size).toBe(1)
  })

  it('steals the oldest held voice when the pool is full', () => {
    const pool = new VoicePool<PoolableVoice>(2)
    pool.allocate(60, (note) => makeVoice(note, 1))
    pool.allocate(62, (note) => makeVoice(note, 2))
    const allocation = pool.allocate(64, (note) => makeVoice(note, 3))
    expect(allocation.stolen).toBe(true)
    expect(pool.values().map((voice) => voice.note)).toEqual([60, 64])
  })

  it('reuses a released tail before stealing a held voice', () => {
    const pool = new VoicePool<PoolableVoice>(2)
    pool.allocate(60, (note) => makeVoice(note, 1))
    pool.allocate(62, (note) => makeVoice(note, 2))
    pool.release(60)
    const allocation = pool.allocate(64, (note) => makeVoice(note, 3))
    expect(allocation.stolen).toBe(true)
    expect(pool.values().map((voice) => voice.note)).toEqual([64, 62])
    expect(pool.values()[1].held).toBe(true)
  })

  it('steals the oldest held voice when no released tail is available', () => {
    const pool = new VoicePool<PoolableVoice>(3)
    pool.allocate(60, (note) => makeVoice(note, 1))
    pool.allocate(62, (note) => makeVoice(note, 3))
    pool.allocate(64, (note) => makeVoice(note, 2))
    pool.allocate(65, (note) => makeVoice(note, 4))
    expect(pool.values().map((voice) => voice.note)).toEqual([60, 65, 64])
  })

  it('cleans up silent voices and releases all held notes', () => {
    const pool = new VoicePool<PoolableVoice>(2)
    const first = pool.allocate(60, (note) => makeVoice(note, 1)).voice
    pool.allocate(62, (note) => makeVoice(note, 2))
    expect(pool.releaseAll()).toHaveLength(2)
    expect(pool.values().every((voice) => !voice.held)).toBe(true)
    first.active = false
    pool.cleanup()
    expect(pool.size).toBe(1)
  })

  it('validates the pool capacity', () => {
    expect(() => new VoicePool(0)).toThrow()
  })
})
