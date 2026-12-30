import { fireEvent, render } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ParameterControl } from './ParameterControl'

function pointerEvent(
  type: string,
  init: { pointerId: number; clientX: number; clientY: number },
): MouseEvent {
  const event = new MouseEvent(type, {
    bubbles: true,
    clientX: init.clientX,
    clientY: init.clientY,
  })
  Object.defineProperty(event, 'pointerId', { value: init.pointerId })
  return event
}

describe('ParameterControl', () => {
  it('supports pointer dragging, keyboard changes, and double-click reset', () => {
    const onChange = vi.fn()
    const { getByRole } = render(
      <ParameterControl
        label="Cutoff"
        value={500}
        min={0}
        max={1000}
        step={10}
        defaultValue={250}
        onChange={onChange}
      />,
    )
    const slider = getByRole('slider', { name: 'Cutoff' })
    fireEvent(slider, pointerEvent('pointerdown', { pointerId: 1, clientX: 100, clientY: 100 }))
    fireEvent(slider, pointerEvent('pointermove', { pointerId: 1, clientX: 122, clientY: 100 }))
    expect(onChange).toHaveBeenLastCalledWith(600)
    fireEvent(slider, pointerEvent('pointerup', { pointerId: 1, clientX: 122, clientY: 100 }))

    fireEvent.keyDown(slider, { key: 'ArrowRight' })
    expect(onChange).toHaveBeenLastCalledWith(510)
    fireEvent.doubleClick(slider)
    expect(onChange).toHaveBeenLastCalledWith(250)
    fireEvent.keyDown(slider, { key: 'ArrowRight' })
    fireEvent.keyDown(slider, { key: 'r' })
    expect(onChange).toHaveBeenLastCalledWith(250)
  })

  it('uses vertical dragging for knobs', () => {
    const onChange = vi.fn()
    const { container, getByRole } = render(
      <ParameterControl
        label="Depth"
        value={0}
        min={-1}
        max={1}
        step={0.01}
        defaultValue={0}
        variant="knob"
        onChange={onChange}
      />,
    )
    const knob = getByRole('slider', { name: 'Depth' })
    expect(container.querySelector('.parameter-control')).toHaveClass('parameter-control--knob')
    expect(container.querySelector('.parameter-control')).not.toHaveClass('knob')
    expect(container.querySelector('.parameter-control-input .knob')).toBeInTheDocument()
    fireEvent(knob, pointerEvent('pointerdown', { pointerId: 2, clientX: 0, clientY: 100 }))
    fireEvent(knob, pointerEvent('pointermove', { pointerId: 2, clientX: 0, clientY: 25 }))
    expect(onChange).toHaveBeenLastCalledWith(1)
  })
})
