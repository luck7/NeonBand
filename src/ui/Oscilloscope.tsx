import { useEffect, useRef } from 'react'

interface OscilloscopeProps {
  analyser: AnalyserNode | null
  active: boolean
}

export function Oscilloscope({ analyser, active }: OscilloscopeProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const rafRef = useRef<number | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const dpr = window.devicePixelRatio || 1
    const width = canvas.clientWidth
    const height = canvas.clientHeight
    const targetW = Math.floor(width * dpr)
    const targetH = Math.floor(height * dpr)
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW
      canvas.height = targetH
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

    const bufferLength = analyser?.fftSize ?? 2048
    const dataArray = new Uint8Array(bufferLength)

    const draw = () => {
      ctx.fillStyle = '#12121a'
      ctx.fillRect(0, 0, width, height)

      // Grid
      ctx.strokeStyle = '#232333'
      ctx.lineWidth = 1
      ctx.beginPath()
      for (let i = 1; i < 4; i++) {
        const y = (height / 4) * i
        ctx.moveTo(0, y)
        ctx.lineTo(width, y)
      }
      for (let i = 1; i < 8; i++) {
        const x = (width / 8) * i
        ctx.moveTo(x, 0)
        ctx.lineTo(x, height)
      }
      ctx.stroke()

      // Center line
      ctx.strokeStyle = '#33334a'
      ctx.beginPath()
      ctx.moveTo(0, height / 2)
      ctx.lineTo(width, height / 2)
      ctx.stroke()

      if (analyser && active) {
        analyser.getByteTimeDomainData(dataArray)
        ctx.lineWidth = 2
        ctx.strokeStyle = '#6cf2c2'
        ctx.beginPath()
        const sliceWidth = width / bufferLength
        let x = 0
        for (let i = 0; i < bufferLength; i++) {
          const v = dataArray[i] / 128.0
          const y = (v * height) / 2
          if (i === 0) ctx.moveTo(x, y)
          else ctx.lineTo(x, y)
          x += sliceWidth
        }
        ctx.stroke()

        // Glow pass
        ctx.save()
        ctx.globalAlpha = 0.25
        ctx.lineWidth = 6
        ctx.strokeStyle = '#6cf2c2'
        ctx.stroke()
        ctx.restore()
      } else {
        // Idle flat line
        ctx.lineWidth = 2
        ctx.strokeStyle = '#3a3a52'
        ctx.beginPath()
        ctx.moveTo(0, height / 2)
        ctx.lineTo(width, height / 2)
        ctx.stroke()

        ctx.fillStyle = '#6f6f86'
        ctx.font = '13px "Inter", system-ui, sans-serif'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText('启动音频引擎后显示实时波形', width / 2, height / 2)
      }

      rafRef.current = requestAnimationFrame(draw)
    }

    draw()

    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current)
      }
    }
  }, [analyser, active])

  return (
    <canvas
      ref={canvasRef}
      className="oscilloscope"
      style={{ width: '100%', height: '220px', display: 'block', borderRadius: '8px' }}
    />
  )
}
