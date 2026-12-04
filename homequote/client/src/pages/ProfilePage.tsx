import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react'
import { Download, ImagePlus, MessageSquarePlus, Trash2, Upload } from 'lucide-react'
import { api, errorMessage } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { useProjects } from '@/lib/project'
import { useToast } from '@/lib/toast'
import { daysLeft, fmtDate, fmtDateTime, today } from '@/lib/format'
import {
  Badge,
  Button,
  Card,
  CardHead,
  Confirm,
  Empty,
  Field,
  Input,
  Loading,
  Modal,
  PageHeader,
  SectionTitle,
  Select,
  Stat,
  TableWrap,
  Textarea,
} from '@/components/ui'
import type { AuthContextData, Company, FeedbackItem } from '@/types'

const FEEDBACK_TYPES = ['问题反馈', '功能建议', '体验吐槽']
const MAX_LOGO_BYTES = 8 * 1024 * 1024
const LOGO_TYPES = ['image/jpeg', 'image/png', 'image/webp']

const EMPTY_COMPANY: Company = { name: '', creditCode: '', address: '', phone: '', logo: '' }

async function compressImage(file: File, maxEdge = 1200, quality = 0.8): Promise<string> {
  const raw = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('读取图片失败'))
    reader.readAsDataURL(file)
  })
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image()
    el.onload = () => resolve(el)
    el.onerror = () => reject(new Error('图片解析失败'))
    el.src = raw
  })
  const scale = Math.min(1, maxEdge / Math.max(img.width, img.height))
  const width = Math.max(1, Math.round(img.width * scale))
  const height = Math.max(1, Math.round(img.height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('浏览器不支持图片处理')
  const keepAlpha = file.type === 'image/png' || file.type === 'image/webp'
  if (!keepAlpha) {
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, width, height)
  }
  ctx.drawImage(img, 0, 0, width, height)
  return canvas.toDataURL(keepAlpha ? 'image/png' : 'image/jpeg', quality)
}

