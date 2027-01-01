// Keep the seed and identity of every other tree. In the fixed-residency
// pass the high-detail batches are sorted by distance from the initial eye.
const [trunks, crowns, leaves, fringe, branches] = forest.root.children
if (leaves.count !== trees.length*180 || fringe.count) throw Error('Incomplete forest')
const ranked=trees.map(([x,y,z],i)=>[i,new T.Vector3(x,z,-y).distanceToSquared(map.camera.position)])
  .sort((a,b)=>a[1]-b[1]).map(([i])=>i)
const hidden = new T.Matrix4().makeTranslation(0,-9000,0)
for (const [x,y] of [[-304,46],[-326,49]]) {
  const id=trees.findIndex(([a,b])=>a===x && b===y)
  if (id<0) throw Error('Missing Olin candidate')
  const rank=ranked.indexOf(id)
  for (const [m,j,count] of [[trunks,id,1],[crowns,id,6],[branches,rank,18],[leaves,rank,180]]) {
    for (let k=0;k<count;k++) m.setMatrixAt(count*j+k,hidden)
    m.instanceMatrix.needsUpdate=true
  }
}
// Convert the reopened Blender Z-up matrices once.
for (const asset of Object.values(GEOMETRY_DATA)) {
  const geometry = new T.BufferGeometry()
  const positions = [], colors = []
  asset.triangles.forEach((triangle, i) => {
    for (const vertex of triangle) {
      positions.push(...asset.positions[vertex])
      colors.push(...asset.colors[i])
    }
  })
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geometry.computeVertexNormals()
  const material = new T.MeshStandardMaterial({vertexColors:true,roughness:.86})
  for (const matrix of asset.instances) {
    const mesh = new T.Mesh(geometry, material)
    mesh.matrixAutoUpdate = false
    mesh.matrix.makeRotationX(-Math.PI/2).multiply(new T.Matrix4().set(...matrix.flat()))
    mesh.castShadow = mesh.receiveShadow = true
    scene.add(mesh)
  }
}
