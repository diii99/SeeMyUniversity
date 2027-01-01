import { Vector3, MathUtils } from 'three'

// The bake stores time, world coordinates, angles and wheel surface heights
// in fixed-point units. Interpolate by elapsed time rather than display frame.
export function samplePose(rig, wheels, drive, seconds) {
  const { rows, step } = drive
  const time = seconds * 10000
  let lo = 0,
    hi = rows.length - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (rows[mid][0] <= time) lo = mid
    else hi = mid
  }
  const a = rows[lo],
    b = rows[hi]
  const t = MathUtils.clamp((time - a[0]) / (b[0] - a[0]), 0, 1)
  const get = (i) => MathUtils.lerp(a[i], b[i], t) / 10000
  rig.position.set(get(1), get(2), get(3))
  rig.rotation.set(get(5), get(4), get(6), 'YXZ')
  rig.updateMatrix()
  const m = rig.matrix.elements
  const travel = lo * step + t * (hi === rows.length - 1 ? drive.lastStep : step)
  for (let i = 0; i < wheels.length; i++) {
    const wheel = wheels[i],
      { x, z } = wheel.position
    wheel.position.y = 0.223 + (get(10 + i) - rig.position.y - m[1] * x - m[9] * z) / m[5]
    wheel.rotation.set(-travel / 0.223, i < 2 ? get(7) : 0, 0, 'YXZ')
  }
  return { heading: get(8), grade: get(9) }
}

export function cameraRig(camera, rig, eye) {
  const look = new Vector3(),
    forward = new Vector3()
  return function update({ heading, grade }, first, yaw = 0, pitch = 0) {
    const portrait = camera.aspect < 1
    if (first) {
      camera.fov = portrait ? 81 : 66
      camera.position.copy(eye).applyMatrix4(rig.matrix)
      camera.rotation.set(grade * 0.74 - 0.253 + pitch, rig.rotation.y + yaw, 0, 'YXZ')
    } else {
      camera.fov = portrait ? 54 : 49
      const distance = MathUtils.clamp(2.88 / camera.aspect, 5.43, 6.65)
      forward.set(-Math.sin(heading), 0, -Math.cos(heading))
      camera.position.copy(rig.position).addScaledVector(forward, -distance)
      // A slight offset keeps the driver's side in view as the road bends.
      const offset = portrait ? 0.48 : 0.95
      camera.position.x += offset * forward.z
      camera.position.z -= offset * forward.x
      camera.position.y += 2.64 - distance * Math.tan(grade)
      look.copy(rig.position).addScaledVector(forward, 1.25)
      look.y += 0.88 + grade * 1.25
      camera.lookAt(look)
      camera.rotation.reorder('YXZ')
      camera.rotation.y += yaw
      camera.rotation.x += pitch
    }
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
  }
}
