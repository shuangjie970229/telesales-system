import { Router } from 'express';
import db from '../db';
import { AuthenticatedRequest } from '../types';
import { authMiddleware, requireRole } from '../middleware/auth';
import { uuid, now, safeParseJSON } from '../utils/helpers';
import { apiCache, clearApiCache } from '../utils/apiCache';

const router = Router();

// ============ 辅助函数 ============

// 格式化分类行（解析 JSON 字段）
function formatCategory(row: any): any {
  return {
    ...row,
    customFields: safeParseJSON(row.customFields, []),
  };
}

// ============ 列表查询 ============

// GET /api/product-categories — 获取所有分类（含自定义字段）- 缓存 60 秒（分类很少变）
router.get('/', authMiddleware, apiCache(60), (_req, res) => {
  const rows = db.prepare(
    'SELECT * FROM product_categories ORDER BY sortOrder ASC, createdAt ASC'
  ).all() as any[];
  const categories = rows.map((row) => formatCategory(row));
  return res.json(categories);
});

// ============ 创建 ============

// POST /api/product-categories — 创建分类（admin only）
router.post('/', authMiddleware, requireRole('admin'), (req: AuthenticatedRequest, res) => {
  const { name, icon, sortOrder, customFields } = req.body || {};

  if (!name || !name.trim()) {
    return res.status(400).json({ message: '分类名称必填' });
  }

  // 检查名称是否已存在
  const existing = db.prepare('SELECT id FROM product_categories WHERE name = ?').get(name.trim()) as any;
  if (existing) {
    return res.status(400).json({ message: '分类名称已存在' });
  }

  const id = uuid();
  const ts = now();

  db.prepare(
    `INSERT INTO product_categories (id, name, icon, sortOrder, customFields, createdAt, updatedAt)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    name.trim(),
    icon || null,
    sortOrder !== undefined ? Number(sortOrder) : 0,
    JSON.stringify(customFields || []),
    ts,
    ts
  );

  const category = db.prepare('SELECT * FROM product_categories WHERE id = ?').get(id) as any;
  clearApiCache('/api/product-categories');
  return res.status(201).json(formatCategory(category));
});

// ============ 更新 ============

// PATCH /api/product-categories/:id — 更新分类（admin only）
router.patch('/:id', authMiddleware, requireRole('admin'), (req: AuthenticatedRequest, res) => {
  const category = db.prepare('SELECT * FROM product_categories WHERE id = ?').get(req.params.id) as any;
  if (!category) return res.status(404).json({ message: '分类不存在' });

  const { name, icon, sortOrder, customFields } = req.body || {};

  // 检查名称唯一性（如果更新了 name）
  if (name !== undefined && name.trim() !== category.name) {
    const existing = db.prepare('SELECT id FROM product_categories WHERE name = ? AND id != ?')
      .get(name.trim(), req.params.id) as any;
    if (existing) {
      return res.status(400).json({ message: '分类名称已存在' });
    }
  }

  const updates: string[] = [];
  const params: any[] = [];

  if (name !== undefined) { updates.push('name = ?'); params.push(name.trim()); }
  if (icon !== undefined) { updates.push('icon = ?'); params.push(icon || null); }
  if (sortOrder !== undefined) { updates.push('sortOrder = ?'); params.push(Number(sortOrder)); }
  if (customFields !== undefined) { updates.push('customFields = ?'); params.push(JSON.stringify(customFields)); }

  if (updates.length === 0) {
    return res.json(formatCategory(category));
  }

  updates.push('updatedAt = ?');
  params.push(now());
  params.push(req.params.id);

  db.prepare(`UPDATE product_categories SET ${updates.join(', ')} WHERE id = ?`).run(...params);

  const updated = db.prepare('SELECT * FROM product_categories WHERE id = ?').get(req.params.id) as any;
  clearApiCache('/api/product-categories');
  return res.json(formatCategory(updated));
});

// ============ 删除 ============

// DELETE /api/product-categories/:id — 删除分类（admin only）
router.delete('/:id', authMiddleware, requireRole('admin'), (req: AuthenticatedRequest, res) => {
  const category = db.prepare('SELECT * FROM product_categories WHERE id = ?').get(req.params.id) as any;
  if (!category) return res.status(404).json({ message: '分类不存在' });

  // 检查是否有产品使用此分类
  const productCount = (db.prepare('SELECT COUNT(*) as c FROM products WHERE category = ?').get(category.name) as any).c;
  if (productCount > 0) {
    return res.status(400).json({ message: `该分类下还有 ${productCount} 个产品，无法删除` });
  }

  db.prepare('DELETE FROM product_categories WHERE id = ?').run(req.params.id);
  clearApiCache('/api/product-categories');
  return res.json({ success: true });
});

export default router;
