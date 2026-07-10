import { Router } from 'express';
import db from '../db';
import { AuthenticatedRequest } from '../types';
import { authMiddleware, requireRole } from '../middleware/auth';
import { uuid, now, parsePagination, paginate, safeParseJSON, toBool } from '../utils/helpers';

const router = Router();

// ============ 辅助函数 ============

// 根据角色过滤价格字段
function filterPricesByRole(row: any, role: string): any {
  if (role === 'admin') {
    return row;
  }
  if (role === 'guide') {
    const { costPrice, ...rest } = row;
    return rest;
  }
  // telesales / traffic / others: only listPrice
  const { costPrice, guidePrice, ...rest } = row;
  return rest;
}

// 格式化产品行（解析 JSON 字段）
function formatProduct(row: any): any {
  return {
    ...row,
    active: toBool(row.active),
    subsidyEligible: toBool(row.subsidyEligible),
    images: safeParseJSON(row.images, []),
    installImages: safeParseJSON(row.installImages, []),
    customFields: safeParseJSON(row.customFields, {}),
  };
}

// 构建筛选条件
function buildProductFilter(query: any): { where: string; params: any[] } {
  const conditions: string[] = [];
  const params: any[] = [];

  // 品类筛选
  if (query.category) {
    conditions.push('category = ?');
    params.push(query.category);
  }

  // 关键词（型号/描述）
  if (query.keyword) {
    conditions.push('(model LIKE ? OR description LIKE ? OR spec LIKE ?)');
    params.push(`%${query.keyword}%`, `%${query.keyword}%`, `%${query.keyword}%`);
  }

  // 上架状态
  if (query.active !== undefined && query.active !== '') {
    conditions.push('active = ?');
    params.push(toBool(query.active) ? 1 : 0);
  }

  const where = conditions.length > 0 ? 'WHERE ' + conditions.join(' AND ') : '';
  return { where, params };
}

// ============ 静态路由（必须在 /:id 之前定义） ============

// GET /api/products/categories/list — 获取品类列表（从 product_categories 表）
router.get('/categories/list', authMiddleware, (_req, res) => {
  const rows = db.prepare(
    'SELECT id, name, icon, sortOrder, customFields FROM product_categories ORDER BY sortOrder ASC, createdAt ASC'
  ).all() as any[];
  const categories = rows.map((r) => ({
    id: r.id,
    name: r.name,
    icon: r.icon,
    sortOrder: r.sortOrder,
    customFields: safeParseJSON(r.customFields, []),
  }));
  return res.json(categories);
});

// ============ 列表查询 ============

// GET /api/products — 产品列表（分页+筛选，含分类信息）
router.get('/', authMiddleware, (req: AuthenticatedRequest, res) => {
  const { page, pageSize } = parsePagination(req.query);
  const { where, params } = buildProductFilter(req.query);
  const user = req.user!;

  const total = (db.prepare(`SELECT COUNT(*) as c FROM products ${where}`).get(...params) as any).c;
  const offset = (page - 1) * pageSize;
  const rows = db
    .prepare(
      `SELECT p.*, pc.icon as categoryIcon
       FROM products p
       LEFT JOIN product_categories pc ON pc.name = p.category
       ${where}
       ORDER BY p.sortOrder ASC, p.createdAt DESC
       LIMIT ? OFFSET ?`
    )
    .all(...params, pageSize, offset) as any[];

  const items = rows.map((row) => {
    const formatted = formatProduct(row);
    return filterPricesByRole(formatted, user.role);
  });

  return res.json({ items, ...paginate(total, page, pageSize) });
});

// ============ 单条查询 ============

// GET /api/products/:id — 产品详情（含分类信息）
router.get('/:id', authMiddleware, (req: AuthenticatedRequest, res) => {
  const product = db.prepare(
    `SELECT p.*, pc.icon as categoryIcon
     FROM products p
     LEFT JOIN product_categories pc ON pc.name = p.category
     WHERE p.id = ?`
  ).get(req.params.id) as any;
  if (!product) return res.status(404).json({ message: '产品不存在' });

  const formatted = formatProduct(product);
  const result = filterPricesByRole(formatted, req.user!.role);
  return res.json(result);
});

// ============ 创建 ============

