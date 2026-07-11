import { Router } from 'express';
import crypto from 'crypto';
import db from '../db';
import { AuthenticatedRequest } from '../types';
import { authMiddleware, requireRole } from '../middleware/auth';
import {
  uuid,
  now,
  addDays,
  hashPassword,
  comparePassword,
  parsePagination,
  paginate,
  toBool,
  sanitizeAccount,
  cacheSession,
  clearCachedSession,
} from '../utils/helpers';

const router = Router();

// ============ 公开路由（不需要认证） ============

// POST /api/accounts/verify-login — 验证登录
router.post('/verify-login', async (req, res) => {
  const { name, phone, password } = req.body || {};

  if (!name || !phone) {
    return res.json({ success: false, message: '请输入姓名和电话' });
  }

  const account = db
    .prepare('SELECT * FROM user_accounts WHERE name = ? AND phone = ? AND active = 1')
    .get(name, phone) as any;

  if (!account) {
    return res.json({ success: false, message: '账号不存在或已被禁用' });
  }

  // 账号有密码
  if (account.password) {
    if (!password) {
      return res.json({ success: false, message: 'NEED_PASSWORD' });
    }
    const ok = await comparePassword(password, account.password);
    if (!ok) {
      return res.json({ success: false, message: '密码错误' });
    }
  }

  // 生成 token，写入 sessions 表
  const token = crypto.randomUUID();
  const createdAt = now();
  const expiresAt = addDays(new Date(), 7).toISOString();

  db.prepare(
    `INSERT INTO sessions (token, accountId, createdAt, expiresAt) VALUES (?, ?, ?, ?)`
  ).run(token, account.id, createdAt, expiresAt);

  // 登录成功后缓存 session
  cacheSession(token, sanitizeAccount(account));

  return res.json({
    success: true,
    role: account.role,
    account: sanitizeAccount(account),
    token,
  });
});

// GET /api/accounts/session/current — 获取当前会话
router.get('/session/current', (req: AuthenticatedRequest, res) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ authenticated: false });
  }
  const token = authHeader.slice(7);

  const row = db
    .prepare(
      `SELECT ua.*, s.expiresAt FROM sessions s
       JOIN user_accounts ua ON ua.id = s.accountId
       WHERE s.token = ?`
    )
    .get(token) as any;

  if (!row) {
    return res.status(401).json({ authenticated: false });
  }

  // 检查过期
  if (new Date(row.expiresAt).getTime() < Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    return res.status(401).json({ authenticated: false });
  }

  if (!toBool(row.active)) {
    return res.status(401).json({ authenticated: false });
  }

  return res.json({
    role: row.role,
    isDeveloper: false,
    account: sanitizeAccount(row),
    platformUserId: row.id,
  });
});

// POST /api/accounts/session/logout — 退出登录
router.post('/session/logout', (req, res) => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7);
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    clearCachedSession(token);
  }
  return res.json({ success: true });
});

// ============ 以下路由需要认证 ============

// GET /api/accounts/quota — 获取配额
router.get('/quota', authMiddleware, requireRole('admin'), (_req, res) => {
  const count = (db.prepare('SELECT COUNT(*) as c FROM user_accounts').get() as any).c;
  return res.json({ current: count, limit: 50 });
});

// GET /api/accounts — 账号列表（分页+搜索）
router.get('/', authMiddleware, requireRole('admin'), (req, res) => {
  const { page, pageSize } = parsePagination(req.query);
  const keyword = (req.query.keyword as string || '').trim();

  let where = '';
  const params: any[] = [];
  if (keyword) {
    where = 'WHERE name LIKE ? OR phone LIKE ?';
    params.push(`%${keyword}%`, `%${keyword}%`);
  }

  const total = (db.prepare(`SELECT COUNT(*) as c FROM user_accounts ${where}`).get(...params) as any).c;
  const offset = (page - 1) * pageSize;
  const rows = db
    .prepare(`SELECT * FROM user_accounts ${where} ORDER BY createdAt ASC LIMIT ? OFFSET ?`)
    .all(...params, pageSize, offset) as any[];

  // 关联门店名
  const storeIds = [...new Set(rows.map((r) => r.storeId).filter(Boolean))];
  const storeMap: Record<string, string> = {};
  if (storeIds.length > 0) {
    const placeholders = storeIds.map(() => '?').join(',');
    const stores = db.prepare(`SELECT id, name FROM stores WHERE id IN (${placeholders})`).all(...storeIds) as any[];
    for (const s of stores) storeMap[s.id] = s.name;
  }

  const items = rows.map((r) => ({
    ...sanitizeAccount(r),
    storeName: r.storeId ? storeMap[r.storeId] || null : null,
  }));

  return res.json({ items, ...paginate(total, page, pageSize) });
});

// GET /api/accounts/:id — 账号详情
router.get('/:id', authMiddleware, requireRole('admin'), (req, res) => {
  const account = db.prepare('SELECT * FROM user_accounts WHERE id = ?').get(req.params.id) as any;
  if (!account) return res.status(404).json({ message: '账号不存在' });

  let storeName = null;
  if (account.storeId) {
    const store = db.prepare('SELECT name FROM stores WHERE id = ?').get(account.storeId) as any;
    storeName = store ? store.name : null;
  }
  return res.json({ ...sanitizeAccount(account), storeName });
});

