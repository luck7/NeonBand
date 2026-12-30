import { describe, expect, it } from 'vitest'
import { parseSfz, parseSf2, parseSoundPack, pcm16ToAudioBuffer } from './sf2'

function ascii(value: string): number[] {
  return [...value].map((character) => character.charCodeAt(0))
}
function u16(value: number): number[] {
  return [value & 255, value >> 8]
}
function u32(value: number): number[] {
  return [value & 255, (value >> 8) & 255, (value >> 16) & 255, value >>> 24]
}
function chunk(id: string, data: number[]): number[] {
  return [...ascii(id), ...u32(data.length), ...data, ...(data.length % 2 ? [0] : [])]
}
function list(id: string, data: number[]): number[] {
  return [...ascii('LIST'), ...u32(data.length + 4), ...ascii(id), ...data]
}

function fixtureSf2(): ArrayBuffer {
  const phdr = [
    ...ascii('Piano'.padEnd(20, '\0')),
    ...u16(0),
    ...u16(0),
    ...u16(0),
    ...u32(0),
    ...u32(0),
    ...u32(0),
    ...ascii('EOP'.padEnd(20, '\0')),
    ...u16(0),
    ...u16(0),
    ...u16(1),
    ...u32(0),
    ...u32(0),
    ...u32(0),
  ]
  const pbag = [...u16(0), ...u16(0), ...u16(1), ...u16(0)]
  const pgen = [...u16(41), ...u16(0), ...u16(0), ...u16(0)]
  const inst = [
    ...ascii('Piano'.padEnd(20, '\0')),
    ...u16(0),
    ...ascii('EOI'.padEnd(20, '\0')),
    ...u16(1),
  ]
  const ibag = [...u16(0), ...u16(0), ...u16(2), ...u16(0)]
  const igen = [...u16(43), ...u16(0x3c00), ...u16(53), ...u16(0), ...u16(0), ...u16(0)]
  const shdr = [
    ...ascii('Kick'.padEnd(20, '\0')),
    ...u32(0),
    ...u32(4),
    ...u32(0),
    ...u32(0),
    ...u32(22050),
    36,
    0,
    ...u16(0),
    ...u16(1),
    ...ascii('EOS'.padEnd(20, '\0')),
    ...u32(0),
    ...u32(0),
    ...u32(0),
    ...u32(0),
    ...u32(0),
    0,
    0,
    ...u16(0),
    ...u16(1),
  ]
  const pdta = list('pdta', [
    ...chunk('phdr', phdr),
    ...chunk('pbag', pbag),
    ...chunk('pmod', []),
    ...chunk('pgen', pgen),
    ...chunk('inst', inst),
    ...chunk('ibag', ibag),
    ...chunk('imod', []),
    ...chunk('igen', igen),
    ...chunk('shdr', shdr),
  ])
  const body = [
    ...ascii('sfbk'),
    ...list('sdta', chunk('smpl', [0, 0, 255, 127, 0, 128, 0, 0, ...Array(92).fill(0)])),
    ...pdta,
  ]
  return new Uint8Array([...ascii('RIFF'), ...u32(body.length), ...body]).buffer
}

describe('sampling packs', () => {
  it('parses SF2 sample headers and instrument key ranges', () => {
    const pack = parseSf2(fixtureSf2())
    expect(pack.format).toBe('sf2')
    expect(pack.samples).toHaveLength(1)
    expect(pack.samples[0].sampleRate).toBe(22050)
    expect(pack.regions[0]).toMatchObject({ sample: 'Kick', lowKey: 0, highKey: 60, rootKey: 36 })
    expect(new Uint8Array(pack.samples[0].data)[2]).toBe(255)
  })

  it('parses SFZ regions and relative sample names', () => {
    const pack = parseSfz(
      '<region> sample=kicks/kick.wav lokey=36 hikey=38 pitch_keycenter=36\n<region> sample=snare.wav tune=-100 loop_mode=1',
      'pack',
    )
    expect(pack.regions).toHaveLength(2)
    expect(pack.regions[0]).toMatchObject({
      sample: 'pack/kicks/kick.wav',
      lowKey: 36,
      highKey: 38,
      rootKey: 36,
    })
    expect(pack.regions[1]).toMatchObject({ tuning: -100, loopMode: true })
    expect(
      parseSoundPack(
        new TextEncoder().encode('<region> sample=a.wav').buffer as ArrayBuffer,
        'test.SFZ',
      ).regions[0].sample,
    ).toBe('a.wav')
  })

  it('supports quoted sample paths and note-name key ranges', () => {
    const pack = parseSfz(
      '<global> pitch_keycenter=c4\n<region> sample="kicks/kick drum.wav" lokey=c2 hikey=d2',
    )
    expect(pack.regions[0]).toMatchObject({
      sample: 'kicks/kick drum.wav',
      rootKey: 60,
      lowKey: 36,
      highKey: 38,
    })
  })

  it('converts signed 16-bit SF2 PCM into floating-point audio', () => {
    const channel = new Float32Array(2)
    const context = {
      createBuffer: (_channels: number, length: number) => ({
        getChannelData: () => channel.subarray(0, length),
      }),
    } as unknown as BaseAudioContext
    const data = new Uint8Array([0, 0, 255, 127]).buffer as ArrayBuffer
    const buffer = pcm16ToAudioBuffer(context, data, 22050)
    expect([...buffer.getChannelData(0)]).toEqual([0, 32767 / 32768])
  })

  it('rejects unsupported formats and malformed SF2', () => {
    expect(() => parseSoundPack(new ArrayBuffer(4), 'x.wav')).toThrow('Only .sf2 and .sfz')
    expect(() => parseSf2(new ArrayBuffer(12))).toThrow('Invalid SF2')
  })
})
