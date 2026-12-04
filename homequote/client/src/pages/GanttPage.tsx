import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDown, ArrowUp, Lock, MoveHorizontal, Pencil, Plus, Redo2, RefreshCw, Save, Trash2, Undo2 } from 'lucide-react'
import { api, ApiError, errorMessage, qs } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { useProjects } from '@/lib/project'
import { useToast } from '@/lib/toast'
import { fmtDate, today, uid } from '@/lib/format'
import {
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
  Toggle,
} from '@/components/ui'
import { PrintSheet, PrintToolbar, usePrint } from '@/components/Print'
import type { ModuleEnvelope, SiteChecklist, SiteStage, SiteTask } from '@/types'
import { addDays, diffDays, ganttRange, ganttRows, num } from '@shared/calc'

const HISTORY_LIMIT = 30
const DAY_WIDTH = 30
const COLS_SCREEN = { stage: 108, name: 196, dates: 148, days: 52, actions: 132 }
const COLS_PRINT = { stage: 92, name: 168, dates: 118, days: 44, actions: 0 }

interface BarDrag {
  si: number
  ti: number
  mode: 'move' | 'resize'
  startX: number
  origStart: string
  origDays: number
  delta: number
  moved: boolean
}

interface Doc {
  site: SiteChecklist | null
  past: SiteChecklist[]
  future: SiteChecklist[]
  dirty: boolean
}

const normalizeSite = (data: Partial<SiteChecklist> | undefined): SiteChecklist => {
  const startDate = String(data?.startDate || today()).slice(0, 10)
  const stages = Array.isArray(data?.stages) ? data.stages : []
  return {
    startDate,
    status: data?.status || '已开工',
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

const patchTaskAt = (site: SiteChecklist, si: number, ti: number, patch: Partial<SiteTask>): SiteChecklist => ({
  ...site,
  stages: site.stages.map((st, i) =>
    i !== si ? st : { ...st, tasks: st.tasks.map((t, j) => (j !== ti ? t : { ...t, ...patch })) },
  ),
})

const taskStart = (task: SiteTask, site: SiteChecklist) => String(task.start || site.startDate || today()).slice(0, 10)
const taskDays = (task: SiteTask) => Math.max(1, Math.round(num(task.days, 1)))

function Legend() {
  return (
    <div className="flex flex-wrap items-center gap-4 text-[12px] text-ink2">
      <span className="flex items-center gap-1.5">
        <i className="inline-block w-4 h-2.5 bg-accent border border-accent" />
        已完成
      </span>
      <span className="flex items-center gap-1.5">
        <i className="inline-block w-4 h-2.5 bg-wash border border-[#C8BBA8]" />
        未完成
      </span>
      <span className="flex items-center gap-1.5">
        <i className="inline-block w-px h-3.5 bg-accent" />
        今日
      </span>
    </div>
  )
}

function StageNameInput({
  value,
  disabled,
  onCommit,
}: {
  value: string
  disabled: boolean
  onCommit: (next: string) => void
}) {
  const [draft, setDraft] = useState(value)
  useEffect(() => {
    setDraft(value)
  }, [value])
  return (
    <Input
      small
      value={draft}
      disabled={disabled}
      className="flex-1 min-w-0"
      aria-label="阶段名称"
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        const next = draft.trim()
        if (next && next !== value) onCommit(next)
        else setDraft(value)
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
      }}
    />
  )
}

interface BoardProps {
  site: SiteChecklist
  range: { start: string; end: string; days: number }
  dayWidth: number
  fluid?: boolean
  interactive?: boolean
  writable?: boolean
  drag?: BarDrag | null
  onBarDown?: (e: React.PointerEvent<HTMLElement>, si: number, ti: number, mode: 'move' | 'resize') => void
  onOpenTask?: (si: number, ti: number) => void
  onRenameStage?: (si: number, name: string) => void
  onMoveStage?: (si: number, dir: -1 | 1) => void
  onRemoveStage?: (si: number) => void
  onAddTask?: (si: number) => void
  onMoveTask?: (si: number, ti: number, dir: -1 | 1) => void
  onRemoveTask?: (si: number, ti: number) => void
}

