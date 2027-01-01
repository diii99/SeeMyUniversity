import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { strict as assert } from 'node:assert'
import { Vector3, DoubleSide, Raycaster, Sphere } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshBVH, acceleratedRaycast } from 'three-mesh-bvh'
import { alignDining, prepareSite, station, burgStation } from './site.js'
import { places } from './places.js'
import { installCurtis } from './map-models.js'
const read = (name) => readFileSync(process.argv[2] ? join(process.argv[2], name) : new URL('./public/' + name, import.meta.url))
const track = new Float32Array(Uint8Array.from(read('tour.bin')).buffer)
const data = JSON.parse(read('map.json'))
assert.equal(data.places.length, 74)
assert(!data.places.some((p) => p[0] === '579041879'))
assert.equal(data.trees.length, 1392)
assert.equal(track.length, 5760 * 7)
assert.deepEqual(data.walkStart, Array.from(track.subarray(0, 3)))
const loader = new GLTFLoader()
const load = async (name) =>
  (await loader.parseAsync(Uint8Array.from(gunzipSync(read(name + '.glb.gz'))).buffer, '')).scene
    .children
const meshes = await load('campus')
const trees = prepareSite(meshes[0].parent, data)
installCurtis(meshes[0].parent)
assert.equal(trees.length, 1381 + data.northTrees.length)
const names = places(data.places)
assert.equal(names.filter((p) => p.gate).length, 5)
assert.equal(new Set(names.map((p) => p.name)).size, 102)
for (const title of [
  'Slayter Hall Student Union',
  'Hoaglin Wellness Center',
  'Facilities Services',
  'Deeds Field – Piper Stadium',
  'Parking Garage',
  'Varsity Softball Field',
  'Baseball Field (Big Red Field)',
])
  assert.equal(names.filter((p) => p.name === title).length, 1, title)
for (const word of ['SLAYTER  HALL', 'H O A G L I N', 'WELLNESS CENTER', 'TAYLOR  HOUSE'])
  assert(
    data.signage.some(([, body, count]) => body === word && count > 500),
    word,
  )
// Protect the remaining authored inscriptions against missing, duplicated
// or transposed pieces, including converted type and separate metal letters.
const inscriptions = (layer) => data.signage.filter(([a]) => a === layer).map(([, b]) => b)
for (const hall of ['Pratt', 'Brown', 'Good', 'Myers'])
  assert.deepEqual(inscriptions(hall + ' entrance'), [hall.toUpperCase() + ' HALL'])
for (const hall of ['Shaw', 'East', 'Shepardson', 'Beaver', 'Sawyer'])
  assert.deepEqual(
    inscriptions(hall),
    Array(['Beaver', 'Sawyer'].includes(hall) ? 2 : 1).fill(hall.toUpperCase() + ' HALL'),
  )
for (const [layer, expected] of Object.entries({
  Slayter: ['SLAYTER  HALL'],
  Hoaglin: ['ANN & THOMAS', 'H O A G L I N', 'WELLNESS CENTER'].flatMap((line) => [line, line]),
  'Sunset entrance': ['Sunset House'],
  'Brownstone residences': ['HAYES HALL', 'WRIGHT HALL'],
  'Silverstein wings': ['SILVERSTEIN HALL', 'SILVERSTEIN HALL'],
  Herrick: ['HERRICK HALL / cast'],
  Higley: ['HIGLEY HALL'],
  Fellows: ['FELLOWS  HALL'],
  Ebaugh: ['EBAUGH LABORATORIES / cast'],
  'Bryant atrium': ['THE BRYANT ARTS CENTER'],
  'Taylor House': ['TAYLOR  HOUSE'],
  Eisner: ['MICHAEL D. EISNER CENTER'],
  'Observatory garden': ['Observatory nameplate'],
}))
  assert.deepEqual(inscriptions(layer).sort(), expected.sort(), layer)
for (const [layer, name] of [
  ['Entry screen', 'MITCHELLCENTER'],
  ['Mitchell lobby', 'DENISON'],
])
  assert.equal(
    inscriptions(layer)
      .map((label) => label.split(' ').at(-1)[0])
      .join(''),
    name,
  )
