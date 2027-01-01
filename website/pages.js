import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { universities } from './universities.js'

export function siteLicenses() {
  return ['LICENSE', 'node_modules/three/LICENSE'].map(path => readFileSync(path, 'utf8')).join('\n')
}

export const schoolPreviews = {
  name: 'school-previews',
  resolveId(id) {
    if (id === 'virtual:school-previews') return '\0school-previews'
  },
  load(id) {
    if (id !== '\0school-previews') return
    const imports = universities.filter(s => s.preview).map(({ slug }) => {
      const path = fileURLToPath(new URL('../schools/' + slug + '/landmark/preview.js', import.meta.url))
      return JSON.stringify(slug) + ': () => import(' + JSON.stringify(path.replaceAll('\\', '/')) + ')'
    })
    return 'export default {' + imports.join(',') + '}'
  },
}

export function schoolSites(catalog = universities) {
  const sites = new Map()
  const publicDir = fileURLToPath(new URL('./public/', import.meta.url))
  const posters = new Set(readdirSync(publicDir, { withFileTypes: true })
    .filter(entry => entry.isFile()).map(entry => entry.name))
  for (const school of catalog) {
    const { slug, name, location, poster, map, preview, detail, landmark } = school
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || sites.has(slug) || slug === 'assets' ||
        map !== '/' + slug || ![name, location, poster].every(value => typeof value === 'string' && value.trim()) ||
        (preview && (!landmark || !detail)) ||
        (detail && (!detail.startsWith(map + '/') || !/^[\w-]+\.html$/.test(detail.slice(map.length + 1))))) {
      throw Error('Invalid university entry: ' + slug)
    }
    for (const image of [poster, school.mapPoster, school.landmarkPoster]) {
      if (image === undefined) continue
      const file = typeof image === 'string' && image.replace(/^(?:\.\/|\/)/, '')
      if (!posters.has(file) || !/\.(?:webp|png|jpe?g|avif)$/i.test(file) || !statSync(join(publicDir, file)).size)
        throw Error('Invalid or missing poster for ' + slug + ': ' + image)
    }
    sites.set(slug, stagedSite(school))
  }
  return sites
}

function checkResources(data, map, file, files) {
  const base = new URL(map + '/', 'https://seemyuniversity.space')
  new HTMLRewriter().on('script[src], link[href], img[src]', {
    element(el) {
      if (el.tagName === 'link' && !/\b(stylesheet|modulepreload|preload|icon)\b/i.test(el.getAttribute('rel'))) return
      const src = el.getAttribute(el.tagName === 'link' ? 'href' : 'src')
      const url = new URL(src, base)
      if (url.protocol === 'data:' && el.tagName !== 'script') return
      if (url.origin !== base.origin || !url.pathname.startsWith(base.pathname) ||
          !Object.hasOwn(files, url.pathname.slice(base.pathname.length)))
        throw Error('Missing or non-local resource in ' + map + '/' + file + ': ' + src)
    },
  }).transform(data)
}

function stagedSite({ slug, map, detail }) {
  const root = fileURLToPath(new URL('../schools/' + slug + '/', import.meta.url))
  const files = JSON.parse(readFileSync(join(root, '.cloudflare-files.json'), 'utf8'))
  const required = ['index.html', 'licenses.txt']
  if (detail) required.push(detail.slice(map.length + 1))
  for (const file of required)
    if (!Object.hasOwn(files, file)) throw Error('Incomplete stage: ' + slug + '/' + file)

  function read(file) {
    if (!Object.hasOwn(files, file) ||
        !/^(?:assets\/)?[\w-]+(?:\.[\w-]+)*\.(?:js|css|html|txt|webp|bin|json|glb\.gz)$/.test(file))
      throw Error('Unexpected staged file: ' + file)
    const path = join(root, 'cloudflare-site', file)
    const { size } = statSync(path)
    if (!size || size > 25 * 1024 ** 2) throw Error('Empty or oversized asset: ' + slug + '/' + file)
    const data = readFileSync(path)
    if (createHash('sha256').update(data).digest('hex') !== files[file])
      throw Error('Stale asset: ' + slug + '/' + file)
    if (file === 'licenses.txt' && !data.toString().trim()) throw Error('Empty licenses.txt for ' + slug)
    if (file.endsWith('.html')) checkResources(data, map, file, files)
    if (file !== 'index.html') return data
    const html = data.toString()
    if (!html.includes('<head>') || /<base\b/i.test(html)) throw Error('Unexpected map head')
    return Buffer.from(html.replace('<head>', '<head><base href="' + map + '/">'))
  }
  return { files, read }
}
