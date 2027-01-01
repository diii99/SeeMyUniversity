import * as T from 'three'

// The input triangles are matched against the frozen GLB buffers by the host.
// Existing terrain, buildings and foliage still write depth in the take scene.
export function sightings({ scene, cam, renderer, pose, evidence }) {
  const entries = evidence.map((entry, i) => {
    if (!entry.vertices.length) return null
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(entry.vertices, 3))
    const [r, g, b] = entry.rgb
    const material = new T.MeshBasicMaterial({
      color: new T.Color().setRGB(r / 255, g / 255, b / 255, T.SRGBColorSpace),
      side: T.DoubleSide, toneMapped: false, fog: false,
      polygonOffset: true, polygonOffsetFactor: -0.5, polygonOffsetUnits: -1,
    })
    const mesh = new T.Mesh(geometry, material)
    mesh.renderOrder = 100
    mesh.name = `Sightline ${entry.key}`
    scene.add(mesh)
    return { mesh, i, g }
  }).filter(Boolean)

  renderer.shadowMap.enabled = false
  const gl = renderer.getContext()
  const width = renderer.domElement.width
  const height = renderer.domElement.height
  if (width !== 640 || height !== 360) throw Error('Unexpected sightline raster')
  const data = new Uint8Array(width * height * 4)
  const byColor = new Int16Array(256).fill(-1)
  for (const entry of entries) byColor[entry.g] = entry.i

  function read(i) {
    pose(i)
    renderer.render(scene, cam)
    if (gl.isContextLost()) throw Error('The sightline view lost its GPU context')
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, data)
    const counts = new Uint32Array(evidence.length)
    const bounds = Array.from(evidence, () => [width, height, -1, -1])
    for (let j = 0; j < data.length; j += 4) {
      if (data[j] !== 255 || data[j + 2] !== 231) continue
      const id = byColor[data[j + 1]]
      if (id < 0) continue
      counts[id]++
      const pixel = j / 4
      const x = pixel % width, y = height - 1 - Math.floor(pixel / width)
      const range = bounds[id]
      range[0] = Math.min(range[0], x)
      range[1] = Math.min(range[1], y)
      range[2] = Math.max(range[2], x)
      range[3] = Math.max(range[3], y)
    }
    return [i, bounds.flatMap((box, id) => counts[id] ? [[id, counts[id], box]] : [])]
  }

  for (const e of entries) e.mesh.visible = false
  for (const frame of [1, 314, 1620, 8437, 13969, 14317]) {
    if (read(frame)[1].some(candidate => candidate[1] > 3)) {
      throw Error(`An unmarked frame used the diagnostic palette at ${frame}`)
    }
  }
  for (const e of entries) e.mesh.visible = true

  globalThis.sightingsTake = frames => frames.map(read)
  globalThis.sightingPicture = (frame, id) => {
    for (const entry of entries) entry.mesh.visible = entry.i === id
    const hits = read(frame)[1]
    const picture = renderer.domElement.toDataURL('image/png').split(',')[1]
    for (const entry of entries) entry.mesh.visible = true
    return { picture, hits }
  }
}
