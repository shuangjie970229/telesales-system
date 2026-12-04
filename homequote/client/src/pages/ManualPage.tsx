import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ListPlus, Plus, Save, Search, Trash2, Upload } from 'lucide-react'
import { api, ApiError, errorMessage, qs } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { useProjects } from '@/lib/project'
import { useToast } from '@/lib/toast'
import { today, toNumber, uid } from '@/lib/format'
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
  NumberInput,
  PageHeader,
  SectionTitle,
  Select,
  TableWrap,
} from '@/components/ui'
import { PrintSheet, PrintToolbar, usePrint } from '@/components/Print'
import type {
  AuxMaterialItem,
  MainMaterialItem,
  ManualDoc,
  ManualSheet,
  MaterialRow,
  ModuleEnvelope,
  Quote,
  QuoteEnvelope,
  SupplierItem,
} from '@/types'
import { aggregateMaterials } from '@shared/calc'

type ManualRowBase = ManualSheet['rows'][number]

interface ManualRowEx extends ManualRowBase {
  supplierId?: string
}

interface ManualSheetEx extends Omit<ManualSheet, 'rows'> {
  rows: ManualRowEx[]
}

/** ManualDoc 未定义 LOGO 缩放与偏移字段，这里按需扩展后随模块数据一起保存 */
interface ManualDocEx extends Omit<ManualDoc, 'sheets'> {
  sheets: ManualSheetEx[]
  logoScale?: number
  logoX?: number
  logoY?: number
}

interface ManualSheetRaw extends Omit<ManualSheet, 'rows'> {
  rows?: Array<Partial<ManualRowEx>>
}

interface ManualDocRaw extends Omit<ManualDoc, 'sheets'> {
  sheets?: ManualSheetRaw[]
  logoScale?: number
  logoX?: number
  logoY?: number
}

type LibItem = MainMaterialItem | AuxMaterialItem

const HEX = /^#[0-9a-fA-F]{6}$/
const DEFAULT_CODE_COLOR = '#8C6A43'

const toRow = (raw: Partial<ManualRowEx> | undefined): ManualRowEx => ({
  key: raw?.key || uid('row'),
  materialId: String(raw?.materialId ?? ''),
  name: String(raw?.name ?? ''),
  spec: String(raw?.spec ?? ''),
  unit: String(raw?.unit ?? ''),
  brand: String(raw?.brand ?? ''),
  qty: toNumber(raw?.qty, 0),
  supplierId: raw?.supplierId ? String(raw.supplierId) : undefined,
  supplierName: String(raw?.supplierName ?? ''),
  contact: String(raw?.contact ?? ''),
  phone: String(raw?.phone ?? ''),
  address: String(raw?.address ?? ''),
  code: String(raw?.code ?? ''),
})

const toSupplierMap = (list: SupplierItem[]) => new Map(list.map((s) => [s.id, s]))

const toMaterialMap = (main: MainMaterialItem[], aux: AuxMaterialItem[]) => {
  const map = new Map<string, LibItem>()
  for (const item of main) map.set(item.id, item)
  for (const item of aux) map.set(item.id, item)
  return map
}

/** 供应商信息一律由供应商库带出，不接受手工覆盖 */
const applySupplier = (
  row: ManualRowEx,
  materials: Map<string, LibItem>,
  suppliers: Map<string, SupplierItem>,
): ManualRowEx => {
  const supplierId = row.supplierId || materials.get(row.materialId)?.supplierId || ''
  if (!supplierId) return row
  const supplier = suppliers.get(supplierId)
  if (!supplier) return { ...row, supplierId }
  return {
    ...row,
    supplierId,
    supplierName: supplier.name || '',
    contact: supplier.contact || '',
    phone: supplier.phone || '',
    address: supplier.address || '',
  }
}

const buildQuoteRow = (
  material: MaterialRow,
  index: number,
  materials: Map<string, LibItem>,
  suppliers: Map<string, SupplierItem>,
): ManualRowEx => {
  const lib = materials.get(material.refId)
  const row: ManualRowEx = {
    key: material.key || uid('row'),
    materialId: material.refId || '',
    name: material.name || lib?.name || '',
    spec: material.spec || lib?.spec || '',
    unit: material.unit || lib?.unit || '',
    brand: material.brand || lib?.brand || '',
    qty: material.qty,
    supplierId: material.supplierId || lib?.supplierId || '',
    supplierName: '',
    contact: '',
    phone: '',
    address: '',
    code: String(index + 1),
  }
  return applySupplier(row, materials, suppliers)
}

