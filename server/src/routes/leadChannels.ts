import { Router } from 'express';
import db from '../db';
import { authMiddleware, requireRole } from '../middleware/auth';
import { uuid, now } from '../utils/helpers';
import { apiCache, clearApiCache } from '../utils/apiCache';

const router = Router();

// GET /api/lead-channels — 渠道列表 - 缓存 60 秒
router.get('/', authMiddleware, apiCache(60), (_req, res) => {
  const rows = db.prepare('SELECT * FROM lead_channels ORDER BY createdAt ASC').all() as any[];
  return res.json(rows);
});

// POST /api/lead-channels — 创建渠道（名称唯一）
router.post('/', authMiddleware, requireRole('admin', 'traffic'), (req, res) => {
  const { name } = req.body || {};
  if (!name || !name.trim()) {
    return res.status(400).json({ message: '渠道名称必填' });
  }

  const existing = db.prepare('SELECT id FROM lead_channels WHERE name = ?').get(name.trim());
  if (existing) {
    return res.status(400).json({ message: '渠道名称已存在' });
  }

  const id = uuid();
  const ts = now();
  db.prepare(
    `INSERT INTO lead_channels (id, name, createdAt, updatedAt) VALUES (?, ?, ?, ?)`
  ).run(id, name.trim(), ts, ts);

  const channel = db.prepare('SELECT * FROM lead_channels WHERE id = ?').get(id) as any;
  clearApiCache('/api/lead-channels');
  return res.status(201).json(channel);
});

// PATCH /api/lead-channels/:id — 更新渠道
router.patch('/:id', authMiddleware, requireRole('admin'), (req, res) => {
  const channel = db.prepare('SELECT * FROM lead_channels WHERE id = ?').get(req.params.id) as any;
  if (!channel) return res.status(404).json({ message: '渠道不存在' });

  const { name } = req.body || {};
  if (!name || !name.trim()) {
    return res.status(400).json({ message: '渠道名称必填' });
  }

  // 检查名称唯一
  const existing = db.prepare('SELECT id FROM lead_channels WHERE name = ? AND id != ?').get(name.trim(), req.params.id);
  if (existing) {
    return res.status(400).json({ message: '渠道名称已存在' });
  }

  const ts = now();
  db.prepare('UPDATE lead_channels SET name = ?, updatedAt = ? WHERE id = ?').run(name.trim(), ts, req.params.id);

  const updated = db.prepare('SELECT * FROM lead_channels WHERE id = ?').get(req.params.id) as any;
  clearApiCache('/api/lead-channels');
  return res.json(updated);
});

// DELETE /api/lead-channels/:id — 删除渠道（有关联线索禁止）
router.delete('/:id', authMiddleware, requireRole('admin'), (req, res) => {
  const channel = db.prepare('SELECT * FROM lead_channels WHERE id = ?').get(req.params.id) as any;
  if (!channel) return res.status(404).json({ message: '渠道不存在' });

  const leadCount = (db.prepare('SELECT COUNT(*) as c FROM leads WHERE channelId = ?').get(req.params.id) as any).c;
  if (leadCount > 0) {
    return res.status(400).json({ message: '该渠道下有关联线索，禁止删除' });
  }

  db.prepare('DELETE FROM lead_channels WHERE id = ?').run(req.params.id);
  clearApiCache('/api/lead-channels');
  return res.json({ success: true });
});

export default router;
