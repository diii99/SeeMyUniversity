import * as T from 'three'

// Shared cutout of a small leafy twig. Per-spray colour is applied in 3D.
export function sprayTexture(rand) {
  const c = document.createElement('canvas')
  c.width = c.height = 512
  const ctx = c.getContext('2d')
  function twig(x, y, angle, length, level) {
    const dx = Math.cos(angle) * length,
      dy = Math.sin(angle) * length
    ctx.strokeStyle = '#62594c'
    ctx.lineWidth = level + 1
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x + dx, y + dy)
    ctx.stroke()
    for (let i = 0; i < 8; i++) {
      const t = 0.2 + i / 10
      const a = angle + (i % 2 ? 1 : -1) * (0.35 + rand() * 0.93)
      if (level) twig(x + t * dx, y + t * dy, a, length * (0.42 + rand() * 0.23), level - 1)
      else {
        ctx.save()
        ctx.translate(x + dx * t, y + dy * t)
        ctx.rotate(a)
        const l = 8 + rand() * 20,
          w = l * (0.15 + rand() * 0.24)
        const v = 132 + rand() * 123
        ctx.fillStyle = 'rgb(' + v + ',' + v + ',' + v + ')'
        ctx.beginPath()
        ctx.moveTo(0, 0)
        ctx.bezierCurveTo(l * 0.35, w, l * 0.7, w, l, 0)
        ctx.bezierCurveTo(l * 0.75, -w, l * 0.25, -w, 0, 0)
        ctx.fill()
        ctx.restore()
      }
    }
  }
  twig(254, 490, -1.57, 262, 2)
  const map = new T.CanvasTexture(c)
  map.anisotropy = 4
  return map
}

