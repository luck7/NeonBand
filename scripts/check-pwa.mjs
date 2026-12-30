import { existsSync, readFileSync } from 'node:fs'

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
console.log(`PWA precache verified: ${required.length + 1} required resources and install icons`)
