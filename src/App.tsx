import { useCallback, useEffect, useState } from 'react'
import './App.css'
import { synthEngine } from './audio/synthEngine'
import { MAX_OCTAVE, MAX_POLYPHONY, MIN_OCTAVE, midiNoteToName } from './engine/keyboard'
import {
  defaultModulationMatrix,
  sanitizeModulationMatrix,
  type ModulationMatrix,
} from './engine/modulation'
import type { SynthPreset } from './engine/presets'
import type { MidiStatus } from './midi/useMidiInput'
import { EngineControls } from './ui/EngineControls'
import { Keyboard } from './ui/Keyboard'
import { MidiCcControls } from './ui/MidiCcControls'
import { ModulationControls } from './ui/ModulationControls'
import { Oscilloscope } from './ui/Oscilloscope'
import { PresetControls } from './ui/PresetControls'
import { SequencerControls } from './ui/SequencerControls'
import { Spectrum } from './ui/Spectrum'
import { useSequencer } from './state/useSequencer'
import { useSynthesizer } from './state/useSynthesizer'
import { FaustControls } from './ui/FaustControls'
import { Phase5Controls } from './ui/Phase5Controls'
import { SamplingPackControls } from './ui/SamplingPackControls'
import { DemoPresets } from './ui/DemoPresets'
import { PwaControls } from './ui/PwaControls'
import type { FaustEngineId } from './engine/faust'
import type { FaustStatus } from './audio/synthEngine'

const MIDI_LABELS: Record<MidiStatus, string> = {
  idle: 'MIDI 待连接',
  requesting: '正在请求 MIDI 权限…',
  connected: 'MIDI 已连接',
  'no-device': '未检测到 MIDI 设备',
  unsupported: '浏览器不支持 Web MIDI',
  denied: 'MIDI 权限未授予',
  error: 'MIDI 连接失败',
}

interface StartOverlayProps {
  status: 'idle' | 'starting' | 'error'
  error: string | null
  onStart: () => void
}

function StartOverlay({ status, error, onStart }: StartOverlayProps) {
  return (
    <div className="start-overlay">
      <section className="start-card" role="dialog" aria-modal="true" aria-labelledby="start-title">
        <span className="start-mark" aria-hidden="true">
          ◈
        </span>
        <p className="eyebrow">Phase 6 / Ready to play</p>
        <h2 id="start-title">准备好开始演奏了吗？</h2>
        <p>点击开始将在你的手势下启动音频。随后可以使用鼠标、触控、电脑键盘或 MIDI 键盘演奏。</p>
        <button
          className="primary start-button"
          onClick={onStart}
          disabled={status === 'starting'}
          autoFocus
        >
          {status === 'starting'
            ? '正在启动音频…'
            : status === 'error'
              ? '重试启动'
              : '点击开始演奏'}
        </button>
        {error && (
          <p className="error" role="alert">
            启动失败：{error}
          </p>
        )}
        <p className="hint">
          建议使用支持 Web Audio 的现代浏览器。MIDI 需要 HTTPS 或 localhost 环境。
        </p>
        <a className="start-docs-link" href="./about.html">
          查看官网与使用文档
        </a>
      </section>
    </div>
  )
}

