import { useCallback, type ReactNode } from 'react'

export function PrintSheet({
  children,
  landscape = false,
  className = '',
}: {
  children: ReactNode
  landscape?: boolean
  className?: string
}) {
  return <div className={`print-sheet ${landscape ? 'landscape' : ''} ${className}`}>{children}</div>
}

/** 打印：可指定 A4 横向，退出后移除注入样式 */
export function usePrint() {
  return useCallback((options?: { landscape?: boolean }) => {
    const style = document.createElement('style')
    style.setAttribute('data-print-page', 'true')
    style.textContent = `@page { size: A4 ${options?.landscape ? 'landscape' : 'portrait'}; margin: 12mm; }`
    document.head.appendChild(style)
    const cleanup = () => {
      style.remove()
      window.removeEventListener('afterprint', cleanup)
    }
    window.addEventListener('afterprint', cleanup)
    window.print()
    setTimeout(cleanup, 1500)
  }, [])
}

export function PrintToolbar({
  onPrint,
  landscape,
  extra,
}: {
  onPrint: () => void
  landscape?: boolean
  extra?: ReactNode
}) {
  return (
    <div className="flex items-center gap-2 no-print">
      {extra}
      <button type="button" className="btn-primary btn-sm" onClick={onPrint}>
        打印 / 导出 PDF{landscape ? '（A4 横向）' : ''}
      </button>
    </div>
  )
}
