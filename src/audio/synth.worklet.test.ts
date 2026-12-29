import { afterEach, describe, expect, it, vi } from 'vitest'
import { defaultSynthParameters } from '../engine/synthParameters'
import type { SynthWorkletMessage } from './synthMessages'

interface ProcessorInstance {
  port: {
    onmessage: ((event: MessageEvent) => void) | null
    postMessage: (message: unknown) => void
  }
  process: (inputs: Float32Array[][], outputs: Float32Array[][]) => boolean
}

type ProcessorConstructor = new () => ProcessorInstance

class FakeAudioWorkletProcessor {
  port = { onmessage: null as ((event: MessageEvent) => void) | null, postMessage: vi.fn() }
}

afterEach(() => vi.unstubAllGlobals())

describe('synth Worklet processor', () => {
  it('registers and renders note messages into audio buffers', async () => {
    let Processor: ProcessorConstructor | undefined
    vi.stubGlobal('AudioWorkletProcessor', FakeAudioWorkletProcessor)
    vi.stubGlobal('sampleRate', 44100)
    vi.stubGlobal('registerProcessor', (_name: string, constructor: ProcessorConstructor) => {
      Processor = constructor
    })

    await import('./synth.worklet')
    if (!Processor) throw new Error('Worklet processor was not registered')
    const processor = new Processor()
    const send = (message: SynthWorkletMessage) => {
      processor.port.onmessage?.({ data: message } as MessageEvent)
    }
    const channels = [new Float32Array(128), new Float32Array(128)]

    send({
      type: 'parameters',
      parameters: {
        ...defaultSynthParameters,
        attack: 0.001,
        release: 0.001,
        delayMix: 0,
        reverbMix: 0,
        chorusMix: 0,
      },
    })
    send({ type: 'note-on', note: 69, velocity: 0.8 })
    expect(processor.process([], [channels])).toBe(true)
    expect(channels[0].some((sample) => sample !== 0)).toBe(true)
    expect(channels[0].every((sample) => Number.isFinite(sample))).toBe(true)

    send({ type: 'note-off', note: 69 })
    for (let block = 0; block < 100; block += 1) processor.process([], [channels])
    expect(channels[0].every((sample) => sample === 0)).toBe(true)

    send({ type: 'parameters', parameters: { ...defaultSynthParameters, mode: 'fm' } })
    send({
      type: 'modulation',
      matrix: {
        lfos: {
          lfo1: { rate: 1, shape: 'sine', phase: 0.25 },
          lfo2: { rate: 2, shape: 'triangle', phase: 0 },
        },
        routes: [{ id: 'test-sustain', source: 'lfo1', target: 'sustain', depth: 0.5 }],
      },
    })
    send({ type: 'note-on', note: 60, velocity: 0.8 })
    processor.process([], [channels])
    expect(channels[0].every((sample) => Number.isFinite(sample))).toBe(true)

    send({ type: 'benchmark', enabled: true })
    for (let block = 0; block < 64; block += 1) processor.process([], [channels])
    expect(processor.port.postMessage).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'benchmark-result', blocks: 64, sampleRate: 44100 }),
    )
  })
})