for (const line of ['DENISON LIBRARIES', 'WILLIAM HOWARD DOANE LIBRARY', 'MUDD LEARNING CENTER'])
  assert(inscriptions('Doane').includes(line))
for (const part of names.filter((p) => p.parent)) assert(names.some((p) => p.id === part.parent))
const lands = meshes.filter((m) => data.ground[m.name])
assert.equal(lands.length, 14)
const sample = (i) => new Vector3().fromArray(track, i * 7)
const ray = new Raycaster()
ray.firstHitOnly = true
const ground = meshes.find((m) => m.name === 'land3')
const stairs = meshes.find((m) => m.name === 'College Street steps')
stairs.material.side = DoubleSide
stairs.raycast = acceleratedRaycast
stairs.geometry.boundsTree = new MeshBVH(stairs.geometry)
function height(m, p) {
  ray.set(p.clone().setY(60), new Vector3(0, -1, 0))
  return ray.intersectObject(m, false)[0]?.point.y
}
for (const [x, y] of data.trees.filter((t) => t[1] < -200 && !trees.includes(t)))
  assert.equal(height(ground, new Vector3(x, 0, -y)), undefined)
const part = (name) => {
  const mesh = meshes.find((m) => m.name === name)
  assert(mesh, name)
  mesh.material.side = DoubleSide
  mesh.raycast = acceleratedRaycast
  mesh.geometry.boundsTree ??= new MeshBVH(mesh.geometry)
  return mesh
}
const common = part('Common'),
  hill = part('land4')
const position = (x, y) =>
  new Vector3(
    -208.35 + x * Math.cos(0.099) + y * Math.sin(0.099),
    0,
    -20 + x * Math.sin(0.099) - y * Math.cos(0.099),
  )
// Morgan's sloping court, including the expansion joints and the outer corners.
// Test terrain separately so a planter or bollard can't conceal a high spot.
const morgan = (u, v) =>
  new Vector3(-154 + u * Math.cos(0.099) + v * Math.sin(0.099), 0,
    -14.7 + u * Math.sin(0.099) - v * Math.cos(0.099))
