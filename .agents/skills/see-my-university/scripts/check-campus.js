// Run with Bun from a SeeMyUniversity checkout after bun run build.
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const [slug, ...extra] = process.argv.slice(2)
if (extra.length) throw Error('Usage: bun check-campus.js [school-slug]')
const website = file => import(pathToFileURL(resolve('website', file)).href)
const { universities } = await website('universities.js')
const { schoolSites } = await website('pages.js')
const { route } = await website('routes.js')

const schools = universities.filter(s => slug === undefined || s.slug === slug)
if (!schools.length) throw Error(slug ? 'Unknown campus: ' + slug : 'Empty university catalog')
const sites = schoolSites(schools)

function inventory(dir, prefix = '') {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const name = prefix + entry.name
    if (entry.isDirectory()) return inventory(join(dir, entry.name), name + '/')
    if (!entry.isFile()) throw Error('Unexpected entry: ' + join(dir, entry.name))
    return [name]
  })
}

for (const school of schools) {
  const { slug, map, detail, poster, mapPoster, landmarkPoster } = school
  const site = sites.get(slug)
  const dir = join('dist', slug)
  const files = Object.keys(site.files).sort()
  assert.deepEqual(inventory(dir).sort(), files, 'Built file list differs from the manifest for ' + slug)
  for (const name of files) {
    // read() verifies the stage digest and applies the same base URL as the builder.
    const expected = site.read(name)
    if (!readFileSync(join(dir, name)).equals(expected)) throw Error('Stale build: ' + slug + '/' + name)
  }
  for (const image of new Set([poster, mapPoster, landmarkPoster].filter(Boolean))) {
    const source = readFileSync(join('website/public', image))
    if (!readFileSync(join('dist', image)).equals(source)) throw Error('Stale poster: ' + image)
  }
  assert.equal(route(map)?.asset, map + '/index.html')
  for (const suffix of ['/', '/index.html']) assert.equal(route(map + suffix)?.redirect, map)
  if (detail) {
    assert.equal(route(detail)?.asset, detail)
    assert.equal(route(detail.slice(0, -5))?.asset, detail)
  }
  console.log(slug + ': verified ' + files.length + ' files, posters and routes')
}
