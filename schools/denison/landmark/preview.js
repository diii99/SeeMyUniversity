import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { surface } from './scene.js'
import { sprayTexture } from './landscape.js'

const V = T.Vector3
const lights = [
  [0xffedd6, 3.7, 0xe6f3ff, 2.1, 36, 62, 70],
  [0xffc474, 4.4, 0xffdcbb, 1.22, -36, 35, 64],
  [0xb1cbff, 1.6, 0x95a9ef, 1.68, 24, 74, -48],
]

const assets = {
  chapel: new URL('./public/swasey.glb', import.meta.url).href,
  brick: new URL('./public/brick.webp', import.meta.url).href,
  field: new URL('./public/field.webp', import.meta.url).href,
  grit: new URL('./public/grit.webp', import.meta.url).href,
  joints: new URL('./public/joints.webp', import.meta.url).href,
}

export async function miniature(canvas) {
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  renderer.shadowMap.autoUpdate = false
  renderer.toneMapping = T.ACESFilmicToneMapping
  const scene = new T.Scene()
  const camera = new T.OrthographicCamera(-50, 50, 40, -40, 1, 350)
  const sun = new T.DirectionalLight()
  sun.castShadow = true
  sun.shadow.mapSize.setScalar(innerWidth < 680 ? 1024 : 2048)
  sun.shadow.normalBias = 0.055
  sun.shadow.bias = -0.00012
  sun.shadow.radius = 2
  Object.assign(sun.shadow.camera, {
    left: -54,
    right: 54,
    top: 54,
    bottom: -54,
    near: 1,
    far: 190,
  })
  const ambient = new T.HemisphereLight(0xffffff, 0xe3c6ac)
  scene.add(sun, ambient)
  const loader = new T.TextureLoader(),
    maps = {}
  const [gltf] = await Promise.all([
    new GLTFLoader().loadAsync(assets.chapel),
    ...['brick', 'grit', 'field', 'joints'].map(async (key) => {
      const map = await loader.loadAsync(assets[key])
      if (key !== 'joints') map.colorSpace = T.SRGBColorSpace
      map.wrapS = map.wrapT = T.RepeatWrapping
      map.anisotropy = 4
      maps[key] = map
    }),
  ])
  surface(gltf.scene, maps)
  // Group identical parts of the exported chapel into instanced draws.
  const instances = new Map(),
    glass = new Set()
  gltf.scene.traverse((node) => {
    if (!node.isMesh) return
    const { geometry, material } = node
    const key = geometry.uuid + material.uuid
    if (!instances.has(key)) instances.set(key, [])
    instances.get(key).push(node)
    if (/clear lights|Glazing|lamps/.test(material.name)) glass.add(material)
  })
  for (const nodes of instances.values()) {
    const { geometry, material } = nodes[0]
    const mesh = new T.InstancedMesh(geometry, material, nodes.length)
    nodes.forEach((node, i) => mesh.setMatrixAt(i, node.matrixWorld))
    mesh.castShadow = mesh.receiveShadow = true
    scene.add(mesh)
  }
  garden(scene, maps)
  const start = 0.66
  let angle = start,
    drag,
    pending = null
  function draw() {
    pending = null
    camera.position.set(140 * Math.sin(angle), 65, 5 + 140 * Math.cos(angle))
    camera.lookAt(0, 11.8, 5)
    renderer.render(scene, camera)
  }
  function rotate(value) {
    angle = value
    if (pending === null) pending = requestAnimationFrame(draw)
  }
  function size() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h) return
    // Three rounds a resized viewport but floors it when restoring from the shadow pass.
    // Use whole backing pixels so a light change cannot shift the image by one row.
    const scale = Math.min(2, Math.max(1.85, devicePixelRatio), Math.sqrt(2100000 / w / h))
    renderer.setSize(Math.round(w * scale), Math.round(h * scale), false)
    camera.top = (50 * h) / w
    camera.bottom = -camera.top
    camera.updateProjectionMatrix()
    rotate(angle)
  }
  const observer = new ResizeObserver(size)
  observer.observe(canvas)
  canvas.onpointerdown = (e) => {
    if (!e.isPrimary || e.button) return
    canvas.setPointerCapture(e.pointerId)
    drag = { x: e.clientX, angle }
  }
  canvas.onpointermove = (e) => {
    if (drag && canvas.hasPointerCapture(e.pointerId))
      rotate(drag.angle - ((e.clientX - drag.x) * 5) / canvas.clientWidth)
  }
  canvas.onlostpointercapture = () => (drag = null)
  canvas.onkeydown = (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault()
      rotate(angle + (e.key === 'ArrowLeft' ? 0.2 : -0.2))
    }
    if (e.key === 'Home') rotate(start)
  }
  return {
    dispose() {
      observer.disconnect()
      if (pending !== null) cancelAnimationFrame(pending)
      const resources = new Set(Object.values(maps))
      scene.traverse((node) => {
        if (node.isInstancedMesh) node.dispose()
        if (!node.isMesh) return
        resources.add(node.geometry)
        for (const material of [node.material].flat()) {
          resources.add(material)
          for (const value of Object.values(material)) if (value?.isTexture) resources.add(value)
        }
      })
      for (const resource of resources) resource.dispose()
      sun.shadow.dispose()
      renderer.dispose()
    },
    reset: () => rotate(start),
    light(index) {
      const [direct, power, sky, fill, x, y, z] = lights[index]
      sun.position.set(x, y, z)
      sun.color.set(direct)
      sun.intensity = power
      ambient.color.set(sky)
      ambient.intensity = fill
      for (const mat of glass) {
        mat.emissive.set(0xffac52)
        mat.emissiveIntensity = index === 2 ? 1.8 : 0.023
      }
      renderer.shadowMap.needsUpdate = true
      rotate(angle)
    },
  }
}

