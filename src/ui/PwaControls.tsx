import { useEffect, useState } from 'react'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/** PWA installation and connectivity status, kept independent of the audio engine. */
export function PwaControls() {
  const [online, setOnline] = useState(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine,
  )
  const [offlineReady, setOfflineReady] = useState(false)
  const [installed, setInstalled] = useState(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
    return window.matchMedia('(display-mode: standalone)').matches
  })
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null)
  const [message, setMessage] = useState('')

  useEffect(() => {
    const updateOnline = () => setOnline(navigator.onLine)
    const updateInstalled = () => {
      setInstalled(true)
      setInstallPrompt(null)
    }
    const capturePrompt = (event: Event) => {
      event.preventDefault()
      setInstallPrompt(event as BeforeInstallPromptEvent)
    }
    window.addEventListener('online', updateOnline)
    window.addEventListener('offline', updateOnline)
    window.addEventListener('appinstalled', updateInstalled)
    window.addEventListener('beforeinstallprompt', capturePrompt)

    let active = true
    if ('serviceWorker' in navigator && navigator.serviceWorker?.ready) {
      navigator.serviceWorker.ready
        .then((registration) => {
          if (active) setOfflineReady(Boolean(registration.active))
        })
        .catch(() => {
          if (active) setOfflineReady(false)
        })
    }
    return () => {
      active = false
      window.removeEventListener('online', updateOnline)
      window.removeEventListener('offline', updateOnline)
      window.removeEventListener('appinstalled', updateInstalled)
      window.removeEventListener('beforeinstallprompt', capturePrompt)
    }
  }, [])

  const install = async () => {
    if (!installPrompt) return
    try {
      await installPrompt.prompt()
      const choice = await installPrompt.userChoice
      if (choice.outcome === 'accepted') setInstalled(true)
      setInstallPrompt(null)
    } catch (error) {
      setMessage(`安装提示不可用：${errorMessage(error)}`)
    }
  }

  const status = installed
    ? '已安装为 PWA'
    : !online
      ? '当前离线 · 已缓存内容可用'
      : offlineReady
        ? '离线缓存就绪'
        : '离线缓存准备中'

  return (
    <section className="panel phase6-panel pwa-panel" aria-labelledby="pwa-title">
      <div className="panel-header">
        <div>
          <p className="eyebrow">Phase 6 / PWA & release</p>
          <h3 id="pwa-title">离线应用与官网</h3>
        </div>
        <span className="engine-badge">Service Worker</span>
      </div>
      <div className="pwa-status" role="status">
        <span className="status-dot" data-online={online} />
        <span>{status}</span>
      </div>
      <div className="button-row phase5-actions">
        {installPrompt && !installed && (
          <button type="button" onClick={() => void install()}>
            安装到设备
          </button>
        )}
        <a className="phase5-download" href="./about.html">
          官网与使用文档
        </a>
      </div>
      {!installPrompt && !installed && (
        <p className="hint">
          支持的浏览器会显示安装入口；也可使用浏览器菜单将 NeonBand 添加到主屏幕。
        </p>
      )}
      {message && (
        <p className="error" role="alert">
          {message}
        </p>
      )}
    </section>
  )
}
