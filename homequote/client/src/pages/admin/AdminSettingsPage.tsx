import { useCallback, useEffect, useState } from 'react'
import { RefreshCw, Save } from 'lucide-react'
import { api, errorMessage } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { useToast } from '@/lib/toast'
import {
  Badge,
  Button,
  Card,
  CardHead,
  Empty,
  Field,
  Input,
  Loading,
  PageHeader,
  SectionTitle,
  Textarea,
  Toggle,
} from '@/components/ui'
import type { Visibility } from '@/types'

interface AdminSettingsData {
  platform: { name: string; notice: string }
  moduleVisibility: Visibility
  defaults: Visibility
}

const MODULES: Array<{ key: keyof Visibility; name: string; desc: string; unavailable?: boolean }> = [
  { key: 'quoteTemplate', name: '报价模板', desc: '模板样式、费率与标题命名规则' },
  { key: 'materialManual', name: '物料手册', desc: '主材与辅材供货清单的排版与打印' },
  { key: 'accounting', name: '工地记账', desc: '工地收支、回款进度与毛利统计' },
  { key: 'siteManage', name: '工地管理', desc: '13 阶段工地清单与现场记录' },
  { key: 'gantt', name: '进度表', desc: '工地任务排期视图' },
  {
    key: 'contract',
    name: '合同',
    desc: '当前版本不提供对应页面，开启后不会产生入口',
    unavailable: true,
  },
  {
    key: 'survey',
    name: '调查表',
    desc: '当前版本不提供对应页面，开启后不会产生入口',
    unavailable: true,
  },
  {
    key: 'delivery',
    name: '交付手册',
    desc: '当前版本不提供对应页面，开启后不会产生入口',
    unavailable: true,
  },
]

export default function AdminSettingsPage() {
  const { refresh } = useAuth()
  const toast = useToast()

  const [data, setData] = useState<AdminSettingsData | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [name, setName] = useState('')
  const [notice, setNotice] = useState('')
  const [visibility, setVisibility] = useState<Visibility | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await api.get<AdminSettingsData>('/api/admin/settings')
      setData(res)
      setName(res.platform?.name || '')
      setNotice(res.platform?.notice || '')
      setVisibility(res.moduleVisibility)
    } catch (err) {
      toast.err(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [toast])

  useEffect(() => {
    void load()
  }, [load])

  const save = async () => {
    if (!visibility) return
    if (!name.trim()) {
      toast.err('请填写系统名称')
      return
    }
    setSaving(true)
    try {
      const res = await api.put<{ platform: { name: string; notice: string }; moduleVisibility: Visibility }>(
        '/api/admin/settings',
        {
          platform: { name: name.trim(), notice: notice.trim() },
          moduleVisibility: visibility,
        },
      )
      setData((prev) => (prev ? { ...prev, platform: res.platform, moduleVisibility: res.moduleVisibility } : prev))
      setName(res.platform?.name || name.trim())
      setNotice(res.platform?.notice || '')
      setVisibility(res.moduleVisibility)
      toast.ok('已保存平台设置')
      await refresh()
    } catch (err) {
      toast.err(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  const header = (
    <PageHeader
      eyebrow="PLATFORM SETTINGS"
      title="平台设置"
      desc="维护系统名称与登录页公告，并设置各功能模块的全平台默认显隐。"
      actions={
        <>
          <Button size="sm" onClick={() => void load()} loading={loading}>
            <RefreshCw className="w-3.5 h-3.5" />
            刷新
          </Button>
          <Button size="sm" variant="primary" loading={saving} disabled={!visibility} onClick={() => void save()}>
            <Save className="w-3.5 h-3.5" />
            保存设置
          </Button>
        </>
      }
    />
  )

  if (loading && !data) {
    return (
      <div>
        {header}
        <Loading text="正在加载平台设置" />
      </div>
    )
  }

  if (!data || !visibility) {
    return (
      <div>
        {header}
        <Empty
          title="设置加载失败"
          desc="暂时无法获取平台配置，请稍后重试。"
          action={
            <Button variant="primary" onClick={() => void load()}>
              重新加载
            </Button>
          }
        />
      </div>
    )
  }

  return (
    <div>
      {header}

      <div className="max-w-3xl space-y-5">
        <Card>
          <CardHead title="平台信息" desc="系统名称用于登录页与后台标题，公告展示在登录页说明位置" />
          <div className="p-4 space-y-3">
            <Field label="系统名称" required>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="家装全案报价管理系统" />
            </Field>
            <Field label="公告" hint="留空则登录页不展示说明内容">
              <Textarea
                rows={4}
                value={notice}
                onChange={(e) => setNotice(e.target.value)}
                placeholder="如：系统维护时间、开通账号的联系方式等"
              />
            </Field>
            <div className="border border-line bg-surface2 px-3 py-2">
              <div className="text-[12px] text-ink3">公告预览</div>
              <div className="text-[13px] text-ink2 mt-1 whitespace-pre-wrap leading-relaxed">
                {notice.trim() || '未设置公告，登录页不展示说明。'}
              </div>
            </div>
          </div>
        </Card>

        <Card>
          <CardHead title="模块显隐" desc="控制租户主系统侧栏中对应模块的入口是否显示" />
          <div>
            {MODULES.map((mod, idx) => (
              <div
                key={mod.key}
                className={`flex items-center justify-between gap-3 px-4 py-3 ${
                  idx === MODULES.length - 1 ? '' : 'border-b border-line'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-[13px] text-ink flex items-center gap-2">
                    <span>{mod.name}</span>
                    {mod.unavailable && <Badge tone="neutral">未启用</Badge>}
                  </div>
                  <div className="text-[12px] text-ink3 mt-0.5">{mod.desc}</div>
                </div>
                <Toggle
                  checked={!!visibility[mod.key]}
                  onChange={(next) => setVisibility({ ...visibility, [mod.key]: next })}
                  label={visibility[mod.key] ? '显示' : '隐藏'}
                />
              </div>
            ))}
          </div>
        </Card>

        <div>
          <SectionTitle>说明</SectionTitle>
          <div className="text-[13px] text-ink2 leading-relaxed">
            这些开关是全平台默认值，租户主账号可在自己的「系统设置」里覆盖。
          </div>
        </div>
      </div>
    </div>
  )
}
