import { existsSync, readFileSync } from 'node:fs'
import { inflateSync } from 'node:zlib'

function validatePng(file, expectedSize) {
  const data = readFileSync(new URL(`../dist/${file}`, import.meta.url))
  if (!data.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) {
    throw new Error(`${file} has an invalid PNG signature`)
  }
  let offset = 8
  let width = 0
  let height = 0
  let colorType = -1
  const compressed = []
  while (offset + 12 <= data.length) {
    const length = data.readUInt32BE(offset)
    const type = data.toString('ascii', offset + 4, offset + 8)
    const body = data.subarray(offset + 8, offset + 8 + length)
    if (type === 'IHDR') {
      width = body.readUInt32BE(0)
      height = body.readUInt32BE(4)
      colorType = body[9]
    }
    if (type === 'IDAT') compressed.push(body)
    offset += length + 12
  }
  if (width !== expectedSize || height !== expectedSize)
    throw new Error(`${file} has incorrect dimensions`)
  const channels = colorType === 2 ? 3 : colorType === 6 ? 4 : 0
  if (!channels) throw new Error(`${file} uses an unsupported PNG color type`)
  const raw = inflateSync(Buffer.concat(compressed))
  if (raw.length !== height * (1 + width * channels)) {
    throw new Error(`${file} has invalid decompressed pixel data`)
  }
}

const required = [
  'index.html',
  'about.html',
  'manifest.webmanifest',
  'icon-192.png',
  'icon-512.png',
  'faust/dx7/dsp-meta.json',
  'faust/dx7/dsp-module.wasm',
  'faust/strings/dsp-meta.json',
  'faust/strings/dsp-module.wasm',
  'faust/glass/dsp-meta.json',
  'faust/glass/dsp-module.wasm',
]
const serviceWorker = readFileSync(new URL('../dist/sw.js', import.meta.url), 'utf8')
const missing = required.filter(
  (file) =>
    !existsSync(new URL(`../dist/${file}`, import.meta.url)) || !serviceWorker.includes(file),
)
if (missing.length > 0) throw new Error(`PWA precache is missing: ${missing.join(', ')}`)
if (!serviceWorker.includes('assets/synth.worklet-'))
  throw new Error('Synth Worklet is not precached')

const manifest = JSON.parse(
  readFileSync(new URL('../dist/manifest.webmanifest', import.meta.url), 'utf8'),
)
for (const size of ['192x192', '512x512']) {
  if (!manifest.icons?.some((icon) => icon.sizes === size))
    throw new Error(`Manifest is missing ${size} icon`)
}
for (const size of [192, 512]) validatePng(`icon-${size}.png`, size)
console.log(
  `PWA precache verified: ${required.length + 1} required resources, install icons, and valid PNG data`,
)
