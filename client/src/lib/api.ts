import { toast } from 'sonner'

const TOKEN_KEY = 'telesales_token'

// ============ TRAE 预览网关会话过期检测 ============

let gatewayOverlayEl: HTMLDivElement | null = null

/**
 * 显示"预览会话已过期"的全屏遮罩，提示用户重新打开预览。
 * TRAE 预览网关的会话会在一段时间不活跃后过期，
 * 过期后所有请求（包括页面加载）都会返回 {"error":"missing session token"}。
 * 这是 TRAE 平台的限制，应用自身无法自动恢复，只能提示用户。
 */
function showGatewayExpiredOverlay() {
  if (gatewayOverlayEl) return // 已显示
  if (typeof document === 'undefined') return

  const overlay = document.createElement('div')
  overlay.style.cssText = `
    position: fixed; inset: 0; z-index: 99999;
    background: rgba(0,0,0,0.6); backdrop-filter: blur(4px);
    display: flex; align-items: center; justify-content: center;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', sans-serif;
  `
  overlay.innerHTML = `
    <div style="
      background: #fff; border-radius: 16px; padding: 40px 48px;
      max-width: 420px; text-align: center; box-shadow: 0 20px 60px rgba(0,0,0,0.3);
    ">
      <div style="font-size: 48px; margin-bottom: 16px;">⏱️</div>
      <h2 style="font-size: 20px; font-weight: 600; color: #1a1a1a; margin: 0 0 12px;">
        预览会话已过期
      </h2>
      <p style="font-size: 14px; color: #666; line-height: 1.6; margin: 0 0 24px;">
        TRAE 预览网关的会话因长时间未操作已自动过期。<br/>
        请在 TRAE 中重新点击「预览」按钮以恢复访问。
      </p>
      <button id="gateway-reload-btn" style="
        background: #10b981; color: #fff; border: none; border-radius: 8px;
        padding: 10px 32px; font-size: 14px; font-weight: 500; cursor: pointer;
        transition: background 0.2s;
      " onmouseover="this.style.background='#059669'" onmouseout="this.style.background='#10b981'">
        刷新页面
      </button>
    </div>
  `
  document.body.appendChild(overlay)
  gatewayOverlayEl = overlay

  const btn = overlay.querySelector('#gateway-reload-btn')
  if (btn) {
    btn.addEventListener('click', () => {
      location.reload()
    })
  }

  toast.error('预览会话已过期，请重新打开预览')
}

/**
 * 启动心跳检测：定期 ping 后端，如果连续失败则检测是否为网关过期。
 * 这样可以在用户操作前提前发现会话过期。
 */
let heartbeatTimer: ReturnType<typeof setInterval> | null = null
let heartbeatFailCount = 0

export function startHeartbeat() {
  if (heartbeatTimer) return
  // 每 2 分钟 ping 一次
  heartbeatTimer = setInterval(async () => {
    try {
      const res = await fetch('/api/accounts/session/current', {
        headers: { Authorization: `Bearer ${getToken() || ''}` },
      })
      const ct = res.headers.get('content-type') || ''
      if (ct.includes('application/json')) {
        const body = await res.json()
        if (body?.error === 'missing session token' || body?.error === 'missing session') {
          showGatewayExpiredOverlay()
          return
        }
      }
      heartbeatFailCount = 0
    } catch {
      heartbeatFailCount++
      // 连续 3 次失败才显示提示（避免偶发网络抖动）
      if (heartbeatFailCount >= 3) {
        showGatewayExpiredOverlay()
      }
    }
  }, 120000) // 2 分钟
}

export function stopHeartbeat() {
  if (heartbeatTimer) {
    clearInterval(heartbeatTimer)
    heartbeatTimer = null
  }
}

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY)
}

export function setToken(token: string): void {
  localStorage.setItem(TOKEN_KEY, token)
}

export function clearToken(): void {
  localStorage.removeItem(TOKEN_KEY)
}

export class ApiError extends Error {
  status: number
  payload?: any
  constructor(message: string, status: number, payload?: any) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.payload = payload
  }
}

interface FetchOptions extends RequestInit {
  /** 是否解析为 JSON（默认 true）；为 false 时返回 Response（用于文件下载） */
  parseJson?: boolean
  /** 是否在 401 时自动跳转登录（默认 true） */
  autoRedirectOn401?: boolean
  /** 是否在错误时自动 toast（默认 true） */
  silentError?: boolean
  /** 请求超时时间（毫秒），默认 15 秒 */
  timeout?: number
}

