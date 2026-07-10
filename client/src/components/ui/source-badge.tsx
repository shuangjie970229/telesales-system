import * as React from 'react'
import { cn } from '@/lib/utils'

/**
 * 渠道来源 → 图标 + 柔和背景色 映射
 * 使用浅色背景 + 深色文字的柔和风格，避免过于鲜艳
 */
interface SourceStyle {
  icon: string
  className: string
  label?: string
}

const SOURCE_STYLES: Record<string, SourceStyle> = {
  抖音: { icon: '🎵', className: 'bg-gray-100 text-gray-700 border border-gray-200' },
  小红书: { icon: '📕', className: 'bg-rose-50 text-rose-600 border border-rose-200' },
  百度推广: { icon: '🔍', className: 'bg-blue-50 text-blue-600 border border-blue-200' },
  朋友推荐: { icon: '👥', className: 'bg-green-50 text-green-600 border border-green-200' },
  电销: { icon: '📞', className: 'bg-indigo-50 text-indigo-600 border border-indigo-200' },
}

const DEFAULT_SOURCE_STYLE: SourceStyle = {
  icon: '🏷️',
  className: 'bg-stone-50 text-stone-600 border border-stone-200',
}

function resolveSourceStyle(source?: string | null): SourceStyle {
  if (!source) return DEFAULT_SOURCE_STYLE
  // 精确匹配
  if (SOURCE_STYLES[source]) return SOURCE_STYLES[source]
  // 模糊匹配（包含关键字）
  const lower = source.toLowerCase()
  if (source.includes('抖音') || lower.includes('douyin') || lower.includes('tiktok')) {
    return SOURCE_STYLES['抖音']
  }
  if (source.includes('小红书') || lower.includes('redbook') || lower.includes('xhs')) {
    return SOURCE_STYLES['小红书']
  }
  if (source.includes('百度') || lower.includes('baidu')) {
    return SOURCE_STYLES['百度推广']
  }
  if (source.includes('朋友') || source.includes('推荐') || source.includes('口碑')) {
    return SOURCE_STYLES['朋友推荐']
  }
  if (source.includes('电销') || source.includes('电话')) {
    return SOURCE_STYLES['电销']
  }
  return { ...DEFAULT_SOURCE_STYLE, label: source }
}

export interface SourceBadgeProps {
  source?: string | null
  /** 是否显示文字（默认显示） */
  showText?: boolean
  className?: string
}

/**
 * 渠道来源标签：左侧图标 + 右侧文字，柔和浅色风格
 */
export function SourceBadge({ source, showText = true, className }: SourceBadgeProps) {
  if (!source) {
    return (
      <span
        className={cn(
          'inline-flex items-center gap-1 rounded-md bg-stone-50 px-2 py-0.5 text-xs font-medium text-stone-400 border border-stone-200',
          className,
        )}
      >
        <span>—</span>
        {showText && <span>未知</span>}
      </span>
    )
  }
  const style = resolveSourceStyle(source)
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium',
        style.className,
        className,
      )}
      title={source}
    >
      <span className="leading-none">{style.icon}</span>
      {showText && <span className="leading-none">{style.label || source}</span>}
    </span>
  )
}
