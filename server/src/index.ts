import express from 'express';
import cors from 'cors';
import compression from 'compression';
import path from 'path';
import fs from 'fs';
import db from './db';
import { authMiddleware } from './middleware/auth';

import accountsRouter from './routes/accounts';
import customersRouter from './routes/customers';
import storesRouter from './routes/stores';
import districtAssignmentsRouter from './routes/districtAssignments';
import leadsRouter from './routes/leads';
import leadChannelsRouter from './routes/leadChannels';
import uploadRouter from './routes/upload';
import voipRouter from './routes/voip';
import productsRouter from './routes/products';
import quotationsRouter from './routes/quotations';
import productCategoriesRouter from './routes/productCategories';
import templatesRouter from './routes/templates';
import achievementsRouter from './routes/achievements';

const app = express();
const PORT = process.env.PORT || 3001;

// ============ 中间件 ============
app.use(cors());
// gzip 压缩所有响应 - 跨境传输体积减少 60-80%
app.use(compression({
  level: 6,
  threshold: 1024, // 大于 1KB 的响应才压缩
}));

// 保持连接复用
app.use((req, res, next) => {
  res.setHeader('Connection', 'keep-alive');
  next();
});

app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// 双重解码查询参数：前端对非 ASCII 值做了双重编码，
// Express 自动解码一次后值形如 %E5%AD%94，这里再解码一次得到原始中文。
app.use((req, _res, next) => {
  for (const key of Object.keys(req.query)) {
    const val = req.query[key];
    if (typeof val === 'string' && val.includes('%')) {
      try {
        const decoded = decodeURIComponent(val);
        if (decoded !== val) {
          (req.query as any)[key] = decoded;
        }
      } catch {
        // 解码失败则保持原值
      }
    }
  }
  next();
});

// 静态文件：上传的文件
app.use('/uploads', express.static(path.join(process.cwd(), 'uploads')));

// ============ 数据库迁移：为 customer_follow_ups 添加 guideName 列 ============
try {
  const columns = db.prepare("PRAGMA table_info(customer_follow_ups)").all() as any[];
  if (!columns.some((c) => c.name === 'guideName')) {
    db.exec("ALTER TABLE customer_follow_ups ADD COLUMN guideName TEXT");
    console.log('[Migration] customer_follow_ups.guideName 列已添加');
    // 为已有的跟进记录回填当前导购名
    db.exec(`
      UPDATE customer_follow_ups
      SET guideName = (SELECT assignedTo FROM customers WHERE customers.id = customer_follow_ups.customerId)
      WHERE guideName IS NULL
    `);
  }
} catch (e) {
  console.warn('[Migration] guideName 列迁移失败:', e);
}

// ============ 数据库迁移：为 products 添加 subsidyEligible 列 ============
try {
  const productColumns = db.prepare("PRAGMA table_info(products)").all() as any[];
  if (!productColumns.some((c) => c.name === 'subsidyEligible')) {
    db.exec("ALTER TABLE products ADD COLUMN subsidyEligible INTEGER NOT NULL DEFAULT 0");
    console.log('[Migration] products.subsidyEligible 列已添加');
  }
} catch (e) {
  console.warn('[Migration] subsidyEligible 列迁移失败:', e);
}