function buildUrl(path: string, query?: Record<string, any>): string {
  let url = path
  if (query && Object.keys(query).length > 0) {
    const parts: string[] = []
    Object.entries(query).forEach(([k, v]) => {
      if (v === undefined || v === null || v === '') return
      let strVal: string
      if (Array.isArray(v)) {
        if (v.length > 0) strVal = v.join(',')
        else return
      } else {
        strVal = String(v)
      }
      // 双重编码非 ASCII 字符，避免 TRAE 预览网关解码后导致 400 错误
      // 第一次 encodeURIComponent('孔') → '%E5%AD%94'
      // 第二次 URLSearchParams 会把 % 编码为 %25 → '%25E5%25AD%2594'
      // 后端 Express 第一次解码 → '%E5%AD%94'，中间件第二次解码 → '孔'
      if (/[^\x00-\x7F]/.test(strVal)) {
        strVal = encodeURIComponent(strVal)
      }
      parts.push(`${encodeURIComponent(k)}=${encodeURIComponent(strVal)}`)
    })
    if (parts.length > 0) {
      url += (url.includes('?') ? '&' : '?') + parts.join('&')
    }
  }
  return url
}

// 默认请求超时时间（15 秒），避免跨境请求卡死太久
const DEFAULT_TIMEOUT = 15000

export async function apiFetch<T = any>(
  path: string,
  options: FetchOptions = {},
): Promise<T> {
  const { parseJson = true, autoRedirectOn401 = true, silentError = false, timeout = DEFAULT_TIMEOUT, headers, ...rest } = options
  const token = getToken()
  const finalHeaders: Record<string, string> = {
    ...(headers as Record<string, string>),
  }
  if (token) {
    finalHeaders['Authorization'] = `Bearer ${token}`
  }
  if (parseJson && !finalHeaders['Content-Type'] && rest.body && typeof rest.body === 'string') {
    finalHeaders['Content-Type'] = 'application/json'
  }

  let res: Response
  try {
    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), timeout)
    res = await fetch(path, { ...rest, headers: finalHeaders, signal: controller.signal })
    clearTimeout(timeoutId)
  } catch (e: any) {
    if (e?.name === 'AbortError') {
      if (!silentError) toast.error('请求超时，请检查网络')
      throw new ApiError('请求超时', 408)
    }
    const msg = e?.message || '网络请求失败'
    if (!silentError) toast.error(msg)
    throw new ApiError(msg, 0)
  }

  // 检测 TRAE 预览网关会话过期
  // 网关会话过期后会返回 {"error":"missing session token"}，可能伴随 200 或 401 状态码
  const gwCt = res.headers.get('content-type') || ''
  if (gwCt.includes('application/json')) {
    const cloned = res.clone()
    try {
      const body = await cloned.json()
      if (body?.error === 'missing session token' || body?.error === 'missing session') {
        showGatewayExpiredOverlay()
        throw new ApiError('预览会话已过期', res.status, body)
      }
    } catch (parseErr) {
      // 如果是我们自己抛出的 ApiError，直接传播
      if (parseErr instanceof ApiError) throw parseErr
      // 否则是普通 JSON 解析失败，忽略（后续正常处理）
    }
  }

  if (res.status === 401) {
    clearToken()
    try {
      sessionStorage.removeItem('telesales_session')
    } catch {
      /* noop */
    }
    if (autoRedirectOn401 && !location.pathname.startsWith('/login')) {
      toast.error('登录已失效，请重新登录')
      setTimeout(() => {
        location.href = '/login'
      }, 600)
    }
    throw new ApiError('未授权', 401)
  }

  if (!res.ok) {
    let msg = `请求失败 (${res.status})`
    let payload: any = undefined
    try {
      const data = await res.json()
      payload = data
      msg = data?.message || data?.error || msg
    } catch {
      /* ignore */
    }
    if (!silentError) toast.error(msg)
    throw new ApiError(msg, res.status, payload)
  }

  if (!parseJson) {
    return res as unknown as T
  }

  const ct = res.headers.get('content-type') || ''
  if (ct.includes('application/json')) {
    return res.json() as Promise<T>
  }
  return res.text() as unknown as Promise<T>
}

/** GET 请求 */
export function apiGet<T = any>(path: string, query?: Record<string, any>, options?: FetchOptions) {
  return apiFetch<T>(buildUrl(path, query), { method: 'GET', ...options })
}

/** POST 请求 */
export function apiPost<T = any>(
  path: string,
  body?: any,
  query?: Record<string, any>,
  options?: FetchOptions,
) {
  const init: FetchOptions = { method: 'POST' }
  if (body !== undefined) {
    init.body = typeof body === 'string' ? body : JSON.stringify(body)
  }
  return apiFetch<T>(buildUrl(path, query), { ...init, ...options })
}

/** PATCH 请求 */
export function apiPatch<T = any>(
  path: string,
  body?: any,
  query?: Record<string, any>,
  options?: FetchOptions,
) {
  const init: FetchOptions = { method: 'PATCH' }
  if (body !== undefined) {
    init.body = typeof body === 'string' ? body : JSON.stringify(body)
  }
  return apiFetch<T>(buildUrl(path, query), { ...init, ...options })
}

/** DELETE 请求 */
export function apiDelete<T = any>(path: string, query?: Record<string, any>, options?: FetchOptions) {
  return apiFetch<T>(buildUrl(path, query), { method: 'DELETE', ...options })
}

/** 下载文件（返回 Blob） */
export async function apiDownload(path: string, filename: string): Promise<void> {
  const res = await apiFetch<Blob>(path, { parseJson: false })
  const blob = res as unknown as Blob
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}
