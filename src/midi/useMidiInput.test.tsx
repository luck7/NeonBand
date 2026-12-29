import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useMidiInput } from './useMidiInput'

interface FakeInput {
  id: string
  onmidimessage: ((event: MIDIMessageEvent) => void) | null
}

const originalRequestMidiAccess = navigator.requestMIDIAccess

function setRequestMIDIAccess(value: unknown) {
  Object.defineProperty(navigator, 'requestMIDIAccess', {
    configurable: true,
    value,
  })
}

function createAccess(inputs: FakeInput[]): MIDIAccess {
  return {
    inputs: new Map(inputs.map((input) => [input.id, input])),
    onstatechange: null,
  } as unknown as MIDIAccess
}

function renderMidiInput() {
  const onNoteOn = vi.fn()
  const onNoteOff = vi.fn()
  const onAllNotesOff = vi.fn()
  const onControlChange = vi.fn()
  const view = renderHook(() =>
    useMidiInput({
      enabled: true,
      onNoteOn,
      onNoteOff,
      onAllNotesOff,
      onControlChange,
    }),
  )
  return { ...view, onNoteOn, onNoteOff, onAllNotesOff, onControlChange }
}

afterEach(() => {
  setRequestMIDIAccess(originalRequestMidiAccess)
})

describe('useMidiInput', () => {
  it('reports unsupported browsers without blocking other inputs', async () => {
    setRequestMIDIAccess(undefined)
    const { result } = renderMidiInput()
    await waitFor(() => expect(result.current.midiStatus).toBe('unsupported'))
  })

  it('reports denied permission as a fallback state', async () => {
    setRequestMIDIAccess(vi.fn(() => Promise.reject(new DOMException('denied', 'NotAllowedError'))))
    const { result } = renderMidiInput()
    await waitFor(() => expect(result.current.midiStatus).toBe('denied'))
  })

  it('routes note messages and detaches input handlers on cleanup', async () => {
    const input: FakeInput = { id: 'test-keyboard', onmidimessage: null }
    setRequestMIDIAccess(vi.fn(() => Promise.resolve(createAccess([input]))))
    const { result, onNoteOn, onNoteOff, onAllNotesOff, onControlChange, unmount } =
      renderMidiInput()
    await waitFor(() => expect(result.current.midiStatus).toBe('connected'))

    act(() => {
      input.onmidimessage?.({
        data: new Uint8Array([0x90, 60, 127]),
      } as MIDIMessageEvent)
    })
    expect(onNoteOn).toHaveBeenCalledWith('midi:test-keyboard:0:60', 60, 1)

    act(() => {
      input.onmidimessage?.({
        data: new Uint8Array([0x80, 60, 0]),
      } as MIDIMessageEvent)
    })
    expect(onNoteOff).toHaveBeenCalledWith('midi:test-keyboard:0:60', 60)

    act(() => {
      input.onmidimessage?.({
        data: new Uint8Array([0xb0, 1, 127]),
      } as MIDIMessageEvent)
    })
    expect(onControlChange).toHaveBeenCalledWith(1, 127, 'midi:test-keyboard:0')

    act(() => {
      input.onmidimessage?.({
        data: new Uint8Array([0xb0, 123, 0]),
      } as MIDIMessageEvent)
    })
    expect(onAllNotesOff).toHaveBeenCalledWith('midi:')

    unmount()
    expect(input.onmidimessage).toBeNull()
  })
})
