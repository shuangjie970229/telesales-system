import * as React from 'react'
import {
  ClipboardList,
  Clock,
  Eye,
  FileText,
  ImagePlus,
  LayoutGrid,
  List,
  Loader2,
  MapPin,
  Phone,
  Send,
  Sparkles,
  TrendingUp,
  Trophy,
  Wand2,
  X,
} from 'lucide-react'
import { motion } from 'framer-motion'
import { toast } from 'sonner'
import { useAuth } from '@/lib/auth'
import { customersApi, accountsApi, quotationsApi, uploadFile } from '@/lib/services'
import type { CustomerFollowUp, FollowUpStatus, ICustomer, IQuotation } from '@/lib/types'
import { FOLLOWUP_STATUS_LABELS, QUOTATION_STATUS_LABELS } from '@/lib/types'
import { cn, formatCurrency, formatDateTime } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState } from '@/components/ui/empty-state'
import { FollowUpStatusBadge } from '@/components/ui/status-badge'
import { SourceBadge } from '@/components/ui/source-badge'
import { PersonnelBadge } from '@/components/ui/personnel-badge'
import { PhotoGallery } from '@/components/ui/photo-gallery'
import { Pagination } from '@/components/ui/pagination'
import { Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Checkbox } from '@/components/ui/checkbox'
import { Badge } from '@/components/ui/badge'

const FILTER_TABS: { value: FollowUpStatus | 'all'; label: string }[] = [
  { value: 'all', label: '全部' },
  { value: 'pending', label: '待跟进' },
  { value: 'following', label: '跟进中' },
  { value: 'seeded', label: '已种草' },
  { value: 'deal', label: '已成交' },
  { value: 'lost', label: '已流失' },
]

function useIsMobile() {
  const [isMobile, setIsMobile] = React.useState(false)
  React.useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768)
    check()
    window.addEventListener('resize', check)
    return () => window.removeEventListener('resize', check)
  }, [])
  return isMobile
}

function StatCard({
  label,
  value,
  active,
  onClick,
  color,
}: {
  label: string
  value: number
  active: boolean
  onClick: () => void
  color: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'rounded-2xl border bg-gradient-to-b from-card to-card/50 p-3 text-left shadow-sm transition-all hover:shadow-md hover:-translate-y-0.5 md:p-5',
        active ? 'border-primary ring-2 ring-primary/10' : 'border-border/60',
      )}
    >
      <div className="flex items-center justify-between">
        <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium md:text-[11px]">{label}</p>
        <div className={cn('h-2 w-2 rounded-full', color)} />
      </div>
      <p className="mt-1.5 text-2xl font-bold text-foreground tabular-nums md:mt-2 md:text-3xl">{value}</p>
    </button>
  )
}

function AttachmentUpload({
  attachments,
  onAdd,
  onRemove,
}: {
  attachments: { name: string; url?: string }[]
  onAdd: (files: FileList) => void
  onRemove: (idx: number) => void
}) {
  const inputRef = React.useRef<HTMLInputElement>(null)
  return (
    <div>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onAdd(e.target.files)
            e.target.value = ''
          }
        }}
      />
      <div className="flex flex-wrap gap-2">
        {attachments.map((att, idx) => (
          <div
            key={idx}
            className="group relative h-16 w-16 overflow-hidden rounded-xl border border-border bg-secondary"
          >
            {att.url ? (
              <img src={att.url} alt={att.name} className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-muted-foreground">
                <ImagePlus className="h-5 w-5" />
              </div>
            )}
            <button
              type="button"
              onClick={() => onRemove(idx)}
              className="absolute right-0 top-0 hidden h-5 w-5 items-center justify-center bg-destructive text-destructive-foreground group-hover:flex"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        ))}
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="flex h-16 w-16 items-center justify-center rounded-xl border border-dashed border-border text-muted-foreground hover:border-primary hover:text-primary"
        >
          <ImagePlus className="h-5 w-5" />
        </button>
      </div>
    </div>
  )
}

const QUOTATION_STATUS_COLORS: Record<IQuotation['status'], string> = {
  draft: 'bg-secondary text-secondary-foreground border-border',
  sent: 'bg-primary/10 text-primary border-primary/20',
  viewed: 'bg-amber-50 text-amber-600 border-amber-100',
  deal: 'bg-emerald-50 text-emerald-600 border-emerald-100',
  expired: 'bg-rose-50 text-rose-600 border-rose-100',
}

