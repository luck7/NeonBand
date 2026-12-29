import { FM_ALGORITHMS } from '../engine/fmAlgorithms'
import {
  defaultSynthParameters,
  PARAMETER_RANGES,
  type ControllableParameter,
  type SynthParameters,
} from '../engine/synthParameters'
import { ParameterControl } from './ParameterControl'

interface EngineControlsProps {
  parameters: SynthParameters
  onChange: (patch: Partial<SynthParameters>) => void
}

interface ParameterSliderProps {
  parameter: ControllableParameter
  label: string
  value: number
  onChange: (value: number) => void
  disabled?: boolean
  formatValue?: (value: number) => string
  variant?: 'knob' | 'slider'
}

function ParameterSlider({
  parameter,
  label,
  value,
  onChange,
  disabled = false,
  formatValue,
  variant = 'slider',
}: ParameterSliderProps) {
  const range = PARAMETER_RANGES[parameter]
  return (
    <ParameterControl
      label={label}
      value={value}
      min={range.min}
      max={range.max}
      step={range.step}
      defaultValue={defaultSynthParameters[parameter]}
      disabled={disabled}
      variant={variant}
      formatValue={formatValue}
      onChange={onChange}
    />
  )
}

export function EngineControls({ parameters, onChange }: EngineControlsProps) {
  const isFM = parameters.mode === 'fm'
  return (
    <section className="panel engine-panel">
      <div className="panel-header">
        <div>
          <p className="eyebrow">Phase 2 / 合成引擎核心</p>
          <h3>DSP 参数</h3>
        </div>
        <span className="engine-badge">AudioWorklet · Biquad · FM · Voice Pool</span>
      </div>

      <div className="engine-controls-grid">
        <label className="control engine-select">
          <span className="control-label">合成方式</span>
          <select
            aria-label="合成方式"
            value={parameters.mode}
            onChange={(event) => onChange({ mode: event.target.value as SynthParameters['mode'] })}
          >
            <option value="subtractive">减法合成</option>
            <option value="fm">FM 合成</option>
          </select>
        </label>
        <label className="control engine-select">
          <span className="control-label">振荡器</span>
          <select
            aria-label="振荡器波形"
            value={parameters.oscillator}
            disabled={isFM}
            onChange={(event) =>
              onChange({ oscillator: event.target.value as SynthParameters['oscillator'] })
            }
          >
            <option value="sawtooth">锯齿波</option>
            <option value="square">方波</option>
            <option value="pulse">脉冲波</option>
          </select>
        </label>
        <label className="control engine-select">
          <span className="control-label">FM 算法</span>
          <select
            aria-label="FM 算法"
            value={parameters.fmAlgorithm}
            disabled={!isFM}
            onChange={(event) => onChange({ fmAlgorithm: Number(event.target.value) })}
          >
            {FM_ALGORITHMS.map((algorithm) => (
              <option key={algorithm.id} value={algorithm.id}>
                {algorithm.id}. {algorithm.name}
              </option>
            ))}
          </select>
        </label>
        <ParameterSlider
          parameter="cutoff"
          label="滤波截止"
          value={parameters.cutoff}
          formatValue={(value) => `${Math.round(value)} Hz`}
          onChange={(cutoff) => onChange({ cutoff })}
        />
        <ParameterSlider
          parameter="resonance"
          label="滤波共振"
          value={parameters.resonance}
          onChange={(resonance) => onChange({ resonance })}
        />
        {isFM && (
          <>
            <ParameterSlider
              parameter="fmRatio"
              label="FM 倍频"
              value={parameters.fmRatio}
              onChange={(fmRatio) => onChange({ fmRatio })}
            />
            <ParameterSlider
              parameter="fmModulationIndex"
              label="FM 调制指数"
              value={parameters.fmModulationIndex}
              onChange={(fmModulationIndex) => onChange({ fmModulationIndex })}
            />
          </>
        )}
      </div>

      <details className="engine-details">
        <summary>振荡器微调、ADSR 与效果链</summary>
        <div className="engine-controls-grid">
          <ParameterSlider
            parameter="detune"
            label="失谐（cent）"
            value={parameters.detune}
            onChange={(detune) => onChange({ detune })}
          />
          <ParameterSlider
            parameter="pulseWidth"
            label="脉冲宽度"
            value={parameters.pulseWidth}
            onChange={(pulseWidth) => onChange({ pulseWidth })}
          />
          <ParameterSlider
            parameter="attack"
            label="Attack"
            value={parameters.attack}
            onChange={(attack) => onChange({ attack })}
          />
          <ParameterSlider
            parameter="decay"
            label="Decay"
            value={parameters.decay}
            onChange={(decay) => onChange({ decay })}
          />
          <ParameterSlider
            parameter="sustain"
            label="Sustain"
            value={parameters.sustain}
            onChange={(sustain) => onChange({ sustain })}
          />
          <ParameterSlider
            parameter="release"
            label="Release"
            value={parameters.release}
            onChange={(release) => onChange({ release })}
          />
          <ParameterSlider
            parameter="delayMix"
            label="延迟混音"
            value={parameters.delayMix}
            onChange={(delayMix) => onChange({ delayMix })}
          />
          <ParameterSlider
            parameter="reverbMix"
            label="混响混音"
            value={parameters.reverbMix}
            onChange={(reverbMix) => onChange({ reverbMix })}
          />
          <ParameterSlider
            parameter="chorusMix"
            label="合唱混音"
            value={parameters.chorusMix}
            onChange={(chorusMix) => onChange({ chorusMix })}
          />
          <ParameterSlider
            parameter="distortionAmount"
            label="失真"
            value={parameters.distortionAmount}
            onChange={(distortionAmount) => onChange({ distortionAmount })}
          />
        </div>
      </details>
    </section>
  )
}
