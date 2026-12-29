import { describe, expect, it } from 'vitest'
import { defaultSynthParameters, sanitizeParameters } from './synthParameters'

describe('synth parameters', () => {
  it('provides a complete serializable default model', () => {
    expect(sanitizeParameters()).toEqual(defaultSynthParameters)
    expect(() => JSON.stringify(defaultSynthParameters)).not.toThrow()
  })

  it('clamps numeric values and rejects unknown enum values', () => {
    const parameters = sanitizeParameters({
      cutoff: 999999,
      sustain: 2,
      fmAlgorithm: 99,
      mode: 'invalid' as 'subtractive',
    })
    expect(parameters.cutoff).toBe(18000)
    expect(parameters.sustain).toBe(1)
    expect(parameters.fmAlgorithm).toBe(8)
    expect(parameters.mode).toBe(defaultSynthParameters.mode)
  })

  it('keeps valid partial updates while filling omitted values', () => {
    const parameters = sanitizeParameters({ mode: 'fm', fmRatio: 2 })
    expect(parameters.mode).toBe('fm')
    expect(parameters.fmRatio).toBe(2)
    expect(parameters.oscillator).toBe(defaultSynthParameters.oscillator)
  })
})
