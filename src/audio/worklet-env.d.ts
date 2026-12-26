/**
 * Minimal AudioWorklet global scope declarations for worklet modules.
 * These exist at runtime in the AudioWorkletGlobalScope but are not
 * included in the default TS DOM lib used by the app.
 */

interface AudioWorkletProcessor {
  readonly port: MessagePort
  process(
    inputs: Float32Array[][],
    outputs: Float32Array[][],
    parameters: Record<string, Float32Array>,
  ): boolean
}

interface AudioWorkletProcessorConstructor {
  new (): AudioWorkletProcessor
  prototype: AudioWorkletProcessor
}

declare const AudioWorkletProcessor: AudioWorkletProcessorConstructor

declare function registerProcessor(
  name: string,
  processorCtor: AudioWorkletProcessorConstructor,
): void

declare const sampleRate: number
declare const currentFrame: number
declare const currentTime: number
