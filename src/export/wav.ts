export const WAV_SAMPLE_RATE = 44100
export const WAV_BIT_DEPTH = 16

function writeAscii(view: DataView, offset: number, value: string): void {
  for (let index = 0; index < value.length; index += 1)
    view.setUint8(offset + index, value.charCodeAt(index))
}

/** Encode an AudioBuffer as RIFF/WAVE 16-bit PCM bytes. */
export function encodeWav(buffer: AudioBuffer): ArrayBuffer {
  const channels = Math.max(1, Math.min(2, buffer.numberOfChannels))
  const frames = buffer.length
  const bytesPerSample = WAV_BIT_DEPTH / 8
  const dataBytes = frames * channels * bytesPerSample
  const arrayBuffer = new ArrayBuffer(44 + dataBytes)
  const view = new DataView(arrayBuffer)
  writeAscii(view, 0, 'RIFF')
  view.setUint32(4, 36 + dataBytes, true)
  writeAscii(view, 8, 'WAVE')
  writeAscii(view, 12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, channels, true)
  view.setUint32(24, buffer.sampleRate, true)
  view.setUint32(28, buffer.sampleRate * channels * bytesPerSample, true)
  view.setUint16(32, channels * bytesPerSample, true)
  view.setUint16(34, WAV_BIT_DEPTH, true)
  writeAscii(view, 36, 'data')
  view.setUint32(40, dataBytes, true)

  const channelData = Array.from({ length: channels }, (_, channel) =>
    buffer.getChannelData(channel),
  )
  let offset = 44
  for (let frame = 0; frame < frames; frame += 1) {
    for (let channel = 0; channel < channels; channel += 1) {
      const sample = Math.max(-1, Math.min(1, channelData[channel][frame] || 0))
      const value = sample < 0 ? sample * 0x8000 : sample * 0x7fff
      view.setInt16(offset, Math.round(value), true)
      offset += 2
    }
  }
  return arrayBuffer
}

/** Encode an AudioBuffer as a downloadable RIFF/WAVE Blob. */
export function audioBufferToWav(buffer: AudioBuffer): Blob {
  return new Blob([encodeWav(buffer)], { type: 'audio/wav' })
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  URL.revokeObjectURL(url)
}
