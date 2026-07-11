import * as React from 'react'
import {
  Download,
  Eye,
  FileText,
  ImageIcon,
  LayoutGrid,
  List,
  Loader2,
  MapPin,
  Minus,
  Plus,
  Search,
  Send,
  ShoppingCart,
  Trash2,
  User,
  Users,
  Wrench,
  X,
  Check,
} from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/lib/auth'
import { customersApi, productsApi, productCategoriesApi, quotationsApi } from '@/lib/services'
import type { ICustomer, IProduct, IProductCategory, IQuotation, IQuotationItem, Paginated } from '@/lib/types'
import { QUOTATION_STATUS_LABELS } from '@/lib/types'
import { cn, formatCurrency, formatDate, formatDateTime } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState } from '@/components/ui/empty-state'
import { Pagination } from '@/components/ui/pagination'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'
import { motion, AnimatePresence } from 'framer-motion'
import { QuotationDocument, TEMPLATE_OPTIONS, preloadImages } from '@/components/QuotationDocument'
import type { TemplateStyle } from '@/components/QuotationDocument'

const STATUS_COLORS: Record<IQuotation['status'], string> = {
  draft: 'bg-secondary text-secondary-foreground border-border',
  sent: 'bg-primary/10 text-primary border-primary/20',
  viewed: 'bg-amber-50 text-amber-600 border-amber-100',
  deal: 'bg-emerald-50 text-emerald-600 border-emerald-100',
  expired: 'bg-rose-50 text-rose-600 border-rose-100',
}

// 报价单卡片左侧细边强调色（取代顶部色带）
const STATUS_ACCENTS: Record<IQuotation['status'], string> = {
  draft: 'border-l-stone-300',
  sent: 'border-l-blue-400',
  viewed: 'border-l-amber-400',
  deal: 'border-l-emerald-400',
  expired: 'border-l-rose-400',
}

// 价格级别颜色常量
const PRICE_LEVEL_COLORS: Record<string, string> = {
  normal: 'bg-emerald-50 text-emerald-600 border-emerald-100',
  warning: 'bg-amber-50 text-amber-600 border-amber-100',
  critical: 'bg-rose-50 text-rose-600 border-rose-100',
}

const PRICE_LEVEL_LABELS: Record<string, string> = {
  normal: '正常',
  warning: '待审批',
  critical: '限价审批',
}

const PRICE_LEVEL_ACCENTS: Record<string, string> = {
  normal: 'border-l-emerald-400',
  warning: 'border-l-amber-400',
  critical: 'border-l-rose-400',
}

type QuotationItemDraft = {
  id: string
  productId?: string | null
  productModel: string
  productName: string
  category?: string | null
  productImage?: string | null
  listPrice: number
  guidePrice: number
  dealPrice: number
  quantity: number
  subtotal: number
}

function genId() {
  return 'tmp_' + Math.random().toString(36).slice(2, 10)
}

// 移动端检测 hook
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

// ============ 客户选择对话框 ============

