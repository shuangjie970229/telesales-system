import * as React from 'react'
import { ChevronLeft, ChevronRight, MoreHorizontal } from 'lucide-react'
import { Button } from './button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './select'
import { getPaginationItems } from '@/lib/utils'

interface PaginationProps {
  page: number
  pageSize: number
  total: number
  totalPages: number
  pageSizeOptions?: number[]
  onPageChange: (page: number) => void
  onPageSizeChange?: (size: number) => void
  showPageSize?: boolean
  showEllipsis?: boolean
}

export function Pagination({
  page,
  pageSize,
  total,
  totalPages,
  pageSizeOptions = [10, 15, 20, 50, 100],
  onPageChange,
  onPageSizeChange,
  showPageSize = true,
  showEllipsis = true,
}: PaginationProps) {
  const [jumpValue, setJumpValue] = React.useState('')
  const safeTotal = Math.max(1, totalPages)
  const items = showEllipsis ? getPaginationItems(page, safeTotal) : Array.from({ length: safeTotal }, (_, i) => i + 1)
  const start = total === 0 ? 0 : (page - 1) * pageSize + 1
  const end = Math.min(page * pageSize, total)

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-center gap-3 text-sm text-muted-foreground">
        {showPageSize && onPageSizeChange && (
          <div className="flex items-center gap-2">
            <span>每页</span>
            <Select
              value={String(pageSize)}
              onValueChange={(v) => onPageSizeChange(Number(v))}
            >
              <SelectTrigger className="h-8 w-[80px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {pageSizeOptions.map((s) => (
                  <SelectItem key={s} value={String(s)}>
                    {s}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <span>条</span>
          </div>
        )}
        <span>
          共 {total} 条，显示 {start}-{end}
        </span>
      </div>
      <div className="flex items-center gap-1.5">
        <Button
          variant="outline"
          size="sm"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          <ChevronLeft className="h-4 w-4" />
          上一页
        </Button>
        <div className="flex items-center gap-1">
          {items.map((it, idx) =>
            it === '...' ? (
              <span key={`e-${idx}`} className="px-2 text-muted-foreground">
                <MoreHorizontal className="h-4 w-4" />
              </span>
            ) : (
              <Button
                key={it}
                variant={it === page ? 'default' : 'outline'}
                size="icon"
                className="h-8 w-8"
                onClick={() => onPageChange(it as number)}
              >
                {it}
              </Button>
            ),
          )}
        </div>
        <Button
          variant="outline"
          size="sm"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
        >
          下一页
          <ChevronRight className="h-4 w-4" />
        </Button>
        {totalPages > 1 && (
          <div className="ml-2 flex items-center gap-1 text-sm text-muted-foreground">
            <span>跳转</span>
            <input
              type="number"
              value={jumpValue}
              onChange={(e) => setJumpValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  const n = Number(jumpValue)
                  if (n >= 1 && n <= totalPages) onPageChange(n)
                  setJumpValue('')
                }
              }}
              className="h-8 w-16 rounded-lg border border-input bg-card px-2 text-center text-sm outline-none focus:ring-2 focus:ring-ring"
              placeholder={String(page)}
            />
            <span>页</span>
          </div>
        )}
      </div>
    </div>
  )
}
