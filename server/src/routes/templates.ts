import { Router } from 'express';
import db from '../db';
import { AuthenticatedRequest } from '../types';
import { authMiddleware, requireRole } from '../middleware/auth';
import { uuid, now } from '../utils/helpers';
import { apiCache, clearApiCache } from '../utils/apiCache';

const router = Router();

// ============ 默认模板定义 ============
// tier: basic(基础) / vip / black_gold
const DEFAULT_TEMPLATES = [
  { code: 'minimal', name: '极简模板', description: '简洁清爽的报价单模板', tier: 'basic', isPremium: 0, sortOrder: 1 },
  { code: 'business', name: '商务模板', description: '专业商务风格报价单模板', tier: 'basic', isPremium: 0, sortOrder: 2 },
  { code: 'premium', name: '高级模板', description: '精致高级感报价单模板', tier: 'basic', isPremium: 0, sortOrder: 3 },
  { code: 'warm_white', name: '暖白模板', description: '温暖柔和的暖白色调模板', tier: 'vip', isPremium: 1, sortOrder: 4 },
  { code: 'classic_brown', name: '经典棕模板', description: '经典棕色质感模板', tier: 'vip', isPremium: 1, sortOrder: 5 },
  { code: 'black_gold', name: '黑金模板', description: '奢华黑金尊享模板', tier: 'black_gold', isPremium: 1, sortOrder: 6 },
];

// 初始化默认模板（幂等：仅在表为空时插入）
function ensureDefaultTemplates() {
  const count = (db.prepare('SELECT COUNT(*) as c FROM quotation_templates').get() as any).c;
  if (count > 0) return;

  const ts = now();
  const insert = db.prepare(
    `INSERT INTO quotation_templates (id, code, name, description, tier, isPremium, sortOrder, active, createdAt, updatedAt)
     VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`
  );
  for (const t of DEFAULT_TEMPLATES) {
    insert.run(uuid(), t.code, t.name, t.description, t.tier, t.isPremium, t.sortOrder, ts, ts);
  }
  console.log(`[Seed] 已初始化 ${DEFAULT_TEMPLATES.length} 个默认报价单模板`);
}

// 模块加载时确保默认模板存在
try {
  ensureDefaultTemplates();
} catch (e) {
  console.warn('[Seed] 默认模板初始化失败:', e);
}

// 格式化模板行
function formatTemplate(row: any): any {
  if (!row) return row;
  return {
    ...row,
    isPremium: Number(row.isPremium) === 1,
    active: Number(row.active) === 1,
    sortOrder: Number(row.sortOrder) || 0,
  };
}

// ============ 模板列表 ============

// GET /api/templates — 获取所有模板列表（公开，返回所有 active 模板）- 缓存 60 秒
router.get('/', apiCache(60), (_req, res) => {
  const rows = db
    .prepare('SELECT * FROM quotation_templates WHERE active = 1 ORDER BY sortOrder ASC')
    .all() as any[];
  return res.json(rows.map(formatTemplate));
});

// GET /api/templates/available — 获取当前用户可用的模板（基础模板 + 被授权的模板）
router.get('/available', authMiddleware, (req: AuthenticatedRequest, res) => {
  const user = req.user!;

  // 基础模板（basic tier）所有用户可用
  // 加上被授权的模板：targetType='user' AND targetId=userId，或 targetType='store' AND targetId=user.storeId
  const storeId = user.storeId || '';
  const rows = db
    .prepare(
      `SELECT DISTINCT t.* FROM quotation_templates t
       WHERE t.active = 1 AND (
         t.tier = 'basic'
         OR EXISTS (
           SELECT 1 FROM template_permissions p
           WHERE p.templateCode = t.code
             AND ((p.targetType = 'user' AND p.targetId = ?)
               OR (p.targetType = 'store' AND p.targetId = ?))
         )
       )
       ORDER BY t.sortOrder ASC`
    )
    .all(user.id, storeId) as any[];

  return res.json(rows.map(formatTemplate));
});

// ============ 模板权限管理 ============

// GET /api/templates/permissions — 获取所有权限分配列表（admin only）
router.get('/permissions', authMiddleware, requireRole('admin'), (_req, res) => {
  const rows = db
    .prepare(
      `SELECT p.*, t.name as templateName
       FROM template_permissions p
       LEFT JOIN quotation_templates t ON t.code = p.templateCode
       ORDER BY p.createdAt DESC`
    )
    .all() as any[];
  return res.json(rows);
});

// POST /api/templates/permissions — 分配模板权限（admin only）
router.post('/permissions', authMiddleware, requireRole('admin'), (req: AuthenticatedRequest, res) => {
  const { templateCode, targetType, targetId, targetName } = req.body || {};
  if (!templateCode || !targetType || !targetId) {
    return res.status(400).json({ message: '模板代码、目标类型和目标ID必填' });
  }
  if (!['user', 'store'].includes(targetType)) {
    return res.status(400).json({ message: '目标类型必须是 user 或 store' });
  }

  // 校验模板存在
  const template = db.prepare('SELECT code FROM quotation_templates WHERE code = ?').get(templateCode) as any;
  if (!template) {
    return res.status(400).json({ message: '模板不存在' });
  }

  // 避免重复授权
  const existing = db
    .prepare(
      `SELECT id FROM template_permissions WHERE templateCode = ? AND targetType = ? AND targetId = ?`
    )
    .get(templateCode, targetType, targetId) as any;
  if (existing) {
    return res.status(400).json({ message: '该权限已存在' });
  }

  const id = uuid();
  const ts = now();
  db.prepare(
    `INSERT INTO template_permissions (id, templateCode, targetType, targetId, targetName, grantedBy, createdAt)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(id, templateCode, targetType, targetId, targetName || null, req.user!.name, ts);

  const perm = db
    .prepare(
      `SELECT p.*, t.name as templateName FROM template_permissions p
       LEFT JOIN quotation_templates t ON t.code = p.templateCode
       WHERE p.id = ?`
    )
    .get(id) as any;
  clearApiCache('/api/templates');
  return res.status(201).json(perm);
});

// DELETE /api/templates/permissions/:id — 撤销模板权限（admin only）
router.delete('/permissions/:id', authMiddleware, requireRole('admin'), (req, res) => {
  const perm = db.prepare('SELECT id FROM template_permissions WHERE id = ?').get(req.params.id) as any;
  if (!perm) return res.status(404).json({ message: '权限记录不存在' });

  db.prepare('DELETE FROM template_permissions WHERE id = ?').run(req.params.id);
  clearApiCache('/api/templates');
  return res.json({ success: true });
});

export default router;
