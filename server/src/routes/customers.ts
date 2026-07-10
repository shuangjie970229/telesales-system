import { Router } from 'express';
import path from 'path';
import fs from 'fs';
import db from '../db';
import { AuthenticatedRequest } from '../types';
import { authMiddleware, requireRole } from '../middleware/auth';
import {
  uuid,
  now,
  startOfToday,
  diffMinutes,
  parsePagination,
  paginate,
  toBool,
  safeParseJSON,
  matchDistrict,
  NANJING_DISTRICTS,
} from '../utils/helpers';

const router = Router();

// ============ 辅助函数 ============

// 根据角色获取基础 WHERE 条件和参数
function getRoleFilter(req: AuthenticatedRequest): { where: string; params: any[] } {
  const user = req.user!;
  if (user.role === 'admin') {
    return { where: '', params: [] };
  }
  if (user.role === 'telesales') {
    return { where: 'WHERE telesalesName = ?', params: [user.name] };
  }
  if (user.role === 'guide') {
    return { where: 'WHERE assignedTo = ?', params: [user.name] };
  }
  // traffic 不应访问客户数据
  return { where: 'WHERE 1=0', params: [] };
}

// 构建多维筛选 WHERE 子句
function buildCustomerFilter(req: AuthenticatedRequest): { where: string; params: any[] } {
  const query = req.query;
  const conditions: string[] = [];
  const params: any[] = [];

  // 角色过滤
  const roleFilter = getRoleFilter(req);
  if (roleFilter.where) {
    conditions.push(roleFilter.where.replace('WHERE ', ''));
    params.push(...roleFilter.params);
  }

  // status (多选，逗号分隔)
  if (query.status) {
    const statuses = (query.status as string).split(',').filter(Boolean);
    if (statuses.length > 0) {
      const placeholders = statuses.map(() => '?').join(',');
      conditions.push(`status IN (${placeholders})`);
      params.push(...statuses);
    }
  }

  // followUpStatus
  if (query.followUpStatus) {
    conditions.push('followUpStatus = ?');
    params.push(query.followUpStatus);
  }

  // keyword (姓名/电话模糊)
  if (query.keyword) {
    conditions.push('(name LIKE ? OR phone LIKE ?)');
    params.push(`%${query.keyword}%`, `%${query.keyword}%`);
  }

  // guideName (支持 __unassigned__ / __assigned__)
  if (query.guideName) {
    const gn = query.guideName as string;
    if (gn === '__unassigned__') {
      conditions.push('assignedTo IS NULL');
    } else if (gn === '__assigned__') {
      conditions.push('assignedTo IS NOT NULL');
    } else {
      conditions.push('assignedTo = ?');
      params.push(gn);
    }
  }

  // telesalesName (支持 __unassigned__ / __assigned__)
  if (query.telesalesName) {
    const tn = query.telesalesName as string;
    if (tn === '__unassigned__') {
      conditions.push('telesalesName IS NULL');
    } else if (tn === '__assigned__') {
      conditions.push('telesalesName IS NOT NULL');
    } else {
      conditions.push('telesalesName = ?');
      params.push(tn);
    }
  }

  // callTime 日期范围
  if (query.callTimeFrom) {
    conditions.push('callTime >= ?');
    params.push(query.callTimeFrom);
  }
  if (query.callTimeTo) {
    conditions.push('callTime <= ?');
    params.push(query.callTimeTo);
  }

  // addressSearch
  if (query.addressSearch) {
    conditions.push('address LIKE ?');
    params.push(`%${query.addressSearch}%`);
  }

  // source (多选，逗号分隔)
  if (query.source) {
    const sources = (query.source as string).split(',').filter(Boolean);
    if (sources.length > 0) {
      const placeholders = sources.map(() => '?').join(',');
      conditions.push(`source IN (${placeholders})`);
      params.push(...sources);
    }
  }

  const where = conditions.length > 0 ? 'WHERE ' + conditions.join(' AND ') : '';
  return { where, params };
}

// 格式化客户行
function formatCustomer(row: any) {
  return {
    ...row,
    dealAmount: row.dealAmount !== null ? Number(row.dealAmount) : null,
    quotationCount: row.quotationCount !== undefined ? Number(row.quotationCount) : 0,
  };
}

// ============ 静态路由（必须在 /:id 之前定义） ============

// GET /api/customers/stats — 统计数据
router.get('/stats', authMiddleware, (req: AuthenticatedRequest, res) => {
  const { where, params } = getRoleFilter(req);

  const total = (db.prepare(`SELECT COUNT(*) as c FROM customers ${where}`).get(...params) as any).c;
  const pending = (db.prepare(`SELECT COUNT(*) as c FROM customers ${where ? where + ' AND' : 'WHERE'} status = 'pending'`).get(...params) as any).c;
  const connected = total - pending;
  const interested = (db.prepare(`SELECT COUNT(*) as c FROM customers ${where ? where + ' AND' : 'WHERE'} status = 'connected_interested'`).get(...params) as any).c;
  const assignedGuide = (db.prepare(`SELECT COUNT(*) as c FROM customers ${where ? where + ' AND' : 'WHERE'} assignedTo IS NOT NULL`).get(...params) as any).c;
  const assignedTelesales = (db.prepare(`SELECT COUNT(*) as c FROM customers ${where ? where + ' AND' : 'WHERE'} telesalesName IS NOT NULL`).get(...params) as any).c;

  return res.json({ total, pending, connected, interested, assignedGuide, assignedTelesales });
});

