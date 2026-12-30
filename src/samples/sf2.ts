export interface SfzRegion {
  sample: string
  rootKey: number
  lowKey: number
  highKey: number
  lowVelocity: number
  highVelocity: number
  tuning: number
  loopMode: boolean
  loopStart: number
  loopEnd: number
}

export interface SoundPack {
  format: 'sf2' | 'sfz'
  name: string
  samples: Array<{
    name: string
    data: ArrayBuffer
    sampleRate: number
    rootKey: number
    loopStart?: number
    loopEnd?: number
  }>
  regions: SfzRegion[]
}

const asciiDecoder = new TextDecoder('ascii')

function readAscii(bytes: Uint8Array, start: number, length: number): string {
  return asciiDecoder
    .decode(bytes.subarray(start, start + length))
    .replace(/\0.*$/, '')
    .trim()
}

function u16(bytes: Uint8Array, offset: number): number {
  return bytes[offset] | (bytes[offset + 1] << 8)
}
function u32(bytes: Uint8Array, offset: number): number {
  return (
    (bytes[offset] |
      (bytes[offset + 1] << 8) |
      (bytes[offset + 2] << 16) |
      (bytes[offset + 3] << 24)) >>>
    0
  )
}
function i16(bytes: Uint8Array, offset: number): number {
  const value = u16(bytes, offset)
  return value & 0x8000 ? value - 0x10000 : value
}

interface Chunk {
  id: string
  start: number
  end: number
}

function chunks(bytes: Uint8Array, start: number, end: number): Chunk[] {
  const result: Chunk[] = []
  let offset = start
  while (offset + 8 <= end) {
    const id = readAscii(bytes, offset, 4)
    const size = u32(bytes, offset + 4)
    const chunkStart = offset + 8
    const chunkEnd = Math.min(end, chunkStart + size)
    if (chunkEnd < chunkStart) break
    result.push({ id, start: chunkStart, end: chunkEnd })
    offset = chunkStart + size + (size % 2)
  }
  return result
}

function parseGenerator(bytes: Uint8Array, start: number, end: number): Map<number, number> {
  const generators = new Map<number, number>()
  for (let offset = start; offset + 4 <= end; offset += 4) {
    generators.set(u16(bytes, offset), u16(bytes, offset + 2))
  }
  return generators
}

