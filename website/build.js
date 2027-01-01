import { build } from 'vite'
import { mkdir, writeFile, readdir } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { schoolPreviews, schoolSites, siteLicenses } from './pages.js'

const sites = schoolSites()
await build({ root: 'website', base: '/', plugins: [schoolPreviews], build: { outDir: '../dist', emptyOutDir: true } })
for (const [slug, site] of sites) {
  for (const file of Object.keys(site.files)) {
    const bytes = site.read(file)
    const target = join('dist', slug, file)
    await mkdir(dirname(target), { recursive: true })
    await writeFile(target, bytes)
  }
}
await writeFile('dist/licenses.txt', siteLicenses())
const headers = ['/*', '  X-Content-Type-Options: nosniff', '  Referrer-Policy: strict-origin-when-cross-origin']
for (const path of ['assets', ...Array.from(sites.keys(), slug => slug + '/assets')]) {
  const files = await readdir(join('dist', path))
  if (!files.every(f => /-[\w-]{8,}\.[\w]+$/.test(f))) throw Error('Unversioned asset in ' + path)
  headers.push('/' + path + '/*', '  Cache-Control: public, max-age=31536000, immutable')
}
await writeFile('dist/_headers', headers.join('\n') + '\n')