const bed = part('MorganCourtBed')
const courtHill = part(Object.keys(data.ground).find((k) => data.ground[k][2] === 'Hill 0_0'))
for (let i = 0; i <= 404; i++) {
  const u = 11.891 + i * (32.077 - 11.891) / 404
  const top = -3.43258 - 0.042 * (u - 11.89)
  for (let j = 0; j <= 350; j++) {
    const p = morgan(u, -13.716 + j * 17.452 / 350)
    const support = height(bed, p)
    assert(Math.abs(top - support - 0.005) < 0.001)
    assert(support > height(courtHill, p) + 0.01)
  }
}
// Both pairs of upper doors must have paving continuous with the Common.
for (const door of [-1.414, -8.414]) {
  for (const offset of [-0.83, 0, 0.83]) {
    for (let i = 0; i <= 190; i++) {
      const t = i / 190
      const v = door + (door > -2 ? 1.316 * Math.min(1, (1 - t) * 2.5) : 0) + offset
      const p = morgan(-14.36 + 8.16 * t, v)
      const paving = height(common, p)
      assert(Math.abs(paving - 1.132) < 0.005 && paving > height(hill, p))
    }
  }
}
// Check the stacked structure independently of the camera and the hill.
for (const u of [-32, -12, 11, 32]) {
  const p = position(u, 10)
  assert(height(hill, p) < -9.2)
  for (const deck of [1.12, -2.55, -6.36, -9.2]) {
    ray.set(p.clone().setY(deck + 1.25), new Vector3(0, -1, 0))
    const h = ray.intersectObject(common, false)[0]?.point.y
    assert(Math.abs(h - deck) < 0.05, JSON.stringify({ deck, h, u }))
  }
}
for (const offset of [-0.77, 0, 0.77]) {
  const path = []
  // The last 2.2 m landing spans u = 7 to 9.2, before the apron widens.
  for (let v = 17; v < 21.02 + offset; v += 0.04) path.push(position(31 + offset, v))
  for (let u = 31 + offset; u > 8.1 + offset; u -= 0.04) path.push(position(u, 21.02 + offset))
  for (let v = 21.02 + offset; v < 28.09; v += 0.04) path.push(position(8.1 + offset, v))
  let previous = 1.12,
    drops = 0
  for (const p of path) {
    const top = height(common, p),
      grade = height(hill, p)
    assert(
      top > grade && Math.abs(top - previous) < 0.191,
      JSON.stringify({ p, top, grade, previous }),
    )
    if (previous - top > 0.1) drops++
    previous = top
  }
  assert.equal(drops, 48)
  assert(Math.abs(previous - height(hill, position(8.1 + offset, 28.14))) < 0.19)
}
for (const [name, x, y] of [
  ['Baseball', 376, 562],
  ['Softball', 262, 570],
  ['Facilities', 66, 747],
  ['Practice', 227, 475],
]) {
  const p = new Vector3(x, 0, -y)
  assert(height(part(name), p) > height(part('NorthGround'), p), name)
}
for (const [name, x, y, z] of [
  ['SouthTennis', 71.65, 252.85, -29.52],
  ['NorthTennis', 90.1, 338.25, -30.64],
  ['EastTennis', 147.5, 334.05, -32.21],
]) {
  const mesh = part(name + 'MeshNet')
  for (const sign of [-1, 1]) {
    ray.set(new Vector3(x, z + 2, -y), new Vector3(0, 0, sign))
    assert(Math.abs(ray.intersectObject(mesh)[0].distance - 18) < 0.15)
  }
}
assert(Math.abs(height(part('Piper'), new Vector3(-81.4, 0, -151.52)) + 26.22) < 0.03)
assert(Math.abs(height(part('Basketball'), new Vector3(15.13, 0, -245.18)) + 29.16) < 0.05)
for (const gate of names.filter((p) => p.gate)) {
  const p = new Vector3(gate.x, 0, gate.z)
  const start = new Vector3(gate.arrival[0], 0, gate.arrival[1])
  assert(start.distanceTo(p) < 8.1, gate.name)
  for (const point of [p, start])
    assert(
      lands.some((m) => Number.isFinite(height(m, point))),
      gate.name,
    )
}
for (const lateral of [-1.4, 0, 1.4]) {
  let last,
    max = 0,
    clearance = Infinity,
    steps = 0
  for (let i = 0; i < 1800; i++) {
    const p = station((i + 0.5) / 1800, lateral)
    const top = height(stairs, p)
    const grade = height(ground, p)
    assert(Number.isFinite(top + grade))
    clearance = Math.min(clearance, top - grade)
    if (last !== undefined) {
      max = Math.max(max, Math.abs(top - last))
      if (top - last > 0.01) steps++
    }
    last = top
  }
  console.log({ lateral, max, clearance, steps })
  assert(max <= 0.191 && clearance > 0 && steps > 90)
  for (const t of [0.00001, 0.99999]) {
    const p = station(t, lateral)
    const transition = height(stairs, p) - height(ground, p)
    console.log('end', t, transition)
    assert(transition > 0 && transition < 0.19)
  }
}
for (const key of ['GateBryant', 'GateBurg', 'GateMain', 'DiningWalk', 'PiperFenceMeshNet'])
  assert.equal(meshes.filter((m) => m.name === key).length, 1, key)
// The 2025 photograph shows an open asphalt bend and a low attached pier.
// Check the actual stone, both lamp fixtures and the full 20 foot road.
const monument = part('GateMain')
const gatePoint = (x, y, z) => new Vector3(
  130 + x*Math.cos(.057) + y*Math.sin(.057), -35.14+z,
  219.3 + x*Math.sin(.057) - y*Math.cos(.057))
