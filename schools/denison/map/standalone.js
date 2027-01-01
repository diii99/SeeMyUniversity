/** Make the local map portable without replacing HTTP streaming in index.html. */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { strict as assert } from 'node:assert'

const modules = existsSync('node_modules/three/LICENSE') ? 'node_modules/' : '../../node_modules/'
const read = (file) => readFileSync('dist/' + file, 'utf8')
const notices = ['LICENSE', modules + 'three/LICENSE', modules + 'three-mesh-bvh/LICENSE']
  .map((path) => readFileSync(path, 'utf8'))
  .join('\n')
writeFileSync('dist/licenses.txt', notices)
const { campus } = JSON.parse(readFileSync('asset-list.json', 'utf8'))
const map = JSON.parse(readFileSync('map/public/map.json', 'utf8'))
const layers = map.detail.map(([name]) => name)
const masks = Object.keys(map.ground)
assert(layers.length && new Set(layers).size === layers.length)
assert(layers.every((name) => typeof name === 'string' && /^near\d+$/.test(name)))
assert(masks.length && masks.every((name) => /^land\d+$/.test(name)))
const assets = [...campus, ...layers.map((k) => k + '.glb.gz'), ...masks.map((k) => k + '.webp')]
const files = {}
for (const name of assets.sort()) {
  const mime = name.endsWith('.webp') ? 'image/webp' : 'application/octet-stream'
  const bytes = readFileSync('map/public/' + name)
  writeFileSync('dist/' + name, bytes)
  files[name] = 'data:' + mime + ';base64,' + bytes.toString('base64')
}
const html = read('index.html')
  .replace(
    /<script type="module" crossorigin src="(.+?)"><\/script>/,
    (_, path) =>
      '<script type="module">' + read(path).replaceAll('</script', '<\\/script') + '</script>',
  )
  .replace(
    /<link rel="stylesheet" crossorigin href="(.+?)"\s*\/?>/,
    (_, path) => '<style>' + read(path) + '</style>',
  )
  .replace(
    '</body>',
    () =>
      '<!-- ' +
      notices +
      ' --><script type="application/json" id="data">' +
      JSON.stringify(files) +
      '</script></body>',
  )
assert(
  files['map.json'] &&
    files['campus.glb.gz'] &&
    html.includes('<script type="module">') &&
    html.includes('<style>'),
)
writeFileSync('dist/Denison-Campus.html', html)
