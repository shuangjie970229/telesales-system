import bcrypt from 'bcrypt';
import crypto from 'crypto';

// ============ UUID ============
export function uuid(): string {
  return crypto.randomUUID();
}

// ============ 日期工具 ============
export function now(): string {
  return new Date().toISOString();
}

export function addDays(date: Date, days: number): Date {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

export function addHours(date: Date, hours: number): Date {
  const d = new Date(date);
  d.setHours(d.getHours() + hours);
  return d;
}

export function addMinutes(date: Date, minutes: number): Date {
  const d = new Date(date);
  d.setMinutes(d.getMinutes() + minutes);
  return d;
}

// 获取今天的 0 点 ISO
export function startOfToday(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

// 计算分钟差
export function diffMinutes(from: string | Date, to: string | Date): number {
  const f = typeof from === 'string' ? new Date(from) : from;
  const t = typeof to === 'string' ? new Date(to) : to;
  return Math.round((t.getTime() - f.getTime()) / (1000 * 60));
}

// ============ bcrypt 封装 ============
export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 8);
}

export async function comparePassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

// ============ 分页工具 ============
export interface PaginationParams {
  page: number;
  pageSize: number;
}

export function parsePagination(query: any): PaginationParams {
  let page = parseInt(query.page as string, 10);
  let pageSize = parseInt(query.pageSize as string, 10);
  if (!page || page < 1) page = 1;
  if (!pageSize || pageSize < 1) pageSize = 10;
  if (pageSize > 500) pageSize = 500;
  return { page, pageSize };
}

export function paginate(total: number, page: number, pageSize: number) {
  return {
    total,
    page,
    pageSize,
    totalPages: Math.ceil(total / pageSize) || 0,
  };
}

// ============ 南京 11 个行政区 ============
export const NANJING_DISTRICTS = [
  '玄武区',
  '秦淮区',
  '建邺区',
  '鼓楼区',
  '浦口区',
  '栖霞区',
  '雨花台区',
  '江宁区',
  '六合区',
  '溧水区',
  '高淳区',
];

// 从地址中匹配南京行政区
export function matchDistrict(address: string): string | null {
  if (!address) return null;
  for (const district of NANJING_DISTRICTS) {
    if (address.includes(district)) {
      return district;
    }
  }
  return null;
}

// ============ 通用工具 ============
export function toBool(val: any): boolean {
  if (typeof val === 'boolean') return val;
  if (typeof val === 'number') return val !== 0;
  if (typeof val === 'string') return val === '1' || val === 'true';
  return false;
}

export function safeParseJSON<T>(str: string | null, fallback: T): T {
  if (!str) return fallback;
  try {
    return JSON.parse(str);
  } catch {
    return fallback;
  }
}

// 把账号行（含 password 字段）转为安全对象（去除 password）
export function sanitizeAccount(account: any): any {
  if (!account) return null;
  const { password, ...rest } = account;
  return {
    ...rest,
    active: toBool(rest.active),
  };
}

// ============ Session 内存缓存 ============
// 缓存 token -> user 映射，5分钟过期，减少 DB 查询
const sessionCache = new Map<string, { user: any; expiresAt: number }>();
const SESSION_CACHE_TTL = 5 * 60 * 1000; // 5 分钟

export function cacheSession(token: string, user: any, ttlMs: number = SESSION_CACHE_TTL): void {
  sessionCache.set(token, { user, expiresAt: Date.now() + ttlMs });
}

export function getCachedSession(token: string): any | null {
  const cached = sessionCache.get(token);
  if (!cached) return null;
  if (Date.now() > cached.expiresAt) {
    sessionCache.delete(token);
    return null;
  }
  return cached.user;
}

export function clearCachedSession(token: string): void {
  sessionCache.delete(token);
}

// 定期清理过期缓存（每 10 分钟）
setInterval(() => {
  const now = Date.now();
  for (const [token, entry] of sessionCache.entries()) {
    if (now > entry.expiresAt) {
      sessionCache.delete(token);
    }
  }
}, 10 * 60 * 1000).unref();
