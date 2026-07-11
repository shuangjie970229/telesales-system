import { Router } from 'express';
import db from '../db';
import { AuthenticatedRequest } from '../types';
import { authMiddleware, requireRole } from '../middleware/auth';
import { uuid, now, parsePagination, paginate, diffMinutes } from '../utils/helpers';
import { apiCache, clearApiCache } from '../utils/apiCache';

const router = Router();

// 格式化门店行：确保数值字段类型正确
function formatStore(row: any): any {
  if (!row) return row;
  return {
    ...row,
    staffCount: Number(row.staffCount) || 0,
    maxDiscount: row.maxDiscount !== null && row.maxDiscount !== undefined ? Number(row.maxDiscount) : 0,
  };
}

// GET /api/stores/stats — 全部门店统计
router.get('/stats', authMiddleware, requireRole('admin'), (_req, res) => {
  const totalStores = (db.prepare('SELECT COUNT(*) as c FROM stores').get() as any).c;
  const totalEmployees = (db.prepare('SELECT COALESCE(SUM(staffCount), 0) as s FROM stores').get() as any).s;
  const totalCustomers = (db.prepare('SELECT COUNT(*) as c FROM customers').get() as any).c;
  const totalDealAmountRow = db.prepare("SELECT COALESCE(SUM(dealAmount), 0) as s FROM customers WHERE followUpStatus = 'deal'").get() as any;

  return res.json({
    totalStores,
    totalEmployees,
    totalCustomers,
    totalDealAmount: Number(totalDealAmountRow.s),
  });
});

// GET /api/stores/all — 全部门店（无分页）
router.get('/all', authMiddleware, (_req, res) => {
  const rows = db.prepare('SELECT * FROM stores ORDER BY createdAt ASC').all() as any[];
  return res.json(rows.map(formatStore));
});

// GET /api/stores — 门店列表（分页+搜索）- 缓存 30 秒（门店列表不常变）
router.get('/', authMiddleware, requireRole('admin'), apiCache(30), (req, res) => {
  const { page, pageSize } = parsePagination(req.query);
  const keyword = (req.query.keyword as string || '').trim();

  let where = '';
  const params: any[] = [];
  if (keyword) {
    where = 'WHERE name LIKE ? OR address LIKE ? OR manager LIKE ?';
    params.push(`%${keyword}%`, `%${keyword}%`, `%${keyword}%`);
  }

  const total = (db.prepare(`SELECT COUNT(*) as c FROM stores ${where}`).get(...params) as any).c;
  const offset = (page - 1) * pageSize;
  const rows = db.prepare(`SELECT * FROM stores ${where} ORDER BY createdAt ASC LIMIT ? OFFSET ?`).all(...params, pageSize, offset) as any[];

  return res.json({ items: rows.map(formatStore), ...paginate(total, page, pageSize) });
});

// GET /api/stores/:id — 门店详情
router.get('/:id', authMiddleware, requireRole('admin'), (req, res) => {
  const store = db.prepare('SELECT * FROM stores WHERE id = ?').get(req.params.id) as any;
  if (!store) return res.status(404).json({ message: '门店不存在' });
  return res.json(formatStore(store));
});

// GET /api/stores/:id/stats — 单门店统计
router.get('/:id/stats', authMiddleware, requireRole('admin'), (req, res) => {
  const store = db.prepare('SELECT * FROM stores WHERE id = ?').get(req.params.id) as any;
  if (!store) return res.status(404).json({ message: '门店不存在' });

  // 门店下的账号
  const accounts = db.prepare('SELECT name, role FROM user_accounts WHERE storeId = ? AND active = 1').all(req.params.id) as any[];
  const telesalesCount = accounts.filter((a) => a.role === 'telesales').length;
  const guideCount = accounts.filter((a) => a.role === 'guide').length;
  const employeeCount = accounts.length;

  // 门店下的客户（通过导购关联）
  const guideNames = accounts.filter((a) => a.role === 'guide').map((a) => a.name);
  let customerCount = 0;
  let dealCount = 0;
  let totalDealAmount = 0;

  if (guideNames.length > 0) {
    const placeholders = guideNames.map(() => '?').join(',');
    customerCount = (db.prepare(`SELECT COUNT(*) as c FROM customers WHERE assignedTo IN (${placeholders})`).get(...guideNames) as any).c;
    dealCount = (db.prepare(`SELECT COUNT(*) as c FROM customers WHERE assignedTo IN (${placeholders}) AND followUpStatus = 'deal'`).get(...guideNames) as any).c;
    const dealRow = db.prepare(`SELECT COALESCE(SUM(dealAmount), 0) as s FROM customers WHERE assignedTo IN (${placeholders}) AND followUpStatus = 'deal'`).get(...guideNames) as any;
    totalDealAmount = Number(dealRow.s);
  }

  // 平均响应时间
  let avgResponseMinutes = 0;
  if (guideNames.length > 0) {
    const guideRows = db.prepare(
      `SELECT c.assignedAt, c.id,
         (SELECT createdAt FROM customer_follow_ups WHERE customerId = c.id ORDER BY createdAt ASC LIMIT 1) as firstFollowUp
       FROM customers c WHERE c.assignedTo IN (${guideNames.map(() => '?').join(',')}) AND c.assignedAt IS NOT NULL`
    ).all(...guideNames) as any[];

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
    avgResponseMinutes = respCount > 0 ? Math.round(respTotal / respCount) : 0;
  }

  return res.json({
    storeId: store.id,
    storeName: store.name,
    employeeCount,
    telesalesCount,
    guideCount,
    customerCount,
    dealCount,
    dealRate: customerCount > 0 ? Number((dealCount / customerCount).toFixed(4)) : 0,
    totalDealAmount,
    avgResponseMinutes,
  });
});

