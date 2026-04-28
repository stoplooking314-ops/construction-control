'use client'

import { useState, useRef } from 'react'
import { createClient } from '@/lib/supabase/client'
import type { Floor } from '@/types'

interface Props {
  projectId: string
  floors: Floor[]
  canEdit: boolean
}

export default function FloorManager({ projectId, floors: initialFloors, canEdit }: Props) {
  const supabase = createClient()
  const [floors, setFloors] = useState<Floor[]>(initialFloors)
  const [newFloorName, setNewFloorName] = useState('')
  const [adding, setAdding] = useState(false)
  const [uploadingFloorId, setUploadingFloorId] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const activeFloorIdRef = useRef<string | null>(null)

  async function addFloor(e: React.FormEvent) {
    e.preventDefault()
    if (!newFloorName.trim()) return
    setAdding(true)

    const { data, error } = await supabase
      .from('floors')
      .insert({
        project_id: projectId,
        name: newFloorName.trim(),
        order_index: floors.length,
      })
      .select('*')
      .single()

    if (!error && data) {
      setFloors(prev => [...prev, data])
      setNewFloorName('')
    }
    setAdding(false)
  }

  function triggerUpload(floorId: string) {
    activeFloorIdRef.current = floorId
    fileInputRef.current?.click()
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    const floorId = activeFloorIdRef.current
    if (!file || !floorId) return

    setUploadingFloorId(floorId)

    const { data: { user } } = await supabase.auth.getUser()
    const { data: profile } = await supabase
      .from('profiles')
      .select('organization_id')
      .eq('id', user!.id)
      .single()

    const ext = file.name.split('.').pop()?.toLowerCase() ?? 'jpg'
    const storagePath = `${profile!.organization_id}/${projectId}/${floorId}/plan.${ext}`

    const { error: uploadError } = await supabase.storage
      .from('floor-plans')
      .upload(storagePath, file, { upsert: true })

    if (!uploadError) {
      let planWidth: number | null = null
      let planHeight: number | null = null

      if (file.type.startsWith('image/')) {
        const img = new Image()
        const url = URL.createObjectURL(file)
        await new Promise<void>(resolve => {
          img.onload = () => resolve()
          img.src = url
        })
        URL.revokeObjectURL(url)
        planWidth = img.naturalWidth
        planHeight = img.naturalHeight
      }

      const fileType = file.type === 'application/pdf' ? 'pdf' : 'image'

      await supabase
        .from('floors')
        .update({
          plan_file_path: storagePath,
          plan_file_type: fileType,
          ...(planWidth !== null && planHeight !== null ? { plan_width: planWidth, plan_height: planHeight } : {}),
        })
        .eq('id', floorId)

      setFloors(prev => prev.map(f =>
        f.id === floorId ? { ...f, plan_file_path: storagePath, plan_file_type: fileType } : f
      ))
    }

    setUploadingFloorId(null)
    e.target.value = ''
  }

  async function deleteFloor(floorId: string) {
    if (!confirm('Удалить этаж и все его метки?')) return
    await supabase.from('floors').delete().eq('id', floorId)
    setFloors(prev => prev.filter(f => f.id !== floorId))
  }

  return (
    <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,application/pdf"
        className="hidden"
        onChange={handleFileChange}
      />

      {floors.length > 0 ? (
        <ul className="divide-y divide-gray-100">
          {floors.map(floor => (
            <li key={floor.id} className="flex items-center gap-3 px-4 py-3">
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-gray-900 truncate">{floor.name}</p>
                <p className="text-xs text-gray-400 mt-0.5">
                  {floor.plan_file_path ? 'Планировка загружена' : 'Нет планировки'}
                </p>
              </div>
              {canEdit && (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => triggerUpload(floor.id)}
                    disabled={uploadingFloorId === floor.id}
                    className="text-xs text-blue-600 hover:text-blue-700 disabled:opacity-50 border border-blue-200 px-2.5 py-1 rounded-lg"
                  >
                    {uploadingFloorId === floor.id ? 'Загрузка...' : floor.plan_file_path ? 'Заменить план' : 'Загрузить план'}
                  </button>
                  <button
                    onClick={() => deleteFloor(floor.id)}
                    className="text-xs text-red-400 hover:text-red-600 border border-red-100 px-2.5 py-1 rounded-lg"
                  >
                    Удалить
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-gray-400 px-4 py-4">Нет этажей</p>
      )}

      {canEdit && (
        <form onSubmit={addFloor} className="border-t border-gray-100 px-4 py-3 flex gap-2">
          <input
            type="text"
            value={newFloorName}
            onChange={e => setNewFloorName(e.target.value)}
            placeholder="Название этажа (напр. «Этаж 1»)"
            className="flex-1 px-3 py-1.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <button
            type="submit"
            disabled={adding || !newFloorName.trim()}
            className="bg-blue-600 text-white px-3 py-1.5 rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50 transition-colors"
          >
            {adding ? '...' : 'Добавить'}
          </button>
        </form>
      )}
    </div>
  )
}
