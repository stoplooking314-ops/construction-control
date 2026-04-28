const DB_NAME = 'construction-plan-cache'
const DB_VERSION = 1
const STORE_NAME = 'plan-images'

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = (e) => {
      const db = (e.target as IDBOpenDBRequest).result
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'path' })
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

interface PlanEntry {
  path: string
  blob: Blob
  cachedAt: number
}

export async function cachePlanImage(storagePath: string, blob: Blob): Promise<void> {
  if (typeof indexedDB === 'undefined') return
  const db = await openDB()
  return new Promise((resolve, reject) => {
    const entry: PlanEntry = { path: storagePath, blob, cachedAt: Date.now() }
    const tx = db.transaction(STORE_NAME, 'readwrite')
    tx.objectStore(STORE_NAME).put(entry)
    tx.oncomplete = () => { db.close(); resolve() }
    tx.onerror = () => { db.close(); reject(tx.error) }
  })
}

export async function getCachedPlanUrl(storagePath: string): Promise<string | null> {
  if (typeof indexedDB === 'undefined') return null
  const db = await openDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly')
    const req = tx.objectStore(STORE_NAME).get(storagePath)
    req.onsuccess = () => {
      db.close()
      const entry = req.result as PlanEntry | undefined
      if (!entry) { resolve(null); return }
      resolve(URL.createObjectURL(entry.blob))
    }
    req.onerror = () => { db.close(); reject(req.error) }
  })
}

export async function hasCachedPlan(storagePath: string): Promise<boolean> {
  if (typeof indexedDB === 'undefined') return false
  const db = await openDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly')
    const req = tx.objectStore(STORE_NAME).count(storagePath)
    req.onsuccess = () => { db.close(); resolve(req.result > 0) }
    req.onerror = () => { db.close(); reject(req.error) }
  })
}
