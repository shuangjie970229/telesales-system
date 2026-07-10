import { Router } from 'express';
import { authMiddleware } from '../middleware/auth';

const router = Router();

// POST /api/voip/call — VoIP 呼叫（占位）
router.post('/call', authMiddleware, (_req, res) => {
  return res.json({
    success: false,
    message: 'VoIP 功能尚未接入云通信服务，此为占位接口',
    implemented: false,
  });
});

// GET /api/voip/status — VoIP 状态（占位）
router.get('/status', authMiddleware, (_req, res) => {
  return res.json({
    available: false,
    message: 'VoIP 外呼服务未接入，当前为占位实现',
    implemented: false,
  });
});

export default router;
