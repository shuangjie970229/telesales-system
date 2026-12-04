import { useCallback, useEffect, useMemo, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { api, errorMessage, qs } from '@/lib/api'
import { useToast } from '@/lib/toast'
import { fmtDateTime } from '@/lib/format'
import { Button, Empty, Field, Input, Loading, PageHeader, Select, TableWrap } from '@/components/ui'
import type { AuditItem } from '@/types'

const LIMIT_OPTIONS = [
  { value: '60', label: '最近 60 条' },
  { value: '120', label: '最近 120 条' },
  { value: '200', label: '最近 200 条' },
]

export default function AdminAuditPage() {
  const toast = useToast()

  const [items, setItems] = useState<AuditItem[]>([])
  const [loading, setLoading] = useState(true)
  const [limit, setLimit] = useState('60')
  const [action, setAction] = useState('')
  const [operator, setOperator] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await api.get<{ items: AuditItem[] }>(`/api/admin/audit${qs({ limit })}`)
      setItems(res.items)
    } catch (err) {
      toast.err(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [limit, toast])

  useEffect(() => {
    void load()
  }, [load])

  const filtered = useMemo(() => {
    const actionKey = action.trim().toLowerCase()
    const operatorKey = operator.trim().toLowerCase()
    return items.filter((a) => {
      if (actionKey && !String(a.action || '').toLowerCase().includes(actionKey)) return false
      if (operatorKey && !String(a.username || '').toLowerCase().includes(operatorKey)) return false
      return true
    })
  }, [items, action, operator])

  return (
    <div>
      <PageHeader
        eyebrow="AUDIT"
        title="操作审计"
        desc="记录平台与租户的关键写操作，便于追溯变更来源与时间。"
        actions={
          <>
            <Select
              small
              className="w-36"
              value={limit}
              onChange={(e) => setLimit(e.target.value)}
              options={LIMIT_OPTIONS}
              aria-label="加载条数"
            />
            <Button size="sm" onClick={() => void load()} loading={loading}>
              <RefreshCw className="w-3.5 h-3.5" />
              刷新
            </Button>
          </>
        }
      />

      <div className="flex flex-wrap items-end gap-3 mb-3">
        <div className="w-full sm:w-56">
          <Field label="动作关键字">
            <Input
              small
              value={action}
              onChange={(e) => setAction(e.target.value)}
              placeholder="如：tenant / code / login"
              aria-label="按动作搜索"
            />
          </Field>
        </div>
        <div className="w-full sm:w-56">
          <Field label="操作人">
            <Input
              small
              value={operator}
              onChange={(e) => setOperator(e.target.value)}
              placeholder="账号名"
              aria-label="按操作人搜索"
            />
          </Field>
        </div>
        <div className="text-[12px] text-ink3 pb-2 num">
          共 {filtered.length} / {items.length} 条
        </div>
      </div>

      {loading && !items.length ? (
        <Loading text="正在加载审计记录" />
      ) : !items.length ? (
        <Empty title="还没有操作记录" desc="开通租户、生成码、修改设置等写操作都会自动留痕。" />
      ) : !filtered.length ? (
        <Empty
          title="没有符合条件的记录"
          desc="可清空动作关键字与操作人，或加载更多条数。"
          action={
            <Button
              onClick={() => {
                setAction('')
                setOperator('')
              }}
            >
              清空筛选
            </Button>
          }
        />
      ) : (
        <TableWrap>
          <table className="table">
            <thead>
              <tr>
                <th>时间</th>
                <th>操作人</th>
                <th>租户</th>
                <th>动作</th>
                <th>目标</th>
                <th>摘要</th>
                <th>IP</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((a) => (
                <tr key={a.id}>
                  <td className="num text-ink2 whitespace-nowrap">{fmtDateTime(a.at)}</td>
                  <td className="num text-ink2 whitespace-nowrap">{a.username || '—'}</td>
                  <td className="text-ink2 whitespace-nowrap">{a.tenantName || '平台'}</td>
                  <td className="num text-ink2 whitespace-nowrap">{a.action || '—'}</td>
                  <td className="text-ink2 max-w-[200px] truncate" title={a.target}>
                    {a.target || '—'}
                  </td>
                  <td className="text-ink2 max-w-[320px] truncate" title={a.summary}>
                    {a.summary || '—'}
                  </td>
                  <td className="num text-ink3 whitespace-nowrap">{a.ip || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      )}
    </div>
  )
}
