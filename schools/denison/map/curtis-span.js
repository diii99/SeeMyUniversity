// The web export cut a smaller passage through a single brick box. Remove
// its clipped faces and jambs before installing the reopened Blender span.
export function openCurtis(meshes) {
  const g = meshes.find(m => m.name === 'block3').geometry
  const p = g.attributes.position, indices = g.index.array
  const c = Math.cos(.146203), s = Math.sin(.146203)
  const selected = new Uint8Array(p.count)
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)+447.788, y = -p.getZ(i)-51.286, h = p.getY(i)
    if (x < -24 || x > -9 || y < 0 || y > 21 || h < 6 || h > 13) continue
    const u = x*c-y*s, v = x*s+y*c
    if (v < -.001 || v > 16.661 || u < -22.471 || u > -12.729) continue
    if (Math.min(Math.abs(u+22.46), Math.abs(u+12.74), Math.abs(h-12.89)) < .001)
      selected[i] = 1
    if (Math.min(Math.abs(u+22.47), Math.abs(u+12.73)) < .001)
      selected[i] = 2
  }
  const keep = new Uint32Array(indices.length)
  let n = 0, shell = 0, jamb = 0
  for (let i = 0; i < indices.length; i += 3) {
    const a=indices[i], b=indices[i+1], d=indices[i+2]
    if (selected[a] && selected[a] === selected[b] && selected[b] === selected[d]) {
      if (selected[a] === 1) shell++
      else jamb++
    } else {
      keep[n++]=a
      keep[n++]=b
      keep[n++]=d
    }
  }
  if (shell !== 38 || jamb !== 6) throw Error('Curtis shell changed '+shell+' '+jamb)
  g.setIndex(new g.index.constructor(keep.slice(0,n),1))
  g.boundsTree = null
}