// POST /api/accounts — 创建账号
router.post('/', authMiddleware, requireRole('admin'), async (req, res) => {
  const { name, phone, role, storeId, password, active } = req.body || {};

  if (!name || !phone) {
    return res.status(400).json({ message: '姓名和电话必填' });
  }
  if (!['telesales', 'guide', 'admin', 'traffic'].includes(role)) {
    return res.status(400).json({ message: '角色无效' });
  }

  const count = (db.prepare('SELECT COUNT(*) as c FROM user_accounts').get() as any).c;
  if (count >= 50) {
    return res.status(400).json({ message: '账号数量已达上限 50' });
  }

  // 检查 name + phone 唯一
  const existing = db.prepare('SELECT id FROM user_accounts WHERE name = ? AND phone = ?').get(name, phone);
  if (existing) {
    return res.status(400).json({ message: '该姓名和电话已存在' });
  }

  const id = uuid();
  const ts = now();
  const pwdHash = password ? await hashPassword(password) : null;

  db.prepare(
    `INSERT INTO user_accounts (id, name, phone, role, platformUserId, active, storeId, password, createdAt, updatedAt)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(id, name, phone, role, null, active === false ? 0 : 1, storeId || null, pwdHash, ts, ts);

  const account = db.prepare('SELECT * FROM user_accounts WHERE id = ?').get(id) as any;
  return res.status(201).json(sanitizeAccount(account));
});

// PATCH /api/accounts/:id — 更新账号
router.patch('/:id', authMiddleware, requireRole('admin'), async (req, res) => {
  const { name, phone, role, storeId, password, active, clearPassword } = req.body || {};
  const account = db.prepare('SELECT * FROM user_accounts WHERE id = ?').get(req.params.id) as any;
  if (!account) return res.status(404).json({ message: '账号不存在' });

  const updates: string[] = [];
  const params: any[] = [];

  if (name !== undefined) { updates.push('name = ?'); params.push(name); }
  if (phone !== undefined) { updates.push('phone = ?'); params.push(phone); }
  if (role !== undefined) {
    if (!['telesales', 'guide', 'admin', 'traffic'].includes(role)) {
      return res.status(400).json({ message: '角色无效' });
    }
    updates.push('role = ?'); params.push(role);
  }
  if (storeId !== undefined) { updates.push('storeId = ?'); params.push(storeId || null); }
  if (active !== undefined) { updates.push('active = ?'); params.push(active ? 1 : 0); }

  // 密码处理
  if (clearPassword) {
    updates.push('password = ?'); params.push(null);
  } else if (password) {
    const hashed = await hashPassword(password);
    updates.push('password = ?'); params.push(hashed);
  }

  updates.push('updatedAt = ?'); params.push(now());
  params.push(account.id);

  db.prepare(`UPDATE user_accounts SET ${updates.join(', ')} WHERE id = ?`).run(...params);

  // 如果禁用账号，释放客户
  if (active === false) {
    releaseAccountCustomers(account.name, account.role);
  }

  const updated = db.prepare('SELECT * FROM user_accounts WHERE id = ?').get(account.id) as any;
  return res.json(sanitizeAccount(updated));
});

// DELETE /api/accounts/:id — 删除账号（释放客户）
router.delete('/:id', authMiddleware, requireRole('admin'), (req, res) => {
  const account = db.prepare('SELECT * FROM user_accounts WHERE id = ?').get(req.params.id) as any;
  if (!account) return res.status(404).json({ message: '账号不存在' });

  // 释放该账号名下的 pending/following 客户
  releaseAccountCustomers(account.name, account.role);

  // 删除该账号的所有会话
  db.prepare('DELETE FROM sessions WHERE accountId = ?').run(account.id);

  // 删除账号
  db.prepare('DELETE FROM user_accounts WHERE id = ?').run(account.id);

  return res.json({ success: true });
});

// ============ 辅助函数 ============

// 账号释放逻辑（PRD 8.4）：禁用或删除账号时，将其名下 followUpStatus 为 pending/following 的客户的 assignedTo 和 telesalesName 置 null
function releaseAccountCustomers(accountName: string, role: string) {
  const ts = now();
  if (role === 'guide') {
    // 释放 assignedTo
    db.prepare(
      `UPDATE customers SET assignedTo = NULL, updatedAt = ?
       WHERE assignedTo = ? AND followUpStatus IN ('pending', 'following')`
    ).run(ts, accountName);
  }
  if (role === 'telesales') {
    // 释放 telesalesName
    db.prepare(
      `UPDATE customers SET telesalesName = NULL, telesalesAssignedAt = NULL, updatedAt = ?
       WHERE telesalesName = ? AND followUpStatus IN ('pending', 'following')`
    ).run(ts, accountName);
  }
  // admin / traffic 不持有客户，无需释放
}

export default router;