// POST /api/stores — 创建门店
router.post('/', authMiddleware, requireRole('admin'), (req, res) => {
  const { name, address, phone, manager, openingDate, staffCount, maxDiscount } = req.body || {};
  if (!name || !address) {
    return res.status(400).json({ message: '门店名称和地址必填' });
  }

  const id = uuid();
  const ts = now();
  db.prepare(
    `INSERT INTO stores (id, name, address, phone, manager, openingDate, staffCount, maxDiscount, createdAt, updatedAt)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(id, name, address, phone || null, manager || null, openingDate || null, staffCount || 0, maxDiscount !== undefined ? Number(maxDiscount) : 0, ts, ts);

  const store = db.prepare('SELECT * FROM stores WHERE id = ?').get(id) as any;
  clearApiCache('/api/stores');
  return res.status(201).json(formatStore(store));
});

// PATCH /api/stores/:id — 更新门店
router.patch('/:id', authMiddleware, requireRole('admin'), (req, res) => {
  const store = db.prepare('SELECT * FROM stores WHERE id = ?').get(req.params.id) as any;
  if (!store) return res.status(404).json({ message: '门店不存在' });

  const { name, address, phone, manager, openingDate, staffCount, maxDiscount } = req.body || {};
  const updates: string[] = [];
  const params: any[] = [];

  if (name !== undefined) { updates.push('name = ?'); params.push(name); }
  if (address !== undefined) { updates.push('address = ?'); params.push(address); }
  if (phone !== undefined) { updates.push('phone = ?'); params.push(phone); }
  if (manager !== undefined) { updates.push('manager = ?'); params.push(manager); }
  if (openingDate !== undefined) { updates.push('openingDate = ?'); params.push(openingDate); }
  if (staffCount !== undefined) { updates.push('staffCount = ?'); params.push(staffCount); }
  if (maxDiscount !== undefined) { updates.push('maxDiscount = ?'); params.push(Number(maxDiscount)); }

  if (updates.length === 0) return res.json(formatStore(store));

  updates.push('updatedAt = ?'); params.push(now());
  params.push(req.params.id);

  db.prepare(`UPDATE stores SET ${updates.join(', ')} WHERE id = ?`).run(...params);

  const updated = db.prepare('SELECT * FROM stores WHERE id = ?').get(req.params.id) as any;
  clearApiCache('/api/stores');
  return res.json(formatStore(updated));
});

// DELETE /api/stores/:id — 删除门店（有关联账号禁止）
router.delete('/:id', authMiddleware, requireRole('admin'), (req, res) => {
  const store = db.prepare('SELECT * FROM stores WHERE id = ?').get(req.params.id) as any;
  if (!store) return res.status(404).json({ message: '门店不存在' });

  const accountCount = (db.prepare('SELECT COUNT(*) as c FROM user_accounts WHERE storeId = ?').get(req.params.id) as any).c;
  if (accountCount > 0) {
    return res.status(400).json({ message: '请先移除该门店下的账号' });
  }

  // 删除关联的区县映射
  db.prepare('DELETE FROM district_store_mappings WHERE storeId = ?').run(req.params.id);
  db.prepare('DELETE FROM stores WHERE id = ?').run(req.params.id);

  clearApiCache('/api/stores');
  return res.json({ success: true });
});

export default router;
