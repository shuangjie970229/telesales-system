import * as React from 'react'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface PhotoItem {
  name?: string
  url: string
}

export interface PhotoGalleryProps {
  photos: PhotoItem[]
  /** 缩略图尺寸（px），默认 80 */
  size?: number
  className?: string
}

/**
 * 照片展示组件，用于在跟进记录中显示上传的照片
 * - 缩略图网格形式（每张默认 80x80，圆角）
 * - 点击放大查看（灯箱 fixed overlay）
 * - 空数组时不渲染
 * - 图片 src 使用 url 字段
 */
export function PhotoGallery({ photos, size = 80, className }: PhotoGalleryProps) {
  const [activeIndex, setActiveIndex] = React.useState<number | null>(null)

  if (!photos || photos.length === 0) return null

  const open = activeIndex !== null
  const current = activeIndex !== null ? photos[activeIndex] : null

  const goPrev = (e: React.MouseEvent) => {
    e.stopPropagation()
    if (activeIndex === null) return
    setActiveIndex((activeIndex - 1 + photos.length) % photos.length)
  }

  const goNext = (e: React.MouseEvent) => {
    e.stopPropagation()
    if (activeIndex === null) return
    setActiveIndex((activeIndex + 1) % photos.length)
  }

  // 键盘左右切换 / Esc 关闭
  React.useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveIndex(null)
      else if (e.key === 'ArrowLeft' && activeIndex !== null) {
        setActiveIndex((activeIndex - 1 + photos.length) % photos.length)
      } else if (e.key === 'ArrowRight' && activeIndex !== null) {
        setActiveIndex((activeIndex + 1) % photos.length)
      }
    }
    window.addEventListener('keydown', onKey)
    // 锁定滚动
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
    }
  }, [open, activeIndex, photos.length])

  return (
    <>
      <div className={cn('flex flex-wrap gap-2', className)}>
        {photos.map((p, idx) => (
          <button
            type="button"
            key={idx}
            onClick={() => setActiveIndex(idx)}
            className="group relative overflow-hidden rounded-lg border border-border bg-secondary transition-transform hover:scale-[1.03] hover:shadow-md focus:outline-none focus:ring-2 focus:ring-ring"
            style={{ width: size, height: size }}
            title={p.name || `图片 ${idx + 1}`}
          >
            <img
              src={p.url}
              alt={p.name || `图片 ${idx + 1}`}
              className="h-full w-full object-cover"
              loading="lazy"
            />
          </button>
        ))}
      </div>

      {open && current && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm animate-in fade-in-0"
          onClick={() => setActiveIndex(null)}
        >
          {/* 关闭按钮 */}
          <button
            type="button"
            onClick={() => setActiveIndex(null)}
            className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20"
            aria-label="关闭"
          >
            <X className="h-5 w-5" />
          </button>

          {/* 上一张 */}
          {photos.length > 1 && (
            <button
              type="button"
              onClick={goPrev}
              className="absolute left-4 flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20"
              aria-label="上一张"
            >
              <ChevronLeft className="h-6 w-6" />
            </button>
          )}

          {/* 图片 */}
          <div className="flex max-h-full max-w-5xl flex-col items-center" onClick={(e) => e.stopPropagation()}>
            <img
              src={current.url}
              alt={current.name || ''}
              className="max-h-[80vh] max-w-full rounded-lg object-contain shadow-2xl"
            />
            <div className="mt-3 flex items-center gap-3 text-white">
              {current.name && (
                <span className="text-sm text-white/80">{current.name}</span>
              )}
              <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-xs text-white/80">
                {(activeIndex ?? 0) + 1} / {photos.length}
              </span>
            </div>
          </div>

          {/* 下一张 */}
          {photos.length > 1 && (
            <button
              type="button"
              onClick={goNext}
              className="absolute right-4 flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20"
              aria-label="下一张"
            >
              <ChevronRight className="h-6 w-6" />
            </button>
          )}
        </div>
      )}
    </>
  )
}