export default function ProfilePage() {
  const { user, tenant, plan, usage, company: authCompany, isOwner, refresh } = useAuth()
  const { refresh: refreshProjects } = useProjects()
  const toast = useToast()

  const [displayName, setDisplayName] = useState(user?.displayName || '')
  const [email, setEmail] = useState(user?.email || '')
  const [profileSaving, setProfileSaving] = useState(false)

  const [oldPassword, setOldPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [passwordSaving, setPasswordSaving] = useState(false)

  const [company, setCompany] = useState<Company>({ ...EMPTY_COMPANY, ...(authCompany || {}) })
  const [companySaving, setCompanySaving] = useState(false)
  const [logoBusy, setLogoBusy] = useState(false)
  const logoInput = useRef<HTMLInputElement>(null)

  const [code, setCode] = useState('')
  const [redeeming, setRedeeming] = useState(false)

  const [exporting, setExporting] = useState(false)
  const [importing, setImporting] = useState(false)
  const [importPreview, setImportPreview] = useState<{
    name: string
    data: unknown
    projects: number
    quotes: number
    modules: number
  } | null>(null)
  const importInput = useRef<HTMLInputElement>(null)

  const [feedback, setFeedback] = useState<FeedbackItem[]>([])
  const [feedbackLoading, setFeedbackLoading] = useState(true)
  const [feedbackOpen, setFeedbackOpen] = useState(false)
  const [fbType, setFbType] = useState(FEEDBACK_TYPES[0])
  const [fbContent, setFbContent] = useState('')
  const [fbContact, setFbContact] = useState('')
  const [fbSaving, setFbSaving] = useState(false)

  useEffect(() => {
    setDisplayName(user?.displayName || '')
    setEmail(user?.email || '')
  }, [user?.displayName, user?.email])

  useEffect(() => {
    setCompany({ ...EMPTY_COMPANY, ...(authCompany || {}) })
  }, [authCompany])

  const loadFeedback = useCallback(async () => {
    setFeedbackLoading(true)
    try {
      const res = await api.get<{ items: FeedbackItem[] }>('/api/feedback')
      setFeedback(res.items)
    } catch (err) {
      toast.err(errorMessage(err))
    } finally {
      setFeedbackLoading(false)
    }
  }, [toast])

  useEffect(() => {
    void loadFeedback()
  }, [loadFeedback])

  const roleLabel =
    user?.role === 'owner' ? '主账号' : user?.role === 'platform_admin' ? '平台管理员' : '团队成员'

  const saveProfile = async () => {
    if (!displayName.trim()) {
      toast.err('姓名不能为空')
      return
    }
    setProfileSaving(true)
    try {
      await api.post('/api/auth/profile', { displayName: displayName.trim(), email: email.trim() })
      await refresh()
      toast.ok('已保存个人资料')
    } catch (err) {
      toast.err(errorMessage(err))
    } finally {
      setProfileSaving(false)
    }
  }

  const savePassword = async () => {
    if (!oldPassword) {
      toast.err('请输入原密码')
      return
    }
    if (newPassword.length < 6) {
      toast.err('新密码至少 6 位')
      return
    }
    if (newPassword !== confirmPassword) {
      toast.err('两次输入的新密码不一致')
      return
    }
    setPasswordSaving(true)
    try {
      await api.post('/api/auth/password', { oldPassword, newPassword })
      toast.ok('密码已修改')
      setOldPassword('')
      setNewPassword('')
      setConfirmPassword('')
    } catch (err) {
      toast.err(errorMessage(err))
    } finally {
      setPasswordSaving(false)
    }
  }

  const saveCompany = async () => {
    setCompanySaving(true)
    try {
      await api.post('/api/auth/profile', {
        displayName: user?.displayName || '',
        email: user?.email || '',
        company,
      })
      await refresh()
      toast.ok('已保存企业资料')
    } catch (err) {
      toast.err(errorMessage(err))
    } finally {
      setCompanySaving(false)
    }
  }

  const onLogoChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (!LOGO_TYPES.includes(file.type)) {
      toast.err('仅支持 jpg / png / webp 图片')
      return
    }
    if (file.size > MAX_LOGO_BYTES) {
      toast.err('图片不能超过 8MB')
      return
    }
    setLogoBusy(true)
    try {
      const dataUrl = await compressImage(file)
      setCompany((prev) => ({ ...prev, logo: dataUrl }))
      toast.ok('LOGO 已处理，请点击保存')
    } catch (err) {
      toast.err(errorMessage(err))
    } finally {
      setLogoBusy(false)
    }
  }

  const redeem = async () => {
    if (!code.trim()) {
      toast.err('请输入兑换码')
      return
    }
    setRedeeming(true)
    try {
      const res = await api.post<AuthContextData>('/api/auth/redeem', { code: code.trim() })
      await refresh()
      const expires = res.tenant?.planExpiresAt ? fmtDate(res.tenant.planExpiresAt) : '长期有效'
      toast.ok(`兑换成功：${res.plan?.name || '套餐'}，到期时间 ${expires}`)
      setCode('')
    } catch (err) {
      toast.err(errorMessage(err))
    } finally {
      setRedeeming(false)
    }
  }

  const exportAll = async () => {
    setExporting(true)
    try {
      const data = await api.get<Record<string, unknown>>('/api/export')
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `homequote-backup-${today()}.json`
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(url)
      toast.ok('已导出全部数据')
    } catch (err) {
      toast.err(errorMessage(err))
    } finally {
      setExporting(false)
    }
  }

  const onImportFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      const text = await file.text()
      const parsed: any = JSON.parse(text)
      if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.projects)) {
        toast.err('导入文件格式不正确')
        return
      }
      setImportPreview({
        name: file.name,
        data: parsed,
        projects: parsed.projects.length,
        quotes: Array.isArray(parsed.quotes) ? parsed.quotes.length : 0,
        modules: Array.isArray(parsed.modules) ? parsed.modules.length : 0,
      })
    } catch {
      toast.err('导入文件解析失败，请选择有效的 JSON 备份文件')
    }
  }

  const confirmImport = async () => {
    if (!importPreview) return
    setImporting(true)
    try {
      const res = await api.post<{ ok: boolean; projects: number }>('/api/import', {
        data: importPreview.data,
      })
      toast.ok(`已导入 ${res.projects} 个项目`)
      setImportPreview(null)
      await Promise.all([refreshProjects(), refresh()])
    } catch (err) {
      toast.err(errorMessage(err))
    } finally {
      setImporting(false)
    }
  }

  const submitFeedback = async () => {
    if (!fbContent.trim()) {
      toast.err('请填写反馈内容')
      return
    }
    setFbSaving(true)
    try {
      await api.post('/api/feedback', { type: fbType, content: fbContent.trim(), contact: fbContact.trim() })
      toast.ok('已提交，感谢反馈')
      setFeedbackOpen(false)
      setFbContent('')
      setFbContact('')
      await loadFeedback()
    } catch (err) {
      toast.err(errorMessage(err))
    } finally {
      setFbSaving(false)
    }
  }

  const expiry = tenant?.planExpiresAt ?? null
  const left = plan ? plan.daysLeft : daysLeft(expiry)
  const expired = plan?.expired ?? (left !== null && left < 0)

  return (
    <div>
      <PageHeader
        eyebrow="PROFILE"
        title="个人中心"
        desc="维护账号资料与密码，查看套餐权益，并进行数据备份与意见反馈。"
      />

      <div className="space-y-5">
        <Card>
          <CardHead title="账号信息" desc="账号由主账号或平台管理员开通，如需更换请联系管理员" />
          <div className="p-4 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <div className="label">账号</div>
                <div className="text-[14px] text-ink num">{user?.username || '—'}</div>
              </div>
              <div>
                <div className="label">角色</div>
                <div className="text-[14px] text-ink">{roleLabel}</div>
              </div>
              <div>
                <div className="label">最近登录</div>
                <div className="text-[14px] text-ink num">{fmtDateTime(user?.lastLoginAt)}</div>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="姓名" required>
                <Input value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
              </Field>
              <Field label="邮箱" hint="用于接收系统通知（选填）">
                <Input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                />
              </Field>
            </div>
            <div className="flex justify-end">
              <Button variant="primary" loading={profileSaving} onClick={() => void saveProfile()}>
                保存资料
              </Button>
            </div>
          </div>
        </Card>

        <Card>
          <CardHead title="修改密码" desc="修改后当前登录状态保持有效" />
          <div className="p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Field label="原密码" required>
                <Input
                  type="password"
                  value={oldPassword}
                  onChange={(e) => setOldPassword(e.target.value)}
                  autoComplete="current-password"
                />
              </Field>
              <Field label="新密码" required hint="至少 6 位">
                <Input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  autoComplete="new-password"
                />
              </Field>
              <Field label="确认新密码" required>
                <Input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  autoComplete="new-password"
                />
              </Field>
            </div>
            <div className="flex justify-end">
              <Button variant="primary" loading={passwordSaving} onClick={() => void savePassword()}>
                修改密码
              </Button>
            </div>
          </div>
        </Card>

        {tenant && (
          <Card>
            <CardHead
              title="企业资料"
              desc={isOwner ? '用于报价单与物料手册抬头' : '仅主账号可修改，如需变更请联系主账号'}
            />
            <div className="p-4 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Field label="企业名称">
                  <Input
                    value={company.name}
                    disabled={!isOwner}
                    onChange={(e) => setCompany({ ...company, name: e.target.value })}
                  />
                </Field>
                <Field label="统一社会信用代码">
                  <Input
                    value={company.creditCode}
                    disabled={!isOwner}
                    onChange={(e) => setCompany({ ...company, creditCode: e.target.value })}
                    className="num"
                  />
                </Field>
                <Field label="地址">
                  <Input
                    value={company.address}
                    disabled={!isOwner}
                    onChange={(e) => setCompany({ ...company, address: e.target.value })}
                  />
                </Field>
                <Field label="电话">
                  <Input
                    value={company.phone}
                    disabled={!isOwner}
                    onChange={(e) => setCompany({ ...company, phone: e.target.value })}
                    className="num"
                  />
                </Field>
              </div>

              <div>
                <div className="label">LOGO</div>
                <div className="flex flex-wrap items-center gap-3">
                  {company.logo ? (
                    <img
                      src={company.logo}
                      alt="企业 LOGO"
                      className="h-16 max-w-[200px] object-contain border border-line bg-surface p-1"
                    />
                  ) : (
                    <div className="h-16 w-32 border border-dashed border-line2 bg-surface2 flex items-center justify-center text-[12px] text-ink3">
                      未上传
                    </div>
                  )}
                  {isOwner && (
                    <div className="flex items-center gap-2">
                      <input
                        ref={logoInput}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="hidden"
                        onChange={(e) => void onLogoChange(e)}
                      />
                      <Button size="sm" loading={logoBusy} onClick={() => logoInput.current?.click()}>
                        <ImagePlus className="w-3.5 h-3.5" />
                        上传图片
                      </Button>
                      {company.logo && (
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() => setCompany({ ...company, logo: '' })}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          清除
                        </Button>
                      )}
                    </div>
                  )}
                </div>
                <div className="text-[12px] text-ink3 mt-1.5">
                  支持 jpg / png / webp，单张不超过 8MB，上传后自动压缩。
                </div>
              </div>

              {isOwner && (
                <div className="flex justify-end">
                  <Button variant="primary" loading={companySaving} onClick={() => void saveCompany()}>
                    保存企业资料
                  </Button>
                </div>
              )}
            </div>
          </Card>
        )}

        <Card>
          <CardHead title="套餐与权益" desc="套餐通过兑换码激活或续期" />
          <div className="p-4">
            {tenant ? (
              <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3">
                <Stat
                  label="套餐"
                  value={plan?.name || (tenant.plan === 'team' ? '团队版' : '个人版')}
                  hint={tenant.name}
                />
                <Stat
                  label="到期时间"
                  value={expiry ? fmtDate(expiry) : '长期有效'}
                  hint={
                    expired
                      ? '套餐已到期，可使用兑换码续期'
                      : left !== null
                        ? `剩余 ${left} 天`
                        : '未设置到期时间'
                  }
                  tone={expired ? 'err' : left !== null && left <= 30 ? 'warn' : 'neutral'}
                />
                <Stat label="成员席位" value={tenant.seats} hint={`已用 ${usage?.members ?? 0}`} />
                <Stat label="项目配额" value={tenant.projectQuota} hint={`已用 ${usage?.projects ?? 0}`} />
                <Stat label="供应商配额" value={tenant.supplierQuota} hint={`已用 ${usage?.suppliers ?? 0}`} />
              </div>
            ) : (
              <div className="text-[13px] text-ink2">当前账号未归属租户，无套餐信息。</div>
            )}
          </div>
        </Card>

        {isOwner && (
          <Card>
            <CardHead title="兑换码" desc="用于激活或续期套餐，并扩容成员席位" />
            <div className="p-4 flex flex-wrap items-end gap-3">
              <Field label="兑换码" className="w-full sm:w-72">
                <Input
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="RDM-XXXXX-XXXXX"
                  autoComplete="off"
                  className="num"
                />
              </Field>
              <Button variant="primary" loading={redeeming} onClick={() => void redeem()}>
                兑换
              </Button>
            </div>
          </Card>
        )}

        {isOwner && (
          <Card>
            <CardHead title="数据备份" desc="导出或恢复本租户的项目、报价与价格库数据" />
            <div className="p-4 flex flex-wrap items-center gap-3">
              <Button loading={exporting} onClick={() => void exportAll()}>
                <Download className="w-3.5 h-3.5" />
                导出全部数据
              </Button>
              <input
                ref={importInput}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={(e) => void onImportFile(e)}
              />
              <Button onClick={() => importInput.current?.click()}>
                <Upload className="w-3.5 h-3.5" />
                导入数据
              </Button>
              <span className="text-[12px] text-ink3">
                导入会在现有数据基础上新增项目，请先导出备份。
              </span>
            </div>
          </Card>
        )}

        <div>
          <SectionTitle
            right={
              <Button size="sm" onClick={() => setFeedbackOpen(true)}>
                <MessageSquarePlus className="w-3.5 h-3.5" />
                新建反馈
              </Button>
            }
          >
            我的反馈
          </SectionTitle>
          {feedbackLoading ? (
            <Loading text="正在加载反馈" />
          ) : !feedback.length ? (
            <Empty
              title="还没有提交过反馈"
              desc="使用过程中遇到问题或有好建议，都可以告诉我们。"
              action={<Button onClick={() => setFeedbackOpen(true)}>新建反馈</Button>}
            />
          ) : (
            <TableWrap>
              <table className="table">
                <thead>
                  <tr>
                    <th>类型</th>
                    <th>内容</th>
                    <th>状态</th>
                    <th>回复</th>
                    <th>提交时间</th>
                  </tr>
                </thead>
                <tbody>
                  {feedback.map((f) => (
                    <tr key={f.id}>
                      <td className="text-ink2 whitespace-nowrap">{f.type}</td>
                      <td className="text-ink max-w-[360px] whitespace-pre-wrap">{f.content}</td>
                      <td className="whitespace-nowrap">
                        <Badge tone={f.status === '已处理' ? 'ok' : 'warn'}>{f.status}</Badge>
                      </td>
                      <td className="text-ink2 max-w-[280px] whitespace-pre-wrap">{f.reply || '—'}</td>
                      <td className="num text-ink2 whitespace-nowrap">{fmtDateTime(f.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
          )}
        </div>
      </div>

      <Modal
        open={feedbackOpen}
        title="新建反馈"
        onClose={() => setFeedbackOpen(false)}
        width="max-w-lg"
        footer={
          <>
            <Button onClick={() => setFeedbackOpen(false)}>取消</Button>
            <Button variant="primary" loading={fbSaving} onClick={() => void submitFeedback()}>
              提交
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label="类型">
            <Select
              value={fbType}
              onChange={(e) => setFbType(e.target.value)}
              options={FEEDBACK_TYPES.map((t) => ({ value: t, label: t }))}
            />
          </Field>
          <Field label="内容" required>
            <Textarea
              rows={4}
              value={fbContent}
              onChange={(e) => setFbContent(e.target.value)}
              placeholder="请描述问题或建议"
            />
          </Field>
          <Field label="联系方式（选填）">
            <Input
              value={fbContact}
              onChange={(e) => setFbContact(e.target.value)}
              placeholder="便于我们回复"
            />
          </Field>
        </div>
      </Modal>

      <Confirm
        open={!!importPreview}
        title="导入数据"
        confirmText="确认导入"
        loading={importing}
        message={
          importPreview ? (
            <div className="space-y-2">
              <div>
                文件：<span className="text-ink">{importPreview.name}</span>
              </div>
              <div className="num">
                项目 {importPreview.projects} 个 · 报价 {importPreview.quotes} 份 · 模块数据{' '}
                {importPreview.modules} 项
              </div>
              <div>导入会在现有数据基础上新增项目与报价，请确认已做好备份。</div>
            </div>
          ) : (
            ''
          )
        }
        onConfirm={() => void confirmImport()}
        onCancel={() => setImportPreview(null)}
      />
    </div>
  )
}
