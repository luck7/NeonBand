import { describe, expect, it } from 'vitest'
import { applyDistortion, EffectsProcessor } from './effects'
import { defaultSynthParameters } from '../synthParameters'

describe('effects processor', () => {
  it('bypasses distortion at zero and soft-clips at higher amounts', () => {
    expect(applyDistortion(0.5, 0)).toBe(0.5)
    expect(applyDistortion(0.5, 1)).not.toBe(0.5)
    expect(Math.abs(applyDistortion(100, 1))).toBeLessThanOrEqual(1)
  })

  it('provides a dry path when all effect mixes are zero', () => {
    const effects = new EffectsProcessor(8000)
    effects.setParameters({ ...defaultSynthParameters, delayMix: 0, reverbMix: 0, chorusMix: 0 })
    for (const input of [0, 0.5, -0.25, 1]) {
      expect(effects.process(input)).toBeCloseTo(input, 6)
    }
  })

  it('keeps the complete effects chain finite over time', () => {
    const effects = new EffectsProcessor(8000)
    effects.setParameters(defaultSynthParameters)
    for (let index = 0; index < 2000; index += 1) {
      const output = effects.process(index === 0 ? 1 : 0)
      expect(Number.isFinite(output)).toBe(true)
    }
  })
})
