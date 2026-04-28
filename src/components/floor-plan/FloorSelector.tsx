'use client'

import Link from 'next/link'
import type { Floor } from '@/types'

interface Props {
  projectId: string
  floors: Floor[]
  activeFloorId: string
}

export default function FloorSelector({ projectId, floors, activeFloorId }: Props) {
  if (floors.length === 0) return null

  return (
    <div className="flex gap-1 overflow-x-auto px-4 py-2 bg-white border-b border-gray-200 scrollbar-none">
      {floors.map(floor => (
        <Link
          key={floor.id}
          href={`/floor?projectId=${projectId}&floorId=${floor.id}`}
          className={`shrink-0 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
            floor.id === activeFloorId
              ? 'bg-blue-600 text-white'
              : 'text-gray-600 hover:bg-gray-100'
          }`}
        >
          {floor.name}
        </Link>
      ))}
    </div>
  )
}
