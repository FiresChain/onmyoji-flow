import { fileURLToPath, URL } from 'node:url'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'

import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

const normalizeBase = (value) => {
  if (!value || value === '/') return '/'
  const withLeadingSlash = value.startsWith('/') ? value : `/${value}`
  return withLeadingSlash.endsWith('/') ? withLeadingSlash : `${withLeadingSlash}/`
}

// Serve only the built theme pack. It never enters public/ or the release bundle.
const localThemes = {
  name: 'flow-local-themes',
  apply: 'serve',
  configureServer({ config, middlewares }) {
    const root = new URL('../onmyoji-data/dist/flow/themes/', import.meta.url)
    if (config.mode !== 'development' || !existsSync(new URL('catalog.json', root))) return

    config.env.VITE_FLOW_THEME_URL ||= '/flow/themes/catalog.json'
    const types = { json: 'application/json', jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }
    middlewares.use('/flow/themes', async (req, res, next) => {
      const file = req.url.split('?')[0].slice(1)
      if (file !== 'catalog.json' && !/^\d{4}\/[a-z0-9-]+\/[\w-]+\.(json|jpg|png|webp)$/.test(file)) {
        return next()
      }
      try {
        const bytes = await readFile(new URL(file, root))
        res.setHeader('Content-Type', types[file.split('.').pop()])
        res.setHeader('Cache-Control', 'no-store')
        res.end(bytes)
      } catch (error) {
        if (error.code !== 'ENOENT') return next(error)
        res.writeHead(404).end()
      }
    })
  },
}

// https://vitejs.dev/config/
export default defineConfig({
  base: normalizeBase(process.env.VITE_APP_BASE_URL || '/'),
  plugins: [
    vue(),
    localThemes,
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url))
    }
  }
})
