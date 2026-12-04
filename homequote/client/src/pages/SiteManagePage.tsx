import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowDown,
  ArrowUp,
  Camera,
  ChevronDown,
  ChevronRight,
  Image as ImageIcon,
  Lock,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  X,
} from 'lucide-react'
import { api, ApiError, errorMessage, qs } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { useProjects } from '@/lib/project'
import { useToast } from '@/lib/toast'
import { fmtDate, pct, today, uid } from '@/lib/format'
import {
  Badge,
  Button,
  Card,
  CardHead,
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
  Stat,
  Textarea,
  Toggle,
} from '@/components/ui'
import type { ModuleEnvelope, SiteChecklist, SiteStage, SiteTask } from '@/types'
import { ISSUE_STATUS, PROJECT_STATUS, addDays, diffDays, num, siteProgress, stageDone } from '@shared/calc'

type SiteIssue = SiteTask['issues'][number]

const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const MAX_PHOTO_BYTES = 8 * 1024 * 1024
const MAX_TASK_PHOTOS = 4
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

const normalizeSite = (data: Partial<SiteChecklist> | undefined): SiteChecklist => {
  const startDate = String(data?.startDate || today()).slice(0, 10)
  const stages = Array.isArray(data?.stages) ? data.stages : []
  return {
    startDate,
    status: data?.status || PROJECT_STATUS[0],
    excludeDesign: !!data?.excludeDesign,
    stages: stages.map((st, i) => ({
      key: st?.key || `stage-${i}`,
      name: st?.name || '未命名阶段',
      optional: st?.optional,
      order: i,
      tasks: (Array.isArray(st?.tasks) ? st.tasks : []).map((t, j) => ({
        id: t?.id || uid('task'),
        name: t?.name || '未命名任务',
        start: String(t?.start || startDate).slice(0, 10),
        days: Math.max(1, Math.round(num(t?.days, 1))),
        done: !!t?.done,
        record: t?.record || '',
        issues: Array.isArray(t?.issues) ? t.issues : [],
        photos: Array.isArray(t?.photos) ? t.photos : [],
        order: j,
      })),
    })),
    logs: Array.isArray(data?.logs) ? data.logs : [],
  }
}

const options = (list: string[]) => list.map((v) => ({ value: v, label: v }))

