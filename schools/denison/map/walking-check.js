import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { strict as assert } from 'node:assert'
import { Vector3, DoubleSide, Raycaster, Sphere } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshBVH, acceleratedRaycast } from 'three-mesh-bvh'
import { prepareSite, station, burgStation } from './site.js'
import { places } from './places.js'
import { installCurtis } from './map-models.js'
const read = (name) => readFileSync(new URL('./public/' + name, import.meta.url))
const track = new Float32Array(Uint8Array.from(read('tour.bin')).buffer)
const data = JSON.parse(read('map.json'))
assert.equal(data.places.length, 74)
assert(!data.places.some((p) => p[0] === '579041879'))
assert.equal(data.trees.length, 1392)
assert.equal(track.length, 5760 * 7)
const loader = new GLTFLoader()
const load = async (name) =>
  (await loader.parseAsync(Uint8Array.from(gunzipSync(read(name + '.glb.gz'))).buffer, '')).scene
    .children
const meshes = await load('campus')
const trees = prepareSite(meshes[0].parent, data)
installCurtis(meshes[0].parent)
const arcades = meshes.filter(m => m.name === 'Curtis | open arcade')
assert.equal(arcades.length, 1)
assert.equal(arcades[0].geometry.index.count, (480 + 4) * 3)
for (const m of meshes) {
  m.material.side = DoubleSide
  m.raycast = acceleratedRaycast
  m.geometry.boundsTree = new MeshBVH(m.geometry)
}
const r = new Raycaster(new Vector3(), new Vector3(0, -1, 0))
function floorAt(p, h) {
  r.ray.origin.copy(p).setY(h)
  return r.intersectObjects(meshes, false)[0].point.y
}
import { walking } from './world.js'
import { flights } from './site.js'
import { CatmullRomCurve3 } from 'three'
const land = meshes.filter((m) => data.ground[m.name])
const { step } = walking(
  { children: meshes },
  land,
  meshes.filter((m) => !land.includes(m)),
  {
    blocked: (x, z) =>
      trees.some(([a, b, _, h]) => (a - x) ** 2 + (b + z) ** 2 < (0.25 + h * 0.017) ** 2),
  },
)
for (const [name, tile, pts] of [
  ...flights,
  ...[-3, 0, 3].map((x) => [
    'chapel' + x,
    'land8',
    [28, 22].map((y) => [x * 0.995 + y * 0.099, x * 0.099 - y * 0.995]),
  ]),
]) {
  for (const dir of [1, -1]) {
    const curve = new CatmullRomCurve3(pts.map(([x, y]) => new Vector3(x, 0, -y)))
    const n = Math.ceil(curve.getLength() / 0.04)
    const pos = (i) => {
      const t = dir > 0 ? i / n : 1 - i / n
      return curve
        .getPointAt(Math.max(0, Math.min(1, t)))
        .addScaledVector(
          curve.getTangentAt(t < 0 ? 0 : 1),
          t < 0 ? t * curve.getLength() : t > 1 ? (t - 1) * curve.getLength() : 0,
        )
    }
    let eye = pos(-5)
    eye.y = floorAt(eye, name.startsWith('chapel') ? 2 : 50) + 1.625
    for (let i = -4; i <= n + 5; i++)
      if (!step(eye, pos(i).sub(pos(i - 1)))) {
        assert.fail([name, dir, i, n, eye.toArray()].join(' '))
      }
  }
}

assert(places(data.places).some((p) => p.name === "Mr. Craig's workspace"))
console.log('Six flights and three clear portico lanes passed in both directions')

