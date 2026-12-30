import { describe, expect, it } from 'vitest'
import { encodeWav } from './wav'

function audioBuffer(samples: number[][]): AudioBuffer {
  const channels = samples.map((data) => new Float32Array(data))
  return {
    numberOfChannels: channels.length,
    length: channels[0]?.length ?? 0,
    sampleRate: 44100,
    getChannelData: (channel: number) => channels[channel],
  } as AudioBuffer
}

describe('WAV export', () => {
  it('writes a 44.1 kHz, 16-bit stereo PCM file with clipping', () => {
    const buffer = encodeWav(
      audioBuffer([
        [0, 1, -1],
        [0.5, -0.5, 2],
      ]),
    )
    const view = new DataView(buffer)
    expect(String.fromCharCode(...new Uint8Array(buffer, 0, 4))).toBe('RIFF')
    expect(view.getUint32(24, true)).toBe(44100)
    expect(view.getUint16(22, true)).toBe(2)
    expect(view.getUint16(34, true)).toBe(16)
    expect(view.getUint32(40, true)).toBe(12)
    expect(view.getInt16(44, true)).toBe(0)
    expect(view.getInt16(46, true)).toBe(16384)
    expect(view.getInt16(48, true)).toBe(32767)
    expect(view.getInt16(52, true)).toBe(-32768)
    expect(view.getInt16(54, true)).toBe(32767)
  })
})
