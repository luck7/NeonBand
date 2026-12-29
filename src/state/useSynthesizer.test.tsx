import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const engine = vi.hoisted(() => ({
  init: vi.fn(() => Promise.resolve()),
  noteOn: vi.fn(),
  noteOff: vi.fn(),
  setVolume: vi.fn(),
  setParameters: vi.fn(),
  dispose: vi.fn(),
}))

vi.mock('../audio/synthEngine', () => ({ synthEngine: engine }))
vi.mock('../midi/useMidiInput', () => ({
  useMidiInput: () => ({
    midiStatus: 'unsupported',
    midiDeviceCount: 0,
    retryMidi: vi.fn(),
  }),
}))

import { useSynthesizer } from './useSynthesizer'

describe('useSynthesizer', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    engine.init.mockImplementation(() => Promise.resolve())
  })

  it('starts from a user action and plays/releases computer-key notes', async () => {
    const { result } = renderHook(() => useSynthesizer())
    expect(result.current.status).toBe('idle')

    await act(async () => {
      await result.current.start()
    })
    expect(result.current.status).toBe('running')

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyA', key: 'a' }))
    })
    expect(engine.noteOn).toHaveBeenCalledWith(60, 0.8)
    expect(result.current.activeNotes).toEqual([60])

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyA', key: 'a' }))
    })
    expect(engine.noteOff).toHaveBeenCalledWith(60)
    expect(result.current.activeNotes).toEqual([])
  })

  it('releases the old pitch before changing octave', async () => {
    const { result } = renderHook(() => useSynthesizer())
    await act(async () => {
      await result.current.start()
    })

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyA', key: 'a' }))
    })
    act(() => result.current.changeOctave(5))
    expect(engine.noteOff).toHaveBeenCalledWith(60)
    expect(result.current.octave).toBe(5)
    expect(result.current.activeNotes).toEqual([])

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyA', key: 'a' }))
    })
    expect(engine.noteOn).toHaveBeenLastCalledWith(72, 0.8)
  })

  it('clamps master volume before updating the engine', () => {
    const { result } = renderHook(() => useSynthesizer())
    act(() => result.current.changeVolume(2))
    expect(engine.setVolume).toHaveBeenCalledWith(1)
    expect(result.current.volume).toBe(1)
  })

  it('passes notes beyond 32 to the Worklet for voice stealing', async () => {
    const { result } = renderHook(() => useSynthesizer())
    await act(async () => {
      await result.current.start()
    })
    act(() => {
      for (let note = 60; note <= 92; note += 1) {
        result.current.playNote(`test:${note}`, note)
      }
    })
    expect(result.current.activeNotes).toHaveLength(33)
    expect(engine.noteOn).toHaveBeenCalledTimes(33)
  })

  it('keeps the UI parameter model in sync with the engine bridge', () => {
    const { result } = renderHook(() => useSynthesizer())
    act(() => result.current.updateParameters({ mode: 'fm', fmRatio: 2 }))
    expect(result.current.parameters.mode).toBe('fm')
    expect(result.current.parameters.fmRatio).toBe(2)
    expect(engine.setParameters).toHaveBeenCalledWith(
      expect.objectContaining({ mode: 'fm', fmRatio: 2 }),
    )
  })
})
