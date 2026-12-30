import { useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'

interface ParameterControlProps {
  label: string
  value: number
  min: number
  max: number
  step: number
  defaultValue: number
  onChange: (value: number) => void
  disabled?: boolean
  variant?: 'knob' | 'slider'
  formatValue?: (value: number) => string
  className?: string
}

interface DragState {
  pointerId: number
  startX: number
  startY: number
  startValue: number
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function quantize(value: number, min: number, max: number, step: number): number {
  const stepped = min + Math.round((value - min) / step) * step
  return clamp(Number(stepped.toFixed(6)), min, max)
}

/** Pointer, touch, and keyboard control with a predictable double-click reset. */
export function ParameterControl({
  label,
  value,
  min,
  max,
  step,
  defaultValue,
  onChange,
  disabled = false,
  variant = 'slider',
  formatValue,
  className = '',
}: ParameterControlProps) {
  const drag = useRef<DragState | null>(null)
  const [dragging, setDragging] = useState(false)
  const helpId = useId()
  const display =
    formatValue?.(value) ?? (step < 0.1 ? value.toFixed(2) : String(Math.round(value)))
  const normalized = clamp((value - min) / (max - min || 1), 0, 1)

  const updateFromPointer = (event: PointerEvent<HTMLDivElement>) => {
    const current = drag.current
    if (!current || current.pointerId !== event.pointerId) return
    const distance =
      variant === 'knob' ? current.startY - event.clientY : event.clientX - current.startX
    const travel = variant === 'knob' ? 150 : 220
    onChange(quantize(current.startValue + (distance / travel) * (max - min), min, max, step))
  }

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (disabled || (event.pointerType === 'mouse' && event.button !== 0)) return
    event.preventDefault()
    event.currentTarget.setPointerCapture?.(event.pointerId)
    drag.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startValue: value,
    }
    setDragging(true)
  }

  const handlePointerEnd = (event: PointerEvent<HTMLDivElement>) => {
    if (drag.current?.pointerId !== event.pointerId) return
    drag.current = null
    setDragging(false)
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (disabled) return
    if (event.key === 'r' || event.key === 'R') {
      event.preventDefault()
      onChange(quantize(defaultValue, min, max, step))
      return
    }
    const direction =
      event.key === 'ArrowUp' || event.key === 'ArrowRight'
        ? 1
        : event.key === 'ArrowDown' || event.key === 'ArrowLeft'
          ? -1
          : 0
    let next: number | undefined
    if (direction) next = value + direction * step * (event.shiftKey ? 10 : 1)
    if (event.key === 'Home') next = min
    if (event.key === 'End') next = max
    if (next !== undefined) {
      event.preventDefault()
      onChange(quantize(next, min, max, step))
    }
  }

  return (
    <div className={`control parameter-control parameter-control--${variant} ${className}`.trim()}>
      <div className="control-label">
        <span>{label}</span>
        <output className="control-value" aria-label={`${label}数值`}>
          {display}
        </output>
      </div>
      <div
        className={`parameter-control-input${dragging ? ' is-dragging' : ''}`}
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        aria-valuetext={display}
        aria-orientation={variant === 'knob' ? 'vertical' : 'horizontal'}
        aria-describedby={helpId}
        aria-disabled={disabled}
        onPointerDown={handlePointerDown}
        onPointerMove={updateFromPointer}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        onDoubleClick={() => !disabled && onChange(quantize(defaultValue, min, max, step))}
        onKeyDown={handleKeyDown}
      >
        {variant === 'knob' ? (
          <div className="knob" aria-hidden="true">
            <span style={{ transform: `rotate(${-135 + normalized * 270}deg)` }} />
          </div>
        ) : (
          <div className="slider-track" aria-hidden="true">
            <span className="slider-fill" style={{ width: `${normalized * 100}%` }} />
            <span className="slider-thumb" style={{ left: `${normalized * 100}%` }} />
          </div>
        )}
      </div>
      <small className="parameter-help" id={helpId}>
        拖拽 · 双击或 R 复位 · 方向键调节
      </small>
    </div>
  )
}
