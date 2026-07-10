import { Router } from 'express';
import db from '../db';
import { AuthenticatedRequest } from '../types';
import { uuid, now } from '../utils/helpers';

const router = Router();

// ============ 成就定义 ============
interface AchievementDef {
  code: string;
  name: string;
  type: 'milestone' | 'streak' | 'special';
  icon: string;
  tier: 'bronze' | 'silver' | 'gold' | 'platinum';
  target: number;
  desc: string;
}

const ACHIEVEMENTS: AchievementDef[] = [
  { code: 'first_quotation', name: '首次报价', type: 'milestone', icon: 'FileText', tier: 'bronze', target: 1, desc: '完成第一份报价单' },
  { code: 'ten_quotations', name: '报价达人', type: 'milestone', icon: 'TrendingUp', tier: 'silver', target: 10, desc: '完成10份报价单' },
  { code: 'fifty_quotations', name: '报价专家', type: 'milestone', icon: 'Award', tier: 'gold', target: 50, desc: '完成50份报价单' },
  { code: 'first_deal', name: '开门红', type: 'milestone', icon: 'Target', tier: 'bronze', target: 1, desc: '首笔成交' },
  { code: 'ten_deals', name: '成交能手', type: 'milestone', icon: 'Flame', tier: 'silver', target: 10, desc: '10笔成交' },
  { code: 'fifty_deals', name: '销售冠军', type: 'milestone', icon: 'Crown', tier: 'gold', target: 50, desc: '50笔成交' },
  { code: 'million_deal', name: '百万业绩', type: 'milestone', icon: 'Diamond', tier: 'platinum', target: 1000000, desc: '累计成交额达100万' },
  { code: 'streak_7', name: '连续7天', type: 'streak', icon: 'Zap', tier: 'silver', target: 7, desc: '连续7天创建报价单' },
  { code: 'quick_respond', name: '极速响应', type: 'special', icon: 'Rocket', tier: 'bronze', target: 1, desc: '客户查看报价后1小时内跟进' },
];

// 各等级成就解锁奖励积分
const TIER_POINTS: Record<string, number> = {
  bronze: 10,
  silver: 50,
  gold: 200,
  platinum: 1000,
};

// ============ 辅助函数 ============

