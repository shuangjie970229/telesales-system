# 大陆服务器迁移方案

## 现状
- 当前服务器：腾讯云香港轻量服务器
- 域名：zzkj123.cn（未备案）
- 用户：约50-60人（大陆用户为主）
- 问题：跨境网络延迟高，数据库查询慢

## 方案对比

| 方案 | 优点 | 缺点 | 推荐度 |
|------|------|------|--------|
| **方案A：备案+大陆服务器** | 速度最快、延迟最低、合规 | 需要备案（约7-20天）、备案期间网站需关闭 | ⭐⭐⭐⭐⭐ 长期推荐 |
| **方案B：CDN加速（不备案）** | 不用备案、配置快、静态资源加速 | API请求还是走香港、动态数据仍慢 | ⭐⭐ 临时方案 |
| **方案C：Cloudflare优化香港线路** | 不用备案、立即生效 | 加速效果有限 | ⭐ 已经在用 |
| **方案D：双服务器数据同步** | 大陆用户访问大陆服务器 | 数据同步复杂、成本翻倍 | ⭐⭐⭐ 过渡方案 |

---

## 推荐方案：方案A 备案迁移大陆服务器

### 第一步：备案（7-20天）
1. 购买腾讯云/阿里云大陆轻量服务器（2核4G足够，约50-100元/月）
2. 在腾讯云/阿里云提交ICP备案（免费）
3. 备案期间香港服务器继续使用，不影响业务

### 第二步：一键迁移脚本

创建了 `migrate-to-mainland.sh` 脚本，在**新的大陆服务器**上执行：
```bash
# 1. 从香港服务器打包数据
# 2. 在大陆服务器一键部署
```

### 第三步：切换DNS
备案通过后，修改Cloudflare或DNS解析指向大陆服务器IP

---

## 临时加速方案（不备案，立即生效）

如果暂时不想备案，可以先做以下优化：

### 1. 开启Cloudflare缓存规则（已部分配置）
- 静态资源（JS/CSS/图片）缓存1个月
- API不缓存（动态数据）

### 2. 前端缓存优化（已完成）
- SWR策略：页面切换不重复请求
- localStorage持久化：刷新页面数据不丢失
- 预加载：登录后提前加载常用数据

### 3. 后端优化（已完成）
- 消除N+1查询
- API缓存
- gzip压缩

---

## 迁移执行步骤（备案通过后）

### 在香港服务器上（导出数据）：
```bash
# 1. 停止服务
pm2 stop telesales-server

# 2. 打包完整数据
cd /opt/telesales
tar czf /tmp/telesales_full_backup.tar.gz \
    --exclude='node_modules' \
    --exclude='client/dist' \
    --exclude='server/dist' \
    server/data server/uploads deploy/ \
    server/package.json server/package-lock.json \
    server/tsconfig.json server/src \
    client/package.json client/package-lock.json \
    client/vite.config.ts client/tsconfig.json client/index.html client/src client/public

# 3. 下载到本地或传到大陆服务器
scp /tmp/telesales_full_backup.tar.gz root@大陆服务器IP:/tmp/
```

### 在大陆服务器上（一键部署）：
```bash
# 执行一键迁移部署脚本
bash /tmp/migrate-to-mainland.sh
```

### 切换DNS：
在Cloudflare中，将域名A记录指向大陆服务器IP
