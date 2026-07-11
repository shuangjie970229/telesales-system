/**
 * 轻量级 API 响应缓存
 * 缓存 GET 请求的 JSON 响应，减少数据库查询
 */

interface CacheItem {
  data: any
  expiresAt: number
}

const cacheStore = new Map<string, CacheItem>()

// 定期清理过期缓存
setInterval(() => {
  const now = Date.now()
  for (const [key, item] of cacheStore.entries()) {
    if (item.expiresAt < now) {
      cacheStore.delete(key)
    }
  }
}, 60 * 1000).unref()

/**
 * API 响应缓存中间件
 * 只缓存 GET 请求，且只缓存 200 响应
 */
export function apiCache(ttlSeconds: number = 60) {
  return (req: any, res: any, next: any) => {
    if (req.method !== 'GET') return next()

    const cacheKey = req.originalUrl || req.url
    const cached = cacheStore.get(cacheKey)

    if (cached && cached.expiresAt > Date.now()) {
      res.setHeader('X-Cache', 'HIT')
      return res.json(cached.data)
    }

    // 拦截 res.json，缓存响应
    const originalJson = res.json.bind(res)
    res.json = (data: any) => {
      if (res.statusCode === 200) {
        cacheStore.set(cacheKey, {
          data,
          expiresAt: Date.now() + ttlSeconds * 1000,
        })
        res.setHeader('X-Cache', 'MISS')
      }
      return originalJson(data)
    }

    next()
  }
}

/**
 * 清除指定路径前缀的缓存
 */
export function clearApiCache(prefix?: string) {
  if (prefix) {
    for (const key of cacheStore.keys()) {
      if (key.includes(prefix)) {
        cacheStore.delete(key)
      }
    }
  } else {
    cacheStore.clear()
  }
}