// 格式化日期为 YYYY-MM-DD
function formatDateDay(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// 计算连续创建报价单的天数（允许今天尚未创建，从昨天起算）
function computeStreak(userName: string): number {
  const rows = db
    .prepare(
      `SELECT DISTINCT substr(createdAt, 1, 10) as d FROM quotations WHERE guideName = ? ORDER BY d DESC`
    )
    .all(userName) as any[];
  if (rows.length === 0) return 0;

  const dates = new Set(rows.map((r: any) => r.d));
  const today = new Date();
  const todayStr = formatDateDay(today);
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayStr = formatDateDay(yesterday);

  let cursor: Date;
  if (dates.has(todayStr)) {
    cursor = new Date(today);
  } else if (dates.has(yesterdayStr)) {
    cursor = new Date(yesterday);
  } else {
    return 0;
  }

  let streak = 0;
  while (dates.has(formatDateDay(cursor))) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

// 获取用户的成就列表（定义 + 存储进度合并）
function getUserAchievements(userId: string): any[] {
  const rows = db
    .prepare('SELECT * FROM user_achievements WHERE userId = ?')
    .all(userId) as any[];
  const map = new Map(rows.map((r: any) => [r.achievementCode, r]));

  return ACHIEVEMENTS.map((ach) => {
    const stored = map.get(ach.code);
    return {
      code: ach.code,
      name: ach.name,
      type: ach.type,
      icon: ach.icon,
      tier: ach.tier,
      target: ach.target,
      description: ach.desc,
      progress: stored ? Number(stored.progress) : 0,
      unlocked: stored ? Number(stored.unlocked) === 1 : false,
      unlockedAt: stored?.unlockedAt || null,
    };
  });
}

// 重新统计用户业绩并更新成就进度，返回更新摘要
function recomputeAndUnlock(userId: string, userName: string): {
  totalQuotations: number;
  totalDeals: number;
  totalDealAmount: number;
  streak: number;
  newlyUnlocked: number;
  pointsAdded: number;
} {
  // 1. 从 quotations 表统计真实业绩
  const totalQuotations = (db
    .prepare('SELECT COUNT(*) as c FROM quotations WHERE guideName = ?')
    .get(userName) as any).c;
  const totalDeals = (db
    .prepare("SELECT COUNT(*) as c FROM quotations WHERE guideName = ? AND status = 'deal'")
    .get(userName) as any).c;
  const dealAmountRow = db
    .prepare("SELECT COALESCE(SUM(totalDealPrice), 0) as s FROM quotations WHERE guideName = ? AND status = 'deal'")
    .get(userName) as any;
  const totalDealAmount = Number(dealAmountRow.s);
  const streak = computeStreak(userName);

  // 2. 同步 user_accounts 聚合字段
  db.prepare(
    'UPDATE user_accounts SET totalQuotations = ?, totalDeals = ?, totalDealAmount = ?, updatedAt = ? WHERE id = ?'
  ).run(totalQuotations, totalDeals, totalDealAmount, now(), userId);

  // 3. 计算各成就进度
  const progressMap: Record<string, number> = {
    first_quotation: totalQuotations,
    ten_quotations: totalQuotations,
    fifty_quotations: totalQuotations,
    first_deal: totalDeals,
    ten_deals: totalDeals,
    fifty_deals: totalDeals,
    million_deal: totalDealAmount,
    streak_7: streak,
    quick_respond: 0, // special 成就，由具体业务另行触发
  };

  const ts = now();
  let newlyUnlocked = 0;
  let pointsAdded = 0;

  const upsert = db.prepare(
    `INSERT INTO user_achievements
       (id, userId, achievementCode, achievementName, achievementType, description, icon, tier, progress, target, unlocked, unlockedAt, createdAt, updatedAt)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(userId, achievementCode) DO UPDATE SET
       progress = excluded.progress,
       unlocked = excluded.unlocked,
       unlockedAt = excluded.unlockedAt,
       updatedAt = excluded.updatedAt`
  );

  for (const ach of ACHIEVEMENTS) {
    const progress = Math.min(progressMap[ach.code] || 0, ach.target);
    const shouldUnlock = progress >= ach.target;

    const existing = db
      .prepare('SELECT unlocked, unlockedAt, createdAt FROM user_achievements WHERE userId = ? AND achievementCode = ?')
      .get(userId, ach.code) as any;
    const wasUnlocked = existing ? Number(existing.unlocked) === 1 : false;

    upsert.run(
      uuid(),
      userId,
      ach.code,
      ach.name,
      ach.type,
      ach.desc,
      ach.icon,
      ach.tier,
      progress,
      ach.target,
      shouldUnlock ? 1 : 0,
      shouldUnlock ? ts : (existing?.unlockedAt || null),
      existing ? (existing.createdAt || ts) : ts,
      ts
    );

    // 仅当本次新解锁时发放积分（避免重复发放）
    if (shouldUnlock && !wasUnlocked) {
      newlyUnlocked++;
      pointsAdded += TIER_POINTS[ach.tier] || 0;
    }
  }

  // 4. 发放积分
  if (pointsAdded > 0) {
    db.prepare('UPDATE user_accounts SET points = points + ?, updatedAt = ? WHERE id = ?').run(
      pointsAdded,
      ts,
      userId
    );
  }

  return { totalQuotations, totalDeals, totalDealAmount, streak, newlyUnlocked, pointsAdded };
}

// ============ 路由 ============

// GET /api/achievements — 获取当前用户的成就列表
router.get('/', (req: AuthenticatedRequest, res) => {
  return res.json(getUserAchievements(req.user!.id));
});

// GET /api/achievements/stats — 获取当前用户的统计数据
router.get('/stats', (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const account = db
    .prepare('SELECT totalQuotations, totalDeals, totalDealAmount, points FROM user_accounts WHERE id = ?')
    .get(user.id) as any;

  const points = Number(account?.points) || 0;

  // 按积分排名（高于当前用户积分的账号数 + 1）
  const rankRow = db
    .prepare('SELECT COUNT(*) + 1 as rank FROM user_accounts WHERE points > ?')
    .get(points) as any;
  const totalAccounts = (db.prepare('SELECT COUNT(*) as c FROM user_accounts').get() as any).c;

  // 已解锁成就数
  const unlockedCount = (db
    .prepare('SELECT COUNT(*) as c FROM user_achievements WHERE userId = ? AND unlocked = 1')
    .get(user.id) as any).c;

  return res.json({
    totalQuotations: Number(account?.totalQuotations) || 0,
    totalDeals: Number(account?.totalDeals) || 0,
    totalDealAmount: Number(account?.totalDealAmount) || 0,
    points,
    ranking: Number(rankRow.rank),
    totalAccounts,
    unlockedCount,
    totalAchievements: ACHIEVEMENTS.length,
  });
});

// POST /api/achievements/check — 检查并更新成就进度（创建报价单/成交时触发）
router.post('/check', (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const summary = recomputeAndUnlock(user.id, user.name);
  const achievements = getUserAchievements(user.id);

  // 读取最新积分
  const account = db.prepare('SELECT points FROM user_accounts WHERE id = ?').get(user.id) as any;

  return res.json({
    ...summary,
    points: Number(account?.points) || 0,
    achievements,
  });
});

export default router;
