const DB_NAME = 'neonband-sampling-packs'
const STORE_NAME = 'packs'
const VERSION = 1

export interface CachedSoundPack {
  id: string
  name: string
  format: 'sf2' | 'sfz'
  updatedAt: number
  /** Original SF2/SFZ file, retained so cached packs can be parsed again. */
  data: ArrayBuffer
  /** External SFZ audio files, keyed by their normalized sample path. */
  files: Record<string, ArrayBuffer>
}

export type CachedSoundPackMetadata = Omit<CachedSoundPack, 'data' | 'files'>

function openDatabase(factory: IDBFactory): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = factory.open(DB_NAME, VERSION)
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) {
        request.result.createObjectStore(STORE_NAME, { keyPath: 'id' })
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('Unable to open sample cache'))
    request.onblocked = () => reject(new Error('Sample cache is blocked'))
  })
}

async function withStore<T>(
  database: IDBDatabase,
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, mode)
    const request = action(transaction.objectStore(STORE_NAME))
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('Sample cache request failed'))
    transaction.onabort = () =>
      reject(transaction.error ?? new Error('Sample cache transaction aborted'))
  })
}

/** IndexedDB-backed original-file cache; decoded AudioBuffers are deliberately not persisted. */
export class SamplingPackCache {
  constructor(private readonly factory: IDBFactory | null = globalThis.indexedDB ?? null) {}

  private async database(): Promise<IDBDatabase> {
    if (!this.factory) throw new Error('IndexedDB is unavailable')
    return openDatabase(this.factory)
  }

  async save(
    id: string,
    name: string,
    format: 'sf2' | 'sfz',
    original: ArrayBuffer,
    files: Record<string, ArrayBuffer> = {},
  ): Promise<void> {
    const database = await this.database()
    try {
      const cached: CachedSoundPack = {
        id,
        name,
        format,
        updatedAt: Date.now(),
        data: original.slice(0),
        files: Object.fromEntries(
          Object.entries(files).map(([key, value]) => [key, value.slice(0)]),
        ),
      }
      await withStore(database, 'readwrite', (store) => store.put(cached))
    } finally {
      database.close()
    }
  }

  async get(id: string): Promise<CachedSoundPack | null> {
    const database = await this.database()
    try {
      return (
        (await withStore(
          database,
          'readonly',
          (store) => store.get(id) as IDBRequest<CachedSoundPack | undefined>,
        )) ?? null
      )
    } finally {
      database.close()
    }
  }

  async list(): Promise<CachedSoundPackMetadata[]> {
    const database = await this.database()
    try {
      const packs = await withStore(
        database,
        'readonly',
        (store) => store.getAll() as IDBRequest<CachedSoundPack[]>,
      )
      return packs.map((pack) => ({
        id: pack.id,
        name: pack.name,
        format: pack.format,
        updatedAt: pack.updatedAt,
      }))
    } finally {
      database.close()
    }
  }

  async delete(id: string): Promise<void> {
    const database = await this.database()
    try {
      await withStore(database, 'readwrite', (store) => store.delete(id))
    } finally {
      database.close()
    }
  }
}