// GET /api/customers/distinct-names — 去重姓名列表（用于筛选下拉）
router.get('/distinct-names', authMiddleware, requireRole('admin'), (_req, res) => {
  const guides = db.prepare("SELECT DISTINCT assignedTo FROM customers WHERE assignedTo IS NOT NULL ORDER BY assignedTo").all() as any[];
  const telesales = db.prepare("SELECT DISTINCT telesalesName FROM customers WHERE telesalesName IS NOT NULL ORDER BY telesalesName").all() as any[];
  const sources = db.prepare("SELECT DISTINCT source FROM customers WHERE source IS NOT NULL ORDER BY source").all() as any[];

  return res.json({
    guideNames: guides.map((r) => r.assignedTo),
    telesalesNames: telesales.map((r) => r.telesalesName),
    sources: sources.map((r) => r.source),
  });
});

// GET /api/customers/next-pending — 下一条待沟通
router.get('/next-pending', authMiddleware, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  let where = "WHERE status = 'pending'";
  const params: any[] = [];

  if (user.role === 'telesales') {
    where += ' AND telesalesName = ?';
    params.push(user.name);
  } else if (user.role === 'guide' || user.role === 'traffic') {
    return res.json(null);
  }
  // admin 获取所有 pending

  const row = db.prepare(`SELECT * FROM customers ${where} ORDER BY createdAt ASC LIMIT 1`).get(...params) as any;
  return res.json(row ? formatCustomer(row) : null);
});

// GET /api/customers/daily-stats — 今日统计
router.get('/daily-stats', authMiddleware, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const todayStart = startOfToday().toISOString();

  let where = 'WHERE callTime >= ?';
  const params: any[] = [todayStart];

  if (user.role === 'telesales') {
    where += ' AND telesalesName = ?';
    params.push(user.name);
  } else if (user.role === 'guide') {
    where += ' AND assignedTo = ?';
    params.push(user.name);
  } else if (user.role === 'traffic') {
    return res.json({ todayCalls: 0, todayInterested: 0, todayNotInterested: 0, todayNoAnswer: 0, todayInvalid: 0, todayRejected: 0 });
  }

  const todayCalls = (db.prepare(`SELECT COUNT(*) as c FROM customers ${where}`).get(...params) as any).c;
  const todayInterested = (db.prepare(`SELECT COUNT(*) as c FROM customers ${where} AND status = 'connected_interested'`).get(...params) as any).c;
  const todayNotInterested = (db.prepare(`SELECT COUNT(*) as c FROM customers ${where} AND status = 'connected_not_interested'`).get(...params) as any).c;
  const todayNoAnswer = (db.prepare(`SELECT COUNT(*) as c FROM customers ${where} AND status = 'no_answer'`).get(...params) as any).c;
  const todayInvalid = (db.prepare(`SELECT COUNT(*) as c FROM customers ${where} AND status = 'invalid_number'`).get(...params) as any).c;
  const todayRejected = (db.prepare(`SELECT COUNT(*) as c FROM customers ${where} AND status = 'rejected'`).get(...params) as any).c;

  return res.json({ todayCalls, todayInterested, todayNotInterested, todayNoAnswer, todayInvalid, todayRejected });
});

// GET /api/customers/follow-up-stats — 跟进状态统计
router.get('/follow-up-stats', authMiddleware, (req: AuthenticatedRequest, res) => {
  const { where, params } = getRoleFilter(req);
  const prefix = where ? where + ' AND' : 'WHERE';

  const pending = (db.prepare(`SELECT COUNT(*) as c FROM customers ${prefix} followUpStatus = 'pending'`).get(...params) as any).c;
  const following = (db.prepare(`SELECT COUNT(*) as c FROM customers ${prefix} followUpStatus = 'following'`).get(...params) as any).c;
  const seeded = (db.prepare(`SELECT COUNT(*) as c FROM customers ${prefix} followUpStatus = 'seeded'`).get(...params) as any).c;
  const deal = (db.prepare(`SELECT COUNT(*) as c FROM customers ${prefix} followUpStatus = 'deal'`).get(...params) as any).c;
  const lost = (db.prepare(`SELECT COUNT(*) as c FROM customers ${prefix} followUpStatus = 'lost'`).get(...params) as any).c;

  return res.json({ pending, following, seeded, deal, lost });
});

