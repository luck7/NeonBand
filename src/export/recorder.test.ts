import { afterEach, describe, expect, it, vi } from 'vitest'
import { RealTimeRecorder } from './recorder'

class FakeMediaRecorder {
  static isTypeSupported = vi.fn(() => true)
  state: RecordingState = 'inactive'
  ondataavailable: ((event: BlobEvent) => void) | null = null
  onstop: (() => void) | null = null
  onerror: (() => void) | null = null

  constructor(
    public readonly stream: MediaStream,
    public readonly options: MediaRecorderOptions,
  ) {}

  start(): void {
    this.state = 'recording'
  }

  stop(): void {
    this.state = 'inactive'
    this.ondataavailable?.({ data: new Blob(['opus']) } as BlobEvent)
    this.onstop?.()
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('real-time recorder', () => {
  it('records WebM/Opus chunks and resolves the final blob', async () => {
    vi.stubGlobal('MediaRecorder', FakeMediaRecorder)
    const stream = {} as MediaStream
    const chunks: Blob[] = []
    const recorder = new RealTimeRecorder({ stream, onChunk: (chunk) => chunks.push(chunk) })
    recorder.start()
    expect(RealTimeRecorder.isSupported()).toBe(true)
    await expect(recorder.stop()).resolves.toMatchObject({ type: 'audio/webm;codecs=opus' })
    expect(chunks).toHaveLength(1)
  })

  it('reports unsupported browsers without starting', () => {
    vi.stubGlobal('MediaRecorder', undefined)
    expect(() => new RealTimeRecorder({ stream: {} as MediaStream }).start()).toThrow(
      'WebM/Opus recording is not supported',
    )
  })
})
