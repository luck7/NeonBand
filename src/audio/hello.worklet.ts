/**
 * HelloWorklet - minimal AudioWorkletProcessor proving the Vite+TS+Worklet path.
 *
 * Receives messages from the main thread:
 *   { type: 'note-on', frequency: number, gain?: number }
 *   { type: 'note-off' }
 *   { type: 'set-frequency', frequency: number }
 *   { type: 'set-gain', gain: number }
 *
 * Outputs a sine wave with a short fade to avoid clicks.
 */

type NoteOnMessage = { type: 'note-on'; frequency: number; gain?: number }
type NoteOffMessage = { type: 'note-off' }
type SetFrequencyMessage = { type: 'set-frequency'; frequency: number }
type SetGainMessage = { type: 'set-gain'; gain: number }

type WorkletMessage = NoteOnMessage | NoteOffMessage | SetFrequencyMessage | SetGainMessage

class HelloProcessor extends AudioWorkletProcessor {
  private phase = 0
  private frequency = 440
  private targetGain = 0
  private currentGain = 0
  private readonly fadePerSample: number

  constructor() {
    super()
    // ~5ms fade to avoid clicks
    this.fadePerSample = 1 / (sampleRate * 0.005)

    this.port.onmessage = (event: MessageEvent<WorkletMessage>) => {
      const data = event.data
      switch (data.type) {
        case 'note-on':
          this.frequency = data.frequency
          this.targetGain = clamp(data.gain ?? 0.2, 0, 1)
          break
        case 'note-off':
          this.targetGain = 0
          break
        case 'set-frequency':
          this.frequency = data.frequency
          break
        case 'set-gain':
          this.targetGain = clamp(data.gain, 0, 1)
          break
      }
    }
  }

  process(_inputs: Float32Array[][], outputs: Float32Array[][]): boolean {
    const output = outputs[0]
    if (!output || output.length === 0) return true

    const channel = output[0]
    const phaseIncrement = (2 * Math.PI * this.frequency) / sampleRate

    for (let i = 0; i < channel.length; i++) {
      // Linear fade toward target gain
      if (this.currentGain < this.targetGain) {
        this.currentGain = Math.min(this.targetGain, this.currentGain + this.fadePerSample)
      } else if (this.currentGain > this.targetGain) {
        this.currentGain = Math.max(this.targetGain, this.currentGain - this.fadePerSample)
      }

      channel[i] = Math.sin(this.phase) * this.currentGain
      this.phase += phaseIncrement
      if (this.phase >= 2 * Math.PI) {
        this.phase -= 2 * Math.PI
      }
    }

    // Mirror to any additional channels (e.g. stereo)
    for (let ch = 1; ch < output.length; ch++) {
      output[ch].set(channel)
    }

    return true
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

registerProcessor('hello-processor', HelloProcessor)

export {}
