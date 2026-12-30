import { useState } from 'react'
import { DEMO_PRESETS, DEMO_PRESET_DESCRIPTIONS } from '../engine/demoPresets'
import type { SynthPreset } from '../engine/presets'

interface DemoPresetsProps {
  onLoad: (preset: SynthPreset) => void
  disabled?: boolean
}

export function DemoPresets({ onLoad, disabled = false }: DemoPresetsProps) {
  const [loadedId, setLoadedId] = useState('')
  const loadedPreset = DEMO_PRESETS.find((preset) => preset.id === loadedId)

  return (
    <section className="panel phase6-panel demo-panel" aria-labelledby="demo-presets-title">
      <div className="panel-header">
        <div>
          <p className="eyebrow">Phase 6 / Demo sounds</p>
          <h3 id="demo-presets-title">Demo 音色</h3>
        </div>
        <span className="engine-badge">3 curated presets</span>
      </div>
      <p className="muted small">载入完整的参数、调制路由与 16 步 pattern，随时继续调音或分享。</p>
      <div className="demo-grid">
        {DEMO_PRESETS.map((preset) => (
          <article className="demo-card" key={preset.id}>
            <div>
              <h4>{preset.name}</h4>
              <p className="muted small">
                {DEMO_PRESET_DESCRIPTIONS[preset.id] ?? 'NeonBand Demo preset'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                onLoad(preset)
                setLoadedId(preset.id)
              }}
              disabled={disabled}
            >
              载入 Demo
            </button>
          </article>
        ))}
      </div>
      {loadedPreset && (
        <p className="preset-message small" role="status">
          已载入 {loadedPreset.name}
        </p>
      )}
    </section>
  )
}
