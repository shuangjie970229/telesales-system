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

// 执行 schema（CREATE TABLE IF NOT EXISTS，不会覆盖已有表）
const schemaSql = fs.readFileSync(SCHEMA_PATH, 'utf-8');
db.exec(schemaSql);

// ============ 数据库迁移 - 全量列补齐 ============
// 列出所有表的所有列定义，自动检查并添加缺失的列
// 这样无论数据库有多旧，都能自动迁移到最新结构
const allMigrations: { table: string; column: string; type: string }[] = [
  // quotations 表
  { table: 'quotations', column: 'storeId', type: 'TEXT' },
  { table: 'quotations', column: 'shareToken', type: 'TEXT' },
  { table: 'quotations', column: 'shareCreatedAt', type: 'TEXT' },
  { table: 'quotations', column: 'shareExpiredAt', type: 'TEXT' },
  { table: 'quotations', column: 'dealConfirmedAt', type: 'TEXT' },
  { table: 'quotations', column: 'dealConfirmedBy', type: 'TEXT' },
  { table: 'quotations', column: 'priceLevel', type: "TEXT DEFAULT 'normal'" },
  { table: 'quotations', column: 'approvalStatus', type: "TEXT DEFAULT 'none'" },
  { table: 'quotations', column: 'approvedBy', type: 'TEXT' },
  { table: 'quotations', column: 'approvedAt', type: 'TEXT' },
  { table: 'quotations', column: 'approvalRemark', type: 'TEXT' },
  // customers 表
  { table: 'customers', column: 'storeId', type: 'TEXT' },
  { table: 'customers', column: 'telesalesName', type: 'TEXT' },
  { table: 'customers', column: 'telesalesNote', type: 'TEXT' },
  { table: 'customers', column: 'assignedTo', type: 'TEXT' },
  { table: 'customers', column: 'source', type: 'TEXT' },
  // stores 表
  { table: 'stores', column: 'maxDiscount', type: 'REAL DEFAULT 0' },
  // products 表
  { table: 'products', column: 'guidePrice', type: 'REAL NOT NULL DEFAULT 0' },
  { table: 'products', column: 'costPrice', type: 'REAL NOT NULL DEFAULT 0' },
  // user_accounts 表
  { table: 'user_accounts', column: 'platformUserId', type: 'TEXT' },
  { table: 'user_accounts', column: 'storeId', type: 'TEXT' },
];

for (const m of allMigrations) {
  try {
    const colInfo = db.prepare(`PRAGMA table_info(${m.table})`).all() as any[];
    if (colInfo.length === 0) continue; // 表不存在，跳过
    const hasColumn = colInfo.some((c) => c.name === m.column);
    if (!hasColumn) {
      db.exec(`ALTER TABLE ${m.table} ADD COLUMN ${m.column} ${m.type}`);
      console.log(`[DB] 迁移: ${m.table}.${m.column} 已添加`);
    }
  } catch (e: any) {
    console.warn(`[DB] 迁移跳过: ${m.table}.${m.column} - ${e.message}`);
  }
}

// ============ 创建性能索引（容错） ============
const indexSqls = [
  'CREATE INDEX IF NOT EXISTS idx_user_accounts_name_phone ON user_accounts(name, phone, active)',
  'CREATE INDEX IF NOT EXISTS idx_sessions_token ON sessions(token)',
  'CREATE INDEX IF NOT EXISTS idx_customers_createdAt ON customers(createdAt)',
  'CREATE INDEX IF NOT EXISTS idx_customers_assignedTo ON customers(assignedTo)',
  'CREATE INDEX IF NOT EXISTS idx_customers_storeId ON customers(storeId)',
  'CREATE INDEX IF NOT EXISTS idx_quotations_customerId ON quotations(customerId)',
  'CREATE INDEX IF NOT EXISTS idx_quotations_createdAt ON quotations(createdAt)',
  'CREATE INDEX IF NOT EXISTS idx_quotations_status ON quotations(status)',
  'CREATE INDEX IF NOT EXISTS idx_quotations_priceLevel ON quotations(priceLevel)',
  'CREATE INDEX IF NOT EXISTS idx_quotations_approvalStatus ON quotations(approvalStatus)',
  'CREATE INDEX IF NOT EXISTS idx_quotation_items_quotationId ON quotation_items(quotationId)',
  'CREATE INDEX IF NOT EXISTS idx_leads_createdAt ON leads(createdAt)',
  'CREATE INDEX IF NOT EXISTS idx_customer_follow_ups_customerId ON customer_follow_ups(customerId)',
  'CREATE INDEX IF NOT EXISTS idx_sessions_accountId ON sessions(accountId)',
  'CREATE INDEX IF NOT EXISTS idx_sessions_expiresAt ON sessions(expiresAt)',
];
for (const sql of indexSqls) {
  try {
    db.exec(sql);
  } catch (e: any) {
    // 索引依赖的列可能不存在，忽略
    console.warn(`[DB] 索引跳过: ${e.message}`);
  }
}
console.log('[DB] 性能索引已就绪');

export default db;
export { DB_PATH, UPLOAD_DIR };
