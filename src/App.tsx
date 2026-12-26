import { useCallback, useEffect, useRef, useState } from 'react'
import './App.css'
import { audioEngine } from './audio/audioEngine'
import { Oscilloscope } from './ui/Oscilloscope'

type EngineStatus = 'idle' | 'starting' | 'running' | 'error'

function App() {
  const [status, setStatus] = useState<EngineStatus>('idle')
  const [error, setError] = useState<string | null>(null)
  const [isPlaying, setIsPlaying] = useState(false)
  const [frequency, setFrequency] = useState(440)
  const [gain, setGain] = useState(0.2)
  const analyserRef = useRef<AnalyserNode | null>(null)

  const handleStart = useCallback(async () => {
    setStatus('starting')
    setError(null)
    try {
      await audioEngine.init()
      analyserRef.current = audioEngine.getAnalyser()
      setStatus('running')
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      setError(message)
      setStatus('error')
    }
  }, [])

  const toggleNote = useCallback(async () => {
    if (status !== 'running') return
    if (isPlaying) {
      audioEngine.noteOff()
      setIsPlaying(false)
    } else {
      audioEngine.noteOn(frequency, gain)
      setIsPlaying(true)
    }
  }, [status, isPlaying, frequency, gain])

  useEffect(() => {
    if (isPlaying) {
      audioEngine.setFrequency(frequency)
      audioEngine.setGain(gain)
    }
  }, [frequency, gain, isPlaying])

  // Stop note when leaving page
  useEffect(() => {
    return () => {
      audioEngine.noteOff()
    }
  }, [])

  return (
    <div className="app">
      <header className="header">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            ◈
          </span>
          <div>
            <h1>NeonBand</h1>
            <p className="tagline">Web Synthesizer · Phase 0 Scaffold</p>
          </div>
        </div>
        <div className="status-pill" data-status={status}>
          <span className="status-dot" />
          {status === 'idle' && '未启动'}
          {status === 'starting' && '启动中...'}
          {status === 'running' && '音频引擎运行中'}
          {status === 'error' && '启动失败'}
        </div>
      </header>

      <main className="main">
        <section className="panel hero">
          <p className="eyebrow">Phase 0 / 基础建设</p>
          <h2>AudioWorklet 已接通</h2>
          <p className="muted">
            这是 NeonBand 的最小可运行骨架：Vite + TypeScript + React + Zustand。
            点击下方按钮在用户手势下创建 AudioContext，并加载 HelloWorklet 进行实时正弦波合成。
          </p>

          <div className="actions">
            {status !== 'running' ? (
              <button className="primary" onClick={handleStart} disabled={status === 'starting'}>
                {status === 'starting' ? '正在启动...' : '启动音频引擎'}
              </button>
            ) : (
              <button className="primary" onClick={toggleNote}>
                {isPlaying ? '停止发声' : '播放测试音 (440Hz)'}
              </button>
            )}
          </div>

          {error && (
            <p className="error" role="alert">
              错误：{error}
            </p>
          )}

          <p className="hint">
            提示：浏览器要求在用户手势后才能启动音频。若无声音，请确认系统音量并检查是否处于静音。
          </p>
        </section>

        <section className="panel visualizer">
          <div className="panel-header">
            <h3>示波器</h3>
            <span className="muted small">来自 AnalyserNode 的实时波形</span>
          </div>
          <Oscilloscope analyser={analyserRef.current} active={status === 'running'} />
        </section>

        <section className="panel controls">
          <div className="panel-header">
            <h3>测试控制</h3>
            <span className="muted small">HelloWorklet 参数</span>
          </div>
          <div className="control-grid">
            <label className="control">
              <div className="control-label">
                <span>频率</span>
                <span className="control-value">{frequency} Hz</span>
              </div>
              <input
                type="range"
                min={110}
                max={1760}
                step={1}
                value={frequency}
                onChange={(e) => setFrequency(Number(e.target.value))}
              />
            </label>
            <label className="control">
              <div className="control-label">
                <span>增益</span>
                <span className="control-value">{gain.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min={0}
                max={0.6}
                step={0.01}
                value={gain}
                onChange={(e) => setGain(Number(e.target.value))}
              />
            </label>
          </div>
          <div className="note-row">
            <span className="muted small">快速音符：</span>
            {[220, 261.63, 329.63, 440, 523.25].map((f) => (
              <button
                key={f}
                className="note-btn"
                disabled={status !== 'running'}
                onMouseDown={() => {
                  setFrequency(f)
                  audioEngine.noteOn(f, gain)
                  setIsPlaying(true)
                }}
                onMouseUp={() => {
                  audioEngine.noteOff()
                  setIsPlaying(false)
                }}
                onMouseLeave={() => {
                  if (isPlaying) {
                    audioEngine.noteOff()
                    setIsPlaying(false)
                  }
                }}
              >
                {Math.round(f)}
              </button>
            ))}
          </div>
        </section>
      </main>

      <footer className="footer">
        <span>NeonBand v0.1.0</span>
        <span className="muted">Phase 0：项目初始化 · Vite + TS + AudioWorklet 通路</span>
      </footer>
    </div>
  )
}

export default App
