// The movie renderer uses the original grove directly. Only Vite builds the
// interactive edition, with the two Olin replacements in the foliage layer.
import { readFileSync } from 'node:fs'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { cartParts } from './cart-model.js'
import { defineConfig } from 'vite'
import { fileURLToPath } from 'node:url'
import { bakeDrive } from './cart-check.js'
import { branding } from '../branding.js'

export default defineConfig({
  build: { copyPublicDir: false },
  plugins: [
    branding,
    {
      name: 'check-visitor-cart',
      apply: 'build',
      async buildStart() {
        const bytes = readFileSync(new URL('./cart/VisitorCart.glb', import.meta.url))
        const { scene } = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '')
        cartParts(scene)
      },
    },
    {
      name: 'campus-cart',
      resolveId(id) {
        if (id === 'virtual:cart-drive') return '\0cart-drive'
      },
      async load(id) {
        if (id !== '\0cart-drive') return
        for (const name of ['campus.glb.gz', 'map.json'])
          this.addWatchFile(fileURLToPath(new URL('./public/' + name, import.meta.url)))
        return 'export default ' + JSON.stringify(await bakeDrive())
      },
    },
    {
      name: 'campus-landscape',
      enforce: 'pre',
      transform(code, id) {
        if (id.endsWith('/map/world.js')) {
          const anchor = '  const trees = prepareSite(base, data)'
          if (!code.includes(anchor)) this.error('Review Curtis integration')
          return (
            "import { installCurtis } from './map-models.js'\n" +
            "import { insetMitchellBacking } from './mitchell-walls.js'\n" +
            "import { apronMesh } from './cart-paving.js'\nimport drive from 'virtual:cart-drive'\n" +
            code.replace(
              anchor,
              anchor + '\n  installCurtis(base)\n  insetMitchellBacking(base)\n  base.add(apronMesh(drive.aprons))',
            )
          )
        }
        if (!id.endsWith('/map/trees.js')) return
        // Keep the checked film module byte-identical. Install the new pair
        // after seeding, before the first view-dependent tree selection.
        const start = '  let last = new T.Vector3('
        const collision = 'blocked: (x, z) => trees.some('
        if (!code.includes(start) || !code.includes(collision))
          this.error('Review grove integration')
        return (
          "import { installOlin } from './map-grove.js'\n" +
          code
            .replace(
              start,
              '  const atOlin = installOlin(scene, root, trees, trunk, canopy)\n' + start,
            )
            .replace(collision, 'blocked: (x, z) => atOlin(x, z) || trees.some(')
        )
      },
    },
  ],
})
