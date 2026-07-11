-- 电销客户沟通记录管理系统 - 数据库 Schema (SQLite)
-- SQLite 类型映射: UUID→TEXT, timestamptz→TEXT(ISO), BOOLEAN→INTEGER(0/1), numeric→REAL, JSON→TEXT

-- 1. 用户账号表
CREATE TABLE IF NOT EXISTS user_accounts (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'telesales',
  platformUserId TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  storeId TEXT,
  password TEXT,
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL,
  FOREIGN KEY (storeId) REFERENCES stores(id)
);

-- 2. 门店表
CREATE TABLE IF NOT EXISTS stores (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  address TEXT NOT NULL,
  phone TEXT,
  manager TEXT,
  openingDate TEXT,
  staffCount INTEGER DEFAULT 0,
  maxDiscount REAL DEFAULT 0, -- 门店标价折扣下限（0-100，如85表示最低85折）
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL
);

-- 3. 客户表
CREATE TABLE IF NOT EXISTS customers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  address TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  remark TEXT NOT NULL DEFAULT '',
  callTime TEXT,
  assignedTo TEXT,
  assignedAt TEXT,
  followUpRemark TEXT NOT NULL DEFAULT '',
  telesalesName TEXT,
  telesalesAssignedAt TEXT,
  followUpStatus TEXT NOT NULL DEFAULT 'pending',
  dealAmount REAL,
  dealDate TEXT,                         -- 成交时间（ISO）
  lostReason TEXT,
  source TEXT,
  leadProviderName TEXT,
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_customers_status ON customers(status);
CREATE INDEX IF NOT EXISTS idx_customers_telesalesName ON customers(telesalesName);
CREATE INDEX IF NOT EXISTS idx_customers_assignedTo ON customers(assignedTo);
CREATE INDEX IF NOT EXISTS idx_customers_source ON customers(source);
CREATE INDEX IF NOT EXISTS idx_customers_followUpStatus ON customers(followUpStatus);

