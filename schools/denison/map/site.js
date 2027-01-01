import * as T from 'three'
import { MeshBVH, acceleratedRaycast } from 'three-mesh-bvh'

// Keep the original Blender export intact. Hill -1_-1 contains a second,
// disconnected component west of the Arts Quad (257 vertices, four trees).
export function prepareSite(base, data) {
  const hill = base.children.find((m) => data.ground[m.name]?.[2] === 'Hill -1_-1')
  const g = hill.geometry
  const pos = g.attributes.position
  const detached = (x, z) => x >= -378 && x <= -346 && z >= 208 && z <= 248
  const keep = []
  for (let i = 0; i < g.index.count; i += 3) {
    const face = g.index.array.subarray(i, i + 3)
    const count = face.reduce((n, j) => n + Number(detached(pos.getX(j), pos.getZ(j))), 0)
    if (!count) keep.push(...face)
    else if (count !== 3) throw Error('Unexpected connection to southwest parcel')
  }
  g.setIndex(keep)
  // Original USGS candidates retained in map.json. Suppress only direct
  // collisions with the garage, north stair, south court fence and Piper bleachers.
  const conflicts = new Set([
    '-166,34',
    '-188,38',
    '-224,40',
    '-251,44',
    '-38,197',
    '-110,203',
    '56,270',
  ])
  const trees = data.trees.filter(
    ([x, north]) => !detached(x, -north) && !conflicts.has([x, north].join(',')),
  )
  hill.material.side = T.DoubleSide
  hill.raycast = acceleratedRaycast
  g.boundsTree = new MeshBVH(g)
  const ray = new T.Raycaster(new T.Vector3(), new T.Vector3(0, -1, 0))
  ray.firstHitOnly = true
  const ground = (p) => {
    ray.ray.origin.set(p.x, 50, p.z)
    const hit = ray.intersectObject(hill, false)[0]
    if (!hit) throw Error('Missing stair grade at ' + p.toArray())
    return hit.point.y
  }
  base.add(
    stairs(ground, station, 'College Street steps'),
    stairs(ground, burgStation, 'Burg Street steps'),
  )
  for (const [name, tile, points] of flights) {
    const terrain = base.children.find((m) => m.name === tile)
    terrain.material.side = T.DoubleSide
    terrain.raycast = acceleratedRaycast
    terrain.geometry.boundsTree ??= new MeshBVH(terrain.geometry)
    const curve = new T.CatmullRomCurve3(points.map(([x, y]) => new T.Vector3(x, 0, -y)))
    const sample = (t, offset = 0) => {
      const d = curve.getTangentAt(t)
      return curve.getPointAt(t).addScaledVector(new T.Vector3(-d.z, 0, d.x), offset)
    }
    base.add(
      stairs(
        (p) => {
          ray.ray.origin.set(p.x, 50, p.z)
          return ray.intersectObject(terrain, false)[0].point.y
        },
        sample,
        name,
        Math.ceil(curve.getLength() / 0.31),
      ),
    )
  }
  alignDining(base)
  return trees.concat(data.northTrees)
}

// OSM way 386126966, smoothed around the bends. Terminate on the flatter
// section below Davis Plaza. Rise, going, piers and materials are illustrative.
const path = new T.CatmullRomCurve3(
  [
    [-159.44, 213.6],
    [-159.7, 196.3],
    [-169.1, 174.1],
    [-182.7, 158.7],
    [-189.8, 155.1],
    [-191.6, 152.8],
    [-191.6, 150.2],
  ].map(([x, z]) => new T.Vector3(x, 0, z)),
)
export function station(t, offset = 0) {
  const d = path.getTangentAt(t)
  return path.getPointAt(t).addScaledVector(new T.Vector3(-d.z, 0, d.x), offset)
}
const burgPath = new T.CatmullRomCurve3(
  [
    [-296.42, 179.85],
    [-295.2, 175.1],
    [-293.1, 167.4],
    [-289.6, 162.57],
    [-277.9, 151.84],
  ].map(([x, z]) => new T.Vector3(x, 0, z)),
)
export function burgStation(t, offset = 0) {
  const d = burgPath.getTangentAt(t)
  return burgPath.getPointAt(t).addScaledVector(new T.Vector3(-d.z, 0, d.x), offset)
}
// Estimated centre lines in campus east/north metres, low end first.
export const flights = [
  [
    'Crawford descent',
    'land12',
    [
      [271, 131.4],
      [284, 134],
      [292, 134.8],
      [302, 132.3],
      [307, 132.9],
    ],
  ],
  [
    'North lot descent',
    'land12',
    [
      [244, 116.9],
      [254, 115],
      [262, 112.7],
      [266, 113],
    ],
  ],
  [
    'Sawyer descent',
    'land12',
    [
      [226, 52],
      [240, 56.2],
      [253, 52.5],
      [268, 46.8],
    ],
  ],
  [
    'Beaver descent',
    'land12',
    [
      [222, 47],
      [221.6, 33],
      [226, 19],
      [231, 6],
      [234, -2],
    ],
  ],
  [
    'East Hall steps',
    'land12',
    [
      [270.3, -79.7],
      [265, -76],
      [260, -73.6],
    ],
  ],
  [
    'Piper steps',
    'land4',
    [
      [-170, 103],
      [-171, 100.4],
      [-179.8, 93],
      [-183.6, 85],
      [-182.8, 81],
      [-179.9, 72],
      [-180.5, 65],
    ],
  ],
]