const buildLibRow = (
  item: LibItem,
  index: number,
  suppliers: Map<string, SupplierItem>,
): ManualRowEx => {
  const supplier = suppliers.get(item.supplierId || '')
  return {
    key: uid('row'),
    materialId: item.id,
    name: item.name || '',
    spec: item.spec || '',
    unit: item.unit || '',
    brand: item.brand || '',
    qty: 1,
    supplierId: item.supplierId || '',
    supplierName: supplier?.name || '',
    contact: supplier?.contact || '',
    phone: supplier?.phone || '',
    address: supplier?.address || '',
    code: String(index + 1),
  }
}

const normalizeDoc = (raw: ManualDocRaw | undefined): ManualDocEx => {
  const src = raw || { logo: '', footer: '', codeColor: DEFAULT_CODE_COLOR, sheets: [] }
  const sheets: ManualSheetEx[] = Array.isArray(src.sheets)
    ? src.sheets.map((sheet) => ({
        id: sheet?.id || uid('sheet'),
        name: String(sheet?.name || '未命名物料表'),
        kind: sheet?.kind === 'aux' ? ('aux' as const) : ('main' as const),
        rows: Array.isArray(sheet?.rows) ? sheet.rows.map((row) => toRow(row)) : [],
      }))
    : []
  return {
    logo: src.logo || '',
    footer: src.footer || '',
    codeColor: HEX.test(src.codeColor || '') ? src.codeColor : DEFAULT_CODE_COLOR,
    sheets,
    logoScale: toNumber(src.logoScale, 1),
    logoX: toNumber(src.logoX, 0),
    logoY: toNumber(src.logoY, 0),
  }
}

const ACCEPT = ['image/jpeg', 'image/png', 'image/webp']
const MAX_BYTES = 8 * 1024 * 1024

const loadImage = (file: File) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      resolve(img)
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('图片读取失败'))
    }
    img.src = url
  })

/** 按契约压缩：长边 ≤ 1200px，JPEG 质量 0.8（PNG / WEBP 保留透明），尽量控制在 200KB 内 */
const compressImage = async (file: File): Promise<string> => {
  const img = await loadImage(file)
  const alpha = file.type === 'image/png' || file.type === 'image/webp'
  const type = alpha ? 'image/png' : 'image/jpeg'
  const steps: Array<[number, number]> = [
    [1200, 0.8],
    [1000, 0.7],
    [800, 0.6],
    [600, 0.5],
  ]
  let out = ''
  for (const [edge, quality] of steps) {
    const k = Math.min(1, edge / Math.max(img.width, img.height))
    const w = Math.max(1, Math.round(img.width * k))
    const h = Math.max(1, Math.round(img.height * k))
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('当前浏览器不支持图片处理')
    if (!alpha) {
      ctx.fillStyle = '#FFFFFF'
      ctx.fillRect(0, 0, w, h)
    }
    ctx.drawImage(img, 0, 0, w, h)
    out = canvas.toDataURL(type, quality)
    if (out.length <= 200 * 1024 * 1.37) break
  }
  return out
}

function ColorField({
  label,
  value,
  onChange,
  disabled,
}: {
  label: string
  value: string
  onChange: (next: string) => void
  disabled?: boolean
}) {
  return (
    <Field label={label}>
      <div className="flex items-center gap-2">
        <input
          type="color"
          value={HEX.test(value || '') ? value : DEFAULT_CODE_COLOR}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value)}
          className="h-9 w-12 shrink-0 border border-line2 bg-surface p-1 cursor-pointer disabled:cursor-not-allowed"
          style={{ borderRadius: 2 }}
        />
        <Input value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled} placeholder={DEFAULT_CODE_COLOR} />
      </div>
    </Field>
  )
}

