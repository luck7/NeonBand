import { isValidMidiNote, MAX_POLYPHONY } from './keyboard'

export interface NoteManagerCallbacks {
  onNoteOn: (note: number, velocity: number) => void
  onNoteOff: (note: number) => void
  onChange: (notes: readonly number[]) => void
}

/**
 * Tracks notes from several input sources without letting one source release
 * another source's note. The audio engine only receives one attack/release per
 * distinct pitch, while the UI can still show every held source correctly.
 */
export class NoteManager {
  private readonly sources = new Map<string, Set<number>>()
  private readonly noteSources = new Map<number, Set<string>>()

  constructor(
    private readonly callbacks: NoteManagerCallbacks,
    private readonly maxPolyphony = MAX_POLYPHONY,
  ) {}

  get activeNotes(): number[] {
    return [...this.noteSources.keys()].sort((a, b) => a - b)
  }

  noteOn(source: string, note: number, velocity = 0.8): boolean {
    if (!isValidMidiNote(note)) return false

    let sourceNotes = this.sources.get(source)
    if (sourceNotes?.has(note)) return false

    const existingSources = this.noteSources.get(note)
    if (!existingSources && this.noteSources.size >= this.maxPolyphony) return false

    if (!sourceNotes) {
      sourceNotes = new Set<number>()
      this.sources.set(source, sourceNotes)
    }
    sourceNotes.add(note)

    if (existingSources) {
      existingSources.add(source)
    } else {
      this.noteSources.set(note, new Set([source]))
      this.callbacks.onNoteOn(note, velocity)
    }

    this.callbacks.onChange(this.activeNotes)
    return true
  }

  noteOff(source: string, note: number): void {
    const sourceNotes = this.sources.get(source)
    if (!sourceNotes?.has(note)) return

    sourceNotes.delete(note)
    if (sourceNotes.size === 0) this.sources.delete(source)

    const existingSources = this.noteSources.get(note)
    if (!existingSources) return

    existingSources.delete(source)
    if (existingSources.size === 0) {
      this.noteSources.delete(note)
      this.callbacks.onNoteOff(note)
    }

    this.callbacks.onChange(this.activeNotes)
  }

  releaseSource(prefix: string): void {
    const sourcesToRelease = [...this.sources.keys()].filter((source) => source.startsWith(prefix))
    for (const source of sourcesToRelease) {
      for (const note of [...(this.sources.get(source) ?? [])]) {
        this.noteOff(source, note)
      }
    }
  }

  releaseAll(): void {
    if (this.noteSources.size === 0) return
    for (const note of this.activeNotes) this.callbacks.onNoteOff(note)
    this.sources.clear()
    this.noteSources.clear()
    this.callbacks.onChange([])
  }
}
