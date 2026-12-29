import type { FaustEngineId } from '../engine/faust'
import type { FaustStatus } from '../audio/synthEngine'

interface FaustControlsProps {
  value: FaustEngineId
  status: FaustStatus
  error: string | null
  disabled?: boolean
  onChange: (voice: FaustEngineId) => void
}

const VOICE_LABELS: Record<FaustEngineId, string> = {
  native: '原生合成器（默认）',
  dx7: 'DX7 FM · Faust WASM',
  strings: '物理建模吉他 · Faust WASM',
  glass: 'Glass additive · Faust WASM',
}

/** Lazy flagship-voice selector; native DSP remains available as a fallback. */
export function FaustControls({ value, status, error, disabled, onChange }: FaustControlsProps) {
  const statusLabel =
    status === 'loading'
      ? '正在懒加载 WASM…'
      : status === 'ready'
        ? 'WASM 已就绪'
        : status === 'error'
          ? 'WASM 加载失败，已回退原生引擎'
          : '原生引擎'
  return (
    <section className="panel faust-panel" aria-label="WASM 音色">
      <div className="panel-header">
        <div>
          <p className="eyebrow">Phase 4 / Faust WASM</p>
          <h3>旗舰音色</h3>
        </div>
        <span className="engine-badge">Lazy assets · Native fallback</span>
      </div>
      <label className="control engine-select">
        <span className="control-label">音色引擎</span>
        <select
          aria-label="WASM 音色"
          value={value}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value as FaustEngineId)}
        >
          {(Object.keys(VOICE_LABELS) as FaustEngineId[]).map((id) => (
            <option key={id} value={id}>
              {VOICE_LABELS[id]}
            </option>
          ))}
        </select>
      </label>
      <p className="hint" role="status">
        {statusLabel}。首次选择时按需下载静态 WASM，不影响原生音色。
      </p>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </section>
  )
}
