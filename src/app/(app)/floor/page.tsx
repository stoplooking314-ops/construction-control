'use client'

import { useEffect, useState, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import dynamic from 'next/dynamic'
import { createClient } from '@/lib/supabase/client'
import FloorSelector from '@/components/floor-plan/FloorSelector'
import type { Floor, ColorLegendEntry } from '@/types'

const FloorPlanViewer = dynamic(
  () => import('@/components/floor-plan/FloorPlanViewer'),
  { ssr: false, loading: () => <div className="flex-1 flex items-center justify-center text-gray-400">Загрузка...</div> }
)

function FloorPageContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const projectId = searchParams.get('projectId')
  const floorId = searchParams.get('floorId')

  const [projectName, setProjectName] = useState('')
  const [floors, setFloors] = useState<Floor[]>([])
  const [currentFloor, setCurrentFloor] = useState<Floor | null>(null)
  const [legendEntries, setLegendEntries] = useState<ColorLegendEntry[]>([])
  const [canEdit, setCanEdit] = useState(false)
  const [userId, setUserId] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!projectId || !floorId) { router.replace('/dashboard'); return }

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

      const floor = floorsRes.data?.find(f => f.id === floorId)
      if (!floor) { router.replace(`/project?id=${projectId}`); return }

      setProjectName(projectRes.data.name)
      setFloors(floorsRes.data ?? [])
      setCurrentFloor(floor)
      setLegendEntries(legendRes.data ?? [])
      setCanEdit(profileRes.data?.role === 'admin' || profileRes.data?.role === 'editor')
      setUserId(user.id)
      setLoading(false)
    }

    load()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, floorId])

  if (loading || !currentFloor) {
    return (
      <div className="flex items-center justify-center text-gray-400 text-sm" style={{ height: 'calc(100vh - 56px)' }}>
        Загрузка...
      </div>
    )
  }

  return (
    <div className="flex flex-col" style={{ height: 'calc(100vh - 56px)' }}>
      <div className="flex items-center justify-between px-4 py-2 bg-white border-b border-gray-200">
        <div className="flex items-center gap-2 text-sm overflow-hidden">
          <Link href="/dashboard" className="text-gray-400 hover:text-gray-600 shrink-0">
            Проекты
          </Link>
          <span className="text-gray-300">/</span>
          <span className="text-gray-700 font-medium truncate">{projectName}</span>
        </div>
        {canEdit && (
          <Link
            href={`/project-settings?projectId=${projectId}`}
            className="text-sm text-gray-500 hover:text-gray-700 shrink-0 ml-2"
          >
            Настройки
          </Link>
        )}
      </div>

      <FloorSelector
        projectId={projectId!}
        floors={floors}
        activeFloorId={floorId!}
      />

      <FloorPlanViewer
        floor={currentFloor}
        legendEntries={legendEntries}
        canEdit={canEdit}
        userId={userId}
      />
    </div>
  )
}

export default function FloorPage() {
  return (
    <Suspense fallback={<div className="flex items-center justify-center text-gray-400 text-sm" style={{ height: 'calc(100vh - 56px)' }}>Загрузка...</div>}>
      <FloorPageContent />
    </Suspense>
  )
}
