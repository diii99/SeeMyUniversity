import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { landscape } from './landscape.js'
import { asset } from './assets.js'

export const views = [
  { name: 'South lawn', eye: [47, 10, 84], target: [0, 19.6, 15], fov: 41 },
  { name: 'Portico', eye: [-10, 2, 46], target: [0, 6.9, 24], fov: 46 },
  { name: 'Bell tower', eye: [22, 29, 48], target: [0, 32, 17.66], fov: 43 },
  { name: 'East windows', eye: [33, 3, 10], target: [0, 7.7, 1], fov: 46 },
]
const lights = [
  {
    sun: 0xffefd6,
    power: 3.3,
    pos: [48, 78, 42],
    sky: 0xe7f5ff,
    ambient: 1.42,
    tint: 0xffffff,
    haze: 0xe7edf4,
  },
  {
    sun: 0xffd49b,
    power: 4.8,
    pos: [12, 42, 72],
    sky: 0xc7dcff,
    ambient: 1.38,
    tint: 0xfff9f3,
    haze: 0xffedd7,
  },
  {
    sun: 0xffac75,
    power: 0.65,
    pos: [-63, 18, 43],
    sky: 0x94b6fa,
    ambient: 0.91,
    tint: 0x7d93c6,
    haze: 0x9d9fbd,
  },
]

export function surface(model, maps) {
  const adjusted = new Set()
  model.updateMatrixWorld()
  model.traverse((mesh) => {
    if (!mesh.isMesh) return
    mesh.castShadow = mesh.receiveShadow = true
    const m = mesh.material,
      name = m.name
    const geo = mesh.geometry
    if (!geo.getAttribute('uv')) {
      const { position, normal } = geo.attributes
      const uv = []
      const p = new T.Vector3(),
        n = new T.Vector3()
      for (let i = 0; i < position.count; i++) {
        p.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld)
        n.fromBufferAttribute(normal, i).transformDirection(mesh.matrixWorld)
        if (Math.abs(n.y) > 0.7) uv.push(p.x, -p.z)
        else uv.push(Math.abs(n.x) > 0.7 ? p.z : p.x, p.y)
      }
      geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    }
    if (adjusted.has(m)) return
    adjusted.add(m)
    m.side = T.DoubleSide
    if (/Flemish|pavers/.test(name)) {
      m.map = maps.brick
      m.normalMap = maps.joints
      m.normalScale.set(0.57, 0.57)
      m.color.set(/Flemish/.test(name) ? 0xffb596 : 0xf5d2bf)
      m.roughness = 0.82
    } else if (/Bedford|ashlar|slate/.test(name)) {
      m.map = maps.grit
      m.color.multiply(new T.Color(2.2, 2.42, 2.68))
      m.bumpMap = maps.grit
      m.bumpScale = 0.002
    } else if (/clear lights|Glazing/.test(name)) {
      m.roughness = 0.07
      m.metalness = 0.63
      m.envMapIntensity = 1.9
    }
  })
}

