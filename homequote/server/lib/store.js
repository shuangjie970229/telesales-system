import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'

// 文档存储（演示模式：内存 + 临时目录快照）。
// 运行时磁盘是临时的，因此这里只把 TMPDIR 当作缓存，不承诺持久化；
// 接入外部数据库时只需替换本文件的驱动实现，上层 API 不变。

const DATA_DIR = process.env.DATA_DIR || path.join(process.env.TMPDIR || '/tmp', 'homequote-data')
const FILE = path.join(DATA_DIR, 'db.json')

let db = { meta: { version: 1, createdAt: new Date().toISOString() }, collections: {} }
let timer = null
let dirty = false

const ensureDir = () => fs.mkdirSync(DATA_DIR, { recursive: true })

export const dataDir = () => DATA_DIR

export function load() {
  ensureDir()
  try {
    if (fs.existsSync(FILE)) {
      const parsed = JSON.parse(fs.readFileSync(FILE, 'utf8'))
      if (parsed && typeof parsed === 'object' && parsed.collections) db = parsed
    }
  } catch (err) {
    console.warn('[store] 读取本地快照失败，使用空库启动：', err.message)
    db = { meta: { version: 1, createdAt: new Date().toISOString() }, collections: {} }
  }
  return db
}

export function flush() {
  if (!dirty) return
  try {
    ensureDir()
    const tmp = `${FILE}.tmp`
    fs.writeFileSync(tmp, JSON.stringify(db))
    fs.renameSync(tmp, FILE)
    dirty = false
  } catch (err) {
    console.warn('[store] 写入本地快照失败：', err.message)
  }
}

function schedule() {
  dirty = true
  if (timer) return
  timer = setTimeout(() => {
    timer = null
    flush()
  }, 200)
  if (typeof timer.unref === 'function') timer.unref()
}

const bucket = (collection) => {
  if (!db.collections[collection]) db.collections[collection] = {}
  return db.collections[collection]
}

const matches = (doc, filter) => {
  if (!filter) return true
  for (const [key, value] of Object.entries(filter)) {
    if (value === undefined) continue
    if (doc[key] !== value) return false
  }
  return true
}

export const newId = () => crypto.randomUUID()

export const list = (collection, filter) =>
  Object.values(bucket(collection))
    .filter((doc) => matches(doc, filter))
    .sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')))

export const get = (collection, id) => bucket(collection)[id] || null

export const count = (collection, filter) => list(collection, filter).length

export const put = (collection, doc) => {
  const store = bucket(collection)
  const id = doc.id || newId()
  const prev = store[id]
  const next = {
    ...prev,
    ...doc,
    id,
    createdAt: prev?.createdAt || doc.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  }
  store[id] = next
  schedule()
  return next
}

export const remove = (collection, id) => {
  const store = bucket(collection)
  if (!store[id]) return false
  delete store[id]
  schedule()
  return true
}

export const replaceAll = (collection, docs) => {
  db.collections[collection] = {}
  for (const doc of docs) db.collections[collection][doc.id || newId()] = doc
  schedule()
}

export const snapshot = () => db

export const restore = (next) => {
  db = next
  schedule()
}

export const isEmpty = () => Object.keys(db.collections).every((k) => Object.keys(db.collections[k]).length === 0)
