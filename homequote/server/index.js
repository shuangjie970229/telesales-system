import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import * as store from './lib/store.js'
import { createRouter, readJson, ok, fail, parseUrl, parseCookies, clientIp, HttpError } from './lib/http.js'
import { SESSION_COOKIE, resolveSession, pruneSessions } from './lib/auth.js'
import { registerAuthRoutes } from './routes/auth.js'
import { registerProjectRoutes } from './routes/projects.js'
import { registerModuleRoutes } from './routes/modules.js'
import { registerQuoteRoutes } from './routes/quotes.js'
import { registerTeamRoutes } from './routes/team.js'
import { registerMiscRoutes } from './routes/misc.js'
import { registerAdminRoutes } from './routes/admin.js'
import { seedIfEmpty } from './lib/seed.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const PUBLIC_DIR = process.env.PUBLIC_DIR || path.join(here, '..', 'public')
const PORT = Number(process.env.PORT || 8000)
const HOST = process.env.HOST || '0.0.0.0'

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
}

const router = createRouter()
router.get('/api/health', () => ({ ok: true, time: new Date().toISOString() }))
registerAuthRoutes(router)
registerProjectRoutes(router)
registerModuleRoutes(router)
registerQuoteRoutes(router)
registerTeamRoutes(router)
registerMiscRoutes(router)
registerAdminRoutes(router)

const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])

async function handleApi(req, res, url) {
  const match = router.match(req.method, url.pathname)
  if (!match) throw new HttpError(404, 'NOT_FOUND', '接口不存在')
  if (MUTATING.has(req.method) && req.headers['x-requested-with'] !== 'fetch') {
    throw new HttpError(403, 'CSRF_GUARD', '缺少安全请求头，请刷新页面后重试')
  }
  const cookies = parseCookies(req)
  const authHeader = String(req.headers.authorization || '')
  const token = cookies[SESSION_COOKIE] || authHeader.replace(/^Bearer\s+/i, '') || ''
  const resolved = resolveSession(token)
  const ctx = {
    req,
    res,
    params: match.params,
    query: url.searchParams,
    body: {},
    user: resolved?.user || null,
    tenant: resolved?.tenant || null,
    token,
    ip: clientIp(req),
  }
  if (MUTATING.has(req.method)) ctx.body = await readJson(req)
  const data = await match.handler(ctx)
  if (res.writableEnded) return
  ok(res, data === undefined ? { ok: true } : data)
}

function sendFile(res, filePath, { immutable = false } = {}) {
  const stat = fs.statSync(filePath)
  const ext = path.extname(filePath).toLowerCase()
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Content-Length': stat.size,
    'Cache-Control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache',
  })
  if (res.req.method === 'HEAD') {
    res.end()
    return
  }
  fs.createReadStream(filePath).pipe(res)
}

function serveStatic(req, res, url) {
  let pathname = decodeURIComponent(url.pathname)
  if (pathname.includes('\0')) throw new HttpError(400, 'BAD_REQUEST', '非法路径')
  if (pathname.endsWith('/')) pathname += 'index.html'
  const target = path.normalize(path.join(PUBLIC_DIR, pathname))
  if (!target.startsWith(PUBLIC_DIR)) throw new HttpError(403, 'FORBIDDEN', '非法路径')
  if (fs.existsSync(target) && fs.statSync(target).isFile()) {
    sendFile(res, target, { immutable: pathname.startsWith('/assets/') })
    return
  }
  if (!path.extname(pathname)) {
    const index = path.join(PUBLIC_DIR, 'index.html')
    if (fs.existsSync(index)) {
      sendFile(res, index)
      return
    }
  }
  throw new HttpError(404, 'NOT_FOUND', '页面不存在')
}

const server = http.createServer(async (req, res) => {
  const started = Date.now()
  const url = parseUrl(req)
  let status = 200
  try {
    if (url.pathname.startsWith('/api/')) await handleApi(req, res, url)
    else serveStatic(req, res, url)
  } catch (err) {
    const httpErr = err instanceof HttpError ? err : null
    status = httpErr?.status || 500
    if (!httpErr) console.error(`[error] ${req.method} ${url.pathname}`, err)
    if (!res.writableEnded) {
      fail(res, status, httpErr?.code || 'INTERNAL_ERROR', httpErr?.message || '服务器内部错误', httpErr?.details)
    }
  } finally {
    if (url.pathname.startsWith('/api/')) {
      console.log(`${req.method} ${url.pathname} ${status} ${Date.now() - started}ms`)
    }
  }
})

store.load()
seedIfEmpty()
pruneSessions()
setInterval(pruneSessions, 60 * 60 * 1000).unref()

server.listen(PORT, HOST, () => {
  console.log(`[homequote] server listening on ${HOST}:${PORT} (data: ${store.dataDir()})`)
})

const shutdown = (signal) => {
  console.log(`[homequote] received ${signal}, flushing store`)
  store.flush()
  server.close(() => process.exit(0))
  setTimeout(() => process.exit(0), 3000).unref()
}

process.on('SIGTERM', () => shutdown('SIGTERM'))
process.on('SIGINT', () => shutdown('SIGINT'))
process.on('uncaughtException', (err) => {
  console.error('[homequote] uncaught exception', err)
  store.flush()
})
process.on('unhandledRejection', (reason) => {
  console.error('[homequote] unhandled rejection', reason)
})