export async function viewer(canvas, onMove) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
  })
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  renderer.shadowMap.autoUpdate = false
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(43, 1, 0.25, 500)
  const control = new OrbitControls(camera, canvas)
  control.enableDamping = true
  control.dampingFactor = 0.105
  control.enablePan = false
  control.rotateSpeed = 0.53
  control.zoomSpeed = 0.8
  control.minPolarAngle = 0.39
  const loader = new T.TextureLoader()
  const maps = {}
  const [gltf] = await Promise.all([
    new GLTFLoader().loadAsync(asset('swasey.glb')),
    ...['brick', 'grit', 'joints', 'sky', 'field'].map(async (key) => {
      const map = (maps[key] = await loader.loadAsync(asset(key + '.webp')))
      if (key !== 'joints') map.colorSpace = T.SRGBColorSpace
      map.wrapS = map.wrapT = T.RepeatWrapping
      map.anisotropy = 8
    }),
  ])
  const sky = maps.sky
  // The visible dome retains 4K. Convolve only a 1K copy for rough surfaces.
  const lightMap = document.createElement('canvas')
  lightMap.width = 1024
  lightMap.height = 512
  lightMap.getContext('2d').drawImage(sky.image, 0, 0, 1024, 512)
  scene.environment = new T.CanvasTexture(lightMap)
  scene.environment.colorSpace = T.SRGBColorSpace
  scene.environment.mapping = T.EquirectangularReflectionMapping
  scene.environmentIntensity = 0.38
  const dome = new T.Mesh(
    new T.SphereGeometry(360, 64, 32),
    new T.MeshBasicMaterial({
      map: sky,
      side: T.BackSide,
      toneMapped: false,
      fog: false,
    }),
  )
  dome.material.map.mapping = T.UVMapping
  dome.material.map.repeat.x = -1
  dome.rotation.y = 1.83
  scene.add(dome)
  scene.fog = new T.FogExp2(0xffebcf, 0.00255)
  const sun = new T.DirectionalLight()
  sun.castShadow = true
  Object.assign(sun.shadow.camera, { top: 42, bottom: -42, left: -42, right: 42, near: 1, far: 186 })
  sun.shadow.mapSize.setScalar(innerWidth < 680 ? 2048 : 4096)
  sun.shadow.normalBias = 0.031
  sun.shadow.bias = -0.00008
  sun.shadow.radius = 2
  sun.target.position.set(0, 10, 6)
  const fill = new T.HemisphereLight(0xddeeff, 0xd7b497)
  scene.add(sun, sun.target, fill)
  maps.brick.repeat.set(1, 1)
  maps.grit.repeat.set(0.85, 0.85)
  surface(gltf.scene, maps)
  scene.add(gltf.scene)
  const focus = new T.Vector4()
  landscape(scene, maps, focus)
  const lanterns = [-5.845, 0, 5.845].map((x) => {
    const lamp = new T.PointLight(0xffb964, 0, 13, 2)
    lamp.position.set(x, 7.9, 22.03)
    scene.add(lamp)
    return lamp
  })

  // Capture the landscape from the east windows. Keep it out of the GLB.
  const probe = new T.CubeCamera(0.5, 420, new T.WebGLCubeRenderTarget(256))
  probe.position.set(12, 5, 0)
  gltf.scene.traverse((o) => {
    if (o.isMesh && /clear lights|Glazing/.test(o.material.name))
      o.material.envMap = probe.renderTarget.texture
  })
  let current = 0,
    motion,
    dirty = true,
    painting = false,
    shift = 1
  const v = new T.Vector3()
  function limits() {
    const shot = views[current]
    const distance = v.fromArray(shot.eye).distanceTo(new T.Vector3(...shot.target))
    control.minDistance = distance * (current === 0 ? 0.6 : 0.54)
    control.minAzimuthAngle = current === 1 ? -1.21 : current === 3 ? 0.58 : -Infinity
    control.maxAzimuthAngle = current === 1 ? 1.21 : current === 3 ? 2.42 : Infinity
    control.maxDistance = distance * 1.28
    const floor = (1.6 - control.target.y) / Math.max(control.getDistance(), control.minDistance)
    control.maxPolarAngle = Math.acos(T.MathUtils.clamp(floor, -1, 1))
  }
  function frame(t) {
    painting = false
    if (motion) {
      const a = T.MathUtils.clamp((t - motion.start) / 1050, 0, 1)
      const u = a * a * (3 - 2 * a)
      const { from, to } = motion
      const radius = T.MathUtils.lerp(from.radius, to.radius, u)
      v.setFromSphericalCoords(
        radius,
        T.MathUtils.lerp(from.phi, to.phi, u),
        T.MathUtils.lerp(from.theta, to.theta, u),
      )
      control.target.lerpVectors(motion.origin, motion.target, u)
      camera.position.copy(control.target).add(v)
      camera.fov = T.MathUtils.lerp(motion.fov, views[current].fov, u)
      shift = T.MathUtils.lerp(motion.shift, current === 0 ? 1 : 0, u)
      projection()
      if (a >= 1) motion = null
      dirty = true
    }
    if (!motion) limits()
    if (control.update() || dirty) {
      dome.position.copy(camera.position)
      focus.set(...control.target.toArray(), 1)
      renderer.render(scene, camera)
      dirty = false
      request()
    }
  }
  function request() {
    if (!painting) requestAnimationFrame(frame)
    painting = true
  }
  function projection() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    camera.setViewOffset(w, h, w / h > 1.2 ? -0.064 * w * shift : 0, w / h < 0.9 ? 0.075 * h : 0, w, h)
    camera.zoom = w / h < 0.9 ? 0.8 : 1
    camera.updateProjectionMatrix()
  }
  function resize() {
    renderer.setPixelRatio(
      Math.min(devicePixelRatio, 2, Math.sqrt(3200000 / (innerWidth * innerHeight))),
    )
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false)
    projection()
    dirty = true
    request()
  }
  function show(index, instant = false) {
    current = index
    const view = views[index]
    const target = new T.Vector3(...view.target),
      eye = new T.Vector3(...view.eye)
    const from = new T.Spherical().setFromVector3(v.subVectors(camera.position, control.target))
    const to = new T.Spherical().setFromVector3(v.subVectors(eye, target))
    control.minDistance = 0
    control.maxDistance = Infinity
    control.minAzimuthAngle = -Infinity
    control.maxAzimuthAngle = Infinity
    control.maxPolarAngle = Math.PI
    control.enableDamping = false
    control.update()
    control.enableDamping = true
    if (instant || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      motion = null
      camera.position.copy(eye)
      control.target.copy(target)
      camera.fov = view.fov
      shift = current === 0 ? 1 : 0
      projection()
    } else {
      to.theta =
        from.theta + Math.atan2(Math.sin(to.theta - from.theta), Math.cos(to.theta - from.theta))
      motion = {
        start: performance.now(),
        origin: control.target.clone(),
        target,
        from,
        to,
        fov: camera.fov,
        shift,
      }
    }
    dirty = true
    request()
  }
  function light(index) {
    const state = lights[index]
    sun.position.set(...state.pos).add(sun.target.position)
    sun.color.set(state.sun)
    sun.intensity = state.power
    fill.color.set(state.sky)
    fill.intensity = state.ambient
    dome.material.color.set(state.tint)
    scene.fog.color.set(state.haze)
    scene.environmentIntensity = index === 2 ? 0.18 : 0.38
    gltf.scene.traverse((o) => {
      if (o.isMesh && /lamps|clear lights|Glazing/.test(o.material.name)) {
        o.material.emissive.set(0xff9f41)
        o.material.emissiveIntensity =
          (index === 2 ? 0.82 : 0.026) * (/lamps/.test(o.material.name) ? 4 : 1)
      }
    })
    gltf.scene.visible = false
    focus.w = 0
    for (const lamp of lanterns) lamp.intensity = index === 2 ? 47 : 0
    dome.position.copy(probe.position)
    sun.castShadow = false
    probe.update(renderer, scene)
    sun.castShadow = true
    gltf.scene.visible = true
    renderer.shadowMap.needsUpdate = true
    dirty = true
    request()
  }
  control.addEventListener('start', () => {
    motion = null
    onMove()
  })
  control.addEventListener('change', () => {
    dirty = true
    request()
  })
  window.addEventListener('resize', resize)
  resize()
  show(0, true)
  light(1)
  frame(performance.now())
  return {
    show,
    light,
    zoom(factor) {
      motion = null
      camera.position.sub(control.target).multiplyScalar(factor).add(control.target)
      control.update()
      request()
    },
  }
}
