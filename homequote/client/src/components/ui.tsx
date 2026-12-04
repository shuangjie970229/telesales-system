import { useEffect, useRef, type ReactNode } from 'react'
import { X, Loader2, Inbox } from 'lucide-react'
import { money as fmtMoney } from '@/lib/format'

type Variant = 'primary' | 'accent' | 'ghost' | 'danger'
type Size = 'sm' | 'md'

export function Button({
  children,
  variant = 'ghost',
  size = 'md',
  className = '',
  loading = false,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size; loading?: boolean }) {
  const variantClass =
    variant === 'primary'
      ? 'btn-primary'
      : variant === 'accent'
        ? 'btn-accent'
        : variant === 'danger'
          ? 'btn-danger'
          : 'btn-ghost'
  return (
    <button
      type="button"
      {...rest}
      disabled={rest.disabled || loading}
      className={`${variantClass} ${size === 'sm' ? 'btn-sm' : ''} ${className}`}
    >
      {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
      {children}
    </button>
  )
}

export function IconButton({
  children,
  className = '',
  title,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { title?: string }) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      {...rest}
      className={`inline-flex items-center justify-center w-8 h-8 border border-line2 text-ink2 hover:text-ink hover:border-ink3 transition-colors ${className}`}
      style={{ borderRadius: 2 }}
    >
      {children}
    </button>
  )
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`card ${className}`}>{children}</div>
}

export function CardHead({
  title,
  desc,
  actions,
}: {
  title: ReactNode
  desc?: ReactNode
  actions?: ReactNode
}) {
  return (
    <div className="card-head">
      <div className="min-w-0">
        <div className="text-[14px] font-medium text-ink">{title}</div>
        {desc && <div className="text-[12px] text-ink3 mt-0.5">{desc}</div>}
      </div>
      {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
    </div>
  )
}

export function Field({
  label,
  hint,
  error,
  required,
  children,
  className = '',
}: {
  label?: ReactNode
  hint?: ReactNode
  error?: ReactNode
  required?: boolean
  children: ReactNode
  className?: string
}) {
  return (
    <label className={`block ${className}`}>
      {label && (
        <span className="label">
          {label}
          {required && <span className="text-err ml-0.5">*</span>}
        </span>
      )}
      {children}
      {error ? (
        <span className="block text-[12px] text-err mt-1">{error}</span>
      ) : hint ? (
        <span className="block text-[12px] text-ink3 mt-1">{hint}</span>
      ) : null}
    </label>
  )
}

export const Input = (props: React.InputHTMLAttributes<HTMLInputElement> & { small?: boolean }) => {
  const { small, className = '', ...rest } = props
  return <input {...rest} className={`field ${small ? 'field-sm' : ''} ${className}`} />
}

export const Textarea = (props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) => {
  const { className = '', ...rest } = props
  return <textarea {...rest} className={`field h-auto py-2 leading-relaxed ${className}`} />
}

export function Select({
  options,
  className = '',
  small,
  ...rest
}: React.SelectHTMLAttributes<HTMLSelectElement> & {
  options: Array<{ value: string; label: string }>
  small?: boolean
}) {
  return (
    <select {...rest} className={`field ${small ? 'field-sm' : ''} ${className}`}>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  )
}

export function NumberInput({
  value,
  onChange,
  step = '0.01',
  min,
  max,
  disabled,
  small,
  className = '',
  placeholder,
}: {
  value: number | string
  onChange: (value: number) => void
  step?: string
  min?: number
  max?: number
  disabled?: boolean
  small?: boolean
  className?: string
  placeholder?: string
}) {
  return (
    <input
      type="number"
      value={value === undefined || value === null ? '' : value}
      step={step}
      min={min}
      max={max}
      disabled={disabled}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value === '' ? 0 : Number(e.target.value))}
      className={`field num ${small ? 'field-sm' : ''} ${className}`}
    />
  )
}

type Tone = 'neutral' | 'ok' | 'warn' | 'err' | 'accent'

export function Badge({ children, tone = 'neutral' }: { children: ReactNode; tone?: Tone }) {
  const map: Record<Tone, string> = {
    neutral: 'text-ink2 border-line2 bg-surface',
    ok: 'text-ok border-[#BFD0C7] bg-[#F2F7F4]',
    warn: 'text-warn border-[#DCC3AE] bg-[#FBF6F0]',
    err: 'text-err border-[#DDB9B4] bg-[#FBF1EF]',
    accent: 'text-accent2 border-[#D8C7AE] bg-wash',
  }
  return <span className={`chip ${map[tone]}`}>{children}</span>
}

export function Rule({ label }: { label?: ReactNode }) {
  return (
    <div className="dim">
      <i className="tick" />
      <i />
      {label && <span className="px-1">{label}</span>}
      <i style={{ flex: 'none', width: 28 }} />
      <i className="tick" />
    </div>
  )
}

export function PageHeader({
  eyebrow,
  title,
  desc,
  actions,
}: {
  eyebrow?: ReactNode
  title: ReactNode
  desc?: ReactNode
  actions?: ReactNode
}) {
  return (
    <div className="mb-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          {eyebrow && <div className="text-[11px] tracking-[0.22em] text-ink3 uppercase mb-1">{eyebrow}</div>}
          <h1 className="text-[22px] leading-tight font-semibold text-ink">{title}</h1>
          {desc && <p className="text-[13px] text-ink2 mt-1 max-w-3xl">{desc}</p>}
        </div>
        {actions && <div className="flex items-center gap-2 no-print">{actions}</div>}
      </div>
      <div className="mt-3">
        <Rule />
      </div>
    </div>
  )
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 mb-2.5">
      <h2 className="text-[14px] font-medium text-ink flex items-center gap-2">
        <span className="inline-block w-1 h-3.5 bg-accent" />
        {children}
      </h2>
      {right}
    </div>
  )
}

