import { useCallback, useEffect, useRef, useState } from 'react'
import type { ControllableParameter, SynthParameters } from '../engine/synthParameters'
import {
  loadMidiCcBindings,
  midiCcValueToParameter,
  parameterPatch,
  saveMidiCcBindings,
  type MidiCcBinding,
} from './midiBindings'

interface UseMidiCcBindingsOptions {
  onChange: (patch: Partial<SynthParameters>) => void
}

/** Persists one parameter binding per MIDI controller (0–127). */
export function useMidiCcBindings({ onChange }: UseMidiCcBindingsOptions) {
  const [bindings, setBindings] = useState<MidiCcBinding[]>(() => loadMidiCcBindings())
  const bindingsRef = useRef(bindings)

  const updateBindings = useCallback((next: MidiCcBinding[]) => {
    bindingsRef.current = next
    setBindings(next)
  }, [])

  useEffect(() => {
    saveMidiCcBindings(bindings)
  }, [bindings])

  const setBinding = useCallback(
    (controller: number, parameter: ControllableParameter | null) => {
      if (!Number.isInteger(controller) || controller < 0 || controller > 127) return
      const next = bindingsRef.current.filter((binding) => binding.controller !== controller)
      if (parameter) next.push({ controller, parameter })
      updateBindings(next.sort((a, b) => a.controller - b.controller))
    },
    [updateBindings],
  )

  const removeBinding = useCallback(
    (controller: number) => {
      updateBindings(bindingsRef.current.filter((binding) => binding.controller !== controller))
    },
    [updateBindings],
  )

  const handleControlChange = useCallback(
    (controller: number, value: number) => {
      const binding = bindingsRef.current.find((candidate) => candidate.controller === controller)
      if (!binding) return
      onChange(parameterPatch(binding.parameter, midiCcValueToParameter(value, binding.parameter)))
    },
    [onChange],
  )

  return { bindings, setBinding, removeBinding, handleControlChange }
}
