import * as React from 'react'
import {
  ArrowUpDown,
  ChevronDown,
  ChevronUp,
  Image as ImageIcon,
  LayoutGrid,
  Loader2,
  Package,
  Pencil,
  Plus,
  Search,
  Settings2,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/lib/auth'
import { productsApi, productCategoriesApi, uploadFile } from '@/lib/services'
import type { IProduct, IProductCategory, Paginated } from '@/lib/types'
import { cn, formatCurrency, toBool } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Switch } from '@/components/ui/switch'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState } from '@/components/ui/empty-state'
import { Pagination } from '@/components/ui/pagination'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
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
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'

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

// ============ 分类颜色映射 ============

const CATEGORY_COLORS: Record<string, string> = {
  冰箱: 'bg-blue-100 text-blue-700 border-blue-200',
  洗衣机: 'bg-purple-100 text-purple-700 border-purple-200',
  洗碗机: 'bg-cyan-100 text-cyan-700 border-cyan-200',
  烟灶: 'bg-orange-100 text-orange-700 border-orange-200',
  热水器: 'bg-red-100 text-red-700 border-red-200',
  其他: 'bg-gray-100 text-gray-700 border-gray-200',
}

function getCategoryColor(name: string): string {
  return CATEGORY_COLORS[name] || 'bg-gray-100 text-gray-700 border-gray-200'
}

// ============ 产品卡片 ============

