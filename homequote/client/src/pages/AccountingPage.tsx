import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Camera, Lock, Plus, RefreshCw, Save, Trash2, X } from 'lucide-react'
import { api, ApiError, errorMessage, qs } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { useProjects } from '@/lib/project'
import { useToast } from '@/lib/toast'
import { fmtDate, money, pct, today, uid } from '@/lib/format'
import {
  Badge,
  Button,
  Card,
  CardHead,
  Confirm,
  Empty,
  Field,
  IconButton,
  Input,
  Loading,
  Modal,
  Money,
  NumberInput,
  PageHeader,
  SectionTitle,
  Select,
  Stat,
  TableWrap,
  Tabs,
  Textarea,
} from '@/components/ui'
import { BarList } from '@/components/Charts'
import type { Ledger, LedgerRecord, ModuleEnvelope } from '@/types'
import { ACCOUNTS, EXPENSE_CATS, STAGES, ledgerTotals, num, round2 } from '@shared/calc'

const INCOME_STAGES = ['开工首期款', '水电进度款', '泥瓦进度款', '竣工尾款', '其他款项']
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const MAX_PHOTO_BYTES = 8 * 1024 * 1024
const MAX_RECORD_PHOTOS = 3
const MAX_EDGE = 1200

/** 图片压缩：长边 ≤ 1200px，JPEG 质量 0.8；保留透明通道时输出 png */
async function compressImage(file: File): Promise<string> {
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('图片读取失败'))
      el.src = url
    })
    const scale = Math.min(1, MAX_EDGE / Math.max(img.width, img.height, 1))
    const width = Math.max(1, Math.round(img.width * scale))
    const height = Math.max(1, Math.round(img.height * scale))
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('当前浏览器不支持图片压缩')
    ctx.fillStyle = '#FFFFFF'
    ctx.fillRect(0, 0, width, height)
    ctx.drawImage(img, 0, 0, width, height)
    let transparent = false
    if (file.type !== 'image/jpeg') {
      const data = ctx.getImageData(0, 0, width, height).data
      for (let i = 3; i < data.length; i += 4) {
        if (data[i] < 250) {
          transparent = true
          break
        }
      }
    }
    return canvas.toDataURL(transparent ? 'image/png' : 'image/jpeg', 0.8)
  } finally {
    URL.revokeObjectURL(url)
  }
}

const normalizeRecord = (rec: Partial<LedgerRecord> | undefined): LedgerRecord => ({
  id: rec?.id || uid('rec'),
  amount: round2(num(rec?.amount)),
  payee: rec?.payee || '',
  stage: rec?.stage || '',
  cat: rec?.cat || '',
  account: rec?.account || '',
  date: String(rec?.date || today()).slice(0, 10),
  note: rec?.note || '',
  photos: Array.isArray(rec?.photos) ? rec.photos : [],
})

const normalizeLedger = (data: Partial<Ledger> | undefined): Ledger => ({
  contract: round2(num(data?.contract)),
  incomes: (Array.isArray(data?.incomes) ? data.incomes : []).map(normalizeRecord),
  expenses: (Array.isArray(data?.expenses) ? data.expenses : []).map(normalizeRecord),
})

const options = (list: string[]) => list.map((v) => ({ value: v, label: v }))

