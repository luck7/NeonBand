import { useCallback, useEffect, useState } from 'react'
import { parseMidiMessage } from './midi'

export type MidiStatus =
  'idle' | 'requesting' | 'connected' | 'no-device' | 'unsupported' | 'denied' | 'error'

interface UseMidiInputOptions {
  enabled: boolean
  onNoteOn: (source: string, note: number, velocity: number) => void
  onNoteOff: (source: string, note: number) => void
  onAllNotesOff: (prefix: string) => void
  onControlChange?: (controller: number, value: number, source: string) => void
}

/** Connects Web MIDI after audio starts, with explicit fallback statuses. */
export function useMidiInput({
  enabled,
  onNoteOn,
  onNoteOff,
  onAllNotesOff,
  onControlChange,
}: UseMidiInputOptions) {
  const [status, setStatus] = useState<MidiStatus>('idle')
  const [deviceCount, setDeviceCount] = useState(0)
  const [attempt, setAttempt] = useState(0)

  const retry = useCallback(() => setAttempt((value) => value + 1), [])

  useEffect(() => {
    let cancelled = false
    let access: MIDIAccess | null = null
    const handlers = new Map<MIDIInput, (event: MIDIMessageEvent) => void>()
    const knownInputs = new Set<string>()

    const detachInput = (input: MIDIInput) => {
      const handler = handlers.get(input)
      if (handler && input.onmidimessage === handler) input.onmidimessage = null
      handlers.delete(input)
    }

    const handleMessage = (event: MIDIMessageEvent, inputId: string) => {
      const message = parseMidiMessage(event.data)
      if (!message) return
      const source = `midi:${inputId}:${message.channel}`
      if (message.type === 'note-on') {
        onNoteOn(`${source}:${message.note}`, message.note, message.velocity / 127)
      } else if (message.type === 'note-off') {
        onNoteOff(`${source}:${message.note}`, message.note)
      } else if (message.type === 'control-change') {
        onControlChange?.(message.controller, message.value, source)
      } else {
        onAllNotesOff('midi:')
      }
    }

    const syncInputs = () => {
      if (!access || cancelled) return
      const currentInputs = new Set<string>()
      access.inputs.forEach((input) => {
        currentInputs.add(input.id)
        if (!handlers.has(input)) {
          const handler = (event: MIDIMessageEvent) => handleMessage(event, input.id)
          handlers.set(input, handler)
          input.onmidimessage = handler
        }
      })
      const disconnected = [...knownInputs].some((id) => !currentInputs.has(id))
      handlers.forEach((_handler, input) => {
        if (!currentInputs.has(input.id)) detachInput(input)
      })
      knownInputs.clear()
      currentInputs.forEach((id) => knownInputs.add(id))
      if (disconnected) onAllNotesOff('midi:')

      setDeviceCount(access.inputs.size)
      setStatus(access.inputs.size > 0 ? 'connected' : 'no-device')
    }

    if (!enabled) {
      setStatus('idle')
      setDeviceCount(0)
      return () => {
        cancelled = true
      }
    }

    if (typeof navigator === 'undefined' || !navigator.requestMIDIAccess) {
      setStatus('unsupported')
      setDeviceCount(0)
      return () => {
        cancelled = true
      }
    }

    const handleError = (error: unknown) => {
      if (cancelled) return
      const name =
        typeof error === 'object' && error !== null && 'name' in error ? String(error.name) : ''
      setStatus(name === 'NotAllowedError' || name === 'SecurityError' ? 'denied' : 'error')
      setDeviceCount(0)
    }

    setStatus('requesting')
    try {
      navigator
        .requestMIDIAccess()
        .then((midiAccess) => {
          if (cancelled) return
          access = midiAccess
          access.onstatechange = syncInputs
          syncInputs()
        })
        .catch(handleError)
    } catch (error) {
      // Some browsers can throw synchronously instead of returning a rejected promise.
      handleError(error)
    }

    return () => {
      cancelled = true
      if (access) access.onstatechange = null
      handlers.forEach((_handler, input) => detachInput(input))
      onAllNotesOff('midi:')
    }
  }, [attempt, enabled, onAllNotesOff, onControlChange, onNoteOff, onNoteOn])

  return { midiStatus: status, midiDeviceCount: deviceCount, retryMidi: retry }
}