// ============ 数据库迁移：product_categories 表 ============
try {
  const { uuid, now } = require('./utils/helpers');
  const tableExists = db.prepare(
    "SELECT name FROM sqlite_master WHERE type='table' AND name='product_categories'"
  ).get() as any;

  // 默认分类数据（统一来源）
  const defaultCategories = [
    {
      name: '冰箱',
      icon: '🧊',
      sortOrder: 1,
      customFields: [
        { key: 'energyRating', label: '能效等级', type: 'select', options: ['一级', '二级', '三级'] },
        { key: 'capacity', label: '容量', type: 'text' },
        { key: 'size', label: '尺寸', type: 'text' },
        { key: 'color', label: '颜色', type: 'text' },
      ],
    },
    {
      name: '洗衣机',
      icon: '🧺',
      sortOrder: 2,
      customFields: [
        { key: 'energyRating', label: '能效等级', type: 'select', options: ['一级', '二级', '三级'] },
        { key: 'capacity', label: '容量', type: 'text' },
        { key: 'size', label: '尺寸', type: 'text' },
        { key: 'washType', label: '洗涤方式', type: 'select', options: ['滚筒', '波轮', '洗烘一体'] },
      ],
    },
    {
      name: '洗碗机',
      icon: '🍽️',
      sortOrder: 3,
      customFields: [
        { key: 'energyRating', label: '能效等级', type: 'select', options: ['一级', '二级', '三级'] },
        { key: 'sets', label: '套数', type: 'text' },
        { key: 'size', label: '尺寸', type: 'text' },
        { key: 'installType', label: '安装方式', type: 'select', options: ['嵌入式', '台式', '独立式'] },
      ],
    },
    {
      name: '烟灶',
      icon: '🔥',
      sortOrder: 4,
      customFields: [
        { key: 'hoodStyle', label: '烟机款式', type: 'select', options: ['侧吸式', '顶吸式', 'T型'] },
        { key: 'burnerCount', label: '灶眼数量', type: 'select', options: ['单眼', '双眼', '三眼'] },
        { key: 'size', label: '尺寸', type: 'text' },
        { key: 'color', label: '颜色', type: 'text' },
      ],
    },
    {
      name: '热水器',
      icon: '🚿',
      sortOrder: 5,
      customFields: [
        { key: 'capacity', label: '容量', type: 'text' },
        { key: 'energyRating', label: '能效等级', type: 'select', options: ['一级', '二级', '三级'] },
        { key: 'size', label: '尺寸', type: 'text' },
        { key: 'heatType', label: '加热方式', type: 'select', options: ['燃气', '电加热', '空气能'] },
      ],
    },
  ];

  const seedDefaultCategories = () => {
    const insertCat = db.prepare(
      `INSERT INTO product_categories (id, name, icon, sortOrder, customFields, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );
    const ts = now();
    for (const cat of defaultCategories) {
      insertCat.run(
        uuid(),
        cat.name,
        cat.icon,
        cat.sortOrder,
        JSON.stringify(cat.customFields),
        ts,
        ts
      );
    }
    console.log(`[Migration] 已初始化 ${defaultCategories.length} 个默认产品分类`);
  };

  if (!tableExists) {
    console.log('[Migration] product_categories 表不存在，正在创建...');
    db.exec(`
      CREATE TABLE product_categories (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL UNIQUE,
        icon TEXT,
        sortOrder INTEGER NOT NULL DEFAULT 0,
        customFields TEXT NOT NULL DEFAULT '[]',
        createdAt TEXT NOT NULL,
        updatedAt TEXT NOT NULL
      );
      CREATE INDEX idx_product_categories_sort ON product_categories(sortOrder);
    `);
    console.log('[Migration] product_categories 表已创建');
    seedDefaultCategories();
  } else {
    // 表已存在，检查是否需要补充默认分类
    const count = (db.prepare('SELECT COUNT(*) as c FROM product_categories').get() as any).c;
    if (count === 0) {
      console.log('[Migration] product_categories 表为空，正在初始化默认分类...');
      seedDefaultCategories();
    } else {
      // 检查缺失的分类并补充
      const existingNames = db.prepare('SELECT name FROM product_categories').all() as any[];
      const existingNameSet = new Set(existingNames.map((r: any) => r.name));
      const missing = defaultCategories.filter(c => !existingNameSet.has(c.name));
      if (missing.length > 0) {
        console.log(`[Migration] 检测到 ${missing.length} 个缺失的产品分类，正在补充...`);
        const insertCat = db.prepare(
          `INSERT INTO product_categories (id, name, icon, sortOrder, customFields, createdAt, updatedAt)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        );
        const ts = now();
        for (const cat of missing) {
          insertCat.run(
            uuid(),
            cat.name,
            cat.icon,
            cat.sortOrder,
            JSON.stringify(cat.customFields),
            ts,
            ts
          );
        }
        console.log(`[Migration] 已补充 ${missing.length} 个产品分类`);
      }
    }
  }
} catch (e) {
  console.warn('[Migration] product_categories 迁移失败:', e);
}

// ============ 数据库迁移：stores 表添加 maxDiscount ============
try {
  const storeCols = db.prepare("PRAGMA table_info(stores)").all() as any[];
  if (!storeCols.some((c) => c.name === 'maxDiscount')) {
    db.exec("ALTER TABLE stores ADD COLUMN maxDiscount REAL DEFAULT 0");
    console.log('[Migration] stores.maxDiscount 列已添加');
  }
} catch (e) { console.warn('[Migration] maxDiscount:', e); }

// ============ 数据库迁移：user_accounts 表添加个人资料字段 ============
try {
  const userCols = db.prepare("PRAGMA table_info(user_accounts)").all() as any[];
  const newCols = [
    ['profileImage', 'TEXT'],
    ['title', 'TEXT'],
    ['bio', 'TEXT'],
    ['totalQuotations', 'INTEGER DEFAULT 0'],
    ['totalDeals', 'INTEGER DEFAULT 0'],
    ['totalDealAmount', 'REAL DEFAULT 0'],
    ['points', 'INTEGER DEFAULT 0'],
  ];
  for (const [col, type] of newCols) {
    if (!userCols.some((c) => c.name === col)) {
      db.exec(`ALTER TABLE user_accounts ADD COLUMN ${col} ${type}`);
      console.log(`[Migration] user_accounts.${col} 列已添加`);
    }
  }
} catch (e) { console.warn('[Migration] user_accounts fields:', e); }