function CustomerSelectDialog({
  open,
  onOpenChange,
  onSelect,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSelect: (customer: ICustomer) => void
}) {
  const [keyword, setKeyword] = React.useState('')
  const [customers, setCustomers] = React.useState<ICustomer[]>([])
  const [loading, setLoading] = React.useState(false)
  const [page, setPage] = React.useState(1)
  const [hasMore, setHasMore] = React.useState(true)
  const [mode, setMode] = React.useState<'select' | 'manual'>('select')
  const [manualName, setManualName] = React.useState('')
  const [manualPhone, setManualPhone] = React.useState('')
  const [manualAddress, setManualAddress] = React.useState('')

  const loadCustomers = React.useCallback(async (reset = false) => {
    if (reset) setPage(1)
    setLoading(true)
    try {
      const res = await customersApi.list({
        page: reset ? 1 : page,
        pageSize: 20,
        keyword: keyword || undefined,
      })
      if (reset) {
        setCustomers(res.items)
      } else {
        setCustomers((prev) => [...prev, ...res.items])
      }
      setHasMore(reset ? 1 < res.totalPages : page < res.totalPages)
      if (reset) setPage(2)
      else setPage((p) => p + 1)
    } catch {
      toast.error('加载客户列表失败')
    } finally {
      setLoading(false)
    }
  }, [keyword, page])

  React.useEffect(() => {
    if (open) {
      setKeyword('')
      setCustomers([])
      setPage(1)
      setHasMore(true)
      setMode('select')
      setManualName('')
      setManualPhone('')
      setManualAddress('')
    }
  }, [open])

  React.useEffect(() => {
    if (open && mode === 'select') {
      loadCustomers(true)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keyword, open, mode])

  const handleSelect = (customer: ICustomer) => {
    onSelect(customer)
    onOpenChange(false)
  }

  const handleManualAdd = () => {
    if (!manualName.trim()) {
      toast.error('请输入客户姓名')
      return
    }
    if (!manualPhone.trim()) {
      toast.error('请输入联系电话')
      return
    }
    const tempCustomer: ICustomer = {
      id: 'temp_' + Math.random().toString(36).slice(2, 10),
      name: manualName.trim(),
      phone: manualPhone.trim(),
      address: manualAddress.trim(),
      status: 'pending',
      remark: '',
      followUpRemark: '',
      followUpStatus: 'pending',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }
    onSelect(tempCustomer)
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[80vh] flex flex-col p-0">
        <DialogHeader className="px-6 pt-5 pb-3 border-b border-border">
          <DialogTitle className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-md">
              <Users className="h-4 w-4" />
            </div>
            <span className="text-base font-bold text-foreground">选择客户</span>
          </DialogTitle>
        </DialogHeader>

        {/* 模式切换 */}
        <div className="px-6 pt-4">
          <div className="flex gap-1 p-1 bg-muted rounded-lg">
            <button
              className={cn(
                'flex-1 h-8 text-xs font-medium rounded-md transition-all',
                mode === 'select'
                  ? 'bg-background text-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground',
              )}
              onClick={() => setMode('select')}
            >
              从客户列表选择
            </button>
            <button
              className={cn(
                'flex-1 h-8 text-xs font-medium rounded-md transition-all',
                mode === 'manual'
                  ? 'bg-background text-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground',
              )}
              onClick={() => setMode('manual')}
            >
              手动添加临时客户
            </button>
          </div>
        </div>

        {mode === 'select' ? (
          <>
            {/* 搜索框 */}
            <div className="px-6 pt-3 pb-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  placeholder="搜索客户姓名或电话"
                  className="pl-9 h-9 text-sm rounded-lg"
                  autoFocus
                />
              </div>
            </div>

            {/* 客户列表 */}
            <ScrollArea className="flex-1 px-6 py-2">
              {loading && customers.length === 0 ? (
                <div className="py-12 text-center">
                  <Loader2 className="mx-auto h-6 w-6 animate-spin text-muted-foreground" />
                  <p className="mt-2 text-sm text-muted-foreground">加载中...</p>
                </div>
              ) : customers.length === 0 ? (
                <div className="py-12 text-center">
                  <Users className="mx-auto h-8 w-8 text-muted-foreground/30" />
                  <p className="mt-2 text-sm text-muted-foreground">暂无客户</p>
                </div>
              ) : (
                <div className="space-y-1.5">
                  {customers.map((c) => (
                    <button
                      key={c.id}
                      onClick={() => handleSelect(c)}
                      className="w-full text-left p-3 rounded-xl border border-border hover:border-primary/20 hover:bg-muted/30 transition-all duration-200 group"
                    >
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-secondary text-secondary-foreground">
                          <User className="h-4 w-4" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold text-foreground">{c.name}</p>
                          <p className="text-xs font-mono text-muted-foreground mt-0.5">{c.phone}</p>
                          {c.address && (
                            <p className="text-xs text-muted-foreground mt-0.5 truncate flex items-center gap-1">
                              <MapPin className="h-3 w-3 shrink-0" />
                              {c.address}
                            </p>
                          )}
                        </div>
                        <div className="shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
                          <div className="h-7 w-7 rounded-lg bg-primary flex items-center justify-center">
                            <Check className="h-3.5 w-3.5 text-primary-foreground" />
                          </div>
                        </div>
                      </div>
                    </button>
                  ))}
                  {hasMore && (
                    <button
                      onClick={() => loadCustomers(false)}
                      disabled={loading}
                      className="w-full py-2.5 text-xs text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg transition-colors"
                    >
                      {loading ? (
                        <Loader2 className="mx-auto h-4 w-4 animate-spin" />
                      ) : (
                        '加载更多'
                      )}
                    </button>
                  )}
                </div>
              )}
            </ScrollArea>
          </>
        ) : (
          /* 手动添加模式 */
          <div className="px-6 py-4 space-y-3">
            <div>
              <Label className="text-xs text-muted-foreground font-medium">客户姓名</Label>
              <Input
                value={manualName}
                onChange={(e) => setManualName(e.target.value)}
                placeholder="请输入客户姓名"
                className="mt-1.5 h-9 text-sm rounded-lg"
                autoFocus
              />
            </div>
            <div>
              <Label className="text-xs text-muted-foreground font-medium">联系电话</Label>
              <Input
                value={manualPhone}
                onChange={(e) => setManualPhone(e.target.value.replace(/\D/g, '').slice(0, 11))}
                placeholder="请输入手机号码"
                className="mt-1.5 h-9 text-sm font-mono rounded-lg"
                inputMode="numeric"
                maxLength={11}
              />
            </div>
            <div>
              <Label className="text-xs text-muted-foreground font-medium">客户地址</Label>
              <Input
                value={manualAddress}
                onChange={(e) => setManualAddress(e.target.value)}
                placeholder="请输入客户地址（选填）"
                className="mt-1.5 h-9 text-sm rounded-lg"
              />
            </div>
            <div className="pt-2">
              <Button
                className="w-full bg-primary hover:bg-primary/90 text-primary-foreground shadow-md shadow-primary/20 h-9"
                onClick={handleManualAdd}
              >
                <Plus className="h-3.5 w-3.5 mr-1.5" />
                添加临时客户
              </Button>
            </div>
          </div>
        )}

        <DialogFooter className="px-6 py-3 border-t border-border">
          <Button variant="outline" onClick={() => onOpenChange(false)} className="border-border">
            取消
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ============ 报价单列表卡片 ============

function QuotationCard({
  quotation,
  onView,
  onCopy,
  onExport,
  onDelete,
  isAdmin,
}: {
  quotation: IQuotation
  onView: () => void
  onCopy: () => void
  onExport: (format: 'pdf' | 'excel' | 'png') => void
  onDelete: () => void
  isAdmin: boolean
}) {
  return (
    <Card
      className={cn(
        'group relative overflow-hidden border border-border/50 border-l-[3px] bg-card shadow-sm transition-all duration-300 hover:shadow-md hover:shadow-black/[0.04]',
        PRICE_LEVEL_ACCENTS[quotation.priceLevel || 'normal'],
      )}
    >
      <div className="p-4">
        {/* 顶部：客户名 + 状态 */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <User className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-foreground truncate">{quotation.customerName || '未命名客户'}</p>
              <p className="mt-0.5 font-mono text-[10px] text-muted-foreground">{quotation.quotationNo}</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <Badge variant="outline" className={cn('border font-medium text-[10px]', STATUS_COLORS[quotation.status])}>
              {QUOTATION_STATUS_LABELS[quotation.status]}
            </Badge>
            {quotation.priceLevel && quotation.priceLevel !== 'normal' && (
              <Badge variant="outline" className={cn('shrink-0 border font-medium text-[10px]', PRICE_LEVEL_COLORS[quotation.priceLevel])}>
                {PRICE_LEVEL_LABELS[quotation.priceLevel]}
              </Badge>
            )}
            {quotation.approvalStatus === 'pending' && (
              <Badge variant="outline" className="shrink-0 border border-amber-200 bg-amber-50 text-amber-600 font-medium text-[10px]">
                待审批
              </Badge>
            )}
            {quotation.approvalStatus === 'approved' && (
              <Badge variant="outline" className="shrink-0 border border-emerald-200 bg-emerald-50 text-emerald-600 font-medium text-[10px]">
                已批准
              </Badge>
            )}
            {quotation.approvalStatus === 'rejected' && (
              <Badge variant="outline" className="shrink-0 border border-rose-200 bg-rose-50 text-rose-600 font-medium text-[10px]">
                已拒绝
              </Badge>
            )}
          </div>
        </div>

        {/* 价格区域 */}
        <div className="mt-3 pt-3 border-t border-border/50">
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium">报价金额</p>
          <div className="flex items-baseline gap-2 mt-0.5">
            <p className="text-xl font-bold tracking-tight text-primary font-mono">
              {formatCurrency(quotation.finalPrice)}
            </p>
            {quotation.totalListPrice > quotation.finalPrice && (
              <span className="text-xs text-muted-foreground line-through font-mono">
                {formatCurrency(quotation.totalListPrice)}
              </span>
            )}
          </div>
          <p className="mt-1 text-[10px] text-muted-foreground">{formatDate(quotation.createdAt)} · {quotation.guideName}</p>
        </div>
      </div>

      {/* 操作按钮 */}
      <div className="flex items-center border-t border-border/50 bg-muted/20">
        <Button variant="ghost" className="flex-1 h-10 rounded-none px-0 text-muted-foreground hover:text-foreground hover:bg-muted/60" onClick={onView} title="查看">
          <Eye className="h-4 w-4" />
        </Button>
        <div className="w-px h-4 bg-border/50" />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" className="flex-1 h-10 rounded-none px-0 text-muted-foreground hover:text-foreground hover:bg-muted/60" title="导出">
              <Download className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-36">
            <DropdownMenuItem onClick={() => onExport('pdf')}>
              <FileText className="h-3.5 w-3.5 mr-2 text-muted-foreground" />
              导出 PDF
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => onExport('excel')}>
              <FileText className="h-3.5 w-3.5 mr-2 text-muted-foreground" />
              导出 Excel
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => onExport('png')}>
              <ImageIcon className="h-3.5 w-3.5 mr-2 text-muted-foreground" />
              导出图片
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        {isAdmin && (
          <>
            <div className="w-px h-4 bg-border/50" />
            <Button variant="ghost" className="flex-1 h-10 rounded-none px-0 text-destructive hover:text-destructive hover:bg-destructive/5" onClick={onDelete} title="删除">
              <Trash2 className="h-4 w-4" />
            </Button>
          </>
        )}
      </div>
    </Card>
  )
}

// ============ 查看报价单对话框（文档风格）============

function ViewQuotationDialog({
  open,
  onClose,
  quotation,
  onStatusChange,
  isAdmin,
}: {
  open: boolean
  onClose: () => void
  quotation: IQuotation | null
  onStatusChange: () => void
  isAdmin: boolean
}) {
  const isMobile = useIsMobile()
  const [detail, setDetail] = React.useState<IQuotation | null>(null)
  const [loading, setLoading] = React.useState(false)
  const [storeInfo, setStoreInfo] = React.useState<{ name: string; address: string; phone?: string | null } | null>(null)
  const [exporting, setExporting] = React.useState<string | null>(null)
  const [showDealConfirm, setShowDealConfirm] = React.useState(false)
  const [confirmingDeal, setConfirmingDeal] = React.useState(false)
  const [approving, setApproving] = React.useState(false)
  const [template, setTemplate] = React.useState<TemplateStyle>('minimal')
  const quoteRef = React.useRef<HTMLDivElement>(null)
  const exportRef = React.useRef<HTMLDivElement>(null)

  React.useEffect(() => {
    if (open && quotation) {
      setLoading(true)
      quotationsApi.detail(quotation.id)
        .then((res) => {
          setDetail(res)
          setStoreInfo({
            name: '西门子家电体验店',
            address: '请联系门店获取详细地址',
            phone: '400-889-9999',
          })
        })
        .catch(() => setDetail(quotation))
        .finally(() => setLoading(false))
    } else {
      setDetail(null)
      setStoreInfo(null)
    }
  }, [open, quotation])

  const data = detail || quotation
  const items = data?.items || []

  // 人民币大写转换由 QuotationDocument 组件内置

  const handleSend = async () => {
    if (!data) return
    try {
      await quotationsApi.updateStatus(data.id, 'sent')
      toast.success('报价单已发送')
      onStatusChange()
      onClose()
    } catch {
      /* ignored */
    }
  }

  const handleConfirmDeal = async () => {
    if (!data) return
    setConfirmingDeal(true)
    try {
      await quotationsApi.confirmDeal(data.id)
      toast.success('已确认成交')
      setShowDealConfirm(false)
      onStatusChange()
      onClose()
    } catch {
      /* ignored */
    } finally {
      setConfirmingDeal(false)
    }
  }

  const handleExpire = async () => {
    if (!data) return
    try {
      await quotationsApi.updateStatus(data.id, 'expired')
      toast.success('已标记为失效')
      onStatusChange()
      onClose()
    } catch {
      /* ignored */
    }
  }

  const handleApprove = async (approved: boolean) => {
    if (!data) return
    setApproving(true)
    try {
      const token = sessionStorage.getItem('telesales_token')
      const response = await fetch(`/api/quotations/${data.id}/approve`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ approved, remark: '' }),
      })
      if (!response.ok) throw new Error('审批失败')
      toast.success(approved ? '已批准' : '已拒绝')
      onStatusChange()
      onClose()
    } catch {
      toast.error('操作失败')
    } finally {
      setApproving(false)
    }
  }

  const handleExportPDF = async () => {
    if (!data) return
    setExporting('pdf')
    try {
      const exportContainer = document.getElementById('quotation-export-container')
      if (!exportContainer) {
        toast.error('导出容器未找到')
        return
      }
      await preloadImages(exportContainer)
      await new Promise((resolve) => setTimeout(resolve, 200))

      const { default: html2canvas } = await import('html2canvas')
      const { default: jsPDF } = await import('jspdf')
      const canvas = await html2canvas(exportContainer, {
        scale: 2,
        useCORS: true,
        allowTaint: true,
        backgroundColor: '#ffffff',
        width: 794,
        windowWidth: 794,
      })
      const imgData = canvas.toDataURL('image/png')
      const pdf = new jsPDF('p', 'mm', 'a4')
      const pdfWidth = pdf.internal.pageSize.getWidth()
      const pdfHeight = pdf.internal.pageSize.getHeight()
      const imgWidth = canvas.width
      const imgHeight = canvas.height
      const ratio = pdfWidth / imgWidth
      const scaledHeight = imgHeight * ratio

      if (scaledHeight <= pdfHeight) {
        // 单页 - 直接放入
        pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, scaledHeight)
      } else {
        // 多页 - 按页切割图片，避免空白页
        const pageCanvas = document.createElement('canvas')
        const pageCtx = pageCanvas.getContext('2d')!
        const pageHeightPx = Math.ceil(pdfHeight / ratio)
        const totalPages = Math.ceil(imgHeight / pageHeightPx)

        for (let i = 0; i < totalPages; i++) {
          const startY = i * pageHeightPx
          const sliceHeight = Math.min(pageHeightPx, imgHeight - startY)
          pageCanvas.width = imgWidth
          pageCanvas.height = sliceHeight
          pageCtx.fillStyle = '#ffffff'
          pageCtx.fillRect(0, 0, imgWidth, sliceHeight)
          pageCtx.drawImage(canvas, 0, startY, imgWidth, sliceHeight, 0, 0, imgWidth, sliceHeight)
          const pageData = pageCanvas.toDataURL('image/png')
          if (i > 0) pdf.addPage()
          pdf.addImage(pageData, 'PNG', 0, 0, pdfWidth, sliceHeight * ratio)
        }
      }
      pdf.save(`报价单_${data.quotationNo}.pdf`)
      toast.success('PDF 已导出')
    } catch {
      toast.error('导出失败，请重试')
    } finally {
      setExporting(null)
    }
  }

  const handleExportExcel = async () => {
    if (!data) return
    setExporting('excel')
    try {
      const token = sessionStorage.getItem('telesales_token')
      const response = await fetch(`/api/quotations/${data.id}/export?format=excel`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
      if (!response.ok) throw new Error('导出失败')
      const blob = await response.blob()
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `报价单_${data.quotationNo}.xls`
      link.click()
      URL.revokeObjectURL(url)
      toast.success('Excel 已导出')
    } catch {
      toast.error('导出失败，请重试')
    } finally {
      setExporting(null)
    }
  }

  const handleExportPNG = async () => {
    if (!data) return
    setExporting('png')
    try {
      const exportContainer = document.getElementById('quotation-export-container')
      if (!exportContainer) {
        toast.error('导出容器未找到')
        return
      }
      await preloadImages(exportContainer)
      await new Promise((resolve) => setTimeout(resolve, 200))

      const { default: html2canvas } = await import('html2canvas')
      const canvas = await html2canvas(exportContainer, {
        scale: 2,
        useCORS: true,
        allowTaint: true,
        backgroundColor: '#ffffff',
        width: 794,
        windowWidth: 794,
      })
      const link = document.createElement('a')
      link.download = `报价单_${data.quotationNo}.png`
      link.href = canvas.toDataURL('image/png')
      link.click()
      toast.success('图片已导出')
    } catch {
      toast.error('导出失败，请重试')
    } finally {
      setExporting(null)
    }
  }

  const handleExportInstallImages = async () => {
    if (!data) return
    const itemsWithInstall = items.filter((it) => it.installImages && it.installImages.length > 0)
    if (itemsWithInstall.length === 0) {
      toast.warning('暂无安装示意图可导出')
      return
    }
    setExporting('install')
    try {
      const exportContainer = document.getElementById('quotation-export-container')
      if (!exportContainer) {
        toast.error('导出容器未找到')
        return
      }
      await preloadImages(exportContainer)
      await new Promise((resolve) => setTimeout(resolve, 500))

      // 只截取安装图部分
      const installSection = exportContainer.querySelector('[data-install-section]') as HTMLElement
      const target = installSection || exportContainer
      const { default: html2canvas } = await import('html2canvas')
      const canvas = await html2canvas(target, {
        scale: 2,
        useCORS: true,
        allowTaint: true,
        backgroundColor: '#ffffff',
        width: 794,
        windowWidth: 794,
      })
      const link = document.createElement('a')
      link.download = `安装示意图_${data.quotationNo}.png`
      link.href = canvas.toDataURL('image/png')
      link.click()
      toast.success('安装示意图已导出')
    } catch {
      toast.error('导出失败，请重试')
    } finally {
      setExporting(null)
    }
  }

  return (
    <>
      <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
        <DialogContent hideClose className="p-0 overflow-hidden flex flex-col h-[100dvh] max-h-[100dvh] w-full max-w-none rounded-none sm:h-auto sm:max-h-[92vh] sm:max-w-4xl sm:rounded-2xl">
          <DialogHeader className="px-6 pt-5 pb-4 border-b border-border flex flex-row items-center justify-between bg-muted/20">
            <DialogTitle className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-md">
                <FileText className="h-4.5 w-4.5" />
              </div>
              <div>
                <span className="text-base font-bold text-foreground">报价单详情</span>
                {data && (
                  <Badge
                    variant="outline"
                    className={cn('ml-2 border font-medium', STATUS_COLORS[data.status])}
                  >
                    {QUOTATION_STATUS_LABELS[data.status]}
                  </Badge>
                )}
              </div>
            </DialogTitle>
            <div className="flex items-center gap-2">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    size="sm"
                    className="bg-primary hover:bg-primary/90 text-primary-foreground shadow-md shadow-primary/20"
                    disabled={!!exporting}
                  >
                    {exporting && <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />}
                    <Download className="h-3.5 w-3.5 mr-1.5" />
                    导出
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-44">
                  <DropdownMenuItem onClick={handleExportPDF}>
                    <FileText className="h-4 w-4 mr-2 text-muted-foreground" />
                    导出为 PDF
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={handleExportExcel}>
                    <FileText className="h-4 w-4 mr-2 text-muted-foreground" />
                    导出为 Excel
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={handleExportPNG}>
                    <ImageIcon className="h-4 w-4 mr-2 text-muted-foreground" />
                    导出为图片
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={handleExportInstallImages}>
                    <Wrench className="h-4 w-4 mr-2 text-muted-foreground" />
                    导出安装图
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </DialogHeader>

          <div className="overflow-y-auto flex-1 min-h-0 sm:flex-initial sm:max-h-[calc(92vh-180px)]">
            {loading && !data ? (
              <div className="p-8">
                <Skeleton className="h-96 rounded-xl" />
              </div>
            ) : !data ? null : (
              <div className="p-6">
                {/* 模板选择器 - 颜色按钮 */}
                <div className="mb-4 flex items-center gap-3">
                  <span className="text-xs font-medium text-muted-foreground shrink-0">风格</span>
                  <div className="flex items-center gap-2">
                    {TEMPLATE_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        onClick={() => setTemplate(opt.value)}
                        className={cn(
                          'h-8 w-8 rounded-full transition-all duration-200 ring-2 ring-offset-2',
                          template === opt.value
                            ? 'ring-primary scale-110 shadow-md'
                            : 'ring-transparent hover:scale-105',
                        )}
                        style={{ backgroundColor: opt.color }}
                        title={opt.label}
                        aria-label={opt.label}
                      />
                    ))}
                  </div>
                </div>

                {/* 预览区域 - 所见即所得 */}
                <div className="flex justify-center overflow-auto bg-muted/20 rounded-xl p-2 sm:p-4">
                  <div style={{
                    transform: isMobile ? 'scale(0.42)' : 'scale(0.75)',
                    transformOrigin: 'top center',
                  }}>
                    <QuotationDocument
                      data={data}
                      storeInfo={storeInfo}
                      template={template}
                      innerRef={quoteRef}
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 离屏导出容器 - 固定794px宽度，不受Dialog影响 */}
          {data && (
            <div
              id="quotation-export-container"
              style={{
                position: 'fixed',
                left: '-9999px',
                top: 0,
                width: '794px',
                background: '#fff',
                zIndex: -1,
              }}
            >
              <QuotationDocument
                data={data}
                storeInfo={storeInfo}
                template={template}
              />
            </div>
          )}

          <div className="px-6 py-4 border-t border-border bg-muted/20 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Button variant="outline" onClick={onClose} className="border-border">关闭</Button>
              {data?.approvalStatus === 'pending' && isAdmin && (
                <>
                  <Button
                    variant="outline"
                    className="border-rose-200 text-rose-600 hover:bg-rose-50"
                    onClick={() => handleApprove(false)}
                    disabled={approving}
                  >
                    拒绝
                  </Button>
                  <Button
                    className="bg-emerald-600 hover:bg-emerald-700 text-white"
                    onClick={() => handleApprove(true)}
                    disabled={approving}
                  >
                    {approving && <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />}
                    批准报价
                  </Button>
                </>
              )}
            </div>
            <div className="flex items-center gap-2">
              {data && data.status === 'draft' && (
                <Button
                  onClick={handleSend}
                  className="bg-primary hover:bg-primary/90 text-primary-foreground shadow-md shadow-primary/20"
                >
                  <Send className="h-4 w-4 mr-1.5" />确认报价
                </Button>
              )}
              {data && (data.status === 'sent' || data.status === 'viewed') && (
                <>
                  <Button variant="outline" onClick={handleExpire} className="border-border">
                    标记失效
                  </Button>
                  <Button
                    onClick={() => setShowDealConfirm(true)}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white shadow-md shadow-emerald-900/20"
                  >
                    确认成交
                  </Button>
                </>
              )}
              {data && data.status === 'deal' && !isAdmin && (
                <Badge variant="outline" className="bg-emerald-50 text-emerald-600 border-emerald-100">
                  已成交
                </Badge>
              )}
              {isAdmin && data && data.status === 'deal' && (
                <Button variant="outline" onClick={handleExpire} className="border-border">
                  撤销成交
                </Button>
              )}
            </div>
          </div>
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
              确认客户 <strong>{data?.customerName || '该客户'}</strong> 已成交付款？
            </p>
            {data && (
              <p className="text-sm text-muted-foreground">
                成交金额：¥{data.finalPrice.toLocaleString()}
              </p>
            )}
            <div className="rounded-lg bg-amber-50 p-3 text-sm text-amber-700">
              ⚠️ 确认后不可修改，仅管理员可更改
            </div>
            <div className="flex gap-2 justify-end">
              <Button variant="outline" onClick={() => setShowDealConfirm(false)}>
                取消
              </Button>
              <Button onClick={handleConfirmDeal} disabled={confirmingDeal}>
                {confirmingDeal && <Loader2 className="h-4 w-4 animate-spin mr-1.5" />}
                确认成交
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}

