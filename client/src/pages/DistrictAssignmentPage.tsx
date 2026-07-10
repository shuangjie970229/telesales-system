import * as React from 'react'
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  Loader2,
  MapPin,
  Plus,
  Trash2,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { districtApi, storesApi } from '@/lib/services'
import type { IDistrictAssignment, IStore } from '@/lib/types'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState } from '@/components/ui/empty-state'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

const NANJING_DISTRICTS = [
  '玄武区',
  '秦淮区',
  '建邺区',
  '鼓楼区',
  '浦口区',
  '栖霞区',
  '雨花台区',
  '江宁区',
  '六合区',
  '溧水区',
  '高淳区',
]

// 两步式添加映射 Dialog
function AddMappingDialog({
  open,
  onClose,
  stores,
  assignments,
  onChanged,
}: {
  open: boolean
  onClose: () => void
  stores: IStore[]
  assignments: IDistrictAssignment[]
  onChanged: () => void
}) {
  const [step, setStep] = React.useState<1 | 2>(1)
  const [storeId, setStoreId] = React.useState('')
  const [selected, setSelected] = React.useState<Set<string>>(new Set())
  const [submitting, setSubmitting] = React.useState(false)

  React.useEffect(() => {
    if (open) {
      setStep(1)
      setStoreId('')
      setSelected(new Set())
    }
  }, [open])

  const selectedStore = stores.find((s) => s.id === storeId) || null

  // 每个区的映射状态：已映射到哪个门店
  const districtMap = React.useMemo(() => {
    const m = new Map<string, { storeId: string; storeName?: string }>()
    assignments.forEach((a) => {
      m.set(a.district, { storeId: a.storeId, storeName: a.storeName })
    })
    return m
  }, [assignments])

  const toggle = (d: string) => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(d)) next.delete(d)
      else next.add(d)
      return next
    })
  }

  // 可提交的区：选中且未映射、或未映射到本门店（避免重复）
  const submittable = Array.from(selected).filter((d) => {
    const mapped = districtMap.get(d)
    return !mapped || mapped.storeId !== storeId
  })

  const handleSubmit = async () => {
    if (!storeId) {
      toast.error('请选择门店')
      return
    }
    if (submittable.length === 0) {
      toast.error('请选择未分配的行政区')
      return
    }
    setSubmitting(true)
    let okCount = 0
    let failCount = 0
    for (const d of submittable) {
      try {
        await districtApi.create({ storeId, district: d })
        okCount++
      } catch {
        failCount++
      }
    }
    setSubmitting(false)
    if (okCount > 0) {
      toast.success(`已为${selectedStore?.name || '门店'}添加 ${okCount} 个行政区`)
    }
    if (failCount > 0) {
      toast.error(`${failCount} 个行政区添加失败`)
    }
    onChanged()
    onClose()
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <MapPin className="h-5 w-5 text-primary" />
            添加区县映射
          </DialogTitle>
        </DialogHeader>

        {/* 步骤指示器 */}
        <div className="flex items-center gap-2 text-xs">
          <span className={cn('flex items-center gap-1 rounded-full px-2.5 py-1', step === 1 ? 'bg-primary text-primary-foreground' : 'bg-success/15 text-success')}>
            <span className="flex h-4 w-4 items-center justify-center rounded-full bg-white/30 text-[10px]">1</span>
            选择门店
          </span>
          <span className="h-px w-6 bg-border" />
          <span className={cn('flex items-center gap-1 rounded-full px-2.5 py-1', step === 2 ? 'bg-primary text-primary-foreground' : 'bg-secondary text-muted-foreground')}>
            <span className="flex h-4 w-4 items-center justify-center rounded-full bg-white/30 text-[10px]">2</span>
            选择行政区
          </span>
        </div>

        {step === 1 && (
          <div className="space-y-3">
            <div>
              <Label>选择门店 <span className="text-destructive">*</span></Label>
              <Select value={storeId} onValueChange={setStoreId}>
                <SelectTrigger className="mt-1.5">
                  <SelectValue placeholder="请选择门店" />
                </SelectTrigger>
                <SelectContent>
                  {stores.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {stores.length === 0 && (
                <p className="mt-1 text-xs text-muted-foreground">暂无门店，请先在门店管理中创建</p>
              )}
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-3">
            <div className="flex items-center gap-2 rounded-xl bg-accent/40 px-3 py-2 text-sm">
              <Building2 className="h-4 w-4 text-primary" />
              <span>已选门店：</span>
              <span className="font-bold text-foreground">{selectedStore?.name}</span>
              <button
                type="button"
                className="ml-auto text-xs text-primary hover:underline"
                onClick={() => setStep(1)}
              >
                更换
              </button>
            </div>

            <div>
              <Label>选择行政区（可多选）</Label>
              <p className="mt-1 text-xs text-muted-foreground">
                已选 {selected.size} 个，其中可新增 {submittable.length} 个
              </p>
              <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
                {NANJING_DISTRICTS.map((d) => {
                  const mapped = districtMap.get(d)
                  const mappedToThis = mapped && mapped.storeId === storeId
                  const mappedToOther = mapped && mapped.storeId !== storeId
                  const checked = selected.has(d) || mappedToThis
                  const disabled = !!mappedToThis || !!mappedToOther
                  return (
                    <label
                      key={d}
                      className={cn(
                        'flex cursor-pointer items-center gap-2 rounded-lg border p-2.5 text-sm transition-colors',
                        mappedToOther && 'cursor-not-allowed border-border bg-muted/50 opacity-70',
                        mappedToThis && 'cursor-not-allowed border-success/40 bg-success/5',
                        !disabled && selected.has(d) && 'border-primary bg-primary/5',
                        !disabled && !selected.has(d) && 'border-border hover:border-primary/50 hover:bg-accent',
                      )}
                      title={mappedToOther ? `已分配到 ${mapped!.storeName}` : mappedToThis ? '已分配到本门店' : d}
                    >
                      {mappedToThis ? (
                        <Check className="h-4 w-4 text-success" />
                      ) : (
                        <Checkbox
                          checked={checked}
                          disabled={disabled}
                          onCheckedChange={() => toggle(d)}
                        />
                      )}
                      <span className={cn('flex-1', mappedToOther && 'text-muted-foreground line-through')}>
                        {d}
                      </span>
                      {mappedToOther && (
                        <span className="flex items-center gap-0.5 text-[10px] text-destructive" title={`已分配到 ${mapped!.storeName}`}>
                          <AlertCircle className="h-3 w-3" />
                        </span>
                      )}
                    </label>
                  )
                })}
              </div>
              {(() => {
                const others = NANJING_DISTRICTS.filter((d) => districtMap.get(d)?.storeId !== storeId && districtMap.get(d))
                if (others.length === 0) return null
                return (
                  <p className="mt-2 flex items-center gap-1 text-xs text-muted-foreground">
                    <AlertCircle className="h-3 w-3" />
                    灰色划掉的区已分配到其他门店，如需调整请先在下方列表删除原映射
                  </p>
                )
              })()}
            </div>
          </div>
        )}

        <DialogFooter>
          {step === 1 ? (
            <>
              <Button variant="outline" onClick={onClose}>取消</Button>
              <Button
                onClick={() => setStep(2)}
                disabled={!storeId}
              >
                下一步
                <ArrowRight className="h-4 w-4" />
              </Button>
            </>
          ) : (
            <>
              <Button variant="outline" onClick={() => setStep(1)}>
                <ArrowLeft className="h-4 w-4" />
                上一步
              </Button>
              <Button onClick={handleSubmit} disabled={submitting || submittable.length === 0}>
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                提交（{submittable.length}）
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export default function DistrictAssignmentPage() {
  const [stores, setStores] = React.useState<IStore[]>([])
  const [assignments, setAssignments] = React.useState<IDistrictAssignment[]>([])
  const [loading, setLoading] = React.useState(true)
  const [addOpen, setAddOpen] = React.useState(false)
  const [delId, setDelId] = React.useState<string | null>(null)
  const [delLoading, setDelLoading] = React.useState(false)

  const loadData = React.useCallback(async () => {
    setLoading(true)
    try {
      const [storeList, assignList] = await Promise.all([
        storesApi.list({ page: 1, pageSize: 200 }),
        districtApi.list(),
      ])
      setStores(storeList.items)
      setAssignments(assignList)
    } catch {
      /* ignored */
    } finally {
      setLoading(false)
    }
  }, [])

  React.useEffect(() => {
    loadData()
  }, [loadData])

  const handleDelete = async (id: string) => {
    setDelLoading(true)
    try {
      await districtApi.remove(id)
      toast.success('已删除区县映射')
      setDelId(null)
      loadData()
    } catch {
      /* ignored */
    } finally {
      setDelLoading(false)
    }
  }

  // 按门店分组
  const grouped = React.useMemo(() => {
    const map = new Map<string, { storeId: string; storeName?: string; districts: IDistrictAssignment[] }>()
    assignments.forEach((a) => {
      if (!map.has(a.storeId)) {
        map.set(a.storeId, { storeId: a.storeId, storeName: a.storeName, districts: [] })
      }
      map.get(a.storeId)!.districts.push(a)
    })
    return Array.from(map.values())
  }, [assignments])

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-black text-foreground">分配规则</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            配置南京各区县到门店的映射，智能分配将依据此规则
          </p>
        </div>
        <Button onClick={() => setAddOpen(true)}>
          <Plus className="h-4 w-4" />
          添加映射
        </Button>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-40" />
          ))}
        </div>
      ) : grouped.length === 0 ? (
        <EmptyState
          title="暂无分配规则"
          description={'点击右上角"添加映射"开始配置区县到门店的映射'}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {grouped.map((g) => (
            <Card key={g.storeId} className="p-5">
              <div className="mb-3 flex items-center gap-2">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Building2 className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-foreground">{g.storeName}</h3>
                  <p className="text-xs text-muted-foreground">已分配 {g.districts.length} 个区县</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {g.districts.map((d) => (
                  <span
                    key={d.id}
                    className="group inline-flex items-center gap-1 rounded-lg bg-primary/10 px-2.5 py-1 text-sm font-medium text-primary"
                  >
                    <MapPin className="h-3.5 w-3.5" />
                    {d.district}
                    <button
                      type="button"
                      onClick={() => setDelId(d.id)}
                      className="ml-0.5 rounded-full p-0.5 text-primary/60 transition-colors hover:bg-destructive/15 hover:text-destructive"
                      title="删除映射"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* 删除确认 */}
      <Dialog open={!!delId} onOpenChange={(v) => !v && setDelId(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Trash2 className="h-5 w-5 text-destructive" />
              确认删除映射？
            </DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            删除后，该区县的客户将不再自动分配到对应门店。此操作不可撤销。
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDelId(null)}>取消</Button>
            <Button
              variant="destructive"
              onClick={() => delId && handleDelete(delId)}
              disabled={delLoading}
            >
              {delLoading && <Loader2 className="h-4 w-4 animate-spin" />}
              确认删除
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AddMappingDialog
        open={addOpen}
        onClose={() => setAddOpen(false)}
        stores={stores}
        assignments={assignments}
        onChanged={loadData}
      />
    </div>
  )
}
