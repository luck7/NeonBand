import { useEffect, useRef } from 'react'

interface OscilloscopeProps {
  getWaveform: () => Float32Array | null
  active: boolean
}

export function Oscilloscope({ getWaveform, active }: OscilloscopeProps) {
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
      for (let i = 1; i < 8; i += 1) {
        const x = (width / 8) * i
        context.moveTo(x, 0)
        context.lineTo(x, height)
      }
      context.stroke()

      context.strokeStyle = '#34374b'
      context.beginPath()
      context.moveTo(0, height / 2)
      context.lineTo(width, height / 2)
      context.stroke()

      const waveform = active ? getWaveform() : null
      if (waveform && waveform.length > 0) {
        context.strokeStyle = '#6cf2c2'
        context.lineWidth = 2
        context.beginPath()
        for (let i = 0; i < waveform.length; i += 1) {
          const x = (i / Math.max(1, waveform.length - 1)) * width
          const y = height / 2 - waveform[i] * height * 0.44
          if (i === 0) context.moveTo(x, y)
          else context.lineTo(x, y)
        }
        context.stroke()
      } else {
        context.fillStyle = '#777b91'
        context.font = '13px system-ui, sans-serif'
        context.textAlign = 'center'
        context.textBaseline = 'middle'
        context.fillText(
          active ? '正在读取音频信号…' : '点击开始后显示实时波形',
          width / 2,
          height / 2,
        )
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
  }, [active, getWaveform])

  return <canvas ref={canvasRef} className="oscilloscope" role="img" aria-label="实时示波器" />
}