// GET /api/customers/response-time-stats — 响应时间统计
router.get('/response-time-stats', authMiddleware, requireRole('admin'), (_req, res) => {
  // 电销响应时间 = callTime - createdAt
  const telesalesRows = db.prepare(
    `SELECT telesalesName, createdAt, callTime FROM customers
     WHERE callTime IS NOT NULL AND telesalesName IS NOT NULL`
  ).all() as any[];

  const telesalesByPersonMap: Record<string, { total: number; count: number }> = {};
  let telesalesTotal = 0;
  let telesalesCount = 0;

  for (const r of telesalesRows) {
    const mins = diffMinutes(r.createdAt, r.callTime);
    if (mins >= 0) {
      telesalesTotal += mins;
      telesalesCount++;
      if (!telesalesByPersonMap[r.telesalesName]) {
        telesalesByPersonMap[r.telesalesName] = { total: 0, count: 0 };
      }
      telesalesByPersonMap[r.telesalesName].total += mins;
      telesalesByPersonMap[r.telesalesName].count++;
    }
  }

  // 导购响应时间 = 第一条跟进记录.createdAt - assignedAt
  const guideRows = db.prepare(
    `SELECT c.assignedTo, c.assignedAt, c.id,
       (SELECT createdAt FROM customer_follow_ups WHERE customerId = c.id ORDER BY createdAt ASC LIMIT 1) as firstFollowUp
     FROM customers c
     WHERE c.assignedTo IS NOT NULL AND c.assignedAt IS NOT NULL`
  ).all() as any[];

  const guideByPersonMap: Record<string, { total: number; count: number }> = {};
  let guideTotal = 0;
  let guideCount = 0;

  for (const r of guideRows) {
    if (r.firstFollowUp) {
      const mins = diffMinutes(r.assignedAt, r.firstFollowUp);
      if (mins >= 0) {
        guideTotal += mins;
        guideCount++;
        if (!guideByPersonMap[r.assignedTo]) {
          guideByPersonMap[r.assignedTo] = { total: 0, count: 0 };
        }
        guideByPersonMap[r.assignedTo].total += mins;
        guideByPersonMap[r.assignedTo].count++;
      }
    }
  }

  const telesalesByPerson = Object.entries(telesalesByPersonMap).map(([name, v]) => ({
    name,
    avgMinutes: Math.round(v.total / v.count),
    count: v.count,
  }));
  const guideByPerson = Object.entries(guideByPersonMap).map(([name, v]) => ({
    name,
    avgMinutes: Math.round(v.total / v.count),
    count: v.count,
  }));

  return res.json({
    telesalesAvgMinutes: telesalesCount > 0 ? Math.round(telesalesTotal / telesalesCount) : 0,
    guideAvgMinutes: guideCount > 0 ? Math.round(guideTotal / guideCount) : 0,
    telesalesByPerson,
    guideByPerson,
  });
});

// GET /api/customers/guide-performance-stats — 导购绩效
router.get('/guide-performance-stats', authMiddleware, requireRole('admin'), (_req, res) => {
  const guides = db.prepare(
    "SELECT DISTINCT assignedTo FROM customers WHERE assignedTo IS NOT NULL ORDER BY assignedTo"
  ).all() as any[];

  const result = guides.map((g) => {
    const guideName = g.assignedTo;
    const customerCount = (db.prepare("SELECT COUNT(*) as c FROM customers WHERE assignedTo = ?").get(guideName) as any).c;
    const dealCount = (db.prepare("SELECT COUNT(*) as c FROM customers WHERE assignedTo = ? AND followUpStatus = 'deal'").get(guideName) as any).c;
    const totalDealAmountRow = db.prepare("SELECT COALESCE(SUM(dealAmount), 0) as s FROM customers WHERE assignedTo = ? AND followUpStatus = 'deal'").get(guideName) as any;
    const totalDealAmount = Number(totalDealAmountRow.s);

    // 响应时间
    const guideRows = db.prepare(
      `SELECT c.assignedAt, c.id,
         (SELECT createdAt FROM customer_follow_ups WHERE customerId = c.id ORDER BY createdAt ASC LIMIT 1) as firstFollowUp
       FROM customers c WHERE c.assignedTo = ? AND c.assignedAt IS NOT NULL`
    ).all(guideName) as any[];

    let respTotal = 0;
    let respCount = 0;
    for (const r of guideRows) {
      if (r.firstFollowUp) {
        const mins = diffMinutes(r.assignedAt, r.firstFollowUp);
        if (mins >= 0) {
          respTotal += mins;
          respCount++;
        }
      }
    }

    return {
      guideName,
      customerCount,
      avgResponseMinutes: respCount > 0 ? Math.round(respTotal / respCount) : 0,
      dealCount,
      dealRate: customerCount > 0 ? Number((dealCount / customerCount).toFixed(4)) : 0,
      totalDealAmount,
      avgDealAmount: dealCount > 0 ? Math.round(totalDealAmount / dealCount) : 0,
    };
  });

  // 按成交率降序排列
  result.sort((a, b) => b.dealRate - a.dealRate);

  return res.json(result);
});

// GET /api/customers/channel-stats — 渠道统计
router.get('/channel-stats', authMiddleware, requireRole('admin'), (_req, res) => {
  const rows = db.prepare(
    "SELECT source, COUNT(*) as count FROM customers WHERE source IS NOT NULL GROUP BY source ORDER BY count DESC"
  ).all() as any[];

  const total = rows.reduce((a, r) => a + r.count, 0);
  const result = rows.map((r) => ({
    source: r.source,
    count: r.count,
    percentage: total > 0 ? Number(((r.count / total) * 100).toFixed(1)) : 0,
  }));

  return res.json(result);
});

