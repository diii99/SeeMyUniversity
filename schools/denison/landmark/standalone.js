import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { strict as assert } from 'node:assert'

const { chapel } = JSON.parse(readFileSync('asset-list.json', 'utf8'))
const files = {}
for (const name of chapel) {
  const mime = name.endsWith('.glb') ? 'model/gltf-binary' : 'image/webp'
  files[name] = 'data:' + mime + ';base64,' + readFileSync('landmark/public/' + name).toString('base64')
}
const modules = existsSync('node_modules/three/LICENSE') ? 'node_modules/' : '../../node_modules/'
const read = (file) => readFileSync('dist/' + file, 'utf8')
const three = readFileSync(modules + 'three/LICENSE', 'utf8')
writeFileSync('dist/three-license.txt', three)
const notice = readFileSync('LICENSE', 'utf8') + '\n' + three
const page = read('index.html')
  .replace(/<script type="module" crossorigin src="(.+?)"><\/script>/, (_, path) => {
    const code = read(path).replaceAll('</script', '<\\/script')
    return '<script type="module">' + code + '</script>'
  })
  .replace(/<link rel="stylesheet" crossorigin href="(.+?)"\s*\/?>/, (_, path) =>
    '<style>' + read(path) + '</style>')
  .replace('</body>', () =>
    '<!-- ' + notice + ' --><script type="application/json" id="embedded">' +
    JSON.stringify(files) + '</script></body>')
assert(page.includes('<script type="module">') && page.includes('<style>') && page.includes('id="embedded"'))
writeFileSync('dist/Swasey-Chapel.html', page)
