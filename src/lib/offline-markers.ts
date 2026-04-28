import type { Marker } from '@/types'

const DB_NAME = 'construction-markers'
const DB_VERSION = 1
const STORE_NAME = 'pending-markers'

export interface PendingMarker {
  id: string
  type: 'create' | 'update' | 'delete'
  payload: Partial<Marker> & { id?: string; floor_id?: string }
  floorId: string
  createdAt: number
  attempts: number
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = (e) => {
      const db = (e.target as IDBOpenDBRequest).result
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' })
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

function idbPut(entry: PendingMarker): Promise<void> {
  return new Promise(async (resolve, reject) => {
    const db = await openDB()
    const tx = db.transaction(STORE_NAME, 'readwrite')
    tx.objectStore(STORE_NAME).put(entry)
    tx.oncomplete = () => { db.close(); resolve() }
    tx.onerror = () => { db.close(); reject(tx.error) }
  })
}

export async function queueMarkerCreate(marker: Omit<Marker, 'id' | 'created_at' | 'updated_at'>): Promise<string> {
  if (typeof indexedDB === 'undefined') throw new Error('IndexedDB not available')
  const id = `pending_${Date.now()}_${Math.random().toString(36).slice(2)}`
  await idbPut({
    id,
    type: 'create',
    payload: { ...marker, id },
    floorId: marker.floor_id,
    createdAt: Date.now(),
    attempts: 0,
  })
  return id
}

export async function queueMarkerUpdate(id: string, patch: Partial<Marker>, floorId: string): Promise<void> {
  if (typeof indexedDB === 'undefined') return
  await idbPut({
    id: `update_${id}_${Date.now()}`,
    type: 'update',
    payload: { ...patch, id },
    floorId,
    createdAt: Date.now(),
    attempts: 0,
  })
}

export async function queueMarkerDelete(id: string, floorId: string): Promise<void> {
  if (typeof indexedDB === 'undefined') return
  await idbPut({
    id: `delete_${id}`,
    type: 'delete',
    payload: { id },
    floorId,
    createdAt: Date.now(),
    attempts: 0,
  })
}

export async function getAllPendingMarkers(): Promise<PendingMarker[]> {
  if (typeof indexedDB === 'undefined') return []
  try {
    const db = await openDB()
    return new Promise((resolve, reject) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readonly')
        const req = tx.objectStore(STORE_NAME).getAll()
        req.onsuccess = () => { db.close(); resolve(req.result as PendingMarker[]) }
        req.onerror = () => { db.close(); reject(req.error) }
      } catch (e) {
        db.close(); resolve([])
      }
    })
  } catch {
    return []
  }
}

export async function removePendingMarker(id: string): Promise<void> {
  if (typeof indexedDB === 'undefined') return
  try {
    const db = await openDB()
    return new Promise((resolve, reject) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite')
        tx.objectStore(STORE_NAME).delete(id)
        tx.oncomplete = () => { db.close(); resolve() }
        tx.onerror = () => { db.close(); reject(tx.error) }
      } catch (e) {
        db.close(); resolve()
      }
    })
  } catch {
    // IndexedDB not available
  }
}

export async function countPendingMarkers(): Promise<number> {
  if (typeof indexedDB === 'undefined') return 0
  try {
    const db = await openDB()
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readonly')
        const req = tx.objectStore(STORE_NAME).count()
        req.onsuccess = () => { db.close(); resolve(req.result) }
        req.onerror = () => { db.close(); resolve(0) }
      } catch {
        db.close(); resolve(0)
      }
    })
  } catch {
    return 0
  }
}
