export interface PoolableVoice {
  note: number
  held: boolean
  active: boolean
  age: number
}

export interface VoiceAllocation<T> {
  voice: T
  created: boolean
  stolen: boolean
}

/**
 * Fixed-capacity voice storage. Released tails are reused first; if every
 * voice is held, the oldest voice is stolen to make room for a new note.
 */
export class VoicePool<T extends PoolableVoice> {
  private voices: T[] = []

  constructor(readonly maxPolyphony = 32) {
    if (!Number.isInteger(maxPolyphony) || maxPolyphony < 1) {
      throw new Error('maxPolyphony must be a positive integer')
    }
  }

  get size(): number {
    return this.voices.length
  }

  values(): readonly T[] {
    return this.voices
  }

  allocate(note: number, create: (note: number) => T): VoiceAllocation<T> {
    const existing = this.voices.find((voice) => voice.active && voice.held && voice.note === note)
    if (existing) return { voice: existing, created: false, stolen: false }

    let index = this.voices.findIndex((voice) => !voice.active)
    let stolen = false

    if (index < 0 && this.voices.length < this.maxPolyphony) {
      const voice = create(note)
      this.voices.push(voice)
      return { voice, created: true, stolen: false }
    }

    if (index < 0) {
      index = this.voices.findIndex((voice) => !voice.held)
      stolen = true
    }
    if (index < 0) {
      index = this.oldestVoiceIndex()
      stolen = true
    }

    const voice = create(note)
    if (index < 0) this.voices.push(voice)
    else this.voices[index] = voice
    return { voice, created: true, stolen }
  }

  release(note: number): T | undefined {
    const voice = this.voices.find(
      (candidate) => candidate.active && candidate.held && candidate.note === note,
    )
    if (!voice) return undefined
    voice.held = false
    return voice
  }

  releaseAll(): T[] {
    const released = this.voices.filter((voice) => voice.active && voice.held)
    released.forEach((voice) => {
      voice.held = false
    })
    return released
  }

  cleanup(): void {
    this.voices = this.voices.filter((voice) => voice.active)
  }

  private oldestVoiceIndex(): number {
    let oldestIndex = 0
    for (let index = 1; index < this.voices.length; index += 1) {
      if (this.voices[index].age > this.voices[oldestIndex].age) oldestIndex = index
    }
    return oldestIndex
  }
}