/** Parse the RIFF tables needed to map SF2 presets/instruments to PCM samples. */
export function parseSf2(input: ArrayBuffer): SoundPack {
  const bytes = new Uint8Array(input)
  if (readAscii(bytes, 0, 4) !== 'RIFF' || readAscii(bytes, 8, 4) !== 'sfbk') {
    throw new Error('Invalid SF2 RIFF header')
  }
  const root = chunks(bytes, 12, Math.min(bytes.length, 8 + u32(bytes, 4)))
  const sdta = root.find(
    (chunk) => chunk.id === 'LIST' && readAscii(bytes, chunk.start, 4) === 'sdta',
  )
  const pdta = root.find(
    (chunk) => chunk.id === 'LIST' && readAscii(bytes, chunk.start, 4) === 'pdta',
  )
  if (!sdta || !pdta) throw new Error('SF2 is missing sample or preset data')
  const sampleChunk = chunks(bytes, sdta.start + 4, sdta.end).find((chunk) => chunk.id === 'smpl')
  const pdtaChunks = chunks(bytes, pdta.start + 4, pdta.end)
  const shdr = pdtaChunks.find((chunk) => chunk.id === 'shdr')
  const inst = pdtaChunks.find((chunk) => chunk.id === 'inst')
  const ibag = pdtaChunks.find((chunk) => chunk.id === 'ibag')
  const igen = pdtaChunks.find((chunk) => chunk.id === 'igen')
  if (!sampleChunk || !shdr || !inst || !ibag || !igen) throw new Error('Incomplete SF2 headers')

  const sampleHeaders: Array<SoundPack['samples'][number] | null> = []
  for (let offset = shdr.start; offset + 46 <= shdr.end; offset += 46) {
    const name = readAscii(bytes, offset, 20)
    if (name === 'EOS') break
    const start = u32(bytes, offset + 20)
    const end = u32(bytes, offset + 24)
    const sampleRate = u32(bytes, offset + 36)
    if (end <= start || end * 2 > sampleChunk.end - sampleChunk.start || !sampleRate) {
      // Keep the shdr index stable even when a malformed entry is skipped.
      sampleHeaders.push(null)
      continue
    }
    const loopStart = u32(bytes, offset + 28)
    const loopEnd = u32(bytes, offset + 32)
    sampleHeaders.push({
      name,
      data: bytes.slice(sampleChunk.start + start * 2, sampleChunk.start + end * 2).buffer,
      sampleRate,
      rootKey: bytes[offset + 40],
      loopStart: loopStart >= start && loopEnd > loopStart && loopEnd <= end ? loopStart : 0,
      loopEnd: loopStart >= start && loopEnd > loopStart && loopEnd <= end ? loopEnd : 0,
    })
  }
  const samples = sampleHeaders.filter(
    (sample): sample is SoundPack['samples'][number] => sample !== null,
  )

  const instruments = []
  for (let offset = inst.start; offset + 22 <= inst.end; offset += 22) {
    const name = readAscii(bytes, offset, 20)
    if (name === 'EOI') break
    instruments.push({ name, bag: u16(bytes, offset + 20) })
  }
  const bags = []
  for (let offset = ibag.start; offset + 4 <= ibag.end; offset += 4) {
    bags.push(u16(bytes, offset))
  }
  const regions: SfzRegion[] = []
  for (const instrument of instruments) {
    const bagStart = instrument.bag
    const bagEnd = bags[bagStart + 1] ?? bags.length
    let global = new Map<number, number>()
    for (let bag = bagStart; bag < bagEnd; bag += 1) {
      const genStart = bags[bag]
      const genEnd = bags[bag + 1] ?? Math.floor((igen.end - igen.start) / 4)
      const generators = parseGenerator(bytes, igen.start + genStart * 4, igen.start + genEnd * 4)
      if (!generators.has(53)) {
        global = new Map([...global, ...generators])
        continue
      }
      const merged = new Map([...global, ...generators])
      const sampleIndex = merged.get(53)!
      const sample = sampleHeaders[sampleIndex]
      if (!sample) continue
      let tuning = 0
      for (let generator = genStart; generator < genEnd; generator += 1) {
        const offset = igen.start + generator * 4
        const operator = u16(bytes, offset)
        if (operator === 51) tuning += i16(bytes, offset + 2)
        if (operator === 52) tuning += i16(bytes, offset + 2) / 100
      }
      const keyRange = merged.get(43) ?? 0x7f00
      const velocityRange = merged.get(44) ?? 0x7f00
      const overridingRootKey = merged.get(58)
      regions.push({
        sample: sample.name,
        rootKey:
          overridingRootKey !== undefined && overridingRootKey <= 127
            ? overridingRootKey
            : sample.rootKey,
        lowKey: keyRange & 0xff,
        highKey: keyRange >> 8,
        lowVelocity: velocityRange & 0xff,
        highVelocity: velocityRange >> 8,
        tuning,
        loopMode: (merged.get(54) ?? 0) !== 0,
        loopStart: sample.loopStart ?? 0,
        loopEnd: sample.loopEnd ?? 0,
      })
    }
  }
  return { format: 'sf2', name: 'SF2 Sound Pack', samples, regions }
}

