import { FM_ALGORITHMS } from '../engine/fmAlgorithms'
import type { SynthParameters } from '../engine/synthParameters'

interface EngineControlsProps {
  parameters: SynthParameters
  onChange: (patch: Partial<SynthParameters>) => void
}

interface ParameterSliderProps {
  label: string
  value: number
  min: number
  max: number
  step: number
  onChange: (value: number) => void
  disabled?: boolean
  formatValue?: (value: number) => string
}

function ParameterSlider({
  label,
  value,
  min,
  max,
  step,
  onChange,
  disabled = false,
  formatValue,
}: ParameterSliderProps) {
  const display =
    formatValue?.(value) ?? (step < 0.1 ? value.toFixed(2) : Math.round(value).toString())
  return (
    <label className="control engine-slider">
      <div className="control-label">
        <span>{label}</span>
        <span className="control-value">{display}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        aria-label={label}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </label>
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
          label="滤波截止"
          value={parameters.cutoff}
          min={40}
          max={12000}
          step={10}
          formatValue={(value) => `${Math.round(value)} Hz`}
          onChange={(cutoff) => onChange({ cutoff })}
        />
        <ParameterSlider
          label="滤波共振"
          value={parameters.resonance}
          min={0.1}
          max={20}
          step={0.1}
          onChange={(resonance) => onChange({ resonance })}
        />
        {isFM && (
          <>
            <ParameterSlider
              label="FM 倍频"
              value={parameters.fmRatio}
              min={0.25}
              max={4}
              step={0.05}
              onChange={(fmRatio) => onChange({ fmRatio })}
            />
            <ParameterSlider
              label="FM 调制指数"
              value={parameters.fmModulationIndex}
              min={0}
              max={12}
              step={0.1}
              onChange={(fmModulationIndex) => onChange({ fmModulationIndex })}
            />
          </>
        )}
      </div>

      <details className="engine-details">
        <summary>振荡器微调、ADSR 与效果链</summary>
        <div className="engine-controls-grid">
          <ParameterSlider
            label="失谐（cent）"
            value={parameters.detune}
            min={0}
            max={50}
            step={1}
            onChange={(detune) => onChange({ detune })}
          />
          <ParameterSlider
            label="脉冲宽度"
            value={parameters.pulseWidth}
            min={0.05}
            max={0.95}
            step={0.01}
            onChange={(pulseWidth) => onChange({ pulseWidth })}
          />
          <ParameterSlider
            label="Attack"
            value={parameters.attack}
            min={0.001}
            max={2}
            step={0.001}
            onChange={(attack) => onChange({ attack })}
          />
          <ParameterSlider
            label="Decay"
            value={parameters.decay}
            min={0.001}
            max={3}
            step={0.001}
            onChange={(decay) => onChange({ decay })}
          />
          <ParameterSlider
            label="Sustain"
            value={parameters.sustain}
            min={0}
            max={1}
            step={0.01}
            onChange={(sustain) => onChange({ sustain })}
          />
          <ParameterSlider
            label="Release"
            value={parameters.release}
            min={0.01}
            max={6}
            step={0.01}
            onChange={(release) => onChange({ release })}
          />
          <ParameterSlider
            label="延迟混音"
            value={parameters.delayMix}
            min={0}
            max={1}
            step={0.01}
            onChange={(delayMix) => onChange({ delayMix })}
          />
          <ParameterSlider
            label="混响混音"
            value={parameters.reverbMix}
            min={0}
            max={1}
            step={0.01}
            onChange={(reverbMix) => onChange({ reverbMix })}
          />
          <ParameterSlider
            label="合唱混音"
            value={parameters.chorusMix}
            min={0}
            max={1}
            step={0.01}
            onChange={(chorusMix) => onChange({ chorusMix })}
          />
          <ParameterSlider
            label="失真"
            value={parameters.distortionAmount}
            min={0}
            max={1}
            step={0.01}
            onChange={(distortionAmount) => onChange({ distortionAmount })}
          />
        </div>
      </details>
    </section>
  )
}
