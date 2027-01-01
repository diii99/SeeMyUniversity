import * as T from 'three'
import { openCurtis } from './curtis-span.js'
import arcade from './curtis-arcade.js'

export function install(parent, name, data) {
  const mesh = new T.BufferGeometry()
  const positions = [], colors = []
  data.triangles.forEach((triangle, i) => {
    for (const vertex of triangle) {
      positions.push(...data.positions[vertex])
      colors.push(...data.colors[i])
    }
  })
  mesh.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  mesh.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  mesh.computeVertexNormals()
  const material = new T.MeshStandardMaterial({ vertexColors: true, roughness: .86 })
  return data.instances.map(matrix => {
    const object = new T.Mesh(mesh, material)
    object.name = name
    object.matrixAutoUpdate = false
    object.matrix.makeRotationX(-Math.PI / 2).multiply(new T.Matrix4().set(...matrix.flat()))
    object.castShadow = object.receiveShadow = true
    parent.add(object)
    return new T.Vector3().setFromMatrixPosition(object.matrix)
  })
}

// Bake into the base coordinates so walking and picking use the wider opening too.
export function installCurtis(base) {
  openCurtis(base.children)
  const name = 'Curtis | open arcade'
  // The GLB rounds to 0.1 mm, while the film deck keeps its Blender transform.
  // Back the two butt joints just below the paving so a step exactly on the
  // seam still has support. Keep the imported top faces and colours intact.
  const positions = [...arcade.positions], triangles = [...arcade.triangles], colors = [...arcade.colors]
  for (const [u, start, end, z] of [[-13.02, 1.95, 8.167, 9.343], [-12.85, 8.167, 16.457, 9.364]]) {
    const i = positions.length
    positions.push([u-.005,start,z], [u+.005,start,z], [u+.005,end,z], [u-.005,end,z])
    triangles.push([i,i+1,i+2], [i,i+2,i+3])
    colors.push([.22,.206,.186], [.22,.206,.186])
  }
  install(base, name, { ...arcade, positions, triangles, colors })
  const object = base.getObjectByName(name)
  object.geometry.applyMatrix4(object.matrix)
  object.geometry.setIndex(Array.from({length:object.geometry.attributes.position.count}, (_,i) => i))
  object.matrix.identity()
}
