import { Router } from 'express';
import db from '../db';
import { AuthenticatedRequest } from '../types';
import { authMiddleware, requireRole } from '../middleware/auth';
import { uuid, now, parsePagination, paginate, safeParseJSON } from '../utils/helpers';

const router = Router();

// GET /api/leads/distinct — 获取去重的提供者和导购列表（用于筛选下拉）
router.get('/distinct', authMiddleware, requireRole('traffic', 'admin'), (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  // traffic 只能看自己的
  const providerCond = user.role === 'traffic' ? 'WHERE providerName = ?' : '';
  const providerParams = user.role === 'traffic' ? [user.name] : [];

  const providers = db.prepare(
    `SELECT DISTINCT providerName FROM leads ${providerCond} AND providerName IS NOT NULL ORDER BY providerName`
      .replace('AND', user.role === 'traffic' ? 'AND' : 'WHERE')
  ).all(...(user.role === 'traffic' ? [] : [])) as any[];

  // 更简单的写法
  let providerList: string[] = [];
  if (user.role === 'traffic') {
    providerList = [user.name];
  } else {
    const rows = db.prepare("SELECT DISTINCT providerName FROM leads WHERE providerName IS NOT NULL ORDER BY providerName").all() as any[];
    providerList = rows.map((r) => r.providerName);
  }

  const guideRows = db.prepare("SELECT DISTINCT assignedTo FROM leads WHERE assignedTo IS NOT NULL ORDER BY assignedTo").all() as any[];
  const guideList = guideRows.map((r) => r.assignedTo);

  return res.json({ providers: providerList, guides: guideList });
});

// GET /api/leads — 线索列表（分页+筛选，含转化客户的跟进状态）
router.get('/', authMiddleware, requireRole('traffic', 'admin'), (req: AuthenticatedRequest, res) => {
  const { page, pageSize } = parsePagination(req.query);
  const user = req.user!;

  const conditions: string[] = [];
  const params: any[] = [];

  // traffic 只能看自己的线索
  if (user.role === 'traffic') {
    conditions.push('l.providerName = ?');
    params.push(user.name);
  }

  // 筛选
  if (req.query.channelId) {
    conditions.push('l.channelId = ?');
    params.push(req.query.channelId);
  }
  if (req.query.status) {
    conditions.push('l.status = ?');
    params.push(req.query.status);
  }
  if (req.query.providerName) {
    conditions.push('l.providerName = ?');
    params.push(req.query.providerName);
  }
  // 按导购筛选（assignedTo）
  if (req.query.assignedTo) {
    conditions.push('l.assignedTo = ?');
    params.push(req.query.assignedTo);
  }
  if (req.query.keyword) {
    conditions.push('(l.name LIKE ? OR l.phone LIKE ? OR l.address LIKE ?)');
    params.push(`%${req.query.keyword}%`, `%${req.query.keyword}%`, `%${req.query.keyword}%`);
  }
  // 时间范围筛选（createdAt）
  if (req.query.dateFrom) {
    conditions.push('l.createdAt >= ?');
    params.push(req.query.dateFrom);
  }
  if (req.query.dateTo) {
    conditions.push('l.createdAt <= ?');
    params.push(req.query.dateTo);
  }
  // 成交/流失筛选（需要 JOIN customers）
  if (req.query.dealStatus) {
    if (req.query.dealStatus === 'deal') {
      conditions.push('c.followUpStatus = ?');
      params.push('deal');
    } else if (req.query.dealStatus === 'lost') {
      conditions.push('c.followUpStatus = ?');
      params.push('lost');
    } else if (req.query.dealStatus === 'active') {
      conditions.push('(c.followUpStatus IS NULL OR c.followUpStatus NOT IN (?, ?))');
      params.push('deal', 'lost');
    }
  }

  const where = conditions.length > 0 ? 'WHERE ' + conditions.join(' AND ') : '';
  const countSql = `SELECT COUNT(*) as c FROM leads l LEFT JOIN customers c ON c.id = l.convertedCustomerId ${where}`;
  const total = (db.prepare(countSql).get(...params) as any).c;
  const offset = (page - 1) * pageSize;
  const dataSql = `SELECT l.*, c.followUpStatus AS customerFollowUpStatus, c.dealAmount, c.lostReason
                   FROM leads l
                   LEFT JOIN customers c ON c.id = l.convertedCustomerId
                   ${where} ORDER BY l.createdAt DESC LIMIT ? OFFSET ?`;
  const rows = db.prepare(dataSql).all(...params, pageSize, offset) as any[];

  return res.json({ items: rows, ...paginate(total, page, pageSize) });
});