// A freestanding presentation base in metres. No surveyed plant locations.
function garden(scene, maps) {
  const material = (color, map) => new T.MeshStandardMaterial({ color, map: map || null })
  function add(geo, mat, x, y, z, shade = true) {
    const mesh = new T.Mesh(geo, mat)
    mesh.position.set(x, y, z)
    mesh.castShadow = mesh.receiveShadow = shade
    scene.add(mesh)
    return mesh
  }
  const tile = (map, x, y) => {
    const t = map.clone()
    t.repeat.set(x, y)
    return t
  }
  const outline = new T.Shape()
  outline.moveTo(-26, -37)
  outline.lineTo(26, -37)
  outline.quadraticCurveTo(30, -37, 30, -33)
  outline.lineTo(30, 33)
  outline.quadraticCurveTo(30, 37, 26, 37)
  outline.lineTo(-26, 37)
  outline.quadraticCurveTo(-30, 37, -30, 33)
  outline.lineTo(-30, -33)
  outline.quadraticCurveTo(-30, -37, -26, -37)
  const slab = (y, depth, color, map) => {
    const geo = new T.ExtrudeGeometry(outline, {
      depth,
      bevelSegments: 3,
      bevelSize: 0.2,
      bevelThickness: 0.15,
    })
    geo.rotateX(-Math.PI / 2)
    add(geo, material(color, map), 0, y, 5)
  }
  slab(-4, 3.14, 0xb68963, tile(maps.grit, 0.18, 0.18))
  slab(-0.92, 0.75, 0xbfe181, tile(maps.field, 0.053, 0.053))
  const sand = material(0xede0c4)
  const path = material(0xffdfbd, tile(maps.brick, 0.72, 0.72))
  function paving(w, d, x, z) {
    for (const [mat, margin] of [
      [sand, 0.36],
      [path, 0],
    ]) {
      const geo = new T.PlaneGeometry(w + margin, d + margin).rotateX(-Math.PI / 2)
      const { uv, position } = geo.attributes
      for (let i = 0; i < uv.count; i++) uv.setXY(i, x + position.getX(i), z + position.getZ(i))
      add(geo, mat, x, margin ? 0.002 : 0.009, z)
    }
  }
  paving(7.8, 9.6, 0, 37.2)
  paving(60, 2.6, 0, 30.3)
  for (const s of [-1, 1]) paving(2.4, 56, 17.6 * s, 1)
  paving(37.6, 2.6, 0, -25.7)
  // Soft contact shadows under the plinth, trunks and masonry.
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const ctx = c.getContext('2d')
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  g.addColorStop(0, '#251905d0')
  g.addColorStop(0.47, '#241b0b39')
  g.addColorStop(1, '#241b0b00')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 128, 128)
  const shade = new T.MeshBasicMaterial({
    map: new T.CanvasTexture(c),
    transparent: true,
    depthWrite: false,
  })
  const shadows = []
  function contact(x, z, w, d = w, y = -0.01) {
    shadows.push(new T.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(x, y, z))
  }
  for (let x = -23; x <= 23; x += 7) for (let z = -25; z <= 35; z += 7) contact(x, z, 31, 31, -5.4)
  for (const side of [-1, 1]) for (let z = -20; z < 22; z += 2) contact(11.8 * side, z, 8)
  trees(scene, contact)
  add(mergeGeometries(shadows), shade, 0, 0, 0, false)
  const iron = material(0x282c25)
  const lamp = material(0xffefbf)
  lamp.emissive.set(0xffd596)
  const posts = []
  for (const s of [-1, 1])
    for (const [x, z] of [
      [5, 35],
      [15.7, 21],
      [15.7, -15],
      [25, 28],
    ]) {
      posts.push(
        new T.CylinderGeometry(0.085, 0.14, 3.3, 8).translate(s * x, 1.65, z),
        new T.CylinderGeometry(0.15, 0.23, 0.6, 8).translate(s * x, 0.3, z),
        new T.ConeGeometry(0.5, 0.4, 6).translate(s * x, 4.26, z),
      )
      add(new T.CylinderGeometry(0.4, 0.25, 0.8, 6), lamp, s * x, 3.69, z)
    }
  add(mergeGeometries(posts), iron, 0, 0, 0)
}

