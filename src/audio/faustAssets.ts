import { isFaustVoiceId, type FaustDspMeta, type FaustVoiceId } from '../engine/faust'

export interface FaustAsset {
  id: FaustVoiceId
  metadata: FaustDspMeta
  /** A copy is sent to the Worklet so the cached bytes remain reusable. */
  bytes: Uint8Array
}

const assetCache = new Map<FaustVoiceId, Promise<FaustAsset>>()

function assetUrl(id: FaustVoiceId, filename: string): URL {
  const base = import.meta.env.BASE_URL || './'
  const location = globalThis.location?.href ?? 'https://neonband.invalid/'
  return new URL(`${base}faust/${id}/${filename}`, location)
}

function validateMetadata(value: unknown, id: FaustVoiceId): FaustDspMeta {
  if (typeof value !== 'object' || value === null) throw new Error('Invalid Faust metadata')
  const metadata = value as Partial<FaustDspMeta>
  if (
    !Number.isInteger(metadata.size) ||
    metadata.size === undefined ||
    metadata.size < 0 ||
    metadata.inputs !== 0 ||
    metadata.outputs !== 1 ||
    !Array.isArray(metadata.ui)
  ) {
    throw new Error(`Invalid Faust interface for ${id}`)
  }
  return metadata as FaustDspMeta
}

/**
 * Fetch and cache one static Faust asset on demand. Nothing is fetched at module
 * initialization, so the native synthesizer keeps its small initial load path.
 */
export function loadFaustAsset(id: FaustVoiceId): Promise<FaustAsset> {
  if (!isFaustVoiceId(id)) return Promise.reject(new Error(`Unknown Faust voice: ${String(id)}`))
  const cached = assetCache.get(id)
  if (cached) return cached

  const promise = (async () => {
    const [metadataResponse, wasmResponse] = await Promise.all([
      fetch(assetUrl(id, 'dsp-meta.json')),
      fetch(assetUrl(id, 'dsp-module.wasm')),
    ])
    if (!metadataResponse.ok || !wasmResponse.ok) {
      throw new Error(`Unable to load Faust ${id} assets`)
    }
    const [metadataValue, bytes] = await Promise.all([
      metadataResponse.json() as Promise<unknown>,
      wasmResponse.arrayBuffer(),
    ])
    return {
      id,
      metadata: validateMetadata(metadataValue, id),
      bytes: new Uint8Array(bytes),
    }
  })()
  assetCache.set(id, promise)
  promise.catch(() => assetCache.delete(id))
  return promise
}

/** Test-only hook; production callers use the lazy cache above. */
export function clearFaustAssetCache(): void {
  assetCache.clear()
}