function parseSfzValue(value: string): number {
  if (/^-?\d+(\.\d+)?$/.test(value)) return Number(value)
  if (/^#\d+$/.test(value)) return Number(value.slice(1))
  const note = /^([a-gA-G])([#b]?)(-?\d+)$/.exec(value)
  if (note) {
    const semitones: Record<string, number> = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 }
    const accidental = note[2] === '#' ? 1 : note[2] === 'b' ? -1 : 0
    return (Number(note[3]) + 1) * 12 + semitones[note[1].toLowerCase()] + accidental
  }
  return 0
}

/** Parse common SFZ zone directives; external audio files remain separate inputs. */
export function parseSfz(input: string, basePath = ''): SoundPack {
  const regions: SfzRegion[] = []
  const defaults: SfzRegion = {
    sample: '',
    rootKey: 60,
    lowKey: 0,
    highKey: 127,
    lowVelocity: 0,
    highVelocity: 127,
    tuning: 0,
    loopMode: false,
    loopStart: 0,
    loopEnd: 0,
  }
  const global: Partial<SfzRegion> = {}
  let group: Partial<SfzRegion> = {}
  let current: Partial<SfzRegion> | null = null
  let section = ''

  const flush = () => {
    if (current?.sample) regions.push({ ...defaults, ...current } as SfzRegion)
    current = null
  }
  const apply = (target: Partial<SfzRegion>, key: string, value: string) => {
    if (key === 'sample') target.sample = value
    else if (key === 'pitch_keycenter') target.rootKey = parseSfzValue(value)
    else if (key === 'lokey') target.lowKey = parseSfzValue(value)
    else if (key === 'hikey') target.highKey = parseSfzValue(value)
    else if (key === 'lovel') target.lowVelocity = parseSfzValue(value)
    else if (key === 'hivel') target.highVelocity = parseSfzValue(value)
    else if (key === 'tune') target.tuning = parseSfzValue(value)
    else if (key === 'loop_mode') target.loopMode = parseSfzValue(value) !== 0
    else if (key === 'loop_start') target.loopStart = parseSfzValue(value)
    else if (key === 'loop_end') target.loopEnd = parseSfzValue(value)
  }

  const tokens = input.replace(/^\uFEFF/, '').replace(/\/\/.*$/gm, '')
  // Sample paths may contain spaces; stop at the next header or key/value pair.
  const tokenPattern =
    /<([\w_]+)>|sample\s*=\s*(?:"([^"]*)"|([^<]*?))(?=\s+(?:[\w.]+\s*=|<)|$)|([\w.]+)\s*=\s*([^\s<]+)/gim
  for (const match of tokens.matchAll(tokenPattern)) {
    if (match[1]) {
      const nextSection = match[1].toLowerCase()
      if (nextSection === 'region' || nextSection === 'group' || nextSection === 'global') flush()
      section = nextSection
      if (section === 'region') current = { ...global, ...group }
      if (section === 'group') group = {}
      continue
    }
    const key = (match[4] ?? 'sample').toLowerCase()
    const value = match[2] ?? match[3] ?? match[5]
    if (value === undefined) continue
    if (section === 'global') apply(global, key, value)
    else if (section === 'group') apply(group, key, value)
    else if (section === 'region' && current) apply(current, key, value)
  }
  flush()
  return {
    format: 'sfz',
    name: 'SFZ Sound Pack',
    samples: [],
    regions: regions.map((item) => ({
      ...item,
      sample: basePath ? `${basePath.replace(/\/$/, '')}/${item.sample}` : item.sample,
    })),
  }
}

export function parseSoundPack(bytes: ArrayBuffer, filename: string): SoundPack {
  const extension = filename.split('.').pop()?.toLowerCase()
  if (extension === 'sf2') return parseSf2(bytes)
  if (extension === 'sfz') return parseSfz(new TextDecoder().decode(bytes))
  throw new Error('Only .sf2 and .sfz files are supported')
}

export interface DecodedSoundSample {
  name: string
  buffer: AudioBuffer
  rootKey: number
}

/** Convert SF2's raw little-endian signed 16-bit PCM without requiring a WAV wrapper. */
export function pcm16ToAudioBuffer(
  context: BaseAudioContext,
  data: ArrayBuffer,
  sampleRate: number,
): AudioBuffer {
  const bytes = new Uint8Array(data)
  const frameCount = Math.floor(bytes.byteLength / 2)
  const buffer = context.createBuffer(1, frameCount, sampleRate)
  const samples = new Float32Array(frameCount)
  const view = new DataView(data)
  for (let frame = 0; frame < frameCount; frame += 1) {
    samples[frame] = view.getInt16(frame * 2, true) / 32768
  }
  buffer.getChannelData(0).set(samples)
  return buffer
}

/** Decode embedded SF2 PCM and any supplied external SFZ audio files. */
export async function decodeSoundSamples(
  pack: SoundPack,
  context: BaseAudioContext,
  files?: Map<string, ArrayBuffer>,
): Promise<DecodedSoundSample[]> {
  const internal = pack.samples.map((sample) => ({
    name: sample.name,
    rootKey: sample.rootKey,
    buffer: pcm16ToAudioBuffer(context, sample.data, sample.sampleRate),
  }))
  const external = await Promise.all(
    pack.regions.map(async (region): Promise<DecodedSoundSample | null> => {
      const data = files?.get(region.sample)
      if (!data) return null
      try {
        return {
          name: region.sample,
          rootKey: region.rootKey,
          buffer: await context.decodeAudioData(data.slice(0)),
        }
      } catch {
        return null
      }
    }),
  )
  const unique = new Map<string, DecodedSoundSample>()
  for (const sample of [...internal, ...external]) {
    if (sample && !unique.has(sample.name)) unique.set(sample.name, sample)
  }
  return [...unique.values()]
}