export function landscape(scene, maps, focus) {
  let seed = 9205
  function rand() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const V = T.Vector3,
    up = new V(0, 1, 0)
  function tile(map, n, m = n) {
    const t = map.clone()
    t.repeat.set(n, m)
    t.needsUpdate = true
    return t
  }
  const turf = new T.MeshStandardMaterial({ color: 0x9cbc63, map: tile(maps.field, 18), roughness: 1 })
  function pad(w, d, x, z, y, mat, angle = 0) {
    const obj = new T.Mesh(new T.PlaneGeometry(w, d), mat)
    obj.rotation.order = 'YXZ'
    obj.rotation.set(-Math.PI / 2, angle, 0)
    obj.position.set(x, y, z)
    obj.receiveShadow = true
    scene.add(obj)
  }
  pad(450, 450, 0, 0, -0.014, turf)
  function path(w, d, x, z, angle = 0) {
    pad(
      w,
      d,
      x,
      z,
      0.006,
      new T.MeshStandardMaterial({
        map: tile(maps.brick, w / 1.15, d / 1.38),
        color: 0xd9b5a1,
        roughness: 0.86,
        normalMap: tile(maps.joints, w / 1.15, d / 1.38),
        normalScale: new T.Vector2(0.48, 0.48),
      }),
      angle,
    )
  }
  path(6.8, 95, 0, 79.8)
  path(4, 99, 30.9, 70, 0.647)
  path(4, 99, -30.9, 70, -0.647)

  // Feathered root and foundation occlusion in addition to the directional shadow.
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const ctx = c.getContext('2d'),
    g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  g.addColorStop(0, '#151003dd')
  g.addColorStop(0.32, '#110c0840')
  g.addColorStop(1, '#14100900')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 128, 128)
  const shade = new T.MeshBasicMaterial({
    map: new T.CanvasTexture(c),
    transparent: true,
    depthWrite: false,
  })
  for (let s of [-1, 1]) for (let i = -20; i < 23; i += 2) pad(8, 9, 11 * s, i, -0.006, shade)

  const twig = new T.MeshLambertMaterial({
    map: sprayTexture(rand),
    side: T.DoubleSide,
    alphaTest: 0.38,
    alphaToCoverage: true,
  })
  const bark = new T.MeshStandardMaterial({ color: 0x4e3724, map: tile(maps.grit, 1, 2) })
  const cylinder = new T.CylinderGeometry(0.71, 1, 1, 7, 1, true)
  const card = new T.PlaneGeometry(1, 1)
  const leafData = [],
    woodData = [],
    leafRoots = [],
    woodRoots = []
  let root
  const matrix = new T.Object3D()
  function branch(start, dir, radius, depth, color) {
    const end = start.clone().add(dir)
    matrix.position.lerpVectors(start, end, 0.5)
    matrix.quaternion.setFromUnitVectors(up, dir.clone().normalize())
    matrix.scale.set(radius, dir.length() + radius * 0.75, radius)
    matrix.updateMatrix()
    woodData.push(matrix.matrix.clone())
    woodRoots.push(...root)
    if (depth === 0) {
      for (let i = 0; i < 11; i++) {
        const size = dir.length() * (0.92 + rand() * 0.87)
        const a = rand() * Math.PI * 2
        const radial = new V(Math.cos(a), rand() * 1.6 - 0.45, Math.sin(a)).multiplyScalar(size * 0.33)
        matrix.position.copy(end).add(radial)
        matrix.rotation.set(rand() * 3, a, rand() * 3)
        matrix.scale.set(size, size, 1)
        matrix.updateMatrix()
        const tint = color
          .clone()
          .multiplyScalar((0.46 + rand() * 0.82) * Math.min(1.5, 0.61 + end.y * 0.047))
        leafData.push([matrix.matrix.clone(), tint])
        leafRoots.push(...root)
      }
      return
    }
    const angle = rand() * 6.28
    for (let j = 0; j < 3; j++) {
      const a = angle + j * 2.094 + rand() * 0.67,
        s = 0.45 + rand() * 0.91
      const v = new V(Math.cos(a) * s, rand() * 0.87 - 0.24, Math.sin(a) * s)
      v.addScaledVector(dir.clone().normalize(), 0.94)
        .normalize()
        .multiplyScalar(dir.length() * (0.64 + rand() * 0.21))
      branch(
        start.clone().lerp(end, j === 0 ? 1 : 0.68 + rand() * 0.31),
        v,
        radius * 0.55,
        depth - 1,
        color,
      )
    }
  }
  const palette = [0x83932a, 0x926223, 0x576c1a, 0x95411c, 0x949225, 0x445b1d]
  function tree(x, z, h, k, depth = 3) {
    root = [x, z, h]
    const p = new V(x, depth === 1 ? -h * 0.48 : 0, z)
    if (depth === 3) pad(h * 0.86, h * 0.86, x, z, -0.004, shade)
    branch(
      p,
      new V((rand() - 0.5) * h * 0.06, h * 0.37, (rand() - 0.5) * h * 0.06),
      h * 0.018,
      depth,
      new T.Color(palette[k]),
    )
  }
  for (let i = 0; i < 95; i++) {
    const a = i * 2.4,
      d = 55 + rand() * 65
    if (d * Math.cos(a) > 37 && Math.abs(d * Math.sin(a)) < 62) continue
    tree(d * Math.sin(a), d * Math.cos(a), 17 + rand() * 29, i % 6, 2)
  }
  for (const row of [
    [-25, 18, 21, 5],
    [-32, 32, 23, 1],
    [-19, -9, 14, 4],
    [-30, -18, 23, 0],
    [27, -19, 22, 1],
    [38, -9, 19, 2],
    [42, 12, 23, 3],
    [29, 19, 16, 4],
    [8, 61, 27, 2],
    [48, 52, 30, 0],
    [-11, 52, 18, 3],
    [-32, 54, 24, 0],
    [-20, -41, 25, 5],
    [0, -34, 20, 3],
    [24, -44, 24, 4],
  ])
    tree(...row)
  for (let s of [-1, 1]) {
    for (let j = 0; j < 32; j++)
      tree(s * (13.1 + rand() * 0.6), -19 + j * 1.27, 2.6 + rand() * 0.97, j % 2 ? 5 : 2, 1)
    for (let j = 0; j < 13; j++)
      tree(s * (10.5 + j * 0.55), 33.45 + rand() * 0.3, 1.75 + rand() * 0.66, j % 2 ? 2 : 5, 1)
  }
  for (let i = 0; i < 230; i++) {
    const angle = i * 2.4,
      d = 143 + rand() * 12
    tree(d * Math.sin(angle), d * Math.cos(angle), 27 + rand() * 19, [0, 2, 5, 5, 2][i % 5], 1)
  }
  function instances(geometry, material, data, roots) {
    // Fade whole trees between the lens and the chapel, retaining their shadows.
    geometry.setAttribute('tree', new T.InstancedBufferAttribute(new Float32Array(roots), 3))
    material.onBeforeCompile = (shader) => {
      shader.uniforms.focus = { value: focus }
      shader.vertexShader =
        'attribute vec3 tree; uniform vec4 focus; varying float visibility;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
          #include <begin_vertex>
          visibility=1.0;
          if(focus.w>0.0 && tree.z>5.0) {
            vec2 delta=cameraPosition.xz-focus.xz;
            float radius=length(delta);
            vec2 dir=delta/max(.01,radius);
            vec2 offset=tree.xy-focus.xz;
            float along=dot(dir,offset);
            float side=abs(dot(vec2(dir.y,-dir.x),offset));
            float nearEye=length(cameraPosition.xz-tree.xy);
            float edge=max(12.,tree.z*.61);
            float inFront=smoothstep(10.,19.,along)*(1.-smoothstep(radius,radius+13.,along));
            visibility=(1.-inFront*(1.-smoothstep(edge-6.,edge,side)))
              *smoothstep(5.,13.,nearEye);
          }
        `,
        )
      shader.fragmentShader =
        'varying float visibility;\n' +
        shader.fragmentShader.replace(
          '#include <clipping_planes_fragment>',
          `
          #include <clipping_planes_fragment>
          if(visibility<1. && visibility<=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584)))))discard;
        `,
        )
    }
    const obj = new T.InstancedMesh(geometry, material, data.length)
    data.forEach((m, i) => {
      obj.setMatrixAt(i, m[0] || m)
      if (m[1]) obj.setColorAt(i, m[1])
    })
    obj.castShadow = obj.receiveShadow = true
    scene.add(obj)
  }
  instances(cylinder, bark, woodData, woodRoots)
  instances(card, twig, leafData, leafRoots)
}
