import { performance } from 'node:perf_hooks'
import { EffectsProcessor } from '../src/engine/dsp/effects'
import { defaultSynthParameters, sanitizeParameters } from '../src/engine/synthParameters'
import { SynthVoice } from '../src/engine/synthVoice'
import { VoicePool } from '../src/engine/voicePool'

const SAMPLE_RATE = 48_000
const BLOCK_SIZE = 128
const VOICE_COUNT = 32
const CPU_BUDGET_PERCENT = 40
const WARMUP_BLOCKS = 200
const DEFAULT_TRIALS = 5

const requestedMode = process.argv.find((argument) => argument.startsWith('--mode='))?.split('=')[1]
const modes = requestedMode ? [requestedMode] : ['subtractive', 'fm']
const requestedBlocks = Number(
  process.argv.find((argument) => argument.startsWith('--blocks='))?.split('=')[1] ?? 1000,
)
const blocks = Number.isInteger(requestedBlocks) && requestedBlocks >= 1 ? requestedBlocks : 1000
const requestedTrials = Number(
  process.argv.find((argument) => argument.startsWith('--trials='))?.split('=')[1] ??
    DEFAULT_TRIALS,
)
const trials = Number.isInteger(requestedTrials) && requestedTrials >= 1 ? requestedTrials : 5

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 0 ? (sorted[middle - 1] + sorted[middle]) / 2 : sorted[middle]
}

function render(mode: string) {
  if (mode !== 'subtractive' && mode !== 'fm') throw new Error(`Unknown mode: ${mode}`)
  const parameters = sanitizeParameters({
    ...defaultSynthParameters,
    mode,
    attack: 0.001,
    decay: 0.001,
    sustain: 1,
    release: 0.01,
    distortionAmount: 0.2,
  })
  const pool = new VoicePool<SynthVoice>(VOICE_COUNT)
  for (let index = 0; index < VOICE_COUNT; index += 1) {
    pool.allocate(48 + index, (note) => new SynthVoice(note, 0.8, parameters, SAMPLE_RATE, index))
  }
  const effects = new EffectsProcessor(SAMPLE_RATE)
  effects.setParameters(parameters)
  const mix = new Float32Array(BLOCK_SIZE)
  const output = new Float32Array(BLOCK_SIZE)
  let checksum = 0

  const renderBlock = () => {
    mix.fill(0)
    for (const voice of pool.values()) {
      for (let frame = 0; frame < BLOCK_SIZE; frame += 1) {
        mix[frame] += voice.renderSample(parameters, SAMPLE_RATE)
      }
    }
    for (let frame = 0; frame < BLOCK_SIZE; frame += 1) {
      output[frame] = effects.process(mix[frame])
      checksum += output[frame]
    }
    pool.cleanup()
  }

  for (let block = 0; block < WARMUP_BLOCKS; block += 1) renderBlock()
  const measurements: { msPerBlock: number; cpuPercent: number }[] = []
  for (let trial = 0; trial < trials; trial += 1) {
    const started = performance.now()
    for (let block = 0; block < blocks; block += 1) renderBlock()
    const elapsedMs = performance.now() - started
    const audioBlockMs = (BLOCK_SIZE / SAMPLE_RATE) * 1000
    const msPerBlock = elapsedMs / blocks
    measurements.push({ msPerBlock, cpuPercent: (msPerBlock / audioBlockMs) * 100 })
  }
  if (!Number.isFinite(checksum)) throw new Error('Benchmark produced a non-finite sample')
  const cpuPercent = median(measurements.map((measurement) => measurement.cpuPercent))
  const msPerBlock = median(measurements.map((measurement) => measurement.msPerBlock))
  const percentages = measurements.map((measurement) => measurement.cpuPercent)
  return {
    mode,
    sampleRate: SAMPLE_RATE,
    voices: VOICE_COUNT,
    blocks,
    trials,
    msPerBlock: Number(msPerBlock.toFixed(4)),
    audioBlockMs: Number(((BLOCK_SIZE / SAMPLE_RATE) * 1000).toFixed(4)),
    cpuPercent: Number(cpuPercent.toFixed(2)),
    minPercent: Number(Math.min(...percentages).toFixed(2)),
    maxPercent: Number(Math.max(...percentages).toFixed(2)),
    targetPercent: CPU_BUDGET_PERCENT,
    passed: cpuPercent < CPU_BUDGET_PERCENT,
  }
}

const results = modes.map(render)
for (const result of results) {
  console.log(
    `${result.mode}: median ${result.msPerBlock} ms/block, ${result.cpuPercent}% of a ${result.audioBlockMs} ms audio block (range ${result.minPercent}–${result.maxPercent}%, ${result.trials} trials; target < ${result.targetPercent}%) — ${result.passed ? 'PASS' : 'FAIL'}`,
  )
}
if (results.some((result) => !result.passed)) process.exitCode = 1
