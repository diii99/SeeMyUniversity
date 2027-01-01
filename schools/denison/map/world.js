import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshBVH, acceleratedRaycast } from 'three-mesh-bvh'
import { facade, meshNet } from './finishes.js'
import { grove } from './trees.js'
import { prepareSite, alignDining } from './site.js'

const profiles = {
  low: { pixels: 1200000, ratio: 1, scale: 0.8, detail: 70, trees: 90, anisotropy: 2 },
  medium: { pixels: 2800000, ratio: 2, scale: 1, detail: 110, trees: 154, anisotropy: 4 },
  high: { pixels: 6500000, ratio: 3, scale: 1.5, detail: 225, trees: 210, anisotropy: 12 },
}
const V = T.Vector3
const bundled = JSON.parse(globalThis.document?.querySelector('#data')?.textContent || '{}')
function url(key) {
  return bundled[key] ?? './' + key
}
async function get(name) {
  const r = await fetch(url(name))
  if (!r.ok) throw new Error('Missing ' + name)
  return r
}
const loader = new GLTFLoader()
async function glb(name) {
  const r = await get(name + '.glb.gz')
  let buf = await r.arrayBuffer()
  if (new Uint8Array(buf)[0] === 31)
    buf = await new Response(
      new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip')),
    ).arrayBuffer()
  return (await loader.parseAsync(buf, '')).scene
}
const image = async (name) => {
  const t = await new T.TextureLoader().loadAsync(url(name + '.webp'))
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 4
  return t
}

