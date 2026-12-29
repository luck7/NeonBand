export type MidiMessage =
  | { type: 'note-on'; channel: number; note: number; velocity: number }
  | { type: 'note-off'; channel: number; note: number }
  | { type: 'control-change'; channel: number; controller: number; value: number }
  | { type: 'all-notes-off'; channel: number }

/**
 * Parse the small subset of MIDI messages used by the Phase 1 input layer.
 * Running status and system real-time messages are intentionally ignored.
 */
export function parseMidiMessage(data: ArrayLike<number> | null | undefined): MidiMessage | null {
  if (!data || data.length < 2) return null

  const status = data[0]
  const channel = status & 0x0f
  const command = status & 0xf0
  const note = data[1]
  const velocity = data.length > 2 ? data[2] : 0

  if (command === 0x90 && velocity > 0) {
    return { type: 'note-on', channel, note, velocity }
  }
  if (command === 0x80 || (command === 0x90 && velocity === 0)) {
    return { type: 'note-off', channel, note }
  }
  if (command === 0xb0 && (note === 123 || note === 120)) {
    return { type: 'all-notes-off', channel }
  }
  if (command === 0xb0 && data.length > 2) {
    return { type: 'control-change', channel, controller: note, value: velocity }
  }
  return null
}
