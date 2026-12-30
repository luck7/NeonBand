import { useEffect, useRef, useState } from 'react'
import type { FaustEngineId } from '../engine/faust'
import type { ModulationMatrix } from '../engine/modulation'
import type { SequencerPattern } from '../engine/sequencer'
import type { SynthParameters } from '../engine/synthParameters'
import { synthEngine } from '../audio/synthEngine'
import { downloadBlob } from '../export/wav'
import { renderOfflinePreset, type OfflineNote } from '../export/wavExport'
import { RealTimeRecorder } from '../export/recorder'

interface Phase5ControlsProps {
  parameters: SynthParameters
  modulation: ModulationMatrix
  pattern: SequencerPattern
  volume: number
  faustVoice: FaustEngineId
  enabled: boolean
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function notesForPattern(pattern: SequencerPattern, duration: number): OfflineNote[] | undefined {
  const stepDuration = 60 / pattern.bpm / 4
  const notes: OfflineNote[] = []
  for (let step = 0; step < 16 * Math.ceil(duration / (stepDuration * 16)); step += 1) {
    const index = step % 16
    if (!pattern.notes[index]) continue
    const startTime = step * stepDuration
    if (startTime >= duration) break
    notes.push({
      note: pattern.note,
      velocity: pattern.velocities[index] / 127,
      startTime,
      duration: stepDuration * 0.9,
    })
  }
  return notes.length > 0 ? notes : undefined
}

export function Phase5Controls({
  parameters,
  modulation,
  pattern,
  volume,
  faustVoice,
  enabled,
}: Phase5ControlsProps) {
  const [duration, setDuration] = useState(4)
  const [busy, setBusy] = useState(false)
  const [recording, setRecording] = useState(false)
  const [message, setMessage] = useState('')
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null)
  const [recordedFilename, setRecordedFilename] = useState('neonband-recording.webm')
  const recorderRef = useRef<RealTimeRecorder | null>(null)
  const recordedUrlRef = useRef<string | null>(null)

  useEffect(() => {
    recordedUrlRef.current = recordedUrl
  }, [recordedUrl])

  useEffect(() => {
    return () => {
      recorderRef.current?.cancel()
      if (recordedUrlRef.current) URL.revokeObjectURL(recordedUrlRef.current)
    }
  }, [])

  const exportWav = async () => {
    setBusy(true)
    setMessage('')
    try {
      const blob = await renderOfflinePreset({
        parameters,
        modulation,
        faustVoice,
        volume,
        duration,
        notes: notesForPattern(pattern, duration),
      })
      downloadBlob(blob, `neonband-${Date.now()}.wav`)
      setMessage(`已导出 ${duration} 秒 WAV（44.1 kHz / 16-bit）`)
    } catch (error) {
      setMessage(`WAV 导出失败：${errorMessage(error)}`)
    } finally {
      setBusy(false)
    }
  }

  const startRecording = () => {
    try {
      const stream = synthEngine.getRecordingStream()
      if (!stream) throw new Error('请先启动音频引擎')
      const recorder = new RealTimeRecorder({ stream })
      recorder.start()
      recorderRef.current = recorder
      setRecording(true)
      setMessage('正在录制实时输出…')
    } catch (error) {
      setMessage(`无法开始录音：${errorMessage(error)}`)
    }
  }

  const stopRecording = async () => {
    const recorder = recorderRef.current
    if (!recorder) return
    try {
      const blob = await recorder.stop()
      if (recordedUrl) URL.revokeObjectURL(recordedUrl)
      const nextUrl = URL.createObjectURL(blob)
      recordedUrlRef.current = nextUrl
      setRecordedUrl(nextUrl)
      setRecordedFilename(`neonband-${Date.now()}.webm`)
      setMessage(`录音完成：${(blob.size / 1024).toFixed(1)} KB WebM/Opus`)
    } catch (error) {
      setMessage(`录音失败：${errorMessage(error)}`)
    } finally {
      recorderRef.current = null
      setRecording(false)
    }
  }

  return (
    <section className="panel phase5-panel phase3-panel" aria-labelledby="phase5-title">
      <div className="panel-header">
        <div>
          <p className="eyebrow">Phase 5 / Export & recording</p>
          <h3 id="phase5-title">离线导出与实时录音</h3>
        </div>
        <span className="engine-badge">WAV · WebM/Opus</span>
      </div>
      <div className="phase5-grid">
        <div className="phase5-card">
          <h4>离线 WAV</h4>
          <p className="muted small">使用OfflineAudioContext离线渲染当前音色与音序器。</p>
          <label className="control">
            <span className="control-label">时长（秒）</span>
            <input
              className="text-input"
              type="number"
              min={0.5}
              max={30}
              step={0.5}
              value={duration}
              onChange={(event) =>
                setDuration(Math.min(30, Math.max(0.5, Number(event.target.value) || 4)))
              }
              aria-label="离线导出时长"
            />
          </label>
          <div className="button-row phase5-actions">
            <button type="button" onClick={() => void exportWav()} disabled={!enabled || busy}>
              {busy ? '渲染中…' : '导出 WAV'}
            </button>
          </div>
        </div>
        <div className="phase5-card">
          <h4>实时录音</h4>
          <p className="muted small">记录主输出，编码为 WebM/Opus，不影响正常演奏。</p>
          <div className="button-row phase5-actions">
            <button type="button" onClick={startRecording} disabled={!enabled || recording}>
              开始录音
            </button>
            <button type="button" onClick={() => void stopRecording()} disabled={!recording}>
              停止录音
            </button>
            {recordedUrl && (
              <a className="phase5-download" href={recordedUrl} download={recordedFilename}>
                下载录音
              </a>
            )}
          </div>
        </div>
      </div>
      {message && (
        <p className="preset-message small" role="status">
          {message}
        </p>
      )}
    </section>
  )
}