export async function world(canvas, notify, film = false) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: !film,
    powerPreference: 'high-performance',
  })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.autoUpdate = false
  renderer.shadowMap.type = T.PCFShadowMap
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(39, 1, 0.25, 6000)
  const [data, base, sky, grass, brick, joints] = await Promise.all([
    get('map.json').then((r) => r.json()),
    glb('campus'),
    image('sky'),
    image('field'),
    image('brick'),
    image('joints'),
  ])
  const dome = new T.Mesh(
    new T.SphereGeometry(3200, 48, 24),
    new T.MeshBasicMaterial({ map: sky, side: T.BackSide, fog: false }),
  )
  scene.add(dome, base)
  scene.fog = new T.FogExp2(0xe6e7dd, 0.00017)
  const light = new T.DirectionalLight(0xffebcc, 2.65)
  const fill = new T.HemisphereLight(0xf2f6ff, 0xf0daba, 1.72)
  light.castShadow = true
  let quality = 'medium'
  let profile = profiles.medium
  light.shadow.normalBias = 0.06
  light.shadow.bias = -0.00006
  light.shadow.radius = 1.7
  scene.add(fill, light, light.target)
  grass.wrapS = grass.wrapT = brick.wrapS = brick.wrapT = T.RepeatWrapping
  // Preserve linked coverage on the ground while providing close range grain.
  joints.colorSpace = T.NoColorSpace
  joints.wrapS = joints.wrapT = T.RepeatWrapping
  const standard = facade(brick, joints, sky, false)
  const detailed = facade(brick, joints, sky, true)
  let architecture = standard
  const nets = meshNet()
  const siteMaterial = new T.MeshStandardMaterial({
    side: T.DoubleSide,
    flatShading: true,
    vertexColors: true,
  })
  const buildings = []
  function finish(mat) {
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.grain = { value: grass }
      shader.vertexShader =
        'varying vec3 site;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nsite=position;',
        )
      shader.fragmentShader =
        'varying vec3 site;uniform sampler2D grain;\n' +
        shader.fragmentShader.replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          if(site.x>270.4 && site.x<276. && site.z>79. && site.z<85. && diffuseColor.r>diffuseColor.g*1.16) diffuseColor.rgb=vec3(.13,.133,.12);
          diffuseColor.rgb*=.79+.92*texture2D(grain,site.xz/16.).r+.12*texture2D(grain,site.xz/51.).r;
          // Herringbone pavers inside the red Main Street apron only.
          if(site.x>114. && site.x<138. && site.z>219. && site.z<234. && diffuseColor.r>diffuseColor.g*2.2) {
            vec2 p = mat2(.746,-.666,.666,.746)*(site.xz-vec2(130.,220.))/.103;
            float pixels = length(fwidth(p));
            float stripe = mod(floor(p.x)-floor(p.y),4.);
            vec2 span = stripe<2. ? vec2(2.,1.) : vec2(1.,2.);
            vec2 q = fract(p)+(stripe<2. ? vec2(stripe,0.) : vec2(0.,3.-stripe));
            vec2 edge = min(q,span-q);
            float fill = smoothstep(.023-.26*pixels,.023+.26*pixels,min(edge.x,edge.y));
            vec2 origin = floor(p-q+.01);
            vec3 noiseKey = fract(origin.xyx*vec3(.1031,.1030,.0973));
            noiseKey += dot(noiseKey,noiseKey.yzx+33.33);
            float color = fract((noiseKey.x+noiseKey.y)*noiseKey.z);
            float fade = 1.-smoothstep(.3,1.35,pixels);
            diffuseColor.rgb *= vec3(.92,1.13,1.31)*mix(1.,mix(1.68,.77+.42*color,fill),fade);
          }`,
        )
    }
    return mat
  }
  const land = [],
    walls = []
  const trees = prepareSite(base, data)
  await Promise.all(
    base.children.map(async (mesh) => {
      const geo = mesh.geometry
      geo.computeBoundingBox()
      const spec = data.ground[mesh.name]
      if (spec) {
        land.push(mesh)
        const [x, y] = spec,
          positions = geo.attributes.position
        const uv = new Float32Array(positions.count * 2)
        for (let i = 0; i < positions.count; i++) {
          uv[i * 2] = (positions.getX(i) - x) / 300
          uv[i * 2 + 1] = (-positions.getZ(i) - y) / 300
        }
        geo.setAttribute('uv', new T.BufferAttribute(uv, 2))
        geo.computeVertexNormals()
        mesh.material = finish(
          new T.MeshStandardMaterial({ map: await image(mesh.name), side: T.DoubleSide }),
        )
      } else {
        if (
          mesh.name.startsWith('block') ||
          mesh.name.startsWith('Doors') ||
          mesh.name.startsWith('Gate') ||
          mesh.name === 'DiningWalk' ||
          mesh.name === 'Facilities' ||
          mesh.name.startsWith('ServiceBay')
        ) {
          mesh.material = architecture
          buildings.push(mesh)
        } else mesh.material = mesh.name.endsWith('MeshNet') ? nets : siteMaterial
        if (mesh.name === 'NorthGround') land.push(mesh)
        else walls.push(mesh)
      }
      mesh.castShadow = mesh.receiveShadow = mesh.material !== nets
      mesh.raycast = acceleratedRaycast
    }),
  )
  if (land.length !== 15) throw Error('Terrain tile missing')
  const forest = grove(scene, trees,film ? trees.length : 230)
  const { ray, cast, safe, step } = walking(base, land, walls, forest)
  let needs = true,
    busy = false,
    last = new V(Infinity, 0, 0),
    extent = 0,
    foliage = true
  const tiles = data.detail.map(([name, x, y, X, Y]) => ({ name, x, y, X, Y }))
  function dispose(tile) {
    for (const mesh of tile.group.children) mesh.geometry.dispose()
    scene.remove(tile.group)
    tile.group = null
  }
  function stream() {
    if (busy) return
    const t = tiles
      .filter((t) => !t.group && !t.attempted && t.distance < profile.detail)
      .sort((a, b) => a.distance - b.distance)[0]
    if (!t) return
    busy = true
    // Mark the visit before loading. Leaving can reset it even while the request is pending.
    t.attempted = true
    glb(t.name)
      .then((group) => {
        alignDining(group)
        t.group = group
        for (const m of group.children) {
          m.material = architecture
          m.receiveShadow = m.castShadow = true
        }
        t.attempted = false
        if (t.distance > profile.detail + 40) dispose(t)
        else {
          scene.add(group)
          needs = true
        }
      })
      .catch((e) => {
        notify('Detail unavailable · ' + t.name)
        console.error(e)
      })
      .finally(() => {
        busy = false
        stream()
      })
  }
  function render(close = false) {
    const p = camera.position
    // Keep centimetre-scale inlays distinct from the turf at overview distances.
    const clip = close ? 0.25 : Math.max(0.25, p.y * 0.046)
    if (camera.near !== clip) {
      camera.near = clip
      camera.updateProjectionMatrix()
    }
    const span = close
      ? quality === 'high'
        ? 95
        : 125
      : p.y > 250
        ? 875
        : quality === 'high'
          ? 175
          : 285
    if (span !== extent || last.distanceToSquared(p) > (span === 875 ? 650 : span * 0.29) ** 2) {
      extent = span
      last.copy(p)
      const center =
        extent === 875
          ? new V(-80, -10, -165)
          : p.clone().addScaledVector(camera.getWorldDirection(new V()), span * 0.39)
      center.y = 0
      light.target.position.copy(center)
      light.position.copy(center).add(new V(-730, 1250, 645))
      Object.assign(light.shadow.camera, {
        left: -span,
        right: span,
        top: span,
        bottom: -span,
        near: 10,
        far: 3100,
      })
      light.shadow.camera.updateProjectionMatrix()
      light.shadow.normalBias = span === 875 ? 0.36 : 0.039
      needs = true
    }
    if (forest.update(p, profile.trees)) needs = true
    for (const t of tiles) {
      t.distance = Math.hypot(
        Math.max(t.x - p.x, 0, p.x - t.X),
        Math.max(t.y + p.z, 0, -p.z - t.Y),
        Math.max(0, p.y - 35),
      )
      if (t.distance > profile.detail + 45) {
        t.attempted = false
        if (t.group) {
          dispose(t)
          needs = true
        }
      }
    }
    stream()
    dome.visible = close
    dome.position.copy(p)
    scene.fog.density = close ? 0.00166 : 0.00014
    if (needs) renderer.shadowMap.needsUpdate = true
    renderer.render(scene, camera)
    needs = false
  }
  function resize() {
    const mobile = innerWidth <= 730
    const size = Math.min(
      renderer.capabilities.maxTextureSize,
      quality === 'high' ? 4096 : (mobile ? 2048 : 4096) * (quality === 'low' ? 0.5 : 1),
    )
    if (light.shadow.mapSize.x !== size) {
      light.shadow.map?.dispose()
      light.shadow.map = null
      light.shadow.mapSize.set(size, size)
      needs = true
    }
    renderer.setPixelRatio(
      Math.min(
        profile.ratio,
        devicePixelRatio * profile.scale,
        Math.sqrt(profile.pixels / innerWidth / innerHeight),
      ),
    )
    renderer.setSize(innerWidth, innerHeight, false)
  }
  resize()
  return {
    // Offline motion review keeps the same geometry resident for the whole take.
    async film() {
      for (const t of tiles) {
        const group = await glb(t.name)
        alignDining(group)
        for (const m of group.children) {
          m.material = detailed
          m.receiveShadow = m.castShadow = true
        }
        scene.add(group)
      }
      forest.update(camera.position, Infinity)
      return { renderer, scene, light, fill, dome, base, forest, trees }
    },
    add: (o) => scene.add(o),
    data,
    camera,
    render,
    resize,
    safe,
    step,
    canvas,
    dirty: () => needs,
    setQuality(value) {
      quality = value
      profile = profiles[value]
      architecture = value === 'high' ? detailed : standard
      for (const m of buildings) m.material = architecture
      for (const t of tiles)
        if (t.group) for (const m of t.group.children) m.material = architecture
      extent = 0
      for (const texture of [
        grass,
        brick,
        joints,
        ...land.map((m) => m.material.map).filter(Boolean),
      ]) {
        texture.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), profile.anisotropy)
        texture.needsUpdate = true
      }
      resize()
      needs = true
    },
    trees(show) {
      foliage = show
      forest.root.visible = foliage
      needs = true
    },
    pick: (point) => {
      ray.setFromCamera(point, camera)
      return cast(ray.ray.origin, ray.ray.direction, 6000, base.children)?.point
    },
  }
}

export function walking(base, land, walls, forest) {
  const ray = new T.Raycaster()
  ray.firstHitOnly = true
  function cast(origin, direction, limit, targets) {
    ray.set(origin, direction)
    ray.far = limit
    let hit = null
    for (const mesh of targets) {
      if (!ray.ray.intersectsBox(mesh.geometry.boundingBox)) continue
      const geo = mesh.geometry
      if (!geo.boundsTree) geo.boundsTree = new MeshBVH(geo)
      const h = ray.intersectObject(mesh, false)[0]
      if (h && (!hit || h.distance < hit.distance)) hit = h
    }
    return hit
  }
  const down = new V(0, -1, 0)
  function support(x, z, level) {
    const origin = new V(x, level + 0.27, z)
    const h = cast(origin, down, 0.615, base.children)
    return h && Math.abs(h.face.normal.y) > 0.64 ? h.point.y : null
  }
  function safe(x, z) {
    if (forest.blocked(x, z)) return null
    const o = new V(x, 100, z)
    const h = cast(o, down, 180, land)
    if (!h || Math.abs(h.face.normal.y) < 0.85) return null
    const b = cast(o, down, h.distance + 0.01, walls)
    if (
      b &&
      b.point.y - h.point.y > 0.22 &&
      !(b.object.name === 'Common' && b.point.y < 1.21 && Math.abs(b.face.normal.y) > 0.95)
    )
      return null
    const eye = new V(x, (b ?? h).point.y + 1.625, z)
    for (const mesh of walls) {
      const geo = mesh.geometry
      if (geo.boundingBox.distanceToPoint(eye) > 2) continue
      geo.boundsTree ??= new MeshBVH(geo)
      for (const offset of [0, 0.4, 0.8, 1.2]) {
        if (
          geo.boundsTree.intersectsSphere(new T.Sphere(eye.clone().sub(new V(0, offset, 0)), 0.34))
        )
          return null
      }
    }
    return eye
  }
  function step(eye, delta) {
    const x = eye.x + delta.x,
      z = eye.z + delta.z
    const h = support(x, z, eye.y - 1.625)
    if (h === null) return false
    const d = delta.clone().normalize()
    // Test the legs from the higher support on a rise. A forward
    // probe from the lower tread can hit the next nosing.
    for (const v of [0.1, 0.72, 1.22]) {
      if (
        cast(
          new V(eye.x, (v === 1.22 ? Math.max(eye.y, h + 1.625) : eye.y) - v, eye.z),
          d,
          delta.length() + 0.32,
          walls,
        )
      )
        return false
    }
    if (forest.blocked(eye.x + delta.x, eye.z + delta.z)) return false
    eye.add(delta)
    eye.y = h + 1.625
    return true
  }
  return { ray, cast, safe, step }
}

