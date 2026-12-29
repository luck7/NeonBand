import { midiNoteToFrequency } from './keyboard'
import { sanitizeParameters, type SynthParameters } from './synthParameters'
import type { PoolableVoice } from './voicePool'

export const FAUST_VOICE_IDS = ['dx7', 'strings', 'glass'] as const
export type FaustVoiceId = (typeof FAUST_VOICE_IDS)[number]
export type FaustEngineId = FaustVoiceId | 'native'

export function isFaustVoiceId(value: unknown): value is FaustVoiceId {
  return typeof value === 'string' && (FAUST_VOICE_IDS as readonly string[]).includes(value)
}

export interface FaustControl {
  address: string
  index: number
  type?: string
  init?: number
  min?: number
  max?: number
  step?: number
}

export interface FaustDspMeta {
  name: string
  filename?: string
  version?: string
  compile_options?: string
  size: number
  inputs: number
  outputs: number
  ui: unknown
}

export interface FaustVoiceOptions {
  module: WebAssembly.Module
  metadata: FaustDspMeta
  sampleRate: number
  bufferSize?: number
}

interface FaustVoiceInit extends FaustVoiceOptions {
  note: number
  velocity: number
  age: number
  parameters: SynthParameters
}

interface FaustApi {
  memory?: WebAssembly.Memory
  getNumInputs(dsp: number): number
  getNumOutputs(dsp: number): number
  init(dsp: number, sampleRate: number): void
  instanceClear(dsp: number): void
  instanceInit(dsp: number, sampleRate: number): void
  compute(dsp: number, count: number, inputs: number, outputs: number): void
  setParamValue(dsp: number, index: number, value: number): void
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

/** Flatten Faust's nested UI groups into the control indices used by the ABI. */
export function collectFaustControls(input: unknown): FaustControl[] {
  const controls: FaustControl[] = []
  const visit = (value: unknown) => {
    if (Array.isArray(value)) {
      value.forEach(visit)
      return
    }
    if (!isRecord(value)) return
    if (Array.isArray(value.items)) visit(value.items)
    if (typeof value.address === 'string' && typeof value.index === 'number') {
      controls.push({
        address: value.address,
        index: value.index,
        ...(typeof value.type === 'string' ? { type: value.type } : {}),
        ...(typeof value.init === 'number' ? { init: value.init } : {}),
        ...(typeof value.min === 'number' ? { min: value.min } : {}),
        ...(typeof value.max === 'number' ? { max: value.max } : {}),
        ...(typeof value.step === 'number' ? { step: value.step } : {}),
      })
    }
  }
  visit(input)
  return controls
}

function mathImports() {
  return {
    _abs: Math.abs,
    _acosf: Math.acos,
    _asinf: Math.asin,
    _atanf: Math.atan,
    _atan2f: Math.atan2,
    _ceilf: Math.ceil,
    _cosf: Math.cos,
    _expf: Math.exp,
    _floorf: Math.floor,
    _fmodf: (x: number, y: number) => x % y,
    _logf: Math.log,
    _log10f: Math.log10,
    _max_f: Math.max,
    _min_f: Math.min,
    _remainderf: (x: number, y: number) => x - Math.round(x / y) * y,
    _powf: Math.pow,
    _roundf: Math.round,
    _sinf: Math.sin,
    _sqrtf: Math.sqrt,
    _tanf: Math.tan,
    _acoshf: Math.acosh,
    _asinhf: Math.asinh,
    _atanhf: Math.atanh,
    _coshf: Math.cosh,
    _sinhf: Math.sinh,
    _tanhf: Math.tanh,
    _isnanf: Number.isNaN,
    _isinff: (x: number) => !Number.isFinite(x),
    _copysignf: (x: number, y: number) => (Math.sign(x) === Math.sign(y) ? x : -x),
    _acos: Math.acos,
    _asin: Math.asin,
    _atan: Math.atan,
    _atan2: Math.atan2,
    _ceil: Math.ceil,
    _cos: Math.cos,
    _exp: Math.exp,
    _floor: Math.floor,
    _fmod: (x: number, y: number) => x % y,
    _log: Math.log,
    _log10: Math.log10,
    _max_: Math.max,
    _min_: Math.min,
    _remainder: (x: number, y: number) => x - Math.round(x / y) * y,
    _pow: Math.pow,
    _round: Math.round,
    _sin: Math.sin,
    _sqrt: Math.sqrt,
    _tan: Math.tan,
    _acosh: Math.acosh,
    _asinh: Math.asinh,
    _atanh: Math.atanh,
    _cosh: Math.cosh,
    _sinh: Math.sinh,
    _tanh: Math.tanh,
    _isnan: Number.isNaN,
    _isinf: (x: number) => !Number.isFinite(x),
    _copysign: (x: number, y: number) => (Math.sign(x) === Math.sign(y) ? x : -x),
  }
}

function requiredMemory(metadata: FaustDspMeta, bufferSize: number): number {
  const inputs = metadata.inputs
  const outputs = metadata.outputs
  return metadata.size + (inputs + outputs) * 4 + (inputs + outputs) * bufferSize * 4
}

/** One mono Faust DSP instance, including its WASM linear-memory audio buffers. */
export class FaustVoice implements PoolableVoice {
  held = true
  active = true
  note: number
  age: number