// POST /api/leads — 创建线索（providerName = 当前登录用户姓名）
router.post('/', authMiddleware, requireRole('traffic', 'admin'), (req: AuthenticatedRequest, res) => {
  const { name, phone, address, channelId, channelName } = req.body || {};
  if (!name || !phone) {
    return res.status(400).json({ message: '姓名和电话必填' });
  }

  const user = req.user!;
  const id = uuid();
  const ts = now();

  // 如果传了 channelId 但没传 channelName，自动查找
  let finalChannelName = channelName;
  if (channelId && !finalChannelName) {
    const channel = db.prepare('SELECT name FROM lead_channels WHERE id = ?').get(channelId) as any;
    finalChannelName = channel ? channel.name : null;
  }

  db.prepare(
    `INSERT INTO leads (id, name, phone, address, channelId, channelName, providerName, providerAccountId, status, assignedTo, assignedAt, convertedCustomerId, createdAt, updatedAt)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', NULL, NULL, NULL, ?, ?)`
  ).run(id, name, phone, address || null, channelId || null, finalChannelName || null, user.name, user.id, ts, ts);

  const lead = db.prepare('SELECT * FROM leads WHERE id = ?').get(id) as any;
  return res.status(201).json(lead);
});

// PATCH /api/leads/:id — 更新线索（已转化禁止）
router.patch('/:id', authMiddleware, requireRole('traffic', 'admin'), (req: AuthenticatedRequest, res) => {
  const lead = db.prepare('SELECT * FROM leads WHERE id = ?').get(req.params.id) as any;
  if (!lead) return res.status(404).json({ message: '线索不存在' });

  if (lead.status === 'assigned') {
    return res.status(400).json({ message: '已转化的线索禁止更新' });
  }

  // traffic 只能更新自己的线索
  if (req.user!.role === 'traffic' && lead.providerName !== req.user!.name) {
    return res.status(403).json({ message: '无权限' });
  }

  const { name, phone, address, channelId, channelName } = req.body || {};
  const updates: string[] = [];
  const params: any[] = [];

  if (name !== undefined) { updates.push('name = ?'); params.push(name); }
  if (phone !== undefined) { updates.push('phone = ?'); params.push(phone); }
  if (address !== undefined) { updates.push('address = ?'); params.push(address); }
  if (channelId !== undefined) { updates.push('channelId = ?'); params.push(channelId || null); }
  if (channelName !== undefined) { updates.push('channelName = ?'); params.push(channelName || null); }

  if (updates.length === 0) return res.json(lead);

  updates.push('updatedAt = ?'); params.push(now());
  params.push(req.params.id);

  db.prepare(`UPDATE leads SET ${updates.join(', ')} WHERE id = ?`).run(...params);

  const updated = db.prepare('SELECT * FROM leads WHERE id = ?').get(req.params.id) as any;
  return res.json(updated);
});

// DELETE /api/leads/:id — 删除线索（已转化禁止）
router.delete('/:id', authMiddleware, requireRole('traffic', 'admin'), (req: AuthenticatedRequest, res) => {
  const lead = db.prepare('SELECT * FROM leads WHERE id = ?').get(req.params.id) as any;
  if (!lead) return res.status(404).json({ message: '线索不存在' });

  if (lead.status === 'assigned') {
    return res.status(400).json({ message: '已转化的线索禁止删除' });
  }

  // traffic 只能删除自己的线索
  if (req.user!.role === 'traffic' && lead.providerName !== req.user!.name) {
    return res.status(403).json({ message: '无权限' });
  }

  db.prepare('DELETE FROM leads WHERE id = ?').run(req.params.id);
  return res.json({ success: true });
});

