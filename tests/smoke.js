import { createHash } from 'node:crypto'
import { readFile, readdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
const base = new URL(process.argv[2] || 'http://127.0.0.1:14296/')
const hash = b => createHash('sha256').update(b).digest('hex')
const index = (await readdir('dist/assets')).find(f => /^index-.*\.js$/.test(f))
const map = (await readdir('dist/denison/assets')).find(f => f.endsWith('.js'))
const paths = [
  ['/', '/index.html'], ['/licenses.txt'], ['/denison', '/denison/index.html'],
  ['/favicon.ico'], ['/SeeMyUniversity-Charcoal-Stone.svg'],
  ['/denison/Swasey-Chapel','/denison/Swasey-Chapel.html'],
  ['/denison/Swasey-Chapel.html'], ['/denison/map.json'], ['/denison/licenses.txt'],
  ['/assets/' + index], ['/denison/assets/' + map],
  ['/denison/?from=test', 308], ['/denison/index.html?from=test', 308],
  ['/denisonx', 404], ['/denison/missing', 404], ['/denison/tour.bin', 404], ['/studio/denison/', 404],
  ['/schools/denison/blender/Campus.blend', 404], ['/.env.local', 404]
]
for (const [path, expected = path] of paths) {
  const r = await fetch(new URL(path, base), {redirect: 'manual',signal:AbortSignal.timeout(35000)})
  console.log(r.status, path)
  if (typeof expected === 'number') {
    assert.equal(r.status, expected)
    if (expected === 308) assert.equal(new URL(r.headers.get('location'),base).href,base.origin+'/denison?from=test')
  } else {
    assert.equal(r.status, 200)
    assert.equal(hash(new Uint8Array(await r.arrayBuffer())),hash(await readFile('dist'+expected)),path)
    if (path.includes('/assets/')) assert.match(r.headers.get('cache-control'),/immutable/)
  }
}