function ProductCard({
  product,
  onEdit,
  onDelete,
  isAdmin,
}: {
  product: IProduct
  onEdit: () => void
  onDelete: () => void
  isAdmin: boolean
}) {
  return (
    <Card className="group relative flex h-full flex-col overflow-hidden border-border/60 transition-all duration-300 hover:-translate-y-1 hover:border-primary/30 hover:shadow-xl hover:shadow-primary/5">
      {/* 产品图片 */}
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-gradient-to-br from-secondary/40 to-secondary/10">
        {product.mainImage ? (
          <img
            src={product.mainImage}
            alt={product.model}
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-muted-foreground/30">
            <ImageIcon className="h-14 w-14" />
          </div>
        )}
        <div className="absolute left-3 top-3 flex items-center gap-1.5">
          <Badge
            variant="outline"
            className={cn('border-0 backdrop-blur-sm', getCategoryColor(product.category))}
          >
            {product.category}
          </Badge>
          {product.subsidyEligible && (
            <Badge className="border-0 bg-emerald-500 text-white backdrop-blur-sm">国补</Badge>
          )}
        </div>
        {!product.active && (
          <Badge variant="secondary" className="absolute bottom-3 left-3 backdrop-blur-sm md:bottom-auto md:left-auto md:right-3 md:top-3">
            已下架
          </Badge>
        )}
        {/* 操作按钮 - 桌面悬浮显示，移动端常驻显示 */}
        <div className="absolute right-3 top-3 flex items-center gap-1.5 opacity-100 transition-all duration-200 md:opacity-0 md:group-hover:opacity-100">
          <button
            onClick={onEdit}
            className="flex h-7 w-7 items-center justify-center rounded-full bg-white/90 text-foreground shadow-md backdrop-blur-sm transition-all hover:bg-primary hover:text-white md:h-8 md:w-8"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
          {isAdmin && (
            <button
              onClick={onDelete}
              className="flex h-7 w-7 items-center justify-center rounded-full bg-white/90 text-destructive shadow-md backdrop-blur-sm transition-all hover:bg-destructive hover:text-white md:h-8 md:w-8"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* 产品信息 */}
      <div className="flex flex-1 flex-col p-3 sm:p-4">
        <h3 className="text-sm font-bold tracking-tight text-foreground line-clamp-1 sm:text-base">
          {product.model}
        </h3>
        {product.brand && (
          <p className="mt-0.5 text-xs font-medium text-muted-foreground">{product.brand}</p>
        )}

        {/* 价格 */}
        <div className="mt-auto pt-4">
          <div className="flex items-baseline gap-2">
            <span className="text-lg font-black tracking-tight text-primary sm:text-xl">
              {formatCurrency(product.guidePrice)}
            </span>
            <span className="text-xs text-muted-foreground line-through opacity-70">
              {formatCurrency(product.listPrice)}
            </span>
          </div>
          {isAdmin && product.costPrice != null && (
            <p className="mt-1 text-[11px] text-destructive/80">
              底价 {formatCurrency(product.costPrice)}
            </p>
          )}
        </div>
      </div>
    </Card>
  )
}

// ============ 分类管理对话框 ============

function CategoryManageDialog({
  open,
  onClose,
  categories,
  onChanged,
}: {
  open: boolean
  onClose: () => void
  categories: IProductCategory[]
  onChanged: () => void
}) {
  const [editing, setEditing] = React.useState<IProductCategory | null>(null)
  const [formName, setFormName] = React.useState('')
  const [formIcon, setFormIcon] = React.useState('📦')
  const [customFields, setCustomFields] = React.useState<
    { key: string; label: string; type: 'text' | 'number' | 'select'; options: string[] }[]
  >([])
  const [saving, setSaving] = React.useState(false)
  const [delCat, setDelCat] = React.useState<IProductCategory | null>(null)
  const [delLoading, setDelLoading] = React.useState(false)

  const resetForm = () => {
    setEditing(null)
    setFormName('')
    setFormIcon('📦')
    setCustomFields([])
  }

  const startEdit = (cat: IProductCategory) => {
    setEditing(cat)
    setFormName(cat.name)
    setFormIcon(cat.icon || '📦')
    setCustomFields(
      cat.customFields?.map((f) => ({
        key: f.key,
        label: f.label,
        type: f.type,
        options: f.options || [],
      })) || [],
    )
  }

  const handleSave = async () => {
    if (!formName.trim()) {
      toast.error('请输入分类名称')
      return
    }
    setSaving(true)
    try {
      const payload = {
        name: formName.trim(),
        icon: formIcon || '📦',
        customFields: customFields.map((f) => ({
          key: f.key,
          label: f.label,
          type: f.type,
          options: f.type === 'select' ? f.options : undefined,
        })),
      }
      if (editing) {
        await productCategoriesApi.update(editing.id, payload)
        toast.success('分类已更新')
      } else {
        // 计算最大 sortOrder 并放到最后
        await productCategoriesApi.create({ ...payload, sortOrder: categories.length })
        toast.success('已添加分类')
      }
      onChanged()
      resetForm()
    } catch {
      /* ignored */
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!delCat) return
    setDelLoading(true)
    try {
      await productCategoriesApi.remove(delCat.id)
      toast.success('分类已删除')
      setDelCat(null)
      onChanged()
    } catch {
      /* ignored */
    } finally {
      setDelLoading(false)
    }
  }

  const moveCategory = async (cat: IProductCategory, direction: 'up' | 'down') => {
    const sorted = [...categories].sort((a, b) => a.sortOrder - b.sortOrder)
    const idx = sorted.findIndex((c) => c.id === cat.id)
    if (direction === 'up' && idx > 0) {
      const prev = sorted[idx - 1]
      await Promise.all([
        productCategoriesApi.update(cat.id, { sortOrder: prev.sortOrder }),
        productCategoriesApi.update(prev.id, { sortOrder: cat.sortOrder }),
      ])
      onChanged()
    } else if (direction === 'down' && idx < sorted.length - 1) {
      const next = sorted[idx + 1]
      await Promise.all([
        productCategoriesApi.update(cat.id, { sortOrder: next.sortOrder }),
        productCategoriesApi.update(next.id, { sortOrder: cat.sortOrder }),
      ])
      onChanged()
    }
  }

  const addCustomField = () => {
    setCustomFields([...customFields, { key: '', label: '', type: 'text', options: [] }])
  }

  const updateCustomField = (index: number, field: Partial<typeof customFields[0]>) => {
    setCustomFields((prev) => prev.map((f, i) => (i === index ? { ...f, ...field } : f)))
  }

  const removeCustomField = (index: number) => {
    setCustomFields((prev) => prev.filter((_, i) => i !== index))
  }

  const sortedCategories = [...categories].sort((a, b) => a.sortOrder - b.sortOrder)

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-3xl overflow-hidden p-0 h-[100vh] max-h-[100vh] sm:h-auto sm:max-h-[85vh]">
        <DialogHeader className="px-4 pt-4 pb-3 sm:px-6 sm:pt-6 sm:pb-4">
          <DialogTitle className="flex items-center gap-2 text-lg">
            <Settings2 className="h-5 w-5 text-primary" />
            分类管理
          </DialogTitle>
        </DialogHeader>

        <div className="flex flex-col md:flex-row h-[calc(100vh-64px)] md:h-[65vh]">
          {/* 左侧分类列表 */}
          <div className="w-full md:w-56 shrink-0 border-b md:border-b-0 md:border-r border-border flex flex-col max-h-[34vh] md:max-h-none">
            <div className="flex items-center justify-between px-4 py-3 border-b border-border">
              <span className="text-sm font-medium text-muted-foreground">分类列表</span>
              <Button
                size="sm"
                variant="ghost"
                className="h-7 w-7 p-0"
                onClick={resetForm}
              >
                <Plus className="h-3.5 w-3.5" />
              </Button>
            </div>
            <ScrollArea className="flex-1">
              {sortedCategories.length === 0 ? (
                <div className="p-4 text-center text-xs text-muted-foreground">暂无分类</div>
              ) : (
                <div className="p-2 space-y-1">
                  {sortedCategories.map((cat) => (
                    <div
                      key={cat.id}
                      className={cn(
                        'group flex items-center gap-2 rounded-lg px-2 py-2 text-sm transition-colors cursor-pointer',
                        editing?.id === cat.id
                          ? 'bg-primary/10 text-primary font-medium'
                          : 'hover:bg-secondary/60 text-foreground',
                      )}
                      onClick={() => startEdit(cat)}
                    >
                      <span className="text-base">{cat.icon || '📦'}</span>
                      <span className="flex-1 truncate">{cat.name}</span>
                      <div className="flex opacity-0 group-hover:opacity-100 transition-opacity">
                        <button
                          onClick={(e) => {
                            e.stopPropagation()
                            moveCategory(cat, 'up')
                          }}
                          className="p-1 hover:text-primary"
                        >
                          <ChevronUp className="h-3 w-3" />
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation()
                            moveCategory(cat, 'down')
                          }}
                          className="p-1 hover:text-primary"
                        >
                          <ChevronDown className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </ScrollArea>
          </div>

          {/* 右侧编辑区 */}
          <div className="flex-1 flex flex-col min-h-0">
            <div className="px-4 py-3 border-b border-border sm:px-6 sm:py-4">
              <h4 className="text-sm font-semibold text-foreground">
                {editing ? '编辑分类' : '新增分类'}
              </h4>
            </div>
            <ScrollArea className="flex-1 px-4 py-4 sm:px-6">
              <div className="space-y-4">
                <div className="grid grid-cols-[64px_1fr] gap-3 items-center sm:grid-cols-[80px_1fr]">
                  <Label>图标</Label>
                  <Input
                    value={formIcon}
                    onChange={(e) => setFormIcon(e.target.value)}
                    placeholder="输入 emoji 或文字图标"
                    className="text-lg"
                    maxLength={8}
                  />
                </div>
                <div className="grid grid-cols-[64px_1fr] gap-3 items-center sm:grid-cols-[80px_1fr]">
                  <Label>分类名称 <span className="text-destructive">*</span></Label>
                  <Input
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="如：冰箱、洗衣机"
                  />
                </div>

                <Separator />

                <div>
                  <div className="flex items-center justify-between mb-3">
                    <Label className="text-sm font-semibold">自定义规格字段</Label>
                    <Button size="sm" variant="outline" onClick={addCustomField} className="h-7">
                      <Plus className="h-3 w-3 mr-1" />
                      添加字段
                    </Button>
                  </div>
                  {customFields.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                      暂无自定义字段，点击上方按钮添加
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {customFields.map((field, index) => (
                        <div
                          key={index}
                          className="rounded-lg border border-border p-3 space-y-2"
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2 min-w-[140px]">
                              <div>
                                <Label className="text-xs text-muted-foreground">字段 Key</Label>
                                <Input
                                  size={1}
                                  value={field.key}
                                  onChange={(e) =>
                                    updateCustomField(index, { key: e.target.value })
                                  }
                                  placeholder="如: capacity"
                                  className="h-8 mt-0.5 text-xs"
                                />
                              </div>
                              <div>
                                <Label className="text-xs text-muted-foreground">显示名称</Label>
                                <Input
                                  value={field.label}
                                  onChange={(e) =>
                                    updateCustomField(index, { label: e.target.value })
                                  }
                                  placeholder="如: 容量"
                                  className="h-8 mt-0.5 text-xs"
                                />
                              </div>
                            </div>
                            <Select
                              value={field.type}
                              onValueChange={(v: 'text' | 'number' | 'select') =>
                                updateCustomField(index, { type: v })
                              }
                            >
                              <SelectTrigger className="w-20 sm:w-24 h-8 text-xs">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="text">文本</SelectItem>
                                <SelectItem value="number">数字</SelectItem>
                                <SelectItem value="select">下拉</SelectItem>
                              </SelectContent>
                            </Select>
                            <button
                              onClick={() => removeCustomField(index)}
                              className="h-8 w-8 flex items-center justify-center rounded-md text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          {field.type === 'select' && (
                            <div>
                              <Label className="text-xs text-muted-foreground">选项（用逗号分隔）</Label>
                              <Input
                                value={field.options.join(', ')}
                                onChange={(e) =>
                                  updateCustomField(index, {
                                    options: e.target.value
                                      .split(',')
                                      .map((s) => s.trim())
                                      .filter(Boolean),
                                  })
                                }
                                placeholder="如: 一级, 二级, 三级"
                                className="h-8 mt-0.5 text-xs"
                              />
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </ScrollArea>
            <div className="px-4 py-3 border-t border-border flex flex-wrap items-center justify-between gap-2 sm:px-6 sm:py-4">
              {editing && (
                <Button
                  variant="ghost"
                  className="text-destructive hover:text-destructive hover:bg-destructive/10"
                  onClick={() => setDelCat(editing)}
                >
                  <Trash2 className="h-4 w-4 mr-1.5" />
                  删除分类
                </Button>
              )}
              {!editing && <div />}
              <div className="flex gap-2 ml-auto">
                <Button variant="outline" onClick={resetForm}>
                  {editing ? '取消编辑' : '重置'}
                </Button>
                <Button onClick={handleSave} disabled={saving}>
                  {saving && <Loader2 className="h-4 w-4 animate-spin mr-1.5" />}
                  {editing ? '保存更新' : '添加分类'}
                </Button>
              </div>
            </div>
          </div>
        </div>
      </DialogContent>

      <AlertDialog open={!!delCat} onOpenChange={(v) => !v && setDelCat(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>确认删除分类？</AlertDialogTitle>
            <AlertDialogDescription>
              将删除分类 <span className="font-bold text-foreground">{delCat?.name}</span>。
              若该分类下有产品，将无法删除。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              disabled={delLoading}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {delLoading && <Loader2 className="h-4 w-4 animate-spin" />}
              确认删除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Dialog>
  )
}

// ============ 产品表单对话框（带 Tab 设计）============

function ProductFormDialog({
  open,
  onClose,
  editing,
  onChanged,
  categories,
  isAdmin,
}: {
  open: boolean
  onClose: () => void
  editing: IProduct | null
  onChanged: () => void
  categories: IProductCategory[]
  isAdmin: boolean
}) {
  const [formTab, setFormTab] = React.useState('basic')
  const [model, setModel] = React.useState('')
  const [category, setCategory] = React.useState('')
  const [brand, setBrand] = React.useState('')
  const [description, setDescription] = React.useState('')
  const [spec, setSpec] = React.useState('')
  const [mainImage, setMainImage] = React.useState('')
  const [images, setImages] = React.useState<string[]>([])
  const [installImages, setInstallImages] = React.useState<string[]>([])
  const [listPrice, setListPrice] = React.useState('')
  const [guidePrice, setGuidePrice] = React.useState('')
  const [costPrice, setCostPrice] = React.useState('')
  const [active, setActive] = React.useState(true)
  const [subsidyEligible, setSubsidyEligible] = React.useState(false)
  const [customFieldsValues, setCustomFieldsValues] = React.useState<Record<string, any>>({})
  const [saving, setSaving] = React.useState(false)
  const [uploading, setUploading] = React.useState(false)
  const [errors, setErrors] = React.useState<{ model?: string; category?: string }>({})

  const selectedCategoryObj = categories.find((c) => c.name === category)

  React.useEffect(() => {
    if (open) {
      setModel(editing?.model || '')
      setCategory(editing?.category || '')
      setBrand(editing?.brand || '')
      setDescription(editing?.description || '')
      setSpec(editing?.spec || '')
      setMainImage(editing?.mainImage || '')
      setImages(editing?.images || [])
      setInstallImages(editing?.installImages || [])
      setListPrice(String(editing?.listPrice ?? ''))
      setGuidePrice(String(editing?.guidePrice ?? ''))
      setCostPrice(String(editing?.costPrice ?? ''))
      setActive(editing?.active ?? true)
      setSubsidyEligible(toBool(editing?.subsidyEligible))
      setCustomFieldsValues(editing?.customFields || {})
      setErrors({})
      setFormTab('basic')
    }
  }, [open, editing])

  // 当分类改变时，重置自定义字段的值（保留已有值）
  React.useEffect(() => {
    if (!selectedCategoryObj) return
    const newValues: Record<string, any> = { ...customFieldsValues }
    selectedCategoryObj.customFields?.forEach((f) => {
      if (!(f.key in newValues)) {
        newValues[f.key] = f.type === 'number' ? '' : ''
      }
    })
    setCustomFieldsValues(newValues)
  }, [category, selectedCategoryObj])

  const handleImageUpload = async (
    file: File,
    setter: (url: string) => void,
  ) => {
    setUploading(true)
    try {
      const result = await uploadFile(file)
      setter(result.url)
      toast.success('图片上传成功')
    } catch {
      /* ignored */
    } finally {
      setUploading(false)
    }
  }

  const handleGalleryUpload = async (file: File) => {
    setUploading(true)
    try {
      const result = await uploadFile(file)
      setImages([...images, result.url])
      toast.success('图片上传成功')
    } catch {
      /* ignored */
    } finally {
      setUploading(false)
    }
  }

  const handleInstallUpload = async (file: File) => {
    setUploading(true)
    try {
      const result = await uploadFile(file)
      setInstallImages([...installImages, result.url])
      toast.success('图片上传成功')
    } catch {
      /* ignored */
    } finally {
      setUploading(false)
    }
  }

  const removeGalleryImage = (index: number) => {
    setImages(images.filter((_, i) => i !== index))
  }

  const removeInstallImage = (index: number) => {
    setInstallImages(installImages.filter((_, i) => i !== index))
  }

  const submit = async () => {
    const errs: typeof errors = {}
    if (!model.trim()) errs.model = '请输入型号名称'
    if (!category) errs.category = '请选择品类'
    if (Object.keys(errs).length > 0) {
      setErrors(errs)
      setFormTab('basic')
      return
    }
    setSaving(true)
    try {
      const payload: Partial<IProduct> = {
        model: model.trim(),
        category,
        brand: brand.trim() || undefined,
        spec: spec.trim() || undefined,
        description: description.trim() || undefined,
        mainImage: mainImage || undefined,
        images,
        installImages,
        listPrice: Number(listPrice) || 0,
        guidePrice: Number(guidePrice) || 0,
        active,
        subsidyEligible,
        customFields: customFieldsValues,
      }
      if (isAdmin && costPrice) {
        payload.costPrice = Number(costPrice) || 0
      }
      if (editing) {
        await productsApi.update(editing.id, payload)
        toast.success('产品已更新')
      } else {
        await productsApi.create(payload)
        toast.success('产品已创建')
      }
      onChanged()
      onClose()
    } catch {
      /* ignored */
    } finally {
      setSaving(false)
    }
  }

  const onMainInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) handleImageUpload(file, setMainImage)
  }

  const onGalleryInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || [])
    files.forEach((file) => handleGalleryUpload(file))
  }

  const onInstallInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || [])
    files.forEach((file) => handleInstallUpload(file))
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-3xl overflow-hidden p-0 h-[100vh] max-h-[100vh] sm:h-auto sm:max-h-[90vh]">
        <DialogHeader className="px-4 pt-4 pb-2 sm:px-6 sm:pt-6">
          <DialogTitle className="text-lg">
            {editing ? '编辑产品' : '新增产品'}
          </DialogTitle>
        </DialogHeader>

        <Tabs value={formTab} onValueChange={setFormTab} className="px-4 sm:px-6">
          <TabsList className="w-full justify-start bg-transparent p-0 h-auto border-b border-border rounded-none overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <TabsTrigger
              value="basic"
              className="shrink-0 rounded-t-lg rounded-b-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:shadow-none"
            >
              基本信息
            </TabsTrigger>
            <TabsTrigger
              value="images"
              className="shrink-0 rounded-t-lg rounded-b-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:shadow-none"
            >
              图片
            </TabsTrigger>
            <TabsTrigger
              value="spec"
              className="shrink-0 rounded-t-lg rounded-b-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:shadow-none"
            >
              规格参数
            </TabsTrigger>
            <TabsTrigger
              value="price"
              className="shrink-0 rounded-t-lg rounded-b-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:shadow-none"
            >
              价格
            </TabsTrigger>
          </TabsList>

          <div className="max-h-[calc(100vh-180px)] overflow-y-auto py-4 pr-2 -mr-2 sm:max-h-[60vh]">
            <TabsContent value="basic" className="mt-0 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <Label>型号名称 <span className="text-destructive">*</span></Label>
                  <Input
                    value={model}
                    onChange={(e) => setModel(e.target.value)}
                    className="mt-1.5"
                    placeholder="如：BCD-520W"
                  />
                  {errors.model && <p className="mt-1 text-xs text-destructive">{errors.model}</p>}
                </div>
                <div>
                  <Label>品类 <span className="text-destructive">*</span></Label>
                  <Select
                    value={category || '__none__'}
                    onValueChange={(v) => setCategory(v === '__none__' ? '' : v)}
                  >
                    <SelectTrigger className="mt-1.5">
                      <SelectValue placeholder="请选择品类" />
                    </SelectTrigger>
                    <SelectContent>
                      {categories.map((c) => (
                        <SelectItem key={c.id} value={c.name}>
                          <span className="mr-2">{c.icon || '📦'}</span>
                          {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {errors.category && <p className="mt-1 text-xs text-destructive">{errors.category}</p>}
                </div>
              </div>
              <div>
                <Label>品牌</Label>
                <Input
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  className="mt-1.5"
                  placeholder="如：西门子"
                />
              </div>
              <div>
                <Label>产品描述</Label>
                <Textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="mt-1.5 min-h-[100px]"
                  placeholder="产品详细描述、卖点等"
                />
              </div>
            </TabsContent>

            <TabsContent value="images" className="mt-0 space-y-6">
              {/* 主图 */}
              <div>
                <Label className="text-sm font-medium">主图</Label>
                <p className="text-xs text-muted-foreground mt-0.5">产品展示的主要图片</p>
                <div className="mt-3">
                  <label className="block w-48 cursor-pointer">
                    <div className="aspect-square w-48 rounded-xl border-2 border-dashed border-border flex flex-col items-center justify-center bg-secondary/30 transition-colors hover:border-primary/50 hover:bg-primary/5 overflow-hidden relative">
                      {mainImage ? (
                        <>
                          <img
                            src={mainImage}
                            alt="主图预览"
                            className="absolute inset-0 w-full h-full object-cover"
                          />
                          <div className="absolute inset-0 bg-black/40 opacity-0 hover:opacity-100 transition-opacity flex items-center justify-center">
                            <span className="text-white text-sm font-medium">点击更换</span>
                          </div>
                        </>
                      ) : (
                        <>
                          <Upload className="h-8 w-8 text-muted-foreground/50" />
                          <span className="mt-2 text-xs text-muted-foreground">
                            {uploading ? '上传中...' : '点击上传主图'}
                          </span>
                        </>
                      )}
                    </div>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={onMainInputChange}
                    />
                  </label>
                </div>
              </div>

              {/* 产品图库 */}
              <div>
                <Label className="text-sm font-medium">产品图库</Label>
                <p className="text-xs text-muted-foreground mt-0.5">多张产品展示图片</p>
                <div className="mt-3 grid grid-cols-3 gap-3 sm:grid-cols-4">
                  {images.map((img, idx) => (
                    <div key={idx} className="relative aspect-square rounded-lg overflow-hidden border border-border group">
                      <img src={img} alt={`图库${idx + 1}`} className="w-full h-full object-cover" />
                      <button
                        onClick={() => removeGalleryImage(idx)}
                        className="absolute top-1 right-1 h-6 w-6 rounded-full bg-black/60 text-white opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                  <label className="aspect-square rounded-lg border-2 border-dashed border-border flex flex-col items-center justify-center bg-secondary/30 cursor-pointer transition-colors hover:border-primary/50 hover:bg-primary/5">
                    <Plus className="h-6 w-6 text-muted-foreground/50" />
                    <span className="mt-1 text-[10px] text-muted-foreground">添加图片</span>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      className="hidden"
                      onChange={onGalleryInputChange}
                    />
                  </label>
                </div>
              </div>

              {/* 安装图 */}
              <div>
                <Label className="text-sm font-medium">安装示意图</Label>
                <p className="text-xs text-muted-foreground mt-0.5">产品安装说明图片</p>
                <div className="mt-3 grid grid-cols-3 gap-3 sm:grid-cols-4">
                  {installImages.map((img, idx) => (
                    <div key={idx} className="relative aspect-square rounded-lg overflow-hidden border border-border group">
                      <img src={img} alt={`安装图${idx + 1}`} className="w-full h-full object-cover" />
                      <button
                        onClick={() => removeInstallImage(idx)}
                        className="absolute top-1 right-1 h-6 w-6 rounded-full bg-black/60 text-white opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                  <label className="aspect-square rounded-lg border-2 border-dashed border-border flex flex-col items-center justify-center bg-secondary/30 cursor-pointer transition-colors hover:border-primary/50 hover:bg-primary/5">
                    <Plus className="h-6 w-6 text-muted-foreground/50" />
                    <span className="mt-1 text-[10px] text-muted-foreground">添加安装图</span>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      className="hidden"
                      onChange={onInstallInputChange}
                    />
                  </label>
                </div>
              </div>
            </TabsContent>

            <TabsContent value="spec" className="mt-0 space-y-4">
              <div>
                <Label>规格简述</Label>
                <Textarea
                  value={spec}
                  onChange={(e) => setSpec(e.target.value)}
                  className="mt-1.5 min-h-[80px]"
                  placeholder="如：520升 风冷无霜 一级能效（一行简要描述）"
                />
              </div>

              {selectedCategoryObj && selectedCategoryObj.customFields?.length > 0 && (
                <>
                  <Separator />
                  <div>
                    <Label className="text-sm font-medium">
                      {selectedCategoryObj.name} - 规格参数
                    </Label>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      根据分类自动显示的自定义字段
                    </p>
                  </div>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    {selectedCategoryObj.customFields.map((field) => (
                      <div key={field.key}>
                        <Label>{field.label}</Label>
                        {field.type === 'select' ? (
                          <Select
                            value={String(customFieldsValues[field.key] || '') || '__none__'}
                            onValueChange={(v) =>
                              setCustomFieldsValues((prev) => ({
                                ...prev,
                                [field.key]: v === '__none__' ? '' : v,
                              }))
                            }
                          >
                            <SelectTrigger className="mt-1.5">
                              <SelectValue placeholder={`请选择${field.label}`} />
                            </SelectTrigger>
                            <SelectContent>
                              {field.options?.map((opt) => (
                                <SelectItem key={opt} value={opt}>{opt}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        ) : (
                          <Input
                            type={field.type === 'number' ? 'number' : 'text'}
                            value={customFieldsValues[field.key] || ''}
                            onChange={(e) =>
                              setCustomFieldsValues((prev) => ({
                                ...prev,
                                [field.key]: e.target.value,
                              }))
                            }
                            className="mt-1.5"
                            placeholder={`请输入${field.label}`}
                          />
                        )}
                      </div>
                    ))}
                  </div>
                </>
              )}

              {!selectedCategoryObj && (
                <div className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
                  请先选择品类以显示对应的规格参数字段
                </div>
              )}
            </TabsContent>

            <TabsContent value="price" className="mt-0 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <Label>零售价 (元)</Label>
                  <Input
                    type="number"
                    value={listPrice}
                    onChange={(e) => setListPrice(e.target.value)}
                    className="mt-1.5"
                    min={0}
                    step={0.01}
                  />
                  <p className="mt-1 text-[11px] text-muted-foreground">建议零售价</p>
                </div>
                <div>
                  <Label>导购价 (元)</Label>
                  <Input
                    type="number"
                    value={guidePrice}
                    onChange={(e) => setGuidePrice(e.target.value)}
                    className="mt-1.5"
                    min={0}
                    step={0.01}
                  />
                  <p className="mt-1 text-[11px] text-muted-foreground">实际销售成交价基准</p>
                </div>
                {isAdmin && (
                  <div>
                    <Label>底价 (元)</Label>
                    <Input
                      type="number"
                      value={costPrice}
                      onChange={(e) => setCostPrice(e.target.value)}
                      className="mt-1.5"
                      min={0}
                      step={0.01}
                    />
                    <p className="mt-1 text-[11px] text-muted-foreground">仅管理员可见</p>
                  </div>
                )}
              </div>

              <Separator />

              <div className="flex items-center justify-between rounded-xl border border-border p-4 bg-secondary/20">
                <div>
                  <Label className="font-medium">上架状态</Label>
                  <p className="text-xs text-muted-foreground mt-0.5">关闭后产品不会在报价台显示</p>
                </div>
                <Switch checked={active} onCheckedChange={setActive} />
              </div>

              <div className="flex items-center justify-between rounded-xl border border-border p-4 bg-secondary/20">
                <div>
                  <Label className="font-medium">国补</Label>
                  <p className="text-xs text-muted-foreground mt-0.5">开启后该产品在报价台显示国补标记</p>
                </div>
                <Switch checked={subsidyEligible} onCheckedChange={setSubsidyEligible} />
              </div>
            </TabsContent>
          </div>
        </Tabs>

        <DialogFooter className="px-4 py-3 border-t border-border sm:px-6 sm:py-4">
          <Button variant="outline" onClick={onClose}>取消</Button>
          <Button onClick={submit} disabled={saving || uploading}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            {editing ? '保存更新' : '创建产品'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ============ 主页面 ============

export default function ProductManagePage() {
  const { role } = useAuth()
  const isAdmin = role === 'admin'
  const isMobile = useIsMobile()

  const [data, setData] = React.useState<Paginated<IProduct> | null>(null)
  const [loading, setLoading] = React.useState(true)
  const [categories, setCategories] = React.useState<IProductCategory[]>([])
  const [categoriesLoading, setCategoriesLoading] = React.useState(true)
  const [keyword, setKeyword] = React.useState('')
  const [selectedCategory, setSelectedCategory] = React.useState('')
  const [page, setPage] = React.useState(1)
  const [pageSize, setPageSize] = React.useState(12)

  const [formOpen, setFormOpen] = React.useState(false)
  const [editing, setEditing] = React.useState<IProduct | null>(null)
  const [categoryDialogOpen, setCategoryDialogOpen] = React.useState(false)
  const [delProduct, setDelProduct] = React.useState<IProduct | null>(null)
  const [delOpen, setDelOpen] = React.useState(false)
  const [delLoading, setDelLoading] = React.useState(false)

  const loadCategories = React.useCallback(async () => {
    if (!isAdmin) return
    setCategoriesLoading(true)
    try {
      const res = await productCategoriesApi.list()
      setCategories(res.sort((a, b) => a.sortOrder - b.sortOrder))
    } catch {
      /* ignored */
    } finally {
      setCategoriesLoading(false)
    }
  }, [isAdmin])

  const loadData = React.useCallback(async () => {
    if (!isAdmin) return
    setLoading(true)
    try {
      const res = await productsApi.list({
        page,
        pageSize,
        category: selectedCategory || undefined,
        keyword: keyword || undefined,
      })
      setData(res)
    } catch {
      /* ignored */
    } finally {
      setLoading(false)
    }
  }, [page, pageSize, selectedCategory, keyword, isAdmin])

  React.useEffect(() => {
    loadCategories()
  }, [loadCategories])

  React.useEffect(() => {
    loadData()
  }, [loadData])

  const handleDelete = async () => {
    if (!delProduct) return
    setDelLoading(true)
    try {
      await productsApi.remove(delProduct.id)
      toast.success('产品已删除')
      setDelOpen(false)
      loadData()
    } catch {
      /* ignored */
    } finally {
      setDelLoading(false)
    }
  }

  const items = data?.items || []
  const sortedCategories = [...categories].sort((a, b) => a.sortOrder - b.sortOrder)

  if (!isAdmin) {
    return (
      <div className="flex h-[60vh] items-center justify-center">
        <div className="text-center">
          <Package className="mx-auto h-12 w-12 text-muted-foreground/40" />
          <h2 className="mt-3 text-lg font-bold text-foreground">无权限</h2>
          <p className="mt-1 text-sm text-muted-foreground">仅管理员可访问产品管理</p>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col md:flex-row md:h-[calc(100vh-4rem)] md:-mx-6">
      {/* 分类区：移动端横向标签 / 桌面端侧栏 */}
      {isMobile ? (
        <div className="pt-2">
          <div className="overflow-x-auto overscroll-x-contain [scrollbar-width:none] [-webkit-overflow-scrolling:touch] [&::-webkit-scrollbar]:hidden">
            <div className="flex gap-2 pb-1 min-w-max items-center">
              <button
                onClick={() => { setSelectedCategory(''); setPage(1) }}
                className={cn(
                  'shrink-0 rounded-full font-medium transition-all duration-200 px-3 py-1.5 text-xs flex items-center gap-1.5',
                  selectedCategory === ''
                    ? 'bg-primary text-primary-foreground shadow-md shadow-primary/20'
                    : 'bg-secondary text-secondary-foreground hover:bg-secondary/80',
                )}
              >
                <span>📋</span>全部产品
                <span className={cn(
                  'rounded-full px-1.5 text-[10px]',
                  selectedCategory === '' ? 'bg-primary-foreground/20' : 'bg-muted',
                )}>
                  {data?.total || 0}
                </span>
              </button>
              {categoriesLoading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <Skeleton key={i} className="h-7 w-16 rounded-full" />
                ))
              ) : (
                sortedCategories.map((cat) => (
                  <button
                    key={cat.id}
                    onClick={() => { setSelectedCategory(cat.name); setPage(1) }}
                    className={cn(
                      'shrink-0 rounded-full font-medium transition-all duration-200 px-3 py-1.5 text-xs flex items-center gap-1.5',
                      selectedCategory === cat.name
                        ? 'bg-primary text-primary-foreground shadow-md shadow-primary/20'
                        : 'bg-secondary text-secondary-foreground hover:bg-secondary/80',
                    )}
                  >
                    <span>{cat.icon || '📦'}</span>
                    {cat.name}
                  </button>
                ))
              )}
              <Button
                variant="outline"
                size="sm"
                className="shrink-0 h-7 px-3 text-xs"
                onClick={() => setCategoryDialogOpen(true)}
              >
                <Settings2 className="h-3.5 w-3.5" />
                管理
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <aside className="w-56 shrink-0 border-r border-border bg-card/50 backdrop-blur-sm flex flex-col">
        <div className="p-4 border-b border-border">
          <div className="flex items-center gap-2">
            <LayoutGrid className="h-5 w-5 text-primary" />
            <span className="font-bold text-foreground">产品分类</span>
          </div>
        </div>
        <ScrollArea className="flex-1 py-2">
          <div className="px-2 space-y-0.5">
            {/* 全部 */}
            <button
              onClick={() => { setSelectedCategory(''); setPage(1) }}
              className={cn(
                'w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-all',
                selectedCategory === ''
                  ? 'bg-primary/10 text-primary font-semibold'
                  : 'text-foreground/80 hover:bg-secondary/60 hover:text-foreground',
              )}
            >
              <span className="text-base">📋</span>
              <span className="flex-1 text-left">全部产品</span>
              <Badge variant="secondary" className="h-5 text-[10px]">
                {data?.total || 0}
              </Badge>
            </button>

            {categoriesLoading ? (
              Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-9 mt-1 rounded-lg" />
              ))
            ) : (
              sortedCategories.map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => { setSelectedCategory(cat.name); setPage(1) }}
                  className={cn(
                    'w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-all',
                    selectedCategory === cat.name
                      ? 'bg-primary/10 text-primary font-semibold'
                      : 'text-foreground/80 hover:bg-secondary/60 hover:text-foreground',
                  )}
                >
                  <span className="text-base">{cat.icon || '📦'}</span>
                  <span className="flex-1 text-left truncate">{cat.name}</span>
                </button>
              ))
            )}
          </div>
        </ScrollArea>
        <div className="p-3 border-t border-border">
          <Button
            variant="outline"
            size="sm"
            className="w-full"
            onClick={() => setCategoryDialogOpen(true)}
          >
            <Settings2 className="h-3.5 w-3.5 mr-1.5" />
            管理分类
          </Button>
        </div>
      </aside>
      )}

      {/* 主内容区 */}
      <main className={cn('flex flex-col min-w-0', isMobile ? 'flex-1 pb-6' : 'flex-1 overflow-hidden')}>
        {/* 顶部工具栏 */}
        <div className={cn(
          isMobile
            ? 'flex flex-col gap-2 py-3'
            : 'flex items-center gap-3 px-6 py-4 border-b border-border bg-background/80 backdrop-blur-sm sticky top-0 z-10',
        )}>
          <div className={cn('relative', isMobile ? 'w-full' : 'flex-1 max-w-md')}>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={keyword}
              onChange={(e) => { setKeyword(e.target.value); setPage(1) }}
              placeholder="搜索型号 / 品牌 / 规格"
              className="pl-9"
            />
          </div>
          <div className={cn('flex items-center gap-2', isMobile && 'w-full')}>
            <Badge variant="outline" className="bg-secondary/50">
              {data?.total || 0} 件产品
            </Badge>
            {!isMobile && (
              <Button variant="outline" size="sm" onClick={() => setCategoryDialogOpen(true)}>
                <ArrowUpDown className="h-3.5 w-3.5 mr-1.5" />
                管理分类
              </Button>
            )}
            <Button size="sm" onClick={() => { setEditing(null); setFormOpen(true) }} className={cn(isMobile && 'ml-auto')}>
              <Plus className="h-3.5 w-3.5 mr-1.5" />
              新增产品
            </Button>
          </div>
        </div>

        {/* 产品网格 */}
        {isMobile ? (
          <div className="py-4">
            {loading ? (
              <div className="grid grid-cols-2 gap-3">
                {Array.from({ length: 6 }).map((_, i) => (
                  <Skeleton key={i} className="h-56 rounded-xl" />
                ))}
              </div>
            ) : items.length === 0 ? (
              <EmptyState
                title="暂无产品"
                description={'点击"新增产品"开始创建'}
                icon={<Package className="h-7 w-7" />}
                className="py-16"
              />
            ) : (
              <div className="grid grid-cols-2 gap-3">
                {items.map((p) => (
                  <ProductCard
                    key={p.id}
                    product={p}
                    onEdit={() => { setEditing(p); setFormOpen(true) }}
                    onDelete={() => { setDelProduct(p); setDelOpen(true) }}
                    isAdmin={isAdmin}
                  />
                ))}
              </div>
            )}

            {!loading && data && data.items.length > 0 && (
              <div className="mt-6 overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                <Pagination
                  page={page}
                  pageSize={pageSize}
                  total={data.total}
                  totalPages={data.totalPages}
                  showPageSize={false}
                  onPageChange={setPage}
                  onPageSizeChange={(s) => { setPageSize(s); setPage(1) }}
                />
              </div>
            )}
          </div>
        ) : (
          <ScrollArea className="flex-1 px-6 py-6">
            {loading ? (
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {Array.from({ length: 8 }).map((_, i) => (
                  <Skeleton key={i} className="h-72 rounded-xl" />
                ))}
              </div>
            ) : items.length === 0 ? (
              <EmptyState
                title="暂无产品"
                description={'点击右上角"新增产品"开始创建'}
                icon={<Package className="h-7 w-7" />}
                className="py-16"
              />
            ) : (
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {items.map((p) => (
                  <ProductCard
                    key={p.id}
                    product={p}
                    onEdit={() => { setEditing(p); setFormOpen(true) }}
                    onDelete={() => { setDelProduct(p); setDelOpen(true) }}
                    isAdmin={isAdmin}
                  />
                ))}
              </div>
            )}

            {!loading && data && data.items.length > 0 && (
              <div className="mt-8">
                <Pagination
                  page={page}
                  pageSize={pageSize}
                  total={data.total}
                  totalPages={data.totalPages}
                  onPageChange={setPage}
                  onPageSizeChange={(s) => { setPageSize(s); setPage(1) }}
                />
              </div>
            )}
          </ScrollArea>
        )}
      </main>

      <ProductFormDialog
        open={formOpen}
        onClose={() => setFormOpen(false)}
        editing={editing}
        onChanged={() => { loadData(); loadCategories() }}
        categories={sortedCategories}
        isAdmin={isAdmin}
      />

      <CategoryManageDialog
        open={categoryDialogOpen}
        onClose={() => setCategoryDialogOpen(false)}
        categories={categories}
        onChanged={() => { loadCategories(); loadData() }}
      />

      <AlertDialog open={delOpen} onOpenChange={setDelOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>确认删除产品？</AlertDialogTitle>
            <AlertDialogDescription>
              将删除产品 <span className="font-bold text-foreground">{delProduct?.model}</span>。
              若该产品有关联报价单，将无法删除。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              disabled={delLoading}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {delLoading && <Loader2 className="h-4 w-4 animate-spin" />}
              确认删除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