const PRINT_HEAD = ['物料代码', '名称', '规格', '品牌', '单位', '数量', '供应商', '联系人', '电话', '地址']

export default function ManualPage() {
  const { can } = useAuth()
  const { current, currentId } = useProjects()
  const toast = useToast()
  const navigate = useNavigate()
  const print = usePrint()
  const editable = can('template', 'rw')

  const [doc, setDoc] = useState<ManualDocEx | null>(null)
  const [version, setVersion] = useState(0)
  const [loading, setLoading] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [saving, setSaving] = useState(false)
  const [quote, setQuote] = useState<Quote | null>(null)
  const [quoteError, setQuoteError] = useState('')
  const [suppliers, setSuppliers] = useState<SupplierItem[]>([])
  const [mains, setMains] = useState<MainMaterialItem[]>([])
  const [auxes, setAuxes] = useState<AuxMaterialItem[]>([])
  const [genOpen, setGenOpen] = useState(false)
  const [deleteSheetId, setDeleteSheetId] = useState('')
  const [picker, setPicker] = useState<{ sheetId: string; q: string; selected: string[] } | null>(null)
  const [newSheet, setNewSheet] = useState<{ open: boolean; name: string; kind: 'main' | 'aux' }>({
    open: false,
    name: '',
    kind: 'main',
  })
  const fileRef = useRef<HTMLInputElement>(null)

  const supplierMap = useMemo(() => toSupplierMap(suppliers), [suppliers])
  const materialMap = useMemo(() => toMaterialMap(mains, auxes), [mains, auxes])

  const load = useCallback(async () => {
    if (!currentId) {
      setDoc(null)
      setQuote(null)
      return
    }
    setLoading(true)
    setLoadError('')
    setQuoteError('')
    try {
      const [manualRes, supplierRes, mainRes, auxRes] = await Promise.all([
        api.get<ModuleEnvelope<ManualDoc>>(`/api/modules/manual${qs({ projectId: currentId })}`),
        api.get<ModuleEnvelope<SupplierItem[]>>('/api/modules/supplier').catch(() => null),
        api.get<ModuleEnvelope<MainMaterialItem[]>>('/api/modules/main').catch(() => null),
        api.get<ModuleEnvelope<AuxMaterialItem[]>>('/api/modules/aux').catch(() => null),
      ])
      const supplierList = supplierRes && Array.isArray(supplierRes.data) ? supplierRes.data : []
      const mainList = mainRes && Array.isArray(mainRes.data) ? mainRes.data : []
      const auxList = auxRes && Array.isArray(auxRes.data) ? auxRes.data : []
      setSuppliers(supplierList)
      setMains(mainList)
      setAuxes(auxList)
      setVersion(manualRes.version)
      const next = normalizeDoc(manualRes.data)
      const sups = toSupplierMap(supplierList)
      const mats = toMaterialMap(mainList, auxList)
      setDoc({
        ...next,
        sheets: next.sheets.map((sheet) => ({
          ...sheet,
          rows: sheet.rows.map((row) => applySupplier(row, mats, sups)),
        })),
      })
    } catch (err) {
      setLoadError(errorMessage(err))
      setDoc(null)
    } finally {
      setLoading(false)
    }

    try {
      const res = await api.get<QuoteEnvelope>(`/api/quotes/${currentId}`)
      setQuote(res.data)
    } catch (err) {
      setQuote(null)
      setQuoteError(errorMessage(err))
    }
  }, [currentId])

  useEffect(() => {
    void load()
  }, [load])

  const pickerSheet = useMemo(
    () => (doc && picker ? doc.sheets.find((s) => s.id === picker.sheetId) || null : null),
    [doc, picker],
  )

  const candidates = useMemo(() => {
    if (!picker || !pickerSheet) return []
    const lib = pickerSheet.kind === 'aux' ? auxes : mains
    const q = picker.q.trim().toLowerCase()
    if (!q) return lib
    return lib.filter((item) => `${item.name} ${item.spec} ${item.brand} ${item.cat}`.toLowerCase().includes(q))
  }, [picker, pickerSheet, auxes, mains])

  const totalRows = useMemo(
    () => (doc ? doc.sheets.reduce((sum, sheet) => sum + sheet.rows.length, 0) : 0),
    [doc],
  )

  const hasGenerated = useMemo(
    () =>
      !!doc &&
      doc.sheets.some((sheet) => (sheet.id === 'gen-main' || sheet.id === 'gen-aux') && sheet.rows.length > 0),
    [doc],
  )

  const save = async () => {
    if (!doc || !currentId || !editable) return
    setSaving(true)
    try {
      const res = await api.put<ModuleEnvelope<ManualDoc>>(`/api/modules/manual${qs({ projectId: currentId })}`, {
        data: doc,
        version,
      })
      setDoc(normalizeDoc(res.data))
      setVersion(res.version)
      toast.ok('物料手册已保存')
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

  const updateRow = (sheetId: string, rowKey: string, patch: Partial<ManualRowEx>) =>
    setDoc((prev) =>
      prev
        ? {
            ...prev,
            sheets: prev.sheets.map((sheet) =>
              sheet.id === sheetId
                ? { ...sheet, rows: sheet.rows.map((row) => (row.key === rowKey ? { ...row, ...patch } : row)) }
                : sheet,
            ),
          }
        : prev,
    )

  const removeRow = (sheetId: string, rowKey: string) =>
    setDoc((prev) =>
      prev
        ? {
            ...prev,
            sheets: prev.sheets.map((sheet) =>
              sheet.id === sheetId ? { ...sheet, rows: sheet.rows.filter((row) => row.key !== rowKey) } : sheet,
            ),
          }
        : prev,
    )

  const renumber = (sheetId: string) =>
    setDoc((prev) =>
      prev
        ? {
            ...prev,
            sheets: prev.sheets.map((sheet) =>
              sheet.id === sheetId
                ? { ...sheet, rows: sheet.rows.map((row, index) => ({ ...row, code: String(index + 1) })) }
                : sheet,
            ),
          }
        : prev,
    )

  const removeSheet = (sheetId: string) =>
    setDoc((prev) => (prev ? { ...prev, sheets: prev.sheets.filter((sheet) => sheet.id !== sheetId) } : prev))

  const generate = () => {
    if (!doc || !quote) return
    const rows = aggregateMaterials(quote)
    const nextSheets = [...doc.sheets]
    const upsert = (id: string, name: string, kind: 'main' | 'aux', list: MaterialRow[]) => {
      const built = list.map((material, index) => buildQuoteRow(material, index, materialMap, supplierMap))
      const index = nextSheets.findIndex((sheet) => sheet.id === id)
      if (index >= 0) nextSheets[index] = { ...nextSheets[index], name, kind, rows: built }
      else nextSheets.push({ id, name, kind, rows: built })
    }
    const mainRows = rows.filter((row) => row.type === 'main')
    const auxRows = rows.filter((row) => row.type === 'aux')
    upsert('gen-main', '主材表', 'main', mainRows)
    upsert('gen-aux', '辅材表', 'aux', auxRows)
    setDoc({ ...doc, sheets: nextSheets })
    toast.ok(`已生成主材 ${mainRows.length} 行、辅材 ${auxRows.length} 行，保存后生效`)
  }

  const onGenerate = () => {
    if (!quote) {
      toast.err('无法读取项目报价，无法生成物料表')
      return
    }
    if (hasGenerated) setGenOpen(true)
    else generate()
  }

  const createSheet = () => {
    const name = newSheet.name.trim()
    if (!name) {
      toast.err('请填写物料表名称')
      return
    }
    setDoc((prev) =>
      prev
        ? { ...prev, sheets: [...prev.sheets, { id: uid('sheet'), name, kind: newSheet.kind, rows: [] }] }
        : prev,
    )
    setNewSheet({ open: false, name: '', kind: 'main' })
    toast.ok('物料表已创建')
  }

  const addPicked = () => {
    if (!doc || !picker || !pickerSheet) return
    const lib = pickerSheet.kind === 'aux' ? auxes : mains
    const rows = [...pickerSheet.rows]
    let added = 0
    for (const id of picker.selected) {
      const item = lib.find((x) => x.id === id)
      if (!item || rows.some((row) => row.materialId === item.id)) continue
      rows.push(buildLibRow(item, rows.length, supplierMap))
      added += 1
    }
    setDoc({ ...doc, sheets: doc.sheets.map((sheet) => (sheet.id === pickerSheet.id ? { ...sheet, rows } : sheet)) })
    setPicker(null)
    toast.ok(added > 0 ? `已加入 ${added} 行物料` : '所选物料已在表中')
  }

  const onPickLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (!ACCEPT.includes(file.type)) {
      toast.err('仅支持 JPG / PNG / WEBP 图片')
      return
    }
    if (file.size > MAX_BYTES) {
      toast.err('图片大小不能超过 8MB')
      return
    }
    try {
      const dataUrl = await compressImage(file)
      setDoc((prev) => (prev ? { ...prev, logo: dataUrl } : prev))
      toast.ok('LOGO 已载入，保存后生效')
    } catch (err) {
      toast.err(errorMessage(err))
    }
  }

  if (!currentId) {
    return (
      <div>
        <PageHeader
          eyebrow="MATERIAL MANUAL"
          title="物料手册"
          desc="按项目汇总主材与辅材清单，自动带出供应商信息，可直接打印或导出 PDF 交给施工与采购。"
        />
        <Empty
          title="尚未选择项目"
          desc="物料手册按项目保存。请先在页面顶部选择当前项目，或前往工程项目新建一个项目。"
          action={
            <Button variant="primary" onClick={() => navigate('/projects')}>
              前往工程项目
            </Button>
          }
        />
      </div>
    )
  }

  if (loading) return <Loading text="正在加载物料手册" />

  if (!doc || loadError) {
    return (
      <Empty
        title="物料手册加载失败"
        desc={loadError || '请稍后重试'}
        action={<Button onClick={() => void load()}>重新加载</Button>}
      />
    )
  }

  return (
    <div>
      <PageHeader
        eyebrow="MATERIAL MANUAL"
        title="物料手册"
        desc="按项目汇总主材与辅材清单，供应商信息由供应商库自动带出，可直接打印或导出 PDF。"
        actions={
          <>
            <Button variant="primary" loading={saving} disabled={!editable} onClick={() => void save()}>
              <Save className="w-3.5 h-3.5" />
              保存
            </Button>
            {doc.sheets.length > 0 && <PrintToolbar landscape onPrint={() => print({ landscape: true })} />}
          </>
        }
      />

      {!editable && (
        <div className="mb-4 border border-line2 bg-surface2 px-3.5 py-2.5 text-[13px] text-ink2">
          当前为只读权限，可查看与打印手册；如需编辑，请联系主账号在「团队管理」中开通模板管理的写入权限。
        </div>
      )}

      <SectionTitle>手册配置</SectionTitle>

      <Card className="mb-5">
        <CardHead title="LOGO、页脚与代码颜色" desc="对所有物料表生效；图片支持 JPG / PNG / WEBP，单张不超过 8MB。" />
        <div className="p-4 space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="h-16 w-32 border border-line bg-surface2 flex items-center justify-center overflow-hidden">
              {doc.logo ? (
                <img src={doc.logo} alt="LOGO" className="max-h-full max-w-full object-contain" />
              ) : (
                <span className="text-[12px] text-ink3">未上传</span>
              )}
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => void onPickLogo(e)}
            />
            <div className="flex items-center gap-2">
              <Button size="sm" disabled={!editable} onClick={() => fileRef.current?.click()}>
                <Upload className="w-3.5 h-3.5" />
                上传图片
              </Button>
              <Button
                size="sm"
                disabled={!editable || !doc.logo}
                onClick={() => setDoc((prev) => (prev ? { ...prev, logo: '', logoScale: 1, logoX: 0, logoY: 0 } : prev))}
              >
                重置
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Field label="缩放" hint="1 为原始大小">
              <NumberInput
                value={doc.logoScale ?? 1}
                step="0.05"
                min={0.2}
                max={3}
                disabled={!editable}
                onChange={(v) => setDoc((prev) => (prev ? { ...prev, logoScale: v } : prev))}
              />
            </Field>
            <Field label="左右偏移（px）">
              <NumberInput
                value={doc.logoX ?? 0}
                step="1"
                disabled={!editable}
                onChange={(v) => setDoc((prev) => (prev ? { ...prev, logoX: v } : prev))}
              />
            </Field>
            <Field label="上下偏移（px）">
              <NumberInput
                value={doc.logoY ?? 0}
                step="1"
                disabled={!editable}
                onChange={(v) => setDoc((prev) => (prev ? { ...prev, logoY: v } : prev))}
              />
            </Field>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-[1fr_240px] gap-3">
            <Field label="页脚文字">
              <Input
                value={doc.footer}
                disabled={!editable}
                placeholder="例如：本手册仅供内部采购与施工使用"
                onChange={(e) => setDoc((prev) => (prev ? { ...prev, footer: e.target.value } : prev))}
              />
            </Field>
            <ColorField
              label="物料代码颜色"
              value={doc.codeColor}
              disabled={!editable}
              onChange={(v) => setDoc((prev) => (prev ? { ...prev, codeColor: v } : prev))}
            />
          </div>
        </div>
      </Card>

      <SectionTitle
        right={
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" disabled={!editable} onClick={onGenerate}>
              <ListPlus className="w-3.5 h-3.5" />
              从项目已用物料生成
            </Button>
            <Button
              size="sm"
              variant="accent"
              disabled={!editable}
              onClick={() => setNewSheet({ open: true, name: '', kind: 'main' })}
            >
              <Plus className="w-3.5 h-3.5" />
              新建物料表
            </Button>
          </div>
        }
      >
        物料表
      </SectionTitle>

      {quoteError && (
        <div className="mb-3 border border-line2 bg-surface2 px-3.5 py-2 text-[12px] text-ink2">
          无法读取项目报价（{quoteError}），「从项目已用物料生成」不可用；仍可手工新建物料表并从物料库添加。
        </div>
      )}

      {doc.sheets.length === 0 ? (
        <Empty
          title="还没有物料表"
          desc="可以从当前项目的报价单聚合已用主材 / 辅材，也可以新建自定义物料表并从物料库勾选物料。"
          action={
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button disabled={!editable} onClick={onGenerate}>
                <ListPlus className="w-3.5 h-3.5" />
                从项目已用物料生成
              </Button>
              <Button
                variant="accent"
                disabled={!editable}
                onClick={() => setNewSheet({ open: true, name: '', kind: 'main' })}
              >
                <Plus className="w-3.5 h-3.5" />
                新建物料表
              </Button>
            </div>
          }
        />
      ) : (
        <div className="space-y-4 mb-6">
          {doc.sheets.map((sheet) => (
            <Card key={sheet.id}>
              <CardHead
                title={
                  <span className="flex items-center gap-2">
                    {sheet.name}
                    <Badge tone="neutral">{sheet.kind === 'aux' ? '辅材' : '主材'}</Badge>
                  </span>
                }
                desc={`${sheet.rows.length} 行物料`}
                actions={
                  <>
                    <Button
                      size="sm"
                      disabled={!editable}
                      onClick={() => setPicker({ sheetId: sheet.id, q: '', selected: [] })}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      从物料库添加
                    </Button>
                    <Button size="sm" disabled={!editable || sheet.rows.length === 0} onClick={() => renumber(sheet.id)}>
                      行号编码
                    </Button>
                    <Button size="sm" variant="danger" disabled={!editable} onClick={() => setDeleteSheetId(sheet.id)}>
                      <Trash2 className="w-3.5 h-3.5" />
                      删除表
                    </Button>
                  </>
                }
              />
              <div className="p-4">
                {sheet.rows.length === 0 ? (
                  <Empty
                    title="这张表还没有物料行"
                    desc="点击「从物料库添加」搜索并勾选物料，或删除这张表。"
                    action={
                      <Button
                        size="sm"
                        disabled={!editable}
                        onClick={() => setPicker({ sheetId: sheet.id, q: '', selected: [] })}
                      >
                        <Plus className="w-3.5 h-3.5" />
                        从物料库添加
                      </Button>
                    }
                  />
                ) : (
                  <TableWrap>
                    <table className="table">
                      <thead>
                        <tr>
                          <th className="w-24">物料代码</th>
                          <th>名称</th>
                          <th>规格</th>
                          <th>品牌</th>
                          <th>单位</th>
                          <th className="w-28">数量</th>
                          <th>供应商</th>
                          <th>联系人</th>
                          <th>电话</th>
                          <th>地址</th>
                          <th className="w-12" />
                        </tr>
                      </thead>
                      <tbody>
                        {sheet.rows.map((row) => (
                          <tr key={row.key}>
                            <td>
                              <Input
                                small
                                value={row.code}
                                disabled={!editable}
                                onChange={(e) => updateRow(sheet.id, row.key, { code: e.target.value })}
                              />
                            </td>
                            <td>{row.name || '—'}</td>
                            <td>{row.spec || '—'}</td>
                            <td>{row.brand || '—'}</td>
                            <td>{row.unit || '—'}</td>
                            <td>
                              <NumberInput
                                small
                                value={row.qty}
                                step="0.01"
                                min={0}
                                disabled={!editable}
                                onChange={(v) => updateRow(sheet.id, row.key, { qty: v })}
                              />
                            </td>
                            <td className="text-ink2">{row.supplierName || '—'}</td>
                            <td className="text-ink2">{row.contact || '—'}</td>
                            <td className="text-ink2 num">{row.phone || '—'}</td>
                            <td className="text-ink2">{row.address || '—'}</td>
                            <td>
                              <IconButton
                                title="删除该行"
                                disabled={!editable}
                                onClick={() => removeRow(sheet.id, row.key)}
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
            </Card>
          ))}
        </div>
      )}

      {doc.sheets.length > 0 && (
        <>
          <SectionTitle>A4 打印预览</SectionTitle>
          <Card>
            <CardHead
              title="打印预览"
              desc={`${doc.sheets.length} 张物料表 · ${totalRows} 行物料 · A4 横向`}
              actions={<span className="text-[12px] text-ink3">{current?.name || ''}</span>}
            />
            <div className="p-4 bg-paper overflow-x-auto">
              <PrintSheet landscape className="text-ink">
                {doc.sheets.map((sheet) => (
                  <section key={sheet.id} className="mb-8">
                    <div className="pb-3 mb-3 border-b-2" style={{ borderColor: doc.codeColor }}>
                      {doc.logo && (
                        <img
                          src={doc.logo}
                          alt=""
                          className="object-contain mb-2"
                          style={{
                            height: 40,
                            transform: `translate(${doc.logoX ?? 0}px, ${doc.logoY ?? 0}px) scale(${doc.logoScale ?? 1})`,
                            transformOrigin: 'left top',
                          }}
                        />
                      )}
                      <div className="text-[18px] font-semibold" style={{ color: doc.codeColor }}>
                        {sheet.name}
                      </div>
                      <div className="text-[11px] text-ink3 mt-0.5">
                        项目：{current?.name || '—'}
                        {current?.code ? ` · ${current.code}` : ''} · 生成日期 {today()}
                      </div>
                    </div>
                    <table className="table text-[11px]">
                      <thead>
                        <tr>
                          {PRINT_HEAD.map((head) => (
                            <th key={head} style={{ background: doc.codeColor, color: '#FFFFFF' }}>
                              {head}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {sheet.rows.length === 0 && (
                          <tr>
                            <td colSpan={PRINT_HEAD.length} className="text-ink3">
                              暂无物料行
                            </td>
                          </tr>
                        )}
                        {sheet.rows.map((row) => (
                          <tr key={row.key}>
                            <td className="num font-medium" style={{ color: doc.codeColor }}>
                              {row.code || '—'}
                            </td>
                            <td>{row.name || '—'}</td>
                            <td>{row.spec || '—'}</td>
                            <td>{row.brand || '—'}</td>
                            <td>{row.unit || '—'}</td>
                            <td className="num text-right">{row.qty}</td>
                            <td>{row.supplierName || '—'}</td>
                            <td>{row.contact || '—'}</td>
                            <td className="num">{row.phone || '—'}</td>
                            <td>{row.address || '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </section>
                ))}
                {doc.footer && (
                  <div className="pt-2 border-t border-line text-center text-[11px] text-ink3">{doc.footer}</div>
                )}
              </PrintSheet>
            </div>
          </Card>
        </>
      )}

      <Modal
        open={!!picker}
        title={`从物料库添加${pickerSheet ? ` · ${pickerSheet.name}` : ''}`}
        width="max-w-3xl"
        onClose={() => setPicker(null)}
        footer={
          <>
            <Button onClick={() => setPicker(null)}>取消</Button>
            <Button variant="primary" disabled={!picker || picker.selected.length === 0} onClick={addPicked}>
              加入所选（{picker?.selected.length || 0}）
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-ink3 absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={picker?.q || ''}
              placeholder="搜索名称、规格、品牌或分类"
              className="pl-8"
              onChange={(e) => setPicker((prev) => (prev ? { ...prev, q: e.target.value } : prev))}
            />
          </div>
          {candidates.length === 0 ? (
            <Empty
              title="没有匹配的物料"
              desc={`当前物料库（${pickerSheet?.kind === 'aux' ? '辅材' : '主材'}）中没有可选物料，请先在物料管理中维护。`}
            />
          ) : (
            <TableWrap>
              <table className="table">
                <thead>
                  <tr>
                    <th className="w-10" />
                    <th>名称</th>
                    <th>规格</th>
                    <th>品牌</th>
                    <th>单位</th>
                    <th>供应商</th>
                  </tr>
                </thead>
                <tbody>
                  {candidates.map((item) => {
                    const checked = !!picker?.selected.includes(item.id)
                    return (
                      <tr key={item.id}>
                        <td>
                          <input
                            type="checkbox"
                            checked={checked}
                            className="w-4 h-4 accent-accent cursor-pointer"
                            onChange={(e) =>
                              setPicker((prev) => {
                                if (!prev) return prev
                                const selected = e.target.checked
                                  ? [...prev.selected, item.id]
                                  : prev.selected.filter((id) => id !== item.id)
                                return { ...prev, selected }
                              })
                            }
                          />
                        </td>
                        <td>{item.name}</td>
                        <td>{item.spec || '—'}</td>
                        <td>{item.brand || '—'}</td>
                        <td>{item.unit || '—'}</td>
                        <td className="text-ink2">{supplierMap.get(item.supplierId || '')?.name || '—'}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </TableWrap>
          )}
        </div>
      </Modal>

      <Modal
        open={newSheet.open}
        title="新建物料表"
        width="max-w-md"
        onClose={() => setNewSheet({ open: false, name: '', kind: 'main' })}
        footer={
          <>
            <Button onClick={() => setNewSheet({ open: false, name: '', kind: 'main' })}>取消</Button>
            <Button variant="primary" onClick={createSheet}>
              创建
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label="物料表名称" required>
            <Input
              value={newSheet.name}
              placeholder="例如：主卧定制柜体"
              onChange={(e) => setNewSheet((prev) => ({ ...prev, name: e.target.value }))}
            />
          </Field>
          <Field label="物料类型" hint="决定「从物料库添加」时检索主材库还是辅材库">
            <Select
              value={newSheet.kind}
              onChange={(e) =>
                setNewSheet((prev) => ({ ...prev, kind: e.target.value === 'aux' ? 'aux' : 'main' }))
              }
              options={[
                { value: 'main', label: '主材表' },
                { value: 'aux', label: '辅材表' },
              ]}
            />
          </Field>
        </div>
      </Modal>

      <Confirm
        open={genOpen}
        title="重新生成物料表"
        message="将用当前项目报价中的已用物料覆盖已有的「主材表」「辅材表」，手工调整的数量与代码会丢失。"
        confirmText="重新生成"
        danger
        onCancel={() => setGenOpen(false)}
        onConfirm={() => {
          setGenOpen(false)
          generate()
        }}
      />

      <Confirm
        open={!!deleteSheetId}
        title="删除物料表"
        message="删除后该表的全部物料行会一并移除，保存后生效。"
        confirmText="删除"
        danger
        onCancel={() => setDeleteSheetId('')}
        onConfirm={() => {
          if (deleteSheetId) removeSheet(deleteSheetId)
          setDeleteSheetId('')
        }}
      />
    </div>
  )
}
