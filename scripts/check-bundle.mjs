import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'

const assetsDirectory = fileURLToPath(new URL('../dist/assets/', import.meta.url))
const budgetBytes = 300 * 1024
let files
try {
  files = readdirSync(assetsDirectory).filter((file) => /^index-.*\.(js|css)$/.test(file))
} catch {
  throw new Error('Build output is missing; run npm run build first')
}
if (files.length === 0) throw new Error('No initial index JS/CSS assets found')

const entries = files.map((file) => ({
  file,
  bytes: gzipSync(readFileSync(new URL(file, new URL('../dist/assets/', import.meta.url))))
    .byteLength,
}))
const total = entries.reduce((sum, entry) => sum + entry.bytes, 0)
for (const entry of entries)
  console.log(`${entry.file}: ${(entry.bytes / 1024).toFixed(1)} KB gzip`)
console.log(`Initial JS + CSS: ${(total / 1024).toFixed(1)} KB gzip (budget: 300 KB)`)
if (total > budgetBytes) {
  throw new Error(`Initial bundle exceeds the 300 KB gzip budget: ${(total / 1024).toFixed(1)} KB`)
}
