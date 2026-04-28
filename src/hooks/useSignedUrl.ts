import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import { cachePlanImage, getCachedPlanUrl } from '@/lib/plan-cache'

interface CacheEntry {
  url: string
  expiresAt: number
}

const urlCache = new Map<string, CacheEntry>()

export function useSignedUrl(bucket: string | null, path: string | null) {
  const [url, setUrl] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!bucket || !path) {
      setUrl(null)
      return
    }

    const cacheKey = `${bucket}:${path}`
    const cached = urlCache.get(cacheKey)
    const now = Date.now()

    // Return in-memory cached URL if still valid
    if (cached && cached.expiresAt - now > 5 * 60 * 1000) {
      setUrl(cached.url)
      return
    }

    // For floor plans: try IndexedDB cache first (works offline)
    if (bucket === 'floor-plans') {
      getCachedPlanUrl(path)
        .then(blobUrl => {
          if (blobUrl) setUrl(blobUrl)
        })
        .catch(() => {})
    }

    if (!navigator.onLine) return

    setLoading(true)
    const supabase = createClient()
    supabase.storage
      .from(bucket)
      .createSignedUrl(path, 3600)
      .then(async ({ data, error }) => {
        if (error || !data?.signedUrl) return

        const signedUrl = data.signedUrl
        urlCache.set(cacheKey, { url: signedUrl, expiresAt: now + 3600 * 1000 })
        setUrl(signedUrl)

        // Cache floor plan bytes for offline use
        if (bucket === 'floor-plans') {
          try {
            const res = await fetch(signedUrl)
            if (res.ok) {
              const blob = await res.blob()
              await cachePlanImage(path, blob)
            }
          } catch {
            // Non-critical: caching failed, will retry next time
          }
        }
      })
      .finally(() => setLoading(false))
  }, [bucket, path])

  return { url, loading }
}
