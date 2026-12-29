import { useCallback, useEffect, useRef, useState } from 'react'
import { synthEngine } from '../audio/synthEngine'
import {
  createEmptyPattern,
  sanitizeSequencerPattern,
  STEPS_PER_PATTERN,
  ToneTransport,
  type SequencerPattern,
} from '../engine/sequencer'

interface UseSequencerOptions {
  enabled: boolean
  playNote: (source: string, note: number, velocity?: number) => boolean
  stopNote: (source: string, note: number) => void
  releaseSource: (prefix: string) => void
}

/** Lookahead scheduling with audio-context time and cancellable UI timers. */
export function useSequencer({ enabled, playNote, stopNote, releaseSource }: UseSequencerOptions) {
  const [pattern, setPatternState] = useState<SequencerPattern>(() => createEmptyPattern())
  const patternRef = useRef(pattern)
  const transportRef = useRef<ToneTransport | null>(null)
  if (!transportRef.current) transportRef.current = new ToneTransport()
  const transport = transportRef.current
  const [isPlaying, setIsPlaying] = useState(false)
  const [currentStep, setCurrentStep] = useState(-1)
  const timersRef = useRef(new Set<number>())
  const intervalRef = useRef<number | null>(null)
  const startedAtRef = useRef(0)

  const clearScheduled = useCallback(() => {
    if (intervalRef.current !== null) {
      window.clearInterval(intervalRef.current)
      intervalRef.current = null
    }
    for (const timer of timersRef.current) window.clearTimeout(timer)
    timersRef.current.clear()
  }, [])

  const setPattern = useCallback((next: SequencerPattern) => {
    const safe = sanitizeSequencerPattern(next)
    patternRef.current = safe
    setPatternState(safe)
  }, [])

  const schedule = useCallback(() => {
    if (!transport.isPlaying) return
    const now = synthEngine.getCurrentTime()
    const events = transport.schedule(patternRef.current, now, 0.12)
    for (const event of events) {
      const source = `sequencer:${event.step}:${event.time.toFixed(6)}`
      const delay = Math.max(0, (event.time - synthEngine.getCurrentTime()) * 1000)
      const timer = window.setTimeout(() => {
        timersRef.current.delete(timer)
        if (!transport.isPlaying) return
        if (event.noteOn) {
          if (playNote(source, event.note, event.velocity)) setCurrentStep(event.step)
        } else {
          stopNote(source, event.note)
        }
      }, delay)
      timersRef.current.add(timer)
    }

    // Keep the playhead moving through empty steps as well as triggered steps.
    const elapsed = now - startedAtRef.current
    if (elapsed >= 0) {
      const secondsPerStep = 60 / patternRef.current.bpm / 4
      setCurrentStep(Math.floor(elapsed / secondsPerStep) % STEPS_PER_PATTERN)
    }
  }, [playNote, stopNote, transport])

  const stop = useCallback(() => {
    transport.stop()
    clearScheduled()
    releaseSource('sequencer:')
    setIsPlaying(false)
    setCurrentStep(-1)
  }, [clearScheduled, releaseSource, transport])

  const start = useCallback(() => {
    if (!enabled || transport.isPlaying || typeof window === 'undefined') return
    startedAtRef.current = synthEngine.getCurrentTime() + 0.05
    transport.start(startedAtRef.current)
    setIsPlaying(true)
    setCurrentStep(0)
    schedule()
    intervalRef.current = window.setInterval(schedule, 25)
  }, [enabled, schedule, transport])

  useEffect(() => {
    if (!enabled && transport.isPlaying) stop()
  }, [enabled, stop, transport])

  useEffect(
    () => () => {
      transport.stop()
      clearScheduled()
      releaseSource('sequencer:')
    },
    [clearScheduled, releaseSource, transport],
  )

  return { pattern, setPattern, isPlaying, currentStep, start, stop }
}
