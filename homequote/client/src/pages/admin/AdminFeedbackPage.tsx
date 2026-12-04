import { useCallback, useEffect, useMemo, useState } from 'react'
import { MessageSquareReply, RefreshCw } from 'lucide-react'
import { api, errorMessage } from '@/lib/api'
import { useToast } from '@/lib/toast'
import { fmtDateTime } from '@/lib/format'
import {
  Badge,
  Button,
  Empty,
  Field,
  Loading,
  Modal,
  PageHeader,
  Select,
  TableWrap,
  Textarea,
} from '@/components/ui'
import type { FeedbackItem } from '@/types'

const TYPE_FILTER_OPTIONS = [
  { value: '', label: '全部类型' },
  { value: '问题反馈', label: '问题反馈' },
  { value: '功能建议', label: '功能建议' },
  { value: '体验吐槽', label: '体验吐槽' },
]

const STATUS_FILTER_OPTIONS = [
  { value: '', label: '全部状态' },
  { value: '待处理', label: '待处理' },
  { value: '已处理', label: '已处理' },
]

const STATUS_OPTIONS = [
  { value: '已处理', label: '已处理' },
  { value: '待处理', label: '待处理' },
]

export default function AdminFeedbackPage() {
  const toast = useToast()

  const [items, setItems] = useState<FeedbackItem[]>([])
  const [loading, setLoading] = useState(true)
  const [typeFilter, setTypeFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')

  const [target, setTarget] = useState<FeedbackItem | null>(null)
  const [reply, setReply] = useState('')
  const [status, setStatus] = useState('已处理')
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await api.get<{ items: FeedbackItem[] }>('/api/admin/feedback')
      setItems(res.items)
    } catch (err) {
      toast.err(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [toast])

  useEffect(() => {
    void load()
  }, [load])

  const filtered = useMemo(
    () =>
      items.filter((f) => {
        if (typeFilter && f.type !== typeFilter) return false
        if (statusFilter && f.status !== statusFilter) return false
        return true
      }),
    [items, typeFilter, statusFilter],
  )

  const openHandle = (item: FeedbackItem) => {
    setTarget(item)
    setReply(item.reply || '')
    setStatus('已处理')
  }

  const submit = async () => {
    if (!target) return
    if (status === '已处理' && !reply.trim()) {
      toast.err('请填写回复内容')
      return
    }
    setSaving(true)
    try {
      await api.patch(`/api/admin/feedback/${target.id}`, { status, reply: reply.trim() })
      toast.ok(status === '已处理' ? '已回复并标记为已处理' : '已改回待处理')
      setTarget(null)
      await load()
    } catch (err) {
      toast.err(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="FEEDBACK"
        title="意见反馈"
        desc="查看租户提交的问题与建议，填写回复并把反馈标记为已处理。"
        actions={
          <Button size="sm" onClick={() => void load()} loading={loading}>
            <RefreshCw className="w-3.5 h-3.5" />
            刷新
          </Button>
        }
      />

      <div className="flex flex-wrap items-end gap-3 mb-3">
        <div className="w-40">
          <Field label="类型">
            <Select
              small
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              options={TYPE_FILTER_OPTIONS}
              aria-label="类型筛选"
            />
          </Field>
        </div>
        <div className="w-40">
          <Field label="状态">
            <Select
              small
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              options={STATUS_FILTER_OPTIONS}
              aria-label="状态筛选"
            />
          </Field>
        </div>
        <div className="text-[12px] text-ink3 pb-2 num">
          共 {filtered.length} / {items.length} 条
        </div>
      </div>

      {loading && !items.length ? (
        <Loading text="正在加载反馈" />
      ) : !items.length ? (
        <Empty title="还没有反馈" desc="租户在主系统提交的意见反馈会汇总到这里，等待回复与处理。" />
      ) : !filtered.length ? (
        <Empty
          title="没有符合条件的反馈"
          desc="可切换类型或状态筛选查看其他反馈。"
          action={
            <Button
              onClick={() => {
                setTypeFilter('')
                setStatusFilter('')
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
                <th>类型</th>
                <th>租户</th>
                <th>账号</th>
                <th>内容</th>
                <th>联系方式</th>
                <th>状态</th>
                <th>提交时间</th>
                <th>回复</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((f) => (
                <tr key={f.id}>
                  <td className="text-ink2 whitespace-nowrap">{f.type || '—'}</td>
                  <td className="text-ink2 whitespace-nowrap">{f.tenantName || '平台'}</td>
                  <td className="num text-ink2 whitespace-nowrap">{f.username || '—'}</td>
                  <td className="text-ink max-w-[320px]">
                    <div className="line-clamp-2" title={f.content}>
                      {f.content}
                    </div>
                  </td>
                  <td className="text-ink2 whitespace-nowrap">{f.contact || '—'}</td>
                  <td className="whitespace-nowrap">
                    <Badge tone={f.status === '已处理' ? 'ok' : 'warn'}>{f.status || '待处理'}</Badge>
                  </td>
                  <td className="num text-ink2 whitespace-nowrap">{fmtDateTime(f.createdAt)}</td>
                  <td className="text-ink2 max-w-[240px]">
                    {f.reply ? (
                      <div className="line-clamp-2" title={f.reply}>
                        {f.reply}
                      </div>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="whitespace-nowrap">
                    <Button size="sm" onClick={() => openHandle(f)}>
                      <MessageSquareReply className="w-3.5 h-3.5" />
                      {f.status === '已处理' ? '修改回复' : '处理'}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      )}

      <Modal
        open={!!target}
        title={target ? `处理反馈 · ${target.username || '匿名'}` : '处理反馈'}
        onClose={() => setTarget(null)}
        width="max-w-lg"
        footer={
          <>
            <Button onClick={() => setTarget(null)}>取消</Button>
            <Button variant="primary" loading={saving} onClick={() => void submit()}>
              保存
            </Button>
          </>
        }
      >
        {target && (
          <div className="space-y-3">
            <div className="border border-line bg-surface2 px-3 py-2">
              <div className="text-[12px] text-ink3">
                {target.type || '问题反馈'} · {target.tenantName || '平台'} · {fmtDateTime(target.createdAt)}
              </div>
              <div className="text-[13px] text-ink mt-1 whitespace-pre-wrap leading-relaxed">{target.content}</div>
              {target.contact && <div className="text-[12px] text-ink3 mt-1">联系方式：{target.contact}</div>}
            </div>
            <Field label="状态">
              <Select value={status} onChange={(e) => setStatus(e.target.value)} options={STATUS_OPTIONS} />
            </Field>
            <Field label="回复" required={status === '已处理'} hint="回复内容会记录在该条反馈下">
              <Textarea
                rows={4}
                value={reply}
                onChange={(e) => setReply(e.target.value)}
                placeholder="请填写处理结果或答复"
              />
            </Field>
          </div>
        )}
      </Modal>
    </div>
  )
}