function PhotoField({
  photos,
  disabled,
  onPick,
  onRemove,
  onPreview,
}: {
  photos: string[]
  disabled: boolean
  onPick: (files: FileList) => void
  onRemove: (index: number) => void
  onPreview: (src: string) => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const full = photos.length >= MAX_TASK_PHOTOS
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        {photos.map((src, index) => (
          <div key={`${index}-${src.slice(-12)}`} className="relative w-20 h-20 border border-line2 bg-surface2">
            <button type="button" className="w-full h-full block" onClick={() => onPreview(src)} aria-label="放大预览">
              <img src={src} alt="现场照片" className="w-full h-full object-cover" />
            </button>
            {!disabled && (
              <button
                type="button"
                onClick={() => onRemove(index)}
                className="absolute top-0.5 right-0.5 w-5 h-5 flex items-center justify-center bg-surface border border-line2 text-ink3 hover:text-err"
                aria-label="删除照片"
                title="删除照片"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        ))}
        {!disabled && (
          <button
            type="button"
            disabled={full}
            onClick={() => inputRef.current?.click()}
            className="w-20 h-20 border border-dashed border-line2 text-ink3 hover:text-ink hover:border-ink3 disabled:opacity-50 disabled:cursor-not-allowed flex flex-col items-center justify-center gap-1 text-[11px]"
          >
            <Camera className="w-4 h-4" />
            {full ? '已满 4 张' : '上传照片'}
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
          if (files && files.length) onPick(files)
          e.target.value = ''
        }}
      />
      <div className="text-[11px] text-ink3 mt-1.5">
        最多 {MAX_TASK_PHOTOS} 张，jpg / png / webp，单张不超过 8MB，上传后自动压缩。
      </div>
    </div>
  )
}

function IssueComposer({
  disabled,
  onAdd,
}: {
  disabled: boolean
  onAdd: (draft: { title: string; status: string; note: string; createdAt: string }) => void
}) {
  const toast = useToast()
  const [title, setTitle] = useState('')
  const [status, setStatus] = useState(ISSUE_STATUS[0])
  const [note, setNote] = useState('')
  const [createdAt, setCreatedAt] = useState(() => today())

  const submit = () => {
    if (!title.trim()) {
      toast.err('请填写问题标题')
      return
    }
    onAdd({ title: title.trim(), status, note: note.trim(), createdAt: createdAt || today() })
    setTitle('')
    setNote('')
  }

  return (
    <div className="grid gap-2 md:grid-cols-[1.5fr_120px_1.5fr_140px_auto] items-end">
      <Field label="问题标题">
        <Input
          small
          value={title}
          disabled={disabled}
          placeholder="如：卫生间防水高度不足"
          onChange={(e) => setTitle(e.target.value)}
        />
      </Field>
      <Field label="状态">
        <Select small value={status} disabled={disabled} options={options(ISSUE_STATUS)} onChange={(e) => setStatus(e.target.value)} />
      </Field>
      <Field label="备注">
        <Input small value={note} disabled={disabled} placeholder="处理方式、责任人等" onChange={(e) => setNote(e.target.value)} />
      </Field>
      <Field label="创建日期">
        <Input small type="date" value={createdAt} disabled={disabled} onChange={(e) => setCreatedAt(e.target.value)} />
      </Field>
      <Button size="sm" disabled={disabled} onClick={submit}>
        <Plus className="w-3.5 h-3.5" />
        新增问题
      </Button>
    </div>
  )
}

export default function SiteManagePage() {
  const { current, currentId } = useProjects()
  const { can } = useAuth()
  const toast = useToast()
  const writable = can('sitemanage', 'rw')

  const [site, setSite] = useState<SiteChecklist | null>(null)
  const [version, setVersion] = useState(0)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})
  const [openTasks, setOpenTasks] = useState<Record<string, boolean>>({})
  const [onlyOpenIssues, setOnlyOpenIssues] = useState(false)
  const [preview, setPreview] = useState<string | null>(null)
  const [logAt, setLogAt] = useState(() => today())
  const [logText, setLogText] = useState('')

  const load = useCallback(async () => {
    if (!currentId) {
      setSite(null)
      return
    }
    setLoading(true)
    try {
      const res = await api.get<ModuleEnvelope<SiteChecklist>>(`/api/modules/sitechk${qs({ projectId: currentId })}`)
      setSite(normalizeSite(res.data))
      setVersion(res.version)
      setDirty(false)
      setCollapsed({})
      setOpenTasks({})
    } catch (err) {
      toast.err(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [currentId, toast])

  useEffect(() => {
    void load()
  }, [load])

  const update = useCallback((mutator: (prev: SiteChecklist) => SiteChecklist) => {
    setSite((prev) => (prev ? mutator(prev) : prev))
    setDirty(true)
  }, [])

  const patchStage = (si: number, patch: Partial<SiteStage>) =>
    update((s) => ({ ...s, stages: s.stages.map((st, i) => (i !== si ? st : { ...st, ...patch })) }))

  const patchTask = (si: number, ti: number, patch: Partial<SiteTask>) =>
    update((s) => ({
      ...s,
      stages: s.stages.map((st, i) =>
        i !== si ? st : { ...st, tasks: st.tasks.map((t, j) => (j !== ti ? t : { ...t, ...patch })) },
      ),
    }))

  const moveStage = (si: number, dir: -1 | 1) =>
    update((s) => {
      const target = si + dir
      if (target < 0 || target >= s.stages.length) return s
      const stages = [...s.stages]
      const [moved] = stages.splice(si, 1)
      stages.splice(target, 0, moved)
      return { ...s, stages: stages.map((st, i) => ({ ...st, order: i })) }
    })

  const addTask = (si: number) =>
    update((s) => ({
      ...s,
      stages: s.stages.map((st, i) => {
        if (i !== si) return st
        const last = st.tasks[st.tasks.length - 1]
        const start = last
          ? addDays(String(last.start || s.startDate), Math.max(1, Math.round(num(last.days, 1))))
          : s.startDate
        const task: SiteTask = {
          id: uid('task'),
          name: '新增任务',
          start,
          days: 2,
          done: false,
          record: '',
          issues: [],
          photos: [],
          order: st.tasks.length,
        }
        return { ...st, tasks: [...st.tasks, task] }
      }),
    }))

  const removeTask = (si: number, ti: number) =>
    update((s) => ({
      ...s,
      stages: s.stages.map((st, i) =>
        i !== si ? st : { ...st, tasks: st.tasks.filter((_, j) => j !== ti).map((t, j) => ({ ...t, order: j })) },
      ),
    }))

  const addIssue = (si: number, ti: number, draft: { title: string; status: string; note: string; createdAt: string }) =>
    update((s) => ({
      ...s,
      stages: s.stages.map((st, i) =>
        i !== si
          ? st
          : {
              ...st,
              tasks: st.tasks.map((t, j) =>
                j !== ti
                  ? t
                  : {
                      ...t,
                      issues: [
                        ...t.issues,
                        {
                          id: uid('issue'),
                          title: draft.title,
                          status: draft.status,
                          note: draft.note,
                          createdAt: draft.createdAt,
                        },
                      ],
                    },
              ),
            },
      ),
    }))

  const patchIssue = (si: number, ti: number, issueId: string, patch: Partial<SiteIssue>) =>
    update((s) => ({
      ...s,
      stages: s.stages.map((st, i) =>
        i !== si
          ? st
          : {
              ...st,
              tasks: st.tasks.map((t, j) =>
                j !== ti ? t : { ...t, issues: t.issues.map((it) => (it.id === issueId ? { ...it, ...patch } : it)) },
              ),
            },
      ),
    }))

  const removeIssue = (si: number, ti: number, issueId: string) =>
    update((s) => ({
      ...s,
      stages: s.stages.map((st, i) =>
        i !== si
          ? st
          : { ...st, tasks: st.tasks.map((t, j) => (j !== ti ? t : { ...t, issues: t.issues.filter((it) => it.id !== issueId) })) },
      ),
    }))

  const addPhotos = (si: number, ti: number, urls: string[]) =>
    update((s) => ({
      ...s,
      stages: s.stages.map((st, i) =>
        i !== si
          ? st
          : {
              ...st,
              tasks: st.tasks.map((t, j) =>
                j !== ti ? t : { ...t, photos: [...t.photos, ...urls].slice(0, MAX_TASK_PHOTOS) },
              ),
            },
      ),
    }))

  const removePhoto = (si: number, ti: number, index: number) =>
    update((s) => ({
      ...s,
      stages: s.stages.map((st, i) =>
        i !== si
          ? st
          : { ...st, tasks: st.tasks.map((t, j) => (j !== ti ? t : { ...t, photos: t.photos.filter((_, k) => k !== index) })) },
      ),
    }))

  const pickPhotos = async (si: number, ti: number, task: SiteTask, files: FileList) => {
    const room = MAX_TASK_PHOTOS - task.photos.length
    if (room <= 0) {
      toast.err(`每个任务最多 ${MAX_TASK_PHOTOS} 张照片`)
      return
    }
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
    if (urls.length) {
      addPhotos(si, ti, urls)
      toast.ok(`已添加 ${urls.length} 张照片`)
    }
  }

  const addLog = () => {
    if (!logText.trim()) {
      toast.err('请填写动态内容')
      return
    }
    update((s) => ({
      ...s,
      logs: [...s.logs, { id: uid('log'), at: logAt || today(), text: logText.trim() }],
    }))
    setLogText('')
  }

  const removeLog = (id: string) => update((s) => ({ ...s, logs: s.logs.filter((l) => l.id !== id) }))

  const save = async () => {
    if (!site || !currentId) return
    setSaving(true)
    try {
      const res = await api.put<ModuleEnvelope<SiteChecklist>>(`/api/modules/sitechk${qs({ projectId: currentId })}`, {
        data: site,
        version,
      })
      setVersion(res.version)
      setDirty(false)
      toast.ok('工地清单已保存')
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

  const progress = useMemo(() => siteProgress(site ?? undefined), [site])
  const openIssueCount = useMemo(() => {
    if (!site) return 0
    return site.stages.reduce(
      (n, st) => n + st.tasks.reduce((m, t) => m + t.issues.filter((it) => it.status !== '已完成').length, 0),
      0,
    )
  }, [site])
  const logs = useMemo(() => {
    if (!site) return []
    return site.logs
      .map((log, i) => ({ log, i }))
      .sort((a, b) => (a.log.at === b.log.at ? b.i - a.i : a.log.at < b.log.at ? 1 : -1))
      .map((item) => item.log)
  }, [site])
  const startDays = site ? diffDays(site.startDate, today()) : 0
  const allCollapsed = site ? site.stages.every((st) => collapsed[st.key]) : false

  if (!current) {
    return (
      <>
        <PageHeader eyebrow="SITE" title="工地管理" desc="按项目记录 13 个施工阶段的任务、问题、现场照片与工地动态。" />
        <Empty
          title="尚未选择项目"
          desc="工地管理按项目保存，请先在工程项目中创建或选择一个项目。"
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
        eyebrow="SITE"
        title="工地管理"
        desc="按项目记录 13 个施工阶段的任务、问题、现场照片与工地动态；整体进度与进度表同源。"
        actions={
          <>
            <Button size="sm" onClick={() => void load()} disabled={loading || saving}>
              <RefreshCw className="w-3.5 h-3.5" />
              重新加载
            </Button>
            <Button size="sm" variant="primary" onClick={() => void save()} loading={saving} disabled={!writable || !site}>
              <Save className="w-3.5 h-3.5" />
              保存
            </Button>
          </>
        }
      />

      {!writable && (
        <div className="mb-4 flex items-center gap-2 border border-line2 bg-surface2 px-3 py-2 text-[12px] text-ink2">
          <Lock className="w-3.5 h-3.5 shrink-0" />
          当前账号为只读权限，无法修改工地清单。如需编辑，请联系主账号在「团队管理」中开通。
        </div>
      )}

      {loading && !site ? (
        <Loading text="正在加载工地清单" />
      ) : !site ? (
        <Empty title="工地清单读取失败" desc="请检查网络后重新加载。" action={<Button onClick={() => void load()}>重新加载</Button>} />
      ) : (
        <>
          <div className="grid gap-3 mb-4 sm:grid-cols-2 xl:grid-cols-4">
            <Stat
              label="开工天数"
              value={`${startDays} 天`}
              hint={startDays >= 0 ? `自 ${fmtDate(site.startDate)} 起算` : `距开工还有 ${Math.abs(startDays)} 天`}
            />
            <Stat
              label="整体进度"
              value={pct(progress.rate)}
              hint={`已完成 ${progress.done} / ${progress.total} 个阶段（等权）`}
            />
            <Stat
              label="任务完成率"
              value={pct(progress.taskRate)}
              hint={`已完成 ${progress.doneTasks} / ${progress.totalTasks} 项任务`}
            />
            <Stat label="待处理问题" value={openIssueCount} hint="状态未到「已完成」的工地问题" tone={openIssueCount ? 'warn' : 'neutral'} />
          </div>

          <Card className="mb-5">
            <CardHead
              title="工地概览"
              desc="开工时间与项目状态会同步到进度表与打印件"
              actions={dirty ? <Badge tone="warn">有未保存的修改</Badge> : undefined}
            />
            <div className="grid gap-4 p-4 md:grid-cols-2 xl:grid-cols-4">
              <Field label="开工时间">
                <Input
                  type="date"
                  value={site.startDate}
                  disabled={!writable}
                  onChange={(e) => update((s) => ({ ...s, startDate: e.target.value }))}
                />
              </Field>
              <Field label="项目状态">
                <Select
                  value={site.status}
                  disabled={!writable}
                  options={options(PROJECT_STATUS)}
                  onChange={(e) => update((s) => ({ ...s, status: e.target.value }))}
                />
              </Field>
              <Field label="设计阶段" hint="开启后设计阶段不计入整体进度">
                <div className="h-9 flex items-center">
                  <Toggle
                    checked={site.excludeDesign}
                    disabled={!writable}
                    label="设计阶段不计入"
                    onChange={(next) => update((s) => ({ ...s, excludeDesign: next }))}
                  />
                </div>
              </Field>
              <Field label="口径说明">
                <div className="h-9 flex items-center text-[12px] text-ink3 leading-snug">
                  整体进度 = 已完成阶段数 ÷ 参与阶段数，13 阶段等权。
                </div>
              </Field>
            </div>
            <div className="grid gap-4 border-t border-line p-4 md:grid-cols-2">
              <div>
                <div className="flex items-baseline justify-between gap-3 text-[12px] text-ink2">
                  <span>阶段进度</span>
                  <span className="num text-ink">
                    {progress.done} / {progress.total} · {pct(progress.rate)}
                  </span>
                </div>
                <div className="mt-1.5 h-2 bg-[#EFEBE4]">
                  <div className="h-full bg-accent" style={{ width: `${Math.min(100, progress.rate * 100)}%` }} />
                </div>
              </div>
              <div>
                <div className="flex items-baseline justify-between gap-3 text-[12px] text-ink2">
                  <span>任务进度</span>
                  <span className="num text-ink">
                    {progress.doneTasks} / {progress.totalTasks} · {pct(progress.taskRate)}
                  </span>
                </div>
                <div className="mt-1.5 h-2 bg-[#EFEBE4]">
                  <div className="h-full bg-accent" style={{ width: `${Math.min(100, progress.taskRate * 100)}%` }} />
                </div>
              </div>
            </div>
          </Card>

          <SectionTitle
            right={
              <div className="flex flex-wrap items-center gap-3">
                <Toggle checked={onlyOpenIssues} onChange={setOnlyOpenIssues} label="只看未完成问题" />
                <Button
                  size="sm"
                  onClick={() => {
                    if (!site) return
                    const next: Record<string, boolean> = {}
                    for (const st of site.stages) next[st.key] = !allCollapsed
                    setCollapsed(next)
                  }}
                >
                  {allCollapsed ? '全部展开' : '全部收起'}
                </Button>
              </div>
            }
          >
            阶段与任务
          </SectionTitle>

          <div className="space-y-3">
            {site.stages.map((stage, si) => {
              const done = stageDone(stage)
              const doneTasks = stage.tasks.filter((t) => t.done).length
              const rate = stage.tasks.length ? doneTasks / stage.tasks.length : 0
              const isCollapsed = !!collapsed[stage.key]
              return (
                <Card key={stage.key}>
                  <div className="flex flex-wrap items-center gap-2 px-3 py-2.5 border-b border-line">
                    <button
                      type="button"
                      onClick={() => setCollapsed((prev) => ({ ...prev, [stage.key]: !prev[stage.key] }))}
                      className="text-ink3 hover:text-ink p-1"
                      aria-label={isCollapsed ? '展开阶段' : '收起阶段'}
                    >
                      {isCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </button>
                    <span className="num text-[12px] text-ink3 w-6">{String(si + 1).padStart(2, '0')}</span>
                    <Input
                      small
                      value={stage.name}
                      disabled={!writable}
                      className="w-40 sm:w-48"
                      aria-label="阶段名称"
                      onChange={(e) => patchStage(si, { name: e.target.value })}
                    />
                    <Badge tone={done ? 'ok' : 'neutral'}>{done ? '已完成' : '进行中'}</Badge>
                    <span className="text-[12px] text-ink3 num">
                      {stage.tasks.length} 项任务 · {doneTasks}/{stage.tasks.length}
                    </span>
                    <div className="flex-1" />
                    <div className="hidden sm:block w-28 h-1.5 bg-[#EFEBE4]">
                      <div className="h-full bg-accent" style={{ width: `${Math.min(100, rate * 100)}%` }} />
                    </div>
                    <IconButton
                      title="上移阶段"
                      disabled={!writable || si === 0}
                      onClick={() => moveStage(si, -1)}
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </IconButton>
                    <IconButton
                      title="下移阶段"
                      disabled={!writable || si === site.stages.length - 1}
                      onClick={() => moveStage(si, 1)}
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </IconButton>
                  </div>

                  {!isCollapsed && (
                    <div className="divide-y divide-line">
                      {stage.tasks.length === 0 && (
                        <div className="px-4 py-6 text-center text-[12px] text-ink3">该阶段暂无任务，可点击下方「新增任务」。</div>
                      )}
                      {stage.tasks.map((task, ti) => {
                        const open = !!openTasks[task.id]
                        const issues = onlyOpenIssues
                          ? task.issues.filter((it) => it.status !== '已完成')
                          : task.issues
                        return (
                          <div key={task.id} className="px-4 py-3">
                            <div className="flex flex-wrap items-center gap-2">
                              <input
                                type="checkbox"
                                checked={task.done}
                                disabled={!writable}
                                onChange={(e) => patchTask(si, ti, { done: e.target.checked })}
                                className="w-4 h-4 accent-[#8C6A43] shrink-0"
                                aria-label="任务完成"
                              />
                              <Input
                                small
                                value={task.name}
                                disabled={!writable}
                                className="flex-1 min-w-[160px]"
                                aria-label="任务名称"
                                onChange={(e) => patchTask(si, ti, { name: e.target.value })}
                              />
                              <Input
                                small
                                type="date"
                                value={task.start}
                                disabled={!writable}
                                className="w-36"
                                aria-label="开始日期"
                                onChange={(e) => patchTask(si, ti, { start: e.target.value })}
                              />
                              <div className="flex items-center gap-1">
                                <NumberInput
                                  small
                                  value={task.days}
                                  min={1}
                                  step="1"
                                  disabled={!writable}
                                  className="w-20"
                                  onChange={(v) => patchTask(si, ti, { days: Math.max(1, Math.round(num(v, 1))) })}
                                />
                                <span className="text-[12px] text-ink3">天</span>
                              </div>
                              <Button size="sm" onClick={() => setOpenTasks((prev) => ({ ...prev, [task.id]: !prev[task.id] }))}>
                                {open ? '收起详情' : '展开详情'}
                              </Button>
                              <span className="text-[12px] text-ink3 num">
                                问题 {task.issues.length} · 照片 {task.photos.length}
                              </span>
                              <IconButton title="删除任务" disabled={!writable} onClick={() => removeTask(si, ti)}>
                                <Trash2 className="w-3.5 h-3.5" />
                              </IconButton>
                            </div>

                            {open && (
                              <div className="mt-3 pl-6 space-y-4">
                                <Field label="施工记录">
                                  <Textarea
                                    rows={2}
                                    value={task.record}
                                    disabled={!writable}
                                    placeholder="记录实际做法、材料品牌、验收结论等"
                                    onChange={(e) => patchTask(si, ti, { record: e.target.value })}
                                  />
                                </Field>

                                <div>
                                  <div className="flex items-center justify-between gap-3 mb-2">
                                    <div className="text-[12px] text-ink2 flex items-center gap-1.5">
                                      <ImageIcon className="w-3.5 h-3.5 text-ink3" />
                                      现场照片
                                    </div>
                                  </div>
                                  <PhotoField
                                    photos={task.photos}
                                    disabled={!writable}
                                    onPick={(files) => void pickPhotos(si, ti, task, files)}
                                    onRemove={(index) => removePhoto(si, ti, index)}
                                    onPreview={(src) => setPreview(src)}
                                  />
                                </div>

                                <div>
                                  <div className="text-[12px] text-ink2 mb-2">
                                    工地问题
                                    <span className="text-ink3 num ml-1.5">
                                      {onlyOpenIssues ? `${issues.length} 项未完成` : `${task.issues.length} 项`}
                                    </span>
                                  </div>
                                  {issues.length > 0 && (
                                    <div className="space-y-2 mb-3">
                                      {issues.map((issue) => (
                                        <div
                                          key={issue.id}
                                          className="grid gap-2 md:grid-cols-[1.5fr_120px_1.5fr_140px_auto] items-center border border-line bg-surface2 px-2.5 py-2"
                                        >
                                          <Input
                                            small
                                            value={issue.title}
                                            disabled={!writable}
                                            aria-label="问题标题"
                                            onChange={(e) => patchIssue(si, ti, issue.id, { title: e.target.value })}
                                          />
                                          <Select
                                            small
                                            value={issue.status}
                                            disabled={!writable}
                                            options={options(ISSUE_STATUS)}
                                            aria-label="问题状态"
                                            onChange={(e) => patchIssue(si, ti, issue.id, { status: e.target.value })}
                                          />
                                          <Input
                                            small
                                            value={issue.note || ''}
                                            disabled={!writable}
                                            placeholder="备注"
                                            aria-label="问题备注"
                                            onChange={(e) => patchIssue(si, ti, issue.id, { note: e.target.value })}
                                          />
                                          <span className="text-[12px] text-ink3 num">{fmtDate(issue.createdAt)}</span>
                                          <IconButton
                                            title="删除问题"
                                            disabled={!writable}
                                            onClick={() => removeIssue(si, ti, issue.id)}
                                          >
                                            <Trash2 className="w-3.5 h-3.5" />
                                          </IconButton>
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                  {writable && (
                                    <IssueComposer disabled={!writable} onAdd={(draft) => addIssue(si, ti, draft)} />
                                  )}
                                </div>
                              </div>
                            )}
                          </div>
                        )
                      })}
                      <div className="px-4 py-2.5">
                        <Button size="sm" disabled={!writable} onClick={() => addTask(si)}>
                          <Plus className="w-3.5 h-3.5" />
                          新增任务
                        </Button>
                      </div>
                    </div>
                  )}
                </Card>
              )
            })}
          </div>

          <div className="mt-6">
            <SectionTitle>工地动态</SectionTitle>
            <Card>
              <CardHead title="时间线" desc="记录现场进展、沟通结论与变更事项" />
              <div className="p-4">
                <div className="grid gap-2 md:grid-cols-[160px_1fr_auto] items-end mb-4">
                  <Field label="日期">
                    <Input small type="date" value={logAt} disabled={!writable} onChange={(e) => setLogAt(e.target.value)} />
                  </Field>
                  <Field label="动态内容">
                    <Input
                      small
                      value={logText}
                      disabled={!writable}
                      placeholder="如：水电验收通过，业主确认点位无变更"
                      onChange={(e) => setLogText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          addLog()
                        }
                      }}
                    />
                  </Field>
                  <Button size="sm" disabled={!writable} onClick={addLog}>
                    <Plus className="w-3.5 h-3.5" />
                    新增动态
                  </Button>
                </div>

                {logs.length === 0 ? (
                  <Empty title="暂无工地动态" desc="添加第一条动态后，这里会按日期倒序展示现场记录。" />
                ) : (
                  <div className="border-l border-line pl-4 space-y-3">
                    {logs.map((log) => (
                      <div key={log.id} className="flex items-start gap-3">
                        <span className="w-2 h-2 bg-accent mt-2 shrink-0 -ml-[21px]" />
                        <span className="text-[12px] text-ink3 num w-24 shrink-0">{fmtDate(log.at)}</span>
                        <span className="text-[13px] text-ink flex-1 leading-relaxed break-words">{log.text}</span>
                        <IconButton title="删除动态" disabled={!writable} onClick={() => removeLog(log.id)}>
                          <Trash2 className="w-3.5 h-3.5" />
                        </IconButton>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </Card>
          </div>
        </>
      )}

      <Modal open={!!preview} title="照片预览" onClose={() => setPreview(null)} width="max-w-3xl">
        {preview && <img src={preview} alt="现场照片预览" className="w-full h-auto" />}
      </Modal>
    </>
  )
}