// GET /api/customers/channel-stats/by-store — 门店渠道统计
router.get('/channel-stats/by-store', authMiddleware, requireRole('admin'), (_req, res) => {
  const rows = db.prepare(
    `SELECT s.name as storeName, c.source, COUNT(*) as count
     FROM customers c
     LEFT JOIN user_accounts ua ON ua.name = c.assignedTo AND ua.role = 'guide'
     LEFT JOIN stores s ON s.id = ua.storeId
     WHERE c.source IS NOT NULL
     GROUP BY s.name, c.source`
  ).all() as any[];

  // 收集所有渠道名
  const channelSet = new Set<string>();
  const storeMap: Record<string, Record<string, number>> = {};

  for (const r of rows) {
    const storeName = r.storeName || '未分配门店';
    const source = r.source;
    channelSet.add(source);
    if (!storeMap[storeName]) storeMap[storeName] = {};
    storeMap[storeName][source] = (storeMap[storeName][source] || 0) + r.count;
  }

  const channels = Array.from(channelSet).sort();
  const stores = Object.entries(storeMap).map(([storeName, channelCounts]) => {
    const total = Object.values(channelCounts).reduce((a, b) => a + b, 0);
    return { storeName, total, channelCounts };
  });

  return res.json({ channels, stores });
});

// GET /api/customers/export — 导出 Excel
router.get('/export', authMiddleware, requireRole('admin', 'guide'), (req: AuthenticatedRequest, res) => {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const XLSX = require('xlsx-js-style');

  const { where, params } = getRoleFilter(req);
  const cond = where ? where + " AND status != 'pending'" : "WHERE status != 'pending'";
  const rows = db.prepare(`SELECT * FROM customers ${cond} ORDER BY callTime DESC`).all(...params) as any[];

  const statusLabels: Record<string, string> = {
    pending: '未沟通',
    connected_interested: '已接通-有意向',
    connected_not_interested: '已接通-无意向',
    no_answer: '未接通',
    invalid_number: '空号/停机',
    rejected: '拒接',
  };
  const followUpLabels: Record<string, string> = {
    pending: '待跟进',
    following: '跟进中',
    seeded: '已种草',
    deal: '已成交',
    lost: '已流失',
  };

  const header = [
    '姓名', '电话', '地址', '沟通状态', '沟通备注', '通话时间',
    '分配导购', '分配时间', '跟进状态', '跟进备注', '电销人员', '电销分配时间',
    '成交金额', '流失原因', '来源渠道', '线索提供人', '创建时间'
  ];

  const data: any[][] = [header];
  for (const r of rows) {
    data.push([
      r.name, r.phone, r.address,
      statusLabels[r.status] || r.status,
      r.remark || '',
      r.callTime || '',
      r.assignedTo || '',
      r.assignedAt || '',
      followUpLabels[r.followUpStatus] || r.followUpStatus,
      r.followUpRemark || '',
      r.telesalesName || '',
      r.telesalesAssignedAt || '',
      r.dealAmount !== null ? Number(r.dealAmount) : '',
      r.lostReason || '',
      r.source || '',
      r.leadProviderName || '',
      r.createdAt || '',
    ]);
  }

  const ws = XLSX.utils.aoa_to_sheet(data);

  // 设置表头样式
  const headerStyle = {
    font: { bold: true, color: { rgb: 'FFFFFF' } },
    fill: { fgColor: { rgb: '1A7A4B' } },
    alignment: { horizontal: 'center', vertical: 'center' },
  };
  for (let i = 0; i < header.length; i++) {
    const cellRef = XLSX.utils.encode_cell({ r: 0, c: i });
    if (ws[cellRef]) {
      ws[cellRef].s = headerStyle;
    }
  }

  // 设置列宽
  ws['!cols'] = [
    { wch: 10 }, { wch: 15 }, { wch: 30 }, { wch: 16 }, { wch: 30 }, { wch: 20 },
    { wch: 10 }, { wch: 20 }, { wch: 10 }, { wch: 30 }, { wch: 10 }, { wch: 20 },
    { wch: 12 }, { wch: 20 }, { wch: 12 }, { wch: 12 }, { wch: 20 }
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, '沟通记录');

  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', 'attachment; filename=customers_export.xlsx');
  return res.send(buf);
});

// POST /api/customers/import — 批量导入
router.post('/import', authMiddleware, requireRole('admin'), (req, res) => {
  const { customers } = req.body || {};
  if (!Array.isArray(customers) || customers.length === 0) {
    return res.status(400).json({ message: '无导入数据' });
  }

  const ts = now();
  const insert = db.prepare(
    `INSERT INTO customers (id, name, phone, address, status, remark, callTime, assignedTo, assignedAt,
       followUpRemark, telesalesName, telesalesAssignedAt, followUpStatus, dealAmount, lostReason,
       source, leadProviderName, createdAt, updatedAt)
     VALUES (?, ?, ?, ?, 'pending', '', NULL, NULL, NULL, '', NULL, NULL, 'pending', NULL, NULL, NULL, NULL, ?, ?)`
  );

  let inserted = 0;
  const insertMany = db.transaction((items: any[]) => {
    for (const c of items) {
      if (!c.name || !c.phone || !c.address) continue;
      insert.run(uuid(), c.name, c.phone, c.address, ts, ts);
      inserted++;
    }
  });
  insertMany(customers);

  return res.json({ success: true, imported: inserted });
});

// POST /api/customers/reset-records — 重置沟通记录
router.post('/reset-records', authMiddleware, requireRole('admin'), (_req, res) => {
  const ts = now();
  db.prepare(
    `UPDATE customers SET status = 'pending', remark = '', callTime = NULL,
     telesalesName = NULL, telesalesAssignedAt = NULL, updatedAt = ?`
  ).run(ts);
  return res.json({ success: true });
});

