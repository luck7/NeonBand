import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => {
  const state = {
    gain: { value: 0.65 },
    polyOptions: null as unknown,
    waveform: new Float32Array([0, 0.5, -0.5]),
    spectrum: new Float32Array([-20, -40]),
  }
  const getContext = vi.fn()
  const start = vi.fn(() => Promise.resolve())
  const triggerAttack = vi.fn()
  const triggerRelease = vi.fn()
  const releaseAll = vi.fn()

  class MockNode {
    connect = vi.fn()
    toDestination = vi.fn()
    dispose = vi.fn()
  }
  class MockPolySynth extends MockNode {
    triggerAttack = triggerAttack
    triggerRelease = triggerRelease
    releaseAll = releaseAll

    constructor(options: unknown) {
      super()
      state.polyOptions = options
    }
  }
  class MockReverb extends MockNode {
    ready = Promise.resolve()
  }
  class MockGain extends MockNode {
    gain = state.gain
  }
  class MockAnalyser extends MockNode {
    getValue = vi.fn()

    constructor(type: string) {
      super()
      this.getValue.mockImplementation(() =>
        type === 'waveform' ? state.waveform : state.spectrum,
      )
    }
  }

  return {
    state,
    getContext,
    start,
    triggerAttack,
    triggerRelease,
    releaseAll,
    PolySynth: MockPolySynth,
    Synth: class {},
    Filter: MockNode,
    FeedbackDelay: MockNode,
    Reverb: MockReverb,
    Gain: MockGain,
    Analyser: MockAnalyser,
  }
})

vi.mock('tone', () => ({
  Analyser: mocks.Analyser,
  FeedbackDelay: mocks.FeedbackDelay,
  Filter: mocks.Filter,
  Gain: mocks.Gain,
  PolySynth: mocks.PolySynth,
  Reverb: mocks.Reverb,
  Synth: mocks.Synth,
  getContext: mocks.getContext,
  start: mocks.start,
}))

import { SynthEngine } from './synthEngine'

describe('SynthEngine', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.state.gain.value = 0.65
    mocks.state.polyOptions = null
  })

  it('starts Tone.js and routes note attacks and releases through the synth', async () => {
    const engine = new SynthEngine()
    await engine.init()

    expect(mocks.getContext).toHaveBeenCalledTimes(1)
    expect(mocks.start).toHaveBeenCalledTimes(1)
    expect(mocks.state.polyOptions).toEqual(expect.objectContaining({ maxPolyphony: 32 }))
    expect(engine.getState()).toBe('running')

    engine.noteOn(69, 0.5)
    expect(mocks.triggerAttack).toHaveBeenCalledWith(440, undefined, 0.5)
    engine.noteOff(69)
    expect(mocks.triggerRelease).toHaveBeenCalledWith(440)

    engine.setVolume(0.25)
    expect(mocks.state.gain.value).toBe(0.25)
    expect(engine.getWaveform()).toBe(mocks.state.waveform)
    expect(engine.getSpectrum()).toBe(mocks.state.spectrum)

    engine.dispose()
    expect(engine.getState()).toBe('uninitialized')
  })

  it('does not send invalid notes and clamps velocity', async () => {
    const engine = new SynthEngine()
    engine.noteOn(60)
    expect(mocks.triggerAttack).not.toHaveBeenCalled()

    await engine.init()
    engine.noteOn(60, 2)
    engine.noteOn(128)
    expect(mocks.triggerAttack).toHaveBeenCalledTimes(1)
    expect(mocks.triggerAttack).toHaveBeenCalledWith(261.6255653005986, undefined, 1)
  })
})
