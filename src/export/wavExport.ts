import { loadFaustAsset } from '../audio/faustAssets'
import workletUrl from '../audio/synth.worklet.ts?worker&url'
import type { FaustEngineId } from '../engine/faust'
import { isValidMidiNote } from '../engine/keyboard'
import type { ModulationMatrix } from '../engine/modulation'
import { sanitizeModulationMatrix } from '../engine/modulation'
import type { SynthParameters } from '../engine/synthParameters'
import { sanitizeParameters } from '../engine/synthParameters'
import { audioBufferToWav, WAV_SAMPLE_RATE } from './wav'

const BLOCK_SIZE = 128
const MAX_DURATION = 30

export interface OfflineNote {
  note: number
  velocity: number
  startTime: number
  duration: number
}

export interface OfflineRenderOptions {
  parameters: SynthParameters
  modulation: ModulationMatrix
  faustVoice?: FaustEngineId
  volume?: number
  duration?: number
  notes?: OfflineNote[]
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function waitForFaustReady(
  node: AudioWorkletNode,
  voice: Exclude<FaustEngineId, 'native'>,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(
      () => reject(new Error('Faust offline initialization timed out')),
      10000,
    )
    node.port.onmessage = (event: MessageEvent) => {
      if (event.data?.type === 'faust-ready' && event.data.voice === voice) {
        clearTimeout(timeout)
        resolve()
      }
      if (event.data?.type === 'faust-error' && event.data.voice === voice) {
        clearTimeout(timeout)
        reject(new Error(event.data.message))
      }
    }
  })
}

/** Render the current synth preset without using the realtime AudioContext clock. */
export async function renderOfflinePreset(options: OfflineRenderOptions): Promise<Blob> {
  if (typeof OfflineAudioContext === 'undefined' || typeof AudioWorkletNode === 'undefined') {
    throw new Error('Offline AudioWorklet rendering is not supported in this browser')
  }
  const duration = clamp(
    Number.isFinite(options.duration) ? options.duration! : 4,
    0.1,
    MAX_DURATION,
  )
  const frameCount = Math.ceil(duration * WAV_SAMPLE_RATE)
  const context = new OfflineAudioContext(2, frameCount, WAV_SAMPLE_RATE)
  const parameters = sanitizeParameters(options.parameters)
  const modulation = sanitizeModulationMatrix(options.modulation)
  const faustVoice = options.faustVoice ?? 'native'
  const volume = clamp(options.volume ?? 0.65, 0, 1)

  await context.audioWorklet.addModule(workletUrl)
  const node = new AudioWorkletNode(context, 'neonband-synth', {
    numberOfInputs: 0,
    numberOfOutputs: 1,
    outputChannelCount: [2],
  })
  const gain = context.createGain()
  gain.gain.value = volume
  node.connect(gain)
  gain.connect(context.destination)
  node.port.postMessage({ type: 'parameters', parameters })
  node.port.postMessage({ type: 'modulation', matrix: modulation })

  let ready: Promise<void> | null = null
  if (faustVoice === 'native') {
    node.port.postMessage({ type: 'faust-voice', voice: 'native' })
  } else {
    // Load the asset before starting the timeout so a failed fetch cannot leak a pending promise.
    const asset = await loadFaustAsset(faustVoice)
    ready = waitForFaustReady(node, faustVoice)
    node.port.postMessage({ type: 'faust-voice', voice: faustVoice })
    node.port.postMessage({
      type: 'faust-load',
      voice: faustVoice,
      metadata: asset.metadata,
      wasm: asset.bytes.slice().buffer,
    })
  }
  if (ready) await ready

  const notes = options.notes ?? [
    { note: 60, velocity: 0.8, startTime: 0, duration: Math.max(0.05, duration - 0.05) },
  ]
  const toFrame = (seconds: number) =>
    Math.min(
      frameCount,
      Math.max(0, Math.round((seconds * WAV_SAMPLE_RATE) / BLOCK_SIZE) * BLOCK_SIZE),
    )
  for (const note of notes) {
    if (
      !isValidMidiNote(note.note) ||
      !Number.isFinite(note.startTime) ||
      !Number.isFinite(note.duration)
    ) {
      continue
    }
    const start = Math.max(0, note.startTime)
    const length = Math.max(0, note.duration)
    const velocity = clamp(Number.isFinite(note.velocity) ? note.velocity : 0.8, 0.01, 1)
    node.port.postMessage({ type: 'note-on', note: note.note, velocity, frame: toFrame(start) })
    node.port.postMessage({
      type: 'note-off',
      note: note.note,
      frame: toFrame(start + length),
    })
  }

  const rendered = await context.startRendering()
  return audioBufferToWav(rendered)
}
