import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'node:path'
import http from 'node:http'
import { URL as NodeURL } from 'node:url'

const BACKEND = process.env.VITE_BACKEND || 'http://localhost:3001'

/**
 * 自定义代理插件：手动转发 /api 和 /uploads 请求到后端。
 *
 * 为什么不用 Vite 内置的 server.proxy（http-proxy）？
 * — http-proxy 在某些场景下会解码 URL 中的百分号编码（如中文 %E5%BC%A0），
 *   导致后端收到原始 UTF-8 字节而返回 400。
 *   这里使用 Node 原生 http.request，直接透传 req.originalUrl（保持原始编码），
 *   彻底避免编码问题。
 */
function manualProxyPlugin(): Plugin {
  const target = new NodeURL(BACKEND)
  const PREFIXES = ['/api', '/uploads']

  return {
    name: 'manual-api-proxy',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const rawUrl = req.originalUrl || req.url || ''
        if (!PREFIXES.some((p) => rawUrl.startsWith(p))) {
          return next()
        }

        // 在 proxyReq 创建前，对 rawUrl 中的非 ASCII 字符重新编码。
        // TRAE 预览网关会把 URL 中的百分号编码（如 %E5%AD%94）解码为原始 UTF-8 字符，
        // 直接传给 Node 的 http.request 会导致后端收到含非 ASCII 字符的非法请求行而返回 400。
        // 这里把被解码的非 ASCII 字符重新编码为百分号编码，恢复合法的 ASCII 请求行。
        let proxyPath = rawUrl
        proxyPath = proxyPath.replace(/[^\x00-\x7F]+/g, (match) => encodeURIComponent(match))

        const proxyReq = http.request(
          {
            hostname: target.hostname,
            port: target.port || (target.protocol === 'https:' ? 443 : 80),
            path: proxyPath, // 非ASCII字符已重新编码为百分号编码
            method: req.method,
            headers: {
              ...req.headers,
              host: target.host, // changeOrigin 等效
            },
          },
          (proxyRes) => {
            res.writeHead(proxyRes.statusCode || 200, proxyRes.headers)
            proxyRes.pipe(res)
          },
        )

        proxyReq.on('error', (err) => {
          console.error(`[proxy error] ${rawUrl}: ${err.message}`)
          if (!res.headersSent) {
            res.statusCode = 502
            res.setHeader('content-type', 'application/json')
            res.end(JSON.stringify({ message: `代理错误: ${err.message}` }))
          }
        })

        req.pipe(proxyReq)
      })
    },
  }
}

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), manualProxyPlugin()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    host: true,
    port: 5173,
    allowedHosts: true,
    strictPort: true,
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    chunkSizeWarningLimit: 1500,
  },
})
