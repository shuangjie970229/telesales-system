import { Request, Response, NextFunction } from 'express';
import db from '../db';
import { AuthenticatedRequest, AuthUser } from '../types';
import { toBool, getCachedSession, cacheSession, clearCachedSession } from '../utils/helpers';

// 从 sessions 表根据 token 查找有效会话并返回账号信息
export function getAccountByToken(token: string): AuthUser | null {
  if (!token) return null;

  // 先查缓存
  const cached = getCachedSession(token);
  if (cached) return cached;

  const row = db
    .prepare(
      `SELECT ua.id, ua.name, ua.phone, ua.role, ua.storeId, ua.platformUserId, ua.active,
              s.expiresAt
       FROM sessions s
       JOIN user_accounts ua ON ua.id = s.accountId
       WHERE s.token = ?`
    )
    .get(token) as any;

  if (!row) return null;

  // 检查是否过期
  if (new Date(row.expiresAt).getTime() < Date.now()) {
    // 清理过期会话
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    clearCachedSession(token);
    return null;
  }

  const user: AuthUser = {
    id: row.id,
    name: row.name,
    phone: row.phone,
    role: row.role,
    storeId: row.storeId,
    platformUserId: row.platformUserId,
    active: toBool(row.active),
  };

  // 缓存 session
  cacheSession(token, user);

  return user;
}

// 认证中间件：解析 Authorization 头，验证 session
export function authMiddleware(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ authenticated: false, message: '未登录' });
    return;
  }

  const token = authHeader.slice(7);
  const user = getAccountByToken(token);

  if (!user) {
    res.status(401).json({ authenticated: false, message: '会话无效或已过期' });
    return;
  }

  if (!user.active) {
    res.status(401).json({ authenticated: false, message: '账号已被禁用' });
    return;
  }

  req.user = user;
  next();
}

// 角色校验中间件工厂
export function requireRole(...roles: string[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ authenticated: false, message: '未登录' });
      return;
    }
    if (!roles.includes(req.user.role)) {
      res.status(403).json({ message: '无权限访问' });
      return;
    }
    next();
  };
}
