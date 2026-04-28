'use client'

import { useEffect, useState, useRef } from 'react'

interface PhotoItem {
  id: string
  url: string
  name: string
}

interface Props {
  photos: PhotoItem[]
  initialIndex: number
  onClose: () => void
  onCopy: (photoId: string) => void
}

export default function PhotoLightbox({ photos, initialIndex, onClose, onCopy }: Props) {
  const [index, setIndex] = useState(initialIndex)
  const touchStartX = useRef<number | null>(null)

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowLeft') setIndex(i => Math.max(0, i - 1))
      if (e.key === 'ArrowRight') setIndex(i => Math.min(photos.length - 1, i + 1))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, photos.length])

  function handleTouchStart(e: React.TouchEvent) {
    touchStartX.current = e.touches[0].clientX
  }

  function handleTouchEnd(e: React.TouchEvent) {
    if (touchStartX.current === null) return
    const delta = e.changedTouches[0].clientX - touchStartX.current
    if (delta > 50) setIndex(i => Math.max(0, i - 1))
    if (delta < -50) setIndex(i => Math.min(photos.length - 1, i + 1))
    touchStartX.current = null
  }

  const current = photos[index]
  if (!current) return null

  return (
    <div
      className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center"
      onClick={onClose}
    >
      <div
        className="relative max-w-screen-lg max-h-screen w-full h-full flex flex-col items-center justify-center p-4"
        onClick={e => e.stopPropagation()}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        {/* Close */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-white/70 hover:text-white text-3xl leading-none z-10"
        >
          ×
        </button>

        {/* Image — signed URLs from private storage, next/image doesn't work with arbitrary domains */}
        {current.url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={current.url}
            alt={current.name}
            className="max-w-full max-h-[80vh] rounded-xl object-contain"
          />
        )}

        {/* Bottom bar */}
        <div className="mt-4 flex items-center gap-4">
          <button
            onClick={() => setIndex(i => Math.max(0, i - 1))}
            disabled={index === 0}
            className="text-white/50 hover:text-white disabled:opacity-20 text-2xl"
          >
            ‹
          </button>
          <div className="text-center">
            <p className="text-white/70 text-sm">{current.name}</p>
            <p className="text-white/40 text-xs mt-0.5">{index + 1} / {photos.length}</p>
          </div>
          <button
            onClick={() => setIndex(i => Math.min(photos.length - 1, i + 1))}
            disabled={index === photos.length - 1}
            className="text-white/50 hover:text-white disabled:opacity-20 text-2xl"
          >
            ›
          </button>
        </div>

        {/* Action buttons */}
        <div className="mt-3 flex gap-3">
          <button
            onClick={() => onCopy(current.id)}
            className="bg-white/10 hover:bg-white/20 text-white text-sm px-4 py-2 rounded-lg transition-colors"
          >
            Копировать фото
          </button>
          <a
            href={current.url}
            download={current.name}
            className="bg-white/10 hover:bg-white/20 text-white text-sm px-4 py-2 rounded-lg transition-colors"
          >
            Скачать
          </a>
        </div>
      </div>
    </div>
  )
}