// DELETE /api/customers — 清空所有客户
router.delete('/', authMiddleware, requireRole('admin'), (_req, res) => {
  db.prepare('DELETE FROM customer_follow_ups').run();
  db.prepare('DELETE FROM customers').run();
  return res.json({ success: true });
});

// ============ 批量分配 ============

// POST /api/customers/batch-assign-telesales — 批量分配电销
router.post('/batch-assign-telesales', authMiddleware, requireRole('admin'), (req, res) => {
  const { ids, telesalesName, batchCount } = req.body || {};
  if (!Array.isArray(ids) || ids.length === 0 || !telesalesName) {
    return res.status(400).json({ message: '参数无效' });
  }
  const count = Math.min(batchCount || ids.length, ids.length);
  const targetIds = ids.slice(0, count);
  const ts = now();

  const stmt = db.prepare(
    `UPDATE customers SET telesalesName = ?, telesalesAssignedAt = ?, updatedAt = ? WHERE id = ?`
  );
  const run = db.transaction(() => {
    for (const id of targetIds) {
      stmt.run(telesalesName, ts, ts, id);
    }
  });
  run();

  return res.json({ success: true, assigned: targetIds.length });
});

// POST /api/customers/batch-assign-guide — 批量分配导购
router.post('/batch-assign-guide', authMiddleware, requireRole('admin'), (req, res) => {
  const { ids, guideName, batchCount } = req.body || {};
  if (!Array.isArray(ids) || ids.length === 0 || !guideName) {
    return res.status(400).json({ message: '参数无效' });
  }
  const count = Math.min(batchCount || ids.length, ids.length);
  const targetIds = ids.slice(0, count);
  const ts = now();

  const stmt = db.prepare(
    `UPDATE customers SET assignedTo = ?, assignedAt = ?, updatedAt = ? WHERE id = ?`
  );
  const run = db.transaction(() => {
    for (const id of targetIds) {
      stmt.run(guideName, ts, ts, id);
    }
  });
  run();

  return res.json({ success: true, assigned: targetIds.length });
});

// POST /api/customers/batch-set-source — 批量设置客户来源
router.post('/batch-set-source', authMiddleware, requireRole('admin'), (req, res) => {
  const { ids, source } = req.body || {};
  if (!Array.isArray(ids) || ids.length === 0 || !source) {
    return res.status(400).json({ message: '参数无效' });
  }
  const ts = now();
  const stmt = db.prepare(
    `UPDATE customers SET source = ?, updatedAt = ? WHERE id = ?`
  );
  const run = db.transaction(() => {
    for (const id of ids) {
      stmt.run(source, ts, id);
    }
  });
  run();

  return res.json({ success: true, updated: ids.length });
});

// ============ 智能分配算法 ============

// 获取导购的成交率统计
function getGuideStats(guideName: string): { totalCount: number; dealCount: number; dealRate: number } {
  const totalCount = (db.prepare("SELECT COUNT(*) as c FROM customers WHERE assignedTo = ?").get(guideName) as any).c;
  const dealCount = (db.prepare("SELECT COUNT(*) as c FROM customers WHERE assignedTo = ? AND followUpStatus = 'deal'").get(guideName) as any).c;
  return {
    totalCount,
    dealCount,
    dealRate: totalCount > 0 ? dealCount / totalCount : 0,
  };
}

// 加权分配算法
function weightedDistribute(
  n: number,
  guides: Array<{ name: string; storeName: string; dealRate: number; totalCount: number }>,
  usePerformance: boolean
): Array<{ guideName: string; storeName: string; count: number }> {
  if (guides.length === 0 || n === 0) return [];

  const hasAnyHistory = guides.some((g) => g.totalCount > 0);
  const weights = guides.map((g) => {
    if (!usePerformance) return 1; // 平均分配
    if (!hasAnyHistory) return 1; // 无历史数据，平均分配
    if (g.totalCount > 0) return g.dealRate; // 有历史，用成交率
    return 0.1; // 无历史但有其他导购有历史，给小权重
  });

  const totalWeight = weights.reduce((a, b) => a + b, 0);
  if (totalWeight === 0) {
    // 全部权重为0，平均分配
    const baseCount = Math.floor(n / guides.length);
    const remainder = n - baseCount * guides.length;
    return guides.map((g, i) => ({
      guideName: g.name,
      storeName: g.storeName,
      count: baseCount + (i < remainder ? 1 : 0),
    }));
  }

  // 计算精确分配数和小数部分
  const results = guides.map((g, i) => {
    const exact = (n * weights[i]) / totalWeight;
    const base = Math.floor(exact);
    const frac = exact - base;
    return { guideName: g.name, storeName: g.storeName, count: base, frac };
  });

  // 分配余数（按小数部分降序）
  let assigned = results.reduce((a, r) => a + r.count, 0);
  const sorted = [...results].sort((a, b) => b.frac - a.frac);
  let idx = 0;
  while (assigned < n) {
    sorted[idx % sorted.length].count++;
    assigned++;
    idx++;
  }

  return results.map((r) => ({ guideName: r.guideName, storeName: r.storeName, count: r.count }));
}

// 获取门店下的 active 导购
function getStoreGuides(storeId: string): Array<{ name: string; storeName: string; dealRate: number; totalCount: number }> {
  const guides = db.prepare(
    "SELECT name FROM user_accounts WHERE role = 'guide' AND active = 1 AND storeId = ?"
  ).all(storeId) as any[];

  return guides.map((g) => {
    const stats = getGuideStats(g.name);
    return {
      name: g.name,
      storeName: '',
      dealRate: stats.dealRate,
      totalCount: stats.totalCount,
    };
  });
}