export function Empty({
  title,
  desc,
  action,
}: {
  title: ReactNode
  desc?: ReactNode
  action?: ReactNode
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-14 px-6 border border-dashed border-line2 bg-surface2">
      <Inbox className="w-7 h-7 text-ink3 mb-3" />
      <div className="text-[14px] text-ink font-medium">{title}</div>
      {desc && <div className="text-[12px] text-ink3 mt-1 max-w-md">{desc}</div>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function Stat({
  label,
  value,
  hint,
  tone = 'neutral',
}: {
  label: ReactNode
  value: ReactNode
  hint?: ReactNode
  tone?: Tone
}) {
  const toneColor =
    tone === 'ok' ? 'text-ok' : tone === 'warn' ? 'text-warn' : tone === 'err' ? 'text-err' : 'text-ink'
  return (
    <div className="card px-4 py-3.5">
      <div className="text-[12px] text-ink3">{label}</div>
      <div className={`text-[22px] leading-tight font-semibold mt-1 num ${toneColor}`}>{value}</div>
      {hint && <div className="text-[12px] text-ink3 mt-1">{hint}</div>}
    </div>
  )
}

export function Modal({
  open,
  title,
  onClose,
  children,
  footer,
  width = 'max-w-xl',
}: {
  open: boolean
  title: ReactNode
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  width?: string
}) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null
  return (
    <div className="fixed inset-0 z-40 flex items-start justify-center overflow-y-auto bg-ink/35 p-6 no-print">
      <div className={`w-full ${width} bg-surface border border-line2 shadow-pop my-8`} style={{ borderRadius: 2 }}>
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-line">
          <div className="text-[15px] font-medium text-ink">{title}</div>
          <button type="button" onClick={onClose} className="text-ink3 hover:text-ink" aria-label="关闭">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-4 max-h-[70vh] overflow-y-auto">{children}</div>
        {footer && <div className="flex items-center justify-end gap-2 px-4 py-3 border-t border-line bg-surface2">{footer}</div>}
      </div>
    </div>
  )
}

export function Confirm({
  open,
  title,
  message,
  confirmText = '确认',
  danger,
  loading,
  onConfirm,
  onCancel,
}: {
  open: boolean
  title: ReactNode
  message: ReactNode
  confirmText?: string
  danger?: boolean
  loading?: boolean
  onConfirm: () => void
  onCancel: () => void
}) {
  return (
    <Modal
      open={open}
      title={title}
      onClose={onCancel}
      width="max-w-md"
      footer={
        <>
          <Button onClick={onCancel}>取消</Button>
          <Button variant={danger ? 'danger' : 'primary'} loading={loading} onClick={onConfirm}>
            {confirmText}
          </Button>
        </>
      }
    >
      <div className="text-[13px] text-ink2 leading-relaxed">{message}</div>
    </Modal>
  )
}

export function Tabs<T extends string>({
  items,
  value,
  onChange,
}: {
  items: Array<{ value: T; label: ReactNode; count?: number }>
  value: T
  onChange: (value: T) => void
}) {
  return (
    <div className="flex items-center gap-1 border-b border-line">
      {items.map((item) => {
        const active = item.value === value
        return (
          <button
            key={item.value}
            type="button"
            onClick={() => onChange(item.value)}
            className={`px-3 py-2 text-[13px] border-b-2 -mb-px transition-colors ${
              active ? 'border-accent text-ink font-medium' : 'border-transparent text-ink3 hover:text-ink2'
            }`}
          >
            {item.label}
            {typeof item.count === 'number' && <span className="ml-1.5 text-[11px] text-ink3 num">{item.count}</span>}
          </button>
        )
      })}
    </div>
  )
}

export function Toggle({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean
  onChange: (next: boolean) => void
  label?: ReactNode
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="inline-flex items-center gap-2 text-[13px] text-ink2 disabled:opacity-50"
    >
      <span
        className={`w-9 h-5 border transition-colors relative ${checked ? 'bg-accent border-accent' : 'bg-surface border-line2'}`}
        style={{ borderRadius: 999 }}
      >
        <span
          className={`absolute top-0.5 w-3.5 h-3.5 bg-white transition-all ${checked ? 'left-4' : 'left-0.5'}`}
          style={{ borderRadius: 999, boxShadow: '0 1px 2px rgba(0,0,0,0.2)' }}
        />
      </span>
      {label}
    </button>
  )
}

export function Loading({ text = '加载中' }: { text?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-12 text-ink3 text-[13px]">
      <Loader2 className="w-4 h-4 animate-spin" />
      {text}
    </div>
  )
}

export function TableWrap({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`overflow-x-auto border border-line bg-surface ${className}`} style={{ borderRadius: 2 }}>
      {children}
    </div>
  )
}

export function Money({ value, className = '' }: { value: unknown; className?: string }) {
  return <span className={`money ${className}`}>¥{fmtMoney(value)}</span>
}

export function useAutoScrollTop(key: string) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    ref.current?.scrollTo?.({ top: 0 })
  }, [key])
  return ref
}
