export const DEFAULT_OCTAVE = 4
export const MIN_OCTAVE = 1
export const MAX_OCTAVE = 6
export const MAX_POLYPHONY = 32

export interface WhiteKeyDefinition {
  code: string
  offset: number
  name: string
}

export interface BlackKeyDefinition extends WhiteKeyDefinition {
  /** The white key immediately before this black key. */
  afterWhiteIndex: number
}

/**
 * The computer keyboard layout from the Phase 1 roadmap:
 * A S D F G H J K L are white keys and W E T Y U are black keys.
 * Offsets are semitones above the selected octave's C.
 */
export const WHITE_KEYS: readonly WhiteKeyDefinition[] = [
  { code: 'KeyA', offset: 0, name: 'C' },
  { code: 'KeyS', offset: 2, name: 'D' },
  { code: 'KeyD', offset: 4, name: 'E' },
  { code: 'KeyF', offset: 5, name: 'F' },
  { code: 'KeyG', offset: 7, name: 'G' },
  { code: 'KeyH', offset: 9, name: 'A' },
  { code: 'KeyJ', offset: 11, name: 'B' },
  { code: 'KeyK', offset: 12, name: 'C' },
  { code: 'KeyL', offset: 14, name: 'D' },
]

export const BLACK_KEYS: readonly BlackKeyDefinition[] = [
  { code: 'KeyW', offset: 1, name: 'C#', afterWhiteIndex: 0 },
  { code: 'KeyE', offset: 3, name: 'D#', afterWhiteIndex: 1 },
  { code: 'KeyT', offset: 6, name: 'F#', afterWhiteIndex: 3 },
  { code: 'KeyY', offset: 8, name: 'G#', afterWhiteIndex: 4 },
  { code: 'KeyU', offset: 10, name: 'A#', afterWhiteIndex: 5 },
]

export const COMPUTER_KEY_OFFSETS: Readonly<Record<string, number>> = Object.freeze(
  Object.fromEntries([...WHITE_KEYS, ...BLACK_KEYS].map((key) => [key.code, key.offset])),
)

export function getComputerKeyOffset(code: string): number | undefined {
  return COMPUTER_KEY_OFFSETS[code]
}

export function midiNoteAt(octave: number, offset: number): number {
  return (octave + 1) * 12 + offset
}

export function isValidMidiNote(note: number): boolean {
  return Number.isInteger(note) && note >= 0 && note <= 127
}

export function midiNoteToFrequency(note: number): number {
  return 440 * 2 ** ((note - 69) / 12)
}

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const

export function midiNoteToName(note: number): string {
  if (!isValidMidiNote(note)) return ''
  return `${NOTE_NAMES[note % 12]}${Math.floor(note / 12) - 1}`
}

export function computerKeyLabel(code: string): string {
  return code.startsWith('Key') ? code.slice(3) : code
}
