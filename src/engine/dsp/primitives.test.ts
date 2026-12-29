import { describe, expect, it } from 'vitest'
import { ADSR, BiquadFilter, Oscillator } from './primitives'
import type { ADSRParameters } from '../synthParameters'

const envelopeParameters: ADSRParameters = {
  attack: 0.01,
  decay: 0.1,
  sustain: 0.5,
  release: 0.1,
}

describe('DSP primitives', () => {
  it('runs through ADSR stages and finishes after release', () => {
    const envelope = new ADSR()
    envelope.noteOn()
    for (let index = 0; index < 441; index += 1) envelope.process(44100, envelopeParameters)
    expect(envelope.level).toBe(1)

    for (let index = 0; index < 4410; index += 1) envelope.process(44100, envelopeParameters)
    expect(envelope.level).toBeCloseTo(0.5, 5)

    envelope.noteOff()
    for (let index = 0; index < 4410; index += 1) envelope.process(44100, envelopeParameters)
    expect(envelope.level).toBe(0)
    expect(envelope.isActive).toBe(false)
  })

  it('implements a stable low-pass biquad with unity DC gain', () => {
    const filter = new BiquadFilter()
    filter.setLowpass(1000, 0.707, 44100)
    let output = 0
    for (let index = 0; index < 2000; index += 1) output = filter.process(1)
    expect(output).toBeCloseTo(1, 4)
    expect(Number.isFinite(output)).toBe(true)
  })

  it('generates bounded waveforms for every oscillator type', () => {
    for (const waveform of ['sawtooth', 'square', 'pulse'] as const) {
      const oscillator = new Oscillator(440, waveform)
      for (let index = 0; index < 1000; index += 1) {
        const sample = oscillator.process(44100)
        expect(sample).toBeGreaterThanOrEqual(-1)
        expect(sample).toBeLessThanOrEqual(1)
        expect(Number.isFinite(sample)).toBe(true)
      }
    }
  })
})
