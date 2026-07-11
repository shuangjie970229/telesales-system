import * as React from 'react'
import { useParams } from 'react-router-dom'
import { FileText, Download, ImageIcon, Copy, Wrench } from 'lucide-react'
import { toast } from 'sonner'
import { quotationsApi } from '@/lib/services'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { QuotationDocument, TEMPLATE_OPTIONS, preloadImages } from '@/components/QuotationDocument'
import type { TemplateStyle } from '@/components/QuotationDocument'

export default function QuotationSharePage() {
  const { token } = useParams<{ token: string }>()
  const [data, setData] = React.useState<any>(null)
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)
  const [exporting, setExporting] = React.useState<string | null>(null)
  const [template, setTemplate] = React.useState<TemplateStyle>('minimal')
  const quoteRef = React.useRef<HTMLDivElement>(null)

  React.useEffect(() => {
    if (!token) return
    setLoading(true)
    quotationsApi.getShared(token)
      .then((res) => setData(res))
      .catch((err) => {
        if (err?.status === 404) {
          setError('报价单不存在或已失效')
        } else {
          setError('加载失败，请稍后重试')
        }
      })
      .finally(() => setLoading(false))
  }, [token])

  const handleExportPDF = async () => {
    if (!data) return
    setExporting('pdf')
    try {
      // 使用离屏容器渲染，确保所见即所得
      const exportContainer = document.getElementById('quotation-export-container')
      if (!exportContainer) {
        toast.error('导出容器未找到')
        return
      }
      // 等待图片加载
      await preloadImages(exportContainer)
      await new Promise((resolve) => setTimeout(resolve, 200))

      const [{ default: html2canvas }, { default: jsPDF }] = await Promise.all([
        import('html2canvas'),
        import('jspdf'),
      ])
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
        pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, scaledHeight)
      } else {
        // 分页处理
        let heightLeft = scaledHeight
        let position = 0
        pdf.addImage(imgData, 'PNG', 0, position, pdfWidth, scaledHeight)
        heightLeft -= pdfHeight
        while (heightLeft > 0) {
          position = heightLeft - scaledHeight
          pdf.addPage()
          pdf.addImage(imgData, 'PNG', 0, position, pdfWidth, scaledHeight)
          heightLeft -= pdfHeight
        }
      }
      pdf.save(`报价单_${data.quotationNo || 'share'}.pdf`)
      toast.success('PDF 已导出')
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
      link.download = `报价单_${data.quotationNo || 'share'}.png`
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
    const items = data.items || []
    const itemsWithInstall = items.filter((it: any) => it.installImages && it.installImages.length > 0)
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

      const { default: html2canvas } = await import('html2canvas')
      // 只截取安装图部分
      const installSection = exportContainer.querySelector('[data-install-section]') as HTMLElement | null
      const target = installSection || exportContainer
      const canvas = await html2canvas(target, {
        scale: 2,
        useCORS: true,
        allowTaint: true,
        backgroundColor: '#ffffff',
        width: 794,
        windowWidth: 794,
      })
      const link = document.createElement('a')
      link.download = `安装示意图_${data.quotationNo || 'share'}.png`
      link.href = canvas.toDataURL('image/png')
      link.click()
      toast.success('安装示意图已导出')
    } catch {
      toast.error('导出失败，请重试')
    } finally {
      setExporting(null)
    }
  }

  const handleCopyLink = () => {
    navigator.clipboard.writeText(window.location.href)
    toast.success('链接已复制到剪贴板')
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 py-8 px-4">
        <div className="mx-auto max-w-3xl">
          <Skeleton className="h-[800px] w-full rounded-2xl" />
        </div>
      </div>
    )
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 flex items-center justify-center">
        <div className="text-center">
          <div className="mx-auto h-16 w-16 rounded-2xl bg-destructive/10 flex items-center justify-center mb-4">
            <FileText className="h-8 w-8 text-destructive" />
          </div>
          <h1 className="text-xl font-bold text-slate-800">{error || '报价单不存在'}</h1>
          <p className="mt-2 text-sm text-slate-500">请联系您的导购获取最新报价</p>
        </div>
      </div>
    )
  }

  const storeInfo = data.storeInfo

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-slate-100 py-6 px-3 md:py-10 md:px-6">
      {/* 顶部操作栏 */}
      <div className="mx-auto max-w-3xl mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-slate-700 to-slate-900 shadow-lg shadow-slate-900/20">
            <FileText className="h-4 w-4 text-white" />
          </div>
          <div>
            <p className="text-sm font-bold text-slate-800">产品报价单</p>
            <p className="text-[10px] text-slate-400">{data.quotationNo}</p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <Button
            variant="outline"
            size="sm"
            className="h-8 text-xs border-slate-200 bg-white/80 backdrop-blur hover:bg-white hover:border-slate-300"
            onClick={handleCopyLink}
          >
            <Copy className="h-3.5 w-3.5 mr-1" />
            复制链接
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="h-8 text-xs border-slate-200 bg-white/80 backdrop-blur hover:bg-white hover:border-slate-300"
            onClick={handleExportPNG}
            disabled={!!exporting}
          >
            <ImageIcon className="h-3.5 w-3.5 mr-1" />
            图片
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="h-8 text-xs border-slate-200 bg-white/80 backdrop-blur hover:bg-white hover:border-slate-300"
            onClick={handleExportInstallImages}
            disabled={!!exporting}
          >
            <Wrench className="h-3.5 w-3.5 mr-1" />
            安装图
          </Button>
          <Button
            size="sm"
            className="h-8 text-xs bg-gradient-to-r from-slate-800 to-slate-900 hover:from-slate-700 hover:to-slate-800 text-white shadow-md shadow-slate-900/20"
            onClick={handleExportPDF}
            disabled={!!exporting}
          >
            <Download className="h-3.5 w-3.5 mr-1" />
            PDF
          </Button>
        </div>
      </div>

      {/* 模板选择器 */}
      <div className="mx-auto max-w-3xl mb-4 flex items-center justify-center gap-2">
        <span className="text-xs font-medium text-slate-500">模板风格：</span>
        {TEMPLATE_OPTIONS.map((opt) => (
          <button
            key={opt.value}
            onClick={() => setTemplate(opt.value)}
            className={cn(
              'rounded-lg px-3 py-1.5 text-xs font-medium transition-all',
              template === opt.value
                ? 'bg-slate-800 text-white shadow-sm'
                : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200',
            )}
            title={opt.desc}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {/* 报价单主体 */}
      <div className="mx-auto max-w-3xl">
        <div
          ref={quoteRef}
          className="bg-white rounded-2xl shadow-xl shadow-slate-200/60 overflow-hidden border border-slate-100"
        >
          <div className="py-8 flex justify-center overflow-x-auto">
            <QuotationDocument
              data={data}
              storeInfo={storeInfo}
              template={template}
            />
          </div>
        </div>

        {/* 底部提示 */}
        <p className="text-center text-xs text-slate-400 mt-6 mb-4">
          本报价单由系统自动生成，最终解释权归门店所有
        </p>
      </div>

      {/* 离屏导出容器 - 固定794px宽度，确保所见即所得 */}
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
    </div>
  )
}
