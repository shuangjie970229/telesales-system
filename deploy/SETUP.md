# Cloudflare DNS 配置与域名设置指南

本文档介绍如何通过 Cloudflare 配置域名 `zzkj123.cn` 的 DNS 解析，以及相关的部署设置。

---

## 1. 前置条件

- 已注册域名 `zzkj123.cn`（可通过阿里云、腾讯云、Namecheap 等注册商购买）
- 已完成域名 ICP 备案（中国大陆服务器必须备案）
- 服务器已部署应用并可通过 `http://服务器IP:3001` 访问
- 服务器已安装 Nginx 并使用 `deploy/nginx.conf` 配置

---

## 2. 将域名 DNS 托管到 Cloudflare

### 2.1 注册 Cloudflare 账号

访问 [https://cloudflare.com](https://cloudflare.com) 注册免费账号。

### 2.2 添加站点

1. 登录 Cloudflare 控制台，点击 **Add a Site**
2. 输入域名 `zzkj123.cn`，点击 Continue
3. 选择 **Free** 计划（免费版已满足需求），点击 Continue

### 2.3 修改域名注册商的 NS 记录

Cloudflare 会分配两个名称服务器，类似：

```
ns1.cloudflare.com
ns2.cloudflare.com
```

登录你的域名注册商后台（阿里云/腾讯云等），将域名的 **Name Server（名称服务器）** 修改为 Cloudflare 分配的 NS 地址。

> 修改后 DNS 生效需要等待 10 分钟 ~ 24 小时（通常 1 小时内）。Cloudflare 控制台会显示 "Active" 状态表示生效。

---

## 3. 配置 DNS 记录

在 Cloudflare 控制台进入 **DNS > Records** 页面，添加以下记录：

### 3.1 主域名 A 记录

| 类型 | 名称 | 内容 | 代理状态 | TTL |
|------|------|------|----------|-----|
| A | `@` | `你的服务器公网IP` | Proxied（橙色云） | Auto |

### 3.2 www 子域名 A 记录

| 类型 | 名称 | 内容 | 代理状态 | TTL |
|------|------|------|----------|-----|
| A | `www` | `你的服务器公网IP` | Proxied（橙色云） | Auto |

> **代理状态说明：**
> - **Proxied（橙色云）**：流量经过 Cloudflare CDN，隐藏服务器真实 IP，提供 DDoS 防护和 SSL
> - **DNS only（灰色云）**：仅做 DNS 解析，流量直达服务器

建议使用 **Proxied** 模式以获得 Cloudflare 的安全防护和 CDN 加速。

---

## 4. 配置 SSL/TLS

### 4.1 SSL/TLS 加密模式

进入 **SSL/TLS > Overview** 页面，选择加密模式：

- **开发/测试阶段**：选择 **Flexible**（Cloudflare 到浏览器使用 HTTPS，Cloudflare 到服务器使用 HTTP）
- **生产环境（推荐）**：选择 **Full** 或 **Full (strict)**（端到端加密）

> 本项目的 `nginx.conf` 当前监听 80 端口（HTTP），适合使用 **Flexible** 模式。如需升级到 Full 模式，需在服务器配置 SSL 证书。

### 4.2 始终使用 HTTPS

进入 **SSL/TLS > Edge Certificates** 页面，开启 **Always Use HTTPS** 选项，自动将 HTTP 请求重定向到 HTTPS。

### 4.3 自动 HTTPS 重写

在同一页面开启 **Automatic HTTPS Rewrites**，将页面中的 HTTP 链接自动重写为 HTTPS。

---

## 5. 性能优化设置

### 5.1 缓存规则

进入 **Caching > Configuration** 页面：

- **Caching Level**：设置为 Standard
- **Browser Cache TTL**：设置为 4 hours（或根据需求调整）

### 5.2 压缩

进入 **Speed > Optimization** 页面：

- 开启 **Auto Minify**（HTML、CSS、JavaScript）
- 开启 **Brotli** 压缩

### 5.3 上传文件大小

Cloudflare 免费版上传请求体大小限制为 **100MB**。本系统 Nginx 配置的 `client_max_body_size 50m` 在此限制之内，无需额外调整。

---

## 6. 安全设置

### 6.1 防火墙规则（可选）

进入 **Security > WAF** 页面，可添加自定义规则：

- 仅允许特定国家/地区访问
- 拦截恶意 User-Agent
- 限制 API 请求频率

### 6.2 DDoS 防护

Cloudflare 免费版自带 L3/L4/L7 DDoS 防护，默认开启，无需额外配置。

### 6.3 服务器防火墙

建议在服务器上仅开放必要端口，并通过 Cloudflare 代理所有流量：

```bash
# 仅允许 80 和 443 端口（SSH 端口根据需要开放）
sudo ufw allow 22/tcp
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
```

> 配置 Cloudflare 代理后，服务器真实 IP 被隐藏，攻击者无法直接访问服务器 IP。

---

## 7. 验证配置

完成以上配置后，按以下步骤验证：

1. **DNS 解析验证**：
   ```bash
   nslookup zzkj123.cn
   # 应返回 Cloudflare 的 IP 地址（104.x.x.x 或 172.x.x.x）
   ```

2. **HTTPS 访问验证**：
   - 浏览器访问 `https://zzkj123.cn`，应正常显示应用页面
   - 浏览器地址栏应显示锁形图标（SSL 证书有效）

3. **HTTP 重定向验证**：
   - 浏览器访问 `http://zzkj123.cn`，应自动跳转到 `https://zzkj123.cn`

4. **www 跳转验证**：
   - 浏览器访问 `https://www.zzkj123.cn`，应正常显示应用页面

---

## 8. 常见问题

### Q: DNS 修改后多久生效？

A: 通常 1 小时内生效，最长可能需要 24 小时。可在 Cloudflare 控制台查看站点状态是否为 "Active"。

### Q: 访问域名显示 502/504 错误？

A: 检查以下内容：
1. 服务器上 PM2 服务是否正常运行：`pm2 status`
2. Nginx 是否正常运行：`sudo systemctl status nginx`
3. 服务器安全组是否开放了 80/443 端口
4. Cloudflare SSL 模式是否与服务器配置匹配

### Q: 上传文件失败？

A: 检查以下限制：
1. Cloudflare 免费版请求体大小限制：100MB
2. Nginx `client_max_body_size`：50m（见 nginx.conf）
3. 如需上传更大文件，需升级 Cloudflare 计划或调整 Nginx 配置

### Q: 如何查看 Cloudflare 缓存命中率？

A: 进入 Cloudflare 控制台 **Caching > Cache Analytics** 页面查看缓存命中率和带宽节省情况。

---

## 9. 部署流程总结

1. 在服务器上执行 `bash /workspace/telesales-system/deploy/deploy.sh` 部署应用
2. 将 `deploy/nginx.conf` 复制到 Nginx 配置目录并重载
3. 在 Cloudflare 添加域名和 DNS 记录
4. 配置 SSL/TLS 模式为 Flexible
5. 开启 Always Use HTTPS
6. 验证访问 `https://zzkj123.cn`
