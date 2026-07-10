# 电销客户沟通记录管理系统

自主可控的全栈 Web 应用，替代飞书妙搭方案，支持公司内部独立部署。

## 技术栈

| 层级 | 技术 |
|------|------|
| 前端 | React 18 + TypeScript + Vite + Tailwind CSS v3 |
| 后端 | Node.js + Express 4 + TypeScript |
| 数据库 | SQLite (better-sqlite3) — 无需外部数据库服务 |
| 认证 | Token-based (自定义会话管理) |
| 文件上传 | multer (本地存储) |
| 数据导出 | xlsx / xlsx-js-style |

## 快速开始

### 1. 安装依赖

```bash
cd telesales-system
npm run install:all
```

### 2. 开发模式（热更新）

```bash
npm run dev
```

- 前端: http://localhost:5173
- 后端: http://localhost:3001
- Vite HMR 热更新已启用，修改代码自动刷新

### 3. 生产构建

```bash
npm run build     # 构建前端到 client/dist
npm start         # 启动后端，同时托管前端静态文件
```

访问 http://localhost:3001 即可使用。

### 4. 种子数据

首次启动时，如果数据库为空会自动执行种子数据初始化。也可手动执行：

```bash
npm run seed
```

## 默认账号

| 姓名 | 电话 | 角色 | 密码 |
|------|------|------|------|
| 管理员 | 13800000001 | admin | admin123 |
| 李电销 | 13800000002 | telesales | 无 |
| 王电销 | 13800000003 | telesales | 无 |
| 张导购 | 13800000004 | guide (玄武门店) | 无 |
| 陈导购 | 13800000005 | guide (秦淮门店) | 无 |
| 刘导购 | 13800000006 | guide (江宁门店) | 无 |
| 赵流量 | 13800000007 | traffic | 无 |

## 项目结构

```
telesales-system/
├── package.json              # 根 monorepo 脚本
├── server/                   # 后端
│   ├── src/
│   │   ├── index.ts          # Express 入口
│   │   ├── db/               # 数据库初始化 + 种子数据
│   │   ├── routes/           # API 路由 (8个模块)
│   │   ├── middleware/       # 认证中间件
│   │   └── utils/            # 工具函数
│   └── data/                 # SQLite 数据库文件
└── client/                   # 前端
    ├── src/
    │   ├── pages/            # 9 个页面
    │   ├── components/ui/    # 23 个 UI 组件
    │   ├── lib/              # API、认证、服务、类型
    │   └── App.tsx           # 路由配置
    └── vite.config.ts        # Vite 配置（含自定义代理）
```

## 功能模块

1. **外呼工作台** — 逐条推进外呼任务，实时统计
2. **导购工作台** — 跟进分配客户，添加跟进记录（含图片）
3. **客户列表** — 多维筛选、批量分配、智能分配算法
4. **数据管理** — 渠道统计、导购绩效、响应时间、门店分析
5. **门店管理** — 门店 CRUD + 运营指标
6. **分配规则** — 南京 11 区 → 门店映射
7. **线索管理** — 线索 + 渠道，一键转化为客户
8. **账号管理** — 4 种角色，配额控制，密码管理

## 部署方式

详见 `部署指南.html`，支持：
- PM2 进程管理（推荐）
- Docker 容器化
- Nginx 反向代理
- 飞书企业自建应用
- 微信小程序（WebView 嵌入）
