import { PARAMETER_RANGES, type ControllableParameter } from '../engine/synthParameters'
import type { MidiCcBinding } from '../midi/midiBindings'

interface MidiCcControlsProps {
  bindings: MidiCcBinding[]
  onSetBinding: (controller: number, parameter: ControllableParameter | null) => void
  onRemoveBinding: (controller: number) => void
}

const PARAMETER_LABELS: Record<ControllableParameter, string> = {
  detune: '失谐',
  pulseWidth: '脉冲宽度',
  cutoff: '滤波截止',
  resonance: '滤波共振',
  attack: 'Attack',
  decay: 'Decay',
  sustain: 'Sustain',
  release: 'Release',
  fmAlgorithm: 'FM 算法',
  fmRatio: 'FM 倍频',
  fmModulationIndex: 'FM 调制指数',
  delayMix: '延迟混音',
  reverbMix: '混响混音',
  chorusMix: '合唱混音',
  distortionAmount: '失真',
}

const PARAMETERS = Object.keys(PARAMETER_RANGES) as ControllableParameter[]

export function MidiCcControls({ bindings, onSetBinding, onRemoveBinding }: MidiCcControlsProps) {
  const addBinding = () => {
    const used = new Set(bindings.map((binding) => binding.controller))
    const controller = Array.from({ length: 128 }, (_, value) => value).find(
      (value) => !used.has(value),
    )
    if (controller !== undefined) onSetBinding(controller, 'cutoff')
  }

  return (
    <section className="panel phase3-panel midi-cc-panel">
      <div className="panel-header">
        <div>
          <p className="eyebrow">Phase 3 / MIDI CC</p>
          <h3>CC 控制绑定</h3>
        </div>
        <button type="button" onClick={addBinding} disabled={bindings.length >= 128}>
          + 添加 CC
        </button>
      </div>
      <p className="hint">
        每个 CC 可绑定一个参数；0–127 会映射到该参数的完整量程，绑定保存在浏览器中。
      </p>
      <div className="cc-binding-list">
        {bindings.length === 0 && <p className="muted small">尚未绑定 CC。</p>}
        {bindings.map((binding) => (
          <div className="cc-binding-row" key={binding.controller}>
            <label>
              <span className="visually-hidden">CC 编号</span>
              <input
                type="number"
                min={0}
                max={127}
                step={1}
                value={binding.controller}
                aria-label={`CC ${binding.controller} 编号`}
                onChange={(event) => {
                  const controller = Number(event.target.value)
                  if (!Number.isInteger(controller) || controller < 0 || controller > 127) return
                  if (controller !== binding.controller) onRemoveBinding(binding.controller)
                  onSetBinding(controller, binding.parameter)
                }}
              />
            </label>
            <span className="cc-arrow" aria-hidden="true">
              →
            </span>
            <label>
              <span className="visually-hidden">CC 目标参数</span>
              <select
                value={binding.parameter}
                aria-label={`CC ${binding.controller} 目标参数`}
                onChange={(event) =>
                  onSetBinding(binding.controller, event.target.value as ControllableParameter)
                }
              >
                {PARAMETERS.map((parameter) => (
                  <option key={parameter} value={parameter}>
                    {PARAMETER_LABELS[parameter]}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="icon-button"
              aria-label={`删除 CC ${binding.controller}`}
              onClick={() => onRemoveBinding(binding.controller)}
            >
              ×
            </button>
          </div>
        ))}
      </div>
    </section>
  )
}
