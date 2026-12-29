// @vitest-environment node
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { collectFaustControls, FaustVoice, type FaustDspMeta } from '../src/engine/faust'
import { defaultSynthParameters } from '../src/engine/synthParameters'

function load(name: string) {
  const directory = join(process.cwd(), 'public', 'faust', name)
  const metadata = JSON.parse(
    readFileSync(join(directory, 'dsp-meta.json'), 'utf8'),
  ) as FaustDspMeta
  const bytes = readFileSync(join(directory, 'dsp-module.wasm'))
  return { metadata, module: new WebAssembly.Module(bytes) }
}

describe('Faust WASM voices', () => {
  it.each(['dx7', 'strings', 'glass'])('renders finite audio for %s', (name) => {
    const { metadata, module } = load(name)
    const voice = new FaustVoice({
      module,
      metadata,
      sampleRate: 48000,
      note: 69,
      velocity: 0.8,
      age: 0,
      parameters: { ...defaultSynthParameters, release: 0.01 },
    })
    let samples = new Float32Array(128)
    // A waveguide has a propagation delay before its first audible sample.
    for (let block = 0; block < 128; block += 1) {
      samples = voice.renderBlock(128)[0].slice()
      if (samples.some((sample) => sample !== 0)) break
    }
    expect(samples.some((sample) => sample !== 0)).toBe(true)
    expect(samples.every(Number.isFinite)).toBe(true)
    voice.noteOff()
    expect(voice.held).toBe(false)
  })

  it('flattens nested Faust UI controls', () => {
    const { metadata } = load('dx7')
    const controls = collectFaustControls(metadata.ui)
    expect(controls.some((control) => control.address.endsWith('/freq'))).toBe(true)
    expect(controls.every((control) => Number.isInteger(control.index))).toBe(true)
  })
})
