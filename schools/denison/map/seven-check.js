// Inspect rendered geometry independently of the Blender tests and the map's roof anchors.
import { readFileSync, writeFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { strict as assert } from 'node:assert'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshBVH, acceleratedRaycast } from 'three-mesh-bvh'
import { prepareSite, alignDining } from './site.js'
import { openCurtis } from './curtis-span.js'

const json = file => JSON.parse(readFileSync(file))
const root = json('outputs/flight-seven/current.json').path
const spec = json(root+'/plan.json')
const rows = json(spec.path)
const folder = new URL('./public/', import.meta.url)
const loader = new GLTFLoader()
const load = async name => (await loader.parseAsync(
  Uint8Array.from(gunzipSync(readFileSync(new URL(name+'.glb.gz',folder)))).buffer,'')).scene
const base = await load('campus')
const data = json(new URL('map.json',folder))
prepareSite(base,data)
const meshes = [...base.children]
openCurtis(meshes)
for (const [name] of data.detail) {
  const group = await load(name)
  alignDining(group)
  meshes.push(...group.children)
}
const span = json(root+'/geometry.json')['Curtis | open arcade']
const geometry = new T.BufferGeometry()
geometry.setAttribute('position',new T.Float32BufferAttribute(span.positions.flat(),3))
geometry.setIndex(span.triangles.flat())
geometry.applyMatrix4(new T.Matrix4().makeRotationX(-Math.PI/2)
  .multiply(new T.Matrix4().set(...span.instances[0].flat())))
const arcade = new T.Mesh(geometry)
arcade.name = 'Curtis span'
meshes.push(arcade)
for (const m of meshes) {
  m.material.side = T.DoubleSide
  m.raycast = acceleratedRaycast
  m.geometry.boundsTree ??= new MeshBVH(m.geometry)
}
const ray = new T.Raycaster()
ray.firstHitOnly = true
function cast(start, end) {
  ray.set(start,end.clone().sub(start).normalize())
  ray.far = start.distanceTo(end)
  return ray.intersectObjects(meshes,false)[0]
}
const c = Math.cos(.146203), s = Math.sin(.146203)
const bay = (u,v,h) => new T.Vector3(-447.788+c*u+s*v,h,-51.286+s*u-c*v)
let rays = 0
for (let k=0; k<=280; k++) {
  const v = 2.05+k*.05
  for (const h of [9.55,11,12.5]) {
    // At ankle height the uphill grade facing begins at u = -22.453 m.
    const hit = cast(bay(-12.6,v,h),bay(h<11 ? -22.45 : -22.46,v,h))
    assert(!hit,JSON.stringify([v,h,hit?.object.name,hit?.point]))
    rays++
  }
}
for (const u of [-22.3,-17.6,-12.91]) {
  for (const h of [9.55,11,12.5]) {
    assert(!cast(bay(u,2,h),bay(u,16.1,h)))
    rays++
  }
}
const camera = new T.PerspectiveCamera(360/Math.PI*Math.atan(18/spec.lens/(16/9)),16/9,.18,4000)
const hall = json('art/east.json')
const targets = []
const start = Math.round(spec.walks.at(-1)[0]*spec.fps)
for (const [name,offset,j] of [['Shepardson',0,0],['Crawford',100,0],['Sawyer',136,-3],['Beaver',251,3]]) {
  const {centre:[x,y,h],yaw:a,size:[width,depth]} = hall[name]
  const u = j*width/13
  const v = name==='Crawford' ? -8.38 : -depth/2
  const point = new T.Vector3(x+u*Math.cos(a)-v*Math.sin(a),h+2.4,-y-u*Math.sin(a)-v*Math.cos(a))
  const [frame,e,n,z,yaw,pitch] = rows[start+offset]
  camera.position.set(e,z,-n)
  camera.rotation.set(pitch,yaw-Math.PI/2,0,'YXZ')
  camera.updateMatrixWorld()
  const projected = point.clone().project(camera)
  const hit = cast(camera.position,point.clone().lerp(camera.position,-.12))
  const delta = hit?.point.distanceTo(point)
  const result = {frame,name,x:(1+projected.x)*320,y:(1-projected.y)*180,delta,mesh:hit?.object.name}
  console.log(result)
  assert(Math.abs(projected.x)<.8 && Math.abs(projected.y)<.85 && projected.z<1)
  assert(hit && delta<2)
  targets.push(result)
}
const angles = rows.slice(start,start+253).map(r=>r[4]*180/Math.PI)
const speed = angles.slice(1).map((a,i)=>(a-angles[i])*spec.fps)
const turn = angles.at(-1)-angles[0]
assert(Math.abs(turn-180)<.0001 && Math.min(...speed)>0 && Math.max(...speed)<20.88)
const record = {route:spec.sha,rays,targets,turn,peak:Math.max(...speed),seconds:speed.length/spec.fps}
writeFileSync(root+'/seven-check.json',JSON.stringify(record,null,2))
console.log(rays,'unobstructed Curtis lines. East Quad sweep',turn,'degrees.')
