import { describe, expect, it } from 'vitest'
import { applyModulation, lfoValue, ModulationEngine, sanitizeModulationMatrix } from './modulation'
import { defaultSynthParameters } from './synthParameters'

describe('modulation matrix', () => {
  it('generates the four LFO shapes in the -1…1 range', () => {
    expect(lfoValue('sine', 0.25)).toBeCloseTo(1)
    expect(lfoValue('triangle', 0.25)).toBe(1)
    expect(lfoValue('triangle', 0.75)).toBe(-1)
    expect(lfoValue('square', 0.25)).toBe(1)
    expect(lfoValue('square', 0.75)).toBe(-1)
    expect(lfoValue('sawtooth', 0.75)).toBe(0.5)
  })

  it('sanitizes malformed routes and keeps depths bounded', () => {
    const matrix = sanitizeModulationMatrix({
      lfos: { lfo1: { rate: 1000, shape: 'invalid', phase: 1.25 } },
      routes: [
        { source: 'lfo1', target: 'cutoff', depth: 4 },
        { source: 'unknown', target: 'cutoff', depth: 1 },
      ],
    })
    expect(matrix.lfos.lfo1.rate).toBe(20)
    expect(matrix.lfos.lfo1.shape).toBe('sine')
    expect(matrix.lfos.lfo1.phase).toBe(0.25)
    expect(matrix.routes).toHaveLength(1)
    expect(matrix.routes[0].depth).toBe(1)
    const duplicateIds = sanitizeModulationMatrix({
      routes: [
        { id: 'same', source: 'lfo1', target: 'cutoff', depth: 0.2 },
        { id: 'same', source: 'lfo2', target: 'resonance', depth: 0.2 },
      ],
    })
    expect(new Set(duplicateIds.routes.map((route) => route.id)).size).toBe(2)
  })

  it('applies source to target depth offsets without changing base parameters', () => {
    const engine = new ModulationEngine({
      lfos: {
        lfo1: { rate: 1, shape: 'sine', phase: 0.25 },
        lfo2: { rate: 1, shape: 'sine', phase: 0 },
      },
      routes: [{ id: 'sustain-route', source: 'lfo1', target: 'sustain', depth: 1 }],
    })
    const offsets = engine.processBlock(48_000, 128)
    expect(offsets.sustain).toBeCloseTo(0.5)
    const modulated = applyModulation(defaultSynthParameters, offsets)
    expect(modulated.sustain).toBeCloseTo(1)
    expect(defaultSynthParameters.sustain).toBe(0.55)
    expect(applyModulation(defaultSynthParameters, {}).sustain).toBe(0.55)
  })
})