function PhotoPicker({
  photos,
  disabled,
  onChange,
  onPreview,
}: {
  photos: string[]
  disabled: boolean
  onChange: (next: string[]) => void
  onPreview: (src: string) => void
}) {
  const toast = useToast()
  const inputRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const full = photos.length >= MAX_RECORD_PHOTOS

  const pick = async (files: FileList) => {
    const room = MAX_RECORD_PHOTOS - photos.length
    if (room <= 0) {
      toast.err(`每笔记录最多 ${MAX_RECORD_PHOTOS} 张凭证`)
      return
    }
    setBusy(true)
    const urls: string[] = []
    for (const file of Array.from(files).slice(0, room)) {
      if (!PHOTO_TYPES.includes(file.type)) {
        toast.err(`不支持的图片格式：${file.name}`)
        continue
      }
      if (file.size > MAX_PHOTO_BYTES) {
        toast.err(`图片超过 8MB：${file.name}`)
        continue
      }
      try {
        urls.push(await compressImage(file))
      } catch (err) {
        toast.err(errorMessage(err))
      }
    }
    setBusy(false)
    if (urls.length) {
      onChange([...photos, ...urls].slice(0, MAX_RECORD_PHOTOS))
      toast.ok(`已添加 ${urls.length} 张凭证`)
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        {photos.map((src, index) => (
          <div key={`${index}-${src.slice(-12)}`} className="relative w-16 h-16 border border-line2 bg-surface2">
            <button type="button" className="w-full h-full block" onClick={() => onPreview(src)} aria-label="放大预览">
              <img src={src} alt="凭证照片" className="w-full h-full object-cover" />
            </button>
            {!disabled && (
              <button
                type="button"
                onClick={() => onChange(photos.filter((_, i) => i !== index))}
                className="absolute top-0.5 right-0.5 w-5 h-5 flex items-center justify-center bg-surface border border-line2 text-ink3 hover:text-err"
                aria-label="删除凭证"
                title="删除凭证"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        ))}
        {!disabled && (
          <button
            type="button"
            disabled={full || busy}
            onClick={() => inputRef.current?.click()}
            className="w-16 h-16 border border-dashed border-line2 text-ink3 hover:text-ink hover:border-ink3 disabled:opacity-50 disabled:cursor-not-allowed flex flex-col items-center justify-center gap-1 text-[11px]"
          >
            <Camera className="w-4 h-4" />
            {full ? '已满 3 张' : busy ? '处理中' : '上传凭证'}
          </button>
        )}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept={PHOTO_TYPES.join(',')}
        multiple
        className="hidden"
        onChange={(e) => {
          const files = e.target.files
          if (files && files.length) void pick(files)
          e.target.value = ''
        }}
      />
      <div className="text-[11px] text-ink3 mt-1.5">
        最多 {MAX_RECORD_PHOTOS} 张，jpg / png / webp，单张不超过 8MB，上传后自动压缩。
      </div>
    </div>
  )
}

function IncomeForm({
  disabled,
  onAdd,
  onPreview,
}: {
  disabled: boolean
  onAdd: (rec: LedgerRecord) => void
  onPreview: (src: string) => void
}) {
  const toast = useToast()
  const [amount, setAmount] = useState(0)
  const [payee, setPayee] = useState('')
  const [stage, setStage] = useState(INCOME_STAGES[0])
  const [account, setAccount] = useState(ACCOUNTS[0])
  const [date, setDate] = useState(() => today())
  const [note, setNote] = useState('')
  const [photos, setPhotos] = useState<string[]>([])

  const submit = () => {
    if (!(amount > 0)) {
      toast.err('请填写大于 0 的金额')
      return
    }
    onAdd({
      id: uid('inc'),
      amount: round2(amount),
      payee: payee.trim(),
      stage,
      account,
      date: date || today(),
      note: note.trim(),
      photos,
    })
    setAmount(0)
    setPayee('')
    setNote('')
    setPhotos([])
  }

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="金额" required>
          <NumberInput value={amount} min={0} disabled={disabled} onChange={setAmount} />
        </Field>
        <Field label="收款人">
          <Input value={payee} disabled={disabled} placeholder="如：业主 / 公司账户" onChange={(e) => setPayee(e.target.value)} />
        </Field>
        <Field label="收款阶段">
          <Select value={stage} disabled={disabled} options={options(INCOME_STAGES)} onChange={(e) => setStage(e.target.value)} />
        </Field>
        <Field label="账户">
          <Select value={account} disabled={disabled} options={options(ACCOUNTS)} onChange={(e) => setAccount(e.target.value)} />
        </Field>
        <Field label="日期">
          <Input type="date" value={date} disabled={disabled} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label="备注">
          <Input value={note} disabled={disabled} placeholder="选填" onChange={(e) => setNote(e.target.value)} />
        </Field>
      </div>
      <Field label="凭证照片">
        <PhotoPicker photos={photos} disabled={disabled} onChange={setPhotos} onPreview={onPreview} />
      </Field>
      <Button size="sm" variant="primary" disabled={disabled} onClick={submit}>
        <Plus className="w-3.5 h-3.5" />
        记一笔收入
      </Button>
    </div>
  )
}

function ExpenseForm({
  disabled,
  onAdd,
  onPreview,
}: {
  disabled: boolean
  onAdd: (rec: LedgerRecord) => void
  onPreview: (src: string) => void
}) {
  const toast = useToast()
  const [amount, setAmount] = useState(0)
  const [payee, setPayee] = useState('')
  const [stage, setStage] = useState(STAGES[0]?.name || '')
  const [cat, setCat] = useState(EXPENSE_CATS[0])
  const [account, setAccount] = useState(ACCOUNTS[0])
  const [date, setDate] = useState(() => today())
  const [note, setNote] = useState('')
  const [photos, setPhotos] = useState<string[]>([])

  const submit = () => {
    if (!(amount > 0)) {
      toast.err('请填写大于 0 的金额')
      return
    }
    onAdd({
      id: uid('exp'),
      amount: round2(amount),
      payee: payee.trim(),
      stage,
      cat,
      account,
      date: date || today(),
      note: note.trim(),
      photos,
    })
    setAmount(0)
    setPayee('')
    setNote('')
    setPhotos([])
  }

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="金额" required>
          <NumberInput value={amount} min={0} disabled={disabled} onChange={setAmount} />
        </Field>
        <Field label="收款人">
          <Input value={payee} disabled={disabled} placeholder="如：水电工班组 / 建材商" onChange={(e) => setPayee(e.target.value)} />
        </Field>
        <Field label="施工阶段">
          <Select
            value={stage}
            disabled={disabled}
            options={options(STAGES.map((s) => s.name))}
            onChange={(e) => setStage(e.target.value)}
          />
        </Field>
        <Field label="费用类别">
          <Select value={cat} disabled={disabled} options={options(EXPENSE_CATS)} onChange={(e) => setCat(e.target.value)} />
        </Field>
        <Field label="账户">
          <Select value={account} disabled={disabled} options={options(ACCOUNTS)} onChange={(e) => setAccount(e.target.value)} />
        </Field>
        <Field label="日期">
          <Input type="date" value={date} disabled={disabled} onChange={(e) => setDate(e.target.value)} />
        </Field>
      </div>
      <Field label="备注">
        <Textarea rows={2} value={note} disabled={disabled} placeholder="选填" onChange={(e) => setNote(e.target.value)} />
      </Field>
      <Field label="凭证照片">
        <PhotoPicker photos={photos} disabled={disabled} onChange={setPhotos} onPreview={onPreview} />
      </Field>
      <Button size="sm" variant="primary" disabled={disabled} onClick={submit}>
        <Plus className="w-3.5 h-3.5" />
        记一笔支出
      </Button>
    </div>
  )
}

export default function AccountingPage() {
  const { current, currentId } = useProjects()
  const { can } = useAuth()
  const toast = useToast()
  const writable = can('sitemanage', 'rw')

  const [ledger, setLedger] = useState<Ledger | null>(null)
  const [version, setVersion] = useState(0)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [typeFilter, setTypeFilter] = useState<'all' | 'income' | 'expense'>('all')
  const [catFilter, setCatFilter] = useState('全部')
  const [payeeFilter, setPayeeFilter] = useState('全部')
  const [preview, setPreview] = useState<string | null>(null)
  const [pendingDelete, setPendingDelete] = useState<{ kind: 'income' | 'expense'; id: string; label: string } | null>(null)

  const load = useCallback(async () => {
    if (!currentId) {
      setLedger(null)
      return
    }
    setLoading(true)
    try {
      const res = await api.get<ModuleEnvelope<Ledger>>(`/api/modules/ledger${qs({ projectId: currentId })}`)
      setLedger(normalizeLedger(res.data))
      setVersion(res.version)
      setDirty(false)
    } catch (err) {
      toast.err(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [currentId, toast])

  useEffect(() => {
    void load()
  }, [load])

  const update = useCallback((mutator: (prev: Ledger) => Ledger) => {
    setLedger((prev) => (prev ? mutator(prev) : prev))
    setDirty(true)
  }, [])

  const save = async () => {
    if (!ledger || !currentId) return
    setSaving(true)
    try {
      const res = await api.put<ModuleEnvelope<Ledger>>(`/api/modules/ledger${qs({ projectId: currentId })}`, {
        data: ledger,
        version,
      })
      setVersion(res.version)
      setDirty(false)
      toast.ok('记账数据已保存')
    } catch (err) {
      if (err instanceof ApiError && err.code === 'CONFLICT') {
        toast.err('数据已被他人更新，已重新拉取最新数据')
        await load()
      } else {
        toast.err(errorMessage(err))
      }
    } finally {
      setSaving(false)
    }
  }

  const totals = useMemo(() => ledgerTotals(ledger ?? undefined), [ledger])

  const catOptions = useMemo(() => {
    const set = new Set<string>()
    for (const rec of ledger?.expenses || []) if (rec.cat) set.add(rec.cat)
    return ['全部', ...Array.from(set)]
  }, [ledger])

  const payeeOptions = useMemo(() => {
    const set = new Set<string>()
    for (const rec of [...(ledger?.incomes || []), ...(ledger?.expenses || [])]) if (rec.payee) set.add(rec.payee)
    return ['全部', ...Array.from(set)]
  }, [ledger])

  const rows = useMemo(() => {
    if (!ledger) return []
    const all: Array<{ kind: 'income' | 'expense'; rec: LedgerRecord }> = [
      ...ledger.incomes.map((rec) => ({ kind: 'income' as const, rec })),
      ...ledger.expenses.map((rec) => ({ kind: 'expense' as const, rec })),
    ]
    return all
      .filter(({ kind, rec }) => {
        if (typeFilter !== 'all' && kind !== typeFilter) return false
        if (catFilter !== '全部' && (kind !== 'expense' || rec.cat !== catFilter)) return false
        if (payeeFilter !== '全部' && rec.payee !== payeeFilter) return false
        return true
      })
      .sort((a, b) => (a.rec.date === b.rec.date ? 0 : a.rec.date < b.rec.date ? 1 : -1))
  }, [ledger, typeFilter, catFilter, payeeFilter])

  const byCat = useMemo(() => {
    const map = new Map<string, { value: number; count: number }>()
    for (const rec of ledger?.expenses || []) {
      const key = rec.cat || '未分类'
      const prev = map.get(key) || { value: 0, count: 0 }
      map.set(key, { value: round2(prev.value + rec.amount), count: prev.count + 1 })
    }
    return Array.from(map.entries())
      .map(([label, v]) => ({ label, value: v.value, hint: `${v.count} 笔` }))
      .sort((a, b) => b.value - a.value)
  }, [ledger])

  const byPayee = useMemo(() => {
    const map = new Map<string, { value: number; count: number }>()
    for (const rec of ledger?.expenses || []) {
      const key = rec.payee || '未填写'
      const prev = map.get(key) || { value: 0, count: 0 }
      map.set(key, { value: round2(prev.value + rec.amount), count: prev.count + 1 })
    }
    return Array.from(map.entries())
      .map(([label, v]) => ({ label, value: v.value, hint: `${v.count} 笔` }))
      .sort((a, b) => b.value - a.value)
  }, [ledger])

  const byStage = useMemo(() => {
    const map = new Map<string, { value: number; count: number }>()
    for (const rec of ledger?.expenses || []) {
      const key = rec.stage || '未填写'
      const prev = map.get(key) || { value: 0, count: 0 }
      map.set(key, { value: round2(prev.value + rec.amount), count: prev.count + 1 })
    }
    return Array.from(map.entries())
      .map(([label, v]) => ({ label, value: v.value, hint: `${v.count} 笔` }))
      .sort((a, b) => b.value - a.value)
  }, [ledger])

  const removeRecord = (kind: 'income' | 'expense', id: string) =>
    update((prev) =>
      kind === 'income'
        ? { ...prev, incomes: prev.incomes.filter((r) => r.id !== id) }
        : { ...prev, expenses: prev.expenses.filter((r) => r.id !== id) },
    )

  if (!current) {
    return (
      <>
        <PageHeader eyebrow="LEDGER" title="工地记账" desc="按项目记录工程款收付与支出，自动汇总回款进度与毛利。" />
        <Empty
          title="尚未选择项目"
          desc="工地记账按项目保存，请先在工程项目中创建或选择一个项目。"
          action={
            <Link to="/projects" className="btn-primary">
              前往工程项目
            </Link>
          }
        />
      </>
    )
  }

  return (
    <>
      <PageHeader
        eyebrow="LEDGER"
        title="工地记账"
        desc="录入收入与支出凭证，系统按「毛利 = 总工程款 − 总支出」实时汇总。"
        actions={
          <>
            <Button size="sm" onClick={() => void load()} disabled={loading || saving}>
              <RefreshCw className="w-3.5 h-3.5" />
              重新加载
            </Button>
            <Button size="sm" variant="primary" onClick={() => void save()} loading={saving} disabled={!writable || !ledger}>
              <Save className="w-3.5 h-3.5" />
              保存
            </Button>
          </>
        }
      />

      {!writable && (
        <div className="mb-4 flex items-center gap-2 border border-line2 bg-surface2 px-3 py-2 text-[12px] text-ink2">
          <Lock className="w-3.5 h-3.5 shrink-0" />
          当前账号为只读权限，无法录入或删除收支。如需编辑，请联系主账号在「团队管理」中开通。
        </div>
      )}

      {loading && !ledger ? (
        <Loading text="正在加载记账数据" />
      ) : !ledger ? (
        <Empty title="记账数据读取失败" desc="请检查网络后重新加载。" action={<Button onClick={() => void load()}>重新加载</Button>} />
      ) : (
        <>
          <div className="grid gap-3 mb-3 sm:grid-cols-2 xl:grid-cols-4">
            <Card className="px-4 py-3.5">
              <div className="text-[12px] text-ink3">总工程款</div>
              <div className="mt-1">
                <NumberInput
                  value={ledger.contract}
                  min={0}
                  disabled={!writable}
                  onChange={(v) => update((prev) => ({ ...prev, contract: round2(Math.max(0, num(v))) }))}
                />
              </div>
              <div className="text-[12px] text-ink3 mt-1">合同金额，可直接修改</div>
            </Card>
            <Stat label="已收" value={<Money value={totals.received} />} hint={`${totals.incomeCount} 笔收入`} />
            <Stat
              label="待收"
              value={<Money value={totals.pending} />}
              hint="总工程款 − 已收"
              tone={totals.pending > 0 ? 'warn' : 'ok'}
            />
            <Stat label="总支出" value={<Money value={totals.spent} />} hint={`${totals.expenseCount} 笔支出`} />
          </div>

          <div className="grid gap-3 mb-5 lg:grid-cols-2">
            <Card className="px-4 py-3.5">
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-[12px] text-ink3">回款进度</span>
                <span className="num text-[13px] text-ink">{pct(totals.progress)}</span>
              </div>
              <div className="mt-2 h-2 bg-[#EFEBE4]">
                <div className="h-full bg-accent" style={{ width: `${Math.min(100, Math.max(0, totals.progress * 100))}%` }} />
              </div>
              <div className="text-[12px] text-ink3 mt-1.5 num">
                已收 <Money value={totals.received} /> / 总工程款 <Money value={totals.contract} />
              </div>
            </Card>
            <Card className="px-4 py-3.5">
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-[12px] text-ink3">毛利</span>
                <span className="num text-[13px] text-ink2">毛利率 {pct(totals.grossRate)}</span>
              </div>
              <div className={`text-[22px] leading-tight font-semibold mt-1 num ${totals.gross < 0 ? 'text-err' : 'text-ink'}`}>
                <Money value={totals.gross} />
              </div>
              <div className="text-[12px] text-ink3 mt-1">口径：毛利 = 总工程款 − 总支出</div>
            </Card>
          </div>

          <div className="grid gap-4 mb-6 xl:grid-cols-2">
            <Card>
              <CardHead title="收入录入" desc="记录每一笔工程款收款及凭证" />
              <div className="p-4">
                <IncomeForm
                  disabled={!writable}
                  onPreview={setPreview}
                  onAdd={(rec) => {
                    update((prev) => ({ ...prev, incomes: [rec, ...prev.incomes] }))
                    toast.ok('已记一笔收入，记得保存')
                  }}
                />
              </div>
            </Card>
            <Card>
              <CardHead title="支出录入" desc="按施工阶段与费用类别归集成本" />
              <div className="p-4">
                <ExpenseForm
                  disabled={!writable}
                  onPreview={setPreview}
                  onAdd={(rec) => {
                    update((prev) => ({ ...prev, expenses: [rec, ...prev.expenses] }))
                    toast.ok('已记一笔支出，记得保存')
                  }}
                />
              </div>
            </Card>
          </div>

          <SectionTitle
            right={
              <div className="flex flex-wrap items-center gap-2">
                <div className="w-40">
                  <Select
                    small
                    value={catFilter}
                    options={options(catOptions)}
                    aria-label="按类别筛选"
                    onChange={(e) => setCatFilter(e.target.value)}
                  />
                </div>
                <div className="w-40">
                  <Select
                    small
                    value={payeeFilter}
                    options={options(payeeOptions)}
                    aria-label="按收款人筛选"
                    onChange={(e) => setPayeeFilter(e.target.value)}
                  />
                </div>
              </div>
            }
          >
            收支明细
          </SectionTitle>

          <Tabs
            value={typeFilter}
            onChange={setTypeFilter}
            items={[
              { value: 'all', label: '全部', count: ledger.incomes.length + ledger.expenses.length },
              { value: 'income', label: '收入', count: ledger.incomes.length },
              { value: 'expense', label: '支出', count: ledger.expenses.length },
            ]}
          />

          <div className="mt-3">
            {rows.length === 0 ? (
              <Empty title="暂无收支记录" desc="在上方录入收入或支出后，这里会按日期倒序展示明细。" />
            ) : (
              <TableWrap>
                <table className="table">
                  <thead>
                    <tr>
                      <th>日期</th>
                      <th>类型</th>
                      <th style={{ textAlign: 'right' }}>金额</th>
                      <th>收款人</th>
                      <th>阶段</th>
                      <th>类别</th>
                      <th>账户</th>
                      <th>备注</th>
                      <th>凭证</th>
                      <th>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map(({ kind, rec }) => (
                      <tr key={`${kind}-${rec.id}`}>
                        <td className="num whitespace-nowrap">{fmtDate(rec.date)}</td>
                        <td>
                          <Badge tone={kind === 'income' ? 'ok' : 'neutral'}>{kind === 'income' ? '收入' : '支出'}</Badge>
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <Money value={rec.amount} />
                        </td>
                        <td>{rec.payee || '—'}</td>
                        <td>{rec.stage || '—'}</td>
                        <td>{kind === 'expense' ? rec.cat || '—' : '—'}</td>
                        <td>{rec.account || '—'}</td>
                        <td className="max-w-[220px] break-words">{rec.note || '—'}</td>
                        <td>
                          {rec.photos && rec.photos.length ? (
                            <div className="flex items-center gap-1">
                              {rec.photos.map((src, index) => (
                                <button
                                  key={`${index}-${src.slice(-10)}`}
                                  type="button"
                                  onClick={() => setPreview(src)}
                                  className="w-9 h-9 border border-line2 bg-surface2 block"
                                  aria-label="放大预览"
                                >
                                  <img src={src} alt="凭证" className="w-full h-full object-cover" />
                                </button>
                              ))}
                            </div>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td>
                          <IconButton
                            title="删除记录"
                            disabled={!writable}
                            onClick={() =>
                              setPendingDelete({
                                kind,
                                id: rec.id,
                                label: `${fmtDate(rec.date)} ${kind === 'income' ? '收入' : '支出'} ¥${money(rec.amount)}`,
                              })
                            }
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </IconButton>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableWrap>
            )}
          </div>

          <div className="mt-6">
            <SectionTitle right={<span className="text-[12px] text-ink3 num">共 {totals.expenseCount} 笔支出</span>}>
              支出统计
            </SectionTitle>
            <div className="grid gap-4 xl:grid-cols-3">
              <Card>
                <CardHead title="按费用类别" desc="支出构成" />
                <div className="p-4">
                  <BarList items={byCat} format={(v) => money(v)} emptyText="暂无支出记录" />
                </div>
              </Card>
              <Card>
                <CardHead title="按收款人" desc="支付对象汇总" />
                <div className="p-4">
                  <BarList items={byPayee} format={(v) => money(v)} emptyText="暂无支出记录" />
                </div>
              </Card>
              <Card>
                <CardHead title="按施工阶段" desc="各阶段成本投入" />
                <div className="p-4">
                  <BarList items={byStage} format={(v) => money(v)} emptyText="暂无支出记录" />
                </div>
              </Card>
            </div>
          </div>

          {dirty && (
            <div className="mt-4 text-[12px] text-ink3">当前有未保存的修改，点击右上角「保存」后才会同步到服务器。</div>
          )}
        </>
      )}

      <Modal open={!!preview} title="凭证预览" onClose={() => setPreview(null)} width="max-w-3xl">
        {preview && <img src={preview} alt="凭证预览" className="w-full h-auto" />}
      </Modal>

      <Confirm
        open={!!pendingDelete}
        title="删除记录"
        message={`确认删除这条记录（${pendingDelete?.label || ''}）？删除后需重新录入。`}
        confirmText="删除"
        danger
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete) {
            removeRecord(pendingDelete.kind, pendingDelete.id)
            toast.ok('记录已删除，记得保存')
          }
          setPendingDelete(null)
        }}
      />
    </>
  )
}
