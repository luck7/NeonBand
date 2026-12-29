export const STEPS_PER_PATTERN = 16
export const DEFAULT_BPM = 120

export interface SequencerPattern {
  version: 1
  name: string
  bpm: number
  /** MIDI note played by enabled steps. */
  note: number
  notes: boolean[]
  /** MIDI velocity, 1–127, for each step. */
  velocities: number[]
}

export type SequencerNote = 'on' | 'off'

export interface SequencerEvent {
  step: number
  time: number
  note: number
  noteOn: boolean
  velocity: number
}

export const defaultSequencerPattern: SequencerPattern = {
  version: 1,
  name: 'Init Pattern',
  bpm: DEFAULT_BPM,
  note: 60,
  notes: Array(STEPS_PER_PATTERN).fill(false),
  velocities: Array(STEPS_PER_PATTERN).fill(100),
}

export function createEmptyPattern(): SequencerPattern {
  return {
    ...defaultSequencerPattern,
    notes: [...defaultSequencerPattern.notes],
    velocities: [...defaultSequencerPattern.velocities],
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function sanitizeSequencerPattern(input: unknown): SequencerPattern {
  if (!isRecord(input)) return createEmptyPattern()
  const notes = Array.isArray(input.notes) ? input.notes : []
  const velocities = Array.isArray(input.velocities) ? input.velocities : []
  return {
    version: 1,
    name: typeof input.name === 'string' ? input.name.slice(0, 80) : 'Imported Pattern',
    bpm:
      typeof input.bpm === 'number' && Number.isFinite(input.bpm)
        ? Math.min(240, Math.max(30, input.bpm))
        : DEFAULT_BPM,
    note:
      typeof input.note === 'number' && Number.isFinite(input.note)
        ? Math.min(127, Math.max(0, Math.round(input.note)))
        : defaultSequencerPattern.note,
    notes: Array.from({ length: STEPS_PER_PATTERN }, (_, index) => notes[index] === true),
    velocities: Array.from({ length: STEPS_PER_PATTERN }, (_, index) => {
      const value = velocities[index]
      return typeof value === 'number' && Number.isFinite(value)
        ? Math.min(127, Math.max(1, Math.round(value)))
        : defaultSequencerPattern.velocities[index]
    }),
  }
}

export function toggleStep(
  pattern: SequencerPattern,
  step: number,
): { pattern: SequencerPattern; changed: boolean } {
  if (!Number.isInteger(step) || step < 0 || step >= STEPS_PER_PATTERN) {
    return { pattern, changed: false }
  }
  const notes = [...pattern.notes]
  notes[step] = !notes[step]
  return {
    pattern: { ...pattern, notes },
    changed: notes[step] !== pattern.notes[step],
  }
}

export function setStepVelocity(
  pattern: SequencerPattern,
  step: number,
  velocity: number,
): SequencerPattern {
  if (!Number.isInteger(step) || step < 0 || step >= STEPS_PER_PATTERN) return pattern
  if (!Number.isFinite(velocity)) return pattern
  const velocities = [...pattern.velocities]
  velocities[step] = Math.min(127, Math.max(1, Math.round(velocity)))
  return { ...pattern, velocities }
}

export function setPatternBpm(pattern: SequencerPattern, bpm: number): SequencerPattern {
  if (!Number.isFinite(bpm)) return pattern
  return { ...pattern, bpm: Math.min(240, Math.max(30, bpm)) }
}

export function setPatternNote(pattern: SequencerPattern, note: number): SequencerPattern {
  if (!Number.isFinite(note)) return pattern
  return { ...pattern, note: Math.min(127, Math.max(0, Math.round(note))) }
}

/**
 * Audio-time lookahead scheduler. The caller supplies absolute audio time in
 * seconds and dispatches the returned events at their audio timestamps.
 */
export class ToneTransport {
  private nextNoteTime = 0
  private currentStep = 0
  private playing = false

  start(startTime: number, step = 0): void {
    if (!Number.isFinite(startTime) || startTime < 0) {
      throw new RangeError('Transport start time must be a finite, non-negative number')
    }
    if (!Number.isInteger(step)) throw new RangeError('Transport step must be an integer')
    this.nextNoteTime = startTime
    this.currentStep = ((step % STEPS_PER_PATTERN) + STEPS_PER_PATTERN) % STEPS_PER_PATTERN
    this.playing = true
  }

  stop(): void {
    this.playing = false
    this.currentStep = 0
    this.nextNoteTime = 0
  }

  get isPlaying(): boolean {
    return this.playing
  }

  get step(): number {
    return this.currentStep
  }

  get nextTime(): number {
    return this.nextNoteTime
  }

  /** Schedule every event whose start falls before the lookahead boundary. */
  schedule(
    pattern: SequencerPattern,
    currentTime: number,
    lookaheadSeconds = 0.1,
    stepsPerBeat = 4,
  ): SequencerEvent[] {
    if (!this.playing || !Number.isFinite(currentTime) || currentTime < 0) return []
    if (!Number.isFinite(lookaheadSeconds) || lookaheadSeconds < 0) {
      throw new RangeError('Lookahead must be non-negative')
    }
    if (!Number.isFinite(stepsPerBeat) || stepsPerBeat <= 0) {
      throw new RangeError('Steps per beat must be positive')
    }
    const bpm =
      Number.isFinite(pattern.bpm) && pattern.bpm > 0
        ? Math.min(240, Math.max(30, pattern.bpm))
        : DEFAULT_BPM
    const secondsPerStep = 60 / bpm / stepsPerBeat
    const events: SequencerEvent[] = []
    // A fresh start can be in the past after a suspended audio context. Catch up
    // without scheduling notes that have already elapsed.
    if (this.nextNoteTime < currentTime) {
      const missed = Math.floor((currentTime - this.nextNoteTime) / secondsPerStep)
      this.currentStep = (this.currentStep + missed) % STEPS_PER_PATTERN
      this.nextNoteTime += missed * secondsPerStep
    }

    while (this.nextNoteTime < currentTime + lookaheadSeconds) {
      const step = this.currentStep
      if (pattern.notes[step]) {
        events.push({
          step,
          time: this.nextNoteTime,
          note: pattern.note,
          noteOn: true,
          velocity: pattern.velocities[step] / 127,
        })
        events.push({
          step,
          time: this.nextNoteTime + secondsPerStep * 0.9,
          note: pattern.note,
          noteOn: false,
          velocity: 0,
        })
      }
      this.nextNoteTime += secondsPerStep
      this.currentStep = (step + 1) % STEPS_PER_PATTERN
    }
    return events
  }
}
