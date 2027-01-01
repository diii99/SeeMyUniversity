// Diagnostic on the same Y-up meshes and road mask coordinates used by WebGL.
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { DoubleSide, Raycaster, Vector3, Sphere } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshBVH, acceleratedRaycast } from 'three-mesh-bvh'
import { prepareSite } from './site.js'
import { path, segments, finishSeconds } from './cart-route.js'
import { fitAprons, apronMesh } from './cart-paving.js'
import { insetMitchellBacking } from './mitchell-walls.js'
import { installCurtis } from './map-models.js'
const read = (name) => readFileSync(new URL('./public/' + name, import.meta.url))
export async function bakeDrive(audit) {
  const data = JSON.parse(read('map.json'))
  const base = (
    await new GLTFLoader().parseAsync(Uint8Array.from(gunzipSync(read('campus.glb.gz'))).buffer, '')
  ).scene
  const trees = prepareSite(base, data)
  installCurtis(base)
  insetMitchellBacking(base)
  for (const m of base.children) {
    m.material.side = DoubleSide
    m.raycast = acceleratedRaycast
    m.geometry.computeBoundingBox()
    m.geometry.boundsTree = new MeshBVH(m.geometry)
  }
  const land = base.children.filter((m) => data.ground[m.name])
  const walls = base.children.filter((m) => !data.ground[m.name])
  const r = new Raycaster(new Vector3(), new Vector3(0, -1, 0))
  r.firstHitOnly = true
  function ground(x, z) {
    r.ray.origin.set(x, 100, z)
    return r.intersectObjects(land, false)[0]?.point.y
  }
  // Only the Mitchell forecourt has a modeled slab above the road mask.
  const arrival = base.getObjectByName('block57')
  const aprons = fitAprons(ground, (x, z) => {
    r.ray.origin.set(x, ground(x, z) + 0.25, z)
    return r.intersectObject(arrival, false)[0]?.point.y
  })
  const joins = apronMesh(aprons)
  joins.material.side = DoubleSide
  joins.geometry.boundsTree = new MeshBVH(joins.geometry)
  joins.raycast = acceleratedRaycast
  walls.push(joins)
  function surface(x, z) {
    const y = ground(x, z)
    if (!Number.isFinite(y)) throw Error('Missing ground at ' + [x, z])
    if (x < 115 || x > 160 || z < -240 || z > -185) return y
    r.ray.origin.set(x, y + 0.25, z)
    return Math.max(y, r.intersectObjects([arrival, joins], false)[0]?.point.y ?? y)
  }
  const length = path.getLength(),
    n = Math.ceil(length * 4),
    step = length / n
  const at = (i) => path.getPointAt(Math.min(n, Math.max(0, i)) / n)
  const points = []
  const clamp = (i) => Math.max(0, Math.min(n, i))
  const sphere = new Sphere(new Vector3(), 0.8)
  const fail = (name, x, z) => {
    throw Error('Cart intersects ' + name + ' at ' + [x, z])
  }
  let maxBank = 0,
    maxTwist = 0,
    slab = 0
  for (let i = 0; i <= n; i++) {
    const { x, z } = at(i)
    const d = at(i + 2)
      .sub(at(i - 2))
      .normalize()
    const yaw = Math.atan2(-d.x, -d.z)
    const wheels = []
    for (const v of [0.755, -0.755])
      for (const u of [-0.503, 0.503])
        wheels.push(surface(x + d.x * v - d.z * u, z + d.z * v + d.x * u))
    const [fl, fr, bl, br] = wheels
    const y = (fl + fr + bl + br) / 4
    const pitch = Math.atan((fl + fr - bl - br) / 3.02)
    const roll = Math.atan((fr + br - fl - bl) / 2.012)
    if (surface(x, z) - ground(x, z) > 0.08) slab++
    maxBank = Math.max(maxBank, Math.abs(roll))
    maxTwist = Math.max(maxTwist, Math.abs(fl - fr - bl + br) / 4)
    for (const [a, b, , h] of trees)
      if ((x - a) ** 2 + (z + b) ** 2 < (0.9 + 0.017 * h) ** 2) fail('tree', x, z)
    for (const offset of [1.03, 1.47]) {
      sphere.center.set(x, y + offset, z)
      for (const m of walls)
        if (
          m.geometry.boundingBox.intersectsSphere(sphere) &&
          m.geometry.boundsTree.intersectsSphere(sphere)
        )
          fail(m.name, x, z)
    }
    points.push({ x, z, y, yaw, pitch, roll, wheels })
  }
  // Smooth body attitude separately from wheel travel. Unwrap headings before
  // averaging to keep the long turn near the courts continuous through north.
  const delta = (a) => Math.atan2(Math.sin(a), Math.cos(a))
  for (let i = 1; i <= n; i++) {
    const prev = points[i - 1].yaw
    points[i].yaw = prev + delta(points[i].yaw - prev)
  }
  function avg(i, key, w) {
    let total = 0
    for (let j = -w; j <= w; j++) total += points[clamp(i + j)][key] * (w + 1 - Math.abs(j))
    return total / (w + 1) ** 2
  }
  const speed = points.map((p, i) => {
    const bend = (points[clamp(i + 6)].yaw - points[clamp(i - 6)].yaw) / (12 * step)
    p.steer = Math.atan(1.51 * bend)
    return Math.min(
      6.3,
      Math.sqrt(1.65 / Math.max(0.001, Math.abs(bend))),
      6.8 - 10 * Math.abs(p.roll),
    )
  })
  speed[0] = speed[n] = 0
  // Brake before the bend, then accelerate away at a maximum of 1.3 m/s².
  for (let i = n - 1; i >= 0; i--)
    speed[i] = Math.min(speed[i], Math.sqrt(speed[i + 1] ** 2 + 2 * 1.65 * step))
  for (let i = 1; i <= n; i++)
    speed[i] = Math.min(speed[i], Math.sqrt(speed[i - 1] ** 2 + 2 * 1.3 * step))
  let t = 0
  const rows = points.map((p, i) => {
    if (i) t += (2 * step) / (speed[i - 1] + speed[i])
    return [
      t,
      p.x,
      avg(i, 'y', 2),
      p.z,
      p.yaw,
      avg(i, 'pitch', 4),
      avg(i, 'roll', 3),
      p.steer,
      avg(i, 'yaw', 13),
      avg(i, 'pitch', 13),
      ...p.wheels,
    ].map((x) => Math.round(x * 10000))
  })
  // Cut the original ride at the requested instant. Interpolate the partial
  // last station just as the player would, including camera and tyre heights.
  const finish = finishSeconds * 10000
  const end = rows.findIndex(row => row[0] >= finish)
  if (end < 1) throw Error('Tour cutoff outside original drive')
  const a = rows[end - 1], b = rows[end]
  const fraction = (finish - a[0]) / (b[0] - a[0])
  rows.length = end + 1
  rows[end] = a.map((value, i) => value + (b[i] - value) * fraction)
  const lastStep = step * fraction
  const stops = segments.map(([name, [[x, z]]]) => {
    const i = points.findIndex((p) => Math.hypot(p.x - x, p.z - z) < 0.2)
    if (i < 0 || i >= end) throw Error('Missing stop ' + name)
    return [name, rows[i][0] / 10000]
  })
  if (!slab || maxBank > 0.35 || maxTwist > 0.12 || !rows.every((a) => a.every(Number.isFinite)))
    throw Error('Check car contact data ' + [slab, maxBank, maxTwist])
  console.log(
    'Cart route · metres, stations, seconds, slab samples, max bank (rad), max twist (m)',
    (end - 1) * step + lastStep,
    rows.length,
    rows.at(-1)[0] / 10000,
    slab,
    maxBank,
    maxTwist,
  )
  const drive = { rows, stops, step, lastStep, aprons }
  if (audit) await audit({ drive, base, trees, land, walls, data, surface })
  return drive
}