// 智能分配核心逻辑
function doAutoAssign(
  ids: string[],
  mode: 'auto' | 'average' | 'performance'
): {
  assigned: Array<{ guideName: string; storeName: string; count: number }>;
  unrecognized: Array<{ id: string; name: string; address: string }>;
  filtered: number;
  totalProcessed: number;
} {
  const totalProcessed = ids.length;

  // 1. 查询客户并过滤 connected_interested
  const customers = db.prepare(
    `SELECT id, name, address, status FROM customers WHERE id IN (${ids.map(() => '?').join(',')})`
  ).all(...ids) as any[];

  const interested = customers.filter((c) => c.status === 'connected_interested');
  const filtered = customers.length - interested.length;

  if (interested.length === 0) {
    return { assigned: [], unrecognized: [], filtered, totalProcessed };
  }

  const ts = now();
  const unrecognized: Array<{ id: string; name: string; address: string }> = [];
  const assignmentMap: Record<string, { guideName: string; storeName: string; customerIds: string[] }> = {};

  if (mode === 'performance') {
    // 业绩分配：全局按成交率加权，不按区县分组
    const allGuides = db.prepare(
      "SELECT name, storeId FROM user_accounts WHERE role = 'guide' AND active = 1"
    ).all() as any[];

    if (allGuides.length === 0) {
      for (const c of interested) {
        unrecognized.push({ id: c.id, name: c.name, address: c.address });
      }
      return { assigned: [], unrecognized, filtered, totalProcessed };
    }

    const guidesWithStats = allGuides.map((g) => {
      const stats = getGuideStats(g.name);
      const store = g.storeId ? db.prepare('SELECT name FROM stores WHERE id = ?').get(g.storeId) as any : null;
      return {
        name: g.name,
        storeName: store ? store.name : '未绑定门店',
        dealRate: stats.dealRate,
        totalCount: stats.totalCount,
      };
    });

    const distribution = weightedDistribute(interested.length, guidesWithStats, true);

    // 按分配结果更新客户
    let customerIdx = 0;
    const assignedResult: Array<{ guideName: string; storeName: string; count: number }> = [];
    for (const d of distribution) {
      if (d.count > 0) {
        const targetIds = interested.slice(customerIdx, customerIdx + d.count).map((c) => c.id);
        customerIdx += d.count;
        const stmt = db.prepare(
          `UPDATE customers SET assignedTo = ?, assignedAt = ?, updatedAt = ? WHERE id = ?`
        );
        for (const id of targetIds) {
          stmt.run(d.guideName, ts, ts, id);
        }
        assignedResult.push({ guideName: d.guideName, storeName: d.storeName, count: d.count });
      }
    }

    return { assigned: assignedResult, unrecognized: [], filtered, totalProcessed };
  }

  // auto / average: 按区县分组
  const districtGroups: Record<string, any[]> = {};
  for (const c of interested) {
    const district = matchDistrict(c.address);
    if (!district) {
      unrecognized.push({ id: c.id, name: c.name, address: c.address });
      continue;
    }
    if (!districtGroups[district]) districtGroups[district] = [];
    districtGroups[district].push(c);
  }

  for (const [district, groupCustomers] of Object.entries(districtGroups)) {
    // 查找区县对应的门店
    const mapping = db.prepare(
      'SELECT storeId FROM district_store_mappings WHERE district = ?'
    ).get(district) as any;

    if (!mapping) {
      for (const c of groupCustomers) {
        unrecognized.push({ id: c.id, name: c.name, address: c.address });
      }
      continue;
    }

    const store = db.prepare('SELECT name FROM stores WHERE id = ?').get(mapping.storeId) as any;
    const storeName = store ? store.name : '未知门店';

    // 查找门店下的 active 导购
    const guides = getStoreGuides(mapping.storeId);
    if (guides.length === 0) {
      for (const c of groupCustomers) {
        unrecognized.push({ id: c.id, name: c.name, address: c.address });
      }
      continue;
    }

    // 为导购设置 storeName
    guides.forEach((g) => (g.storeName = storeName));

    const usePerformance = mode === 'auto';
    const distribution = weightedDistribute(groupCustomers.length, guides, usePerformance);

    // 分配客户
    let customerIdx = 0;
    for (const d of distribution) {
      if (d.count > 0) {
        const targetIds = groupCustomers.slice(customerIdx, customerIdx + d.count).map((c) => c.id);
        customerIdx += d.count;

        const stmt = db.prepare(
          `UPDATE customers SET assignedTo = ?, assignedAt = ?, updatedAt = ? WHERE id = ?`
        );
        for (const id of targetIds) {
          stmt.run(d.guideName, ts, ts, id);
        }

        // 汇总到 assignmentMap
        if (!assignmentMap[d.guideName]) {
          assignmentMap[d.guideName] = { guideName: d.guideName, storeName: d.storeName, customerIds: [] };
        }
        assignmentMap[d.guideName].customerIds.push(...targetIds);
      }
    }
  }

  const assigned = Object.values(assignmentMap).map((a) => ({
    guideName: a.guideName,
    storeName: a.storeName,
    count: a.customerIds.length,
  }));

  return { assigned, unrecognized, filtered, totalProcessed };
}

