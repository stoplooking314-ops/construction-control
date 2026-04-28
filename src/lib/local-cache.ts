import type { Project, Floor, Marker, ColorLegendEntry } from '@/types'

const DB_NAME = 'construction-app'
const DB_VERSION = 1

type StoreName = 'projects' | 'floors' | 'markers' | 'legend'

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = (e) => {
      const db = (e.target as IDBOpenDBRequest).result
      if (!db.objectStoreNames.contains('projects')) {
        db.createObjectStore('projects', { keyPath: 'id' })
      }
      if (!db.objectStoreNames.contains('floors')) {
        const floors = db.createObjectStore('floors', { keyPath: 'id' })
        floors.createIndex('project_id', 'project_id', { unique: false })
      }
      if (!db.objectStoreNames.contains('markers')) {
        const markers = db.createObjectStore('markers', { keyPath: 'id' })
        markers.createIndex('floor_id', 'floor_id', { unique: false })
      }
      if (!db.objectStoreNames.contains('legend')) {
        const legend = db.createObjectStore('legend', { keyPath: 'id' })
        legend.createIndex('project_id', 'project_id', { unique: false })
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function putAll<T>(storeName: StoreName, items: T[]): Promise<void> {
  const db = await openDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite')
    const store = tx.objectStore(storeName)
    items.forEach(item => store.put(item))
    tx.oncomplete = () => { db.close(); resolve() }
    tx.onerror = () => { db.close(); reject(tx.error) }
  })
}

async function getAll<T>(storeName: StoreName): Promise<T[]> {
  const db = await openDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly')
    const store = tx.objectStore(storeName)
    const req = store.getAll()
    req.onsuccess = () => { db.close(); resolve(req.result as T[]) }
    req.onerror = () => { db.close(); reject(req.error) }
  })
}

async function getByIndex<T>(storeName: StoreName, indexName: string, value: string): Promise<T[]> {
  const db = await openDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly')
    const store = tx.objectStore(storeName)
    const index = store.index(indexName)
    const req = index.getAll(value)
    req.onsuccess = () => { db.close(); resolve(req.result as T[]) }
    req.onerror = () => { db.close(); reject(req.error) }
  })
}

async function deleteByIndex(storeName: StoreName, indexName: string, value: string): Promise<void> {
  const db = await openDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite')
    const store = tx.objectStore(storeName)
    const index = store.index(indexName)
    const req = index.getAll(value)
    req.onsuccess = () => {
      const items = req.result as { id: string }[]
      items.forEach(item => store.delete(item.id))
    }
    tx.oncomplete = () => { db.close(); resolve() }
    tx.onerror = () => { db.close(); reject(tx.error) }
  })
}

// Projects

export async function cacheProjects(items: Project[]): Promise<void> {
  if (typeof indexedDB === 'undefined') return
  await putAll('projects', items)
}

export async function getCachedProjects(): Promise<Project[]> {
  if (typeof indexedDB === 'undefined') return []
  return getAll<Project>('projects')
}

// Floors

export async function cacheFloors(projectId: string, items: Floor[]): Promise<void> {
  if (typeof indexedDB === 'undefined') return
  await deleteByIndex('floors', 'project_id', projectId)
  await putAll('floors', items)
}

export async function getCachedFloors(projectId: string): Promise<Floor[]> {
  if (typeof indexedDB === 'undefined') return []
  return getByIndex<Floor>('floors', 'project_id', projectId)
}

// Markers

export async function cacheMarkers(floorId: string, items: Marker[]): Promise<void> {
  if (typeof indexedDB === 'undefined') return
  await deleteByIndex('markers', 'floor_id', floorId)
  await putAll('markers', items)
}

export async function getCachedMarkers(floorId: string): Promise<Marker[]> {
  if (typeof indexedDB === 'undefined') return []
  return getByIndex<Marker>('markers', 'floor_id', floorId)
}

export async function updateCachedMarker(marker: Marker): Promise<void> {
  if (typeof indexedDB === 'undefined') return
  await putAll('markers', [marker])
}

export async function deleteCachedMarker(markerId: string): Promise<void> {
  if (typeof indexedDB === 'undefined') return
  const db = await openDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction('markers', 'readwrite')
    tx.objectStore('markers').delete(markerId)
    tx.oncomplete = () => { db.close(); resolve() }
    tx.onerror = () => { db.close(); reject(tx.error) }
  })
}

// Legend

export async function cacheLegend(projectId: string, items: ColorLegendEntry[]): Promise<void> {
  if (typeof indexedDB === 'undefined') return
  await deleteByIndex('legend', 'project_id', projectId)
  await putAll('legend', items)
}

export async function getCachedLegend(projectId: string): Promise<ColorLegendEntry[]> {
  if (typeof indexedDB === 'undefined') return []
  return getByIndex<ColorLegendEntry>('legend', 'project_id', projectId)
}
