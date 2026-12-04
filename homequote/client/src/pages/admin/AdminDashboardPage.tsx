import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { RefreshCw } from 'lucide-react'
import { api, errorMessage } from '@/lib/api'
import { useToast } from '@/lib/toast'
import { fmtDate, fmtDateTime } from '@/lib/format'
import { Button, Card, CardHead, Empty, Loading, PageHeader, SectionTitle, Stat, TableWrap } from '@/components/ui'
import { ActivityBars, BarList } from '@/components/Charts'
import type { AdminDashboard } from '@/types'

export default function AdminDashboardPage() {
  const toast = useToast()
  const navigate = useNavigate()
  const [data, setData] = useState<AdminDashboard | null>(null)
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      setData(await api.get<AdminDashboard>('/api/admin/dashboard'))
    } catch (err) {
      toast.err(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [toast])

  useEffect(() => {
    void load()
  }, [load])

  const header = (
    <PageHeader
      eyebrow="PLATFORM OVERVIEW"
      title="运营仪表盘"
      desc="汇总全平台租户、账号、项目与码库规模，并提示即将到期的租户与最近的操作记录。"
      actions={
        <Button size="sm" onClick={() => void load()} loading={loading}>
          <RefreshCw className="w-3.5 h-3.5" />
          刷新
        </Button>
      }
    />
  )

  if (loading && !data) {
    return (
      <div>
        {header}
        <Loading text="正在汇总平台数据" />
      </div>
    )
  }

  if (!data) {
    return (
      <div>
        {header}
        <Empty
          title="数据加载失败"
          desc="暂时无法获取平台统计结果，请稍后重试。"
          action={
            <Button variant="primary" onClick={() => void load()}>
              重新加载
            </Button>
          }
        />
      </div>
    )
  }

  const { counts, plans, expiringSoon, activity, recentAudit } = data
  const activityTotal = activity.reduce((sum, item) => sum + (item.count || 0), 0)
  const planTotal = (plans.personal || 0) + (plans.team || 0)

  return (
    <div>
      {header}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Stat
          label="租户数"
          value={counts.tenants}
          hint={`启用 ${counts.tenantsActive} / 总数 ${counts.tenants}`}
          tone={counts.tenantsActive < counts.tenants ? 'warn' : 'neutral'}
        />
        <Stat label="账号数" value={counts.users} hint="含主账号与平台管理员" />
        <Stat label="成员数" value={counts.members} hint="团队成员账号" />
        <Stat label="项目数" value={counts.projects} hint="全部租户工程项目" />
        <Stat label="报价单数" value={counts.quotes} hint="已保存的报价数据" />
        <Stat
          label="码库"
          value={counts.codes}
          hint={`可用 ${counts.codesActive} / 总数 ${counts.codes}`}
        />
        <Stat
          label="待处理反馈"
          value={counts.feedbackPending}
          hint={counts.feedbackPending > 0 ? '前往「意见反馈」处理' : '暂无待处理'}
          tone={counts.feedbackPending > 0 ? 'warn' : 'neutral'}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mt-5">
        <Card>
          <CardHead title="套餐分布" desc="按租户套餐统计，仅统计数量" />
          <div className="p-4">
            {planTotal === 0 ? (
              <Empty
                title="还没有租户"
                desc="先在「租户管理」开通第一个租户与主账号。"
                action={
                  <Button variant="primary" onClick={() => navigate('/admin/tenants')}>
                    前往租户管理
                  </Button>
                }
              />
            ) : (
              <BarList
                items={[
                  { label: '个人版', value: plans.personal || 0 },
                  { label: '团队版', value: plans.team || 0 },
                ]}
                format={(value) => `${value} 个租户`}
              />
            )}
          </div>
        </Card>

        <Card>
          <CardHead
            title="14 天操作活跃度"
            desc={`近 14 天共 ${activityTotal} 次操作记录`}
            actions={
              <Button size="sm" onClick={() => navigate('/admin/audit')}>
                查看审计
              </Button>
            }
          />
          <div className="p-4">
            <ActivityBars items={activity} />
          </div>
        </Card>
      </div>

      <div className="mt-6">
        <SectionTitle
          right={
            <Button size="sm" onClick={() => navigate('/admin/tenants')}>
              全部租户
            </Button>
          }
        >
          即将到期租户
        </SectionTitle>
        {!expiringSoon.length ? (
          <Empty title="近 7 天没有即将到期的租户" desc="租户套餐到期前 7 天会自动出现在这里，便于及时延期。" />
        ) : (
          <TableWrap>
            <table className="table">
              <thead>
                <tr>
                  <th>租户名称</th>
                  <th>到期时间</th>
                  <th>剩余天数</th>
                </tr>
              </thead>
              <tbody>
                {expiringSoon.map((item) => (
                  <tr key={item.id}>
                    <td className="text-ink font-medium">{item.name}</td>
                    <td className="num text-ink2 whitespace-nowrap">{fmtDate(item.planExpiresAt)}</td>
                    <td className="num whitespace-nowrap">
                      {item.daysLeft <= 0 ? (
                        <span className="text-err">已到期</span>
                      ) : (
                        <span className={item.daysLeft <= 7 ? 'text-warn' : 'text-ink2'}>剩 {item.daysLeft} 天</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        )}
      </div>

      <div className="mt-6">
        <SectionTitle
          right={
            <Button size="sm" onClick={() => navigate('/admin/audit')}>
              全部记录
            </Button>
          }
        >
          最近操作审计
        </SectionTitle>
        {!recentAudit.length ? (
          <Empty
            title="还没有操作记录"
            desc="开通租户、生成码、修改设置等操作都会留痕，便于追溯。"
          />
        ) : (
          <TableWrap>
            <table className="table">
              <thead>
                <tr>
                  <th>时间</th>
                  <th>操作人</th>
                  <th>动作</th>
                  <th>摘要</th>
                </tr>
              </thead>
              <tbody>
                {recentAudit.map((item) => (
                  <tr key={item.id}>
                    <td className="num text-ink2 whitespace-nowrap">{fmtDateTime(item.at)}</td>
                    <td className="num text-ink2 whitespace-nowrap">{item.username || '—'}</td>
                    <td className="num text-ink2 whitespace-nowrap">{item.action || '—'}</td>
                    <td className="text-ink2 max-w-[420px] truncate" title={item.summary}>
                      {item.summary || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        )}
      </div>
    </div>
  )
}
