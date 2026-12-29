import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MIDI_CC_STORAGE_KEY } from './midiBindings'
import { useMidiCcBindings } from './useMidiCcBindings'

describe('useMidiCcBindings', () => {
  beforeEach(() => window.localStorage.clear())

  it('binds a controller, maps CC values, and persists the binding', () => {
    const onChange = vi.fn()
    const { result } = renderHook(() => useMidiCcBindings({ onChange }))
    act(() => result.current.setBinding(1, 'cutoff'))
    expect(result.current.bindings).toEqual([{ controller: 1, parameter: 'cutoff' }])
    expect(window.localStorage.getItem(MIDI_CC_STORAGE_KEY)).toContain('cutoff')

    act(() => result.current.handleControlChange(1, 127))
    expect(onChange).toHaveBeenCalledWith({ cutoff: 18000 })
    act(() => result.current.handleControlChange(2, 127))
    expect(onChange).toHaveBeenCalledTimes(1)

    act(() => result.current.removeBinding(1))
    expect(result.current.bindings).toEqual([])
  })
})
