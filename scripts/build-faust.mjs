import { execFile } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'

const execute = promisify(execFile)
const root = dirname(dirname(fileURLToPath(import.meta.url)))
const compiler = join(root, 'node_modules/@grame/faustwasm/scripts/faust2wasm.js')
const names = ['dx7', 'strings', 'glass']

if (!existsSync(compiler)) {
  throw new Error('Faust compiler is missing. Run npm install first.')
}

for (const name of names) {
  const source = join(root, 'faust', `${name}.dsp`)
  const output = join(root, 'public', 'faust', name)
  await execute(process.execPath, [compiler, source, output, '-no-template'], {
    cwd: root,
    maxBuffer: 4 * 1024 * 1024,
  })

  const wasmPath = join(output, 'dsp-module.wasm')
  const metaPath = join(output, 'dsp-meta.json')
  if (!existsSync(wasmPath) || !existsSync(metaPath)) {
    throw new Error(`Faust build did not produce ${name} WASM assets`)
  }
  const metadata = JSON.parse(readFileSync(metaPath, 'utf8'))
  if (!Number.isFinite(metadata.size) || metadata.inputs !== 0 || metadata.outputs !== 1) {
    throw new Error(`Unexpected Faust interface for ${name}`)
  }
  // Keep only the runtime contract. Compiler library paths are build-machine
  // specific and are not needed by the browser or by preset imports.
  const runtimeMetadata = {
    name: metadata.name,
    filename: metadata.filename,
    version: metadata.version,
    compile_options: metadata.compile_options,
    size: metadata.size,
    inputs: metadata.inputs,
    outputs: metadata.outputs,
    ui: metadata.ui,
  }
  writeFileSync(metaPath, `${JSON.stringify(runtimeMetadata, null, 2)}\n`)
  console.log(`Built Faust ${name}: ${wasmPath}`)
}
