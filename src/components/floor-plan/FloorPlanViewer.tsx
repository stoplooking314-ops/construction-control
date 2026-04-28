'use client'

import { useRef, useState, useCallback, useEffect } from 'react'
import { Stage, Layer, Image as KonvaImage } from 'react-konva'
import useImage from 'use-image'
import type { KonvaEventObject } from 'konva/lib/Node'
import MarkerLayer from './MarkerLayer'
import MarkerPopup from './MarkerPopup'
import { useFloorMarkers } from '@/hooks/useFloorMarkers'
import { useSignedUrl } from '@/hooks/useSignedUrl'
import type { ColorLegendEntry, Floor } from '@/types'

interface Props {
  floor: Floor
  legendEntries: ColorLegendEntry[]
  canEdit: boolean
  userId: string
}

export default function FloorPlanViewer({ floor, legendEntries, canEdit, userId }: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const stageRef = useRef<any>(null)

  const [stageSize, setStageSize] = useState({ width: 800, height: 600 })
  const [stageScale, setStageScale] = useState(1)
  const [stagePos, setStagePos] = useState({ x: 0, y: 0 })
  const [isPanning, setIsPanning] = useState(false)
  const [lastPointer, setLastPointer] = useState({ x: 0, y: 0 })
  const [activeMarkerId, setActiveMarkerId] = useState<string | null>(null)
  const [imageSize, setImageSize] = useState({ width: 0, height: 0 })

  // Last touch info for pinch-zoom
  const lastTouchDist = useRef<number | null>(null)

  const { url: planUrl } = useSignedUrl(
    floor.plan_file_path ? 'floor-plans' : null,
    floor.plan_file_path
  )
  const [planImage, imageStatus] = useImage(planUrl ?? '', 'anonymous')
  const { markers, setMarkers, createMarker, updateMarkerPosition, deleteMarker } = useFloorMarkers(floor.id)

  // Measure container for stage size
  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const observer = new ResizeObserver(entries => {
      const entry = entries[0]
      setStageSize({
        width: entry.contentRect.width,
        height: entry.contentRect.height,
      })
    })
    observer.observe(container)
    setStageSize({ width: container.clientWidth, height: container.clientHeight })
    return () => observer.disconnect()
  }, [])

  // Center image on load
  useEffect(() => {
    if (imageStatus !== 'loaded' || !planImage) return

    const imgW = planImage.naturalWidth
    const imgH = planImage.naturalHeight
    setImageSize({ width: imgW, height: imgH })

    const scaleX = stageSize.width / imgW
    const scaleY = stageSize.height / imgH
    const scale = Math.min(scaleX, scaleY, 1) * 0.9
    const x = (stageSize.width - imgW * scale) / 2
    const y = (stageSize.height - imgH * scale) / 2

    setStageScale(scale)
    setStagePos({ x, y })
  }, [imageStatus, planImage, stageSize.width, stageSize.height])

  // Zoom on wheel
  const handleWheel = useCallback((e: KonvaEventObject<WheelEvent>) => {
    e.evt.preventDefault()
    const stage = e.target.getStage()!
    const pointer = stage.getPointerPosition()!
    const scaleBy = 1.08
    const oldScale = stageScale
    const newScale = e.evt.deltaY < 0
      ? Math.min(oldScale * scaleBy, 10)
      : Math.max(oldScale / scaleBy, 0.1)

    const newPos = {
      x: pointer.x - ((pointer.x - stagePos.x) / oldScale) * newScale,
      y: pointer.y - ((pointer.y - stagePos.y) / oldScale) * newScale,
    }
    setStageScale(newScale)
    setStagePos(newPos)
  }, [stageScale, stagePos])

  // Drag stage (pan)
  const handleMouseDown = useCallback((e: KonvaEventObject<MouseEvent>) => {
    if (e.target !== e.target.getStage() && e.target.getClassName() !== 'Image') return
    setIsPanning(true)
    const pos = e.target.getStage()!.getPointerPosition()!
    setLastPointer(pos)
  }, [])

  const handleMouseMove = useCallback((e: KonvaEventObject<MouseEvent>) => {
    if (!isPanning) return
    const pos = e.target.getStage()!.getPointerPosition()!
    setStagePos(prev => ({
      x: prev.x + (pos.x - lastPointer.x),
      y: prev.y + (pos.y - lastPointer.y),
    }))
    setLastPointer(pos)
  }, [isPanning, lastPointer])

  const handleMouseUp = useCallback(() => setIsPanning(false), [])

  // Pinch-to-zoom on mobile
  const handleTouchMove = useCallback((e: KonvaEventObject<TouchEvent>) => {
    const touches = e.evt.touches
    if (touches.length !== 2) return
    e.evt.preventDefault()

    const dx = touches[0].clientX - touches[1].clientX
    const dy = touches[0].clientY - touches[1].clientY
    const dist = Math.sqrt(dx * dx + dy * dy)

    if (lastTouchDist.current !== null) {
      const scaleBy = dist / lastTouchDist.current
      const stage = stageRef.current
      if (!stage) return
      const center = {
        x: (touches[0].clientX + touches[1].clientX) / 2 - stage.container().getBoundingClientRect().left,
        y: (touches[0].clientY + touches[1].clientY) / 2 - stage.container().getBoundingClientRect().top,
      }
      const newScale = Math.min(Math.max(stageScale * scaleBy, 0.1), 10)
      setStagePos({
        x: center.x - (center.x - stagePos.x) * (newScale / stageScale),
        y: center.y - (center.y - stagePos.y) * (newScale / stageScale),
      })
      setStageScale(newScale)
    }
    lastTouchDist.current = dist
  }, [stageScale, stagePos])

  const handleTouchEnd = useCallback(() => { lastTouchDist.current = null }, [])

  // Click on empty canvas = place marker
  const pointerDownPos = useRef<{ x: number; y: number } | null>(null)

  const handleStageMouseDown = useCallback((e: KonvaEventObject<MouseEvent>) => {
    handleMouseDown(e)
    const stage = e.target.getStage()!
    pointerDownPos.current = stage.getPointerPosition()
  }, [handleMouseDown])

  const handleStageClick = useCallback(async (e: KonvaEventObject<MouseEvent>) => {
    const stage = e.target.getStage()!
    const target = e.target
    // Only trigger on stage background or plan image (not on marker pins)
    if (target !== stage && target.getClassName() !== 'Image') return
    if (!canEdit || !planImage || imageSize.width === 0) return

    // Check it wasn't a drag
    const downPos = pointerDownPos.current
    const upPos = stage.getPointerPosition()
    if (!downPos || !upPos) return
    const moved = Math.abs(upPos.x - downPos.x) + Math.abs(upPos.y - downPos.y)
    if (moved > 5) return

    // Convert stage click to image-relative fraction
    const pointerPos = upPos
    const imgX = (pointerPos.x - stagePos.x) / stageScale
    const imgY = (pointerPos.y - stagePos.y) / stageScale
    const xPct = imgX / imageSize.width
    const yPct = imgY / imageSize.height

    if (xPct < 0 || xPct > 1 || yPct < 0 || yPct > 1) return

    // Create marker (offline-safe)
    const defaultLegend = legendEntries[0] ?? null
    const data = await createMarker({
      floor_id: floor.id,
      x_pct: xPct,
      y_pct: yPct,
      comment: '',
      created_by: userId,
      legend_entry_id: defaultLegend?.id ?? null,
    })

    if (data) setActiveMarkerId(data.id)
  }, [canEdit, planImage, imageSize, stagePos, stageScale, legendEntries, floor.id, userId, createMarker])

  const activeMarker = markers.find(m => m.id === activeMarkerId) ?? null

  // Get screen position for popup
  const getMarkerScreenPos = useCallback((xPct: number, yPct: number) => {
    if (!stageRef.current || imageSize.width === 0) return null
    const canvasX = xPct * imageSize.width
    const canvasY = yPct * imageSize.height
    const transform = stageRef.current.getAbsoluteTransform()
    return transform.point({ x: canvasX, y: canvasY })
  }, [imageSize, stageRef])

  return (
    <div className="flex-1 flex flex-col relative overflow-hidden">
      {/* Legend overlay */}
      {legendEntries.length > 0 && (
        <div className="absolute bottom-4 left-4 z-10 bg-white/90 backdrop-blur-sm rounded-xl border border-gray-200 shadow-sm p-3 max-w-xs">
          <p className="text-xs font-medium text-gray-500 mb-2">Легенда</p>
          <ul className="space-y-1">
            {legendEntries.map(entry => (
              <li key={entry.id} className="flex items-center gap-2">
                <span
                  className="w-3 h-3 rounded-full shrink-0"
                  style={{ backgroundColor: entry.color }}
                />
                <span className="text-xs text-gray-700">{entry.label}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {canEdit && (
        <div className="absolute top-4 right-4 z-10 bg-white/90 backdrop-blur-sm rounded-lg border border-gray-200 shadow-sm px-3 py-1.5">
          <p className="text-xs text-gray-500">Кликните на план, чтобы добавить метку</p>
        </div>
      )}

      {!floor.plan_file_path && (
        <div className="flex-1 flex items-center justify-center text-gray-400">
          <p>Планировка не загружена</p>
        </div>
      )}

      <div ref={containerRef} className="flex-1 relative">
        <Stage
          ref={stageRef}
          width={stageSize.width}
          height={stageSize.height}
          scaleX={stageScale}
          scaleY={stageScale}
          x={stagePos.x}
          y={stagePos.y}
          onWheel={handleWheel}
          onMouseDown={handleStageMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onClick={handleStageClick}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          style={{ cursor: isPanning ? 'grabbing' : canEdit ? 'crosshair' : 'grab' }}
        >
          <Layer>
            {planImage && imageStatus === 'loaded' && (
              <KonvaImage
                image={planImage}
                width={imageSize.width}
                height={imageSize.height}
              />
            )}
          </Layer>
          <MarkerLayer
            markers={markers}
            imageWidth={imageSize.width}
            imageHeight={imageSize.height}
            activeMarkerId={activeMarkerId}
            onMarkerClick={setActiveMarkerId}
            onMarkerDragEnd={async (markerId, newXPct, newYPct) => {
              await updateMarkerPosition(markerId, newXPct, newYPct)
            }}
            canEdit={canEdit}
          />
        </Stage>

        {activeMarker && (
          <MarkerPopup
            marker={activeMarker}
            legendEntries={legendEntries}
            screenPos={getMarkerScreenPos(activeMarker.x_pct, activeMarker.y_pct)}
            containerRef={containerRef}
            onClose={() => setActiveMarkerId(null)}
            onUpdate={(updated) => setMarkers(prev => prev.map(m => m.id === updated.id ? updated : m))}
            onDelete={async (markerId) => {
              await deleteMarker(markerId)
              setActiveMarkerId(null)
            }}
            canEdit={canEdit}
            floorId={floor.id}
          />
        )}
      </div>
    </div>
  )
}