function traverse(label, grid, points, level) {
  const eye = grid(...points[0])
  eye.y = level + 1.625
  for (const point of points.slice(1)) {
    const target = grid(...point)
    const delta = target.clone().sub(eye).setY(0)
    const n = Math.ceil(delta.length() / 0.045)
    delta.divideScalar(n)
    for (let i = 0; i < n; i++) {
      assert(step(eye, delta), label + ' stopped at ' + eye.toArray() + ' towards ' + point + ' fraction ' + i/n)
    }
  }
}
const smith = (u,v) => new Vector3(-532.407+.989598*u+.14386*v,0,-65.769+.14386*u-.989598*v)
const c = Math.cos(.146203), s = Math.sin(.146203)
const curtis = (u,v) => new Vector3(-447.788+c*u+s*v,0,-51.286+s*u-c*v)
for (let i = 0; i <= 280; i++) {
  const v = 2.05 + i * .05
  for (const u of [-13.02, -12.85]) {
    const floor = floorAt(curtis(u,v), 11)
    assert(floor >= 9.342 && floor <= 9.369, 'Curtis joint ' + [u,v,floor])
  }
}
// Cross the former divider and each of the three former post locations.
for (const u of [-22.23, -17.6, -12.98]) {
  const line = [[u, 2.5], [u, 15.8]]
  traverse('Curtis span', curtis, line, 9.366)
  traverse('Curtis span reverse', curtis, line.reverse(), 9.366)
}
for (const v of [3.8, 6.5, 8.73, 10, 14.5]) {
  // The uphill end meets the retaining wall. Allow the walker's 0.32 m radius.
  const line = [[v === 14.5 ? -22.1 : -22.35, v], [-12.85, v]]
  traverse('Curtis bay', curtis, line, 9.366)
  traverse('Curtis bay reverse', curtis, line.reverse(), 9.366)
}
const bank = curtis(-22.1, 14.5).setY(9.366 + 1.625)
assert(!step(bank, new Vector3(-c, 0, -s).multiplyScalar(.05)), 'Curtis retaining wall')
console.log('Curtis arcade passed 562 joint probes, 16 traversals and the uphill wall stop')
for (const offset of [0,-.65,.65]) {
  const blue = [[-9,2.1+offset],[14.5,2.1+offset]]
  const yellow = [[-27,3.8+offset],[-6+offset,3.8+offset],[-6+offset,10+offset],[6,10+offset]]
  traverse('Smith',smith,blue,10.04)
  traverse('Smith reverse',smith,blue.reverse(),10.207)
  traverse('Curtis',curtis,yellow,9.33)
  traverse('Curtis reverse',curtis,yellow.reverse(),9.366)
}
const via = [[-9,2.1],[13,2.1],[15,.22],[27,.22],[44,.22],[54,.22],[60,1.75],[80,1.75],[80,7.9],[91,7.9]]
traverse('West Quad through route',smith,via,10.04)
traverse('West Quad return',smith,via.reverse(),9.366)
console.log('West Quad passages passed in both directions')


// Test the exported terrace, including the small table parts in the streamed layer.
for (const v of [-.7,.2,1.1,1.6]) {
  traverse('clear court',smith,[[14.5,v],[27,v]],10.207)
}
traverse('Smith landing',smith,[[27.8,12.5],[25.6,12.5],[25.6,14]],11.849)
const furniture = [...meshes]
for (const [name,x,y,X,Y] of data.detail) {
  if (x > -503 || X < -517 || y > 78 || Y < 72) continue
  const [m] = await load(name)
  m.material.side = DoubleSide
  m.raycast = acceleratedRaycast
  m.geometry.boundsTree = new MeshBVH(m.geometry)
  furniture.push(m)
}
for (const u of [17.4,20.7,24]) {
  const center = smith(u,12.5)
  r.ray.origin.copy(center).setY(13)
  assert(Math.abs(r.intersectObjects(furniture,false)[0].point.y - 12.654) < .002)
  for (const a of [-.71,.71]) for (const b of [-.337,.337]) {
    r.ray.origin.copy(smith(u+a,12.5+b)).setY(12.1)
    const heights = r.intersectObjects(furniture,false).map(h=>h.point.y)
    assert(heights.filter(h=>Math.abs(h-11.89)<.002).length >= 2, 'foot and deck contact')
    assert(Math.abs(heights[0]-11.89)<.002)
  }
}
console.log('Smith terrace, twelve feet and clear court passed')
for (const v of [10,11,11.8,12.5,13.7]) {
  const start = smith(27.8,v).setY(12.805)
  const direction = smith(25.5,v).setY(12.805).sub(start).normalize()
  const probe = new Raycaster(start,direction,0,2.3)
  assert.equal(probe.intersectObjects(furniture,false).length>0, v===10 || v===13.7,
    'Smith terrace rail at '+v)
}

