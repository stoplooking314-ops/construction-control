'use client'

import { Layer, Circle, Group, Text } from 'react-konva'
import type { KonvaEventObject } from 'konva/lib/Node'
import type { Marker } from '@/types'

interface Props {
  markers: Marker[]
  imageWidth: number
  imageHeight: number
  activeMarkerId: string | null
  onMarkerClick: (id: string) => void
  onMarkerDragEnd: (id: string, xPct: number, yPct: number) => void
  canEdit: boolean
}

export default function MarkerLayer({
  markers,
  imageWidth,
  imageHeight,
  activeMarkerId,
  onMarkerClick,
  onMarkerDragEnd,
  canEdit,
}: Props) {
  if (imageWidth === 0 || imageHeight === 0) return null

  return (
    <Layer>
      {markers.map((marker, index) => {
        const x = marker.x_pct * imageWidth
        const y = marker.y_pct * imageHeight
        const color = marker.legend_entry?.color ?? '#3b82f6'
        const isActive = marker.id === activeMarkerId
        const radius = isActive ? 16 : 12

        return (
          <Group
            key={marker.id}
            x={x}
            y={y}
            draggable={canEdit}
            onClick={(e: KonvaEventObject<MouseEvent>) => {
              e.cancelBubble = true
              onMarkerClick(marker.id)
            }}
            onTap={(e: KonvaEventObject<TouchEvent>) => {
              e.cancelBubble = true
              onMarkerClick(marker.id)
            }}
            onDragEnd={(e: KonvaEventObject<DragEvent>) => {
              const newX = e.target.x()
              const newY = e.target.y()
              const newXPct = newX / imageWidth
              const newYPct = newY / imageHeight
              // Clamp to 0..1
              const clampedXPct = Math.max(0, Math.min(1, newXPct))
              const clampedYPct = Math.max(0, Math.min(1, newYPct))
              onMarkerDragEnd(marker.id, clampedXPct, clampedYPct)
            }}
          >
            {/* Shadow circle for active state */}
            {isActive && (
              <Circle
                radius={radius + 4}
                fill={color}
                opacity={0.2}
              />
            )}
            <Circle
              radius={radius}
              fill={color}
              stroke="white"
              strokeWidth={2}
              shadowBlur={isActive ? 8 : 4}
              shadowColor="rgba(0,0,0,0.3)"
            />
            <Text
              text={String(index + 1)}
              fontSize={radius * 0.9}
              fill="white"
              fontStyle="bold"
              align="center"
              verticalAlign="middle"
              offsetX={radius * 0.3}
              offsetY={radius * 0.45}
            />
          </Group>
        )
      })}
    </Layer>
  )
}