// POST /api/products — 创建产品（admin only）
router.post('/', authMiddleware, requireRole('admin'), (req: AuthenticatedRequest, res) => {
  const {
    model, category, brand, spec, description,
    listPrice, guidePrice, costPrice,
    mainImage, images, installImages, customFields,
    active, sortOrder, subsidyEligible,
  } = req.body || {};

  if (!model || !category) {
    return res.status(400).json({ message: '型号和品类必填' });
  }

  // 验证分类存在
  const categoryExists = db.prepare('SELECT id FROM product_categories WHERE name = ?').get(category) as any;
  if (!categoryExists) {
    return res.status(400).json({ message: '品类不存在，请先创建分类' });
  }

  const id = uuid();
  const ts = now();

  db.prepare(
    `INSERT INTO products (id, model, category, brand, spec, description,
       listPrice, guidePrice, costPrice, mainImage, images, installImages,
       customFields, subsidyEligible, active, sortOrder, createdAt, updatedAt)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    model,
    category,
    brand || '西门子',
    spec || '',
    description || '',
    Number(listPrice) || 0,
    Number(guidePrice) || 0,
    Number(costPrice) || 0,
    mainImage || null,
    JSON.stringify(images || []),
    JSON.stringify(installImages || []),
    JSON.stringify(customFields || {}),
    subsidyEligible !== undefined ? (toBool(subsidyEligible) ? 1 : 0) : 0,
    active !== undefined ? (toBool(active) ? 1 : 0) : 1,
    sortOrder !== undefined ? Number(sortOrder) : 0,
    ts,
    ts
  );

  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(id) as any;
  return res.status(201).json(formatProduct(product));
});

// ============ 更新 ============

// PATCH /api/products/:id — 更新产品（admin only）
router.patch('/:id', authMiddleware, requireRole('admin'), (req: AuthenticatedRequest, res) => {
  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id) as any;
  if (!product) return res.status(404).json({ message: '产品不存在' });

  const {
    model, category, brand, spec, description,
    listPrice, guidePrice, costPrice,
    mainImage, images, installImages, customFields,
    active, sortOrder, subsidyEligible,
  } = req.body || {};

  // 如果更新了分类，验证分类存在
  if (category !== undefined) {
    const categoryExists = db.prepare('SELECT id FROM product_categories WHERE name = ?').get(category) as any;
    if (!categoryExists) {
      return res.status(400).json({ message: '品类不存在，请先创建分类' });
    }
  }

  const updates: string[] = [];
  const params: any[] = [];

  if (model !== undefined) { updates.push('model = ?'); params.push(model); }
  if (category !== undefined) { updates.push('category = ?'); params.push(category); }
  if (brand !== undefined) { updates.push('brand = ?'); params.push(brand); }
  if (spec !== undefined) { updates.push('spec = ?'); params.push(spec); }
  if (description !== undefined) { updates.push('description = ?'); params.push(description); }
  if (mainImage !== undefined) { updates.push('mainImage = ?'); params.push(mainImage || null); }
  if (images !== undefined) { updates.push('images = ?'); params.push(JSON.stringify(images)); }
  if (installImages !== undefined) { updates.push('installImages = ?'); params.push(JSON.stringify(installImages)); }
  if (customFields !== undefined) { updates.push('customFields = ?'); params.push(JSON.stringify(customFields)); }
  if (subsidyEligible !== undefined) { updates.push('subsidyEligible = ?'); params.push(toBool(subsidyEligible) ? 1 : 0); }
  if (active !== undefined) { updates.push('active = ?'); params.push(toBool(active) ? 1 : 0); }
  if (sortOrder !== undefined) { updates.push('sortOrder = ?'); params.push(Number(sortOrder)); }

  // 价格字段变更记录
  const priceFields: Array<{ field: string; value: number | undefined }> = [
    { field: 'listPrice', value: listPrice },
    { field: 'guidePrice', value: guidePrice },
    { field: 'costPrice', value: costPrice },
  ];

  const priceHistoryEntries: Array<{ field: string; oldValue: number; newValue: number }> = [];

  for (const pf of priceFields) {
    if (pf.value !== undefined) {
      const newValue = Number(pf.value);
      const oldValue = Number(product[pf.field]);
      if (newValue !== oldValue) {
        updates.push(`${pf.field} = ?`);
        params.push(newValue);
        priceHistoryEntries.push({ field: pf.field, oldValue, newValue });
      }
    }
  }

  if (updates.length === 0) {
    return res.json(formatProduct(product));
  }

  updates.push('updatedAt = ?');
  params.push(now());
  params.push(req.params.id);

  const run = db.transaction(() => {
    db.prepare(`UPDATE products SET ${updates.join(', ')} WHERE id = ?`).run(...params);

    // 记录价格历史
    const ts = now();
    const operatorName = req.user!.name;
    const insertHistory = db.prepare(
      `INSERT INTO product_price_history (id, productId, field, oldValue, newValue, operatorName, createdAt)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );
    for (const entry of priceHistoryEntries) {
      insertHistory.run(
        uuid(), req.params.id, entry.field, entry.oldValue, entry.newValue, operatorName, ts
      );
    }
  });
  run();

  const updated = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id) as any;
  return res.json(formatProduct(updated));
});

// ============ 删除（软删除） ============

// DELETE /api/products/:id — 删除产品（admin only，软删除 active=0）
router.delete('/:id', authMiddleware, requireRole('admin'), (req, res) => {
  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id) as any;
  if (!product) return res.status(404).json({ message: '产品不存在' });

  const ts = now();
  db.prepare('UPDATE products SET active = 0, updatedAt = ? WHERE id = ?').run(ts, req.params.id);
  return res.json({ success: true });
});

export default router;