// ============ 数据库迁移：quotations 表添加 dealDate / dealConfirmedBy ============
try {
  const quotationCols = db.prepare("PRAGMA table_info(quotations)").all() as any[];
  if (!quotationCols.some((c) => c.name === 'dealDate')) {
    db.exec("ALTER TABLE quotations ADD COLUMN dealDate TEXT");
    console.log('[Migration] quotations.dealDate 列已添加');
  }
  if (!quotationCols.some((c) => c.name === 'dealConfirmedBy')) {
    db.exec("ALTER TABLE quotations ADD COLUMN dealConfirmedBy TEXT");
    console.log('[Migration] quotations.dealConfirmedBy 列已添加');
  }
} catch (e) { console.warn('[Migration] quotations dealDate/dealConfirmedBy:', e); }

// ============ 数据库迁移：customers 表添加 dealDate ============
try {
  const customerCols = db.prepare("PRAGMA table_info(customers)").all() as any[];
  if (!customerCols.some((c) => c.name === 'dealDate')) {
    db.exec("ALTER TABLE customers ADD COLUMN dealDate TEXT");
    console.log('[Migration] customers.dealDate 列已添加');
  }
} catch (e) { console.warn('[Migration] customers.dealDate:', e); }

// ============ 公开路由（无需认证） ============
// verify-login, session/current, session/logout 不需要 authMiddleware
// 这些路由在 accountsRouter 内部处理

// ============ API 路由 ============
// accounts 路由内部包含公开的 verify-login/session 和需要认证的 CRUD
app.use('/api/accounts', accountsRouter);

// 以下路由都需要认证
app.use('/api/customers', authMiddleware, customersRouter);
app.use('/api/stores', storesRouter);
app.use('/api/district-assignments', districtAssignmentsRouter);
app.use('/api/leads', authMiddleware, leadsRouter);
app.use('/api/lead-channels', authMiddleware, leadChannelsRouter);
app.use('/api/upload', uploadRouter);
app.use('/api/voip', voipRouter);
app.use('/api/products', authMiddleware, productsRouter);
app.use('/api/quotations', authMiddleware, quotationsRouter);
app.use('/api/product-categories', authMiddleware, productCategoriesRouter);
app.use('/api/templates', templatesRouter);
app.use('/api/achievements', authMiddleware, achievementsRouter);

// ============ 生产环境：静态托管前端 ============
const clientDistPath = path.join(process.cwd(), '..', 'client', 'dist');
if (fs.existsSync(clientDistPath)) {
  // JS/CSS 长期缓存（文件名含 hash，内容变化时自动失效）
  app.use('/assets', express.static(path.join(clientDistPath, 'assets'), {
    maxAge: '365d',
    immutable: true,
  }));
  // 其他静态文件
  app.use(express.static(clientDistPath, {
    maxAge: '7d',
  }));
  // SPA fallback: 非 /api、非 /uploads 的 GET 请求返回 index.html
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/uploads')) {
      return next();
    }
    res.sendFile(path.join(clientDistPath, 'index.html'));
  });
}

// ============ 全局错误处理 ============
app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('[ERROR]', err);
  res.status(err.status || 500).json({
    message: err.message || '服务器内部错误',
  });
});

// ============ 启动时自动 seed（如果 user_accounts 为空） ============
function autoSeed() {
  const count = (db.prepare('SELECT COUNT(*) as c FROM user_accounts').get() as any).c;
  if (count === 0) {
    console.log('[Seed] user_accounts 为空，正在执行种子数据初始化...');
    try {
      require('./db/seed').runSeed();
      console.log('[Seed] 种子数据初始化完成');
    } catch (e) {
      console.error('[Seed] 种子数据初始化失败:', e);
    }
  }
}

// ============ 启动服务 ============
app.listen(PORT, () => {
  console.log(`========================================`);
  console.log(`  电销客户沟通记录管理系统 - 后端服务`);
  console.log(`========================================`);
  console.log(`  服务地址: http://localhost:${PORT}`);
  console.log(`  数据库: ${path.join(process.cwd(), 'data', 'app.db')}`);

  // 自动 seed
  autoSeed();

  // 打印数据量
  const userCount = (db.prepare('SELECT COUNT(*) as c FROM user_accounts').get() as any).c;
  const customerCount = (db.prepare('SELECT COUNT(*) as c FROM customers').get() as any).c;
  const storeCount = (db.prepare('SELECT COUNT(*) as c FROM stores').get() as any).c;
  const leadCount = (db.prepare('SELECT COUNT(*) as c FROM leads').get() as any).c;
  const channelCount = (db.prepare('SELECT COUNT(*) as c FROM lead_channels').get() as any).c;
  const productCount = (db.prepare('SELECT COUNT(*) as c FROM products').get() as any).c;
  const quotationCount = (db.prepare('SELECT COUNT(*) as c FROM quotations').get() as any).c;
  const categoryCount = (db.prepare('SELECT COUNT(*) as c FROM product_categories').get() as any).c;
  console.log(`  已加载数据: 账号 ${userCount} | 客户 ${customerCount} | 门店 ${storeCount} | 线索 ${leadCount} | 渠道 ${channelCount} | 产品分类 ${categoryCount} | 产品 ${productCount} | 报价单 ${quotationCount}`);
  console.log(`========================================`);
});

export default app;
