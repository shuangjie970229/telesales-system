import * as React from 'react'
import { cn } from '@/lib/utils'

export type PersonnelRole = 'guide' | 'telesales' | 'traffic'

export interface PersonnelBadgeProps {
  /** 人员姓名 */
  name?: string | null
  /** 角色：guide 导购 / telesales 电销 / traffic 流量(线索提供者) */
  role: PersonnelRole
  className?: string
}

/**
 * 人员归属标签，用于显示导购/电销人员姓名
 * - 导购：青色背景 bg-teal-100 text-teal-700，前缀"导"
 * - 电销：靛蓝背景 bg-indigo-100 text-indigo-700，前缀"电"
 * - 流量(线索提供者)：紫色背景 bg-fuchsia-100 text-fuchsia-700，前缀"流"
 * - 无分配：灰色文字"未分配"
 */
export function PersonnelBadge({ name, role, className }: PersonnelBadgeProps) {
  if (!name) {
    return (
      <span
        className={cn(
          'inline-flex items-center gap-1 rounded-md bg-stone-100 px-2 py-0.5 text-xs font-medium text-stone-400',
          className,
        )}
      >
        未分配
      </span>
    )
  }

  const config = {
    guide: { prefix: '导', text: '导购', badge: 'bg-teal-100 text-teal-700', dot: 'bg-teal-500' },
    telesales: { prefix: '电', text: '电销', badge: 'bg-indigo-100 text-indigo-700', dot: 'bg-indigo-500' },
    traffic: { prefix: '流', text: '流量', badge: 'bg-fuchsia-100 text-fuchsia-700', dot: 'bg-fuchsia-500' },
  }[role]

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium',
        config.badge,
        className,
      )}
      title={`${config.text}：${name}`}
    >
      <span
        className={cn(
          'flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-bold text-white',
          config.dot,
        )}
      >
        {config.prefix}
      </span>
      <span className="leading-none">{name}</span>
    </span>
  )
}
