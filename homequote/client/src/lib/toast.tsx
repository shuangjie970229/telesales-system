import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react'

type ToastType = 'ok' | 'err' | 'info'
interface ToastItem {
  id: string
  text: string
  type: ToastType
}

interface ToastApi {
  push: (text: string, type?: ToastType) => void
  ok: (text: string) => void
  err: (text: string) => void
}

const ToastContext = createContext<ToastApi>({ push: () => {}, ok: () => {}, err: () => {} })

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([])

  const push = useCallback((text: string, type: ToastType = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
    setItems((prev) => [...prev.slice(-3), { id, text, type }])
    setTimeout(() => setItems((prev) => prev.filter((t) => t.id !== id)), 3600)
  }, [])

  const api = useMemo<ToastApi>(
    () => ({ push, ok: (t) => push(t, 'ok'), err: (t) => push(t, 'err') }),
    [push],
  )

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 no-print">
        {items.map((item) => (
          <div
            key={item.id}
            className="flex items-start gap-2 max-w-sm bg-surface border border-line2 px-3.5 py-2.5 text-[13px] shadow-pop"
            style={{ borderRadius: 2 }}
          >
            {item.type === 'ok' && <CheckCircle2 className="w-4 h-4 text-ok shrink-0 mt-0.5" />}
            {item.type === 'err' && <AlertCircle className="w-4 h-4 text-err shrink-0 mt-0.5" />}
            {item.type === 'info' && <Info className="w-4 h-4 text-ink3 shrink-0 mt-0.5" />}
            <span className="flex-1 leading-relaxed">{item.text}</span>
            <button
              type="button"
              className="text-ink3 hover:text-ink"
              onClick={() => setItems((prev) => prev.filter((t) => t.id !== item.id))}
              aria-label="关闭"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

export const useToast = () => useContext(ToastContext)
