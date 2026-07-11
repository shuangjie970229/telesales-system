/**
 * 轻量级客户端数据缓存
 * 用于缓存不常变化的 API 数据（门店列表、产品分类、模板等）
 * 减少跨境 API 请求次数
 */

interface CacheEntry<T> {
  data: T
  expiresAt: number
  promise?: Promise<T>
}

const cache = new Map<string, CacheEntry<any>>()

// 默认缓存时间
const DEFAULT_TTL = 5 * 60 * 1000 // 5 分钟

/**
 * 带缓存的请求函数
 * 在缓存有效期内直接返回缓存数据，不发起网络请求
 * 同时请求去重：相同 key 的并发请求只发一次
 */
export function cachedRequest<T>(
  key: string,
  fetcher: () => Promise<T>,
  ttl: number = DEFAULT_TTL
): Promise<T> {
  const entry = cache.get(key)
  const now = Date.now()

  // 缓存未过期，直接返回
  if (entry && entry.expiresAt > now) {
    return Promise.resolve(entry.data)
  }

  // 如果有正在进行的请求，复用它（请求去重）
  if (entry?.promise) {
    return entry.promise as Promise<T>
  }

  // 发起新请求
  const promise = fetcher().then((data) => {
    cache.set(key, {
      data,
      expiresAt: Date.now() + ttl,
    })
    // 清除 promise 引用
    const e = cache.get(key)
    if (e) delete e.promise
    return data
  }).catch((err) => {
    // 请求失败，清除缓存条目
    cache.delete(key)
    throw err
  })

  // 存储请求 promise（用于去重）
  cache.set(key, {
    data: null as any,
    expiresAt: 0,
    promise,
  })

  return promise
}

/**
 * 手动清除缓存
 */
export function clearCache(key?: string) {
  if (key) {
    cache.delete(key)
  } else {
    cache.clear()
  }
}

/**
 * 清除特定前缀的缓存
 */
export function clearCacheByPrefix(prefix: string) {
  for (const key of cache.keys()) {
    if (key.startsWith(prefix)) {
      cache.delete(key)
    }
  }
}
