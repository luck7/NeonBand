import {
  LFO_IDS,
  LFO_SHAPES,
  MODULATION_TARGETS,
  sanitizeModulationMatrix,
  type LfoId,
  type LfoShape,
  type ModulationMatrix,
  type ModulationTarget,
  type ModulationRoute,
} from '../engine/modulation'
import { ParameterControl } from './ParameterControl'

interface ModulationControlsProps {
  matrix: ModulationMatrix
  onChange: (matrix: ModulationMatrix) => void
}

const TARGET_LABELS: Record<ModulationTarget, string> = {
  detune: '失谐',
  pulseWidth: '脉冲宽度',
  cutoff: '滤波截止',
  resonance: '滤波共振',
  attack: 'Attack',
  decay: 'Decay',
  sustain: 'Sustain',
  release: 'Release',
  fmRatio: 'FM 倍频',
  fmModulationIndex: 'FM 调制指数',
  delayMix: '延迟混音',
  reverbMix: '混响混音',
  chorusMix: '合唱混音',
  distortionAmount: '失真',
}

const LFO_LABELS: Record<LfoId, string> = { lfo1: 'LFO 1', lfo2: 'LFO 2' }

function routeId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID()
  return `route-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
}

export function ModulationControls({ matrix, onChange }: ModulationControlsProps) {
  const update = (next: ModulationMatrix) => onChange(sanitizeModulationMatrix(next))

  const updateLfo = (id: LfoId, patch: Partial<ModulationMatrix['lfos'][LfoId]>) => {
    update({ ...matrix, lfos: { ...matrix.lfos, [id]: { ...matrix.lfos[id], ...patch } } })
  }

  const updateRoute = (id: string, patch: Partial<ModulationRoute>) => {
    update({
      ...matrix,
      routes: matrix.routes.map((route) => (route.id === id ? { ...route, ...patch } : route)),
    })
  }

  const addRoute = () => {
    update({
      ...matrix,
      routes: [...matrix.routes, { id: routeId(), source: 'lfo1', target: 'cutoff', depth: 0.25 }],
    })
  }

  return (
    <section className="panel phase3-panel modulation-panel">
      <div className="panel-header">
        <div>
          <p className="eyebrow">Phase 3 / Modulation</p>
          <h3>LFO 与调制矩阵</h3>
        </div>
        <button type="button" onClick={addRoute}>
          + 添加路由
        </button>
      </div>
      <div className="lfo-grid">
        {LFO_IDS.map((id) => {
          const lfo = matrix.lfos[id]
          return (
            <div className="lfo-card" key={id}>
              <div className="control-label">
                <strong>{LFO_LABELS[id]}</strong>
                <span className="muted small">低频调制源</span>
              </div>
              <label className="control engine-select">
                <span>波形</span>
                <select
                  aria-label={`${LFO_LABELS[id]} 波形`}
                  value={lfo.shape}
                  onChange={(event) => updateLfo(id, { shape: event.target.value as LfoShape })}
                >
                  {LFO_SHAPES.map((shape) => (
                    <option key={shape} value={shape}>
                      {shape}
                    </option>
                  ))}
                </select>
              </label>
              <ParameterControl
                label={`${LFO_LABELS[id]} 速率`}
                value={lfo.rate}
                min={0.01}
                max={20}
                step={0.01}
                defaultValue={id === 'lfo1' ? 0.5 : 2}
                variant="knob"
                formatValue={(value) => `${value.toFixed(2)} Hz`}
                onChange={(rate) => updateLfo(id, { rate })}
              />
              <ParameterControl
                label={`${LFO_LABELS[id]} 相位`}
                value={lfo.phase}
                min={0}
                max={1}
                step={0.01}
                defaultValue={0}
                onChange={(phase) => updateLfo(id, { phase })}
              />
            </div>
          )
        })}
      </div>
      <div className="modulation-table" role="table" aria-label="源目标深度调制矩阵">
        <div className="modulation-row modulation-header" role="row">
          <span role="columnheader">Source</span>
          <span role="columnheader">Target</span>
          <span role="columnheader">Depth</span>
          <span />
        </div>
        {matrix.routes.length === 0 && (
          <p className="muted small">暂无路由，点击“添加路由”开始。</p>
        )}
        {matrix.routes.map((route, index) => {
          const routeLabel = `路由 ${index + 1}`
          return (
            <div className="modulation-row" role="row" key={route.id} data-route-id={route.id}>
              <label className="modulation-route-source">
                <span className="visually-hidden">调制源</span>
                <select
                  aria-label={`${routeLabel} 源`}
                  value={route.source}
                  onChange={(event) =>
                    updateRoute(route.id, { source: event.target.value as LfoId })
                  }
                >
                  {LFO_IDS.map((id) => (
                    <option key={id} value={id}>
                      {LFO_LABELS[id]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="modulation-route-target">
                <span className="visually-hidden">调制目标</span>
                <select
                  aria-label={`${routeLabel} 目标`}
                  value={route.target}
                  onChange={(event) =>
                    updateRoute(route.id, { target: event.target.value as ModulationTarget })
                  }
                >
                  {MODULATION_TARGETS.map((target) => (
                    <option key={target} value={target}>
                      {TARGET_LABELS[target]}
                    </option>
                  ))}
                </select>
              </label>
              <ParameterControl
                className="modulation-route-depth"
                label={`${routeLabel} 深度`}
                value={route.depth}
                min={-1}
                max={1}
                step={0.01}
                defaultValue={0}
                variant="knob"
                formatValue={(value) => value.toFixed(2)}
                onChange={(depth) => updateRoute(route.id, { depth })}
              />
              <button
                type="button"
                className="icon-button modulation-route-delete"
                aria-label={`删除${routeLabel}`}
                onClick={() =>
                  update({
                    ...matrix,
                    routes: matrix.routes.filter((candidate) => candidate.id !== route.id),
                  })
                }
              >
                ×
              </button>
            </div>
          )
        })}
      </div>
    </section>
  )
}
