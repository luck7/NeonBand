import {
  PARAMETER_RANGES,
  type ControllableParameter,
  type SynthParameters,
} from '../engine/synthParameters'

export const MIDI_CC_STORAGE_KEY = 'neonband.midi-cc-bindings.v1'

export interface MidiCcBinding {
  controller: number
  parameter: ControllableParameter
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function sanitizeMidiCcBindings(input: unknown): MidiCcBinding[] {
  if (!Array.isArray(input)) return []
  const byController = new Map<number, MidiCcBinding>()
  for (const value of input) {
    if (!isRecord(value)) continue
    const controller = value.controller
    const parameter = value.parameter
    if (
      typeof controller !== 'number' ||
      !Number.isInteger(controller) ||
      controller < 0 ||
      controller > 127 ||
      typeof parameter !== 'string' ||
      !Object.prototype.hasOwnProperty.call(PARAMETER_RANGES, parameter)
    ) {
      continue
    }
    byController.set(controller, { controller, parameter: parameter as ControllableParameter })
  }
  return [...byController.values()].sort((a, b) => a.controller - b.controller)
}

function browserLocalStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null
  } catch {
    return null
  }
}

export function loadMidiCcBindings(
  storage: Storage | null = browserLocalStorage(),
): MidiCcBinding[] {
  if (!storage) return []
  try {
    const raw = storage.getItem(MIDI_CC_STORAGE_KEY)
    return raw ? sanitizeMidiCcBindings(JSON.parse(raw)) : []
  } catch {
    return []
  }
}

export function saveMidiCcBindings(
  bindings: readonly MidiCcBinding[],
  storage: Storage | null = browserLocalStorage(),
): boolean {
  if (!storage) return false
  try {
    storage.setItem(MIDI_CC_STORAGE_KEY, JSON.stringify(sanitizeMidiCcBindings(bindings)))
    return true
  } catch {
    return false
  }
}

export function midiCcValueToParameter(
  controllerValue: number,
  parameter: ControllableParameter,
): number {
  const range = PARAMETER_RANGES[parameter]
  const safeControllerValue = Number.isFinite(controllerValue) ? controllerValue : 0
  const normalized = Math.min(1, Math.max(0, safeControllerValue / 127))
  const value = range.min + normalized * (range.max - range.min)
  const stepped = range.min + Math.round((value - range.min) / range.step) * range.step
  return Math.min(range.max, Math.max(range.min, stepped))
}

export function parameterPatch(
  parameter: ControllableParameter,
  value: number,
): Partial<SynthParameters> {
  return { [parameter]: value } as Partial<SynthParameters>
}
