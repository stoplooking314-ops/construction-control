'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import type { Project } from '@/types'

export default function DashboardPage() {
  const router = useRouter()
  const supabase = createClient()
  const [projects, setProjects] = useState<Project[]>([])
  const [canCreate, setCanCreate] = useState(false)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { router.replace('/login'); return }

      const { data: profile } = await supabase
        .from('profiles')
        .select('organization_id, role')
        .eq('id', user.id)
        .single()

      if (!profile) return

      const { data: projectList } = await supabase
        .from('projects')
        .select('*')
        .eq('organization_id', profile.organization_id)
        .order('created_at', { ascending: false })

      setProjects(projectList ?? [])
      setCanCreate(profile.role === 'admin' || profile.role === 'editor')
      setLoading(false)
    }
    load()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-8">
        <div className="text-gray-400 text-sm text-center py-16">Загрузка...</div>
      </div>
    )
  }

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-xl font-semibold text-gray-900">Проекты</h1>
        {canCreate && (
          <Link
            href="/projects/new"
            className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors"
          >
            + Новый проект
          </Link>
        )}
      </div>

      {projects.length > 0 ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {projects.map(project => (
            <Link
              key={project.id}
              href={`/project?id=${project.id}`}
              className="bg-white rounded-xl border border-gray-200 p-5 hover:border-blue-300 hover:shadow-sm transition-all group"
            >
              <h2 className="font-medium text-gray-900 group-hover:text-blue-700 transition-colors">
                {project.name}
              </h2>
              {project.address && (
                <p className="text-sm text-gray-500 mt-1">{project.address}</p>
              )}
              <p className="text-xs text-gray-400 mt-3">
                {new Date(project.created_at).toLocaleDateString('ru-RU')}
              </p>
            </Link>
          ))}
        </div>
      ) : (
        <div className="text-center py-16 text-gray-400">
          <p className="text-lg mb-2">Нет проектов</p>
          {canCreate && (
            <p className="text-sm">
              <Link href="/projects/new" className="text-blue-600 hover:underline">
                Создайте первый проект
              </Link>
            </p>
          )}
        </div>
      )}
    </div>
  )
}
