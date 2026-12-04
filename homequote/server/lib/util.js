// 稳定序列化：忽略对象键顺序，用于数据比对
export function stableStringify(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value ?? null)
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`
  const keys = Object.keys(value).sort()
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(value[k])}`).join(',')}}`
}

export const sameValue = (a, b) => stableStringify(a) === stableStringify(b)

export const pick = (obj, keys) => keys.reduce((acc, k) => {
  if (obj && obj[k] !== undefined) acc[k] = obj[k]
  return acc
}, {})

export const clampInt = (value, min, max, fallback) => {
  const n = Number.parseInt(value, 10)
  if (!Number.isFinite(n)) return fallback
  return Math.min(max, Math.max(min, n))
}

export const genCode = (prefix) => {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let out = ''
  for (let i = 0; i < 10; i += 1) out += alphabet[Math.floor(Math.random() * alphabet.length)]
  return `${prefix}-${out.slice(0, 5)}-${out.slice(5)}`
}

export const daysFromNow = (days) => new Date(Date.now() + days * 86400000).toISOString()
