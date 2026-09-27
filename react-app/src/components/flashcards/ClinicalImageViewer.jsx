import React, { useEffect, useRef, useState } from 'react'
import { AlertCircle, ChevronLeft, ChevronRight, Loader2, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react'

const MIN_ZOOM = 1
const MAX_ZOOM = 4

export default function ClinicalImageViewer({ images, activeIndex, onActiveIndexChange, onImageReady }) {
  const frameRef = useRef(null)
  const imageRef = useRef(null)
  const pointersRef = useRef(new Map())
  const gestureRef = useRef(null)
  const lastTapRef = useRef(null)
  const viewRef = useRef({ scale: 1, x: 0, y: 0 })
  const [view, setView] = useState(viewRef.current)
  const [status, setStatus] = useState('loading')
  const [aspectRatio, setAspectRatio] = useState(4 / 3)
  const url = images[activeIndex]

  const setBoundedView = (next) => {
    const frame = frameRef.current?.getBoundingClientRect()
    const image = imageRef.current
    const scale = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, next.scale))
    if (!frame || !image?.naturalWidth || scale === 1) {
      viewRef.current = { scale, x: 0, y: 0 }
    } else {
      const fit = Math.min(frame.width / image.naturalWidth, frame.height / image.naturalHeight)
      const maxX = Math.max(0, (image.naturalWidth * fit * scale - frame.width) / 2)
      const maxY = Math.max(0, (image.naturalHeight * fit * scale - frame.height) / 2)
      viewRef.current = {
        scale,
        x: Math.max(-maxX, Math.min(maxX, next.x)),
        y: Math.max(-maxY, Math.min(maxY, next.y))
      }
    }
    setView(viewRef.current)
  }

  const zoomAt = (clientX, clientY, targetScale) => {
    const frame = frameRef.current?.getBoundingClientRect()
    if (!frame) return
    const before = viewRef.current
    const scale = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, targetScale))
    const ratio = scale / before.scale
    const anchorX = clientX - frame.left - frame.width / 2
    const anchorY = clientY - frame.top - frame.height / 2
    setBoundedView({
      scale,
      x: anchorX - (anchorX - before.x) * ratio,
      y: anchorY - (anchorY - before.y) * ratio
    })
  }

  const zoomFromCenter = (scale) => {
    const frame = frameRef.current?.getBoundingClientRect()
    if (frame) zoomAt(frame.left + frame.width / 2, frame.top + frame.height / 2, scale)
  }

  useEffect(() => {
    const frame = frameRef.current
    if (!frame) return undefined
    const handleWheel = (event) => {
      if (!event.ctrlKey && !event.metaKey) return
      event.preventDefault()
      zoomAt(event.clientX, event.clientY, viewRef.current.scale * (event.deltaY > 0 ? 0.88 : 1.12))
    }
    frame.addEventListener('wheel', handleWheel, { passive: false })
    return () => frame.removeEventListener('wheel', handleWheel)
  }, [])

  useEffect(() => {
    pointersRef.current.clear()
    gestureRef.current = null
    viewRef.current = { scale: 1, x: 0, y: 0 }
    setView(viewRef.current)
    setStatus(url ? 'loading' : 'error')
    setAspectRatio(4 / 3)
  }, [url])

  const onPointerDown = (event) => {
    if (event.target.closest('button')) return
    if (event.pointerType === 'mouse' || viewRef.current.scale > 1) {
      event.currentTarget.setPointerCapture(event.pointerId)
    }
    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    if (pointersRef.current.size === 1) {
      gestureRef.current = { x: event.clientX, y: event.clientY, time: Date.now() }
    } else {
      gestureRef.current = null
    }
  }

  const onPointerMove = (event) => {
    const pointers = pointersRef.current
    if (!pointers.has(event.pointerId)) return
    const previous = new Map(pointers)
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })

    if (pointers.size === 2) {
      const [oldA, oldB] = [...previous.values()]
      const [newA, newB] = [...pointers.values()]
      const oldDistance = Math.hypot(oldA.x - oldB.x, oldA.y - oldB.y)
      const newDistance = Math.hypot(newA.x - newB.x, newA.y - newB.y)
      if (!oldDistance) return
      const frame = frameRef.current?.getBoundingClientRect()
      if (!frame) return
      const oldMidX = (oldA.x + oldB.x) / 2 - frame.left - frame.width / 2
      const oldMidY = (oldA.y + oldB.y) / 2 - frame.top - frame.height / 2
      const newMidX = (newA.x + newB.x) / 2 - frame.left - frame.width / 2
      const newMidY = (newA.y + newB.y) / 2 - frame.top - frame.height / 2
      const before = viewRef.current
      const scale = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, before.scale * newDistance / oldDistance))
      const ratio = scale / before.scale
      setBoundedView({
        scale,
        x: newMidX - (oldMidX - before.x) * ratio,
        y: newMidY - (oldMidY - before.y) * ratio
      })
    } else if (viewRef.current.scale > 1) {
      const old = previous.get(event.pointerId)
      const before = viewRef.current
      setBoundedView({ scale: before.scale, x: before.x + event.clientX - old.x, y: before.y + event.clientY - old.y })
    }
  }

  const onPointerUp = (event) => {
    if (!pointersRef.current.has(event.pointerId)) return
    pointersRef.current.delete(event.pointerId)
    const gesture = gestureRef.current
    gestureRef.current = null
    if (!gesture || pointersRef.current.size) return
    const dx = event.clientX - gesture.x
    const dy = event.clientY - gesture.y
    if (viewRef.current.scale === 1 && Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.3 && images.length > 1) {
      onActiveIndexChange((activeIndex + (dx < 0 ? 1 : images.length - 1)) % images.length)
      lastTapRef.current = null
      return
    }
    if (Math.hypot(dx, dy) > 16 || Date.now() - gesture.time > 300) return
    const lastTap = lastTapRef.current
    if (lastTap && Date.now() - lastTap.time < 320 && Math.hypot(event.clientX - lastTap.x, event.clientY - lastTap.y) < 32) {
      zoomAt(event.clientX, event.clientY, viewRef.current.scale > 1 ? 1 : 2.5)
      lastTapRef.current = null
    } else {
      lastTapRef.current = { time: Date.now(), x: event.clientX, y: event.clientY }
    }
  }

  const changeView = (direction) => onActiveIndexChange((activeIndex + direction + images.length) % images.length)

  return (
    <div
      ref={frameRef}
      className="clinical-viewer"
      style={{ aspectRatio, touchAction: view.scale > 1 ? 'none' : 'pan-y' }}
      tabIndex={0}
      role="group"
      aria-label={`Clinical image view ${activeIndex + 1} of ${images.length}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => { pointersRef.current.clear(); gestureRef.current = null }}
      onKeyDown={(event) => {
        if (event.key === 'ArrowRight' && images.length > 1) changeView(1)
        if (event.key === 'ArrowLeft' && images.length > 1) changeView(-1)
      }}
    >
      {url && (
        <img
          key={url}
          ref={imageRef}
          src={url}
          alt={`Clinical photograph, view ${activeIndex + 1}`}
          draggable="false"
          fetchPriority="high"
          className="clinical-viewer__image"
          style={{ transform: `translate3d(${view.x}px, ${view.y}px, 0) scale(${view.scale})` }}
          onLoad={(event) => {
            const image = event.currentTarget
            setAspectRatio(Math.max(0.72, Math.min(1.8, image.naturalWidth / image.naturalHeight)))
            setStatus('loaded')
            onImageReady?.()
          }}
          onError={() => setStatus('error')}
        />
      )}
      {status !== 'loaded' && (
        <div className="clinical-viewer__status">
          {status === 'loading' ? <Loader2 className="animate-spin" size={26} /> : <AlertCircle size={26} />}
          <span>{status === 'loading' ? 'Loading image...' : 'Image unavailable. Try another view.'}</span>
        </div>
      )}
      {images.length > 1 && (
        <div className="clinical-viewer__arrows">
          <button type="button" aria-label="Previous view" onClick={() => changeView(-1)}><ChevronLeft size={25} /></button>
          <button type="button" aria-label="Next view" onClick={() => changeView(1)}><ChevronRight size={25} /></button>
        </div>
      )}
      <div className="clinical-viewer__toolbar">
        <span className="clinical-viewer__badge">View {images.length ? activeIndex + 1 : 0}/{images.length}</span>
        <div className="clinical-viewer__tools">
          <button type="button" aria-label="Zoom out" onClick={() => zoomFromCenter(viewRef.current.scale - 0.5)}><ZoomOut size={20} /></button>
          <button type="button" aria-label="Zoom in" onClick={() => zoomFromCenter(viewRef.current.scale + 0.5)}><ZoomIn size={20} /></button>
          <button type="button" aria-label="Reset zoom" onClick={() => setBoundedView({ scale: 1, x: 0, y: 0 })}><RotateCcw size={19} /></button>
        </div>
      </div>
    </div>
  )
}
