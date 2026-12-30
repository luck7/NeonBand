export interface RealTimeRecorderOptions {
  stream: MediaStream
  onChunk?: (blob: Blob) => void
}

export class RealTimeRecorder {
  private recorder: MediaRecorder | null = null
  private chunks: Blob[] = []
  private stopPromise: Promise<Blob> | null = null
  private resolveStop: ((blob: Blob) => void) | null = null
  private rejectStop: ((error: Error) => void) | null = null

  constructor(private readonly options: RealTimeRecorderOptions) {}

  static isSupported(): boolean {
    return (
      typeof MediaRecorder !== 'undefined' &&
      typeof MediaRecorder.isTypeSupported === 'function' &&
      MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
    )
  }

  start(): void {
    if (this.recorder) throw new Error('Recorder is already started')
    if (!RealTimeRecorder.isSupported()) throw new Error('WebM/Opus recording is not supported')
    const recorder = new MediaRecorder(this.options.stream, { mimeType: 'audio/webm;codecs=opus' })
    this.recorder = recorder
    this.chunks = []
    this.stopPromise = new Promise<Blob>((resolve, reject) => {
      this.resolveStop = resolve
      this.rejectStop = reject
    })
    recorder.ondataavailable = (event) => {
      if (!event.data.size) return
      this.chunks.push(event.data)
      this.options.onChunk?.(event.data)
    }
    recorder.onerror = () => {
      this.rejectStop?.(new Error('Audio recording failed'))
    }
    recorder.onstop = () => {
      const blob = new Blob(this.chunks, { type: 'audio/webm;codecs=opus' })
      this.resolveStop?.(blob)
      this.cleanup()
    }
    try {
      recorder.start(1000)
    } catch (error) {
      this.cleanup()
      throw error
    }
  }

  async stop(): Promise<Blob> {
    if (!this.recorder || !this.stopPromise) throw new Error('Recorder is not started')
    const pending = this.stopPromise
    if (this.recorder.state !== 'inactive') this.recorder.stop()
    const blob = await pending
    this.recorder = null
    this.stopPromise = null
    return blob
  }

  cancel(): void {
    // A component unmount may cancel without an awaiting caller; mark the rejection handled.
    this.stopPromise?.catch(() => undefined)
    this.rejectStop?.(new Error('Recording cancelled'))
    if (this.recorder && this.recorder.state !== 'inactive') this.recorder.stop()
    this.cleanup()
  }

  private cleanup(): void {
    this.recorder = null
    this.stopPromise = null
    this.resolveStop = null
    this.rejectStop = null
  }
}