const gateHeight = (x,y) => height(monument,gatePoint(x,y,0))+35.14
for (const side of [-1,1]) {
  for (const [x,z] of [[0,5.103],[5,4.511],[8,3.651],[10,3.249],[13,2.876]])
    assert(Math.abs(gateHeight(side*x,0)-z)<.001,'wall profile')
  assert(Math.abs(gateHeight(side*5.263,-.763)-3.11)<.002,'post lamp')
  assert(Math.abs(gateHeight(side*1.94,-1.79)-.53)<.002,'planter')
}
assert(Math.abs(gateHeight(-14.66,-.217)-2.382)<.002)
const poleNormal=-5.65/Math.hypot(1,.065)
const pole=[-17.15+.065*poleNormal, -3.94+.013*2.5**2+poleNormal]
assert(Math.abs(gateHeight(...pole)-4.56)<.002,'banner')
const entryLand=lands.find(m=>data.ground[m.name][2]==='Hill 0_-1')
const baseLevel=height(entryLand,gatePoint(...pole,0))+35.14
assert(baseLevel>-.57 && baseLevel<.48,'banner plinth off grade')
for (let t=0; t<=19.5; t+=.05) {
  const bend = (offset) => {
    const n=offset/Math.hypot(1,.026*t)
    return [-14.65-t+.026*t*n, -3.94+.013*t*t+n]
  }
  for (const v of [-3.04,0,3.04]) assert(Number.isNaN(gateHeight(...bend(v))),'drive blocked')
  if (t>=1) assert(Math.abs(gateHeight(...bend(3.58))-(1.421+.133*t))<.002,'coping break')
}
for (const [x,y] of [[-12.41,-12.82],[-8.99,-3.72]])
  assert(!Number.isFinite(gateHeight(x,y)),'disconnected pier')
const burg = part('Burg Street steps')
for (const offset of [-1.38, -0.9, 0, 0.9, 1.38]) {
  let peak = 0,
    low = Infinity,
    last,
    ends = []
  for (let i = 0; i <= 1400; i++) {
    const p = burgStation(Math.max(0.00001, Math.min(0.99999, i / 1400)), offset)
    const h = height(burg, p)
    const gap = h - height(ground, p)
    low = Math.min(low, gap)
    if (i === 0 || i === 1400) ends.push(gap)
    if (i > 0) peak = Math.max(peak, Math.abs(last - h))
    last = h
  }
  console.log('Burg', offset, peak, low, ends)
  assert(peak <= 0.191 && low > 0 && ends.every((gap) => gap > 0 && gap < 0.19))
}
const net = part('PiperFenceMeshNet')
const axis = new Vector3(Math.cos(0.074), 0, Math.sin(0.074)),
  normal = new Vector3(axis.z, 0, -axis.x)
const origin = new Vector3(-78.4, -26.29, -151.3)
for (const side of [-1, 1]) {
  for (const end of [-1, 1]) {
    const source = origin
      .clone()
      .addScaledVector(axis, 16 * end)
      .setY(-24.9)
    ray.set(source, normal.clone().multiplyScalar(side))
    assert(Math.abs(ray.intersectObject(net)[0].distance - 46.61) < 0.01)
    const arc = axis.clone().multiplyScalar(end).addScaledVector(normal, side).normalize()
    ray.set(source.addScaledVector(axis, 26 * end), arc)
    assert(Math.abs(ray.intersectObject(net)[0].distance - 46.61) < 0.05)
  }
  ray.set(origin.clone().setY(-19.1), axis.clone().multiplyScalar(side))
  assert(Math.abs(ray.intersectObject(net)[0].distance - 60) < 0.01)
  ray.set(origin.clone().setY(-24.9), normal.clone().multiplyScalar(side))
  assert.equal(ray.intersectObject(net).length, 0, 'Piper gate')
}
const apron = part('DiningWalk'),
  yard = part(Object.keys(data.ground).find((k) => data.ground[k][2] === 'Hill 1_0'))
let covered = 0
for (let i = 1; i <= 155; i++)
  for (let j = -20; j <= 20; j++) {
    const u = i * 0.05,
      v = j * 0.05
    const p = new Vector3(
      204.53431 - 0.7702 * u - 0.6378 * v,
      0,
      69.46966 - 0.6378 * u + 0.7702 * v,
    )
    if (!(height(apron, p) > height(yard, p))) covered++
  }
