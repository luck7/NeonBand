import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  BUILT_IN_PRESETS,
  createPreset,
  downloadPresetJson,
  parsePresetJson,
  PresetStore,
  sanitizePreset,
  type SynthPreset,
} from '../engine/presets'
import type { ModulationMatrix } from '../engine/modulation'
import type { SequencerPattern } from '../engine/sequencer'
import type { SynthParameters } from '../engine/synthParameters'
import { createPresetShareUrl, readSharedPreset } from '../engine/share'

interface PresetControlsProps {
  parameters: SynthParameters
  modulation: ModulationMatrix
  pattern: SequencerPattern
  onLoad: (preset: SynthPreset) => void
}

export function PresetControls({ parameters, modulation, pattern, onLoad }: PresetControlsProps) {
  const store = useMemo(() => new PresetStore(), [])
  const [saved, setSaved] = useState<SynthPreset[]>([])
  const [selectedId, setSelectedId] = useState('')
  const [name, setName] = useState('My Preset')
  const [message, setMessage] = useState('')
  const [shareUrl, setShareUrl] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)
  const shareInputRef = useRef<HTMLInputElement>(null)
  const sharedInitialized = useRef(false)

  const refresh = useCallback(async () => {
    try {
      setSaved(await store.list())
    } catch {
      setMessage('浏览器预设列表暂时不可用')
    }
  }, [store])

  useEffect(() => {
    void refresh()
  }, [refresh])

  useEffect(() => {
    if (sharedInitialized.current) return
    sharedInitialized.current = true
    const shared = readSharedPreset(globalThis.location?.search ?? '')
    if (!shared) return
    setName(shared.name)
    setSelectedId('')
    onLoad(shared)
    setMessage(`已载入分享的 ${shared.name}`)
  }, [onLoad])

  const selected = [...BUILT_IN_PRESETS, ...saved].find((preset) => preset.id === selectedId)

  const loadSelected = () => {
    if (!selected) return
    const preset = sanitizePreset(selected)
    setName(preset.name)
    onLoad(preset)
    setMessage(`已载入 ${preset.name}`)
  }

  const currentPreset = (id?: string) => createPreset(name, parameters, modulation, pattern, id)

  const save = async () => {
    const id = saved.some((preset) => preset.id === selectedId) ? selectedId : undefined
    const preset = currentPreset(id)
    try {
      const result = await store.save(preset)
      setSelectedId(preset.id)
      setMessage(
        `已保存：localStorage ${result.localStorage ? '✓' : '×'} · IndexedDB ${result.indexedDB ? '✓' : '×'}`,
      )
      await refresh()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '保存失败')
    }
  }

  const remove = async () => {
    if (!saved.some((preset) => preset.id === selectedId)) return
    await store.delete(selectedId)
    setSelectedId('')
    setMessage('已删除浏览器预设')
    await refresh()
  }

  const exportJson = () => downloadPresetJson(currentPreset())

  const share = () => {
    const url = createPresetShareUrl(currentPreset())
    setShareUrl(url)
    setMessage('分享链接已生成，可复制下方链接。')
  }

  const copyShare = async () => {
    if (!shareUrl) return
    try {
      if (!navigator.clipboard) throw new Error('Clipboard unavailable')
      await navigator.clipboard.writeText(shareUrl)
      setMessage('分享链接已复制')
    } catch {
      shareInputRef.current?.focus()
      shareInputRef.current?.select()
      setMessage('请复制已选中的分享链接')
    }
  }

  const importJson = async (file: File | undefined) => {
    if (!file) return
    try {
      const preset = parsePresetJson(await file.text())
      setName(preset.name)
      setSelectedId('')
      onLoad(preset)
      setMessage(`已导入 ${preset.name}`)
    } catch (error) {
      setMessage(error instanceof Error ? `导入失败：${error.message}` : '导入失败')
    } finally {
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  return (
    <section className="panel phase3-panel preset-panel">
      <div className="panel-header">
        <div>
          <p className="eyebrow">Phase 3 / Presets</p>
          <h3>预设与 JSON</h3>
        </div>
        <span className="engine-badge">localStorage + IndexedDB</span>
      </div>
      <div className="preset-toolbar">
        <label className="control">
          <span className="control-label">预设名称</span>
          <input
            className="text-input"
            value={name}
            maxLength={80}
            onChange={(event) => setName(event.target.value)}
            aria-label="预设名称"
          />
        </label>
        <label className="control">
          <span className="control-label">内置 / 浏览器预设</span>
          <select
            value={selectedId}
            onChange={(event) => setSelectedId(event.target.value)}
            aria-label="选择预设"
          >
            <option value="">选择一个预设…</option>
            <optgroup label="内置">
              {BUILT_IN_PRESETS.map((preset) => (
                <option key={preset.id} value={preset.id}>
                  {preset.name}
                </option>
              ))}
            </optgroup>
            {saved.length > 0 && (
              <optgroup label="已保存">
                {saved.map((preset) => (
                  <option key={preset.id} value={preset.id}>
                    {preset.name}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        </label>
        <div className="button-row">
          <button type="button" onClick={loadSelected} disabled={!selected}>
            载入
          </button>
          <button type="button" onClick={() => void save()}>
            保存
          </button>
          <button
            type="button"
            onClick={() => void remove()}
            disabled={!saved.some((p) => p.id === selectedId)}
          >
            删除
          </button>
          <button type="button" onClick={exportJson}>
            导出 JSON
          </button>
          <button type="button" onClick={share}>
            生成分享链接
          </button>
          <button type="button" onClick={() => fileRef.current?.click()}>
            导入 JSON
          </button>
          <input
            ref={fileRef}
            className="visually-hidden"
            type="file"
            accept="application/json,.json"
            aria-label="导入预设文件"
            onChange={(event) => void importJson(event.target.files?.[0])}
          />
        </div>
      </div>
      {shareUrl && (
        <div className="share-link-row">
          <input
            ref={shareInputRef}
            className="text-input"
            value={shareUrl}
            readOnly
            aria-label="预设分享链接"
            onFocus={(event) => event.target.select()}
          />
          <button type="button" onClick={() => void copyShare()}>
            复制链接
          </button>
        </div>
      )}
      {message && (
        <p className="preset-message small" role="status">
          {message}
        </p>
      )}
    </section>
  )
}