// POST /api/customers/auto-assign — 智能分配
router.post('/auto-assign', authMiddleware, requireRole('admin'), (req, res) => {
  const { ids } = req.body || {};
  if (!Array.isArray(ids) || ids.length === 0) {
    return res.status(400).json({ message: '请选择客户' });
  }
  const result = doAutoAssign(ids, 'auto');
  return res.json(result);
});

// POST /api/customers/average-assign — 平均分配
router.post('/average-assign', authMiddleware, requireRole('admin'), (req, res) => {
  const { ids } = req.body || {};
  if (!Array.isArray(ids) || ids.length === 0) {
    return res.status(400).json({ message: '请选择客户' });
  }
  const result = doAutoAssign(ids, 'average');
  return res.json(result);
});

// POST /api/customers/performance-assign — 业绩分配
router.post('/performance-assign', authMiddleware, requireRole('admin'), (req, res) => {
  const { ids } = req.body || {};
  if (!Array.isArray(ids) || ids.length === 0) {
    return res.status(400).json({ message: '请选择客户' });
  }
  const result = doAutoAssign(ids, 'performance');
  return res.json(result);
});

// ============ 列表查询 ============

// GET /api/customers — 客户列表（分页+多维筛选）
router.get('/', authMiddleware, (req: AuthenticatedRequest, res) => {
  const { page, pageSize } = parsePagination(req.query);
  const { where, params } = buildCustomerFilter(req);

  const total = (db.prepare(`SELECT COUNT(*) as c FROM customers ${where}`).get(...params) as any).c;
  const offset = (page - 1) * pageSize;
  const rows = db
    .prepare(`SELECT *, (SELECT COUNT(*) FROM quotations WHERE quotations.customerId = customers.id) AS quotationCount FROM customers ${where} ORDER BY createdAt DESC LIMIT ? OFFSET ?`)
    .all(...params, pageSize, offset) as any[];

  const items = rows.map(formatCustomer);
  return res.json({ items, ...paginate(total, page, pageSize) });
});

// ============ :id 相关路由 ============

// PATCH /api/customers/:id/call-result — 提交通话结果
router.patch('/:id/call-result', authMiddleware, requireRole('telesales', 'admin'), (req, res) => {
  const { status, remark } = req.body || {};
  const validStatuses = ['pending', 'connected_interested', 'connected_not_interested', 'no_answer', 'invalid_number', 'rejected'];
  if (!validStatuses.includes(status)) {
    return res.status(400).json({ message: '无效的沟通状态' });
  }

  const customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(req.params.id) as any;
  if (!customer) return res.status(404).json({ message: '客户不存在' });

  const ts = now();
  db.prepare(
    `UPDATE customers SET status = ?, remark = ?, callTime = ?, updatedAt = ? WHERE id = ?`
  ).run(status, remark || '', ts, ts, req.params.id);

  const updated = db.prepare('SELECT * FROM customers WHERE id = ?').get(req.params.id) as any;
  return res.json(formatCustomer(updated));
});

// PATCH /api/customers/:id/assign-guide — 分配导购（空字符串=取消分配）
router.patch('/:id/assign-guide', authMiddleware, requireRole('admin'), (req, res) => {
  const { guideName } = req.body || {};

  const customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(req.params.id) as any;
  if (!customer) return res.status(404).json({ message: '客户不存在' });

  const ts = now();
  // guideName 为空字符串时取消分配
  db.prepare(
    `UPDATE customers SET assignedTo = ?, assignedAt = ?, updatedAt = ? WHERE id = ?`
  ).run(guideName || null, guideName || null, ts, req.params.id);

  const updated = db.prepare('SELECT * FROM customers WHERE id = ?').get(req.params.id) as any;
  return res.json(formatCustomer(updated));
});

// PATCH /api/customers/:id/assign-telesales — 分配电销（空字符串=取消分配）
router.patch('/:id/assign-telesales', authMiddleware, requireRole('admin'), (req, res) => {
  const { telesalesName } = req.body || {};

  const customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(req.params.id) as any;
  if (!customer) return res.status(404).json({ message: '客户不存在' });

  const ts = now();
  // telesalesName 为空字符串时取消分配
  db.prepare(
    `UPDATE customers SET telesalesName = ?, telesalesAssignedAt = ?, updatedAt = ? WHERE id = ?`
  ).run(telesalesName || null, telesalesName || null, ts, req.params.id);

  const updated = db.prepare('SELECT * FROM customers WHERE id = ?').get(req.params.id) as any;
  return res.json(formatCustomer(updated));
});

