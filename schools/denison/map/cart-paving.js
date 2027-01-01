import { BufferGeometry, Float32BufferAttribute, Mesh } from 'three'

// The web terrain continues below the modeled Mitchell drive. Fit a short
// tapered transition outside each exposed end. These are estimated joins.
export function fitAprons(ground, slab) {
  const positions = [],
    indices = []
  const dx = 0.74744,
    dz = 0.66433
  for (const [x, z, side, center] of [
    [132.4341, -199.6143, 1, -0.25],
    [150.3897, -222.1868, -1, -1.25],
  ]) {
    const across = 24,
      along = 16
    for (let col = 0; col <= across; col++) {
      const u = center + (col - across / 2) * 0.2
      const a = x + u * dx,
        b = z + u * dz
      const top = slab(a + side * 0.005 * dz, b - side * 0.005 * dx)
      if (!Number.isFinite(top) || top - ground(a, b) < 0.075 || top - ground(a, b) > 0.23)
        throw Error('Recheck Mitchell road edge at ' + [a, b])
      const length = 2.6 * Math.min(1, (1 + Math.min(col, across - col)) / 4)
      const end = ground(a - side * length * dz, b + side * length * dx)
      for (let row = 0; row <= along; row++) {
        const t = row / along
        const d = length * t - 0.003 * (1 - t)
        const y = top + (end - top) * t * t * (3 - 2 * t) - 0.003 * t
        const i = positions.length / 3
        positions.push(a - side * d * dz, y, b + side * d * dx)
        if (row && col) {
          const prev = i - along - 1
          if (side > 0) indices.push(prev - 1, prev, i, prev - 1, i, i - 1)
          else indices.push(prev - 1, i, prev, prev - 1, i - 1, i)
        }
      }
    }
  }
  return { positions, indices }
}

export function apronMesh({ positions, indices }) {
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute(
    'color',
    new Float32BufferAttribute(
      positions.map((_, i) => [0.115, 0.105, 0.092][i % 3]),
      3,
    ),
  )
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  geometry.computeBoundingBox()
  const mesh = new Mesh(geometry)
  mesh.name = 'Mitchell drive joins'
  return mesh
}
