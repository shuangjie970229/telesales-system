import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';

const DB_DIR = path.join(process.cwd(), 'data');
const UPLOAD_DIR = path.join(process.cwd(), 'uploads');
const DB_PATH = path.join(DB_DIR, 'app.db');
const SCHEMA_PATH = path.join(__dirname, 'schema.sql');

// 确保目录存在
if (!fs.existsSync(DB_DIR)) {
  fs.mkdirSync(DB_DIR, { recursive: true });
}
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

const db = new Database(DB_PATH);

// 启用 WAL 模式和外键约束
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// 执行 schema
const schemaSql = fs.readFileSync(SCHEMA_PATH, 'utf-8');
db.exec(schemaSql);

// ============ 数据库迁移 ============
// 添加缺失的列（已存在则跳过）
const migrations = [
  { table: 'quotations', column: 'shareCreatedAt', type: 'TEXT' },
  { table: 'quotations', column: 'priceLevel', type: "TEXT DEFAULT 'normal'" },
  { table: 'quotations', column: 'approvalStatus', type: "TEXT DEFAULT 'none'" },
  { table: 'quotations', column: 'approvedBy', type: 'TEXT' },
  { table: 'quotations', column: 'approvedAt', type: 'TEXT' },
  { table: 'quotations', column: 'approvalRemark', type: 'TEXT' },
];

for (const m of migrations) {
  try {
    const colInfo = db.prepare(`PRAGMA table_info(${m.table})`).all() as any[];
    const hasColumn = colInfo.some((c) => c.name === m.column);
    if (!hasColumn) {
      db.exec(`ALTER TABLE ${m.table} ADD COLUMN ${m.column} ${m.type}`);
      console.log(`[DB] 迁移: ${m.table}.${m.column} 已添加`);
    }
  } catch (e) {
    // 忽略已存在的列
  }
}

// 创建性能索引
const indexSqls = [
  'CREATE INDEX IF NOT EXISTS idx_customers_createdAt ON customers(createdAt)',
  'CREATE INDEX IF NOT EXISTS idx_customers_assignedTo ON customers(assignedTo)',
  'CREATE INDEX IF NOT EXISTS idx_customers_storeId ON customers(storeId)',
  'CREATE INDEX IF NOT EXISTS idx_quotations_customerId ON quotations(customerId)',
  'CREATE INDEX IF NOT EXISTS idx_quotations_createdAt ON quotations(createdAt)',
  'CREATE INDEX IF NOT EXISTS idx_quotations_status ON quotations(status)',
  'CREATE INDEX IF NOT EXISTS idx_quotation_items_quotationId ON quotation_items(quotationId)',
  'CREATE INDEX IF NOT EXISTS idx_leads_createdAt ON leads(createdAt)',
  'CREATE INDEX IF NOT EXISTS idx_customer_follow_ups_customerId ON customer_follow_ups(customerId)',
  'CREATE INDEX IF NOT EXISTS idx_sessions_accountId ON sessions(accountId)',
  'CREATE INDEX IF NOT EXISTS idx_sessions_expiresAt ON sessions(expiresAt)',
];
for (const sql of indexSqls) {
  try {
    db.exec(sql);
  } catch (e) {
    // 索引可能已存在，忽略
  }
}
console.log('[DB] 性能索引已就绪');

export default db;
export { DB_PATH, UPLOAD_DIR };
