import { useCallback, useEffect, useRef, useState } from 'react'
import { synthEngine } from '../audio/synthEngine'
import {
  DEFAULT_OCTAVE,
  getComputerKeyOffset,
  MAX_OCTAVE,
  MIN_OCTAVE,
  midiNoteAt,
} from '../engine/keyboard'
import { NoteManager } from '../engine/noteManager'
import {
  defaultSynthParameters,
  sanitizeParameters,
  type SynthParameters,
} from '../engine/synthParameters'
import { useMidiInput } from '../midi/useMidiInput'
import { useMidiCcBindings } from '../midi/useMidiCcBindings'

export type EngineStatus = 'idle' | 'starting' | 'running' | 'error'

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
}

/** Owns the input-source lifecycle and keeps React state in sync with notes. */
export function useSynthesizer() {
  const [status, setStatus] = useState<EngineStatus>('idle')
  const [error, setError] = useState<string | null>(null)
  const [activeNotes, setActiveNotes] = useState<readonly number[]>([])
  const [octave, setOctave] = useState(DEFAULT_OCTAVE)
  const [volume, setVolume] = useState(0.65)
  const [parameters, setParameters] = useState<SynthParameters>(() => ({
    ...defaultSynthParameters,
  }))
  const parametersRef = useRef<SynthParameters>(parameters)
  const statusRef = useRef<EngineStatus>('idle')
  const octaveRef = useRef(DEFAULT_OCTAVE)
  const pressedComputerKeys = useRef(new Map<string, number>())
  const managerRef = useRef<NoteManager | null>(null)

  if (!managerRef.current) {
    managerRef.current = new NoteManager(
      {
        onNoteOn: (note, velocity) => synthEngine.noteOn(note, velocity),
        onNoteOff: (note) => synthEngine.noteOff(note),
        onChange: (notes) => setActiveNotes([...notes]),
      },
      // The Worklet VoicePool owns the 32-voice limit and stealing policy.
      Number.POSITIVE_INFINITY,
    )
  }
  const manager = managerRef.current

  const start = useCallback(async () => {
    if (statusRef.current === 'starting' || statusRef.current === 'running') return
    statusRef.current = 'starting'
    setStatus('starting')
    setError(null)
    try {
      await synthEngine.init()
      synthEngine.setParameters(parametersRef.current)
      statusRef.current = 'running'
      setStatus('running')
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : String(cause)
      statusRef.current = 'error'
      setError(message)
      setStatus('error')
    }
  }, [])

  const playNote = useCallback(
    (source: string, note: number, velocity = 0.8): boolean => {
      if (statusRef.current !== 'running') return false
      return manager.noteOn(source, note, velocity)
    },
    [manager],
  )

  const stopNote = useCallback(
    (source: string, note: number) => {
      manager.noteOff(source, note)
    },
    [manager],
  )

  const releaseSource = useCallback(
    (prefix: string) => {
      manager.releaseSource(prefix)
    },
    [manager],
  )

  const releaseAll = useCallback(() => {
    pressedComputerKeys.current.clear()
    manager.releaseAll()
  }, [manager])

  const pressComputerKey = useCallback(
    (code: string) => {
      if (statusRef.current !== 'running' || pressedComputerKeys.current.has(code)) return
      const offset = getComputerKeyOffset(code)
      if (offset === undefined) return
      const note = midiNoteAt(octaveRef.current, offset)
      if (playNote(`computer:${code}`, note)) pressedComputerKeys.current.set(code, note)
    },
    [playNote],
  )

  const releaseComputerKey = useCallback(
    (code: string) => {
      const note = pressedComputerKeys.current.get(code)
      if (note === undefined) return
      pressedComputerKeys.current.delete(code)
      stopNote(`computer:${code}`, note)
    },
    [stopNote],
  )

  const changeOctave = useCallback(
    (nextOctave: number) => {
      const clamped = Math.min(MAX_OCTAVE, Math.max(MIN_OCTAVE, nextOctave))
      if (clamped === octaveRef.current) return
      // Releasing first prevents a held key from keeping the old pitch alive.
      releaseAll()
      octaveRef.current = clamped
      setOctave(clamped)
    },
    [releaseAll],
  )

  const changeVolume = useCallback((nextVolume: number) => {
    const clamped = Math.min(1, Math.max(0, nextVolume))
    synthEngine.setVolume(clamped)
    setVolume(clamped)
  }, [])

  const updateParameters = useCallback((patch: Partial<SynthParameters>) => {
    const next = sanitizeParameters({ ...parametersRef.current, ...patch })
    parametersRef.current = next
    setParameters(next)
    synthEngine.setParameters(next)
  }, [])

  const {
    bindings: ccBindings,
    setBinding: setCcBinding,
    removeBinding: removeCcBinding,
    handleControlChange,
  } = useMidiCcBindings({ onChange: updateParameters })

  useEffect(() => {
    if (status !== 'running') return

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.repeat || isEditableTarget(event.target)) return
      if (getComputerKeyOffset(event.code) === undefined) return
      event.preventDefault()
      pressComputerKey(event.code)
    }
    const handleKeyUp = (event: KeyboardEvent) => {
      if (!pressedComputerKeys.current.has(event.code)) return
      event.preventDefault()
      releaseComputerKey(event.code)
    }
    const handleBlur = () => releaseAll()
    const handleVisibility = () => {
      if (document.hidden) releaseAll()
    }

    window.addEventListener('keydown', handleKeyDown)
    window.addEventListener('keyup', handleKeyUp)
    window.addEventListener('blur', handleBlur)
    document.addEventListener('visibilitychange', handleVisibility)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('keyup', handleKeyUp)
      window.removeEventListener('blur', handleBlur)
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }, [pressComputerKey, releaseAll, releaseComputerKey, status])

  const { midiStatus, midiDeviceCount, retryMidi } = useMidiInput({
    enabled: status === 'running',
    onNoteOn: playNote,
    onNoteOff: stopNote,
    onAllNotesOff: releaseSource,
    onControlChange: handleControlChange,
  })

  useEffect(() => {
    const pressedKeys = pressedComputerKeys.current
    return () => {
      pressedKeys.clear()
      manager.releaseAll()
      synthEngine.dispose()
    }
  }, [manager])

  return {
    status,
    error,
    activeNotes,
    octave,
    volume,
    parameters,
    ccBindings,
    setCcBinding,
    removeCcBinding,
    midiStatus,
    midiDeviceCount,
    start,
    playNote,
    stopNote,
    releaseAll,
    releaseSource,
    changeOctave,
    changeVolume,
    updateParameters,
    retryMidi,
  }
}