-- 4. 跟进记录表
CREATE TABLE IF NOT EXISTS customer_follow_ups (
  id TEXT PRIMARY KEY,
  customerId TEXT NOT NULL,
  content TEXT NOT NULL,
  attachments TEXT NOT NULL DEFAULT '[]',
  guideName TEXT,
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL,
  FOREIGN KEY (customerId) REFERENCES customers(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_follow_ups_customerId ON customer_follow_ups(customerId);

-- 5. 行政区门店映射表
CREATE TABLE IF NOT EXISTS district_store_mappings (
  id TEXT PRIMARY KEY,
  district TEXT NOT NULL,
  storeId TEXT NOT NULL,
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL,
  FOREIGN KEY (storeId) REFERENCES stores(id),
  UNIQUE(district, storeId)
);

-- 6. 线索表
CREATE TABLE IF NOT EXISTS leads (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  address TEXT,
  channelId TEXT,
  channelName TEXT,
  providerName TEXT NOT NULL,
  providerAccountId TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  assignedTo TEXT,
  assignedAt TEXT,
  convertedCustomerId TEXT,
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL,
  FOREIGN KEY (channelId) REFERENCES lead_channels(id)
);

-- 7. 线索渠道表
CREATE TABLE IF NOT EXISTS lead_channels (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL
);

-- 8. 会话表 (自主 Token 认证)
CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  accountId TEXT NOT NULL,
  createdAt TEXT NOT NULL,
  expiresAt TEXT NOT NULL,
  FOREIGN KEY (accountId) REFERENCES user_accounts(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_sessions_accountId ON sessions(accountId);
CREATE INDEX IF NOT EXISTS idx_sessions_expiresAt ON sessions(expiresAt);

-- ============ 产品与报价模块 ============

-- 9. 产品分类表
CREATE TABLE IF NOT EXISTS product_categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,        -- 分类名称（冰箱、洗衣机、洗碗机、烟灶、热水器等）
  icon TEXT,                        -- 图标（emoji 或图标名称）
  sortOrder INTEGER NOT NULL DEFAULT 0, -- 排序
  customFields TEXT NOT NULL DEFAULT '[]', -- 自定义字段定义（JSON 数组：[{key, label, type, options?}]）
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_product_categories_sort ON product_categories(sortOrder);

-- 10. 产品表
CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  model TEXT NOT NULL,                 -- 型号名称
  category TEXT NOT NULL,              -- 品类（冰箱、洗衣机、洗碗机、烟灶、热水器等）
  brand TEXT NOT NULL DEFAULT '西门子', -- 品牌
  spec TEXT DEFAULT '',                -- 规格参数（JSON 字符串或文本）
  description TEXT DEFAULT '',         -- 产品描述
  listPrice REAL NOT NULL DEFAULT 0,   -- 标价（官方建议零售价，全员可见）
  guidePrice REAL NOT NULL DEFAULT 0,  -- 导购价（导购可见，最低权限价）
  costPrice REAL NOT NULL DEFAULT 0,   -- 底价（仅管理员可见，最低出货价）
  mainImage TEXT,                      -- 主图 URL
  images TEXT DEFAULT '[]',            -- 产品展示图列表（JSON 数组）
  installImages TEXT DEFAULT '[]',     -- 安装图/尺寸图列表（JSON 数组）
  customFields TEXT DEFAULT '{}',      -- 自定义字段（JSON）
  subsidyEligible INTEGER NOT NULL DEFAULT 0, -- 是否支持国补（0=否, 1=是）
  active INTEGER NOT NULL DEFAULT 1,   -- 是否上架
  sortOrder INTEGER NOT NULL DEFAULT 0, -- 排序
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_products_category ON products(category);
CREATE INDEX IF NOT EXISTS idx_products_model ON products(model);
CREATE INDEX IF NOT EXISTS idx_products_active ON products(active);

-- 11. 价格历史表
CREATE TABLE IF NOT EXISTS product_price_history (
  id TEXT PRIMARY KEY,
  productId TEXT NOT NULL,
  field TEXT NOT NULL,                 -- listPrice / guidePrice / costPrice
  oldValue REAL NOT NULL,
  newValue REAL NOT NULL,
  operatorName TEXT NOT NULL,
  createdAt TEXT NOT NULL,
  FOREIGN KEY (productId) REFERENCES products(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_price_history_productId ON product_price_history(productId);

-- 12. 报价单表
CREATE TABLE IF NOT EXISTS quotations (
  id TEXT PRIMARY KEY,
  quotationNo TEXT NOT NULL UNIQUE,    -- 报价单号（自动生成）
  customerId TEXT,                     -- 关联客户 ID（可选）
  customerName TEXT,                   -- 客户姓名（快照）
  customerPhone TEXT,                  -- 客户电话（快照）
  customerAddress TEXT,                -- 客户地址（快照）
  guideName TEXT NOT NULL,             -- 创建报价的导购
  storeId TEXT,                        -- 所属门店
  status TEXT NOT NULL DEFAULT 'draft',-- 状态：draft / sent / viewed / deal / expired
  totalListPrice REAL NOT NULL DEFAULT 0,   -- 标价总金额
  totalDealPrice REAL NOT NULL DEFAULT 0,   -- 成交总金额
  discount REAL DEFAULT 0,             -- 折扣金额
  remark TEXT DEFAULT '',              -- 备注
  subsidyRate REAL DEFAULT 0,          -- 国补比例（如 0.15 = 15%）
  subsidyAmount REAL DEFAULT 0,        -- 国补金额
  finalPrice REAL NOT NULL DEFAULT 0,  -- 国补后到手价
  validDays INTEGER DEFAULT 30,        -- 有效期（天）
  shareToken TEXT,                     -- 分享链接 Token
  shareCreatedAt TEXT,                 -- 分享链接创建时间
  viewedCount INTEGER DEFAULT 0,       -- 查看次数
  lastViewedAt TEXT,                   -- 最后查看时间
  dealDate TEXT,                       -- 成交确认时间（ISO）
  dealConfirmedBy TEXT,                -- 确认成交的导购姓名
  priceLevel TEXT DEFAULT 'normal',     -- 价格级别：normal(绿色/正常) | warning(黄色/低于门店折扣) | critical(红色/低于最低限价)
  approvalStatus TEXT DEFAULT 'none',   -- 审批状态：none(无需审批) | pending(待审批) | approved(已批准) | rejected(已拒绝)
  approvedBy TEXT,                       -- 审批人
  approvedAt TEXT,                       -- 审批时间
  approvalRemark TEXT,                   -- 审批备注
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL,
  FOREIGN KEY (customerId) REFERENCES customers(id) ON DELETE SET NULL,
  FOREIGN KEY (storeId) REFERENCES stores(id)
);

CREATE INDEX IF NOT EXISTS idx_quotations_guideName ON quotations(guideName);
CREATE INDEX IF NOT EXISTS idx_quotations_status ON quotations(status);
CREATE INDEX IF NOT EXISTS idx_quotations_customerId ON quotations(customerId);
CREATE INDEX IF NOT EXISTS idx_quotations_shareToken ON quotations(shareToken);

-- 13. 报价单产品明细表
CREATE TABLE IF NOT EXISTS quotation_items (
  id TEXT PRIMARY KEY,
  quotationId TEXT NOT NULL,
  productId TEXT,                     -- 关联产品 ID
  productModel TEXT NOT NULL,         -- 产品型号（快照）
  productName TEXT NOT NULL,          -- 产品名称/描述（快照）
  category TEXT,                      -- 品类（快照）
  productImage TEXT,                  -- 产品主图（快照）
  listPrice REAL NOT NULL DEFAULT 0,  -- 标价（快照）
  guidePrice REAL NOT NULL DEFAULT 0, -- 导购价（快照）
  dealPrice REAL NOT NULL DEFAULT 0,  -- 成交价
  quantity INTEGER NOT NULL DEFAULT 1, -- 数量
  subtotal REAL NOT NULL DEFAULT 0,   -- 小计
  remark TEXT DEFAULT '',             -- 单品备注
  sortOrder INTEGER NOT NULL DEFAULT 0,
  createdAt TEXT NOT NULL,
  FOREIGN KEY (quotationId) REFERENCES quotations(id) ON DELETE CASCADE,
  FOREIGN KEY (productId) REFERENCES products(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_quotation_items_quotationId ON quotation_items(quotationId);

-- ============ 报价单模板与成就模块 ============

-- 14. 报价单模板表
CREATE TABLE IF NOT EXISTS quotation_templates (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,         -- 模板代码：如 'black_gold', 'warm_white', 'classic_brown', 'minimal', 'business', 'premium'
  name TEXT NOT NULL,                -- 显示名称
  description TEXT DEFAULT '',
  tier TEXT NOT NULL DEFAULT 'basic', -- 等级：basic(基础) / vip / black_gold
  isPremium INTEGER NOT NULL DEFAULT 0, -- 是否高级模板
  sortOrder INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL
);

-- 15. 模板权限分配表
CREATE TABLE IF NOT EXISTS template_permissions (
  id TEXT PRIMARY KEY,
  templateCode TEXT NOT NULL,
  targetType TEXT NOT NULL,  -- 'user' 或 'store'
  targetId TEXT NOT NULL,    -- 用户ID或门店ID
  targetName TEXT,           -- 用户名或门店名（快照）
  grantedBy TEXT,            -- 授权人
  createdAt TEXT NOT NULL,
  FOREIGN KEY (templateCode) REFERENCES quotation_templates(code)
);

CREATE INDEX IF NOT EXISTS idx_template_permissions_templateCode ON template_permissions(templateCode);
CREATE INDEX IF NOT EXISTS idx_template_permissions_target ON template_permissions(targetType, targetId);

-- 16. 用户成就表
CREATE TABLE IF NOT EXISTS user_achievements (
  id TEXT PRIMARY KEY,
  userId TEXT NOT NULL,
  achievementCode TEXT NOT NULL,  -- 成就代码：如 'first_quotation', 'ten_quotations', 'first_deal', 'hundred_deals', 'template_unlocked'
  achievementName TEXT NOT NULL,
  achievementType TEXT NOT NULL,  -- 'milestone' / 'streak' / 'special'
  description TEXT DEFAULT '',
  icon TEXT DEFAULT '',           -- 图标名称（lucide图标名）
  tier TEXT DEFAULT 'bronze',     -- bronze / silver / gold / platinum
  progress INTEGER DEFAULT 0,     -- 当前进度
  target INTEGER DEFAULT 1,       -- 目标值
  unlocked INTEGER NOT NULL DEFAULT 0, -- 是否已解锁
  unlockedAt TEXT,
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL,
  UNIQUE(userId, achievementCode)
);

CREATE INDEX IF NOT EXISTS idx_user_achievements_userId ON user_achievements(userId);

-- 在 user_accounts 表添加字段（通过迁移）
-- profileImage TEXT, -- 头像
-- title TEXT, -- 职称
-- bio TEXT, -- 个人简介
-- totalQuotations INTEGER DEFAULT 0, -- 总报价单数
-- totalDeals INTEGER DEFAULT 0, -- 总成交数
-- totalDealAmount REAL DEFAULT 0, -- 总成交金额
-- points INTEGER DEFAULT 0, -- 积分

-- ============ 性能优化索引 ============
CREATE INDEX IF NOT EXISTS idx_user_accounts_name_phone ON user_accounts(name, phone, active);
CREATE INDEX IF NOT EXISTS idx_sessions_token ON sessions(token);
CREATE INDEX IF NOT EXISTS idx_quotations_priceLevel ON quotations(priceLevel);
CREATE INDEX IF NOT EXISTS idx_quotations_approvalStatus ON quotations(approvalStatus);

-- 性能优化索引
CREATE INDEX IF NOT EXISTS idx_customers_createdAt ON customers(createdAt);
CREATE INDEX IF NOT EXISTS idx_customers_assignedTo ON customers(assignedTo);
CREATE INDEX IF NOT EXISTS idx_customers_storeId ON customers(storeId);
CREATE INDEX IF NOT EXISTS idx_quotations_customerId ON quotations(customerId);
CREATE INDEX IF NOT EXISTS idx_quotations_createdAt ON quotations(createdAt);
CREATE INDEX IF NOT EXISTS idx_quotations_status ON quotations(status);
CREATE INDEX IF NOT EXISTS idx_quotation_items_quotationId ON quotation_items(quotationId);
CREATE INDEX IF NOT EXISTS idx_leads_createdAt ON leads(createdAt);
CREATE INDEX IF NOT EXISTS idx_customer_follow_ups_customerId ON customer_follow_ups(customerId);
CREATE INDEX IF NOT EXISTS idx_sessions_accountId ON sessions(accountId);
CREATE INDEX IF NOT EXISTS idx_sessions_expiresAt ON sessions(expiresAt);
