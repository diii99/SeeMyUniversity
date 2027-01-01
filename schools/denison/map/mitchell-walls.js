// The four north-wing infill boxes in art/livingston_shell.py end flush
// with their 222 mm brick returns. Fit the backing inside those returns in
// the interactive map only. Coordinates follow tools/livingston_fit.py.
export function insetMitchellBacking(base) {
  const g = base.getObjectByName('block50').geometry
  const { position: p, color } = g.attributes
  const c = Math.cos(-0.0754233463),
    s = Math.sin(-0.0754233463)
  const bays = [
    [-47.39, -27.14, 36.29],
    [-27.14, 22.42, 33.01],
    [22.42, 41, 36.18],
    [41, 52.96774, 32.468],
  ]
  const seen = new Set()
  for (let i = 0; i < p.count; i++) {
    if (Math.abs(p.getY(i) + 29.977) > 0.001 || Math.round(color.getX(i) * 255) !== 143) continue
    const u = (p.getX(i) - 70.029976) * c + (-p.getZ(i) - 140.575943) * s
    const bay = bays.find(([left]) => Math.abs(left - u) < 0.001)
    if (!bay) continue
    // Validate all eight exported corners before moving the closed box.
    // Adjacent bays have coincident corners with opposite inset directions.
    const [left, right, depth] = bay
    const corners = []
    for (const height of [-0.712, 7.306]) {
      for (const [x, y] of [
        [left, 17.528],
        [right, 17.528],
        [right, depth],
        [left, depth],
      ]) {
        const j = i + corners.length
        const dx = p.getX(j) - 70.029976,
          dy = -p.getZ(j) - 140.575943
        if (
          Math.hypot(dx * c + dy * s - x, dy * c - dx * s - y, p.getY(j) + 29.265 - height) > 0.001
        )
          break
        corners.push(x === left ? 0.21 : -0.21)
      }
    }
    if (corners.length !== 8) continue
    if (seen.has(left)) throw Error('Duplicate Livingston backing')
    seen.add(left)
    corners.forEach((inset, k) => {
      const j = i + k
      p.setX(j, p.getX(j) + inset * c)
      p.setZ(j, p.getZ(j) - inset * s)
    })
    i += 7
  }
  if (seen.size !== bays.length) throw Error('Recheck Livingston brick returns')
  p.needsUpdate = true
  g.computeBoundingBox()
  g.computeBoundingSphere()
  g.boundsTree?.refit()
  insetConcourseEdge(base)
}

// Floor and ceiling edges follow the masonry plane below and above the
// glazing (tools/hub_fit.py). End both slabs inside the 398 mm wall,
// including their tops, liners and the adjoining bay.
function insetConcourseEdge(base) {
  const angle = -0.0754233463
  const c = Math.cos(angle),
    s = Math.sin(angle)
  const slope = 0.086151613
  const normal = angle + Math.atan(slope)
  for (const [name, count] of [
    ['block56', 16],
    ['block57', 24],
  ]) {
    const g = base.getObjectByName(name).geometry
    const { position: p, color } = g.attributes
    let moved = 0
    for (let i = 0; i < p.count; i++) {
      const h = p.getY(i) + 28.93
      const floor = Math.min(Math.abs(h), Math.abs(h + 0.246)) < 0.001
      const ceiling =
        Math.min(Math.abs(h - 6.061), Math.abs(h - 6.912), Math.abs(h - 7.723)) < 0.001
      if (!floor && !ceiling) continue
      const x = p.getX(i) - 70.029976,
        y = -p.getZ(i) - 140.575943
      const u = c * x + s * y,
        v = c * y - s * x
      if (
        Math.min(Math.abs(u - 23.6), Math.abs(u - 88.27)) > 0.001 ||
        Math.abs(v - 37.033102 - slope * u) > 0.001
      )
        continue
      const swatches = floor ? [156, 138, 143] : [116, 130, 205]
      if (!swatches.includes(Math.round(color.getX(i) * 255))) continue
      p.setX(i, p.getX(i) + 0.28 * Math.sin(normal))
      p.setZ(i, p.getZ(i) + 0.28 * Math.cos(normal))
      moved++
    }
    if (moved !== count) throw Error('Recheck Mitchell slab edges in ' + name)
    p.needsUpdate = true
    g.computeBoundingBox()
    g.computeBoundingSphere()
    g.boundsTree?.refit()
  }
}
