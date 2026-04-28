import { useState, useEffect, useCallback } from 'react'
import { createClient } from '@/lib/supabase/client'
import {
  cacheMarkers,
  getCachedMarkers,
  updateCachedMarker,
  deleteCachedMarker,
} from '@/lib/local-cache'
import {
  queueMarkerCreate,
  queueMarkerUpdate,
  queueMarkerDelete,
} from '@/lib/offline-markers'
import type { Marker } from '@/types'

export function useFloorMarkers(floorId: string | null) {
  const [markers, setMarkers] = useState<Marker[]>([])
  const [loading, setLoading] = useState(false)

  const fetchMarkers = useCallback(async () => {
    if (!floorId) { setMarkers([]); return }
    setLoading(true)

    // Load from cache first (instant, works offline)
    try {
      const cached = await getCachedMarkers(floorId)
      if (cached.length > 0) setMarkers(cached)
    } catch {
      // IndexedDB not available
    }

    // If online — fetch fresh from Supabase and update cache
    if (navigator.onLine) {
      const supabase = createClient()
      const { data } = await supabase
        .from('markers')
        .select('*, legend_entry:color_legend_entries(*)')
        .eq('floor_id', floorId)
        .order('created_at', { ascending: true })
      if (data) {
        setMarkers(data)
        cacheMarkers(floorId, data).catch(() => {})
      }
    }

    setLoading(false)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [floorId])

  useEffect(() => {
    fetchMarkers()
  }, [fetchMarkers])

  // Realtime subscription — only when online
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!floorId || !navigator.onLine) return
    const supabase = createClient()
    const channel = supabase
      .channel(`floor-${floorId}-markers`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'markers', filter: `floor_id=eq.${floorId}` },
        () => { fetchMarkers() }
      )
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [floorId, fetchMarkers])

  // Create marker — offline-safe
  const createMarker = useCallback(async (
    markerData: Omit<Marker, 'id' | 'created_at' | 'updated_at'>
  ): Promise<Marker | null> => {
    if (navigator.onLine) {
      const supabase = createClient()
      const { data, error } = await supabase
        .from('markers')
        .insert(markerData)
        .select('*, legend_entry:color_legend_entries(*)')
        .single()
      if (!error && data) {
        setMarkers(prev => [...prev, data])
        updateCachedMarker(data).catch(() => {})
        return data
      }
      return null
    }
    // Offline path
    const tempId = await queueMarkerCreate(markerData).catch(() => `pending_${Date.now()}`)
    const tempMarker: Marker = {
      ...markerData,
      id: tempId,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }
    setMarkers(prev => [...prev, tempMarker])
    updateCachedMarker(tempMarker).catch(() => {})
    return tempMarker
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Update marker position — offline-safe
  const updateMarkerPosition = useCallback(async (markerId: string, xPct: number, yPct: number) => {
    setMarkers(prev => prev.map(m => m.id === markerId ? { ...m, x_pct: xPct, y_pct: yPct } : m))
    if (navigator.onLine) {
      const supabase = createClient()
      await supabase.from('markers').update({ x_pct: xPct, y_pct: yPct }).eq('id', markerId)
    } else {
      const marker = markers.find(m => m.id === markerId)
      if (marker) {
        updateCachedMarker({ ...marker, x_pct: xPct, y_pct: yPct }).catch(() => {})
        queueMarkerUpdate(markerId, { x_pct: xPct, y_pct: yPct }, marker.floor_id).catch(() => {})
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [markers])

  // Delete marker — offline-safe
  const deleteMarker = useCallback(async (markerId: string) => {
    const marker = markers.find(m => m.id === markerId)
    setMarkers(prev => prev.filter(m => m.id !== markerId))
    deleteCachedMarker(markerId).catch(() => {})
    if (navigator.onLine) {
      const supabase = createClient()
      await supabase.from('markers').delete().eq('id', markerId)
    } else if (marker) {
      queueMarkerDelete(markerId, marker.floor_id).catch(() => {})
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [markers])

  return { markers, setMarkers, loading, refetch: fetchMarkers, createMarker, updateMarkerPosition, deleteMarker }
}
