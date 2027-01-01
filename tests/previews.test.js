import { expect, test } from 'bun:test'
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { build } from 'vite'

test('the homepage only ships previews enabled in the catalog', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'school-previews-'))
  try {
    const root = join(dir, 'website')
    mkdirSync(root)
    for (const name of ['home.js', 'pages.js'])
      copyFileSync(new URL('../website/' + name, import.meta.url), join(root, name))
    writeFileSync(join(root, 'universities.js'), `export const universities = [
      { slug: 'listed', preview: true }, { slug: 'disabled', preview: false }
    ]`)
    for (const slug of ['listed', 'disabled', 'draft']) {
      const folder = join(dir, 'schools', slug, 'landmark')
      mkdirSync(folder, { recursive: true })
      writeFileSync(join(folder, 'preview.js'), `export function miniature() { return 'model-${slug}' }`)
    }
    const { schoolPreviews } = await import(pathToFileURL(join(root, 'pages.js')).href)
    const { output } = await build({
      root, configFile: false, plugins: [schoolPreviews], logLevel: 'silent',
      build: { write: false, rollupOptions: { input: join(root, 'home.js') } },
    })
    const code = output.map(chunk => chunk.code).join('\n')
    expect(code).toContain('model-listed')
    expect(code).not.toContain('model-disabled')
    expect(code).not.toContain('model-draft')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