function QuotationRecordsTab({ customerId }: { customerId: string }) {
  const [records, setRecords] = React.useState<IQuotation[]>([])
  const [loading, setLoading] = React.useState(true)

  React.useEffect(() => {
    if (!customerId) return
    setLoading(true)
    customersApi.quotations(customerId)
      .then(data => setRecords(data || []))
      .catch(() => setRecords([]))
      .finally(() => setLoading(false))
  }, [customerId])

  if (loading) {
    return <div className="py-8 text-center text-muted-foreground text-sm">加载中...</div>
  }

  if (records.length === 0) {
    return (
      <div className="py-8 text-center text-muted-foreground text-sm">
        <FileText className="h-8 w-8 mx-auto mb-2 opacity-40" />
        暂无报价记录
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {records.map(q => (
        <div key={q.id} className="flex items-center justify-between rounded-lg border p-3 hover:bg-muted/30">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="font-mono text-sm font-medium">{q.quotationNo}</span>
              <Badge variant="outline" className={cn('text-xs', QUOTATION_STATUS_COLORS[q.status])}>
                {QUOTATION_STATUS_LABELS[q.status]}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              导购: {q.guideName} | {q.createdAt?.slice(0, 10)}
            </p>
          </div>
          <div className="text-right shrink-0 ml-3">
            <p className="text-sm font-semibold">{formatCurrency(q.finalPrice)}</p>
            <p className="text-xs text-muted-foreground">到手价</p>
          </div>
        </div>
      ))}
    </div>
  )
}

function GuideDetailDialog({
  customer,
  open,
  onClose,
  onChanged,
}: {
  customer: ICustomer | null
  open: boolean
  onClose: () => void
  onChanged: () => void
}) {
  const { role } = useAuth()
  const isAdmin = role === 'admin'
  const [tab, setTab] = React.useState('followups')
  const [followUps, setFollowUps] = React.useState<CustomerFollowUp[]>([])
  const [loadingFollowUps, setLoadingFollowUps] = React.useState(false)
  const [content, setContent] = React.useState('')
  const [attachments, setAttachments] = React.useState<{ name: string; url?: string; file?: File }[]>([])
  const [submitting, setSubmitting] = React.useState(false)
  const [followUpRemark, setFollowUpRemark] = React.useState('')
  const [dealAmount, setDealAmount] = React.useState('')
  const [lostReason, setLostReason] = React.useState('')
  const [savingRemark, setSavingRemark] = React.useState(false)
  const [savingStatus, setSavingStatus] = React.useState(false)
  const [quotations, setQuotations] = React.useState<IQuotation[]>([])
  const [showDealConfirm, setShowDealConfirm] = React.useState(false)

  React.useEffect(() => {
    if (open && customer) {
      setTab('followups')
      setContent('')
      setAttachments([])
      setFollowUpRemark(customer.followUpRemark || '')
      setDealAmount(customer.dealAmount ? String(customer.dealAmount) : '')
      setLostReason(customer.lostReason || '')
      loadFollowUps(customer.id)
      // 加载报价单，检查是否已有成交报价单
      customersApi.quotations(customer.id)
        .then((data) => {
          setQuotations(data || [])
          // 如果已有成交报价单，预填成交金额
          const dealQuotation = (data || []).find((q) => q.status === 'deal')
          if (dealQuotation && !customer.dealAmount) {
            setDealAmount(String(dealQuotation.finalPrice))
          }
        })
        .catch(() => setQuotations([]))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, customer?.id])

  const loadFollowUps = async (id: string) => {
    setLoadingFollowUps(true)
    try {
      const data = await customersApi.followUps(id)
      setFollowUps(data)
    } catch {
      /* ignored */
    } finally {
      setLoadingFollowUps(false)
    }
  }

  const handleAddFiles = (files: FileList) => {
    const arr = Array.from(files).map((f) => ({
      name: f.name,
      url: URL.createObjectURL(f),
      file: f,
    }))
    setAttachments((prev) => [...prev, ...arr])
  }

  const handleSubmitFollowUp = async () => {
    if (!customer) return
    if (!content.trim()) {
      toast.error('请输入跟进内容')
      return
    }
    setSubmitting(true)
    try {
      // 先上传所有待提交的图片附件，拿到可访问 URL
      const atts: { name: string; url: string }[] = []
      for (const a of attachments) {
        if (a.file) {
          const res = await uploadFile(a.file)
          atts.push({ name: a.name, url: res.url })
        } else if (a.url) {
          atts.push({ name: a.name, url: a.url })
        }
      }
      await customersApi.createFollowUp(customer.id, { content: content.trim(), attachments: atts })
      toast.success('跟进记录已添加')
      setContent('')
      setAttachments([])
      await loadFollowUps(customer.id)
      onChanged()
    } catch {
      /* ignored */
    } finally {
      setSubmitting(false)
    }
  }

  const handleSaveRemark = async () => {
    if (!customer) return
    setSavingRemark(true)
    try {
      await customersApi.remark(customer.id, followUpRemark)
      toast.success('跟进备注已保存')
      onChanged()
    } catch {
      /* ignored */
    } finally {
      setSavingRemark(false)
    }
  }

  const handleDeal = () => {
    if (!customer) return
    if (!dealAmount || Number(dealAmount) <= 0) {
      toast.error('请输入有效的成交金额')
      return
    }
    setShowDealConfirm(true)
  }

  const handleDealConfirm = async () => {
    if (!customer) return
    if (!dealAmount || Number(dealAmount) <= 0) {
      toast.error('请输入有效的成交金额')
      return
    }
    setSavingStatus(true)
    try {
      await customersApi.dealStatus(customer.id, {
        followUpStatus: 'deal',
        dealAmount: Number(dealAmount),
      })
      // 如果客户有成交报价单，同步成交状态
      const dealQuotation = quotations.find((q) => q.status === 'deal')
      if (dealQuotation) {
        try {
          await quotationsApi.confirmDeal(dealQuotation.id)
        } catch {
          /* 同步失败不影响主流程 */
        }
      }
      toast.success('已标记为成交')
      setShowDealConfirm(false)
      onChanged()
      onClose()
    } catch {
      /* ignored */
    } finally {
      setSavingStatus(false)
    }
  }

  const handleLost = async () => {
    if (!customer) return
    if (!lostReason.trim()) {
      toast.error('请输入流失原因')
      return
    }
    setSavingStatus(true)
    try {
      await customersApi.dealStatus(customer.id, {
        followUpStatus: 'lost',
        lostReason: lostReason.trim(),
      })
      toast.success('已标记为流失')
      onChanged()
      onClose()
    } catch {
      /* ignored */
    } finally {
      setSavingStatus(false)
    }
  }

  return (
    <>
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ClipboardList className="h-5 w-5 text-primary" />
            客户跟进详情
          </DialogTitle>
        </DialogHeader>

        {customer && (
          <div className="rounded-2xl bg-secondary/60 p-4">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary text-primary-foreground">
                {customer.name.slice(0, 1)}
              </div>
              <div>
                <p className="font-bold text-foreground">{customer.name}</p>
                <p className="text-xs font-mono text-muted-foreground">{customer.phone}</p>
              </div>
              <FollowUpStatusBadge status={customer.followUpStatus} />
            </div>
          </div>
        )}

        <Tabs value={tab} onValueChange={setTab}>
          <TabsList className="grid w-full grid-cols-4">
            <TabsTrigger value="followups">跟进记录</TabsTrigger>
            <TabsTrigger value="info">客户信息</TabsTrigger>
            <TabsTrigger value="status">状态管理</TabsTrigger>
            <TabsTrigger value="quotations">报价记录</TabsTrigger>
          </TabsList>

          <TabsContent value="followups" className="space-y-4">
            <div className="max-h-[300px] space-y-3 overflow-y-auto rounded-2xl border border-border p-3">
              {loadingFollowUps ? (
                <Skeleton className="h-20" />
              ) : followUps.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">暂无跟进记录</p>
              ) : (
                followUps.map((f, idx) => {
                  const isLast = idx === followUps.length - 1
                  const photos = Array.isArray(f.attachments)
                    ? f.attachments
                        .map((att) => ({
                          name: att.name,
                          url: att.url || att.file_path || att.bucket_id,
                        }))
                        .filter((p): p is { name: string | undefined; url: string } => Boolean(p.url))
                    : []
                  return (
                    <div key={f.id} className="flex gap-3">
                      <div className="flex flex-col items-center">
                        <span
                          className={cn(
                            'flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold text-white shadow-sm',
                            isLast ? 'bg-primary' : 'bg-teal-500',
                          )}
                          title={f.guideName ? `导购：${f.guideName}` : '导购'}
                        >
                          {f.guideName ? f.guideName.slice(0, 1) : '导'}
                        </span>
                        {!isLast && <span className="mt-1 w-px flex-1 bg-border" />}
                      </div>
                      <div className="flex-1 pb-4">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span className="text-[11px] text-muted-foreground">导购</span>
                          {f.guideName ? (
                            <PersonnelBadge name={f.guideName} role="guide" />
                          ) : (
                            <span className="text-[11px] text-muted-foreground">未分配</span>
                          )}
                          <span className="text-muted-foreground/60">·</span>
                          <p className="text-[11px] text-muted-foreground">
                            {formatDateTime(f.createdAt)}
                          </p>
                        </div>
                        <div
                          className={cn(
                            'mt-1.5 rounded-2xl border px-3.5 py-2.5 text-sm leading-relaxed shadow-sm',
                            isLast
                              ? 'border-primary/30 bg-accent text-accent-foreground'
                              : 'border-border bg-card text-foreground',
                          )}
                        >
                          {f.content}
                        </div>
                        {photos.length > 0 && (
                          <div className="mt-2">
                            <PhotoGallery photos={photos} size={72} />
                          </div>
                        )}
                      </div>
                    </div>
                  )
                })
              )}
            </div>

            <div className="rounded-2xl border border-border p-3">
              <Label className="text-xs">新增跟进</Label>
              <Textarea
                value={content}
                onChange={(e) => setContent(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                    e.preventDefault()
                    handleSubmitFollowUp()
                  }
                }}
                placeholder="输入跟进内容，Ctrl+Enter 快速提交"
                className="mt-1.5 min-h-[80px]"
              />
              <div className="mt-3">
                <AttachmentUpload
                  attachments={attachments}
                  onAdd={handleAddFiles}
                  onRemove={(idx) => setAttachments((prev) => prev.filter((_, i) => i !== idx))}
                />
              </div>
              <div className="mt-3 flex justify-end">
                <Button onClick={handleSubmitFollowUp} disabled={submitting} size="sm">
                  {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                  提交跟进
                </Button>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="info" className="space-y-3">
            {customer && (
              <>
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div className="rounded-xl bg-secondary/60 p-3">
                    <p className="text-[11px] uppercase tracking-wider text-muted-foreground">姓名</p>
                    <p className="mt-1 font-semibold text-foreground">{customer.name}</p>
                  </div>
                  <div className="rounded-xl bg-secondary/60 p-3">
                    <p className="text-[11px] uppercase tracking-wider text-muted-foreground">电话</p>
                    <p className="mt-1 font-mono font-semibold text-foreground">{customer.phone}</p>
                  </div>
                  <div className="col-span-2 rounded-xl bg-secondary/60 p-3">
                    <p className="text-[11px] uppercase tracking-wider text-muted-foreground">地址</p>
                    <p className="mt-1 text-foreground">{customer.address || '-'}</p>
                  </div>
                  <div className="rounded-xl bg-secondary/60 p-3">
                    <p className="text-[11px] uppercase tracking-wider text-muted-foreground">来源</p>
                    <div className="mt-1">
                      <SourceBadge source={customer.source} />
                    </div>
                  </div>
                  <div className="rounded-xl bg-secondary/60 p-3">
                    <p className="text-[11px] uppercase tracking-wider text-muted-foreground">线索</p>
                    <p className="mt-1 text-foreground">{customer.leadProviderName || '-'}</p>
                  </div>
                  <div className="rounded-xl bg-secondary/60 p-3">
                    <p className="text-[11px] uppercase tracking-wider text-muted-foreground">分配时间</p>
                    <p className="mt-1 text-foreground">{formatDateTime(customer.assignedAt)}</p>
                  </div>
                </div>
                <div>
                  <Label className="text-xs">跟进备注（可编辑）</Label>
                  <Textarea
                    value={followUpRemark}
                    onChange={(e) => setFollowUpRemark(e.target.value)}
                    className="mt-1.5 min-h-[80px]"
                  />
                  <div className="mt-2 flex justify-end">
                    <Button size="sm" variant="outline" onClick={handleSaveRemark} disabled={savingRemark}>
                      {savingRemark && <Loader2 className="h-4 w-4 animate-spin" />}
                      保存备注
                    </Button>
                  </div>
                </div>
              </>
            )}
          </TabsContent>

          <TabsContent value="status" className="space-y-4">
            {(() => {
              if (!customer) return null
              const isFinal = customer.followUpStatus === 'deal' || customer.followUpStatus === 'lost'
              // 非管理员的导购：客户已成交/流失时，禁止修改状态
              if (!isAdmin && isFinal) {
                return (
                  <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-center">
                    <p className="text-sm font-medium text-amber-700">
                      该客户已{FOLLOWUP_STATUS_LABELS[customer.followUpStatus]}
                    </p>
                    <p className="mt-1 text-xs text-amber-600">
                      如需修改状态请联系管理员
                    </p>
                  </div>
                )
              }
              // 管理员或非终态：保持现有逻辑
              return (
                <>
                  {customer.followUpStatus !== 'deal' && (
                    <div className="rounded-2xl border border-border p-4">
                      <div className="flex items-center gap-2">
                        <Trophy className="h-4 w-4 text-success" />
                        <p className="text-sm font-semibold text-foreground">标记为成交</p>
                      </div>
                      {quotations.some((q) => q.status === 'deal') && (
                        <div className="mt-2 rounded-lg bg-emerald-50 p-2 text-xs text-emerald-700">
                          检测到已有成交报价单，成交金额已自动填入
                        </div>
                      )}
                      <div className="mt-3">
                        <Label className="text-xs">成交金额（元）</Label>
                        <Input
                          type="number"
                          value={dealAmount}
                          onChange={(e) => setDealAmount(e.target.value)}
                          placeholder="请输入成交金额"
                          className="mt-1.5"
                        />
                      </div>
                      <Button
                        className="mt-3 w-full"
                        variant="default"
                        onClick={handleDeal}
                        disabled={savingStatus}
                      >
                        确认成交
                      </Button>
                    </div>
                  )}

                  {customer.followUpStatus !== 'lost' && (
                    <div className="rounded-2xl border border-border p-4">
                      <div className="flex items-center gap-2">
                        <X className="h-4 w-4 text-destructive" />
                        <p className="text-sm font-semibold text-foreground">标记为流失</p>
                      </div>
                      <div className="mt-3">
                        <Label className="text-xs">流失原因</Label>
                        <Textarea
                          value={lostReason}
                          onChange={(e) => setLostReason(e.target.value)}
                          placeholder="请输入流失原因"
                          className="mt-1.5 min-h-[80px]"
                        />
                      </div>
                      <Button
                        className="mt-3 w-full"
                        variant="destructive"
                        onClick={handleLost}
                        disabled={savingStatus}
                      >
                        确认流失
                      </Button>
                    </div>
                  )}

                  {isFinal && (
                    <div className="rounded-2xl bg-secondary/60 p-4 text-center text-sm text-muted-foreground">
                      当前客户已 {FOLLOWUP_STATUS_LABELS[customer.followUpStatus]}，无法再次变更状态
                    </div>
                  )}
                </>
              )
            })()}
          </TabsContent>

          <TabsContent value="quotations" className="mt-4">
            {customer && <QuotationRecordsTab customerId={customer.id} />}
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>

    {/* 成交确认对话框 */}
    <Dialog open={showDealConfirm} onOpenChange={setShowDealConfirm}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>确认成交</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <p>
            确认客户 <strong>{customer?.name}</strong> 已成交付款？
          </p>
          <div>
            <Label className="text-xs">成交金额（元）</Label>
            <Input
              type="number"
              value={dealAmount}
              onChange={(e) => setDealAmount(e.target.value)}
              placeholder="请输入成交金额"
              className="mt-1.5"
            />
          </div>
          <div className="rounded-lg bg-amber-50 p-3 text-sm text-amber-700">
            ⚠️ 确认后不可修改，仅管理员可更改
          </div>
          <div className="flex gap-2 justify-end">
            <Button variant="outline" onClick={() => setShowDealConfirm(false)}>
              取消
            </Button>
            <Button onClick={handleDealConfirm} disabled={savingStatus}>
              {savingStatus && <Loader2 className="h-4 w-4 animate-spin mr-1.5" />}
              确认成交
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
    </>
  )
}

export default function GuideWorkstationPage() {
  const { account, role } = useAuth()
  const guideName = account?.name || ''
  const isMobile = useIsMobile()

  const [stats, setStats] = React.useState<{ pending: number; following: number; seeded: number; deal: number; lost: number }>({
    pending: 0,
    following: 0,
    seeded: 0,
    deal: 0,
    lost: 0,
  })
  const [list, setList] = React.useState<ICustomer[]>([])
  const [loading, setLoading] = React.useState(true)
  const [filter, setFilter] = React.useState<FollowUpStatus | 'all'>('all')
  const [keyword, setKeyword] = React.useState('')
  const [view, setView] = React.useState<'grid' | 'list'>('grid')
  const [page, setPage] = React.useState(1)
  const [pageSize, setPageSize] = React.useState(12)
  const [total, setTotal] = React.useState(0)
  const [totalPages, setTotalPages] = React.useState(1)
  const [selected, setSelected] = React.useState<Set<string>>(new Set())
  const [detailOpen, setDetailOpen] = React.useState(false)
  const [current, setCurrent] = React.useState<ICustomer | null>(null)
  const [autoAssignOpen, setAutoAssignOpen] = React.useState(false)

  const loadList = React.useCallback(async () => {
    if (!guideName) return
    setLoading(true)
    try {
      const query: any = {
        page,
        pageSize,
        keyword: keyword || undefined,
      }
      if (filter !== 'all') query.followUpStatus = filter
      const res = await customersApi.list(query)
      setList(res.items)
      setTotal(res.total)
      setTotalPages(res.totalPages)
      const s = await customersApi.followUpStats()
      setStats(s)
    } catch {
      /* ignored */
    } finally {
      setLoading(false)
    }
  }, [guideName, page, pageSize, keyword, filter])

  React.useEffect(() => {
    loadList()
  }, [loadList])

  React.useEffect(() => {
    const handler = () => {
      if (document.visibilityState === 'visible') loadList()
    }
    document.addEventListener('visibilitychange', handler)
    return () => document.removeEventListener('visibilitychange', handler)
  }, [loadList])

  const openDetail = (c: ICustomer) => {
    setCurrent(c)
    setDetailOpen(true)
  }

  const toggleSelect = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const handleAutoAssign = async () => {
    if (selected.size === 0) {
      toast.error('请先选择要分配的客户')
      return
    }
    setAutoAssignOpen(false)
    try {
      const result = await customersApi.autoAssign(Array.from(selected))
      toast.success(
        `已分配 ${result.assigned.reduce((s, a) => s + a.count, 0)} 个，未识别 ${result.unrecognized.length} 个`,
      )
      setSelected(new Set())
      loadList()
    } catch {
      /* ignored */
    }
  }

  return (
    <div className="space-y-4 md:space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-black text-foreground md:text-2xl">导购工作台</h1>
          <p className="mt-1 text-xs text-muted-foreground md:text-sm">
            跟进分配给您的客户，{guideName ? `当前导购：${guideName}` : ''}
          </p>
        </div>
        {role === 'admin' && (
          <Button
            variant="outline"
            onClick={() => setAutoAssignOpen(true)}
            disabled={selected.size === 0}
            size={isMobile ? 'sm' : 'default'}
          >
            <Wand2 className="h-4 w-4" />
            智能分配 ({selected.size})
          </Button>
        )}
      </div>

      {/* 统计卡 */}
      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-5 md:gap-3">
        <StatCard
          label="待跟进"
          value={stats.pending}
          active={filter === 'pending'}
          onClick={() => {
            setFilter('pending')
            setPage(1)
          }}
          color="bg-muted-foreground"
        />
        <StatCard
          label="跟进中"
          value={stats.following}
          active={filter === 'following'}
          onClick={() => {
            setFilter('following')
            setPage(1)
          }}
          color="bg-info"
        />
        <StatCard
          label="已种草"
          value={stats.seeded}
          active={filter === 'seeded'}
          onClick={() => {
            setFilter('seeded')
            setPage(1)
          }}
          color="bg-purple-400"
        />
        <StatCard
          label="已成交"
          value={stats.deal}
          active={filter === 'deal'}
          onClick={() => {
            setFilter('deal')
            setPage(1)
          }}
          color="bg-success"
        />
        <StatCard
          label="已流失"
          value={stats.lost}
          active={filter === 'lost'}
          onClick={() => {
            setFilter('lost')
            setPage(1)
          }}
          color="bg-destructive"
        />
      </div>

      {/* 筛选栏 */}
      <Card className="p-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 -mb-1 lg:overflow-visible lg:pb-0 lg:mb-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {FILTER_TABS.map((t) => (
              <button
                key={t.value}
                onClick={() => {
                  setFilter(t.value)
                  setPage(1)
                }}
                className={cn(
                  'shrink-0 rounded-xl px-3 py-1.5 text-xs font-medium transition-colors',
                  filter === t.value
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'bg-secondary text-muted-foreground hover:bg-accent',
                )}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <Input
              value={keyword}
              onChange={(e) => {
                setKeyword(e.target.value)
                setPage(1)
              }}
              placeholder="搜索姓名/电话"
              className="h-9 w-full lg:w-48"
            />
            <div className="flex shrink-0 rounded-xl border border-border p-0.5">
              <button
                onClick={() => setView('grid')}
                className={cn(
                  'rounded-lg p-1.5',
                  view === 'grid' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground',
                )}
              >
                <LayoutGrid className="h-4 w-4" />
              </button>
              <button
                onClick={() => setView('list')}
                className={cn(
                  'rounded-lg p-1.5',
                  view === 'list' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground',
                )}
              >
                <List className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </Card>

      {/* 列表 */}
      {loading ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-44" />
          ))}
        </div>
      ) : list.length === 0 ? (
        <EmptyState title="暂无客户" description="当前筛选条件下没有客户数据" />
      ) : view === 'grid' ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4 lg:grid-cols-3">
          {list.map((c, idx) => (
            <motion.div
              key={c.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.03 }}
            >
              <Card className="group relative h-full overflow-hidden rounded-2xl border border-border/50 bg-card p-4 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-border hover:shadow-lg hover:shadow-black/5 md:p-5">
                {/* 左侧状态色条 - 根据状态显示不同颜色 */}
                <div className={cn('absolute left-0 top-0 h-full w-[3px]',
                  c.followUpStatus === 'deal' ? 'bg-emerald-400' :
                  c.followUpStatus === 'seeded' ? 'bg-purple-400' :
                  c.followUpStatus === 'following' ? 'bg-blue-400' :
                  c.followUpStatus === 'lost' ? 'bg-rose-300' : 'bg-stone-200'
                )} />
                {/* 头部：头像 + 姓名/电话 + 状态 */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-stone-50 to-stone-200 text-base font-semibold text-stone-700 shadow-sm ring-1 ring-black/5">
                      {c.name.slice(0, 1)}
                    </div>
                    <div className="min-w-0">
                      <p className="text-base font-bold leading-tight text-foreground">{c.name}</p>
                      <p className="mt-0.5 font-mono text-xs tracking-tight text-muted-foreground">{c.phone}</p>
                    </div>
                  </div>
                  <FollowUpStatusBadge status={c.followUpStatus} />
                </div>

                {/* 标签行 - 来源 + 导购 + 线索人员 */}
                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  <SourceBadge source={c.source} />
                  <PersonnelBadge name={c.assignedTo} role="guide" />
                  {c.leadProviderName && (
                    <PersonnelBadge name={c.leadProviderName} role="traffic" />
                  )}
                </div>

                {/* 信息区域 */}
                <div className="mt-3 space-y-1.5 text-xs text-muted-foreground">
                  <p className="flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-muted-foreground/70" />
                    <span className="truncate">{c.address || '暂无地址'}</span>
                  </p>
                  <p className="flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 shrink-0 text-muted-foreground/70" />
                    <span>{formatDateTime(c.assignedAt)}</span>
                  </p>
                  {c.followUpStatus === 'deal' && c.dealAmount && (
                    <p className="flex items-center gap-1.5 font-medium text-emerald-600">
                      <TrendingUp className="h-3.5 w-3.5 shrink-0" />
                      <span>成交金额：{formatCurrency(c.dealAmount)}</span>
                    </p>
                  )}
                </div>

                {/* 底部操作 */}
                <div className="mt-4 flex items-center gap-2 border-t border-border/40 pt-3">
                  {role === 'admin' && (
                    <Checkbox
                      checked={selected.has(c.id)}
                      onCheckedChange={() => toggleSelect(c.id)}
                    />
                  )}
                  <Button size="sm" variant="outline" className="flex-1 rounded-lg transition-colors group-hover:border-primary/50 group-hover:text-primary" onClick={() => openDetail(c)}>
                    <Eye className="h-4 w-4" />
                    查看详情
                  </Button>
                </div>
              </Card>
            </motion.div>
          ))}
        </div>
      ) : isMobile ? (
        /* 移动端列表视图：紧凑卡片，字段纵向堆叠 */
        <div className="space-y-3">
          {list.map((c, idx) => (
            <motion.div
              key={c.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.03 }}
            >
              <Card className="relative overflow-hidden rounded-2xl border border-border/60 bg-card p-3.5 shadow-sm">
                {/* 左侧状态色条 */}
                <div className={cn('absolute left-0 top-0 h-full w-[3px]',
                  c.followUpStatus === 'deal' ? 'bg-emerald-400' :
                  c.followUpStatus === 'seeded' ? 'bg-purple-400' :
                  c.followUpStatus === 'following' ? 'bg-blue-400' :
                  c.followUpStatus === 'lost' ? 'bg-rose-300' : 'bg-stone-200'
                )} />
                {/* 顶部：姓名 + 电话 + 状态徽章 */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    {role === 'admin' && (
                      <Checkbox
                        checked={selected.has(c.id)}
                        onCheckedChange={() => toggleSelect(c.id)}
                      />
                    )}
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-stone-100 text-sm font-semibold text-stone-700">
                      {c.name.slice(0, 1)}
                    </div>
                    <div className="min-w-0">
                      <p className="font-bold leading-tight text-foreground">{c.name}</p>
                      <p className="mt-0.5 font-mono text-xs text-muted-foreground">{c.phone}</p>
                    </div>
                  </div>
                  <FollowUpStatusBadge status={c.followUpStatus} />
                </div>

                {/* 标签行：来源 + 导购 + 线索人员 */}
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                  <SourceBadge source={c.source} />
                  <PersonnelBadge name={c.assignedTo} role="guide" />
                  {c.leadProviderName && (
                    <PersonnelBadge name={c.leadProviderName} role="traffic" />
                  )}
                </div>

                {/* 地址 */}
                <p className="mt-2.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-muted-foreground/70" />
                  <span className="truncate">{c.address || '暂无地址'}</span>
                </p>

                {/* 底部操作 */}
                <div className="mt-3 border-t border-border/40 pt-2.5">
                  <Button size="sm" variant="outline" className="w-full rounded-lg" onClick={() => openDetail(c)}>
                    <Eye className="h-4 w-4" />
                    查看详情
                  </Button>
                </div>
              </Card>
            </motion.div>
          ))}
        </div>
      ) : (
        <Card className="overflow-hidden border-border/60">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[800px] text-sm">
              <thead className="bg-stone-50/80 text-xs uppercase tracking-wider text-muted-foreground">
                <tr>
                  {role === 'admin' && <th className="p-3.5 text-left"></th>}
                  <th className="p-3.5 text-left font-medium">姓名</th>
                  <th className="p-3.5 text-left font-medium">电话</th>
                  <th className="p-3.5 text-left font-medium">地址</th>
                  <th className="p-3.5 text-left font-medium">来源</th>
                  <th className="p-3.5 text-left font-medium">导购</th>
                  <th className="p-3.5 text-left font-medium">线索人员</th>
                  <th className="p-3.5 text-left font-medium">状态</th>
                  <th className="p-3.5 text-left font-medium">分配时间</th>
                  <th className="p-3.5 text-left font-medium">操作</th>
                </tr>
              </thead>
              <tbody>
                {list.map((c) => (
                  <tr key={c.id} className="border-t border-border/60 transition-colors hover:bg-stone-50/50">
                    {role === 'admin' && (
                      <td className="p-3.5">
                        <Checkbox
                          checked={selected.has(c.id)}
                          onCheckedChange={() => toggleSelect(c.id)}
                        />
                      </td>
                    )}
                    <td className="p-3.5">
                      <div className="flex items-center gap-2">
                        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-stone-100 text-stone-700 text-xs font-semibold">{c.name.slice(0, 1)}</div>
                        <span className="font-medium">{c.name}</span>
                      </div>
                    </td>
                    <td className="p-3.5 font-mono text-xs text-muted-foreground">{c.phone}</td>
                    <td className="p-3.5 text-muted-foreground max-w-[200px] truncate">{c.address || '-'}</td>
                    <td className="p-3.5"><SourceBadge source={c.source} /></td>
                    <td className="p-3.5">{c.assignedTo ? <PersonnelBadge name={c.assignedTo} role="guide" /> : <span className="text-xs text-muted-foreground">-</span>}</td>
                    <td className="p-3.5">{c.leadProviderName ? <PersonnelBadge name={c.leadProviderName} role="traffic" /> : <span className="text-xs text-muted-foreground">-</span>}</td>
                    <td className="p-3.5">
                      <FollowUpStatusBadge status={c.followUpStatus} />
                    </td>
                    <td className="p-3.5 text-xs text-muted-foreground">{formatDateTime(c.assignedAt)}</td>
                    <td className="p-3.5">
                      <Button size="xs" variant="outline" className="rounded-lg" onClick={() => openDetail(c)}>
                        <Eye className="h-3 w-3" />
                        详情
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {!loading && list.length > 0 && (
        <Pagination
          page={page}
          pageSize={pageSize}
          total={total}
          totalPages={totalPages}
          onPageChange={setPage}
          onPageSizeChange={(s) => {
            setPageSize(s)
            setPage(1)
          }}
          pageSizeOptions={[12, 24, 48]}
        />
      )}

      <GuideDetailDialog
        customer={current}
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        onChanged={loadList}
      />

      <Dialog open={autoAssignOpen} onOpenChange={setAutoAssignOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-primary" />
              智能分配确认
            </DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            将对选中的 <span className="font-bold text-foreground">{selected.size}</span> 个有意向客户执行智能分配（按行政区匹配门店 + 按导购成交率加权）。
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setAutoAssignOpen(false)}>
              取消
            </Button>
            <Button onClick={handleAutoAssign}>
              <Wand2 className="h-4 w-4" />
              一键分配
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
