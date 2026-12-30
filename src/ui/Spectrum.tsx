import { useEffect, useRef } from 'react'

interface SpectrumProps {
  getSpectrum: () => Float32Array | null
  active: boolean
}

const BAR_COUNT = 56

export function Spectrum({ getSpectrum, active }: SpectrumProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const context = canvas.getContext('2d')
    if (!context) return

    let width = 0
    let height = 0
    let frame = 0
    const resize = () => {
      const nextWidth = canvas.clientWidth || 600
      const nextHeight = canvas.clientHeight || 190
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      if (
        width === nextWidth &&
        height === nextHeight &&
        canvas.width === Math.floor(nextWidth * dpr) &&
        canvas.height === Math.floor(nextHeight * dpr)
      ) {
        return
      }
      width = nextWidth
      height = nextHeight
      canvas.width = Math.floor(width * dpr)
      canvas.height = Math.floor(height * dpr)
      context.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    const draw = () => {
      resize()
      context.clearRect(0, 0, width, height)
      context.fillStyle = '#11121b'
      context.fillRect(0, 0, width, height)

      context.strokeStyle = '#252738'
      context.lineWidth = 1
      context.beginPath()
      for (let i = 1; i < 4; i += 1) {
        const y = (height / 4) * i
        context.moveTo(0, y)
        context.lineTo(width, y)
      }
      context.stroke()

      const spectrum = active ? getSpectrum() : null
      if (spectrum && spectrum.length > 0) {
        const gap = 2
        const barWidth = Math.max(1, (width - gap * (BAR_COUNT - 1)) / BAR_COUNT)
        const gradient = context.createLinearGradient(0, 0, 0, height)
        gradient.addColorStop(0, '#7aa2ff')
        gradient.addColorStop(1, '#6cf2c2')
        context.fillStyle = gradient
        for (let bar = 0; bar < BAR_COUNT; bar += 1) {
          // Logarithmic bins keep the low synthesizer fundamentals readable.
          const start = Math.floor(spectrum.length ** (bar / BAR_COUNT) - 1)
          const end = Math.max(start + 1, Math.floor(spectrum.length ** ((bar + 1) / BAR_COUNT)))
          let peak = -Infinity
          for (let i = start; i < Math.min(end, spectrum.length); i += 1) {
            peak = Math.max(peak, spectrum[i])
          }
          const normalized = Number.isFinite(peak) ? Math.max(0, Math.min(1, (peak + 90) / 80)) : 0
          const barHeight = normalized * (height - 24)
          const x = bar * (barWidth + gap)
          context.fillRect(x, height - barHeight, barWidth, barHeight)
        }
      } else {
        context.fillStyle = '#777b91'
        context.font = '13px system-ui, sans-serif'
        context.textAlign = 'center'
        context.textBaseline = 'middle'
        context.fillText(active ? '正在读取频谱…' : '点击开始后显示实时频谱', width / 2, height / 2)
      }
      frame = active ? requestAnimationFrame(draw) : 0
    }

    draw()
    const observer =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(() => {
            if (active) resize()
            else draw()
          })
    observer?.observe(canvas)
    return () => {
      cancelAnimationFrame(frame)
      observer?.disconnect()
    }
  }, [active, getSpectrum])

  return <canvas ref={canvasRef} className="spectrum" role="img" aria-label="实时频谱" />
}
