'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import type { ColorLegendEntry } from '@/types'

function generateId(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID()
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = Math.random() * 16 | 0
    return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16)
  })
}

interface Props {
  projectId: string
  initialEntries: ColorLegendEntry[]
  canEdit: boolean
}

const DEFAULT_COLORS = ['#ef4444', '#f97316', '#eab308', '#22c55e', '#3b82f6', '#8b5cf6', '#6b7280']

export default function ColorLegendSettings({ projectId, initialEntries, canEdit }: Props) {
  const supabase = createClient()
  const [entries, setEntries] = useState<ColorLegendEntry[]>(initialEntries)
  const [saving, setSaving] = useState(false)
  const [saveMsg, setSaveMsg] = useState('')

  function addEntry() {
    const newEntry: ColorLegendEntry = {
      id: generateId(),
      project_id: projectId,
      color: DEFAULT_COLORS[entries.length % DEFAULT_COLORS.length],
      label: '',
      order_index: entries.length,
    }
    setEntries(prev => [...prev, newEntry])
  }

  function updateEntry(id: string, changes: Partial<ColorLegendEntry>) {
    setEntries(prev => prev.map(e => e.id === id ? { ...e, ...changes } : e))
  }

  function removeEntry(id: string) {
    setEntries(prev => prev.filter(e => e.id !== id))
  }

  async function save() {
    setSaving(true)
    setSaveMsg('')

    // Delete all existing entries for this project, then re-insert
    await supabase
      .from('color_legend_entries')
      .delete()
      .eq('project_id', projectId)

    const toInsert = entries
      .filter(e => e.label.trim())
      .map((e, i) => ({
        id: e.id,
        project_id: projectId,
        color: e.color,
        label: e.label.trim(),
        order_index: i,
      }))

    if (toInsert.length > 0) {
      await supabase.from('color_legend_entries').insert(toInsert)
    }

    setSaveMsg('Сохранено')
    setTimeout(() => setSaveMsg(''), 2000)
    setSaving(false)
  }

  return (
    <div className="bg-white rounded-xl border border-gray-200">
      {entries.length === 0 && (
        <p className="text-sm text-gray-400 px-4 py-4">Нет записей</p>
      )}

      <ul className="divide-y divide-gray-100">
        {entries.map(entry => (
          <li key={entry.id} className="flex items-center gap-3 px-4 py-3">
            <input
              type="color"
              value={entry.color}
              onChange={e => updateEntry(entry.id, { color: e.target.value })}
              disabled={!canEdit}
              className="w-8 h-8 rounded-lg cursor-pointer border border-gray-200 p-0.5 disabled:cursor-not-allowed"
              title="Выбрать цвет"
            />
            <input
              type="text"
              value={entry.label}
              onChange={e => updateEntry(entry.id, { label: e.target.value })}
              disabled={!canEdit}
              placeholder="Название (напр. «Технические помещения»)"
              className="flex-1 px-3 py-1.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-50"
            />
            {canEdit && (
              <button
                onClick={() => removeEntry(entry.id)}
                className="text-gray-300 hover:text-red-400 transition-colors text-lg leading-none"
              >
                ×
              </button>
            )}
          </li>
        ))}
      </ul>

      {canEdit && (
        <div className="border-t border-gray-100 px-4 py-3 flex items-center justify-between gap-3">
          <button
            onClick={addEntry}
            className="text-sm text-blue-600 hover:text-blue-700 font-medium"
          >
            + Добавить цвет
          </button>
          <div className="flex items-center gap-3">
            {saveMsg && <span className="text-sm text-green-600">{saveMsg}</span>}
            <button
              onClick={save}
              disabled={saving}
              className="bg-blue-600 text-white px-4 py-1.5 rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50 transition-colors"
            >
              {saving ? 'Сохранение...' : 'Сохранить'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
