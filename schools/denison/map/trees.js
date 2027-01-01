import * as T from 'three'
import { sprayTexture } from '../landmark/landscape.js'

export function grove(scene, points, capacity=230) {
  let seed = 32
  function rand() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const root = new T.Group()
  scene.add(root)
  const obj = new T.Object3D()
  const palette = [
    0x6a882d, 0x4b712c, 0x71913b, 0x92a542, 0x3d652d, 0x42602e, 0x859435, 0x57742a, 0x758d2a, 0x9c9329,
  ]
  function batch(geo, mat, count) {
    const mesh = new T.InstancedMesh(geo, mat, count)
    mesh.frustumCulled = false
    mesh.castShadow = mesh.receiveShadow = true
    root.add(mesh)
    return mesh
  }
  const bark = new T.MeshLambertMaterial({ color: 0x584335 })
  const trunk = batch(new T.CylinderGeometry(0.009, 0.017, 0.8, 7), bark, points.length)

  const lobes = new T.IcosahedronGeometry(1, 1)
  const verts = lobes.attributes.position
  const shade = []
  for (let i = 0; i < verts.count; i++) {
    const v = new T.Vector3().fromBufferAttribute(verts, i)
    const bump = Math.sin(v.x * 29 + v.z * 68 + v.y * 15) * 0.12
    const c = 0.76 + v.y * 0.22 + bump
    shade.push(c, c, c)
    verts.setXYZ(i, ...v.multiplyScalar(1 + bump).toArray())
  }
  lobes.setAttribute('color', new T.Float32BufferAttribute(shade, 3))
  const canopy = batch(lobes, new T.MeshLambertMaterial({ vertexColors: true }), points.length * 6)

  const leafMap = sprayTexture(rand)
  const leaves = batch(
    new T.PlaneGeometry(),
    new T.MeshLambertMaterial({
      map: leafMap,
      alphaTest: 0.4,
      side: T.DoubleSide,
      alphaToCoverage: true,
    }),
    capacity * 180,
  )
  const fringe = batch(new T.PlaneGeometry(), leaves.material, points.length * 28)
  fringe.castShadow = false
  const branch = batch(new T.CylinderGeometry(0.003, 0.008, 1, 5), bark, capacity * 18)
  const up = new T.Vector3(0, 1, 0)
  const trees = points.map(([x, y, z, h], i) => {
    const color = new T.Color(palette[Math.floor(rand() * palette.length)])
    const r = Math.min(21, h) * (0.23 + rand() * 0.084)
    obj.position.set(x, z + h * 0.39, -y)
    obj.scale.setScalar(h)
    obj.rotation.set(0, 0, 0)
    obj.updateMatrix()
    trunk.setMatrixAt(i, obj.matrix)
    const low = []
    for (let j = 0; j < 6; j++) {
      const a = j * 2.4 + i,
        d = j === 0 ? 0 : r * 0.5
      obj.position.set(
        x + Math.cos(a) * d,
        z + (j === 0 ? 0.786 : 0.52 + rand() * 0.22) * h,
        -y + Math.sin(a) * d,
      )
      obj.scale.set(r * 0.68, h * (0.15 + rand() * 0.095), r * 0.66)
      obj.rotation.set(rand() * 0.45, a, rand() * 0.46)
      obj.updateMatrix()
      low.push(obj.matrix.clone())
      canopy.setColorAt(6 * i + j, color.clone().multiplyScalar(j === 0 ? 1.21 : rand() * 0.52 + 0.67))
    }
    return { x, y: z, z: -y, h, r, color, i, low }
  })
  let last = new T.Vector3(Infinity, 0, 0),
    previous = '',
    lastRange = 0
  function update(p, range) {
    if (lastRange === range && last.distanceToSquared(p) < 64) return false
    lastRange = range
    last.copy(p)

    const distance = (t) => (t.x - p.x) ** 2 + (t.z - p.z) ** 2 + (t.y - p.y) ** 2
    const near = trees
      .filter((t) => distance(t) < range ** 2)
      .sort((a, b) => distance(a) - distance(b))
      .slice(0, capacity)
    const set = new Set(near)
    const mid = trees.filter((t) => distance(t) < (range + 326) ** 2 && !set.has(t))
    const key =
      'near' +
      near
        .map((t) => t.i)
        .sort()
        .join(',') +
      'mid' +
      mid.map((t) => t.i).join(',')
    if (key === previous) return false
    previous = key
    let l = 0
    for (const { x, y, z, h, r, i, color } of mid) {
      seed = 417 + i
      for (let k = 0; k < 28; k++) {
        const a = k * 2.4
        obj.position.set(
          x + r * 0.77 * Math.cos(a),
          y + (0.48 + rand() * 0.4) * h,
          z + r * 0.77 * Math.sin(a),
        )
        obj.rotation.set(rand() * 3, a + rand(), rand() * 3)
        obj.scale.setScalar(r * (0.86 + rand() * 0.68))
        obj.updateMatrix()
        fringe.setMatrixAt(l, obj.matrix)
        fringe.setColorAt(l++, color)
      }
    }
    fringe.count = l
    fringe.instanceMatrix.needsUpdate = true
    if (fringe.instanceColor) fringe.instanceColor.needsUpdate = true
    const zero = new T.Matrix4().makeTranslation(0, -9000, 0)
    for (const t of trees)
      for (let j = 0; j < 6; j++) canopy.setMatrixAt(6 * t.i + j, set.has(t) ? zero : t.low[j])
    let n = 0,
      b = 0
    for (const { x, y, z, h, r, color, i } of near) {
      seed = 100 + i
      for (let j = 0; j < 18; j++) {
        const a = j * 2.4 + i
        const slope = 0.34 + j * 0.024
        const dir = new T.Vector3(
          Math.cos(a) * r * (1.1 - j * 0.032),
          h * (0.12 + rand() * 0.15),
          Math.sin(a) * r * (1.1 - j * 0.032),
        )
        obj.position.set(x, y + slope * h, z).addScaledVector(dir, 0.5)
        obj.scale.set(h, dir.length(), h)
        obj.quaternion.setFromUnitVectors(up, dir.clone().normalize())
        obj.updateMatrix()
        branch.setMatrixAt(b++, obj.matrix)
        for (let k = 0; k < 10; k++) {
          obj.position
            .set(x + (rand() - 0.5) * r, y + slope * h + (rand() - 0.5) * r, z + (rand() - 0.5) * r)
            .addScaledVector(dir, 0.65 + rand() * 0.34)
          obj.rotation.set(rand() * 3, a + rand() * 3, rand() * 3)
          obj.scale.setScalar(r * (0.61 + rand() * 0.69))
          obj.updateMatrix()
          leaves.setMatrixAt(n, obj.matrix)
          leaves.setColorAt(
            n++,
            color.clone().multiplyScalar((0.63 + rand() * 0.82) * (0.74 + j * 0.039)),
          )
        }
      }
    }
    leaves.count = n
    branch.count = b
    for (const m of [canopy, branch, leaves]) m.instanceMatrix.needsUpdate = true
    if (leaves.instanceColor) leaves.instanceColor.needsUpdate = true
    return true
  }
  return {
    root,
    update,
    blocked: (x, z) => trees.some((t) => (t.x - x) ** 2 + (t.z - z) ** 2 < (0.25 + t.h * 0.017) ** 2),
  }
}