function Board({
  site,
  range,
  dayWidth,
  fluid = false,
  interactive = false,
  writable = false,
  drag = null,
  onBarDown,
  onOpenTask,
  onRenameStage,
  onMoveStage,
  onRemoveStage,
  onAddTask,
  onMoveTask,
  onRemoveTask,
}: BoardProps) {
  const cols = interactive ? COLS_SCREEN : COLS_PRINT
  const leftWidth = cols.stage + cols.name + cols.dates + cols.days + cols.actions
  const rowH = interactive ? 34 : 26
  const total = Math.max(1, range.days)
  const todayStr = useMemo(() => today(), [])

  const days = useMemo(() => {
    const out: Array<{ date: string; day: number; month: string; weekend: boolean }> = []
    for (let i = 0; i < total; i += 1) {
      const date = addDays(range.start, i)
      const d = new Date(`${date}T00:00:00Z`)
      const weekday = d.getUTCDay()
      out.push({
        date,
        day: d.getUTCDate(),
        month: `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`,
        weekend: weekday === 0 || weekday === 6,
      })
    }
    return out
  }, [range.start, total])

  const months = useMemo(() => {
    const groups: Array<{ key: string; label: string; count: number }> = []
    for (const d of days) {
      const last = groups[groups.length - 1]
      if (last && last.key === d.month) last.count += 1
      else groups.push({ key: d.month, label: `${Number(d.month.slice(5))}月`, count: 1 })
    }
    return groups
  }, [days])

  const monthLines = useMemo(() => {
    const out: number[] = []
    let acc = 0
    for (const m of months) {
      acc += m.count
      if (acc < total) out.push(acc)
    }
    return out
  }, [months, total])

  const showDayNumbers = fluid ? total <= 45 : dayWidth >= 18
  const cellWidth: React.CSSProperties = fluid ? { width: `${100 / total}%` } : { width: dayWidth }
  const timelineStyle: React.CSSProperties = fluid ? { flex: 1, minWidth: 0 } : { width: total * dayWidth }
  const todayOffset = diffDays(range.start, todayStr)
  const showToday = todayOffset >= 0 && todayOffset < total
  const canEdit = interactive && writable

  const renderTimelineBase = () => (
    <>
      {monthLines.map((off) => (
        <div key={off} className="absolute top-0 bottom-0 w-px bg-line" style={{ left: `${(off / total) * 100}%` }} />
      ))}
      {showToday && (
        <div className="absolute top-0 bottom-0 w-px bg-accent" style={{ left: `${(todayOffset / total) * 100}%` }} />
      )}
    </>
  )

  return (
    <div style={{ width: fluid ? '100%' : leftWidth + total * dayWidth }}>
      <div className="flex border-b border-line bg-[#EFEBE4]">
        <div className="sticky left-0 z-20 flex shrink-0 bg-[#EFEBE4]" style={{ width: leftWidth }}>
          <div className="px-2 py-1.5 text-[12px] text-ink2 truncate" style={{ width: cols.stage }}>
            阶段
          </div>
          <div className="px-2 py-1.5 text-[12px] text-ink2 truncate" style={{ width: cols.name }}>
            任务
          </div>
          <div className="px-2 py-1.5 text-[12px] text-ink2 truncate" style={{ width: cols.dates }}>
            起止日期
          </div>
          <div className="px-2 py-1.5 text-[12px] text-ink2 truncate" style={{ width: cols.days }}>
            天数
          </div>
          {interactive && (
            <div className="px-2 py-1.5 text-[12px] text-ink2 truncate" style={{ width: cols.actions }}>
              操作
            </div>
          )}
        </div>
        <div className="flex shrink-0" style={timelineStyle}>
          {months.map((m) => (
            <div
              key={m.key}
              className="shrink-0 px-1 py-1.5 text-[11px] text-ink2 border-l border-line truncate"
              style={fluid ? { width: `${(m.count / total) * 100}%` } : { width: m.count * dayWidth }}
            >
              {m.label}
            </div>
          ))}
        </div>
      </div>

      <div className="flex border-b border-line bg-surface">
        <div className="sticky left-0 z-20 flex shrink-0 bg-surface" style={{ width: leftWidth }}>
          <div className="px-2 py-1 text-[11px] text-ink3 truncate" style={{ width: cols.stage }}>
            {site.excludeDesign ? '设计阶段不计入进度' : '全部阶段计入进度'}
          </div>
          <div style={{ width: cols.name }} />
          <div style={{ width: cols.dates }} />
          <div style={{ width: cols.days }} />
          {interactive && <div style={{ width: cols.actions }} />}
        </div>
        <div className="flex shrink-0" style={timelineStyle}>
          {days.map((d) => (
            <div
              key={d.date}
              className={`shrink-0 py-1 text-center text-[10px] num border-l border-line ${
                d.date === todayStr ? 'text-accent font-medium' : 'text-ink3'
              } ${d.weekend ? 'bg-[#E9E4DB]' : ''}`}
              style={cellWidth}
            >
              {showDayNumbers || d.day === 1 ? d.day : ''}
            </div>
          ))}
        </div>
      </div>

      {site.stages.map((stage, si) => (
        <div key={stage.key}>
          <div className="flex border-b border-line bg-surface2">
            <div
              className="sticky left-0 z-20 flex shrink-0 items-center gap-2 px-2 bg-surface2"
              style={{ width: leftWidth, height: rowH }}
            >
              <span className="num text-[11px] text-ink3 w-5 shrink-0">{String(si + 1).padStart(2, '0')}</span>
              {canEdit && onRenameStage ? (
                <StageNameInput value={stage.name} disabled={false} onCommit={(next) => onRenameStage(si, next)} />
              ) : (
                <span className="text-[13px] text-ink font-medium truncate flex-1 min-w-0">{stage.name}</span>
              )}
              <span className="text-[11px] text-ink3 num shrink-0">{stage.tasks.length} 项</span>
              {canEdit && (
                <div className="flex items-center gap-1 shrink-0">
                  {onAddTask && (
                    <IconButton title="新增任务" className="w-7 h-7" onClick={() => onAddTask(si)}>
                      <Plus className="w-3.5 h-3.5" />
                    </IconButton>
                  )}
                  {onMoveStage && (
                    <>
                      <IconButton
                        title="上移阶段"
                        className="w-7 h-7"
                        disabled={si === 0}
                        onClick={() => onMoveStage(si, -1)}
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </IconButton>
                      <IconButton
                        title="下移阶段"
                        className="w-7 h-7"
                        disabled={si === site.stages.length - 1}
                        onClick={() => onMoveStage(si, 1)}
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </IconButton>
                    </>
                  )}
                  {onRemoveStage && (
                    <IconButton title="删除阶段" className="w-7 h-7" onClick={() => onRemoveStage(si)}>
                      <Trash2 className="w-3.5 h-3.5" />
                    </IconButton>
                  )}
                </div>
              )}
            </div>
            <div className="relative shrink-0" style={{ ...timelineStyle, height: rowH }}>
              {renderTimelineBase()}
            </div>
          </div>

          {stage.tasks.length === 0 && interactive && (
            <div className="flex border-b border-line">
              <div
                className="sticky left-0 z-20 flex shrink-0 items-center px-2 bg-surface text-[12px] text-ink3"
                style={{ width: leftWidth, height: rowH }}
              >
                暂无任务
              </div>
              <div className="relative shrink-0" style={{ ...timelineStyle, height: rowH }}>
                {renderTimelineBase()}
              </div>
            </div>
          )}

          {stage.tasks.map((task, ti) => {
            const dragging = drag && drag.si === si && drag.ti === ti ? drag : null
            const start = dragging ? addDays(dragging.origStart, dragging.mode === 'move' ? dragging.delta : 0) : taskStart(task, site)
            const len = dragging && dragging.mode === 'resize' ? Math.max(1, dragging.origDays + dragging.delta) : taskDays(task)
            const end = addDays(start, len - 1)
            const offset = Math.max(0, diffDays(range.start, start))
            return (
              <div key={task.id} className="flex border-b border-line">
                <div className="sticky left-0 z-20 flex shrink-0 bg-surface" style={{ width: leftWidth, height: rowH }}>
                  <div className="px-2 flex items-center text-[12px] text-ink3 truncate" style={{ width: cols.stage }}>
                    {ti === 0 ? stage.name : ''}
                  </div>
                  <div className="px-2 flex items-center text-[13px] text-ink truncate" style={{ width: cols.name }} title={task.name}>
                    {task.name}
                  </div>
                  <div className="px-2 flex items-center text-[11px] text-ink2 num truncate" style={{ width: cols.dates }}>
                    {fmtDate(start).slice(5)} ~ {fmtDate(end).slice(5)}
                  </div>
                  <div className="px-2 flex items-center text-[12px] text-ink2 num" style={{ width: cols.days }}>
                    {len}
                  </div>
                  {interactive && (
                    <div className="px-1 flex items-center gap-1" style={{ width: cols.actions }}>
                      {canEdit && onOpenTask && (
                        <IconButton title="编辑任务" className="w-7 h-7" onClick={() => onOpenTask(si, ti)}>
                          <Pencil className="w-3.5 h-3.5" />
                        </IconButton>
                      )}
                      {canEdit && onMoveTask && (
                        <>
                          <IconButton
                            title="上移任务"
                            className="w-7 h-7"
                            disabled={ti === 0}
                            onClick={() => onMoveTask(si, ti, -1)}
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </IconButton>
                          <IconButton
                            title="下移任务"
                            className="w-7 h-7"
                            disabled={ti === stage.tasks.length - 1}
                            onClick={() => onMoveTask(si, ti, 1)}
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </IconButton>
                        </>
                      )}
                      {canEdit && onRemoveTask && (
                        <IconButton title="删除任务" className="w-7 h-7" onClick={() => onRemoveTask(si, ti)}>
                          <Trash2 className="w-3.5 h-3.5" />
                        </IconButton>
                      )}
                    </div>
                  )}
                </div>
                <div className="relative shrink-0" style={{ ...timelineStyle, height: rowH }}>
                  {renderTimelineBase()}
                  <div
                    className={`absolute top-1 bottom-1 px-1.5 flex items-center text-[11px] border overflow-hidden ${
                      task.done ? 'bg-accent text-white border-accent' : 'bg-wash text-ink2 border-[#C8BBA8]'
                    } ${canEdit ? 'cursor-grab active:cursor-grabbing select-none' : ''}`}
                    style={{ left: `${(offset / total) * 100}%`, width: `${(len / total) * 100}%` }}
                    title={`${task.name}：${fmtDate(start)} ~ ${fmtDate(end)}（${len} 天）`}
                    onPointerDown={(e) => {
                      if (!canEdit || !onBarDown) return
                      onBarDown(e, si, ti, 'move')
                    }}
                  >
                    <span className="truncate">{task.name}</span>
                    {canEdit && onBarDown && (
                      <span
                        className="absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize"
                        title="拖动调整天数"
                        onPointerDown={(e) => onBarDown(e, si, ti, 'resize')}
                      />
                    )}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      ))}

      {canEdit && onOpenTask && (
        <div className="px-2 py-2 text-[11px] text-ink3">
          提示：拖动任务条可整体平移，拖动右边缘可调整天数，点击任务条可打开编辑弹窗。
        </div>
      )}
    </div>
  )
}

export default function GanttPage() {
  const { current, currentId } = useProjects()
  const { can } = useAuth()
  const toast = useToast()
  const print = usePrint()
  const writable = can('sitemanage', 'rw')

  const [doc, setDoc] = useState<Doc>({ site: null, past: [], future: [], dirty: false })
  const [version, setVersion] = useState(0)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [drag, setDrag] = useState<BarDrag | null>(null)
  const [shift, setShift] = useState(7)
  const [editing, setEditing] = useState<{ si: number; ti: number } | null>(null)
  const [draft, setDraft] = useState<{ name: string; start: string; days: number; done: boolean }>({
    name: '',
    start: '',
    days: 1,
    done: false,
  })
  const [confirmState, setConfirmState] = useState<{ title: string; message: string; run: () => void } | null>(null)

  const dragRef = useRef<BarDrag | null>(null)
  const dayWidthRef = useRef(DAY_WIDTH)
  const siteRef = useRef<SiteChecklist | null>(null)
  siteRef.current = doc.site

  const site = doc.site

  const load = useCallback(async () => {
    if (!currentId) {
      setDoc({ site: null, past: [], future: [], dirty: false })
      return
    }
    setLoading(true)
    try {
      const res = await api.get<ModuleEnvelope<SiteChecklist>>(`/api/modules/sitechk${qs({ projectId: currentId })}`)
      setDoc({ site: normalizeSite(res.data), past: [], future: [], dirty: false })
      setVersion(res.version)
    } catch (err) {
      toast.err(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [currentId, toast])

  useEffect(() => {
    void load()
  }, [load])

  const commit = useCallback((mutator: (prev: SiteChecklist) => SiteChecklist) => {
    setDoc((d) => {
      if (!d.site) return d
      const next = mutator(d.site)
      if (next === d.site) return d
      return { site: next, past: [...d.past.slice(-(HISTORY_LIMIT - 1)), d.site], future: [], dirty: true }
    })
  }, [])

  const undo = useCallback(() => {
    setDoc((d) => {
      if (!d.site || d.past.length === 0) return d
      const prev = d.past[d.past.length - 1]
      return {
        site: prev,
        past: d.past.slice(0, -1),
        future: [d.site, ...d.future].slice(0, HISTORY_LIMIT),
        dirty: true,
      }
    })
  }, [])

  const redo = useCallback(() => {
    setDoc((d) => {
      if (!d.site || d.future.length === 0) return d
      const [next, ...rest] = d.future
      return { site: next, past: [...d.past, d.site].slice(-HISTORY_LIMIT), future: rest, dirty: true }
    })
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return
      const key = e.key.toLowerCase()
      if (key !== 'z' && key !== 'y') return
      const el = e.target as HTMLElement | null
      const tag = el?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el?.isContentEditable) return
      if (editing) return
      e.preventDefault()
      if (key === 'y' || e.shiftKey) redo()
      else undo()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [undo, redo, editing])

  const openTask = useCallback((si: number, ti: number) => {
    const cur = siteRef.current
    const task = cur?.stages[si]?.tasks[ti]
    if (!cur || !task) return
    setDraft({ name: task.name, start: taskStart(task, cur), days: taskDays(task), done: task.done })
    setEditing({ si, ti })
  }, [])

  const startDrag = (e: React.PointerEvent<HTMLElement>, si: number, ti: number, mode: 'move' | 'resize') => {
    const cur = siteRef.current
    const task = cur?.stages[si]?.tasks[ti]
    if (!writable || !cur || !task) return
    e.preventDefault()
    e.stopPropagation()
    try {
      ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    } catch {
      /* 指针捕获失败时退化为 window 级监听 */
    }
    const next: BarDrag = {
      si,
      ti,
      mode,
      startX: e.clientX,
      origStart: taskStart(task, cur),
      origDays: taskDays(task),
      delta: 0,
      moved: false,
    }
    dragRef.current = next
    setDrag(next)
  }

  const dragging = !!drag

  useEffect(() => {
    if (!dragging) return
    const onMove = (e: PointerEvent) => {
      const cur = dragRef.current
      if (!cur) return
      const dx = e.clientX - cur.startX
      const next: BarDrag = {
        ...cur,
        delta: Math.round(dx / dayWidthRef.current),
        moved: cur.moved || Math.abs(dx) > 3,
      }
      dragRef.current = next
      setDrag(next)
    }
    const onUp = () => {
      const cur = dragRef.current
      dragRef.current = null
      setDrag(null)
      if (!cur) return
      if (!cur.moved) {
        openTask(cur.si, cur.ti)
        return
      }
      if (cur.delta === 0) return
      if (cur.mode === 'move') {
        commit((s) => patchTaskAt(s, cur.si, cur.ti, { start: addDays(cur.origStart, cur.delta) }))
      } else {
        commit((s) => patchTaskAt(s, cur.si, cur.ti, { days: Math.max(1, cur.origDays + cur.delta) }))
      }
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
    }
  }, [dragging, commit, openTask])

  const rows = useMemo(() => ganttRows(site ?? undefined), [site])
  const range = useMemo(() => ganttRange(rows, site ?? undefined), [rows, site])

  const save = async () => {
    if (!site || !currentId) return
    setSaving(true)
    try {
      const res = await api.put<ModuleEnvelope<SiteChecklist>>(`/api/modules/sitechk${qs({ projectId: currentId })}`, {
        data: site,
        version,
      })
      setVersion(res.version)
      setDoc((d) => ({ ...d, dirty: false }))
      toast.ok('进度表已保存')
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

  const addStage = () =>
    commit((s) => ({
      ...s,
      stages: [
        ...s.stages,
        { key: uid('stage'), name: '新阶段', order: s.stages.length, tasks: [] } satisfies SiteStage,
      ],
    }))

  const moveStage = (si: number, dir: -1 | 1) =>
    commit((s) => {
      const target = si + dir
      if (target < 0 || target >= s.stages.length) return s
      const stages = [...s.stages]
      const [moved] = stages.splice(si, 1)
      stages.splice(target, 0, moved)
      return { ...s, stages: stages.map((st, i) => ({ ...st, order: i })) }
    })

  const removeStage = (si: number) => {
    const stage = site?.stages[si]
    if (!stage) return
    setConfirmState({
      title: '删除阶段',
      message: `确认删除「${stage.name}」及其下 ${stage.tasks.length} 项任务？删除后可用撤销恢复。`,
      run: () =>
        commit((s) => ({
          ...s,
          stages: s.stages.filter((_, i) => i !== si).map((st, i) => ({ ...st, order: i })),
        })),
    })
  }

  const addTask = (si: number) =>
    commit((s) => ({
      ...s,
      stages: s.stages.map((st, i) => {
        if (i !== si) return st
        const last = st.tasks[st.tasks.length - 1]
        const start = last ? addDays(taskStart(last, s), taskDays(last)) : s.startDate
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

  const moveTask = (si: number, ti: number, dir: -1 | 1) =>
    commit((s) => ({
      ...s,
      stages: s.stages.map((st, i) => {
        if (i !== si) return st
        const target = ti + dir
        if (target < 0 || target >= st.tasks.length) return st
        const tasks = [...st.tasks]
        const [moved] = tasks.splice(ti, 1)
        tasks.splice(target, 0, moved)
        return { ...st, tasks: tasks.map((t, j) => ({ ...t, order: j })) }
      }),
    }))

  const removeTask = (si: number, ti: number) => {
    const task = site?.stages[si]?.tasks[ti]
    if (!task) return
    setConfirmState({
      title: '删除任务',
      message: `确认删除任务「${task.name}」？删除后可用撤销恢复。`,
      run: () =>
        commit((s) => ({
          ...s,
          stages: s.stages.map((st, i) =>
            i !== si ? st : { ...st, tasks: st.tasks.filter((_, j) => j !== ti).map((t, j) => ({ ...t, order: j })) },
          ),
        })),
    })
  }

  const shiftAll = () => {
    const n = Math.round(num(shift, 0))
    if (!n) {
      toast.err('请输入要平移的天数')
      return
    }
    commit((s) => ({
      ...s,
      stages: s.stages.map((st) => ({
        ...st,
        tasks: st.tasks.map((t) => ({ ...t, start: addDays(taskStart(t, s), n) })),
      })),
    }))
    toast.ok(n > 0 ? `全部任务已后移 ${n} 天` : `全部任务已前移 ${Math.abs(n)} 天`)
  }

  const submitTask = () => {
    if (!editing) return
    if (!draft.name.trim()) {
      toast.err('请填写任务名称')
      return
    }
    commit((s) =>
      patchTaskAt(s, editing.si, editing.ti, {
        name: draft.name.trim(),
        start: draft.start || s.startDate,
        days: Math.max(1, Math.round(num(draft.days, 1))),
        done: draft.done,
      }),
    )
    setEditing(null)
  }

  if (!current) {
    return (
      <>
        <PageHeader eyebrow="GANTT" title="进度表" desc="按天展示施工阶段与任务排期，支持拖拽调整与 A4 横向打印。" />
        <Empty
          title="尚未选择项目"
          desc="进度表按项目保存，请先在工程项目中创建或选择一个项目。"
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
        eyebrow="GANTT"
        title="进度表"
        desc="拖动任务条平移、拖动右边缘调整天数；与工地管理共用同一份阶段任务数据。"
        actions={
          <PrintToolbar
            landscape
            onPrint={() => print({ landscape: true })}
            extra={
              <>
                <Button size="sm" onClick={undo} disabled={!writable || doc.past.length === 0} title="撤销（Ctrl/Cmd + Z）">
                  <Undo2 className="w-3.5 h-3.5" />
                  撤销
                </Button>
                <Button
                  size="sm"
                  onClick={redo}
                  disabled={!writable || doc.future.length === 0}
                  title="重做（Ctrl/Cmd + Shift + Z）"
                >
                  <Redo2 className="w-3.5 h-3.5" />
                  重做
                </Button>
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
        }
      />

      {!writable && (
        <div className="mb-4 flex items-center gap-2 border border-line2 bg-surface2 px-3 py-2 text-[12px] text-ink2 no-print">
          <Lock className="w-3.5 h-3.5 shrink-0" />
          当前账号为只读权限，无法调整排期。如需编辑，请联系主账号在「团队管理」中开通。
        </div>
      )}

      {loading && !site ? (
        <Loading text="正在加载进度表" />
      ) : !site ? (
        <Empty title="进度表读取失败" desc="请检查网络后重新加载。" action={<Button onClick={() => void load()}>重新加载</Button>} />
      ) : (
        <>
          <div className="no-print">
            <Card className="mb-4">
              <CardHead
                title="排期概览"
                desc="开工日期与设计阶段口径会同步到工地管理"
                actions={doc.dirty ? <span className="chip text-warn border-[#DCC3AE] bg-[#FBF6F0]">有未保存的修改</span> : undefined}
              />
              <div className="grid gap-4 p-4 md:grid-cols-2 xl:grid-cols-5">
                <Field label="开工日期">
                  <Input
                    type="date"
                    value={site.startDate}
                    disabled={!writable}
                    onChange={(e) => commit((s) => ({ ...s, startDate: e.target.value }))}
                  />
                </Field>
                <Field label="预计完工">
                  <div className="field flex items-center bg-paper text-ink2 num">{fmtDate(range.end)}</div>
                </Field>
                <Field label="总工期">
                  <div className="field flex items-center bg-paper text-ink2 num">{range.days} 天</div>
                </Field>
                <Field label="设计阶段">
                  <div className="h-9 flex items-center">
                    <Toggle
                      checked={site.excludeDesign}
                      disabled={!writable}
                      label="设计阶段不计入"
                      onChange={(next) => commit((s) => ({ ...s, excludeDesign: next }))}
                    />
                  </div>
                </Field>
                <Field label="整体平移" hint="正数后移，负数前移">
                  <div className="flex items-center gap-2">
                    <NumberInput small value={shift} step="1" disabled={!writable} className="w-24" onChange={setShift} />
                    <Button size="sm" disabled={!writable} onClick={shiftAll}>
                      <MoveHorizontal className="w-3.5 h-3.5" />
                      平移全部任务
                    </Button>
                  </div>
                </Field>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-2.5">
                <Legend />
                <Button size="sm" disabled={!writable} onClick={addStage}>
                  <Plus className="w-3.5 h-3.5" />
                  新增阶段
                </Button>
              </div>
            </Card>

            <SectionTitle right={<span className="text-[12px] text-ink3 num">{rows.length} 项任务</span>}>任务排期</SectionTitle>
            <div className="overflow-x-auto border border-line bg-surface">
              <Board
                site={site}
                range={range}
                dayWidth={DAY_WIDTH}
                interactive
                writable={writable}
                drag={drag}
                onBarDown={startDrag}
                onOpenTask={openTask}
                onRenameStage={(si, name) => commit((s) => ({ ...s, stages: s.stages.map((st, i) => (i !== si ? st : { ...st, name })) }))}
                onMoveStage={moveStage}
                onRemoveStage={removeStage}
                onAddTask={addTask}
                onMoveTask={moveTask}
                onRemoveTask={removeTask}
              />
            </div>
          </div>

          <div className="mt-6">
            <SectionTitle right={<span className="text-[12px] text-ink3">A4 横向</span>}>打印预览</SectionTitle>
            <div className="overflow-x-auto">
              <PrintSheet landscape>
                <div className="flex flex-wrap items-end justify-between gap-4 mb-3">
                  <div>
                    <div className="text-[11px] tracking-[0.22em] text-ink3 uppercase">SCHEDULE</div>
                    <h1 className="text-[20px] font-semibold text-ink mt-0.5">施工进度表</h1>
                    <div className="text-[12px] text-ink2 mt-1">
                      项目：{current.name}
                      {current.address ? ` · ${current.address}` : ''}
                    </div>
                    <div className="text-[12px] text-ink2 num">
                      日期范围：{fmtDate(range.start)} ~ {fmtDate(range.end)} · 总工期 {range.days} 天 · 开工 {fmtDate(site.startDate)}
                    </div>
                  </div>
                  <Legend />
                </div>
                <Board site={site} range={range} dayWidth={DAY_WIDTH} fluid />
              </PrintSheet>
            </div>
          </div>
        </>
      )}

      <Modal
        open={!!editing}
        title="编辑任务"
        onClose={() => setEditing(null)}
        footer={
          <>
            <Button onClick={() => setEditing(null)}>取消</Button>
            <Button variant="primary" onClick={submitTask}>
              应用
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label="任务名称" required>
            <Input value={draft.name} onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))} />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="开始日期">
              <Input type="date" value={draft.start} onChange={(e) => setDraft((d) => ({ ...d, start: e.target.value }))} />
            </Field>
            <Field label="施工天数" hint="最短 1 天">
              <NumberInput
                value={draft.days}
                min={1}
                step="1"
                onChange={(v) => setDraft((d) => ({ ...d, days: Math.max(1, Math.round(num(v, 1))) }))}
              />
            </Field>
          </div>
          <Toggle checked={draft.done} onChange={(next) => setDraft((d) => ({ ...d, done: next }))} label="已完成" />
        </div>
      </Modal>

      <Confirm
        open={!!confirmState}
        title={confirmState?.title || '确认'}
        message={confirmState?.message || ''}
        confirmText="删除"
        danger
        onCancel={() => setConfirmState(null)}
        onConfirm={() => {
          confirmState?.run()
          setConfirmState(null)
        }}
      />
    </>
  )
}
