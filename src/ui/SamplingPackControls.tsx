import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { synthEngine } from '../audio/synthEngine'
import { SamplingPackCache, type CachedSoundPackMetadata } from '../samples/cache'
import {
  decodeSoundSamples,
  parseSoundPack,
  type DecodedSoundSample,
  type SoundPack,
} from '../samples/sf2'

interface SamplingPackControlsProps {
  enabled: boolean
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function normalizePath(path: string): string {
  return path.replace(/\\/g, '/').replace(/^\.\//, '').toLowerCase()
}

function basename(path: string): string {
  return normalizePath(path).split('/').pop() ?? ''
}

export function SamplingPackControls({ enabled }: SamplingPackControlsProps) {
  const cache = useMemo(() => new SamplingPackCache(), [])
  const [items, setItems] = useState<CachedSoundPackMetadata[]>([])
  const [activeId, setActiveId] = useState('')
  const [samples, setSamples] = useState<DecodedSoundSample[]>([])
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const sourceRef = useRef<AudioBufferSourceNode | null>(null)

  const stopPreview = useCallback(() => {
    const source = sourceRef.current
    sourceRef.current = null
    if (!source) return
    try {
      source.stop()
    } catch {
      // An already-ended source does not need further cleanup.
    }
    source.disconnect()
  }, [])

  const refresh = useCallback(async () => {
    try {
      setItems(await cache.list())
    } catch {
      setItems([])
    }
  }, [cache])

  useEffect(() => {
    void refresh()
    return stopPreview
  }, [refresh, stopPreview])

  const decodePack = useCallback(async (pack: SoundPack, files: Map<string, ArrayBuffer>) => {
    const context = synthEngine.getContext()
    if (!context) {
      setSamples([])
      setMessage('采样包已保存；启动音频后可点击“解码试听”。')
      return
    }
    const decoded = await decodeSoundSamples(pack, context, files)
    setSamples(decoded)
    setMessage(
      decoded.length > 0
        ? `已解码 ${decoded.length} 个样本，可试听。`
        : '没有可解码的音频；SFZ 请同时选择其外部音频文件。',
    )
  }, [])

  const loadCached = useCallback(
    async (id: string) => {
      if (!id) return
      setBusy(true)
      try {
        const cached = await cache.get(id)
        if (!cached) throw new Error('缓存中的采样包不存在')
        const pack = parseSoundPack(cached.data, `${id}.${cached.format}`)
        const files = new Map(Object.entries(cached.files))
        setActiveId(id)
        await decodePack(pack, files)
      } catch (error) {
        setMessage(`加载失败：${errorMessage(error)}`)
      } finally {
        setBusy(false)
      }
    },
    [cache, decodePack],
  )

  const importPack = async (selected: FileList | null) => {
    if (!selected || selected.length === 0) return
    const files = [...selected]
    const main = files.find((file) => /\.(sf2|sfz)$/i.test(file.name))
    if (!main) {
      setMessage('请选择 .sf2 或 .sfz 文件；SFZ 可同时选择外部音频。')
      return
    }
    setBusy(true)
    setMessage('')
    try {
      const original = await main.arrayBuffer()
      const pack = parseSoundPack(original, main.name)
      const storedFiles: Record<string, ArrayBuffer> = {}
      const audioFiles = files.filter((file) => file !== main)
      for (const file of audioFiles) {
        const data = await file.arrayBuffer()
        const relativePath = 'webkitRelativePath' in file ? file.webkitRelativePath : ''
        storedFiles[file.name] = data
        if (relativePath) storedFiles[relativePath] = data
      }
      // Match both relative paths and basenames, which covers ordinary multi-file selection.
      for (const region of pack.regions) {
        if (storedFiles[region.sample]) continue
        const match = audioFiles.find(
          (file) =>
            normalizePath(file.name) === normalizePath(region.sample) ||
            basename(file.name) === basename(region.sample),
        )
        if (match) storedFiles[region.sample] = storedFiles[match.name]
      }
      await cache.save(main.name, main.name, pack.format, original, storedFiles)
      setActiveId(main.name)
      await decodePack(pack, new Map(Object.entries(storedFiles)))
      await refresh()
    } catch (error) {
      setMessage(`导入失败：${errorMessage(error)}`)
    } finally {
      setBusy(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const remove = async () => {
    if (!activeId) return
    try {
      await cache.delete(activeId)
      setActiveId('')
      setSamples([])
      setMessage('已删除采样包缓存')
      await refresh()
    } catch (error) {
      setMessage(`删除失败：${errorMessage(error)}`)
    }
  }

  const preview = (sample: DecodedSoundSample) => {
    const context = synthEngine.getContext()
    if (!context || context.state !== 'running') {
      setMessage('请先启动音频引擎再试听采样。')
      return
    }
    stopPreview()
    const source = context.createBufferSource()
    const gain = context.createGain()
    gain.gain.value = 0.5
    source.buffer = sample.buffer
    source.connect(gain)
    gain.connect(context.destination)
    source.onended = () => {
      source.disconnect()
      gain.disconnect()
      if (sourceRef.current === source) sourceRef.current = null
    }
    sourceRef.current = source
    source.start()
    setMessage(`试听：${sample.name}`)
  }

  return (
    <section
      className="panel phase5-panel phase3-panel sampling-panel"
      aria-labelledby="sampling-title"
    >
      <div className="panel-header">
        <div>
          <p className="eyebrow">Phase 5 / Sampling packs</p>
          <h3 id="sampling-title">SF2 / SFZ 采样包</h3>
        </div>
        <span className="engine-badge">IndexedDB cache</span>
      </div>
      <p className="muted small">
        导入 SF2，或导入 SFZ 并同时选择其外部音频。原始文件与外部音频会缓存到浏览器。
      </p>
      <div className="button-row phase5-actions">
        <button type="button" onClick={() => fileRef.current?.click()} disabled={busy}>
          {busy ? '处理中…' : '导入采样包'}
        </button>
        <input
          ref={fileRef}
          className="visually-hidden"
          type="file"
          multiple
          accept=".sf2,.sfz,.wav,.wave,.mp3,.ogg,.flac,.aiff,.aif"
          aria-label="导入 SF2 SFZ 和音频文件"
          onChange={(event) => void importPack(event.target.files)}
        />
        <select
          value={activeId}
          onChange={(event) => void loadCached(event.target.value)}
          aria-label="已缓存采样包"
          disabled={items.length === 0 || busy}
        >
          <option value="">已缓存采样包…</option>
          {items.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name} ({item.format.toUpperCase()})
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => void loadCached(activeId)}
          disabled={!activeId || busy}
        >
          解码试听
        </button>
        <button type="button" onClick={() => void remove()} disabled={!activeId || busy}>
          删除缓存
        </button>
      </div>
      {samples.length > 0 && (
        <div className="sample-list" aria-label="可试听样本">
          {samples.map((sample) => (
            <button type="button" key={sample.name} onClick={() => preview(sample)}>
              ▶ {sample.name}{' '}
              <span className="muted">
                C{sample.rootKey >= 0 ? Math.floor(sample.rootKey / 12) - 1 : ''}
              </span>
            </button>
          ))}
        </div>
      )}
      {message && (
        <p className="preset-message small" role="status">
          {message}
        </p>
      )}
      {!enabled && <p className="hint">启动音频后可以试听已导入的样本。</p>}
    </section>
  )
}
