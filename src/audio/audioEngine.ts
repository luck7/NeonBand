/**
 * AudioEngine - manages AudioContext lifecycle and AudioWorklet node.
 *
 * Phase 0: proves the Vite + TS + AudioWorklet path works.
 * - Creates AudioContext on user gesture (resume policy)
 * - Loads hello-worklet processor via addModule()
 * - Connects: HelloWorkletNode -> AnalyserNode -> Destination
 */

// Vite resolves this to a bundled worker URL; works in dev and build.
const workletUrl = new URL('./hello.worklet.ts', import.meta.url)

class AudioEngine {
  private context: AudioContext | null = null
  private workletNode: AudioWorkletNode | null = null
  private analyser: AnalyserNode | null = null
  private masterGain: GainNode | null = null
  private initPromise: Promise<void> | null = null

  async init(): Promise<void> {
    if (this.context) {
      if (this.context.state === 'suspended') {
        await this.context.resume()
      }
      return
    }
    if (this.initPromise) return this.initPromise
    this.initPromise = this.doInit()
    try {
      await this.initPromise
    } finally {
      this.initPromise = null
    }
  }

  private async doInit(): Promise<void> {
    const context = new AudioContext({ latencyHint: 'interactive' })

    // Load the worklet module (Vite bundles/transforms the TS worklet)
    await context.audioWorklet.addModule(workletUrl)

    const workletNode = new AudioWorkletNode(context, 'hello-processor', {
      numberOfInputs: 0,
      numberOfOutputs: 1,
      outputChannelCount: [1],
    })

    const masterGain = context.createGain()
    masterGain.gain.value = 0.6

    const analyser = context.createAnalyser()
    analyser.fftSize = 2048
    analyser.smoothingTimeConstant = 0.85

    workletNode.connect(masterGain)
    masterGain.connect(analyser)
    analyser.connect(context.destination)

    // Resume in case the context was created in suspended state
    if (context.state === 'suspended') {
      await context.resume()
    }

    this.context = context
    this.workletNode = workletNode
    this.masterGain = masterGain
    this.analyser = analyser
  }

  getContext(): AudioContext | null {
    return this.context
  }

  getAnalyser(): AnalyserNode | null {
    return this.analyser
  }

  getState(): AudioContextState | 'uninitialized' {
    return this.context?.state ?? 'uninitialized'
  }

  noteOn(frequency: number, gain = 0.2): void {
    this.post({ type: 'note-on', frequency, gain })
  }

  noteOff(): void {
    this.post({ type: 'note-off' })
  }

  setFrequency(frequency: number): void {
    this.post({ type: 'set-frequency', frequency })
  }

  setGain(gain: number): void {
    this.post({ type: 'set-gain', gain })
  }

  private post(message: unknown): void {
    this.workletNode?.port.postMessage(message)
  }

  async dispose(): Promise<void> {
    try {
      this.workletNode?.port.postMessage({ type: 'dispose' })
    } catch {
      // ignore
    }
    this.workletNode?.disconnect()
    this.masterGain?.disconnect()
    this.analyser?.disconnect()
    await this.context?.close()
    this.context = null
    this.workletNode = null
    this.masterGain = null
    this.analyser = null
  }
}

// Singleton engine for the app
export const audioEngine = new AudioEngine()
