import { extname } from 'node:path'
import { defineConfig } from 'vite'
import { route } from './routes.js'
import { schoolPreviews, schoolSites, siteLicenses } from './pages.js'

const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.webp': 'image/webp',
  '.txt': 'text/plain; charset=utf-8',
}

export default defineConfig({
  root: 'website',
  appType: 'mpa',
  server: { fs: { allow: ['website', 'schools', 'node_modules'].map(p => process.cwd() + '/' + p) } },
  plugins: [schoolPreviews, {
    name: 'school-maps',
    configureServer(server) {
      const sites = schoolSites()
      server.middlewares.use((req, res, next) => {
        const [path] = req.url.split('?')
        if (path === '/licenses.txt') {
          res.setHeader('Content-Type', types['.txt'])
          return res.end(siteLicenses())
        }
        const target = route(path)
        if (target?.redirect) {
          res.writeHead(308, { Location: target.redirect + req.url.slice(path.length) })
          return res.end()
        }
        const slug = path.split('/')[1]
        const site = sites.get(slug)
        if (!site) return next()
        const file = target.asset.slice(slug.length + 2)
        if (!Object.hasOwn(site.files, file)) {
          res.writeHead(404)
          return res.end()
        }
        const bytes = site.read(file)
        res.writeHead(200, {
          'Content-Type': types[extname(file)] || 'application/octet-stream',
          'Content-Length': bytes.length,
        })
        res.end(req.method === 'HEAD' ? undefined : bytes)
      })
    },
  }],
})
