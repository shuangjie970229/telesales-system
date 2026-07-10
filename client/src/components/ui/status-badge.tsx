import { Badge } from './badge'
import { cn } from '@/lib/utils'
import {
  CUSTOMER_STATUS_LABELS,
  FOLLOWUP_STATUS_LABELS,
  type CustomerStatus,
  type FollowUpStatus,
} from '@/lib/types'
import type { AccountRole } from '@/lib/auth'
import { ROLE_LABELS } from '@/lib/auth'

/**
 * 沟通状态 → 彩色 Tailwind 类名映射
 */
const CUSTOMER_STATUS_CLASS: Record<CustomerStatus, string> = {
  pending: 'bg-stone-100 text-stone-600 border-stone-200',
  connected_interested: 'bg-green-100 text-green-700 border-green-200',
  connected_not_interested: 'bg-orange-100 text-orange-700 border-orange-200',
  no_answer: 'bg-blue-100 text-blue-700 border-blue-200',
  invalid_number: 'bg-red-100 text-red-700 border-red-200',
  rejected: 'bg-red-100 text-red-700 border-red-200',
}

export function CustomerStatusBadge({ status }: { status: CustomerStatus }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium',
        CUSTOMER_STATUS_CLASS[status],
      )}
    >
      {CUSTOMER_STATUS_LABELS[status]}
    </span>
  )
}

/**
 * 跟进状态 → 彩色 Tailwind 类名映射
 * - pending（待跟进）：灰色
 * - following（跟进中）：蓝色
 * - deal（已成交）：绿色 + 💰 图标
 * - lost（已流失）：红色
 */
const FOLLOWUP_STATUS_CLASS: Record<FollowUpStatus, string> = {
  pending: 'bg-stone-100 text-stone-600 border-stone-200',
  following: 'bg-blue-100 text-blue-700 border-blue-200',
  seeded: 'bg-purple-100 text-purple-700 border-purple-200',
  deal: 'bg-green-100 text-green-700 border-green-200',
  lost: 'bg-red-100 text-red-700 border-red-200',
}

export function FollowUpStatusBadge({ status }: { status: FollowUpStatus }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium',
        FOLLOWUP_STATUS_CLASS[status],
      )}
    >
      {status === 'deal' && <span className="leading-none">💰</span>}
      {status === 'seeded' && <span className="leading-none">🌱</span>}
      {FOLLOWUP_STATUS_LABELS[status]}
    </span>
  )
}

/**
 * 通用状态标签（用于线索等场景）
 * - pending / orange：橙色（待处理）
 * - assigned / green：绿色（已转化）
 */
export function LeadStatusBadge({ status }: { status: 'pending' | 'assigned' }) {
  if (status === 'pending') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-orange-200 bg-orange-100 px-2.5 py-0.5 text-xs font-medium text-orange-700">
        待处理
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-green-200 bg-green-100 px-2.5 py-0.5 text-xs font-medium text-green-700">
      已转化
    </span>
  )
}

const ROLE_BADGE_CLASS: Record<AccountRole, string> = {
  telesales: 'bg-indigo-100 text-indigo-700 border-indigo-200',
  guide: 'bg-teal-100 text-teal-700 border-teal-200',
  admin: 'bg-amber-100 text-amber-700 border-amber-200',
  traffic: 'bg-fuchsia-100 text-fuchsia-700 border-fuchsia-200',
}

export function RoleBadge({
  role,
  className,
}: {
  role: AccountRole
  className?: string
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium',
        ROLE_BADGE_CLASS[role],
        className,
      )}
    >
      {ROLE_LABELS[role]}
    </span>
  )
}

export { Badge }