console.log('Dining covered', covered)
assert.equal(covered, 0)
// Sample both jambs and the centre of each exposed bottom sash on
// Huffman's dining elevation, in the original building axes.
for (const centre of [-11.542, -6.925, -2.308, 2.308, 11.542]) {
  const sill = centre > 8 ? 0.2225 : -3.205
  for (const offset of [-0.735, 0, 0.735]) {
    const v = centre + offset
    const p = new Vector3(
      229.6 - 0.7702 * 23.68 - 0.6378 * v,
      0,
      81.37 - 0.6378 * 23.68 + 0.7702 * v,
    )
    const h = height(yard, p)
    assert(h < sill, JSON.stringify({ centre, offset, sill, h }))
  }
}
const northOfBurg = part(Object.keys(data.ground).find((k) => data.ground[k][2] === 'Hill -1_0'))
for (let j = 0; j < 160; j++) {
  const p = new Vector3(-281.975 + 0.05 * j, 0, 150.001)
  const south = height(ground, p)
  const north = height(northOfBurg, p.setZ(149.999))
  assert(Math.abs(south - north) < 0.003)
}
// Check the installed panels individually. A single ray against the complete
// campus could hit a roof or balcony before reaching the sill or paving.
const doorMeshes = meshes.filter((m) => m.name.startsWith('Doors'))
const doorGround = [...lands, part('NorthGround')]
for (const mesh of [...doorMeshes, ...doorGround]) {
  part(mesh.name)
  mesh.geometry.computeBoundingBox()
}
const locations = new Set(data.doors.map((d) => d.id))
for (const [id, name] of data.places) {
  if (['386125788', '386125789', 'south-house'].includes(id)) {
    assert(!locations.has(id))
  } else if (['386126363', '579036989', '579036990'].includes(id)) {
    const halls = names.filter((p) => p.parent === id)
    assert(halls.length >= 2)
    for (const hall of halls) assert(locations.has(hall.id), hall.id)
  } else assert(locations.has(id), name)
}
for (const id of locations)
  assert(names.some((p) => p.id === id) || ['shed74','shed157'].includes(id), id)
assert.equal(new Set(data.doors.map((d) => d.id + '/' + d.aspect)).size, data.doors.length)
// Keep the rear viewpoints, but no estimated portals or aprons at these corners.
for (const [hall, x, z] of [
  ['Shaw Hall', 251.3311, 8.4636],
  ['Shepardson Hall', 308.2939, 8.0495],
  ['Beaver Hall', 286.4049, -26.6113],
  ['Sawyer Hall', 297.4476, -43.6481],
]) {
  const { id } = names.find((p) => p.name === hall)
  assert.deepEqual(data.doors.filter((d) => d.id === id).map((d) => d.aspect), ['rear'], hall)
  for (const mesh of doorMeshes)
    assert.equal(height(mesh, new Vector3(x, 0, z)), undefined, hall)
}
const olin = data.doors.filter((d) => d.id === '386125787')
assert.equal(olin.length, 2)
assert(olin.some((d) => d.aspect === 'side' && d.dx > 0.99))
assert(olin.some((d) => d.aspect === 'rear' && d.dz < -0.99))
const westEntries = data.doors.filter((d) => d.id === '386127022' && d.aspect === 'side')
assert.equal(westEntries.length,1)
const burke=westEntries[0], westShell=part('blockEisnerWest')
assert(burke.dx < -.99 && Math.abs(burke.floor+32.008)<.001)
assert(Math.hypot(burke.x+146.58931,burke.z-255.15458)<.002)
assert(burke.length>=12 && burke.width>=3.18)
const failures = []
const panels = []
let probes = 0
for (const [id, d] of data.doors.entries()) {
  const point = (u, v) => new Vector3(d.x + d.dx * u - d.dz * v, d.floor, d.z + d.dz * u + d.dx * v)
  const group = part(d.group)
  const tiles = doorGround.filter((m) => m.geometry.boundingBox.distanceToPoint(point(0, 0)) < 8)
  const error = (why, ...args) => {
    if (failures.at(-1)?.[0] !== id) failures.push([id, why, ...args.map((n) => n.toFixed(3))])
  }
  for (const e of data.doors.slice(0, id))
    if (Math.hypot(d.x - e.x, d.z - e.z) < 2) error('duplicate')
  // Save a grid of rays to test against the streamed trim and the base
  // separately. Include the centre joint between double leaves.
  const samples = []
  for (let k = -4; k <= 4; k++)
    for (let h = 0; h < 19; h++) {
      // Start at the landing so an uphill verge cannot mask the kick plate.
      const eye = point(1, k * d.width * 0.107).setY(d.floor + 0.23 + h * 0.1)
      const dir = new Vector3(-d.dx, 0, -d.dz)
      ray.set(eye, dir)
      const hit = ray.intersectObject(group)[0]
      if (!(hit?.distance > 0.35 && hit.distance < 1.11)) error('leaf', k, h)
      samples.push({ eye, dir, front: hit?.distance, back: Infinity })
    }
  panels.push({ id, samples, centre: point(0,0).setY(d.floor + 1.13) })
  const extent = d.half
  const across = Math.ceil(2 * extent / 0.05)
  const start = d===burke ? .21 : .56
  const along = Math.ceil((d.length - start) / 0.05)
  for (let i = 0; i <= across; i++) {
    let prev
    const v = (extent - 0.001) * (2 * i / across - 1)
    for (let j = 0; j <= along; j++) {
      const u = start + (d.length - start - .001) * j / along
      const p = point(u, v)
      // Start below the projecting pulls on the two west leaves.
      ray.set(p.clone().setY(d.floor + (d===burke ? .65 : 1.1)), new Vector3(0, -1, 0))
      const h = ray.intersectObject(group)[0]?.point.y
      const g = Math.max(...tiles.map((tile) => height(tile, p) ?? -Infinity))
      let bed=g
      if (d===burke && u<2.748) {
        // The upper landing spans the foundation cut. Probe the slab
        // below the apron from inside the recess, clear of the roof.
        ray.set(p.clone().setY(d.floor+.12),new Vector3(0,-1,0))
        bed=ray.intersectObject(westShell)[0]?.point.y
        if (!(Math.abs(bed-d.floor+.022)<.001 && Math.abs(h-bed-(.022-.0015*u))<.001))
          error('slab',u,v,bed)
      }
      if (!(h > g && h > bed && Number.isFinite(bed))) error('grade', u, v, h - bed)
      if (prev !== undefined && Math.abs(h - prev) > 0.05) error('slope', u, v, h - prev)
      prev = h
      probes++
    }
  }
}
console.log('Entry checks', data.doors.length, probes, JSON.stringify(failures))
assert.equal(failures.length, 0)