// POST /api/leads/:id/convert — 转化为客户
router.post('/:id/convert', authMiddleware, requireRole('traffic', 'admin'), (req: AuthenticatedRequest, res) => {
  const { guideName } = req.body || {};
  if (!guideName) {
    return res.status(400).json({ message: '请选择导购' });
  }

  const lead = db.prepare('SELECT * FROM leads WHERE id = ?').get(req.params.id) as any;
  if (!lead) return res.status(404).json({ message: '线索不存在' });

  if (lead.status === 'assigned') {
    return res.status(400).json({ message: '该线索已转化' });
  }

  // traffic 只能转化自己的线索
  if (req.user!.role === 'traffic' && lead.providerName !== req.user!.name) {
    return res.status(403).json({ message: '无权限' });
  }

  // 验证导购存在且 active
  const guide = db.prepare("SELECT id FROM user_accounts WHERE name = ? AND role = 'guide' AND active = 1").get(guideName) as any;
  if (!guide) {
    return res.status(400).json({ message: '导购不存在或已禁用' });
  }

  const ts = now();
  const customerId = uuid();

  // 创建客户记录
  db.prepare(
    `INSERT INTO customers (id, name, phone, address, status, remark, callTime, assignedTo, assignedAt,
       followUpRemark, telesalesName, telesalesAssignedAt, followUpStatus, dealAmount, lostReason,
       source, leadProviderName, createdAt, updatedAt)
     VALUES (?, ?, ?, ?, 'connected_interested', '', NULL, ?, ?, '', NULL, NULL, 'pending', NULL, NULL, ?, ?, ?, ?)`
  ).run(
    customerId, lead.name, lead.phone, lead.address || '',
    guideName, ts,
    lead.channelName || 'direct', lead.providerName,
    ts, ts
  );

  // 更新线索
  db.prepare(
    `UPDATE leads SET status = 'assigned', assignedTo = ?, assignedAt = ?, convertedCustomerId = ?, updatedAt = ? WHERE id = ?`
  ).run(guideName, ts, customerId, ts, req.params.id);

  const updatedLead = db.prepare('SELECT * FROM leads WHERE id = ?').get(req.params.id) as any;
  return res.json({ success: true, lead: updatedLead, customerId });
});

// GET /api/leads/:id/follow-ups — 查看跟进记录（通过 convertedCustomerId 查）
router.get('/:id/follow-ups', authMiddleware, requireRole('traffic', 'admin'), (req: AuthenticatedRequest, res) => {
  const lead = db.prepare('SELECT * FROM leads WHERE id = ?').get(req.params.id) as any;
  if (!lead) return res.status(404).json({ message: '线索不存在' });

  // traffic 只能看自己的线索
  if (req.user!.role === 'traffic' && lead.providerName !== req.user!.name) {
    return res.status(403).json({ message: '无权限' });
  }

  if (!lead.convertedCustomerId) {
    return res.json({ followUps: [], customer: null });
  }

  const rows = db.prepare(
    `SELECT f.*, COALESCE(f.guideName, c.assignedTo) AS guideName
     FROM customer_follow_ups f
     LEFT JOIN customers c ON c.id = f.customerId
     WHERE f.customerId = ? ORDER BY f.createdAt ASC`
  ).all(lead.convertedCustomerId) as any[];

  const items = rows.map((r) => ({
    ...r,
    attachments: safeParseJSON(r.attachments, []),
  }));

  // 同时返回转化客户的跟进状态（成交/流失）
  const customer = db.prepare(
    'SELECT followUpStatus, dealAmount, lostReason, assignedTo FROM customers WHERE id = ?'
  ).get(lead.convertedCustomerId) as any;

  return res.json({ followUps: items, customer });
});

export default router;
