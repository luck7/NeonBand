import { writeFileSync } from 'node:fs'
import { deflateSync } from 'node:zlib'

const CRC_TABLE = Array.from({ length: 256 }, (_, value) => {
  let crc = value
  for (let bit = 0; bit < 8; bit += 1) crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1
  return crc >>> 0
})

function crc32(bytes) {
  let crc = 0xffffffff
  for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

function pngChunk(type, data) {
  const name = Buffer.from(type, 'ascii')
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  const checksum = Buffer.alloc(4)
  checksum.writeUInt32BE(crc32(Buffer.concat([name, data])))
  return Buffer.concat([length, name, data, checksum])
}

const POINTS = [
  [0.16, 0.56],
  [0.28, 0.3],
  [0.4, 0.68],
  [0.52, 0.24],
  [0.64, 0.62],
  [0.78125, 0.375],
  [0.84375, 0.5],
]
const SEGMENTS = POINTS.slice(1).map((point, index) => [POINTS[index], point])
const LINE_WIDTH = 0.035

function distanceToSegment(px, py, [ax, ay], [bx, by]) {
  const dx = bx - ax
  const dy = by - ay
  const lengthSquared = dx * dx + dy * dy
  const t =
    lengthSquared === 0
      ? 0
      : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lengthSquared))
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy))
}

function makeIcon(size) {
  const scale = 3
  const highSize = size * scale
  const high = Buffer.alloc(highSize * highSize * 3)
  for (let y = 0; y < highSize; y += 1) {
    for (let x = 0; x < highSize; x += 1) {
      const nx = x / (highSize - 1)
      const ny = y / (highSize - 1)
      let red = 15 + Math.round(8 * (1 - ny))
      let green = 15 + Math.round(18 * (1 - ny))
      let blue = 20 + Math.round(28 * (1 - ny))
      let distance = Infinity
      for (const segment of SEGMENTS)
        distance = Math.min(distance, distanceToSegment(nx, ny, ...segment))
      const atCap =
        Math.hypot(nx - POINTS[0][0], ny - POINTS[0][1]) <= LINE_WIDTH / 2 ||
        Math.hypot(nx - POINTS.at(-1)[0], ny - POINTS.at(-1)[1]) <= LINE_WIDTH / 2
      if (distance <= LINE_WIDTH / 2 || atCap) {
        const gradient = Math.max(0, Math.min(1, (nx - 0.16) / 0.68))
        red = Math.round(108 + 14 * gradient)
        green = Math.round(242 - 80 * gradient)
        blue = Math.round(194 + 61 * gradient)
      }
      if (Math.hypot(nx - 0.78125, ny - 0.375) <= 0.026) {
        red = 108
        green = 242
        blue = 194
      }
      const offset = (y * highSize + x) * 3
      high[offset] = red
      high[offset + 1] = green
      high[offset + 2] = blue
    }
  }

  const pixels = Buffer.alloc(size * size * 3)
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      let red = 0
      let green = 0
      let blue = 0
      for (let sy = 0; sy < scale; sy += 1) {
        for (let sx = 0; sx < scale; sx += 1) {
          const offset = ((y * scale + sy) * highSize + x * scale + sx) * 3
          red += high[offset]
          green += high[offset + 1]
          blue += high[offset + 2]
        }
      }
      const offset = (y * size + x) * 3
      const samples = scale * scale
      pixels[offset] = Math.round(red / samples)
      pixels[offset + 1] = Math.round(green / samples)
      pixels[offset + 2] = Math.round(blue / samples)
    }
  }

  const stride = 1 + size * 3
  const raw = Buffer.alloc(size * stride)
  for (let y = 0; y < size; y += 1)
    pixels.copy(raw, y * stride + 1, y * size * 3, (y + 1) * size * 3)
  const header = Buffer.alloc(13)
  header.writeUInt32BE(size, 0)
  header.writeUInt32BE(size, 4)
  header[8] = 8
  header[9] = 2
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', header),
    pngChunk('IDAT', deflateSync(raw, { level: 9 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ])
}

for (const size of [192, 512]) {
  const output = new URL(`../public/icon-${size}.png`, import.meta.url)
  writeFileSync(output, makeIcon(size))
  console.log(`Generated ${output.pathname}`)
}
