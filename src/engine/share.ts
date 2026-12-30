import { sanitizePreset, type SynthPreset } from './presets'

function encodeBytes(bytes: Uint8Array): string {
  let binary = ''
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000))
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

function decodeBytes(token: string): Uint8Array {
  const base64 = token.replace(/-/g, '+').replace(/_/g, '/')
  const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=')
  const binary = atob(padded)
  return Uint8Array.from(binary, (character) => character.charCodeAt(0))
}

/** Encode a complete preset as a URL-safe, UTF-8-safe token. */
export function encodePresetShareToken(preset: SynthPreset): string {
  const bytes = new TextEncoder().encode(JSON.stringify(sanitizePreset(preset)))
  return encodeBytes(bytes)
}

export function decodePresetShareToken(token: string): SynthPreset {
  if (!token || !/^[A-Za-z0-9_-]+$/.test(token)) throw new Error('Invalid preset share token')
  try {
    const json = new TextDecoder().decode(decodeBytes(token))
    return sanitizePreset(JSON.parse(json) as unknown)
  } catch {
    throw new Error('Invalid preset share token')
  }
}

export function createPresetShareUrl(preset: SynthPreset, baseUrl?: string): string {
  const location = baseUrl ?? globalThis.location?.href ?? 'https://neonband.invalid/'
  const url = new URL(location)
  url.searchParams.set('preset', encodePresetShareToken(preset))
  return url.toString()
}

/** Return null for an absent or malformed link so normal app startup is unaffected. */
export function readSharedPreset(search: string): SynthPreset | null {
  const token = new URLSearchParams(search).get('preset')
  if (!token) return null
  try {
    return decodePresetShareToken(token)
  } catch {
    return null
  }
}
