// Run with bun map/cart-audit.js. Test the saved GLB, motion and
// camera matrices over the entire web trip, separate from the Blender walk.
import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { Box3, Vector3 as V, Sphere, PerspectiveCamera, Line3, DoubleSide, Raycaster } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshBVH, acceleratedRaycast } from 'three-mesh-bvh'
import { cartParts } from './cart-model.js'
import { cameraRig, samplePose } from './cart-motion.js'
import { bakeDrive } from './cart-check.js'

const load = async (bytes) =>
  (await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '')).scene
const rig = await load(readFileSync(new URL('./cart/VisitorCart.glb', import.meta.url)))
const { wheels, eye } = cartParts(rig)
assert(Math.abs(eye.y - 1.483) < 1e-5)
const camera = new PerspectiveCamera(49, 16 / 9, 0.25, 6000)
const poseCamera = cameraRig(camera, rig, eye)
const line = new Line3(),
  test = new V(),
  location = new V()
const probe = new Sphere(new V(), 0.24)
const sight = new Raycaster()
sight.firstHitOnly = true
const body = new Box3(new V(-0.649, 0.27, -1.204), new V(0.649, 1.985, 1.17))
const bounds = new Box3()
const samples = []
const issues = new Map()
function issue(label, time) {
  const hits = issues.get(label) ?? []
  if (!hits.length || time - hits.at(-1)[1] > 0.5) hits.push([time, time])
  else hits.at(-1)[1] = time
  issues.set(label, hits)
}
function checkMesh(mesh, time, checkBody) {
  const geometry = mesh.geometry,
    box = geometry.boundingBox
  if (checkBody && box.intersectsBox(bounds) && geometry.boundsTree.intersectsBox(body, rig.matrix))
    issue(mesh.name + ' cart', time)
  if (box.intersectsSphere(probe) && geometry.boundsTree.intersectsSphere(probe))
    issue(mesh.name + ' camera', time)
  if (sight.ray.intersectsBox(box) && sight.intersectObject(mesh, false).length)
    issue(mesh.name + ' sight', time)
}
function checkView(pose, aspect) {
  camera.aspect = aspect
  poseCamera(pose, false)
  line.start.copy(camera.position)
  line.end.copy(rig.position).y += 1.1
  probe.center.copy(camera.position)
  sight.set(line.start, test.subVectors(line.end, line.start).normalize())
  sight.far = line.distance()
}
await bakeDrive(async ({ drive, trees, walls, land, surface, data }) => {
  const { rows, stops } = drive
  assert.equal(stops[0][1], 0)
  assert.equal(stops.length, 17)
  let worst = 0,
    maxSpeed = 0,
    maxRate = 0,
    leastEye = Infinity,
    maxEye = 0
  const terrain = [...walls, ...land]
  const duration = rows.at(-1)[0] / 10000
  assert.equal(duration, 419)
  // Reference timings and the interpolated position in the original 7:12 ride.
  assert.deepEqual(stops[8], ['Mitchell Center', 214.8354])
  // Both hall jumps should approach the corresponding mapped building.
  // Huffman is on the right before the bend, Whisler on the left after it.
  for (const [name, at, side] of [
    ['Huffman Hall', 364.2258, 1],
    ['Whisler Hall', 375.4285, -1],
  ]) {
    assert.equal(stops.find(([label]) => label === name)?.[1], at)
    const [, , , east, north] = data.places.find(([, label]) => label === name)
    samplePose(rig, wheels, drive, at)
    const relative = new V(+east, rig.position.y, -north).sub(rig.position)
    assert(relative.length() < 40, name + ' too far from tour stop')
    relative.applyAxisAngle(new V(0, 1, 0), -rig.rotation.y)
    assert(relative.z < 0 && relative.x * side > 0, name + ' on wrong side or already passed')
  }
  assert.deepEqual(stops.at(-1), ['Swasey Chapel', 416.1162])
  samplePose(rig, wheels, drive, duration)
  assert(rig.position.distanceTo(new V(-4.94430, -2.26047, 41.54378)) < 0.00001)
  assert(Math.abs(-wheels[0].rotation.x * 0.223 - 2500.936708) < 0.00001)
  assert(stops.every(([, t], i) => t < duration && (!i || t > stops[i-1][1])))
  const aspects = [16 / 9, 390 / 844, 0.42]
  for (let i = 0; i < rows.length - 1; i++) {
    const dt = (rows[i + 1][0] - rows[i][0]) / 10000
    assert(dt > 0)
    const ds = i === rows.length - 2 ? drive.lastStep : drive.step
    maxSpeed = Math.max(maxSpeed, ds / dt)
    maxRate = Math.max(maxRate, Math.abs(rows[i + 1][4] - rows[i][4]) / 10000 / dt)
  }
  // Test 24 Hz and the intervening half-frames at normal speed.
  for (let i = 0; i <= Math.ceil(duration * 48); i++) {
    const t = Math.min(duration, i / 48)
    const pose = samplePose(rig, wheels, drive, t)
    samples.push([t, rig.position.x, rig.position.z])
    bounds.copy(body).applyMatrix4(rig.matrix)
    assert(rig.matrix.elements.every(Number.isFinite))
    for (const wheel of wheels) {
      location.copy(wheel.position).applyMatrix4(rig.matrix)
      const err = Math.abs(location.y - 0.223 - surface(location.x, location.z))
      if (err > worst) worst = err
      if (err > 0.03) issue('contact', t)
    }
    camera.aspect = 16 / 9
    poseCamera(pose, true)
    const { x, y, z } = camera.position
    const height = y - surface(x, z)
    leastEye = Math.min(leastEye, height)
    maxEye = Math.max(maxEye, height)
    for (const aspect of aspects) {
      checkView(pose, aspect)
      for (const mesh of terrain) checkMesh(mesh, t, aspect === aspects[0])
      for (const [a, b, h, size] of trees) {
        if (Math.abs(x - a) > 10 || Math.abs(z + b) > 10) continue
        location.set(a, 0, -b)
        const dx = line.end.x - line.start.x,
          dz = line.end.z - line.start.z
        const u = Math.max(
          0,
          Math.min(1, ((a - line.start.x) * dx + (-b - line.start.z) * dz) / (dx * dx + dz * dz)),
        )
        line.at(u, test)
        if (
          test.y > h - 0.1 &&
          test.y < h + 0.8 * size &&
          Math.hypot(test.x - a, test.z + b) < 0.017 * size + 0.32
        )
          issue('trunk ' + a + ',' + b, t)
      }
    }
  }
  console.log(
    '48 Hz samples, eye range, max contact error, speed, yaw rate',
    samples.length,
    leastEye,
    maxEye,
    worst,
    maxSpeed,
    maxRate,
  )
  let count = 0
  for (const [name, x, y, X, Y] of data.detail) {
    const nearby = samples.filter(([, a, b]) => a > x - 9 && a < X + 9 && -b > y - 9 && -b < Y + 9)
    if (!nearby.length) continue
    const group = await load(
      gunzipSync(readFileSync(new URL('./public/' + name + '.glb.gz', import.meta.url))),
    )
    for (const mesh of group.children) {
      mesh.geometry.computeBoundingBox()
      mesh.geometry.boundsTree = new MeshBVH(mesh.geometry)
      mesh.raycast = acceleratedRaycast
      mesh.material.side = DoubleSide
      for (const [time] of nearby) {
        const pose = samplePose(rig, wheels, drive, time)
        bounds.copy(body).applyMatrix4(rig.matrix)
        for (const aspect of aspects) {
          checkView(pose, aspect)
          checkMesh(mesh, time, aspect === aspects[0])
        }
      }
    }
    count++
  }
  console.log('Checked streamed detail tiles', count)
  for (const [label, ranges] of issues)
    console.log(
      label,
      ranges.map((pair) => pair.map((t) => +t.toFixed(3))),
    )
  assert.equal(issues.size, 0)
  assert(maxSpeed < 6.4 && maxRate < 0.9 && leastEye > 1.24 && maxEye < 1.72)
})
