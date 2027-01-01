import { describe, expect, test } from 'bun:test'
import worker from '../website/worker.js'
import { route } from '../website/routes.js'
import { schoolSites } from '../website/pages.js'

const domain = 'https://seemyuniversity.space'
const env = { ASSETS: { fetch: req => new Response(req.method + ' ' + req.url) } }
describe('directory routing', () => {
  for (const [path, asset] of [
    ['/', '/index.html'], ['/denison', '/denison/index.html'],
    ['/denison/Swasey-Chapel', '/denison/Swasey-Chapel.html'],
    ['/denison/Swasey-Chapel.html', '/denison/Swasey-Chapel.html'],
    ['/denison/map.json', '/denison/map.json'],
  ]) test(path, async () => {
    const res = await worker.fetch(new Request(domain + path + '?q=one'), env)
    expect(await res.text()).toBe('GET ' + domain + asset + '?q=one')
  })
  for (const path of ['/denison/', '/denison/index.html', '/denison']) {
    test('canonical HTTPS ' + path, async () => {
      const res = await worker.fetch(new Request('http://seemyuniversity.space' + path + '?a=1&b=2'), env)
      expect(res.status).toBe(308)
      expect(res.headers.get('location')).toBe(domain + '/denison?a=1&b=2')
    })
  }
  for (const path of ['/denison-other', '/denisonx/', '/studio/denison', '/unknown']) {
    test('reject ' + path, async () => {
      expect((await worker.fetch(new Request(domain + path), env)).status).toBe(404)
    })
  }
  test('additional schools and invalid catalog entries', () => {
    const other = [{ slug: 'other', map: '/other', detail: '/other/hall.html' }]
    expect(route('/other/hall', other)).toEqual({asset: '/other/hall.html'})
    expect(route('/other/', other)).toEqual({redirect: '/other'})
    expect(() => schoolSites([{slug: '../studio'}])).toThrow('Invalid university')
  })
})
