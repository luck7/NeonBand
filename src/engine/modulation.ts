import type { SynthParameters } from './synthParameters'
import { sanitizeParameters } from './synthParameters'

export const LFO_IDS = ['lfo1', 'lfo2'] as const
export const LFO_SHAPES = ['sine', 'triangle', 'square', 'sawtooth'] as const
export const MODULATION_TARGETS = [
  'detune',
  'pulseWidth',
  'cutoff',
  'resonance',
  'attack',
  'decay',
  'sustain',
  'release',
  'fmRatio',
  'fmModulationIndex',
  'delayMix',
  'reverbMix',
  'chorusMix',
  'distortionAmount',
] as const

export type LfoId = (typeof LFO_IDS)[number]
export type LfoShape = (typeof LFO_SHAPES)[number]
export type ModulationTarget = (typeof MODULATION_TARGETS)[number]

export interface LfoSettings {
  rate: number
  shape: LfoShape
  phase: number
}

export interface ModulationRoute {
  id: string
  source: LfoId
  target: ModulationTarget
  /** Normalized modulation depth in the range -1…1. */
  depth: number
}

export interface ModulationMatrix {
  lfos: Record<LfoId, LfoSettings>
  routes: ModulationRoute[]
}

export const MODULATION_TARGET_LIMITS: Readonly<
  Record<ModulationTarget, { min: number; max: number }>
> = {
  detune: { min: 0, max: 50 },
  pulseWidth: { min: 0.05, max: 0.95 },
  cutoff: { min: 40, max: 18000 },
  resonance: { min: 0.1, max: 20 },
  attack: { min: 0.001, max: 5 },
  decay: { min: 0.001, max: 5 },
  sustain: { min: 0, max: 1 },
  release: { min: 0.01, max: 8 },
  fmRatio: { min: 0.25, max: 4 },
  fmModulationIndex: { min: 0, max: 12 },
  delayMix: { min: 0, max: 1 },
  reverbMix: { min: 0, max: 1 },
  chorusMix: { min: 0, max: 1 },
  distortionAmount: { min: 0, max: 1 },
}

export const defaultModulationMatrix: ModulationMatrix = {
  lfos: {
    lfo1: { rate: 0.5, shape: 'sine', phase: 0 },
    lfo2: { rate: 2, shape: 'triangle', phase: 0 },
  },
  routes: [],
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function finite(value: unknown, fallback: number, min: number, max: number): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : fallback
}

function wrapPhase(value: number): number {
  return value - Math.floor(value)
}

function sanitizeLfo(value: unknown, fallback: LfoSettings): LfoSettings {
  const record = isRecord(value) ? value : {}
  const shape = LFO_SHAPES.includes(record.shape as LfoShape)
    ? (record.shape as LfoShape)
    : fallback.shape
  return {
    rate: finite(record.rate, fallback.rate, 0.01, 20),
    shape,
    phase: wrapPhase(finite(record.phase, fallback.phase, -1000, 1000)),
  }
}

function sanitizeRoute(value: unknown, index: number): ModulationRoute | null {
  if (!isRecord(value)) return null
  const source = LFO_IDS.includes(value.source as LfoId) ? (value.source as LfoId) : null
  const target = MODULATION_TARGETS.includes(value.target as ModulationTarget)
    ? (value.target as ModulationTarget)
    : null
  if (!source || !target) return null
  return {
    id: typeof value.id === 'string' && value.id ? value.id : `route-${index + 1}`,
    source,
    target,
    depth: finite(value.depth, 0, -1, 1),
  }
}

