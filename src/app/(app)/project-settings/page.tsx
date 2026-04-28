'use client'

import { useEffect, useState, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import FloorManager from '@/components/settings/FloorManager'
import ColorLegendSettings from '@/components/settings/ColorLegendSettings'
import type { Floor, ColorLegendEntry } from '@/types'

function ProjectSettingsContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const projectId = searchParams.get('projectId')

  const [projectName, setProjectName] = useState('')
  const [floors, setFloors] = useState<Floor[]>([])
  const [legendEntries, setLegendEntries] = useState<ColorLegendEntry[]>([])
  const [canEdit, setCanEdit] = useState(false)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!projectId) { router.replace('/dashboard'); return }

    async function load() {
      const supabase = createClient()

      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { router.replace('/login'); return }

      const [profileRes, projectRes, floorsRes, legendRes] = await Promise.all([
        supabase.from('profiles').select('role, organization_id').eq('id', user.id).single(),
        supabase.from('projects').select('id, name, organization_id').eq('id', projectId!).single(),
        supabase.from('floors').select('*').eq('project_id', projectId!).order('order_index', { ascending: true }),
        supabase.from('color_legend_entries').select('*').eq('project_id', projectId!).order('order_index', { ascending: true }),
      ])

      if (!projectRes.data || projectRes.data.organization_id !== profileRes.data?.organization_id) {
        router.replace('/dashboard')
        return
      }

      setProjectName(projectRes.data.name)
      setFloors(floorsRes.data ?? [])
      setLegendEntries(legendRes.data ?? [])
      setCanEdit(profileRes.data?.role === 'admin' || profileRes.data?.role === 'editor')
      setLoading(false)
    }

    load()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId])

  if (loading) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-8">
        <div className="text-gray-400 text-sm text-center py-16">Загрузка...</div>
      </div>
    )
  }

  return (
    <div className="max-w-2xl mx-auto px-4 py-8">
      <div className="flex items-center gap-3 mb-6">
        <Link href={`/project?id=${projectId}`} className="text-gray-400 hover:text-gray-600 text-sm">
          ← {projectName}
        </Link>
        <span className="text-gray-300">/</span>
        <span className="text-sm text-gray-500">Настройки</span>
      </div>

      <h1 className="text-xl font-semibold text-gray-900 mb-8">Настройки проекта</h1>

      <div className="space-y-8">
        <section>
          <h2 className="text-base font-medium text-gray-900 mb-4">Этажи и планировки</h2>
          <FloorManager
            projectId={projectId!}
            floors={floors}
            canEdit={canEdit}
          />
        </section>

        <section>
          <h2 className="text-base font-medium text-gray-900 mb-4">Цветовая легенда меток</h2>
          <p className="text-sm text-gray-500 mb-4">
            Настройте, что означает каждый цвет метки на планировке.
          </p>
          <ColorLegendSettings
            projectId={projectId!}
            initialEntries={legendEntries}
            canEdit={canEdit}
          />
        </section>
      </div>
    </div>
  )
}

export default function ProjectSettingsPage() {
  return (
    <Suspense fallback={<div className="max-w-2xl mx-auto px-4 py-8"><div className="text-gray-400 text-sm text-center py-16">Загрузка...</div></div>}>
      <ProjectSettingsContent />
    </Suspense>
  )
}
