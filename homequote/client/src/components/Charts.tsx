import { money as fmtMoney } from '@/lib/format'

export interface BarItem {
  label: string
  value: number
  hint?: string
}

export function BarList({
  items,
  format = (v: number) => fmtMoney(v, 0),
  emptyText = '暂无数据',
  color = '#8C6A43',
}: {
  items: BarItem[]
  format?: (value: number) => string
  emptyText?: string
  color?: string
}) {
  if (!items.length) {
    return <div className="py-8 text-center text-[12px] text-ink3">{emptyText}</div>
  }
  const max = Math.max(...items.map((i) => Math.abs(i.value)), 1)
  return (
    <div className="space-y-2.5">
      {items.map((item) => {
        const width = Math.max(2, Math.round((Math.abs(item.value) / max) * 100))
        return (
          <div key={item.label}>
            <div className="flex items-baseline justify-between gap-3 text-[12px]">
              <span className="text-ink2 truncate">{item.label}</span>
              <span className="money text-ink shrink-0">{format(item.value)}</span>
            </div>
            <div className="h-2 bg-[#EFEBE4] mt-1">
              <div className="h-full" style={{ width: `${width}%`, background: color }} />
            </div>
            {item.hint && <div className="text-[11px] text-ink3 mt-0.5">{item.hint}</div>}
          </div>
        )
      })}
    </div>
  )
}

const PALETTE = ['#8C6A43', '#1E2A33', '#B9A58C', '#5E554A', '#C8BBA8', '#2F6B54', '#9A5B32']

export function Donut({
  items,
  size = 148,
  format = (v: number) => fmtMoney(v, 0),
}: {
  items: BarItem[]
  size?: number
  format?: (value: number) => string
}) {
  const total = items.reduce((s, i) => s + Math.max(0, i.value), 0)
  if (!total) {
    return <div className="py-8 text-center text-[12px] text-ink3">暂无数据</div>
  }
  const stroke = 22
  const radius = (size - stroke) / 2
  const circumference = 2 * Math.PI * radius
  let offset = 0
  return (
    <div className="flex flex-wrap items-center gap-6">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label="成本构成">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="#EFEBE4" strokeWidth={stroke} />
        {items.map((item, idx) => {
          const value = Math.max(0, item.value)
          if (!value) return null
          const length = (value / total) * circumference
          const dash = `${length} ${circumference - length}`
          const el = (
            <circle
              key={item.label}
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke={PALETTE[idx % PALETTE.length]}
              strokeWidth={stroke}
              strokeDasharray={dash}
              strokeDashoffset={-offset}
              transform={`rotate(-90 ${size / 2} ${size / 2})`}
            />
          )
          offset += length
          return el
        })}
        <text x="50%" y="50%" textAnchor="middle" dominantBaseline="middle" className="fill-ink" fontSize="13">
          {format(total)}
        </text>
      </svg>
      <div className="flex-1 min-w-[160px] space-y-1.5">
        {items.map((item, idx) => (
          <div key={item.label} className="flex items-center justify-between gap-3 text-[12px]">
            <span className="flex items-center gap-2 text-ink2 truncate">
              <span className="w-2.5 h-2.5 shrink-0" style={{ background: PALETTE[idx % PALETTE.length] }} />
              {item.label}
            </span>
            <span className="money text-ink shrink-0">{format(item.value)}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

export function ActivityBars({
  items,
  height = 96,
}: {
  items: Array<{ day: string; count: number }>
  height?: number
}) {
  if (!items.length) return <div className="py-8 text-center text-[12px] text-ink3">暂无数据</div>
  const max = Math.max(...items.map((i) => i.count), 1)
  return (
    <div>
      <div className="flex items-end gap-1" style={{ height }}>
        {items.map((item) => {
          const h = Math.max(2, Math.round((item.count / max) * (height - 20)))
          return (
            <div key={item.day} className="flex-1 flex flex-col items-center justify-end gap-1" title={`${item.day}：${item.count} 次操作`}>
              <div className="w-full bg-[#D8C7AE]" style={{ height: h }} />
            </div>
          )
        })}
      </div>
      <div className="flex items-center justify-between text-[11px] text-ink3 mt-1.5 num">
        <span>{items[0]?.day.slice(5)}</span>
        <span>{items[items.length - 1]?.day.slice(5)}</span>
      </div>
    </div>
  )
}
