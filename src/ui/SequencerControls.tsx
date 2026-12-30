import { useState } from 'react'
import { midiNoteToName } from '../engine/keyboard'
import {
  setPatternBpm,
  setPatternNote,
  setStepVelocity,
  toggleStep,
  type SequencerPattern,
} from '../engine/sequencer'
import { ParameterControl } from './ParameterControl'

interface SequencerControlsProps {
  pattern: SequencerPattern
  isPlaying: boolean
  currentStep: number
  disabled?: boolean
  onChange: (pattern: SequencerPattern) => void
  onStart: () => void
  onStop: () => void
}

export function SequencerControls({
  pattern,
  isPlaying,
  currentStep,
  disabled = false,
  onChange,
  onStart,
  onStop,
}: SequencerControlsProps) {
  const [selectedStep, setSelectedStep] = useState(0)

  return (
    <section className="panel phase3-panel sequencer-panel">
      <div className="panel-header">
        <div>
          <p className="eyebrow">Phase 3 / Tone Transport</p>
          <h3>16 步音序器</h3>
        </div>
        <div className="button-row">
          <button type="button" onClick={onStart} disabled={disabled || isPlaying}>
            播放
          </button>
          <button type="button" onClick={onStop} disabled={!isPlaying}>
            停止
          </button>
        </div>
      </div>
      <div className="sequencer-settings">
        <ParameterControl
          label="Tempo BPM"
          value={pattern.bpm}
          min={30}
          max={240}
          step={1}
          defaultValue={120}
          onChange={(bpm) => onChange(setPatternBpm(pattern, bpm))}
        />
        <label className="control">
          <span className="control-label">音高</span>
          <select
            aria-label="音序器音高"
            value={pattern.note}
            onChange={(event) => onChange(setPatternNote(pattern, Number(event.target.value)))}
          >
            {Array.from({ length: 128 }, (_, note) => (
              <option key={note} value={note}>
                {midiNoteToName(note)}
              </option>
            ))}
          </select>
        </label>
        <ParameterControl
          label={`Step ${selectedStep + 1} Velocity`}
          value={pattern.velocities[selectedStep]}
          min={1}
          max={127}
          step={1}
          defaultValue={100}
          onChange={(velocity) => onChange(setStepVelocity(pattern, selectedStep, velocity))}
        />
      </div>
      <div className="step-grid" role="group" aria-label="16 步 pattern">
        {pattern.notes.map((enabled, step) => (
          <button
            type="button"
            key={step}
            className={`step-button${enabled ? ' is-enabled' : ''}${currentStep === step ? ' is-current' : ''}`}
            aria-label={`Step ${step + 1}${enabled ? ' enabled' : ' disabled'}`}
            aria-pressed={enabled}
            aria-current={currentStep === step ? 'step' : undefined}
            onClick={() => {
              setSelectedStep(step)
              const result = toggleStep(pattern, step)
              if (result.changed) onChange(result.pattern)
            }}
          >
            <span>{step + 1}</span>
            <small>{enabled ? midiNoteToName(pattern.note) : '·'}</small>
          </button>
        ))}
      </div>
      <p className="hint">
        点击步进开关音符；选择步进后可调整 Velocity。Transport 使用 AudioContext lookahead。
      </p>
    </section>
  )
}