function App() {
  const {
    status,
    error,
    activeNotes,
    octave,
    volume,
    parameters,
    ccBindings,
    setCcBinding,
    removeCcBinding,
    releaseSource,
    releaseAll,
    midiStatus,
    midiDeviceCount,
    start,
    playNote,
    stopNote,
    changeOctave,
    changeVolume,
    updateParameters,
    retryMidi,
  } = useSynthesizer()

  const [faustVoice, setFaustVoice] = useState<FaustEngineId>(() => synthEngine.getFaustVoice())
  const [faustStatus, setFaustStatus] = useState<FaustStatus>(() => synthEngine.getFaustStatus())
  const [faustError, setFaustError] = useState<string | null>(() => synthEngine.getFaustError())
  const changeFaustVoice = useCallback(
    async (next: FaustEngineId) => {
      releaseAll()
      setFaustVoice(next)
      setFaustStatus(next === 'native' ? 'native' : 'loading')
      setFaustError(null)
      await synthEngine.setFaustVoice(next)
      setFaustVoice(synthEngine.getFaustVoice())
      setFaustStatus(synthEngine.getFaustStatus())
      setFaustError(synthEngine.getFaustError())
    },
    [releaseAll],
  )
  useEffect(
    () =>
      synthEngine.subscribeFaustStatus(() => {
        setFaustVoice(synthEngine.getFaustVoice())
        setFaustStatus(synthEngine.getFaustStatus())
        setFaustError(synthEngine.getFaustError())
      }),
    [],
  )
  const [modulation, setModulation] = useState<ModulationMatrix>(() =>
    sanitizeModulationMatrix(defaultModulationMatrix),
  )
  const updateModulation = useCallback((next: ModulationMatrix) => {
    const safe = sanitizeModulationMatrix(next)
    setModulation(safe)
    synthEngine.setModulationMatrix(safe)
  }, [])
  const isRunning = status === 'running'
  const sequencer = useSequencer({
    enabled: isRunning,
    playNote,
    stopNote,
    releaseSource,
  })
  const setSequencerPattern = sequencer.setPattern
  const stopSequencer = sequencer.stop
  const loadPreset = useCallback(
    (preset: SynthPreset) => {
      stopSequencer()
      updateParameters(preset.parameters)
      updateModulation(preset.modulation)
      setSequencerPattern(preset.pattern)
    },
    [setSequencerPattern, stopSequencer, updateModulation, updateParameters],
  )

  const getWaveform = useCallback(() => synthEngine.getWaveform(), [])
  const getSpectrum = useCallback(() => synthEngine.getSpectrum(), [])
  const keyboardNoteOn = useCallback(
    (note: number, source: string) => {
      playNote(source, note)
    },
    [playNote],
  )
  const keyboardNoteOff = useCallback(
    (note: number, source: string) => {
      stopNote(source, note)
    },
    [stopNote],
  )

  const midiDetail =
    midiStatus === 'connected'
      ? `${midiDeviceCount} 个输入设备`
      : midiStatus === 'no-device' ||
          midiStatus === 'denied' ||
          midiStatus === 'error' ||
          midiStatus === 'unsupported'
        ? '可使用电脑键盘或屏幕琴键'
        : ''

  return (
    <div className="app">
      <div className="app-content" inert={!isRunning} aria-hidden={!isRunning}>
        <a className="skip-link" href="#main-content">
          跳到主内容
        </a>
        <header className="header">
          <div className="brand">
            <span className="brand-mark" aria-hidden="true">
              ◈
            </span>
            <div>
              <h1>NeonBand</h1>
              <p className="tagline">Web Synthesizer · Phase 6 Release & PWA</p>
            </div>
          </div>
          <div className="status-pill" data-status={status} role="status" aria-live="polite">
            <span className="status-dot" />
            {status === 'idle' && '未启动'}
            {status === 'starting' && '启动中...'}
            {status === 'running' && '音频引擎运行中'}
            {status === 'error' && '启动失败'}
          </div>
        </header>

        <main className="main" id="main-content">
          <section className="panel instrument-panel">
            <div className="panel-header">
              <div>
                <p className="eyebrow">Phase 4 / 合成与 WASM</p>
                <h2>NeonBand Synth</h2>
              </div>
              <span className="engine-badge">AudioWorklet · 32 Voice DSP</span>
            </div>

            <div className="synth-controls">
              <label className="control volume-control">
                <div className="control-label">
                  <span>主音量</span>
                  <span className="control-value">{Math.round(volume * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={volume}
                  onChange={(event) => changeVolume(Number(event.target.value))}
                  aria-label="主音量"
                />
              </label>
              <div className="octave-control">
                <span className="control-label">八度</span>
                <div className="octave-buttons">
                  <button
                    type="button"
                    onClick={() => changeOctave(octave - 1)}
                    disabled={!isRunning || octave <= MIN_OCTAVE}
                    aria-label="降低八度"
                  >
                    −
                  </button>
                  <output aria-label="当前八度">C{octave}</output>
                  <button
                    type="button"
                    onClick={() => changeOctave(octave + 1)}
                    disabled={!isRunning || octave >= MAX_OCTAVE}
                    aria-label="升高八度"
                  >
                    +
                  </button>
                </div>
              </div>
              <div
                className="voice-meter"
                role="meter"
                aria-label="当前复音数"
                aria-valuemin={0}
                aria-valuemax={MAX_POLYPHONY}
                aria-valuenow={Math.min(activeNotes.length, MAX_POLYPHONY)}
                aria-valuetext={`${activeNotes.length} held notes${activeNotes.length > MAX_POLYPHONY ? ', voice stealing active' : ''}`}
              >
                <div className="control-label">
                  <span>复音</span>
                  <span className="control-value">
                    {activeNotes.length}
                    <small>
                      {' '}
                      / {MAX_POLYPHONY}
                      {activeNotes.length > MAX_POLYPHONY ? ' · steal' : ''}
                    </small>
                  </span>
                </div>
                <div className="voice-bars" aria-hidden="true">
                  {Array.from({ length: MAX_POLYPHONY }, (_, index) => (
                    <i key={index} className={index < activeNotes.length ? 'is-active' : ''} />
                  ))}
                </div>
              </div>
            </div>

            <Keyboard
              octave={octave}
              activeNotes={activeNotes}
              disabled={!isRunning}
              onNoteOn={keyboardNoteOn}
              onNoteOff={keyboardNoteOff}
            />
            <div className="keyboard-help">
              <span>
                <kbd>A</kbd>–<kbd>L</kbd> 白键 · <kbd>W</kbd>
                <kbd>E</kbd>
                <kbd>T</kbd>
                <kbd>Y</kbd>
                <kbd>U</kbd> 黑键
              </span>
              <span>鼠标 / 触控 / 电脑键盘 / MIDI</span>
            </div>
          </section>

          <EngineControls parameters={parameters} onChange={updateParameters} />

          <FaustControls
            value={faustVoice}
            status={faustStatus}
            error={faustError}
            disabled={!isRunning}
            onChange={(voice) => void changeFaustVoice(voice)}
          />

          <PresetControls
            parameters={parameters}
            modulation={modulation}
            pattern={sequencer.pattern}
            onLoad={loadPreset}
          />

          <DemoPresets onLoad={loadPreset} disabled={!isRunning} />

          <Phase5Controls
            parameters={parameters}
            modulation={modulation}
            pattern={sequencer.pattern}
            volume={volume}
            faustVoice={faustVoice}
            enabled={isRunning}
          />

          <SamplingPackControls enabled={isRunning} />

          <PwaControls />

          <ModulationControls matrix={modulation} onChange={updateModulation} />

          <SequencerControls
            pattern={sequencer.pattern}
            isPlaying={sequencer.isPlaying}
            currentStep={sequencer.currentStep}
            disabled={!isRunning}
            onChange={sequencer.setPattern}
            onStart={sequencer.start}
            onStop={sequencer.stop}
          />

          <MidiCcControls
            bindings={ccBindings}
            onSetBinding={setCcBinding}
            onRemoveBinding={removeCcBinding}
          />

          <section className="panel visualizer">
            <div className="panel-header">
              <h3>示波器</h3>
              <span className="muted small">实时波形</span>
            </div>
            <Oscilloscope getWaveform={getWaveform} active={isRunning} />
          </section>

          <section className="panel visualizer">
            <div className="panel-header">
              <h3>频谱</h3>
              <span className="muted small">实时 FFT</span>
            </div>
            <Spectrum getSpectrum={getSpectrum} active={isRunning} />
          </section>

          <section className="panel performance-panel">
            <div className="performance-info">
              <div>
                <p className="eyebrow">Input & voices</p>
                <h3>演奏状态</h3>
              </div>
              <div className="active-note-list" aria-live="polite">
                {activeNotes.length > 0 ? (
                  activeNotes.map((note) => <span key={note}>{midiNoteToName(note)}</span>)
                ) : (
                  <span className="muted small">按下琴键开始演奏</span>
                )}
              </div>
            </div>
            <div className="midi-status" data-status={midiStatus} role="status">
              <span className="midi-dot" />
              <div>
                <strong>{MIDI_LABELS[midiStatus]}</strong>
                {midiDetail && <small>{midiDetail}</small>}
              </div>
              {(midiStatus === 'denied' ||
                midiStatus === 'error' ||
                midiStatus === 'no-device') && (
                <button type="button" className="text-button" onClick={retryMidi}>
                  重试
                </button>
              )}
            </div>
            {(midiStatus === 'no-device' ||
              midiStatus === 'denied' ||
              midiStatus === 'error' ||
              midiStatus === 'unsupported') && (
              <p className="hint midi-hint">
                {midiStatus === 'denied'
                  ? 'MIDI 权限未授予，不影响其他输入方式；可在浏览器设置中允许后重试。'
                  : '可以直接使用电脑键盘或屏幕琴键继续演奏。'}
              </p>
            )}
          </section>
        </main>

        <footer className="footer">
          <span>NeonBand v0.1.0</span>
          <span className="muted">Phase 6：PWA / 无障碍 / Demo</span>
          <a href="./about.html">官网与文档</a>
        </footer>
      </div>

      {!isRunning && <StartOverlay status={status} error={error} onStart={() => void start()} />}
    </div>
  )
}

export default App
