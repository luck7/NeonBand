import { IDBFactory } from 'fake-indexeddb'
import { describe, expect, it } from 'vitest'
import { SamplingPackCache } from './cache'

function bytes(value: string): ArrayBuffer {
  return new TextEncoder().encode(value).buffer as ArrayBuffer
}

describe('sampling pack cache', () => {
  it('persists original pack data and external files in IndexedDB', async () => {
    const cache = new SamplingPackCache(new IDBFactory())
    await cache.save('pack-id', 'Kit', 'sfz', bytes('<region> sample=kick.wav'), {
      'kick.wav': bytes('audio'),
    })
    const cached = await cache.get('pack-id')
    expect(cached?.name).toBe('Kit')
    expect(new TextDecoder().decode(cached?.data)).toBe('<region> sample=kick.wav')
    expect(new TextDecoder().decode(cached?.files['kick.wav'])).toBe('audio')
    await expect(cache.list()).resolves.toEqual([
      expect.objectContaining({ id: 'pack-id', name: 'Kit', format: 'sfz' }),
    ])
    await cache.delete('pack-id')
    await expect(cache.get('pack-id')).resolves.toBeNull()
  })

  it('fails clearly when IndexedDB is unavailable', async () => {
    const cache = new SamplingPackCache(null)
    await expect(cache.list()).rejects.toThrow('IndexedDB is unavailable')
  })
})