  private readonly api: FaustApi
  private readonly memory: WebAssembly.Memory
  private readonly controls: FaustControl[]
  private readonly inputTable: number
  private readonly outputTable: number
  private readonly outputChannels: Float32Array[]
  private readonly sampleRate: number
  private readonly bufferSize: number
  private parameters: SynthParameters
  private releaseFrames = 0

  constructor({
    module,
    metadata,
    sampleRate,
    bufferSize = 128,
    note,
    velocity,
    age,
    parameters,
  }: FaustVoiceInit) {
    if (!Number.isInteger(metadata.size) || metadata.size < 0 || metadata.size % 4 !== 0) {
      throw new Error('Invalid Faust DSP size')
    }
    if (!Number.isInteger(bufferSize) || bufferSize < 1 || bufferSize > 8192) {
      throw new Error('Invalid Faust block size')
    }
    if (!Number.isFinite(sampleRate) || sampleRate <= 0) {
      throw new Error('Invalid Faust sample rate')
    }
    if (
      !Number.isInteger(metadata.inputs) ||
      !Number.isInteger(metadata.outputs) ||
      metadata.inputs < 0 ||
      metadata.outputs < 1 ||
      metadata.inputs > 8 ||
      metadata.outputs > 8
    ) {
      throw new Error('Invalid Faust DSP audio interface')
    }
    this.note = note
    this.age = age
    this.sampleRate = sampleRate
    this.bufferSize = bufferSize
    this.parameters = sanitizeParameters(parameters)
    this.controls = collectFaustControls(metadata.ui)

    const moduleImports = WebAssembly.Module.imports(module)
    const needsMemory = moduleImports.some((entry) => entry.kind === 'memory')
    const memoryBytes = requiredMemory(metadata, bufferSize)
    const externalMemory = needsMemory
      ? new WebAssembly.Memory({ initial: Math.max(1, Math.ceil(memoryBytes / 65536) + 1) })
      : undefined
    const env: Record<string, unknown> = {
      ...mathImports(),
      table: new WebAssembly.Table({ initial: 0, element: 'anyfunc' }),
      memoryBase: 0,
      tableBase: 0,
    }
    if (externalMemory) env.memory = externalMemory
    const instance = new WebAssembly.Instance(module, { env } as WebAssembly.Imports)
    this.api = instance.exports as unknown as FaustApi
    const memory = this.api.memory ?? externalMemory
    if (!memory) throw new Error('Faust DSP did not provide linear memory')
    this.memory = memory

    const inputs = this.api.getNumInputs(0)
    const outputs = this.api.getNumOutputs(0)
    if (inputs !== metadata.inputs || outputs !== metadata.outputs) {
      throw new Error('Faust metadata does not match the WASM audio interface')
    }
    this.inputTable = metadata.size
    this.outputTable = this.inputTable + inputs * 4
    const inputBuffers = this.outputTable + outputs * 4
    const outputBuffers = inputBuffers + inputs * bufferSize * 4
    const end = outputBuffers + outputs * bufferSize * 4
    if (this.memory.buffer.byteLength < end) {
      this.memory.grow(Math.ceil((end - this.memory.buffer.byteLength) / 65536))
    }
    const heap32 = new Int32Array(this.memory.buffer)
    const heap = new Float32Array(this.memory.buffer)
    for (let channel = 0; channel < inputs; channel += 1) {
      heap32[(this.inputTable >> 2) + channel] = inputBuffers + channel * bufferSize * 4
    }
    for (let channel = 0; channel < outputs; channel += 1) {
      heap32[(this.outputTable >> 2) + channel] = outputBuffers + channel * bufferSize * 4
    }
    heap.fill(0, inputBuffers / 4, outputBuffers / 4)
    this.api.init(0, sampleRate)
    this.outputChannels = Array.from({ length: outputs }, (_, channel) => {
      const pointer = heap32[(this.outputTable >> 2) + channel]
      return new Float32Array(this.memory.buffer, pointer, bufferSize)
    })
    this.setDefaults()
    this.applyParameters(this.parameters)
    this.noteOn(note, velocity)
  }