// ============ 新建报价单（购物车风格）============

function QuotationEditor({
  editingId,
  onSaved,
  onCancel,
  categories,
}: {
  editingId?: string | null
  onSaved: () => void
  onCancel: () => void
  categories: IProductCategory[]
}) {
  const { account } = useAuth()
  const isMobile = useIsMobile()
  const [cartOpen, setCartOpen] = React.useState(false)

  const [customerName, setCustomerName] = React.useState('')
  const [customerPhone, setCustomerPhone] = React.useState('')
  const [customerAddress, setCustomerAddress] = React.useState('')
  const [selectedCustomerId, setSelectedCustomerId] = React.useState<string | null>(null)
  const [customerSelectOpen, setCustomerSelectOpen] = React.useState(false)
  const [customerMode, setCustomerMode] = React.useState<'select' | 'manual'>('select')
  const [items, setItems] = React.useState<QuotationItemDraft[]>([])
  const [remark, setRemark] = React.useState('')
  const [validDays, setValidDays] = React.useState('7')
  const [discount, setDiscount] = React.useState('')
  const [subsidyRate, setSubsidyRate] = React.useState('')
  const [saving, setSaving] = React.useState(false)
  const [sending, setSending] = React.useState(false)
  const [priceWarning, setPriceWarning] = React.useState<'normal' | 'warning' | 'critical' | null>(null)

  // 产品浏览
  const [productKeyword, setProductKeyword] = React.useState('')
  const [selectedProductCategory, setSelectedProductCategory] = React.useState('')
  const [productResults, setProductResults] = React.useState<IProduct[]>([])
  const [productLoading, setProductLoading] = React.useState(false)
  const [productPage, setProductPage] = React.useState(1)
  const [hasMoreProducts, setHasMoreProducts] = React.useState(true)

  // 加载编辑中的报价单
  React.useEffect(() => {
    if (editingId) {
      quotationsApi.detail(editingId).then((q) => {
        setCustomerName(q.customerName || '')
        setCustomerPhone(q.customerPhone || '')
        setCustomerAddress(q.customerAddress || '')
        setRemark(q.remark || '')
        setValidDays(String(q.validDays))
        setDiscount(String(q.discount || ''))
        setSubsidyRate(String(q.subsidyRate || ''))
        setItems(
          (q.items || []).map((it) => ({
            id: it.id,
            productId: it.productId,
            productModel: it.productModel,
            productName: it.productName,
            category: it.category,
            productImage: it.productImage,
            listPrice: it.listPrice,
            guidePrice: it.guidePrice,
            dealPrice: it.dealPrice,
            quantity: it.quantity,
            subtotal: it.subtotal,
          })),
        )
      }).catch(() => {})
    }
  }, [editingId])

  // 加载产品列表
  const loadProducts = React.useCallback(async (reset = false) => {
    if (reset) setProductPage(1)
    setProductLoading(true)
    try {
      const page = reset ? 1 : productPage
      const res = await productsApi.list({
        page,
        pageSize: 12,
        keyword: productKeyword || undefined,
        category: selectedProductCategory || undefined,
        active: true,
      })
      if (reset) {
        setProductResults(res.items)
      } else {
        setProductResults((prev) => [...prev, ...res.items])
      }
      setHasMoreProducts(page < res.totalPages)
      if (reset) setProductPage(2)
      else setProductPage(page + 1)
    } catch {
      /* ignored */
    } finally {
      setProductLoading(false)
    }
  }, [productKeyword, selectedProductCategory, productPage])

  // 初始加载 & 搜索/分类变化时重新加载
  React.useEffect(() => {
    loadProducts(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productKeyword, selectedProductCategory])

  const addProduct = (product: IProduct) => {
    const existing = items.find((it) => it.productId === product.id)
    if (existing) {
      updateItemQty(existing.id, existing.quantity + 1)
      toast.success('已增加数量')
    } else {
      const newItem: QuotationItemDraft = {
        id: genId(),
        productId: product.id,
        productModel: product.model,
        productName: product.spec || product.model,
        category: product.category,
        productImage: product.mainImage,
        listPrice: product.listPrice,
        guidePrice: product.guidePrice,
        dealPrice: product.guidePrice,
        quantity: 1,
        subtotal: product.guidePrice,
      }
      setItems([...items, newItem])
      toast.success('已添加到报价单')
    }
  }

  const updateItemQty = (id: string, qty: number) => {
    const newQty = Math.max(1, qty)
    setItems((prev) =>
      prev.map((it) =>
        it.id === id
          ? { ...it, quantity: newQty, subtotal: Number((it.dealPrice * newQty).toFixed(2)) }
          : it,
      ),
    )
  }

  const updateItemDealPrice = (id: string, price: number) => {
    setItems((prev) =>
      prev.map((it) =>
        it.id === id
          ? { ...it, dealPrice: price, subtotal: Number((price * it.quantity).toFixed(2)) }
          : it,
      ),
    )
  }

  const removeItem = (id: string) => {
    setItems((prev) => prev.filter((it) => it.id !== id))
  }

  // 计算汇总
  const totalListPrice = items.reduce((sum, it) => sum + it.listPrice * it.quantity, 0)
  const totalDealPrice = items.reduce((sum, it) => sum + it.dealPrice * it.quantity, 0)
  const discountVal = Number(discount) || 0
  const subsidyRateVal = Number(subsidyRate) || 0
  const subsidyAmount = totalDealPrice > 0 && subsidyRateVal > 0
    ? Number((totalDealPrice * subsidyRateVal / 100).toFixed(2))
    : 0
  const finalPrice = Math.max(0, totalDealPrice - discountVal - subsidyAmount)

  const buildPayload = (status: IQuotation['status']) => ({
    customerId: selectedCustomerId || undefined,
    customerName: customerName.trim() || undefined,
    customerPhone: customerPhone.trim() || undefined,
    customerAddress: customerAddress.trim() || undefined,
    guideName: account?.name || '',
    status,
    validDays: Number(validDays) || 7,
    discount: discountVal,
    subsidyRate: subsidyRateVal,
    subsidyAmount,
    remark: remark.trim() || undefined,
    items: items.map((it, idx) => ({
      productId: it.productId,
      productModel: it.productModel,
      productName: it.productName,
      category: it.category,
      productImage: it.productImage,
      listPrice: it.listPrice,
      guidePrice: it.guidePrice,
      dealPrice: it.dealPrice,
      quantity: it.quantity,
      subtotal: it.subtotal,
      sortOrder: idx,
    })),
  })

  const handleSelectCustomer = (customer: ICustomer) => {
    setCustomerName(customer.name)
    setCustomerPhone(customer.phone)
    setCustomerAddress(customer.address)
    setSelectedCustomerId(customer.id)
    setCustomerMode('select')
    toast.success('已选择客户')
  }

  const validate = (): boolean => {
    if (items.length === 0) {
      toast.error('请至少添加一个产品')
      return false
    }
    return true
  }

  // 前端预计算价格级别（用于发送前提醒）
  const calculateClientPriceLevel = (): 'normal' | 'warning' | 'critical' => {
    const guidePriceTotal = items.reduce((sum, item) => sum + (Number(item.guidePrice) || 0) * (Number(item.quantity) || 1), 0)
    const listPriceTotal = items.reduce((sum, item) => sum + (Number(item.listPrice) || 0) * (Number(item.quantity) || 1), 0)

    if (finalPrice < guidePriceTotal) {
      return 'critical'
    }
    // 默认门店折扣85折
    const storeFloor = listPriceTotal * 0.85
    if (finalPrice < storeFloor) {
      return 'warning'
    }
    return 'normal'
  }

  const doSend = async () => {
    setPriceWarning(null)
    setSending(true)
    try {
      const payload = buildPayload('sent')
      if (editingId) {
        await quotationsApi.update(editingId, payload)
        toast.success('报价单已发送')
      } else {
        await quotationsApi.create(payload)
        toast.success('报价单已创建并发送')
      }
      onSaved()
    } catch {
      /* ignored */
    } finally {
      setSending(false)
    }
  }

  const handleSaveDraft = async () => {
    if (!validate()) return
    setSaving(true)
    try {
      const payload = buildPayload('draft')
      if (editingId) {
        await quotationsApi.update(editingId, payload)
        toast.success('报价单已保存')
      } else {
        await quotationsApi.create(payload)
        toast.success('报价单已创建')
      }
      onSaved()
    } catch {
      /* ignored */
    } finally {
      setSaving(false)
    }
  }

  const handleSend = () => {
    if (!validate()) return
    if (!customerName.trim()) {
      toast.error('请填写客户姓名')
      return
    }
    if (!customerPhone.trim()) {
      toast.error('请填写客户电话')
      return
    }

    const level = calculateClientPriceLevel()
    if (level !== 'normal') {
      setPriceWarning(level)
      return
    }
    doSend()
  }

  const sortedCategories = [...categories].sort((a, b) => a.sortOrder - b.sortOrder)

  // ---------- 产品选择区内容（桌面 / 移动端共用）----------
  const productSelectionArea = (
    <>
      {/* 分类标签 + 搜索 */}
      <div className="space-y-3 mb-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={productKeyword}
            onChange={(e) => setProductKeyword(e.target.value)}
            placeholder="搜索产品型号 / 品牌"
            className={cn(
              'w-full border-border/60 bg-background pl-9 rounded-xl text-sm transition-colors focus-visible:border-primary/40',
              isMobile ? 'h-10' : 'h-11',
            )}
          />
        </div>
        <div className="overflow-x-auto overscroll-x-contain [scrollbar-width:none] [-webkit-overflow-scrolling:touch] [&::-webkit-scrollbar]:hidden">
          <div className="flex gap-2 pb-1 min-w-max">
            <button
              onClick={() => setSelectedProductCategory('')}
              className={cn(
                'shrink-0 rounded-full font-medium transition-all duration-200',
                isMobile ? 'px-3 py-1.5 text-xs' : 'px-4 py-2 text-sm',
                selectedProductCategory === ''
                  ? 'bg-primary text-primary-foreground shadow-md shadow-primary/20'
                  : 'bg-secondary text-secondary-foreground hover:bg-secondary/80',
              )}
            >
              全部
            </button>
            {sortedCategories.map((cat) => (
              <button
                key={cat.id}
                onClick={() => setSelectedProductCategory(cat.name)}
                className={cn(
                  'shrink-0 rounded-full font-medium transition-all duration-200 flex items-center gap-1.5',
                  isMobile ? 'px-3 py-1.5 text-xs' : 'px-4 py-2 text-sm',
                  selectedProductCategory === cat.name
                    ? 'bg-primary text-primary-foreground shadow-md shadow-primary/20'
                    : 'bg-secondary text-secondary-foreground hover:bg-secondary/80',
                )}
              >
                <span>{cat.icon || '📦'}</span>
                {cat.name}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 产品网格 */}
      <ScrollArea className="flex-1 -mx-1 px-1">
        {productLoading && productResults.length === 0 ? (
          <div className={cn('grid grid-cols-2 gap-3', !isMobile && 'md:grid-cols-3')}>
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className={cn('rounded-2xl', isMobile ? 'h-48' : 'h-56')} />
            ))}
          </div>
        ) : productResults.length === 0 ? (
          <EmptyState
            title="暂无产品"
            description="没有找到符合条件的产品"
            icon={<ShoppingCart className="h-7 w-7" />}
            className="py-16"
          />
        ) : (
          <div className="space-y-4">
            <div className={cn('grid grid-cols-2 gap-3', !isMobile && 'md:grid-cols-3')}>
              {productResults.map((p) => (
                <Card
                  key={p.id}
                  className="group flex flex-col overflow-hidden border border-border/50 bg-card shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:border-border hover:shadow-lg hover:shadow-black/[0.04]"
                >
                  {/* 图片容器 - 更干净的背景与比例 */}
                  <div className="relative aspect-[4/3] w-full overflow-hidden bg-muted/30">
                    {p.mainImage ? (
                      <img
                        src={p.mainImage}
                        alt={p.model}
                        className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-muted/40 to-muted/10">
                        <ImageIcon className={cn('text-muted-foreground/25', isMobile ? 'h-7 w-7' : 'h-9 w-9')} />
                      </div>
                    )}
                    {/* 分类标签 - 更小巧精致 */}
                    <div className="absolute top-2 left-2">
                      <span className="inline-flex items-center rounded-full border border-border/40 bg-background/80 px-2 py-0.5 text-[10px] font-medium text-muted-foreground shadow-sm backdrop-blur-md">
                        {p.category || '产品'}
                      </span>
                    </div>
                    {/* 国补标签 - 优雅的绿色点缀 */}
                    {p.subsidyEligible && (
                      <div className="absolute top-2 right-2">
                        <span className="inline-flex items-center rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-600 shadow-sm backdrop-blur-md">
                          国补
                        </span>
                      </div>
                    )}
                  </div>
                  {/* 内容区 */}
                  <div className={cn('flex flex-1 flex-col', isMobile ? 'gap-2 p-2.5' : 'gap-2.5 p-3.5')}>
                    <div className="min-w-0">
                      <h4 className={cn('font-semibold text-foreground truncate', isMobile ? 'text-xs' : 'text-sm')}>
                        {p.model}
                      </h4>
                      {p.brand && (
                        <p className="mt-0.5 truncate text-[11px] text-muted-foreground/80">{p.brand}</p>
                      )}
                    </div>
                    {/* 价格 + 加入按钮 */}
                    <div className="mt-auto flex items-end justify-between gap-2 pt-1">
                      <div className="min-w-0">
                        <p className="text-[9px] font-medium uppercase tracking-wider text-muted-foreground/70">零售价</p>
                        <p className={cn('font-bold tracking-tight text-foreground', isMobile ? 'text-sm' : 'text-base')}>
                          {formatCurrency(p.listPrice)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => addProduct(p)}
                        aria-label="加入报价单"
                        className={cn(
                          'inline-flex shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm shadow-primary/25 transition-all duration-200 hover:bg-primary/90 hover:shadow-md hover:shadow-primary/30 active:scale-90',
                          isMobile ? 'h-8 w-8' : 'h-9 w-9',
                        )}
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
            {hasMoreProducts && (
              <div className="flex justify-center py-4">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => loadProducts(false)}
                  disabled={productLoading}
                  className="border-border rounded-xl"
                >
                  {productLoading && <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />}
                  加载更多
                </Button>
              </div>
            )}
          </div>
        )}
      </ScrollArea>
    </>
  )

  // ---------- 报价单汇总区块（桌面 / 移动端共用）----------
  const summaryHeaderBlock = (
    <div className={cn('py-4 border-b border-border bg-muted/20', isMobile ? 'px-4' : 'px-5')}>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-md shadow-primary/20">
            <ShoppingCart className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-base font-bold text-foreground">报价单</h3>
            <p className="text-[11px] text-muted-foreground">
              {items.length} 件商品
            </p>
          </div>
        </div>
        {items.length > 0 && (
          <Button
            variant="ghost"
            size="sm"
            className="h-7 text-xs text-rose-500 hover:text-rose-600 hover:bg-rose-50"
            onClick={() => setItems([])}
          >
            <Trash2 className="h-3 w-3 mr-1" />
            清空
          </Button>
        )}
      </div>
    </div>
  )

  const customerInfoBlock = (
    <div className={cn('py-4 border-b border-border', isMobile ? 'px-4' : 'px-5')}>
      <div className="flex items-center justify-between mb-3">
        <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
          客户信息
        </h4>
        <Button
          variant="ghost"
          size="sm"
          className="h-7 text-xs text-foreground hover:text-foreground hover:bg-muted"
          onClick={() => setCustomerSelectOpen(true)}
        >
          <Users className="h-3.5 w-3.5 mr-1" />
          选择客户
        </Button>
      </div>

      {customerMode === 'select' && selectedCustomerId ? (
        <div className="rounded-xl border border-border bg-muted/30 p-3 space-y-2">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <User className="h-3.5 w-3.5" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-foreground truncate">{customerName || '未命名客户'}</p>
              {customerPhone && (
                <p className="text-xs font-mono text-muted-foreground">{customerPhone}</p>
              )}
            </div>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 text-xs text-muted-foreground hover:text-rose-600 hover:bg-rose-50"
              onClick={() => {
                setSelectedCustomerId(null)
                setCustomerName('')
                setCustomerPhone('')
                setCustomerAddress('')
              }}
            >
              <X className="h-3.5 w-3.5" />
            </Button>
          </div>
          {customerAddress && (
            <div className="flex items-start gap-1.5 pl-10">
              <MapPin className="h-3 w-3 text-muted-foreground mt-0.5 shrink-0" />
              <p className="text-xs text-muted-foreground break-all">{customerAddress}</p>
            </div>
          )}
          <button
            onClick={() => {
              setCustomerMode('manual')
            }}
            className="text-xs text-muted-foreground hover:text-foreground pl-10"
          >
            切换为手动输入
          </button>
        </div>
      ) : (
        <div className="space-y-2.5">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <User className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={customerName}
                onChange={(e) => {
                  setCustomerName(e.target.value)
                  setCustomerMode('manual')
                  setSelectedCustomerId(null)
                }}
                placeholder="客户姓名"
                className="pl-8 h-9 text-sm rounded-lg"
              />
            </div>
            <Input
              value={customerPhone}
              onChange={(e) => {
                setCustomerPhone(e.target.value.replace(/\D/g, '').slice(0, 11))
                setCustomerMode('manual')
                setSelectedCustomerId(null)
              }}
              placeholder="电话"
              className="w-28 h-9 text-sm font-mono rounded-lg"
              inputMode="numeric"
              maxLength={11}
            />
          </div>
          <div className="relative">
            <MapPin className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={customerAddress}
              onChange={(e) => {
                setCustomerAddress(e.target.value)
                setCustomerMode('manual')
                setSelectedCustomerId(null)
              }}
              placeholder="客户地址"
              className="pl-8 h-9 text-sm rounded-lg"
            />
          </div>
        </div>
      )}
    </div>
  )

  const itemsListBlock = (
    <div className={cn('py-4', isMobile ? 'px-4' : 'px-5')}>
      <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">
        已选商品
      </h4>
      {items.length === 0 ? (
        <div className="py-8 text-center text-sm text-muted-foreground">
          <ShoppingCart className="mx-auto h-8 w-8 mb-2 opacity-40" />
          <p>还没有添加商品</p>
          <p className="text-xs mt-0.5 text-muted-foreground/70">
            {isMobile ? '从上方选择产品加入报价单' : '从左侧选择产品加入报价单'}
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {items.map((item) => (
            <div
              key={item.id}
              className="group rounded-xl border border-border p-3 hover:border-primary/20 hover:bg-muted/30 transition-all duration-200"
            >
              <div className="flex gap-3">
                {item.productImage ? (
                  <img
                    src={item.productImage}
                    alt={item.productModel}
                    className="h-12 w-12 shrink-0 rounded-lg object-cover border border-border"
                  />
                ) : (
                  <div className="h-12 w-12 shrink-0 rounded-lg bg-muted flex items-center justify-center">
                    <FileText className="h-4 w-4 text-muted-foreground/50" />
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-foreground truncate">{item.productModel}</p>
                  <div className="mt-1.5 flex items-center gap-1.5">
                    {/* 数量控制器 */}
                    <div className="flex items-center rounded-lg border border-border bg-background overflow-hidden">
                      <button
                        onClick={() => updateItemQty(item.id, item.quantity - 1)}
                        className="h-6 w-6 flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="w-6 text-center text-xs font-mono font-semibold text-foreground">
                        {item.quantity}
                      </span>
                      <button
                        onClick={() => updateItemQty(item.id, item.quantity + 1)}
                        className="h-6 w-6 flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                    {/* 单价编辑 */}
                    <div className="flex-1">
                      <Input
                        type="number"
                        value={item.dealPrice}
                        onChange={(e) => updateItemDealPrice(item.id, Number(e.target.value) || 0)}
                        className="h-6 text-xs text-right font-mono font-semibold text-foreground px-2 border-border rounded-lg"
                        min={0}
                        step={0.01}
                      />
                    </div>
                  </div>
                </div>
              </div>
              <div className="mt-2 flex items-center justify-between">
                <span className="text-[11px] text-muted-foreground">
                  小计
                </span>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold bg-gradient-to-r from-primary to-primary/70 bg-clip-text text-transparent font-mono">
                    {formatCurrency(item.subtotal)}
                  </span>
                  <button
                    onClick={() => removeItem(item.id)}
                    className={cn(
                      'text-muted-foreground/50 hover:text-rose-500 transition-all',
                      isMobile ? 'opacity-100' : 'opacity-0 group-hover:opacity-100',
                    )}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )

  const priceSummaryBlock = (
    <div className={cn('border-t border-border bg-muted/30 py-4', isMobile ? 'px-4' : 'px-5')}>
      <div className="space-y-2 text-sm">
        <div className="flex items-center justify-between">
          <span className="text-muted-foreground text-xs">零售价合计</span>
          <span className="font-mono text-xs text-muted-foreground">
            {formatCurrency(totalListPrice)}
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-muted-foreground text-xs">成交价合计</span>
          <span className="font-mono font-semibold text-xs text-foreground">
            {formatCurrency(totalDealPrice)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-muted-foreground text-xs">优惠</span>
          <div className="flex items-center gap-1">
            <span className="text-xs text-muted-foreground">¥</span>
            <Input
              type="number"
              value={discount}
              onChange={(e) => setDiscount(e.target.value)}
              className="h-7 w-20 text-right font-mono text-xs border-border rounded-lg"
              min={0}
              step={0.01}
              placeholder="0"
            />
          </div>
        </div>
        {subsidyRateVal > 0 && (
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground text-xs">国补 ({subsidyRateVal}%)</span>
            <span className="font-mono text-xs text-emerald-500 font-medium">
              -{formatCurrency(subsidyAmount)}
            </span>
          </div>
        )}
        <Separator className="my-2 bg-border" />
        <div className="flex items-center justify-between">
          <span className="font-bold text-foreground">到手价</span>
          <span className="text-2xl font-black bg-gradient-to-r from-primary to-primary/70 bg-clip-text text-transparent font-mono tracking-tight">
            {formatCurrency(finalPrice)}
          </span>
        </div>
      </div>
    </div>
  )

  const actionButtonsBlock = (
    <div className={cn('border-t border-border py-3 flex gap-2 bg-background', isMobile ? 'px-4' : 'px-5')}>
      <Button variant="outline" className="flex-1 border-border" onClick={onCancel}>
        取消
      </Button>
      <Button
        variant="outline"
        className="flex-1 border-border"
        onClick={handleSaveDraft}
        disabled={saving || sending}
      >
        {saving && <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />}
        保存草稿
      </Button>
      <Button
        className={cn(
          'bg-primary hover:bg-primary/90 text-primary-foreground shadow-md shadow-primary/20',
          isMobile ? 'flex-[1.4]' : 'flex-1',
        )}
        onClick={handleSend}
        disabled={saving || sending}
      >
        {sending && <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />}
        <Send className="h-3.5 w-3.5 mr-1.5" />
        确认报价
      </Button>
    </div>
  )

  return (
    <>
    {isMobile ? (
    // ========== 移动端：上下堆叠 + 悬浮购物车按钮 ==========
    <div className="flex flex-col h-[calc(100vh-8rem)] -mx-4">
      {/* 产品选择区 */}
      <div className="flex-1 min-h-0 flex flex-col px-4 pb-3 overflow-hidden">
        {productSelectionArea}
      </div>

      {/* 悬浮购物车按钮（FAB）- 定位在右下角，避开底部导航 */}
      <button
        type="button"
        onClick={() => setCartOpen(true)}
        className="fixed bottom-20 right-4 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg shadow-primary/30 transition-transform active:scale-90"
        aria-label="查看购物车"
      >
        <ShoppingCart className="h-6 w-6" />
        {items.length > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[20px] h-5 px-1 rounded-full bg-rose-500 text-white text-[11px] font-bold flex items-center justify-center ring-2 ring-background">
            {items.length}
          </span>
        )}
      </button>

      {/* 底部弹出面板（BottomSheet） */}
      <AnimatePresence>
        {cartOpen && (
          <>
            {/* 遮罩层 */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="fixed inset-x-0 top-0 bottom-14 z-40 bg-black/40 backdrop-blur-sm"
              onClick={() => setCartOpen(false)}
            />
            {/* 面板 */}
            <motion.div
              initial={{ y: 'calc(100% + 3.5rem)' }}
              animate={{ y: 0 }}
              exit={{ y: 'calc(100% + 3.5rem)' }}
              transition={{ duration: 0.3, ease: [0.4, 0, 0.2, 1] }}
              className="fixed inset-x-0 top-0 bottom-14 z-50 flex flex-col bg-background"
            >
              {/* 拖拽指示条 */}
              <div className="shrink-0 pt-2.5">
                <div className="mx-auto h-1 w-10 rounded-full bg-border" />
              </div>

              {/* 标题栏 */}
              <div className="flex shrink-0 items-center justify-between border-b border-border px-4 py-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-md shadow-primary/20">
                    <ShoppingCart className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-base font-bold text-foreground">购物车</h3>
                    <p className="truncate text-[11px] text-muted-foreground">
                      已选 {items.length} 件 · 到手价 {formatCurrency(finalPrice)}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  {items.length > 0 && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-8 text-xs text-rose-500 hover:text-rose-600 hover:bg-rose-50"
                      onClick={() => setItems([])}
                    >
                      <Trash2 className="h-3 w-3 mr-1" />
                      清空
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-8 w-8 p-0 text-muted-foreground hover:text-foreground"
                    onClick={() => setCartOpen(false)}
                    aria-label="关闭"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              </div>

              {/* 可滚动内容：已选商品 / 客户信息 / 价格汇总 */}
              <div className="flex-1 min-h-0 overflow-y-auto">
                {itemsListBlock}
                {customerInfoBlock}
                {priceSummaryBlock}
              </div>

              {/* 操作按钮 */}
              {actionButtonsBlock}
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* 客户选择对话框 */}
      <CustomerSelectDialog
        open={customerSelectOpen}
        onOpenChange={setCustomerSelectOpen}
        onSelect={handleSelectCustomer}
      />
    </div>
  ) : (
    // ========== 桌面端：左右分栏（原有布局） ==========
    <div className="flex gap-6 h-[calc(100vh-10rem)] -mx-6">
      {/* 左侧 - 产品选择区 */}
      <div className="flex-1 min-w-0 flex flex-col">
        {productSelectionArea}
      </div>

      {/* 右侧 - 报价单汇总（sticky） */}
      <div className="w-[400px] shrink-0 flex flex-col">
        <Card className="flex-1 flex flex-col overflow-hidden border-border shadow-sm bg-background">
          {summaryHeaderBlock}
          <ScrollArea className="flex-1">
            {customerInfoBlock}
            {itemsListBlock}
          </ScrollArea>
          {priceSummaryBlock}
          {actionButtonsBlock}
        </Card>

        {/* 客户选择对话框 */}
        <CustomerSelectDialog
          open={customerSelectOpen}
          onOpenChange={setCustomerSelectOpen}
          onSelect={handleSelectCustomer}
        />
      </div>
    </div>
    )}

    {/* 低价提醒对话框 */}
    <AlertDialog open={priceWarning !== null} onOpenChange={(open) => !open && setPriceWarning(null)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {priceWarning === 'critical' ? '低于最低限价提醒' : '报价权限提醒'}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {priceWarning === 'critical'
              ? '当前报价已低于最低限价，需要老板同意后方可报价。确定要继续吗？'
              : '当前报价已超出您的报价权限，请和所在门店店长申请报价权限后再进行报价。是否已和店长申请优惠价格？'}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={() => setPriceWarning(null)}>取消报价</AlertDialogCancel>
          <AlertDialogAction onClick={doSend}>
            {priceWarning === 'critical' ? '确定继续' : '是，继续报价'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
    </>
  )
}

// ============ 主页面 ============

export default function QuotationDeskPage() {
  const { role, account } = useAuth()
  const isAdmin = role === 'admin'
  const isGuide = role === 'guide'
  const canAccess = isAdmin || isGuide
  const isMobile = useIsMobile()

  const [tab, setTab] = React.useState('editor')
  const [data, setData] = React.useState<Paginated<IQuotation> | null>(null)
  const [loading, setLoading] = React.useState(true)
  const [keyword, setKeyword] = React.useState('')
  const [status, setStatus] = React.useState('all')
  const [page, setPage] = React.useState(1)
  const [pageSize, setPageSize] = React.useState(12)
  const [viewMode, setViewMode] = React.useState<'card' | 'list'>('card')

  const [categories, setCategories] = React.useState<IProductCategory[]>([])

  const [viewQuotation, setViewQuotation] = React.useState<IQuotation | null>(null)
  const [viewOpen, setViewOpen] = React.useState(false)
  const [delQuotation, setDelQuotation] = React.useState<IQuotation | null>(null)
  const [delOpen, setDelOpen] = React.useState(false)
  const [delLoading, setDelLoading] = React.useState(false)
  const [editingId, setEditingId] = React.useState<string | null>(null)

  const loadCategories = React.useCallback(async () => {
    if (!canAccess) return
    try {
      const res = await productCategoriesApi.list()
      setCategories(res)
    } catch {
      /* ignored */
    }
  }, [canAccess])

  const loadList = React.useCallback(async () => {
    if (!canAccess) return
    setLoading(true)
    try {
      const res = await quotationsApi.list({
        page,
        pageSize,
        keyword: keyword || undefined,
        status: status === 'all' ? undefined : status,
      })
      setData(res)
    } catch {
      /* ignored */
    } finally {
      setLoading(false)
    }
  }, [page, pageSize, keyword, status, canAccess])

  React.useEffect(() => {
    loadCategories()
  }, [loadCategories])

  React.useEffect(() => {
    if (tab === 'list') loadList()
  }, [tab, loadList])

  const handleCopy = async (q: IQuotation) => {
    try {
      await quotationsApi.copy(q.id)
      toast.success('报价单已复制')
      loadList()
    } catch {
      /* ignored */
    }
  }

  const handleExport = async (id: string, format: 'pdf' | 'excel' | 'png') => {
    if (format === 'excel') {
      // Excel 直接调用服务端 API
      try {
        const token = sessionStorage.getItem('telesales_token')
        const response = await fetch(`/api/quotations/${id}/export?format=excel`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        })
        if (!response.ok) throw new Error('导出失败')
        const blob = await response.blob()
        const url = URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.href = url
        link.download = `报价单.xls`
        link.click()
        URL.revokeObjectURL(url)
        toast.success('Excel 已导出')
      } catch {
        toast.error('导出失败，请重试')
      }
    } else {
      // PDF 和 PNG 需要先打开详情对话框，再由详情页的导出按钮处理
      try {
        const detail = await quotationsApi.detail(id)
        setViewQuotation(detail)
        setViewOpen(true)
      } catch {
        toast.error('获取报价单详情失败')
      }
    }
  }

  const handleDelete = async () => {
    if (!delQuotation) return
    setDelLoading(true)
    try {
      await quotationsApi.remove(delQuotation.id)
      toast.success('报价单已删除')
      setDelOpen(false)
      loadList()
    } catch {
      /* ignored */
    } finally {
      setDelLoading(false)
    }
  }

  const items = data?.items || []

  if (!canAccess) {
    return (
      <div className="flex h-[60vh] items-center justify-center">
        <div className="text-center">
          <FileText className="mx-auto h-12 w-12 text-muted-foreground/30" />
          <h2 className="mt-3 text-lg font-bold text-foreground">无权限</h2>
          <p className="mt-1 text-sm text-muted-foreground">仅导购和管理员可访问报价台</p>
        </div>
      </div>
    )
  }

  const statusTabs: { value: string; label: string }[] = [
    { value: 'all', label: '全部' },
    { value: 'draft', label: '草稿' },
    { value: 'sent', label: '已发送' },
    { value: 'viewed', label: '已查看' },
    { value: 'deal', label: '已成交' },
    { value: 'expired', label: '已失效' },
  ]

  return (
    <div className="space-y-6">
      {/* 页面头部 */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className={cn('font-black text-foreground tracking-tight', isMobile ? 'text-xl' : 'text-2xl')}>报价台</h1>
          {!isMobile && <p className="text-sm text-muted-foreground mt-1">管理所有报价单</p>}
        </div>
        <div className="flex items-center gap-2">
          {tab === 'list' && isMobile && (
            <div className="flex items-center gap-0.5 p-0.5 bg-muted rounded-lg">
              <button
                onClick={() => setViewMode('card')}
                className={cn(
                  'h-8 w-8 flex items-center justify-center rounded-md transition-all',
                  viewMode === 'card'
                    ? 'bg-background text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground',
                )}
                title="卡片视图"
              >
                <LayoutGrid className="h-4 w-4" />
              </button>
              <button
                onClick={() => setViewMode('list')}
                className={cn(
                  'h-8 w-8 flex items-center justify-center rounded-md transition-all',
                  viewMode === 'list'
                    ? 'bg-background text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground',
                )}
                title="列表视图"
              >
                <List className="h-4 w-4" />
              </button>
            </div>
          )}
          {tab === 'list' && (
            <Button
              onClick={() => {
                setEditingId(null)
                setTab('editor')
              }}
              className="bg-primary hover:bg-primary/90 text-primary-foreground shadow-md shadow-primary/20 rounded-xl h-10 px-5"
            >
              <Plus className="h-4 w-4 mr-1.5" />
              新建报价
            </Button>
          )}
        {tab === 'editor' && (
          <Button
            variant="outline"
            onClick={() => {
              setEditingId(null)
              setTab('list')
            }}
            className="rounded-xl h-10 px-5"
          >
            <List className="h-4 w-4 mr-1.5" />
            报价单列表
          </Button>
        )}
        </div>
      </div>

      {tab === 'list' ? (
        <div className="space-y-6">
          {/* 筛选栏 */}
          <div className="space-y-3">
            {/* 状态标签 + 视图切换（移动端横向滚动） */}
            <div className="flex items-center gap-2">
              <div className="flex-1 min-w-0 overflow-x-auto -mx-1 px-1">
                <div className="flex gap-2 pb-1 min-w-max">
                  {statusTabs.map((t) => (
                    <button
                      key={t.value}
                      onClick={() => {
                        setStatus(t.value)
                        setPage(1)
                      }}
                      className={cn(
                        'shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium transition-all duration-200',
                        status === t.value
                          ? 'bg-primary text-primary-foreground shadow-md shadow-primary/20'
                          : 'bg-secondary text-secondary-foreground hover:bg-secondary/80',
                      )}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>
              {/* 视图切换按钮组（仅桌面端） */}
              {!isMobile && (
              <div className="shrink-0 flex items-center gap-0.5 p-0.5 bg-muted rounded-lg">
                <button
                  onClick={() => setViewMode('card')}
                  className={cn(
                    'h-8 w-8 flex items-center justify-center rounded-md transition-all',
                    viewMode === 'card'
                      ? 'bg-background text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                  title="卡片视图"
                >
                  <LayoutGrid className="h-4 w-4" />
                </button>
                <button
                  onClick={() => setViewMode('list')}
                  className={cn(
                    'h-8 w-8 flex items-center justify-center rounded-md transition-all',
                    viewMode === 'list'
                      ? 'bg-background text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                  title="列表视图"
                >
                  <List className="h-4 w-4" />
                </button>
              </div>
              )}
            </div>
            <div className={cn('relative', isMobile ? 'w-full' : 'max-w-sm')}>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={keyword}
                onChange={(e) => {
                  setKeyword(e.target.value)
                  setPage(1)
                }}
                placeholder="搜索报价单号 / 客户姓名 / 电话"
                className="pl-9 h-10 rounded-xl"
              />
            </div>
          </div>

          {/* 报价单内容区 */}
          {loading ? (
            viewMode === 'card' ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {Array.from({ length: 8 }).map((_, i) => (
                  <Skeleton key={i} className="h-52 rounded-2xl" />
                ))}
              </div>
            ) : (
              <div className="rounded-2xl border border-border">
                {Array.from({ length: 6 }).map((_, i) => (
                  <Skeleton key={i} className="h-12 rounded-none border-b border-border last:border-0" />
                ))}
              </div>
            )
          ) : items.length === 0 ? (
            <EmptyState
              title="暂无报价单"
              description="点击右上角按钮创建第一份报价单"
              icon={<FileText className="h-8 w-8" />}
              className="py-20"
            />
          ) : viewMode === 'card' ? (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {items.map((q) => (
                  <QuotationCard
                    key={q.id}
                    quotation={q}
                    onView={() => {
                      setViewQuotation(q)
                      setViewOpen(true)
                    }}
                    onCopy={() => handleCopy(q)}
                    onExport={(format) => handleExport(q.id, format)}
                    onDelete={() => {
                      setDelQuotation(q)
                      setDelOpen(true)
                    }}
                    isAdmin={isAdmin}
                  />
                ))}
              </div>
              {data && data.totalPages > 1 && (
                <div className="mt-6 flex justify-center">
                  <Pagination
                    page={page}
                    totalPages={data.totalPages}
                    total={data.total}
                    pageSize={pageSize}
                    onPageChange={setPage}
                    onPageSizeChange={(s) => {
                      setPageSize(s)
                      setPage(1)
                    }}
                  />
                </div>
              )}
            </>
          ) : (
            <>
              <div className="rounded-2xl border border-border overflow-hidden bg-background">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b text-left text-muted-foreground bg-muted/30">
                        {!isMobile && <th className="py-3 px-3 font-medium">报价单号</th>}
                        <th className="py-3 px-3 font-medium">客户</th>
                        {!isMobile && <th className="py-3 px-2 font-medium">电话</th>}
                        <th className="py-3 px-3 text-right font-medium">报价金额</th>
                        <th className="py-3 px-4 font-medium">状态</th>
                        {!isMobile && <th className="py-3 px-2 font-medium">日期</th>}
                        <th className="py-3 px-3 text-right font-medium">操作</th>
                      </tr>
                    </thead>
                    <tbody>
                      {items.map((q) => (
                        <tr key={q.id} className="border-b last:border-0 hover:bg-muted/50 transition-colors">
                          {!isMobile && <td className="py-3 px-3 font-mono text-xs text-foreground whitespace-nowrap">{q.quotationNo}</td>}
                          <td className="py-3 px-3 text-foreground">{q.customerName || '-'}</td>
                          {!isMobile && <td className="py-3 px-2 font-mono text-xs text-muted-foreground whitespace-nowrap">{q.customerPhone || '-'}</td>}
                          <td className="py-3 px-3 text-right font-semibold text-foreground whitespace-nowrap">{formatCurrency(q.finalPrice)}</td>
                          <td className="py-3 px-4">
                            <div className="flex flex-col gap-1">
                              <Badge variant="outline" className={cn('border font-medium w-fit', STATUS_COLORS[q.status])}>
                                {QUOTATION_STATUS_LABELS[q.status]}
                              </Badge>
                              {q.priceLevel && q.priceLevel !== 'normal' && (
                                <Badge variant="outline" className={cn('border font-medium text-[10px] w-fit', PRICE_LEVEL_COLORS[q.priceLevel])}>
                                  {PRICE_LEVEL_LABELS[q.priceLevel]}
                                </Badge>
                              )}
                              {q.approvalStatus === 'pending' && (
                                <Badge variant="outline" className="border border-amber-200 bg-amber-50 text-amber-600 font-medium text-[10px] w-fit">
                                  待审批
                                </Badge>
                              )}
                              {q.approvalStatus === 'rejected' && (
                                <Badge variant="outline" className="border border-rose-200 bg-rose-50 text-rose-600 font-medium text-[10px] w-fit">
                                  已拒绝
                                </Badge>
                              )}
                            </div>
                          </td>
                          {!isMobile && <td className="py-3 px-2 text-xs text-muted-foreground whitespace-nowrap">{q.createdAt.slice(0, 10)}</td>}
                          <td className="py-3 px-2">
                            <div className="flex items-center justify-end gap-1">
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-8 w-8 p-0 text-muted-foreground hover:text-foreground"
                                onClick={() => {
                                  setViewQuotation(q)
                                  setViewOpen(true)
                                }}
                                title="查看"
                              >
                                <Eye className="h-4 w-4" />
                              </Button>
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    className="h-8 w-8 p-0 text-muted-foreground hover:text-foreground"
                                    title="导出"
                                  >
                                    <Download className="h-4 w-4" />
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end" className="w-36">
                                  <DropdownMenuItem onClick={() => handleExport(q.id, 'pdf')}>
                                    <FileText className="h-3.5 w-3.5 mr-2 text-muted-foreground" />
                                    导出 PDF
                                  </DropdownMenuItem>
                                  <DropdownMenuItem onClick={() => handleExport(q.id, 'excel')}>
                                    <FileText className="h-3.5 w-3.5 mr-2 text-muted-foreground" />
                                    导出 Excel
                                  </DropdownMenuItem>
                                  <DropdownMenuItem onClick={() => handleExport(q.id, 'png')}>
                                    <ImageIcon className="h-3.5 w-3.5 mr-2 text-muted-foreground" />
                                    导出图片
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                              {isAdmin && (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="h-8 w-8 p-0 text-destructive hover:text-destructive hover:bg-destructive/5"
                                  onClick={() => {
                                    setDelQuotation(q)
                                    setDelOpen(true)
                                  }}
                                  title="删除"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
              {data && data.totalPages > 1 && (
                <div className="mt-6 flex justify-center">
                  <Pagination
                    page={page}
                    totalPages={data.totalPages}
                    total={data.total}
                    pageSize={pageSize}
                    onPageChange={setPage}
                    onPageSizeChange={(s) => {
                      setPageSize(s)
                      setPage(1)
                    }}
                  />
                </div>
              )}
            </>
          )}
        </div>
      ) : (
        <QuotationEditor
          editingId={editingId}
          categories={categories}
          onSaved={() => {
            setTab('list')
            loadList()
          }}
          onCancel={() => {
            setEditingId(null)
            setTab('list')
          }}
        />
      )}

      {/* 查看报价单对话框 */}
      <ViewQuotationDialog
        open={viewOpen}
        onClose={() => {
          setViewOpen(false)
          setViewQuotation(null)
        }}
        quotation={viewQuotation}
        onStatusChange={loadList}
        isAdmin={isAdmin}
      />

      {/* 删除确认 */}
      <AlertDialog open={delOpen} onOpenChange={setDelOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>确认删除报价单？</AlertDialogTitle>
            <AlertDialogDescription>
              删除后无法恢复，请确认操作。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              disabled={delLoading}
              className="bg-rose-600 hover:bg-rose-700"
            >
              {delLoading && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
              确认删除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