// The exported west glazing spans corners 18–0. Seat it on 19–0.
// Separate near and far batches share the same survey frame.
export function alignDining(group) {
  const c = Math.cos(0.146203),
    s = Math.sin(0.146203)
  for (const mesh of group.children) {
    const g = mesh.geometry
    g.computeBoundingBox()
    if (
      g.boundingBox.min.x > -464 ||
      g.boundingBox.max.x < -478 ||
      g.boundingBox.max.z < -84 ||
      g.boundingBox.min.z > -51
    )
      continue
    const p = g.attributes.position
    let changed = false
    for (let i = 0; i < p.count; i++) {
      const h = p.getY(i)
      if (h < 13.369 || h > 16.801) continue
      const x = p.getX(i) + 447.788,
        y = -p.getZ(i) - 51.286
      const u = x * c - y * s,
        v = x * s + y * c
      const length = Math.hypot(3.42, 28.81)
      const t = ((u + 25.94) * 3.42 - (v - 28.81) * 28.81) / length
      const depth = ((u + 25.94) * 28.81 + (v - 28.81) * 3.42) / length
      if (t < -0.036 || t > length + 0.036 || depth < -0.005 || depth > 0.263) continue
      // Clear the solid backing on edge 19 by 10 mm.
      const a = -22.52 - 0.27 + depth,
        b = 28.81 * (1 - t / length)
      p.setXYZ(i, -447.788 + c * a + s * b, h, -51.286 + s * a - c * b)
      changed = true
    }
    if (changed) {
      g.computeBoundingBox()
      g.computeBoundingSphere()
    }
  }
}

function stairs(ground, sample, name, segments) {
  const vertices = [],
    colors = []
  const stone = new T.Color(0xd8c5a4),
    edge = new T.Color(0xf2e1bf)
  const riser = new T.Color(0x967457)

  function quad(a, b, c, d, color) {
    for (const p of [a, b, c, a, c, d]) {
      vertices.push(p.x, p.y, p.z)
      colors.push(color.r, color.g, color.b)
    }
  }
  function slab(a, b, c, d, top, bottom, color, side) {
    const upper = [a, b, c, d].map((p) => p.clone().setY(top))
    const lower = upper.map((p) => p.clone().setY(bottom))
    quad(...upper, color)
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      if (i === 0 && side === riser) {
        const l = upper[i].clone().setY(top - 0.025),
          r = upper[j].clone().setY(top - 0.025)
        quad(upper[i], l, r, upper[j], edge)
        quad(l, lower[i], lower[j], r, side)
      } else quad(upper[i], lower[i], lower[j], upper[j], side)
    }
  }
  const count =
    segments ??
    (sample === station
      ? Math.ceil(path.getLength() / 0.47)
      : Math.ceil(burgPath.getLength() / 0.345))
  const rows = Array.from({ length: count + 1 }, (_, i) => {
    const section = [-1.65, -1.45, 0, 1.45, 1.65].map((x) =>
      sample(i / count, segments ? x * 0.64 : x),
    )
    return { section, grade: Math.max(...section.map(ground)) }
  })
  const tops = rows.slice(1).map((row, i) => Math.max(row.grade, rows[i].grade) + 0.035)
  // Carry high spots downhill so no riser exceeds a walking step.
  for (let i = tops.length - 2; i >= 0; i--) tops[i] = Math.max(tops[i], tops[i + 1] - 0.19)
  for (let i = 0; i < count; i++) {
    const a = rows[i].section,
      b = rows[i + 1].section,
      h = tops[i]
    slab(a[1], a[3], b[3], b[1], h, h - 1.6, stone, riser)
    for (const j of [0, 3]) slab(a[j], a[j + 1], b[j + 1], b[j], h + 0.14, h - 1.6, edge, stone)
  }
  const iron = new T.Color(0x353735)
  function rail(a, b) {
    const axis = b.clone().sub(a).normalize()
    const u = new T.Vector3(1, 0, 0).cross(axis).normalize()
    const v = axis.clone().cross(u)
    const ring = (point, i) =>
      point
        .clone()
        .addScaledVector(u, 0.033 * Math.cos((i * Math.PI) / 4))
        .addScaledVector(v, 0.033 * Math.sin((i * Math.PI) / 4))
    for (let i = 0; i < 8; i++) quad(ring(a, i), ring(a, i + 1), ring(b, i + 1), ring(b, i), iron)
  }
  for (const side of [-1, 1]) {
    let last
    for (let i = 0; i < count; i++) {
      const base = sample((i + 0.5) / count, side * (segments ? 0.992 : 1.55)).setY(tops[i] + 0.13)
      const handle = base.clone().setY(tops[i] + 1.01)
      if (i % 4 === 0 || i === count - 1) rail(base, handle)
      if (last) rail(last, handle)
      last = handle
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.setIndex(Array.from({ length: vertices.length / 3 }, (_, i) => i))
  const mesh = new T.Mesh(geo)
  mesh.name = name
  return mesh
}
