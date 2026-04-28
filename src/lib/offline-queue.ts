const DB_NAME = 'construction-offline'
const STORE = 'pending_photos'
const VERSION = 1

export interface PendingPhoto {
  id: string
  marker_id: string
  floor_id: string
  project_id: string
  organization_id: string
  file_blob: Blob
  file_name: string
  file_ext: string
  order_index: number
  uploaded_by: string
  queued_at: number
  storage_path: string
  attempts: number
}

function idbRequest<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORE)) {
        const store = db.createObjectStore(STORE, { keyPath: 'id' })
        store.createIndex('marker_id', 'marker_id', { unique: false })
        store.createIndex('queued_at', 'queued_at', { unique: false })
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

export async function queuePhoto(photo: PendingPhoto): Promise<void> {
  const db = await openDB()
  const tx = db.transaction(STORE, 'readwrite')
  await idbRequest(tx.objectStore(STORE).add(photo))
  db.close()
}

export async function getAllPending(): Promise<PendingPhoto[]> {
  const db = await openDB()
  const tx = db.transaction(STORE, 'readonly')
  const result = await idbRequest<PendingPhoto[]>(tx.objectStore(STORE).getAll())
  db.close()
  return result.sort((a, b) => a.queued_at - b.queued_at)
}

export async function getPendingForMarker(markerId: string): Promise<PendingPhoto[]> {
  const db = await openDB()
  const tx = db.transaction(STORE, 'readonly')
  const result = await idbRequest<PendingPhoto[]>(
    tx.objectStore(STORE).index('marker_id').getAll(markerId)
  )
  db.close()
  return result
}

export async function removeFromQueue(id: string): Promise<void> {
  const db = await openDB()
  const tx = db.transaction(STORE, 'readwrite')
  await idbRequest(tx.objectStore(STORE).delete(id))
  db.close()
}

export async function incrementAttempts(id: string): Promise<void> {
  const db = await openDB()
  const tx = db.transaction(STORE, 'readwrite')
  const store = tx.objectStore(STORE)
  const item = await idbRequest<PendingPhoto>(store.get(id))
  if (item) {
    await idbRequest(store.put({ ...item, attempts: item.attempts + 1 }))
  }
  db.close()
}

export async function countPending(): Promise<number> {
  const db = await openDB()
  const tx = db.transaction(STORE, 'readonly')
  const count = await idbRequest<number>(tx.objectStore(STORE).count())
  db.close()
  return count
}
