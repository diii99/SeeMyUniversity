import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { Line2 } from 'three/addons/lines/Line2.js'
import { LineGeometry } from 'three/addons/lines/LineGeometry.js'
import { LineMaterial } from 'three/addons/lines/LineMaterial.js'
import source from './cart/VisitorCart.glb?url&inline'
import drive from 'virtual:cart-drive'

import { cartParts } from './cart-model.js'
import { cameraRig, samplePose } from './cart-motion.js'

const { rows, stops } = drive
export const duration = rows.at(-1)[0] / 10000
export const landmarks = stops
export function routeMesh() {
  const route = new T.Group()
  const vertices = rows
    .filter((_, i) => i % 4 === 0 || i === rows.length - 1)
    .flatMap(([, x, y, z]) => [x / 10000, y / 10000 + 0.3, z / 10000])
  const geometry = new LineGeometry().setPositions(vertices)
  for (const [color, linewidth, order] of [
    [0xfffefa, 6, 5],
    [0xbc1832, 3.5, 6],
  ]) {
    const line = new Line2(
      geometry,
      new LineMaterial({ color, linewidth, depthTest: false, depthWrite: false }),
    )
    line.renderOrder = order
    route.add(line)
  }
  return route
}

// Combine rigid parts in their parent's frame. The driver's head and each
// axle keep independent visibility and transforms. The source GLB stays intact.
function batch(group) {
  const materials = new Map()
  for (const part of [...group.children]) {
    if (!part.isMesh) continue
    part.updateMatrix()
    const list = materials.get(part.material) ?? []
    // Converted lettering alone has UVs. These materials use solid colors.
    const geometry = part.geometry.clone().applyMatrix4(part.matrix)
    geometry.deleteAttribute('uv')
    list.push(geometry)
    materials.set(part.material, list)
    group.remove(part)
  }
  for (const [material, list] of materials) {
    const geometry = mergeGeometries(list)
    const mesh = new T.Mesh(geometry, material)
    mesh.receiveShadow = !material.transparent
    if (material.transparent) material.depthWrite = false
    group.add(mesh)
    list.forEach((g) => g.dispose())
  }
}

function shadow() {
  // The campus caches its wide-area shadow atlas. Keep moving contact shadows
  // local to the vehicle so a stationary shadow never trails behind it.
  const size = 64,
    values = new Uint8Array(size * size * 4)
  for (let i = 0; i < size * size; i++) {
    const x = (((i % size) + 0.5) / size) * 2 - 1,
      z = ((Math.floor(i / size) + 0.5) / size) * 2 - 1
    values[i * 4 + 3] = Math.round(255 * Math.max(0, 1 - x * x - z * z) ** 1.35)
  }
  const tex = new T.DataTexture(values, size, size)
  tex.magFilter = tex.minFilter = T.LinearFilter
  tex.needsUpdate = true
  const mesh = new T.Mesh(
    new T.PlaneGeometry(2.25, 3.65),
    new T.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.48, depthWrite: false }),
  )
  mesh.rotation.x = -Math.PI / 2
  mesh.position.y = 0.024
  return mesh
}

export async function createCart(map) {
  const { scene: rig } = await new GLTFLoader().loadAsync(source)
  const { cart, guide, head, hands, eye, wheels, skin, freckles } = cartParts(rig)
  for (const group of [cart, guide, head, hands, ...wheels]) batch(group)
  const shade = shadow()
  const contacts = wheels.map(() => {
    const patch = shade.clone()
    patch.scale.set(0.27, 0.2, 1)
    rig.add(patch)
    return patch
  })
  rig.add(shade)
  rig.visible = false
  map.add(rig)
  const updateCamera = cameraRig(map.camera, rig, eye)
  let first = false,
    yaw = 0,
    pitch = 0,
    returning = false
  function tone(hex) {
    const color = new T.Color(hex)
    skin.forEach((m) => m.color.copy(color))
    freckles.forEach((m) => m.color.copy(color).multiplyScalar(0.42))
  }
  function reset() {
    yaw = pitch = 0
    returning = false
  }
  function release() {
    returning = !!(yaw || pitch)
  }
  function recenter(dt) {
    if (!returning) return false
    const weight = Math.exp(-dt * 9)
    yaw *= weight
    pitch *= weight
    if (Math.abs(yaw) + Math.abs(pitch) < 0.001) reset()
    return true
  }
  function view(driver) {
    first = driver
    head.visible = !first
    reset()
  }
  function pan(dx, dy) {
    returning = false
    yaw = T.MathUtils.clamp(yaw + dx, -1.55, 1.55)
    pitch = T.MathUtils.clamp(pitch + dy, -0.37, 0.34)
  }
  function sample(seconds) {
    const pose = samplePose(rig, wheels, drive, seconds)
    for (let i = 0; i < wheels.length; i++) {
      contacts[i].position.copy(wheels[i].position)
      contacts[i].position.y -= 0.211
    }
    updateCamera(pose, first, yaw, pitch)
  }
  return { rig, tone, view, reset, pan, release, recenter, sample }
}
