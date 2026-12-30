import {
  useRef,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import {
  BLACK_KEYS,
  computerKeyLabel,
  midiNoteAt,
  midiNoteToName,
  WHITE_KEYS,
} from '../engine/keyboard'

interface KeyboardProps {
  octave: number
  activeNotes: readonly number[]
  disabled?: boolean
  onNoteOn: (note: number, source: string) => void
  onNoteOff: (note: number, source: string) => void
}

export function Keyboard({
  octave,
  activeNotes,
  disabled = false,
  onNoteOn,
  onNoteOff,
}: KeyboardProps) {
  const active = new Set(activeNotes)
  const activePointers = useRef(new Set<number>())

  const pointerDown = (event: ReactPointerEvent<HTMLButtonElement>, note: number) => {
    if (disabled || (event.pointerType === 'mouse' && event.button !== 0)) return
    event.preventDefault()
    const source = `pointer:${event.pointerId}`
    activePointers.current.add(event.pointerId)
    event.currentTarget.setPointerCapture?.(event.pointerId)
    onNoteOn(note, source)
  }

  const pointerEnd = (event: ReactPointerEvent<HTMLButtonElement>, note: number) => {
    if (!activePointers.current.delete(event.pointerId)) return
    onNoteOff(note, `pointer:${event.pointerId}`)
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }

  const keyDown = (event: ReactKeyboardEvent<HTMLButtonElement>, note: number, code: string) => {
    if (event.key !== 'Enter' && event.key !== ' ') return
    event.preventDefault()
    if (!event.repeat) onNoteOn(note, `button:${code}`)
  }

  const keyUp = (event: ReactKeyboardEvent<HTMLButtonElement>, note: number, code: string) => {
    if (event.key !== 'Enter' && event.key !== ' ') return
    event.preventDefault()
    onNoteOff(note, `button:${code}`)
  }

  const renderKey = (key: (typeof WHITE_KEYS)[number], black = false) => {
    const note = midiNoteAt(octave, key.offset)
    const isActive = active.has(note)
    const label = computerKeyLabel(key.code)
    const style = black
      ? {
          left: `${((key as (typeof BLACK_KEYS)[number]).afterWhiteIndex + 1) * (100 / WHITE_KEYS.length)}%`,
        }
      : undefined

    return (
      <button
        key={key.code}
        type="button"
        className={`piano-key ${black ? 'piano-key-black' : 'piano-key-white'} ${isActive ? 'is-active' : ''}`}
        style={style}
        disabled={disabled}
        aria-label={`${midiNoteToName(note)}，电脑按键 ${label}`}
        aria-keyshortcuts={label}
        aria-pressed={isActive}
        data-note={note}
        onPointerDown={(event) => pointerDown(event, note)}
        onPointerUp={(event) => pointerEnd(event, note)}
        onPointerCancel={(event) => pointerEnd(event, note)}
        onLostPointerCapture={(event) => pointerEnd(event, note)}
        onKeyDown={(event) => keyDown(event, note, key.code)}
        onKeyUp={(event) => keyUp(event, note, key.code)}
        onBlur={() => onNoteOff(note, `button:${key.code}`)}
        onContextMenu={(event) => event.preventDefault()}
      >
        <kbd>{label}</kbd>
        <span>{midiNoteToName(note)}</span>
      </button>
    )
  }

  return (
    <div className="piano" role="group" aria-label="屏幕钢琴键盘，使用 Tab 和 Enter 或空格演奏">
      <div className="piano-white-keys">{WHITE_KEYS.map((key) => renderKey(key))}</div>
      <div className="piano-black-keys">{BLACK_KEYS.map((key) => renderKey(key, true))}</div>
    </div>
  )
}