/** Validate and normalize modulation data crossing UI, preset, and Worklet boundaries. */
export function sanitizeModulationMatrix(input: unknown = {}): ModulationMatrix {
  const record = isRecord(input) ? input : {}
  const lfos = isRecord(record.lfos) ? record.lfos : {}
  const routes = Array.isArray(record.routes) ? record.routes : []
  const sanitizedRoutes = routes
    .map((route, index) => sanitizeRoute(route, index))
    .filter((route): route is ModulationRoute => route !== null)
  const usedIds = new Set<string>()
  const uniqueRoutes = sanitizedRoutes.map((route, index) => {
    let id = route.id
    let suffix = index + 1
    while (usedIds.has(id)) {
      id = `${route.id}-${suffix}`
      suffix += 1
    }
    usedIds.add(id)
    return { ...route, id }
  })
  return {
    lfos: {
      lfo1: sanitizeLfo(lfos.lfo1, defaultModulationMatrix.lfos.lfo1),
      lfo2: sanitizeLfo(lfos.lfo2, defaultModulationMatrix.lfos.lfo2),
    },
    routes: uniqueRoutes,
  }
}

export function lfoValue(shape: LfoShape, phase: number): number {
  const wrapped = wrapPhase(phase)
  switch (shape) {
    case 'sine':
      return Math.sin(wrapped * Math.PI * 2)
    case 'triangle':
      if (wrapped < 0.25) return wrapped * 4
      if (wrapped < 0.75) return 2 - wrapped * 4
      return wrapped * 4 - 4
    case 'square':
      return wrapped < 0.5 ? 1 : -1
    case 'sawtooth':
      return wrapped * 2 - 1
  }
}

/**
 * Control-rate modulation processor. It advances LFOs once per audio block and
 * stores target offsets in preallocated storage, avoiding per-sample allocation.
 */
export class ModulationEngine {
  private matrix: ModulationMatrix = sanitizeModulationMatrix(defaultModulationMatrix)
  private phases: Record<LfoId, number> = { lfo1: 0, lfo2: 0 }
  private offsets: Partial<Record<ModulationTarget, number>> = {}
  private offsetsActive = false

  constructor(matrix: ModulationMatrix = defaultModulationMatrix) {
    this.setMatrix(matrix)
  }

  get active(): boolean {
    return this.matrix.routes.some((route) => route.depth !== 0)
  }

  setMatrix(matrix: ModulationMatrix): void {
    this.matrix = sanitizeModulationMatrix(matrix)
    for (const id of LFO_IDS) this.phases[id] = this.matrix.lfos[id].phase
  }

  processBlock(
    sampleRate: number,
    frameCount: number,
  ): Readonly<Partial<Record<ModulationTarget, number>>> {
    if (!this.active || sampleRate <= 0 || frameCount <= 0) {
      if (this.offsetsActive) {
        for (const target of MODULATION_TARGETS) delete this.offsets[target]
        this.offsetsActive = false
      }
      return this.offsets
    }
    this.offsetsActive = true
    for (const target of MODULATION_TARGETS) delete this.offsets[target]

    const values: Record<LfoId, number> = { lfo1: 0, lfo2: 0 }
    for (const id of LFO_IDS) {
      const settings = this.matrix.lfos[id]
      values[id] = lfoValue(settings.shape, this.phases[id])
      this.phases[id] = wrapPhase(this.phases[id] + (settings.rate * frameCount) / sampleRate)
    }

    for (const route of this.matrix.routes) {
      const limits = MODULATION_TARGET_LIMITS[route.target]
      const scale = (limits.max - limits.min) / 2
      const offset = values[route.source] * route.depth * scale
      this.offsets[route.target] = (this.offsets[route.target] ?? 0) + offset
    }
    return this.offsets
  }
}

/** Apply control-rate offsets without mutating the user's base preset parameters. */
export function applyModulation(
  parameters: SynthParameters,
  offsets: Readonly<Partial<Record<ModulationTarget, number>>>,
): SynthParameters {
  const patch: Partial<SynthParameters> = { ...parameters }
  for (const target of MODULATION_TARGETS) {
    const offset = offsets[target]
    if (offset !== undefined && Number.isFinite(offset))
      patch[target] = (parameters[target] ?? 0) + offset
  }
  return sanitizeParameters(patch)
}
