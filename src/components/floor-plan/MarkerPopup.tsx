'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { createClient } from '@/lib/supabase/client'
import { queuePhoto } from '@/lib/offline-queue'
import { queueMarkerUpdate } from '@/lib/offline-markers'
import { useOfflineSyncContext } from '@/contexts/offline-sync-context'
import type { ColorLegendEntry, Marker, MarkerPhoto } from '@/types'

function generateId(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID()
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = Math.random() * 16 | 0
    return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16)
  })
}
import PhotoLightbox from './PhotoLightbox'

interface Props {
  marker: Marker
  legendEntries: ColorLegendEntry[]
  screenPos: { x: number; y: number } | null
  containerRef: React.RefObject<HTMLDivElement>
  onClose: () => void
  onUpdate: (marker: Marker) => void
  onDelete: (markerId: string) => void
  canEdit: boolean
  floorId: string
}

export default function MarkerPopup({
  marker,
  legendEntries,
  screenPos,
  containerRef,
  onClose,
  onUpdate,
  onDelete,
  canEdit,
}: Props) {
  const supabase = createClient()
  const offlineSync = useOfflineSyncContext()
  const [comment, setComment] = useState(marker.comment ?? '')
  const [selectedLegendId, setSelectedLegendId] = useState(marker.legend_entry_id ?? '')
  const [photos, setPhotos] = useState<MarkerPhoto[]>([])
  const [photoUrls, setPhotoUrls] = useState<Record<string, string>>({})
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null)
  const [uploading, setUploading] = useState(false)
  const [savingComment, setSavingComment] = useState(false)
  const [copyMsg, setCopyMsg] = useState('')
  const fileInputRef = useRef<HTMLInputElement>(null)
  const saveTimeout = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Load photos on mount
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    loadPhotos()
  }, [marker.id])

  async function loadPhotos() {
    if (!navigator.onLine) return
    const { data } = await supabase
      .from('marker_photos')
      .select('*')
      .eq('marker_id', marker.id)
      .order('order_index', { ascending: true })
    if (data) {
      setPhotos(data)
      // Load signed URLs in parallel via Supabase SDK
      const urlEntries = await Promise.all(
        data.map(async photo => {
          const { data: urlData } = await supabase.storage
            .from('marker-photos')
            .createSignedUrl(photo.file_path, 3600)
          return [photo.id, urlData?.signedUrl ?? ''] as [string, string]
        })
      )
      setPhotoUrls(Object.fromEntries(urlEntries))
    }
  }

  // Debounce comment save (offline-safe)
  function handleCommentChange(val: string) {
    setComment(val)
    if (saveTimeout.current) clearTimeout(saveTimeout.current)
    saveTimeout.current = setTimeout(async () => {
      setSavingComment(true)
      if (navigator.onLine) {
        await supabase.from('markers').update({ comment: val }).eq('id', marker.id)
      } else {
        await queueMarkerUpdate(marker.id, { comment: val }, marker.floor_id).catch(() => {})
      }
      onUpdate({ ...marker, comment: val })
      setSavingComment(false)
    }, 800)
  }

  async function handleLegendChange(legendId: string) {
    setSelectedLegendId(legendId)
    const legendEntry = legendEntries.find(e => e.id === legendId) ?? null
    if (navigator.onLine) {
      await supabase.from('markers').update({ legend_entry_id: legendId || null }).eq('id', marker.id)
    } else {
      await queueMarkerUpdate(marker.id, { legend_entry_id: legendId || null }, marker.floor_id).catch(() => {})
    }
    onUpdate({ ...marker, legend_entry_id: legendId || null, legend_entry: legendEntry ?? undefined })
  }

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? [])
    if (files.length === 0) return
    setUploading(true)

    const { data: { user } } = await supabase.auth.getUser()
    const { data: profile } = await supabase
      .from('profiles')
      .select('organization_id')
      .eq('id', user!.id)
      .single()

    const { data: floor } = await supabase
      .from('floors')
      .select('project_id')
      .eq('id', marker.floor_id)
      .single()

    if (!navigator.onLine) {
      for (const file of files) {
        const photoId = generateId()
        const ext = file.name.split('.').pop() ?? 'jpg'
        const path = `${profile!.organization_id}/${floor!.project_id}/${marker.floor_id}/${marker.id}/${photoId}.${ext}`
        await queuePhoto({
          id: photoId,
          marker_id: marker.id,
          floor_id: marker.floor_id,
          project_id: floor!.project_id,
          organization_id: profile!.organization_id,
          file_blob: file,
          file_name: file.name,
          file_ext: ext,
          order_index: photos.length,
          uploaded_by: user!.id,
          queued_at: Date.now(),
          storage_path: path,
          attempts: 0,
        })
        const localUrl = URL.createObjectURL(file)
        const fakePhoto: MarkerPhoto = {
          id: photoId,
          marker_id: marker.id,
          file_path: path,
          file_name: file.name,
          order_index: photos.length,
          uploaded_by: user!.id,
          created_at: new Date().toISOString(),
        }
        setPhotos(prev => [...prev, fakePhoto])
        setPhotoUrls(prev => ({ ...prev, [photoId]: localUrl }))
      }
      await offlineSync?.refreshCount()
      setUploading(false)
      e.target.value = ''
      return
    }

    for (const file of files) {
      const photoId = generateId()
      const ext = file.name.split('.').pop() ?? 'jpg'
      const path = `${profile!.organization_id}/${floor!.project_id}/${marker.floor_id}/${marker.id}/${photoId}.${ext}`

      const { error: uploadError } = await supabase.storage
        .from('marker-photos')
        .upload(path, file)

      if (!uploadError) {
        const { data: photoRow } = await supabase
          .from('marker_photos')
          .insert({
            id: photoId,
            marker_id: marker.id,
            file_path: path,
            file_name: file.name,
            order_index: photos.length,
            uploaded_by: user!.id,
          })
          .select('*')
          .single()

        if (photoRow) {
          const { data: urlData } = await supabase.storage
            .from('marker-photos')
            .createSignedUrl(path, 3600)
          setPhotos(prev => [...prev, photoRow])
          setPhotoUrls(prev => ({ ...prev, [photoId]: urlData?.signedUrl ?? '' }))
        }
      }
    }

    setUploading(false)
    e.target.value = ''
  }

  async function handleDeletePhoto(photoId: string) {
    const photo = photos.find(p => p.id === photoId)
    if (!photo) return

    await supabase.storage.from('marker-photos').remove([photo.file_path])
    await supabase.from('marker_photos').delete().eq('id', photoId)
    setPhotos(prev => prev.filter(p => p.id !== photoId))
    setPhotoUrls(prev => { const n = { ...prev }; delete n[photoId]; return n })
  }

  async function handleCopyPhoto(photoId: string) {
    const url = photoUrls[photoId]
    if (!url) return

    try {
      const res = await fetch(url)
      const blob = await res.blob()
      await navigator.clipboard.write([
        new ClipboardItem({ [blob.type]: blob }),
      ])
      setCopyMsg('Скопировано!')
    } catch {
      // Fallback: open in new tab
      window.open(url, '_blank')
      setCopyMsg('Открыто в новой вкладке')
    }
    setTimeout(() => setCopyMsg(''), 2000)
  }

  async function handleDelete() {
    if (!confirm('Удалить метку?')) return
    onDelete(marker.id)
  }

  // Position popup near marker, keep within bounds
  const popupStyle = useCallback((): React.CSSProperties => {
    if (!screenPos || !containerRef.current) return { display: 'none' }
    const container = containerRef.current.getBoundingClientRect()
    const popupW = 320
    const popupH = 320
    const offset = 16

    let left = screenPos.x + offset
    let top = screenPos.y - popupH / 2

    if (left + popupW > container.width) left = screenPos.x - popupW - offset
    if (top < 4) top = 4
    if (top + popupH > container.height - 4) top = container.height - popupH - 4

    return { position: 'absolute', left, top, width: popupW, zIndex: 20 }
  }, [screenPos, containerRef])

  const currentColor = legendEntries.find(e => e.id === selectedLegendId)?.color ?? '#3b82f6'

  return (
    <>
      <div
        style={popupStyle()}
        className="bg-white rounded-2xl shadow-xl border border-gray-200 overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center gap-2 px-4 py-3 border-b border-gray-100">
          <span
            className="w-4 h-4 rounded-full shrink-0"
            style={{ backgroundColor: currentColor }}
          />
          <select
            value={selectedLegendId}
            onChange={e => handleLegendChange(e.target.value)}
            disabled={!canEdit}
            className="flex-1 text-sm text-gray-700 border-0 outline-none bg-transparent disabled:cursor-not-allowed"
          >
            <option value="">— Без категории —</option>
            {legendEntries.map(e => (
              <option key={e.id} value={e.id}>{e.label}</option>
            ))}
          </select>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 text-lg leading-none ml-2"
          >
            ×
          </button>
        </div>

        {/* Comment */}
        <div className="px-4 py-3">
          <textarea
            value={comment}
            onChange={e => handleCommentChange(e.target.value)}
            readOnly={!canEdit}
            placeholder="Комментарий к метке..."
            rows={3}
            className="w-full text-sm text-gray-700 placeholder-gray-400 border border-gray-200 rounded-lg p-2 resize-none focus:outline-none focus:ring-2 focus:ring-blue-500 read-only:border-transparent read-only:bg-transparent"
          />
          {savingComment && (
            <p className="text-xs text-gray-400 mt-1">Сохранение...</p>
          )}
        </div>

        {/* Photos */}
        <div className="px-4 pb-3">
          {photos.length > 0 && (
            <div className="flex gap-2 flex-wrap mb-3">
              {photos.map((photo, i) => (
                <div key={photo.id} className="relative group">
                  <button
                    onClick={() => setLightboxIndex(i)}
                    className="w-16 h-16 rounded-lg overflow-hidden border border-gray-200 block"
                  >
                    {photoUrls[photo.id] ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={photoUrls[photo.id]}
                        alt={photo.file_name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full bg-gray-100 flex items-center justify-center text-xs text-gray-400">
                        ...
                      </div>
                    )}
                  </button>
                  {canEdit && (
                    <button
                      onClick={() => handleDeletePhoto(photo.id)}
                      className="absolute -top-1 -right-1 w-4 h-4 bg-red-500 text-white rounded-full text-xs leading-none hidden group-hover:flex items-center justify-center"
                    >
                      ×
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          <div className="flex items-center gap-2">
            {canEdit && (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={handlePhotoUpload}
                />
                <button
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploading}
                  className="text-xs text-blue-600 hover:text-blue-700 border border-blue-200 px-2.5 py-1 rounded-lg disabled:opacity-50"
                >
                  {uploading ? 'Загрузка...' : '+ Фото'}
                </button>
              </>
            )}
            {copyMsg && <span className="text-xs text-green-600">{copyMsg}</span>}
          </div>
        </div>

        {/* Footer actions */}
        {canEdit && (
          <div className="border-t border-gray-100 px-4 py-2 flex justify-end">
            <button
              onClick={handleDelete}
              className="text-xs text-red-400 hover:text-red-600"
            >
              Удалить метку
            </button>
          </div>
        )}
      </div>

      {lightboxIndex !== null && (
        <PhotoLightbox
          photos={photos.map(p => ({ id: p.id, url: photoUrls[p.id] ?? '', name: p.file_name }))}
          initialIndex={lightboxIndex}
          onClose={() => setLightboxIndex(null)}
          onCopy={handleCopyPhoto}
        />
      )}
    </>
  )
}
