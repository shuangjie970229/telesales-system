import { Router } from 'express';
import db from '../db';
import { authMiddleware, requireRole } from '../middleware/auth';
import { uuid, now } from '../utils/helpers';
import { apiCache, clearApiCache } from '../utils/apiCache';

const router = Router();

// GET /api/district-assignments — 映射列表 - 缓存 60 秒
router.get('/', authMiddleware, requireRole('admin'), apiCache(60), (_req, res) => {
  const rows = db.prepare(
    `SELECT d.id, d.district, d.storeId, s.name as storeName, d.createdAt, d.updatedAt
     FROM district_store_mappings d
     LEFT JOIN stores s ON s.id = d.storeId
     ORDER BY d.createdAt ASC`
  ).all() as any[];

  return res.json(rows);
});

// POST /api/district-assignments — 新增映射
router.post('/', authMiddleware, requireRole('admin'), (req, res) => {
  const { district, storeId } = req.body || {};
  if (!district || !storeId) {
    return res.status(400).json({ message: '行政区和门店必填' });
  }

  // 唯一性校验：一个行政区只能映射到一家门店。
  // - 若该 (district, storeId) 组合已存在 → 重复映射
  // - 若 district 已映射到其他 storeId → 拒绝（需先删除原映射）
  // - 多个不同的 district 可以各自映射到同一家 storeId（允许）
  const existing = db.prepare('SELECT id, storeId FROM district_store_mappings WHERE district = ?').get(district) as any;
  if (existing) {
    if (existing.storeId === storeId) {
      return res.status(400).json({ message: '该行政区与门店的映射已存在' });
    }
    return res.status(400).json({ message: '该行政区已映射到其他门店，请先删除原映射' });
  }

  const store = db.prepare('SELECT id FROM stores WHERE id = ?').get(storeId);
  if (!store) {
    return res.status(400).json({ message: '门店不存在' });
  }

  const id = uuid();
  const ts = now();
  db.prepare(
    `INSERT INTO district_store_mappings (id, district, storeId, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?)`
  ).run(id, district, storeId, ts, ts);

  const row = db.prepare(
    `SELECT d.id, d.district, d.storeId, s.name as storeName, d.createdAt, d.updatedAt
     FROM district_store_mappings d LEFT JOIN stores s ON s.id = d.storeId WHERE d.id = ?`
  ).get(id) as any;

  clearApiCache('/api/district-assignments');
  return res.status(201).json(row);
});

// DELETE /api/district-assignments/:id — 删除映射
router.delete('/:id', authMiddleware, requireRole('admin'), (req, res) => {
  const mapping = db.prepare('SELECT id FROM district_store_mappings WHERE id = ?').get(req.params.id);
  if (!mapping) return res.status(404).json({ message: '映射不存在' });

  db.prepare('DELETE FROM district_store_mappings WHERE id = ?').run(req.params.id);
  clearApiCache('/api/district-assignments');
  return res.json({ success: true });
});

export default router;