  private setControl(suffix: string, value: number): void {
    if (!Number.isFinite(value)) return
    for (const control of this.controls) {
      if (!control.address.endsWith(`/${suffix}`)) continue
      const min = control.min ?? -Number.MAX_VALUE
      const max = control.max ?? Number.MAX_VALUE
      this.api.setParamValue(0, control.index, clamp(value, min, max))
    }
  }

  private setDefaults(): void {
    for (const control of this.controls) {
      this.api.setParamValue(0, control.index, control.init ?? 0)
    }
  }

  applyParameters(parameters: SynthParameters): void {
    this.parameters = sanitizeParameters(parameters)
    const values: Record<string, number> = {
      cutoff: this.parameters.cutoff,
      resonance: this.parameters.resonance,
      attack: this.parameters.attack,
      decay: this.parameters.decay,
      sustain: this.parameters.sustain,
      release: this.parameters.release,
      ratio: this.parameters.fmRatio,
      index: this.parameters.fmModulationIndex,
      brightness: clamp(this.parameters.cutoff / 18000, 0, 1),
      tone: clamp(this.parameters.cutoff / 18000, 0, 1),
    }
    for (const [suffix, value] of Object.entries(values)) this.setControl(suffix, value)
  }

  noteOn(note: number, velocity: number): void {
    this.note = note
    this.held = true
    this.active = true
    this.releaseFrames = 0
    const safeVelocity = clamp(Number.isFinite(velocity) ? velocity : 0.8, 0.01, 1)
    this.setControl('freq', midiNoteToFrequency(note))
    this.setControl('key', note)
    this.setControl('gate', 1)
    this.setControl('velocity', safeVelocity)
    this.setControl('gain', safeVelocity)
    this.setControl('vel', safeVelocity)
  }

  noteOff(): void {
    this.held = false
    this.setControl('gate', 0)
    this.releaseFrames = Math.round(this.sampleRate * clamp(this.parameters.release, 0.01, 8))
  }

  reset(note: number, velocity: number, age: number, parameters: SynthParameters): void {
    this.api.instanceClear(0)
    this.api.instanceInit(0, this.sampleRate)
    this.age = age
    this.parameters = sanitizeParameters(parameters)
    this.setDefaults()
    this.applyParameters(this.parameters)
    this.noteOn(note, velocity)
  }

  renderBlock(frameCount: number): readonly Float32Array[] {
    const count = Math.min(this.bufferSize, Math.max(0, Math.floor(frameCount)))
    if (count === 0) return this.outputChannels
    for (const channel of this.outputChannels) channel.fill(0, 0, count)
    this.api.compute(0, count, this.inputTable, this.outputTable)
    if (!this.held) {
      this.releaseFrames = Math.max(0, this.releaseFrames - count)
      if (this.releaseFrames === 0) this.active = false
    }
    return this.outputChannels
  }
}
