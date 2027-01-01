import { afterAll, expect, test } from 'bun:test'
import { createHash } from 'node:crypto'
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const root = mkdtempSync(join(tmpdir(), 'campus-stage-'))
afterAll(() => rmSync(root, { recursive: true, force: true }))
const website = join(root, 'website')
mkdirSync(join(website, 'public'), { recursive: true })
for (const name of ['pages.js', 'universities.js'])
  copyFileSync(new URL('../website/' + name, import.meta.url), join(website, name))
const { schoolSites } = await import(pathToFileURL(join(website, 'pages.js')).href)

const school = {
  slug: 'sample', map: '/sample', name: 'Sample University', location: 'Ohio',
  detail: '/sample/hall.html', landmark: 'Hall', poster: './campus.webp',
}
writeFileSync(join(website, 'public/campus.webp'), 'poster')
const folder = join(root, 'schools/sample')
const stage = join(folder, 'cloudflare-site')
mkdirSync(join(stage, 'assets'), { recursive: true })

function prepare(overrides = {}) {
  const files = {
    'index.html': '<head><script src="./assets/site-12345678.js?v=2"></script></head>',
    'hall.html': '<img src="data:image/webp;base64,YQ==">',
    'assets/site-12345678.js': 'void 0',
    'licenses.txt': 'School credits',
    ...overrides,
  }
  const manifest = {}
  for (const [file, data] of Object.entries(files)) {
    writeFileSync(join(stage, file), data)
    manifest[file] = createHash('sha256').update(data).digest('hex')
  }
  writeFileSync(join(folder, '.cloudflare-files.json'), JSON.stringify(manifest))
}

test('a complete school resolves local bundles and embedded images', () => {
  prepare()
  const site = schoolSites([school]).get('sample')
  expect(site.read('index.html').toString()).toContain('<base href="/sample/">')
  expect(site.read('hall.html').toString()).toContain('data:image/webp')
})

for (const key of ['poster', 'mapPoster', 'landmarkPoster']) {
  test('reject missing ' + key, () => {
    prepare()
    expect(() => schoolSites([{ ...school, [key]: './absent.webp' }])).toThrow(/absent.webp/)
  })
}

for (const [file, html] of [
  ['index.html', '<head><script type="module" src="./missing.js"></script></head>'],
  ['hall.html', "<link rel='stylesheet' href='/sample/missing.css'>"],
  ['hall.html', '<img src="missing.webp">'],
]) {
  test('reject an absent resource in ' + html, () => {
    prepare({ [file]: html })
    expect(() => schoolSites([school]).get('sample').read(file)).toThrow(/missing\./)
  })
}

test('reject empty license notices even with a matching digest', () => {
  prepare({ 'licenses.txt': '  ' })
  expect(() => schoolSites([school]).get('sample').read('licenses.txt')).toThrow(/licenses.txt/)
})

test('reject a staged asset above the shared 25 MiB limit', () => {
  prepare({ 'layer.bin': Buffer.alloc(25 * 1024 ** 2 + 1) })
  expect(() => schoolSites([school]).get('sample').read('layer.bin')).toThrow(/oversized asset/)
})

test('reject a script loaded outside the school package', () => {
  prepare({ 'index.html': '<head><script src="https://example.org/assets/site-12345678.js"></script></head>' })
  expect(() => schoolSites([school]).get('sample').read('index.html')).toThrow(/non-local resource/)
})