function trees(scene, contact) {
  let seed = 1337
  function rand() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const stems = [],
    leaves = [],
    clusters = []
  const up = new V(0, 1, 0)
  const pen = new T.Object3D()
  function branch(a, b, r) {
    pen.position.lerpVectors(a, b, 0.5)
    pen.scale.set(r, a.distanceTo(b) + r * 0.2, r)
    pen.quaternion.setFromUnitVectors(up, b.clone().sub(a).normalize())
    pen.updateMatrix()
    stems.push([pen.matrix.clone()])
  }
  function foliage(p, r, color) {
    pen.position.copy(p)
    pen.rotation.set(rand() * 3, rand() * 3, rand() * 3)
    pen.scale.setScalar(0.74 * r)
    pen.updateMatrix()
    clusters.push([pen.matrix.clone(), color.clone().multiplyScalar(0.62)])
    for (let j = 0; j < 16; j++) {
      const a = j * 2.4
      const y = j / 8 - 0.92
      const k = Math.sqrt(1 - y * y)
      pen.position
        .set(k * Math.cos(a), y, k * Math.sin(a))
        .multiplyScalar(r * 0.73)
        .add(p)
      pen.rotation.set(rand() * 3, rand() * 3, rand() * 3)
      pen.scale.setScalar(r * (1.35 + rand() * 0.6))
      pen.updateMatrix()
      leaves.push([
        pen.matrix.clone(),
        color.clone().multiplyScalar(0.8 + rand() * 0.78 + y * 0.37),
      ])
    }
  }
  const palette = [0x68852a, 0xb94117, 0xd78614, 0x365920, 0x91a628, 0xa42b12]
  function tree(x, z, h, k) {
    const trunk = new V(x, 0, z)
    const color = new T.Color(palette[k])
    contact(x, z, h * 0.78)
    branch(trunk, new V(x, h * 0.72, z), h * 0.019)
    for (let j = 0; j < 15; j++) {
      const a = j * 2.4 + x
      const from = new V(x, h * (0.21 + j * 0.029), z)
      const w = h * (0.17 + rand() * 0.085) * (1 - (0.45 * j) / 15)
      const end = new V(Math.sin(a) * w, h * (0.18 + rand() * 0.1), Math.cos(a) * w).add(from)
      branch(from, end, h * 0.008)
      for (let n = 0; n < 5; n++) {
        const t = a + n * 2.4
        const p = new V(Math.sin(t) * 0.084, rand() * 0.17 - 0.02, Math.cos(t) * 0.084)
          .multiplyScalar(h)
          .add(end)
        branch(end, p, h * 0.003)
        foliage(p, h * (0.072 + rand() * 0.047), color.clone().multiplyScalar(0.61 + j * 0.043))
      }
    }
  }
  for (const args of [
    [-23, 20, 23, 0],
    [-24, 5, 16, 2],
    [-20, -6, 13, 4],
    [-25, -20, 12, 3],
    [-13, -26, 12, 1],
    [-4, -28, 15, 0],
    [7, -28, 19, 4],
    [21, -22, 22, 2],
    [24, -11, 16, 3],
    [24, -1, 14, 0],
    [24, 18, 9, 2],
    [-19, 36, 13, 1],
    [-26, 34, 12, 3],
    [23, 36, 9, 0],
    [27, 7, 9, 3],
    [-26, 12, 14, 3],
    [18, 38, 6, 4],
    [26, 34, 5, 3],
  ])
    tree(...args)
  for (const s of [-1, 1]) {
    for (let j = 0; j < 37; j++) {
      const z = -20 + j * 1.12
      foliage(new V(s * 13, 0.7, z), 0.9 + rand() * 0.5, new T.Color(0x536d21))
      contact(s * 13, z, 4)
    }
    for (let j = 0; j < 13; j++) {
      const x = s * (6 + j * 0.9)
      foliage(new V(x, 0.55, 33.5), 0.65 + rand() * 0.5, new T.Color(j % 4 ? 0x688729 : 0xa6361a))
      contact(x, 33.5, 3)
    }
    for (let j = 0; j < 40; j++) {
      const x = s * (24 + rand() * 4),
        z = rand() * 49 - 24
      foliage(new V(x, 0.4, z), 0.95 + rand(), new T.Color(palette[j % 3 ? 3 : 0]))
      contact(x, z, 5)
    }
  }
  function group(list, geometry, material, castShadow) {
    const mesh = new T.InstancedMesh(geometry, material, list.length)
    list.forEach(([matrix, color], i) => {
      mesh.setMatrixAt(i, matrix)
      if (color) mesh.setColorAt(i, color)
    })
    mesh.receiveShadow = true
    mesh.castShadow = castShadow
    scene.add(mesh)
  }
  group(
    stems,
    new T.CylinderGeometry(0.48, 1, 1, 7),
    new T.MeshStandardMaterial({ color: 0x574238 }),
    true,
  )
  group(
    clusters,
    new T.IcosahedronGeometry(1, 1),
    new T.MeshLambertMaterial({ flatShading: true }),
    true,
  )
  group(
    leaves,
    new T.PlaneGeometry(1, 1),
    new T.MeshLambertMaterial({
      map: sprayTexture(rand),
      side: T.DoubleSide,
      alphaTest: 0.35,
      alphaToCoverage: true,
    }),
    false,
  )
}
