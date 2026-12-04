import { URL } from 'node:url'

export class HttpError extends Error {
  constructor(status, code, message, details) {
    super(message || code)
    this.status = status
    this.code = code
    this.details = details
  }
}

export const bad = (message, code = 'BAD_REQUEST') => new HttpError(400, code, message)
export const unauthorized = (message = '请先登录') => new HttpError(401, 'UNAUTHORIZED', message)
export const forbidden = (message = '没有权限') => new HttpError(403, 'FORBIDDEN', message)
export const notFound = (message = '资源不存在') => new HttpError(404, 'NOT_FOUND', message)
export const conflict = (message, details) => new HttpError(409, 'CONFLICT', message, details)

export function createRouter() {
  const routes = []
  const add = (method, pattern, handler) => {
    const keys = []
    const source = pattern
      .split('/')
      .map((seg) => {
        if (seg.startsWith(':')) {
          keys.push(seg.slice(1))
          return '([^/]+)'
        }
        return seg.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      })
      .join('/')
    routes.push({ method, regex: new RegExp(`^${source}$`), keys, handler })
  }
  const api = {
    get: (p, h) => add('GET', p, h),
    post: (p, h) => add('POST', p, h),
    put: (p, h) => add('PUT', p, h),
    patch: (p, h) => add('PATCH', p, h),
    delete: (p, h) => add('DELETE', p, h),
    match(method, pathname) {
      for (const route of routes) {
        if (route.method !== method) continue
        const m = pathname.match(route.regex)
        if (!m) continue
        const params = {}
        route.keys.forEach((k, i) => {
          params[k] = decodeURIComponent(m[i + 1])
        })
        return { handler: route.handler, params }
      }
      return null
    },
  }
  return api
}

export function sendJson(res, status, payload) {
  const body = JSON.stringify(payload)
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
  })
  res.end(body)
}

export const ok = (res, data) => sendJson(res, 200, { ok: true, data })
export const fail = (res, status, code, message, details) =>
  sendJson(res, status, { ok: false, error: { code, message, details } })

export async function readJson(req, limit = 12 * 1024 * 1024) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > limit) throw new HttpError(413, 'PAYLOAD_TOO_LARGE', '请求体过大')
    chunks.push(chunk)
  }
  if (!chunks.length) return {}
  const text = Buffer.concat(chunks).toString('utf8')
  if (!text.trim()) return {}
  try {
    return JSON.parse(text)
  } catch {
    throw bad('请求体不是合法 JSON')
  }
}

export function parseCookies(req) {
  const header = req.headers.cookie
  const out = {}
  if (!header) return out
  for (const part of header.split(';')) {
    const idx = part.indexOf('=')
    if (idx < 0) continue
    const key = part.slice(0, idx).trim()
    const val = part.slice(idx + 1).trim()
    if (key) out[key] = decodeURIComponent(val)
  }
  return out
}

export function setCookie(res, name, value, { maxAge, httpOnly = true, sameSite = 'Lax', path: cookiePath = '/' } = {}) {
  const parts = [`${name}=${encodeURIComponent(value)}`, `Path=${cookiePath}`, `SameSite=${sameSite}`]
  if (httpOnly) parts.push('HttpOnly')
  if (typeof maxAge === 'number') parts.push(`Max-Age=${Math.max(0, Math.floor(maxAge))}`)
  const prev = res.getHeader('Set-Cookie')
  const list = Array.isArray(prev) ? prev : prev ? [prev] : []
  list.push(parts.join('; '))
  res.setHeader('Set-Cookie', list)
}

export function parseUrl(req) {
  return new URL(req.url, `http://${req.headers.host || 'localhost'}`)
}

export const nowIso = () => new Date().toISOString()

export function clientIp(req) {
  const xff = req.headers['x-forwarded-for']
  if (typeof xff === 'string' && xff) return xff.split(',')[0].trim()
  return req.socket?.remoteAddress || ''
}
