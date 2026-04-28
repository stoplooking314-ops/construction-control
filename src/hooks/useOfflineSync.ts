'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import {
  getAllPending,
  removeFromQueue,
  incrementAttempts,
  countPending,
} from '@/lib/offline-queue'
import {
  getAllPendingMarkers,
  removePendingMarker,
  countPendingMarkers,
} from '@/lib/offline-markers'
import { createClient } from '@/lib/supabase/client'
import type { SyncState } from '@/contexts/offline-sync-context'

const MAX_ATTEMPTS = 3

export function useOfflineSync(): SyncState {
  const supabase = createClient()
  const [isOnline, setIsOnline] = useState(true)
  const [pendingCount, setPendingCount] = useState(0)
  const [isSyncing, setIsSyncing] = useState(false)
  const syncingRef = useRef(false)

  const refreshCount = useCallback(async () => {
    try {
      const photos = await countPending()
      const markers = await countPendingMarkers()
      setPendingCount(photos + markers)
    } catch {
      // IndexedDB not available
    }
  }, [])

  const syncPendingPhotos = useCallback(async () => {
    const items = await getAllPending()
    for (const item of items) {
      if (item.attempts >= MAX_ATTEMPTS) {
        await removeFromQueue(item.id)
        continue
      }
      try {
        const { error: uploadError } = await supabase.storage
          .from('marker-photos')
          .upload(item.storage_path, item.file_blob, { upsert: true })
        if (uploadError) { await incrementAttempts(item.id); continue }

        const { error: dbError } = await supabase
          .from('marker_photos')
          .insert({
            id: item.id,
            marker_id: item.marker_id,
            file_path: item.storage_path,
            file_name: item.file_name,
            order_index: item.order_index,
            uploaded_by: item.uploaded_by,
          })
        if (dbError) { await incrementAttempts(item.id); continue }

        await removeFromQueue(item.id)
      } catch {
        await incrementAttempts(item.id)
      }
    }
  }, [supabase])

  const syncPendingMarkers = useCallback(async () => {
    let pending: Awaited<ReturnType<typeof getAllPendingMarkers>> = []
    try { pending = await getAllPendingMarkers() } catch { return }
    for (const op of pending) {
      try {
        if (op.type === 'create') {
          // eslint-disable-next-line @typescript-eslint/no-unused-vars
          const { id: _tempId, ...markerData } = op.payload
          await supabase.from('markers').insert(markerData)
        } else if (op.type === 'update') {
          const { id, ...patch } = op.payload
          if (id && !id.startsWith('pending_')) {
            await supabase.from('markers').update(patch).eq('id', id)
          }
        } else if (op.type === 'delete') {
          if (op.payload.id && !op.payload.id.startsWith('pending_')) {
            await supabase.from('markers').delete().eq('id', op.payload.id)
          }
        }
        await removePendingMarker(op.id)
      } catch {
        // Will retry on next sync
      }
    }
  }, [supabase])

  const triggerSync = useCallback(async () => {
    if (!navigator.onLine || syncingRef.current) return
    syncingRef.current = true
    setIsSyncing(true)
    try {
      await syncPendingPhotos()
      await syncPendingMarkers()
    } finally {
      syncingRef.current = false
      setIsSyncing(false)
      await refreshCount()
    }
  }, [syncPendingPhotos, syncPendingMarkers, refreshCount])

  // Initialize
  useEffect(() => {
    setIsOnline(navigator.onLine)
    refreshCount()
  }, [refreshCount])

  // Web online/offline events
  useEffect(() => {
    function handleOnline() { setIsOnline(true); triggerSync().catch(() => {}) }
    function handleOffline() { setIsOnline(false) }
    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [triggerSync])

  // Capacitor Network plugin (when available in native app)
  useEffect(() => {
    let removeListener: (() => void) | null = null

    async function setupCapacitorNetwork() {
      try {
        // Dynamic import so it doesn't break web build
        const { Network } = await import('@capacitor/network')
        const status = await Network.getStatus()
        setIsOnline(status.connected)
        if (status.connected) triggerSync().catch(() => {})

        const listener = await Network.addListener('networkStatusChange', s => {
          setIsOnline(s.connected)
          if (s.connected) triggerSync().catch(() => {})
        })
        removeListener = () => listener.remove()
      } catch {
        // Not running in Capacitor — fall back to web events above
      }
    }

    setupCapacitorNetwork()
    return () => { removeListener?.() }
  }, [triggerSync])

  return { isOnline, pendingCount, isSyncing, triggerSync, refreshCount }
}
