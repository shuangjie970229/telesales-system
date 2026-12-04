import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { RefreshCw } from 'lucide-react'
import { api, errorMessage, qs } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { useProjects } from '@/lib/project'
import { useToast } from '@/lib/toast'
import { money0, pct } from '@/lib/format'
import {
  Button,
  Card,
  CardHead,
  Empty,
  Loading,
  Money,
  PageHeader,
  SectionTitle,
  Select,
  Stat,
  TableWrap,
} from '@/components/ui'
import { BarList, Donut } from '@/components/Charts'
import type { Analytics } from '@/types'

const bigMoney = 'text-[20px] font-semibold'

export default function DashboardPage() {
  const { can } = useAuth()
  const { projects, setCurrentId } = useProjects()
  const toast = useToast()
  const navigate = useNavigate()
  const [scope, setScope] = useState('')
  const [data, setData] = useState<Analytics | null>(null)
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      setData(await api.get<Analytics>(`/api/analytics${qs({ projectId: scope })}`))
    } catch (err) {
      toast.err(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [scope, toast])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    if (scope && projects.length > 0 && !projects.some((p) => p.id === scope)) setScope('')
  }, [projects, scope])

  const canQuote = can('quote', 'ro')

  const scopeOptions = useMemo(
    () => [{ value: '', label: '全部项目' }, ...projects.map((p) => ({ value: p.id, label: p.name }))],
    [projects],
  )

  const openProject = (id: string) => {
    setCurrentId(id)
    navigate(canQuote ? '/quote' : '/projects')
  }

  const header = (
    <PageHeader
      eyebrow="ANALYTICS"
      title="数据看板"
      desc="汇总报价总额、成本与利润结构，定位高成本工艺与主材分类。"
      actions={
        <>
          <Select
            small
            className="w-56"
            value={scope}
            onChange={(e) => setScope(e.target.value)}
            options={scopeOptions}
            aria-label="统计范围"
          />
          <Button size="sm" onClick={() => void load()} loading={loading}>
            <RefreshCw className="w-3.5 h-3.5" />
            刷新
          </Button>
        </>
      }
    />
  )

  if (loading && !data) {
    return (
      <div>
        {header}
        <Loading text="正在汇总数据" />
      </div>
    )
  }

  if (!data) {
    return (
      <div>
        {header}
        <Empty
          title="数据加载失败"
          desc="暂时无法获取统计结果，请稍后重试。"
          action={
            <Button variant="primary" onClick={() => void load()}>
              重新加载
            </Button>
          }
        />
      </div>
    )
  }

  if (data.counts.projects === 0) {
    return (
      <div>
        {header}
        <Empty
          title="还没有工程项目"
          desc="先在工程项目中新建项目，再进入客户报价录入条目，这里会自动汇总预算、成本与利润。"
          action={
            <Button variant="primary" onClick={() => navigate('/projects')}>
              去新建项目
            </Button>
          }
        />
      </div>
    )
  }

  if (data.itemCount === 0) {
    return (
      <div>
        {header}
        <Empty
          title="还没有报价数据"
          desc={
            scope
              ? '所选项目还没有报价条目，录入后这里会展示成本构成与利润结构。'
              : '还没有任何报价条目，录入后这里会展示成本构成与利润结构。'
          }
          action={
            canQuote ? (
              <Button variant="primary" onClick={() => navigate('/quote')}>
                去客户报价
              </Button>
            ) : undefined
          }
        />
      </div>
    )
  }

  const { counts, totals } = data
  const composition = data.composition.map((c) => ({ label: c.name, value: c.cost }))
  const compare = [
    { label: '预算总额', value: totals.budget },
    { label: '成本', value: totals.cost },
    { label: '利润', value: totals.profit, hint: `利润率 ${pct(totals.profitRate)}` },
  ]
  const baseBars = data.baseByCat.map((b) => ({
    label: b.cat,
    value: b.cost,
    hint: `报价 ${money0(b.subtotal)} · ${b.count} 条`,
  }))
  const mainBars = data.mainByCat.map((b) => ({
    label: b.cat,
    value: b.cost,
    hint: `报价 ${money0(b.subtotal)} · ${b.count} 条`,
  }))

  return (
    <div>
      {header}

      <SectionTitle>经营概览</SectionTitle>
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3">
        <Stat label="项目数" value={data.projects.length} hint={scope ? '指定项目' : '全部项目'} />
        <Stat label="主材数" value={counts.mainMaterials} />
        <Stat label="辅材数" value={counts.auxMaterials} />
        <Stat label="供应商数" value={counts.suppliers} />
        <Stat label="报价条目数" value={data.itemCount} />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 mt-3">
        <Stat
          label="预算总额"
          value={<Money value={totals.budget} className={bigMoney} />}
          hint="报价合计，含设计费、管理费与税费"
        />
        <Stat
          label="成本"
          value={<Money value={totals.cost} className={bigMoney} />}
          hint="人工费 + 材料费"
        />
        <Stat
          label="利润"
          value={<Money value={totals.profit} className={bigMoney} />}
          hint="预算总额 − 成本"
          tone={totals.profit >= 0 ? 'ok' : 'err'}
        />
        <Stat
          label="利润率"
          value={pct(totals.profitRate)}
          hint="利润 ÷ 预算总额"
          tone={totals.profitRate >= 0 ? 'ok' : 'err'}
        />
      </div>

      <div className="mt-6">
        <SectionTitle>成本结构</SectionTitle>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card>
            <CardHead title="成本构成" desc="按基础工程 / 主材 / 辅材 / 自定义拆分成本" />
            <div className="p-4">
              <Donut items={composition} />
            </div>
          </Card>

          <Card>
            <CardHead title="预算 · 成本 · 利润" desc="三项金额对比" />
            <div className="p-4">
              <BarList items={compare} />
            </div>
          </Card>

          <Card>
            <CardHead title="基价成本 · 按工艺分类" desc="来自报价中的基础工程条目" />
            <div className="p-4">
              {baseBars.length ? (
                <BarList items={baseBars} />
              ) : (
                <Empty
                  title="暂无基价成本"
                  desc="在客户报价中选用基价条目后，这里会按工艺分类汇总。"
                  action={
                    canQuote ? (
                      <Button onClick={() => navigate('/quote')}>去客户报价</Button>
                    ) : undefined
                  }
                />
              )}
            </div>
          </Card>

          <Card>
            <CardHead title="主材成本 · 按分类" desc="来自报价中的主材条目" />
            <div className="p-4">
              {mainBars.length ? (
                <BarList items={mainBars} />
              ) : (
                <Empty
                  title="暂无主材成本"
                  desc="在客户报价中选用主材条目后，这里会按分类汇总。"
                  action={
                    canQuote ? (
                      <Button onClick={() => navigate('/quote')}>去客户报价</Button>
                    ) : undefined
                  }
                />
              )}
            </div>
          </Card>
        </div>
      </div>

      <div className="mt-6">
        <SectionTitle
          right={
            <span className="text-[12px] text-ink3">
              {canQuote ? '点击行可进入该项目的客户报价' : '点击行可切换当前项目'}
            </span>
          }
        >
          项目明细
        </SectionTitle>
        <TableWrap>
          <table className="table">
            <thead>
              <tr>
                <th>项目名称</th>
                <th>编号</th>
                <th>状态</th>
                <th className="text-right">报价总额</th>
                <th className="text-right">成本</th>
                <th className="text-right">利润</th>
                <th className="text-right">利润率</th>
                <th className="text-right">条目数</th>
              </tr>
            </thead>
            <tbody>
              {data.projects.map((row) => (
                <tr
                  key={row.id}
                  onClick={() => openProject(row.id)}
                  className="cursor-pointer"
                  title={canQuote ? '进入客户报价' : '切换当前项目'}
                >
                  <td className="text-ink font-medium">{row.name}</td>
                  <td className="num text-ink2">{row.code}</td>
                  <td className="text-ink2">{row.status}</td>
                  <td className="text-right">
                    <Money value={row.total} />
                  </td>
                  <td className="text-right">
                    <Money value={row.cost} />
                  </td>
                  <td className="text-right">
                    <Money value={row.profit} />
                  </td>
                  <td className="text-right num">{pct(row.profitRate)}</td>
                  <td className="text-right num">{row.itemCount}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      </div>
    </div>
  )
}
