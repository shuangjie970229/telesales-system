import { fileURLToPath } from 'node:url'
import path from 'node:path'

const here = path.dirname(fileURLToPath(import.meta.url))

/** @type {import('tailwindcss').Config} */
export default {
  content: [
    path.resolve(here, 'index.html'),
    path.resolve(here, 'src/**/*.{ts,tsx}'),
  ],
  theme: {
    extend: {
      colors: {
        paper: '#F6F4F0',
        surface: '#FFFDF8',
        surface2: '#FBFAF8',
        ink: '#1F1B16',
        ink2: '#5E554A',
        ink3: '#7B7266',
        line: '#E2DED7',
        line2: '#D1CBC1',
        accent: '#8C6A43',
        accent2: '#6F5233',
        wash: '#F0E9DE',
        deep: '#1E2A33',
        ok: '#2F6B54',
        warn: '#9A5B32',
        err: '#9B3D3D',
      },
      fontFamily: {
        sans: ['"PingFang SC"', '"Microsoft YaHei"', '"Segoe UI"', 'Arial', 'sans-serif'],
        mono: ['"SFMono-Regular"', 'Consolas', 'ui-monospace', 'monospace'],
      },
      fontSize: {
        '2xs': ['11px', { lineHeight: '16px' }],
      },
      boxShadow: {
        sheet: '0 1px 0 0 #E2DED7',
        pop: '0 12px 32px -12px rgba(31,27,22,0.28)',
      },
    },
  },
  plugins: [],
}
