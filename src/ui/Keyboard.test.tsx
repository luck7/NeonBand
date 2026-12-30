import { fireEvent, render } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { Keyboard } from './Keyboard'

function pointerEvent(type: string, pointerId = 7): MouseEvent {
  const event = new MouseEvent(type, { bubbles: true, button: 0 })
  Object.defineProperty(event, 'pointerId', { value: pointerId })
  Object.defineProperty(event, 'pointerType', { value: 'touch' })
  return event
}

describe('Keyboard touch and keyboard accessibility', () => {
  it('releases a touch note once and exposes keyboard shortcuts', () => {
    const onNoteOn = vi.fn()
    const onNoteOff = vi.fn()
    const { container, getByRole } = render(
      <Keyboard octave={4} activeNotes={[]} onNoteOn={onNoteOn} onNoteOff={onNoteOff} />,
    )
    const key = container.querySelector('[data-note="60"]') as HTMLButtonElement
    expect(key).toHaveAttribute('aria-keyshortcuts', 'A')
    expect(getByRole('group', { name: /屏幕钢琴键盘/ })).toBeInTheDocument()

    fireEvent(key, pointerEvent('pointerdown'))
    expect(onNoteOn).toHaveBeenCalledWith(60, 'pointer:7')
    fireEvent(key, pointerEvent('pointerup'))
    fireEvent(key, pointerEvent('lostpointercapture'))
    expect(onNoteOff).toHaveBeenCalledTimes(1)
    expect(onNoteOff).toHaveBeenCalledWith(60, 'pointer:7')

    fireEvent.keyDown(key, { key: 'Enter' })
    fireEvent.keyUp(key, { key: 'Enter' })
    expect(onNoteOn).toHaveBeenLastCalledWith(60, 'button:KeyA')
    expect(onNoteOff).toHaveBeenLastCalledWith(60, 'button:KeyA')
  })
})
