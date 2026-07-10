import * as React from 'react'
import { useAuth } from '@/lib/auth'
import { templatesApi, storesApi, accountsApi } from '@/lib/services'
import type { IQuotationTemplate, ITemplatePermission, IStore, IAccount } from '@/lib/types'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'
import { Crown, Shield, User, Store, Plus, Trash2, Lock } from 'lucide-react'
import { toast } from 'sonner'

const TIER_CONFIG: Record<string, { label: string; className: string }> = {
  basic: { label: '基础', className: 'bg-stone-100 text-stone-600 border-stone-200' },
  vip: { label: 'VIP', className: 'bg-blue-100 text-blue-700 border-blue-200' },
  black_gold: { label: '黑金', className: 'bg-amber-100 text-amber-700 border-amber-200' },
}

export default function TemplateManagePage() {
  const { account } = useAuth()
  const [templates, setTemplates] = React.useState<IQuotationTemplate[]>([])
  const [permissions, setPermissions] = React.useState<ITemplatePermission[]>([])
  const [stores, setStores] = React.useState<IStore[]>([])
  const [accounts, setAccounts] = React.useState<IAccount[]>([])
  const [loading, setLoading] = React.useState(true)
  const [grantOpen, setGrantOpen] = React.useState(false)

  // 分配表单状态
  const [selTemplate, setSelTemplate] = React.useState('')
  const [selTargetType, setSelTargetType] = React.useState<'user' | 'store'>('user')
  const [selTargetId, setSelTargetId] = React.useState('')
  const [granting, setGranting] = React.useState(false)

  const loadData = React.useCallback(() => {
    Promise.all([
      templatesApi.list(),
      templatesApi.permissions(),
      storesApi.all().catch(() => [] as IStore[]),
      accountsApi.listAll().catch(() => null),
    ]).then(([tmpls, perms, sts, accs]) => {
      setTemplates(tmpls || [])
      setPermissions(perms || [])
      setStores(Array.isArray(sts) ? sts : (sts as any)?.items || [])
      setAccounts(Array.isArray(accs) ? accs : (accs as any)?.items || [])
    }).finally(() => setLoading(false))
  }, [])

  React.useEffect(() => { loadData() }, [loadData])

  const handleGrant = async () => {
    if (!selTemplate || !selTargetId) { toast.error('请选择模板和分配对象'); return }
    setGranting(true)
    try {
      const target = selTargetType === 'user'
        ? accounts.find(a => a.id === selTargetId)
        : stores.find(s => s.id === selTargetId)
      await templatesApi.grant({
        templateCode: selTemplate,
        targetType: selTargetType,
        targetId: selTargetId,
        targetName: target?.name || '',
      })
      toast.success('模板权限已分配')
      setGrantOpen(false)
      setSelTemplate(''); setSelTargetId('')
      loadData()
    } catch { toast.error('分配失败') }
    finally { setGranting(false) }
  }

  const handleRevoke = async (id: string) => {
    try {
      await templatesApi.revoke(id)
      toast.success('已撤销权限')
      loadData()
    } catch { toast.error('撤销失败') }
  }

  if (!account || account.role !== 'admin') {
    return <div className="p-8 text-center text-muted-foreground">无权限访问</div>
  }

  if (loading) return <div className="p-8 text-center text-muted-foreground">加载中...</div>

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4 md:p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">模板权限管理</h1>
          <p className="text-sm text-muted-foreground mt-1">管理报价单模板的使用权限，作为激励奖励分配给优秀导购或门店</p>
        </div>
        <Button onClick={() => setGrantOpen(true)} className="rounded-xl">
          <Plus className="h-4 w-4 mr-1.5" />分配模板
        </Button>
      </div>

      {/* 模板列表 */}
      <div>
        <h2 className="text-lg font-semibold mb-3">模板列表</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {templates.map(t => {
            const tier = TIER_CONFIG[t.tier] || TIER_CONFIG.basic
            const permCount = permissions.filter(p => p.templateCode === t.code).length
            return (
              <Card key={t.id} className={cn('p-4 border', t.tier === 'black_gold' ? 'border-amber-300/50 bg-gradient-to-b from-amber-50/50 to-card' : 'border-border/60')}>
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-2">
                    {t.tier === 'black_gold' ? <Crown className="h-5 w-5 text-amber-500" /> :
                     t.tier === 'vip' ? <Shield className="h-5 w-5 text-blue-500" /> :
                     <Lock className="h-5 w-5 text-stone-400" />}
                    <span className="font-semibold">{t.name}</span>
                  </div>
                  <Badge className={tier.className}>{tier.label}</Badge>
                </div>
                <p className="text-xs text-muted-foreground mt-2">{t.description}</p>
                <p className="text-xs text-muted-foreground mt-2">已分配：{permCount} 人/门店</p>
              </Card>
            )
          })}
        </div>
      </div>

      {/* 权限分配列表 */}
      <div>
        <h2 className="text-lg font-semibold mb-3">权限分配记录</h2>
        {permissions.length === 0 ? (
          <Card className="p-8 text-center text-muted-foreground border-border/60">
            暂无权限分配记录
          </Card>
        ) : (
          <Card className="overflow-hidden border-border/60">
            <table className="w-full text-sm">
              <thead className="bg-stone-50/80 text-xs uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="p-3.5 text-left font-medium">模板</th>
                  <th className="p-3.5 text-left font-medium">类型</th>
                  <th className="p-3.5 text-left font-medium">对象</th>
                  <th className="p-3.5 text-left font-medium">授权时间</th>
                  <th className="p-3.5 text-right font-medium">操作</th>
                </tr>
              </thead>
              <tbody>
                {permissions.map(p => (
                  <tr key={p.id} className="border-t border-border/60 hover:bg-stone-50/50">
                    <td className="p-3.5 font-medium">{p.templateName || p.templateCode}</td>
                    <td className="p-3.5">
                      <Badge variant="outline" className={p.targetType === 'user' ? 'text-blue-600' : 'text-teal-600'}>
                        {p.targetType === 'user' ? <><User className="h-3 w-3 mr-1" />用户</> : <><Store className="h-3 w-3 mr-1" />门店</>}
                      </Badge>
                    </td>
                    <td className="p-3.5">{p.targetName || '-'}</td>
                    <td className="p-3.5 text-xs text-muted-foreground">{p.createdAt?.slice(0, 10)}</td>
                    <td className="p-3.5 text-right">
                      <Button size="xs" variant="ghost" className="text-destructive hover:text-destructive" onClick={() => handleRevoke(p.id)}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )}
      </div>

      {/* 分配权限对话框 */}
      <Dialog open={grantOpen} onOpenChange={setGrantOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>分配模板权限</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div>
              <Label>选择模板</Label>
              <Select value={selTemplate} onValueChange={setSelTemplate}>
                <SelectTrigger className="mt-1.5"><SelectValue placeholder="选择模板" /></SelectTrigger>
                <SelectContent>
                  {templates.filter(t => t.tier !== 'basic').map(t => (
                    <SelectItem key={t.code} value={t.code}>{t.name} ({TIER_CONFIG[t.tier]?.label})</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground mt-1">仅VIP及以上模板可分配</p>
            </div>
            <div>
              <Label>分配对象类型</Label>
              <Select value={selTargetType} onValueChange={(v) => { setSelTargetType(v as any); setSelTargetId('') }}>
                <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="user">用户（导购）</SelectItem>
                  <SelectItem value="store">门店</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>选择{selTargetType === 'user' ? '用户' : '门店'}</Label>
              <Select value={selTargetId} onValueChange={setSelTargetId}>
                <SelectTrigger className="mt-1.5"><SelectValue placeholder={`选择${selTargetType === 'user' ? '用户' : '门店'}`} /></SelectTrigger>
                <SelectContent>
                  {selTargetType === 'user'
                    ? accounts.map(a => <SelectItem key={a.id} value={a.id}>{a.name} ({a.phone})</SelectItem>)
                    : stores.map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)
                  }
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setGrantOpen(false)}>取消</Button>
            <Button onClick={handleGrant} disabled={granting}>{granting ? '分配中...' : '确认分配'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