// PATCH /api/customers/:id/deal-status — 更新成交状态
router.patch('/:id/deal-status', authMiddleware, requireRole('guide', 'admin'), (req: AuthenticatedRequest, res) => {
  const { followUpStatus, dealAmount, lostReason } = req.body || {};
  const validStatuses = ['pending', 'following', 'seeded', 'deal', 'lost'];
  if (!validStatuses.includes(followUpStatus)) {
    return res.status(400).json({ message: '无效的跟进状态' });
  }

  const customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(req.params.id) as any;
  if (!customer) return res.status(404).json({ message: '客户不存在' });

  // 成交/流失状态保护：已成交(deal)或已流失(lost)的客户状态仅管理员可修改，
  // guide 角色无权改动（admin 可自由修改，包括从 deal 改回 following）。
  if (customer && (customer.followUpStatus === 'deal' || customer.followUpStatus === 'lost') && req.user!.role === 'guide') {
    return res.status(403).json({ message: '已成交/已流失的客户状态仅管理员可修改' });
  }

  const ts = now();
  if (followUpStatus === 'deal') {
    // 若客户已有 status='deal' 的报价单，说明成交已通过报价单计入，
    // 此处不重复计入：仅更新客户状态与成交时间，保留报价单同步的成交金额。
    const hasDealQuotation = !!(db
      .prepare("SELECT id FROM quotations WHERE customerId = ? AND status = 'deal' LIMIT 1")
      .get(req.params.id) as any);

    if (hasDealQuotation) {
      db.prepare(
        `UPDATE customers SET followUpStatus = 'deal', dealDate = COALESCE(dealDate, ?), updatedAt = ? WHERE id = ?`
      ).run(ts, ts, req.params.id);
    } else {
      db.prepare(
        `UPDATE customers SET followUpStatus = 'deal', dealAmount = ?, lostReason = NULL, dealDate = COALESCE(dealDate, ?), updatedAt = ? WHERE id = ?`
      ).run(dealAmount || 0, ts, ts, req.params.id);
    }
  } else if (followUpStatus === 'lost') {
    db.prepare(
      `UPDATE customers SET followUpStatus = 'lost', lostReason = ?, dealAmount = NULL, updatedAt = ? WHERE id = ?`
    ).run(lostReason || '', ts, req.params.id);
  } else {
    db.prepare(
      `UPDATE customers SET followUpStatus = ?, updatedAt = ? WHERE id = ?`
    ).run(followUpStatus, ts, req.params.id);
  }

  const updated = db.prepare('SELECT * FROM customers WHERE id = ?').get(req.params.id) as any;
  return res.json(formatCustomer(updated));
});

// PATCH /api/customers/:id/remark — 更新跟进备注
router.patch('/:id/remark', authMiddleware, requireRole('guide', 'admin'), (req, res) => {
  const { followUpRemark } = req.body || {};
  const customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(req.params.id) as any;
  if (!customer) return res.status(404).json({ message: '客户不存在' });

  const ts = now();
  db.prepare(
    `UPDATE customers SET followUpRemark = ?, updatedAt = ? WHERE id = ?`
  ).run(followUpRemark || '', ts, req.params.id);

  const updated = db.prepare('SELECT * FROM customers WHERE id = ?').get(req.params.id) as any;
  return res.json(formatCustomer(updated));
});

// GET /api/customers/:id/follow-ups — 获取跟进记录（含跟进导购姓名）
router.get('/:id/follow-ups', authMiddleware, requireRole('guide', 'admin', 'telesales'), (req, res) => {
  const rows = db.prepare(
    `SELECT f.*, COALESCE(f.guideName, c.assignedTo) AS guideName
     FROM customer_follow_ups f
     LEFT JOIN customers c ON c.id = f.customerId
     WHERE f.customerId = ? ORDER BY f.createdAt ASC`
  ).all(req.params.id) as any[];

  const items = rows.map((r) => ({
    ...r,
    attachments: safeParseJSON(r.attachments, []),
  }));

  return res.json(items);
});

// GET /api/customers/:id/quotations — 获取客户的报价记录
router.get('/:id/quotations', authMiddleware, requireRole('guide', 'admin', 'telesales'), (req, res) => {
  const customer = db.prepare('SELECT id FROM customers WHERE id = ?').get(req.params.id) as any;
  if (!customer) return res.status(404).json({ message: '客户不存在' });

  const rows = db.prepare(
    `SELECT id, quotationNo, customerName, customerPhone, guideName, status,
       totalListPrice, totalDealPrice, discount, subsidyRate, subsidyAmount, finalPrice,
       createdAt, updatedAt
     FROM quotations WHERE customerId = ? ORDER BY createdAt DESC`
  ).all(req.params.id) as any[];

  return res.json(rows);
});

// POST /api/customers/:id/follow-ups — 创建跟进记录（记录跟进导购姓名）
router.post('/:id/follow-ups', authMiddleware, requireRole('guide', 'admin'), (req: AuthenticatedRequest, res) => {
  const { content, attachments } = req.body || {};
  if (!content || !content.trim()) {
    return res.status(400).json({ message: '跟进内容不能为空' });
  }

  const customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(req.params.id) as any;
  if (!customer) return res.status(404).json({ message: '客户不存在' });

  const id = uuid();
  const ts = now();
  const attachmentsJson = JSON.stringify(attachments || []);
  // 记录当前跟进导购姓名（用于后续导购移交时追溯）
  const guideName = req.user!.name;

  db.prepare(
    `INSERT INTO customer_follow_ups (id, customerId, content, attachments, guideName, createdAt, updatedAt)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(id, req.params.id, content.trim(), attachmentsJson, guideName, ts, ts);

  // 若 followUpStatus=pending 则自动更新为 following
  if (customer.followUpStatus === 'pending') {
    db.prepare(
      `UPDATE customers SET followUpStatus = 'following', updatedAt = ? WHERE id = ?`
    ).run(ts, req.params.id);
  }

  const row = db.prepare('SELECT * FROM customer_follow_ups WHERE id = ?').get(id) as any;
  return res.status(201).json({
    ...row,
    attachments: safeParseJSON(row.attachments, []),
  });
});

export default router;
