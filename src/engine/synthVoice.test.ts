import { describe, expect, it, vi } from 'vitest'
import { defaultSynthParameters } from './synthParameters'
import { SynthVoice } from './synthVoice'

const sampleRate = 44100

describe('SynthVoice', () => {
  it('renders subtractive audio and becomes inactive after release', () => {
    const parameters = { ...defaultSynthParameters, release: 0.01 }
    const voice = new SynthVoice(69, 0.8, parameters, sampleRate)
    for (let index = 0; index < 100; index += 1) {
      expect(Number.isFinite(voice.renderSample(parameters, sampleRate))).toBe(true)
    }
    expect(voice.active).toBe(true)
    voice.noteOff()
    for (let index = 0; index < 1000; index += 1) voice.renderSample(parameters, sampleRate)
    expect(voice.active).toBe(false)
  })

  it('renders 32 simultaneous voices in both synthesis modes', () => {
    for (const mode of ['subtractive', 'fm'] as const) {
      const parameters = { ...defaultSynthParameters, mode }
      const voices = Array.from(
        { length: 32 },
        (_, index) => new SynthVoice(60 + index, 0.8, parameters, sampleRate, index),
      )
      const mix = new Float32Array(128)
      for (let frame = 0; frame < mix.length; frame += 1) {
        for (const voice of voices) mix[frame] += voice.renderSample(parameters, sampleRate)
      }
      expect(mix.every((sample) => Number.isFinite(sample))).toBe(true)
    }
  })

  it('releases FM voices to silence after the filter', () => {
    const parameters = { ...defaultSynthParameters, mode: 'fm' as const, release: 0.001 }
    const voice = new SynthVoice(60, 0.8, parameters, sampleRate)
    for (let index = 0; index < 100; index += 1) voice.renderSample(parameters, sampleRate)
    voice.noteOff()
    let output = 1
    for (let index = 0; index < 1000; index += 1) {
      output = voice.renderSample(parameters, sampleRate)
    }
    expect(voice.active).toBe(false)
    expect(output).toBe(0)
  })

  it('refreshes parameters when a new parameter object is rendered', () => {
    const parameters = { ...defaultSynthParameters }
    const voice = new SynthVoice(60, 0.8, parameters, sampleRate)
    const update = vi.spyOn(voice, 'updateParameters')
    const next = { ...parameters, cutoff: 8000, fmRatio: 2 }
    voice.renderSample(next, sampleRate)
    expect(update).toHaveBeenCalledWith(next, sampleRate)
  })

  it('renders every FM algorithm without producing invalid samples', () => {
    for (let algorithm = 1; algorithm <= 8; algorithm += 1) {
      const parameters = { ...defaultSynthParameters, mode: 'fm' as const, fmAlgorithm: algorithm }
      const voice = new SynthVoice(60, 0.8, parameters, sampleRate)
      for (let index = 0; index < 200; index += 1) {
        expect(Number.isFinite(voice.renderSample(parameters, sampleRate))).toBe(true)
      }
    }
  })
})
