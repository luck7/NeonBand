// @vitest-environment node
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defaultSynthParameters } from '../src/engine/synthParameters'
import type { SynthWorkletMessage } from '../src/audio/synthMessages'

interface ProcessorInstance {
  port: {
    onmessage: ((event: MessageEvent) => void) | null
    postMessage: ReturnType<typeof vi.fn>
  }
  process: (inputs: Float32Array[][], outputs: Float32Array[][]) => boolean
}

type ProcessorConstructor = new () => ProcessorInstance

class FakeAudioWorkletProcessor {
  port = { onmessage: null as ((event: MessageEvent) => void) | null, postMessage: vi.fn() }
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})

describe('Faust Worklet bridge', () => {
  it('queues notes during loading and captures blocks through both bridge modes', async () => {
    let Processor: ProcessorConstructor | undefined
    vi.stubGlobal('AudioWorkletProcessor', FakeAudioWorkletProcessor)
    vi.stubGlobal('sampleRate', 48000)
    vi.stubGlobal('registerProcessor', (_name: string, constructor: ProcessorConstructor) => {
      Processor = constructor
    })
    await import('../src/audio/synth.worklet')
    if (!Processor) throw new Error('Worklet processor was not registered')
    const processor = new Processor()
    const send = (message: SynthWorkletMessage) => {
      processor.port.onmessage?.({ data: message } as MessageEvent)
    }
    const channels = [new Float32Array(128), new Float32Array(128)]
    const directory = join(process.cwd(), 'public', 'faust', 'dx7')
    const metadata = JSON.parse(readFileSync(join(directory, 'dsp-meta.json'), 'utf8'))
    const bytes = readFileSync(join(directory, 'dsp-module.wasm'))
    const wasm = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)

    send({
      type: 'parameters',
      parameters: {
        ...defaultSynthParameters,
        delayMix: 0,
        reverbMix: 0,
        chorusMix: 0,
        release: 0.01,
      },
    })
    send({ type: 'faust-voice', voice: 'dx7' })
    send({ type: 'note-on', note: 69, velocity: 0.8 })
    processor.process([], [channels])
    expect(channels[0].every((sample) => sample === 0)).toBe(true)
    send({ type: 'faust-load', voice: 'dx7', metadata, wasm })
    processor.process([], [channels])
    expect(channels[0].some((sample) => sample !== 0)).toBe(true)
    expect(processor.port.postMessage).toHaveBeenCalledWith({ type: 'faust-ready', voice: 'dx7' })

    send({ type: 'faust-capture-block', requestId: 7 })
    processor.process([], [channels])
    expect(processor.port.postMessage).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'faust-block', requestId: 7, shared: false }),
    )

    const sharedBuffer = new SharedArrayBuffer(8 + 128 * 4)
    send({ type: 'faust-bridge', sharedBuffer })
    processor.process([], [channels])
    const header = new Int32Array(sharedBuffer, 0, 2)
    const sharedSamples = new Float32Array(sharedBuffer, 8)
    expect(Atomics.load(header, 1)).toBe(128)
    expect(sharedSamples.some((sample) => sample !== 0)).toBe(true)
    expect(sharedSamples.every(Number.isFinite)).toBe(true)

    send({ type: 'faust-voice', voice: 'dx7' })
    send({ type: 'faust-load', voice: 'dx7', metadata, wasm: new ArrayBuffer(8) })
    expect(processor.port.postMessage).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'faust-error', voice: 'dx7' }),
    )
    send({ type: 'note-on', note: 60, velocity: 0.8 })
    processor.process([], [channels])
    expect(channels[0].every(Number.isFinite)).toBe(true)
  })
})
