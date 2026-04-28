'use client'

import { useEffect, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'

function ProjectPageContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const projectId = searchParams.get('id')

  useEffect(() => {
    if (!projectId) { router.replace('/dashboard'); return }

    async function load() {
      const supabase = createClient()

      const { data: project } = await supabase
        .from('projects')
        .select('id, name')
        .eq('id', projectId!)
        .single()

      if (!project) { router.replace('/dashboard'); return }

      const { data: floors } = await supabase
        .from('floors')
        .select('id')
        .eq('project_id', projectId!)
        .order('order_index', { ascending: true })
        .limit(1)

      if (floors && floors.length > 0) {
        router.replace(`/floor?projectId=${projectId}&floorId=${floors[0].id}`)
      }
      // If no floors: show message below (no redirect needed, wait for render)
    }

    load()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId])

  if (!projectId) return null

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <div className="flex items-center gap-3 mb-4">
        <Link href="/dashboard" className="text-gray-400 hover:text-gray-600 text-sm">← Проекты</Link>
      </div>
      <div className="text-center py-20 text-gray-400">
        <p className="text-lg mb-2">Нет этажей</p>
        <Link
          href={`/project-settings?projectId=${projectId}`}
          className="text-blue-600 hover:underline text-sm"
        >
          Добавьте первый этаж в настройках проекта →
        </Link>
      </div>
    </div>
  )
}

export default function ProjectPage() {
  return (
    <Suspense fallback={<div className="flex items-center justify-center h-48 text-gray-400 text-sm">Загрузка...</div>}>
      <ProjectPageContent />
    </Suspense>
  )
}
