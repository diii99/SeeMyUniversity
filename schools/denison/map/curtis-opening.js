// Match the four moved Blender corners in the split-normal display mesh.
export function openCurtis(meshes) {
  const block = meshes.find(m => m.name === 'block3')
  const g = block.geometry, p = g.attributes.position
  const c = Math.cos(.146203), s = Math.sin(.146203)
  let moved = 0
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) + 447.788, y = -p.getZ(i) - 51.286, h = p.getY(i)
    const u = x*c - y*s, v = x*s + y*c
    if (Math.abs(v-16.66) > .001 || Math.min(Math.abs(u+22.46), Math.abs(u+12.74)) > .001 ||
        Math.min(Math.abs(h-6.27), Math.abs(h-12.89)) > .001) continue
    p.setXYZ(i, p.getX(i)-8.1*s, h, p.getZ(i)+8.1*c)
    moved++
  }
  if (moved !== 16) throw Error('Review Curtis wall corners: '+moved)
  p.needsUpdate = true
  g.computeBoundingBox()
  g.computeBoundingSphere()
  g.boundsTree?.refit()
}
