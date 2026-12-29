import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SynthEngine } from './synthEngine'

const contexts: FakeAudioContext[] = []
const nodes: FakeWorkletNode[] = []

class FakeGainNode {
  gain = { value: 0 }
  connect = vi.fn()
  disconnect = vi.fn()
}

class FakeAnalyserNode {
  fftSize = 2048
  frequencyBinCount = 1024
  smoothingTimeConstant = 0
  connect = vi.fn()
  disconnect = vi.fn()
  getFloatTimeDomainData = vi.fn((data: Float32Array) => data.fill(0.25))
  getFloatFrequencyData = vi.fn((data: Float32Array) => data.fill(-30))
}

class FakeAudioContext {
  state: AudioContextState = 'running'
  destination = {} as AudioDestinationNode
  audioWorklet = { addModule: vi.fn(() => Promise.resolve()) }
  gainNode = new FakeGainNode()
  analyserNode = new FakeAnalyserNode()

  constructor() {
    contexts.push(this)
  }

  createGain(): GainNode {
    return this.gainNode as unknown as GainNode
  }

  createAnalyser(): AnalyserNode {
    return this.analyserNode as unknown as AnalyserNode
  }

  resume = vi.fn(() => {
    this.state = 'running'
    return Promise.resolve()
  })

  close = vi.fn(() => {
    this.state = 'closed'
    return Promise.resolve()
  })
}

class FakeWorkletNode {
  port = { postMessage: vi.fn() }
  connect = vi.fn()
  disconnect = vi.fn()

  constructor() {
    nodes.push(this)
  }
}

describe('SynthEngine', () => {
  beforeEach(() => {
    contexts.length = 0
    nodes.length = 0
    vi.stubGlobal('AudioContext', FakeAudioContext)
    vi.stubGlobal('AudioWorkletNode', FakeWorkletNode)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('loads the Worklet and bridges notes, parameters, volume, and analysers', async () => {
    const engine = new SynthEngine()
    await engine.init()

    expect(contexts).toHaveLength(1)
    expect(contexts[0].audioWorklet.addModule).toHaveBeenCalledTimes(1)
    expect(nodes).toHaveLength(1)
    expect(nodes[0].port.postMessage).toHaveBeenCalledWith({
      type: 'parameters',
      parameters: expect.objectContaining({ mode: 'subtractive' }),
    })
    expect(engine.getState()).toBe('running')

    engine.noteOn(69, 0.5)
    expect(nodes[0].port.postMessage).toHaveBeenCalledWith({
      type: 'note-on',
      note: 69,
      velocity: 0.5,
    })
    engine.noteOff(69)
    expect(nodes[0].port.postMessage).toHaveBeenCalledWith({ type: 'note-off', note: 69 })

    engine.setParameters({ mode: 'fm', cutoff: 1000 })
    expect(engine.getParameters().mode).toBe('fm')
    expect(nodes[0].port.postMessage).toHaveBeenCalledWith({
      type: 'parameters',
      parameters: expect.objectContaining({ mode: 'fm', cutoff: 1000 }),
    })
    engine.setModulationMatrix({
      ...engine.getModulationMatrix(),
      routes: [{ id: 'test', source: 'lfo1', target: 'cutoff', depth: 0.25 }],
    })
    expect(engine.getModulationMatrix().routes).toHaveLength(1)
    expect(nodes[0].port.postMessage).toHaveBeenCalledWith({
      type: 'modulation',
      matrix: expect.objectContaining({ routes: expect.any(Array) }),
    })

    engine.setVolume(0.25)
    expect(contexts[0].gainNode.gain.value).toBe(0.25)
    expect(engine.getWaveform()).toBeInstanceOf(Float32Array)
    expect(engine.getSpectrum()).toBeInstanceOf(Float32Array)

    engine.dispose()
    expect(contexts[0].close).toHaveBeenCalledTimes(1)
    expect(engine.getState()).toBe('uninitialized')
  })

  it('ignores invalid notes and clamps velocity', async () => {
    const engine = new SynthEngine()
    engine.noteOn(60)
    expect(nodes).toHaveLength(0)

    await engine.init()
    engine.noteOn(60, 2)
    engine.noteOn(128)
    expect(nodes[0].port.postMessage).toHaveBeenCalledWith({
      type: 'note-on',
      note: 60,
      velocity: 1,
    })
    expect(
      nodes[0].port.postMessage.mock.calls.filter(([message]) => message.type === 'note-on'),
    ).toHaveLength(1)
  })
})
