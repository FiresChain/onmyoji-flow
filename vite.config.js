import { fileURLToPath, URL } from 'node:url'
import { createHash } from 'node:crypto'
import { artVersion } from './src/utils/artVersion.js'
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

// Only the standalone build has a server for these files. Keep ?inline
// for the component library and the self-contained original-template builder.
const digest = bytes => createHash('sha256').update(bytes).digest('hex').slice(0, 20)
const covers = new Set(['dream-flight', 'snow-letter', 'tide', 'mirror-moon', 'eclipse', 'summit', 'feather'])
let buildEnv
const standaloneArt = {
  name: 'flow-standalone-art',
  apply: 'build',
  enforce: 'pre',
  async load(id) {
    const art = id.match(/\/src\/configs\/(pvpArt|originals\/art)\/([\w-]+\.(?:webp|png))\?inline$/)
    if (!art) return
    const source = await readFile(id.split('?')[0])
    const version = artVersion(source.toString('base64'))
    const name = art[1] + '/' + art[2]
    const hash = digest(source)
    this.emitFile({ type: 'asset', fileName: `theme-art/v1/${hash}/${name}`, source })
    let thumb
    if (art[2].endsWith('.webp') && (art[1] === 'originals/art' || covers.has(art[2].split('.')[0]))) {
      const { default: sharp } = await import('sharp')
      const preview = await sharp(source).resize({ width: 240, withoutEnlargement: true }).webp({ quality: 72 }).toBuffer()
      thumb = digest(preview)
      this.emitFile({ type: 'asset', fileName: `theme-art/v1/${thumb}/previews/${name}`, source: preview })
    }
    return `import { registerArt } from "@/utils/builtinArt"; export default registerArt(...${JSON.stringify([name,hash,version,thumb])})`
  },
  configResolved(config) {
    buildEnv = config.env
  },
  transformIndexHtml() {
    const root = (buildEnv.VITE_ASSET_BASE_URL || 'https://onmyoji-assets.fireschain.org').replace(/\/+$/, '')
    return [root + '/assets/catalog.json', buildEnv.VITE_FLOW_THEME_URL || root + '/flow/themes/catalog.json']
      .map(href => ({ tag: 'link', attrs: { rel: 'preload', as: 'fetch', crossorigin: 'anonymous', href }, injectTo: 'head-prepend' }))
  },
}

// https://vitejs.dev/config/
export default defineConfig({
  base: normalizeBase(process.env.VITE_APP_BASE_URL || '/'),
  plugins: [
    vue(),
    localThemes,
    standaloneArt,
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url))
    }
  }
})
