/**
 * 增强版客户端数据缓存
 * 特性：
 * 1. 内存缓存（页面切换不丢失）
 * 2. localStorage持久化（刷新页面也不丢失）
 * 3. SWR (stale-while-revalidate)：先返回缓存，后台静默更新
 * 4. 请求去重：相同key的并发请求只发一次
 * 5. 自动过期：可配置TTL
 */

interface CacheEntry<T> {
  data: T
  expiresAt: number
  fetchedAt: number
  promise?: Promise<T>
}

// 内存缓存
const memoryCache = new Map<string, CacheEntry<any>>()

// localStorage前缀
const STORAGE_PREFIX = 'telesales_cache_'

// 默认缓存时间
const DEFAULT_TTL = 5 * 60 * 1000 // 5分钟
const STALE_TTL = 30 * 60 * 1000 // 30分钟内的缓存可作为stale数据先返回

// 从localStorage读取缓存
function loadFromStorage<T>(key: string): CacheEntry<T> | null {
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + key)
    if (!raw) return null
    const entry = JSON.parse(raw) as CacheEntry<T>
    return entry
  } catch {
    return null
  }
}

// 写入localStorage
function saveToStorage<T>(key: string, entry: CacheEntry<T>) {
  try {
    // 只缓存小于100KB的数据
    const serialized = JSON.stringify(entry)
    if (serialized.length < 100 * 1024) {
      localStorage.setItem(STORAGE_PREFIX + key, serialized)
    }
  } catch {
    // localStorage可能满了或不可用，忽略
  }
}

// 从localStorage删除
function removeFromStorage(key: string) {
  try {
    localStorage.removeItem(STORAGE_PREFIX + key)
  } catch {
    // ignore
  }
}

/**
 * 带缓存的请求函数 - SWR策略
 * 1. 先检查内存缓存 -> 有且未过期，直接返回
 * 2. 检查localStorage缓存 -> 有且在stale时间内，先返回缓存，后台静默更新
 * 3. 发起网络请求 -> 更新缓存
 */
export function cachedRequest<T>(
  key: string,
  fetcher: () => Promise<T>,
  options: {
    ttl?: number
    staleTtl?: number
    onUpdate?: (data: T) => void
    forceRefresh?: boolean
  } = {}
): Promise<T> {
  const ttl = options.ttl ?? DEFAULT_TTL
  const staleTtl = options.staleTtl ?? STALE_TTL
  const now = Date.now()

  // 如果强制刷新，跳过缓存
  if (options.forceRefresh) {
    return executeFetch(key, fetcher, options.onUpdate)
  }

  // 1. 检查内存缓存（最新鲜）
  const memEntry = memoryCache.get(key)
  if (memEntry && memEntry.expiresAt > now && !memEntry.promise) {
    // 内存缓存新鲜，直接返回
    return Promise.resolve(memEntry.data)
  }

  // 2. 检查是否有正在进行的请求（去重）
  if (memEntry?.promise) {
    return memEntry.promise as Promise<T>
  }

  // 3. 检查localStorage持久化缓存
  const storedEntry = loadFromStorage<T>(key)
  const hasStaleData = storedEntry && storedEntry.expiresAt > now - staleTtl

  // 如果有stale数据，先发起后台更新，然后返回stale数据
  if (hasStaleData) {
    // 把stale数据放回内存缓存
    memoryCache.set(key, storedEntry!)
    // 静默更新（不await，不阻塞）
    executeFetch(key, fetcher, options.onUpdate).catch(() => {
      // 静默更新失败不影响用户
    })
    // 立即返回stale数据
    return Promise.resolve(storedEntry!.data)
  }

  // 4. 没有任何可用缓存，发起网络请求
  return executeFetch(key, fetcher, options.onUpdate)
}

/**
 * 执行实际的网络请求并更新缓存
 */
function executeFetch<T>(
  key: string,
  fetcher: () => Promise<T>,
  onUpdate?: (data: T) => void
): Promise<T> {
  const promise = fetcher().then((data) => {
    const now = Date.now()
    const entry: CacheEntry<T> = {
      data,
      expiresAt: now + DEFAULT_TTL,
      fetchedAt: now,
    }
    memoryCache.set(key, entry)
    saveToStorage(key, entry)
    if (onUpdate) {
      onUpdate(data)
    }
    // 清除promise引用
    const e = memoryCache.get(key)
    if (e) delete e.promise
    return data
  }).catch((err) => {
    memoryCache.delete(key)
    removeFromStorage(key)
    throw err
  })

  // 存储promise用于去重
  memoryCache.set(key, {
    data: null as any,
    expiresAt: 0,
    fetchedAt: 0,
    promise,
  })

  return promise
}

/**
 * 手动清除缓存
 */
export function clearCache(key?: string) {
  if (key) {
    memoryCache.delete(key)
    removeFromStorage(key)
  } else {
    memoryCache.clear()
    try {
      // 清除所有本应用的localStorage缓存
      const keys = Object.keys(localStorage).filter(k => k.startsWith(STORAGE_PREFIX))
      keys.forEach(k => localStorage.removeItem(k))
    } catch {
      // ignore
    }
  }
}

/**
 * 清除特定前缀的缓存
 */
export function clearCacheByPrefix(prefix: string) {
  for (const key of memoryCache.keys()) {
    if (key.startsWith(prefix)) {
      memoryCache.delete(key)
      removeFromStorage(key)
    }
  }
  // 也清除localStorage中前缀匹配的
  try {
    const keys = Object.keys(localStorage).filter(k => 
      k.startsWith(STORAGE_PREFIX + prefix)
    )
    keys.forEach(k => localStorage.removeItem(k))
  } catch {
    // ignore
  }
}

/**
 * 检查缓存是否存在且新鲜
 */
export function hasFreshCache(key: string): boolean {
  const memEntry = memoryCache.get(key)
  if (memEntry && memEntry.expiresAt > Date.now()) {
    return true
  }
  const storedEntry = loadFromStorage(key)
  return !!(storedEntry && storedEntry.expiresAt > Date.now())
}

/**
 * 预加载数据到缓存（不等待结果）
 */
export function prefetch<T>(key: string, fetcher: () => Promise<T>) {
  if (!hasFreshCache(key)) {
    cachedRequest(key, fetcher).catch(() => {})
  }
}