ray.far = 4
const sphere = new Sphere(new Vector3(), 0.28)
const floor = new Float64Array(5760).fill(-Infinity)
const hits = new Set()
let count = 0
// Inspect the delivered GLB colors, including nearby streamed pieces.
const knobel = new Map([
  [250, {rgb: [141, 85, 40], seen: 0}],
  [249, {rgb: [87, 65, 41], seen: 0}],
])
// Slayter forecourt in viewer metres. Count the collar separately from the fabric.
const flagFaces = { cloth: 0, stars: 0, collar: 0 }
const ropeContacts = new Set()
function checkFlag(g) {
  const p = g.attributes.position
  const a = new Vector3(), b = new Vector3(), c = new Vector3()
  const inside = (v) => v.x >= -218.4 && v.x <= -214.4 && v.z >= 42.3 && v.z <= 43.8
  for (let i = 0; i < g.index.count; i += 3) {
    if (!inside(a.fromBufferAttribute(p, g.index.getX(i))) ||
        !inside(b.fromBufferAttribute(p, g.index.getX(i + 1))) ||
        !inside(c.fromBufferAttribute(p, g.index.getX(i + 2)))) continue
    const low = Math.min(a.y, b.y, c.y), high = Math.max(a.y, b.y, c.y)
    if (Math.abs(low - 16.461) < .001 && Math.abs(high - 16.521) < .001) flagFaces.collar++
    if (Math.abs(low - 4.321) < .001 && Math.abs(high - 16.516) < .001) {
      // Both ends of the hoist must lie between opposite sides of the rope.
      for (const y of [14.39, 16.372]) for (const dx of [-1, 1]) {
        const probe = new Raycaster(new Vector3(-214.6507, y, 43.6457), new Vector3(dx, 0, 0))
        const hit = probe.ray.intersectTriangle(a, b, c, false, new Vector3())
        if (hit && hit.distanceTo(probe.ray.origin) < .012) ropeContacts.add([y, dx].join())
      }
    }
    if (low < 13.87 || high > 16.38) continue
    const area = b.sub(a).cross(c.sub(a)).length() / 2
    assert(area > 0, 'Collapsed Slayter flag face')
    if (area < 0.0007) flagFaces.stars++
    else flagFaces.cloth++
  }
}
async function check(mesh) {
  const g = mesh.geometry
  count += g.index.count / 3
  g.computeBoundingBox()
  const bb = g.boundingBox.clone().expandByScalar(4)
  if (bb.containsPoint(new Vector3(-216, 15, 43))) checkFlag(g)
  const {color, position: vertices} = g.attributes
  if (color?.itemSize === 4 && bb.min.x < -126 && bb.max.x > -176 && bb.min.z < 122 && bb.max.z > 85) {
    for (let i=0; i<color.count; i++) {
      const swatch = knobel.get(Math.round(color.getW(i) * 255))
      if (!swatch) continue
      const x = vertices.getX(i), z = vertices.getZ(i)
      if (x < -176 || x > -126 || z < 85 || z > 122) continue
      const values = [color.getX(i),color.getY(i),color.getZ(i)]
      assert(values.every((c,k) => Math.abs(Math.round(c*255) - swatch.rgb[k]) <= 1), 'Knobel masonry')
      swatch.seen++
    }
  }
  if (!mesh.name.startsWith('Doors') && !doorGround.includes(mesh)) {
    for (const panel of panels) {
      if (!bb.containsPoint(panel.centre)) continue
      g.boundsTree ??= new MeshBVH(g)
      for (const sample of panel.samples) {
        ray.set(sample.eye,sample.dir)
        const hit = g.boundsTree.raycastFirst(ray.ray,DoubleSide,0,4)
        if (hit) sample.back = Math.min(sample.back,hit.distance)
      }
    }
  }
  if (bb.max.x < -262 || bb.min.x > 99 || bb.min.z > 55 || bb.max.z < 12) return
  mesh.material.side = DoubleSide
  mesh.raycast = acceleratedRaycast
  for (let i = 0; i < 5760; i++) {
    const pos = sample(i)
    if (!bb.containsPoint(pos)) continue
    g.boundsTree ??= new MeshBVH(g)
    ray.ray.origin.copy(pos)
    ray.ray.direction.set(0, -1, 0)
    const h = ray.intersectObject(mesh, false)[0]
    if (h) floor[i] = Math.max(floor[i], h.point.y)
    for (const offset of [0, 0.27, 0.54, 0.81, 1.08]) {
      sphere.center.copy(pos)
      sphere.center.y -= offset
      if (g.boundsTree.intersectsSphere(sphere)) hits.add(mesh.name)
    }
  }
}
for (const m of meshes) await check(m)
const base = floor.slice()
for (const [name, x, y, X, Y, faces] of data.detail) {
  const [m] = await load(name)
  alignDining(m.parent)
  assert.equal(m.geometry.index.count, faces * 3)
  await check(m)
}
assert.deepEqual(flagFaces, { cloth: 70 * 39 * 2, stars: 50 * 2 * 8, collar: 32 * 2 }, 'Slayter flag')
assert.equal(ropeContacts.size, 4, 'Slayter flag detached from halyard')
for (const [tag, swatch] of knobel) assert(swatch.seen>30, 'Missing Knobel finish ' + tag)
const summary = (f) => {
  const eyes = Array.from(f, (h, i) => sample(i).y - h)
  const diff = Array.from(f, (h, i) => (i ? Math.abs(h - f[i - 1]) : 0))
  return {
    min: Math.min(...eyes),
    max: Math.max(...eyes),
    missing: eyes.filter((v) => !isFinite(v)).length,
    step: Math.max(...diff),
  }
}
const total = summary(floor)
for (const { id, samples } of panels) {
  const blocked = samples.filter((p) => p.back < p.front + 0.001)
  const missing = samples.filter((p) => p.back > 1.25)
  if (blocked.length || missing.length)
    console.log('Door visibility', id, blocked.length, 'without backing', missing.length)
  assert(!blocked.length && !missing.length, 'door panel ' + id)
}
console.log({ triangles: count, base: summary(base), total, hits: [...hits] })
assert(total.min >= 1.55 && total.max <= 1.7 && total.step <= 0.05 && !hits.size)
