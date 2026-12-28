import {
  Analyser,
  FeedbackDelay,
  Filter,
  Gain,
  PolySynth,
  Reverb,
  Synth,
  getContext,
  start,
} from 'tone'
import { isValidMidiNote, MAX_POLYPHONY, midiNoteToFrequency } from '../engine/keyboard'

const DEFAULT_VOLUME = 0.65

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

/**
 * Tone.js is used only for the Phase 1 prototype. The graph is:
 * PolySynth -> low-pass filter -> feedback delay -> reverb -> master -> output.
 * Two analysers tap the master without adding another audible output path.
 */
export class SynthEngine {
  private synth: PolySynth<Synth> | null = null
  private filter: Filter | null = null
  private delay: FeedbackDelay | null = null
  private reverb: Reverb | null = null
  private master: Gain | null = null
  private waveformAnalyser: Analyser | null = null
  private spectrumAnalyser: Analyser | null = null
  private initPromise: Promise<void> | null = null
  private volume = DEFAULT_VOLUME

  async init(): Promise<void> {
    // Initialize the real Tone context synchronously in the user gesture.
    getContext()
    if (this.synth) {
      await start()
      return
    }
    if (this.initPromise) return this.initPromise

    this.initPromise = this.doInit()
    try {
      await this.initPromise
    } finally {
      this.initPromise = null
    }
  }

  private async doInit(): Promise<void> {
    // Tone.start() must be called from the user gesture that opens the synth.
    await start()

    const synth = new PolySynth({
      voice: Synth,
      maxPolyphony: MAX_POLYPHONY,
      options: {
        oscillator: { type: 'sawtooth' },
        envelope: { attack: 0.01, decay: 0.18, sustain: 0.45, release: 0.75 },
        volume: -6,
      },
    })
    const filter = new Filter({ frequency: 2200, type: 'lowpass', Q: 0.7 })
    const delay = new FeedbackDelay({ delayTime: '8n', feedback: 0.18, wet: 0.08 })
    const reverb = new Reverb({ decay: 1.8, wet: 0.14 })
    const master = new Gain(this.volume)
    const waveformAnalyser = new Analyser('waveform', 2048)
    const spectrumAnalyser = new Analyser('fft', 2048)

    try {
      synth.connect(filter)
      filter.connect(delay)
      delay.connect(reverb)
      reverb.connect(master)
      master.toDestination()
      master.connect(waveformAnalyser)
      master.connect(spectrumAnalyser)
      await reverb.ready

      this.synth = synth
      this.filter = filter
      this.delay = delay
      this.reverb = reverb
      this.master = master
      this.waveformAnalyser = waveformAnalyser
      this.spectrumAnalyser = spectrumAnalyser
    } catch (error) {
      const nodes = [synth, filter, delay, reverb, master, waveformAnalyser, spectrumAnalyser]
      nodes.forEach((node) => node.dispose())
      throw error
    }
  }

  noteOn(note: number, velocity = 0.8): void {
    if (!this.synth || !isValidMidiNote(note)) return
    this.synth.triggerAttack(midiNoteToFrequency(note), undefined, clamp(velocity, 0.01, 1))
  }

  noteOff(note: number): void {
    if (!this.synth || !isValidMidiNote(note)) return
    this.synth.triggerRelease(midiNoteToFrequency(note))
  }

  allNotesOff(): void {
    this.synth?.releaseAll()
  }

  setVolume(value: number): void {
    this.volume = clamp(value, 0, 1)
    if (this.master) this.master.gain.value = this.volume
  }

  getWaveform(): Float32Array | null {
    const value = this.waveformAnalyser?.getValue()
    return value instanceof Float32Array ? value : null
  }

  getSpectrum(): Float32Array | null {
    const value = this.spectrumAnalyser?.getValue()
    return value instanceof Float32Array ? value : null
  }

  getState(): 'running' | 'uninitialized' {
    return this.synth ? 'running' : 'uninitialized'
  }

  dispose(): void {
    const nodes = [
      this.synth,
      this.filter,
      this.delay,
      this.reverb,
      this.master,
      this.waveformAnalyser,
      this.spectrumAnalyser,
    ]
    this.synth = null
    this.filter = null
    this.delay = null
    this.reverb = null
    this.master = null
    this.waveformAnalyser = null
    this.spectrumAnalyser = null
    nodes.forEach((node) => node?.dispose())
  }
}

export const synthEngine = new SynthEngine()
