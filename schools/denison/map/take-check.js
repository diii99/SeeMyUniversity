// Test the web-only additions and sightlines separately from the source Blender world.
import {readFileSync,writeFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {strict as assert} from 'node:assert'
import {Vector3 as V, DoubleSide, Raycaster, Sphere,PerspectiveCamera} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshBVH,acceleratedRaycast} from 'three-mesh-bvh'
import {prepareSite,alignDining} from './site.js'
import {places} from './places.js'

const folder=process.argv[2]||JSON.parse(readFileSync('outputs/hill-tour/current.json')).path
const job=JSON.parse(readFileSync(folder+'/plan.json'))
const rows=JSON.parse(readFileSync(job.path))
const read=name=>readFileSync(new URL('./public/'+name,import.meta.url))
const data=JSON.parse(read('map.json'))
const loader=new GLTFLoader()
const load=async name=>(await loader.parseAsync(Uint8Array.from(gunzipSync(read(name+'.glb.gz'))).buffer,'')).scene
const base=await load('campus')
const trees=prepareSite(base,data)
const meshes=[...base.children]
for(const [name] of data.detail){
  const group=await load(name)
  alignDining(group)
  meshes.push(...group.children)
}
const ray=new Raycaster()
ray.firstHitOnly=true
const sphere=new Sphere(new V(),.31)
const floor=new Float64Array(rows.length).fill(-Infinity)
const hits=new Map()
const eyes=rows.map(([,x,y,z])=>new V(x,z,-y))
const walking=i=>job.walks.some(([a,b])=>i>=a*job.fps && i<=b*job.fps)
const down=new V(0,-1,0)
for(const m of meshes){
  const g=m.geometry
  m.material.side=DoubleSide
  m.raycast=acceleratedRaycast
  g.boundsTree??=new MeshBVH(g)
  g.computeBoundingBox()
  const box=g.boundingBox.clone().expandByScalar(3)
  ray.far=3
  for(let i=0;i<eyes.length;i++){
    const p=eyes[i]
    if(!box.containsPoint(p))continue
    if(walking(i)){
      ray.set(p,down)
      const h=ray.intersectObject(m,false)[0]
      if(h)floor[i]=Math.max(floor[i],h.point.y)
    }
    for(let y=0;y<1.25;y+=.3){
      sphere.center.copy(p)
      sphere.center.y-=y
      if(g.boundsTree.intersectsSphere(sphere))hits.set(m.name,rows[i][0])
    }
  }
}
const walks=job.walks.map(([a,b,name])=>{
  const s=a*job.fps
  const heights=Array.from(floor.slice(s,b*job.fps+1),(h,i)=>eyes[s+i].y-h)
  const step=Math.max(...heights.slice(1).map((_,i)=>Math.abs(floor[s+i+1]-floor[s+i])))
  return {name,min:Math.min(...heights),max:Math.max(...heights),step}
})
console.log({walks:walks.filter(w=>w.step>.05||w.min<1.55||w.max>1.70),hits:[...hits]})
const cam=new PerspectiveCamera(360/Math.PI*Math.atan(18/job.lens/(16/9)),16/9,.18,4000)
const targets=places(data.places)
// Separate old map anchors and installed roof estimates.
for(const [id,x,n,h] of [['annex',-44.27,-293,-28],['monomoy',-42.88,-330.79,-28],
  ['parking',155,51.8,-13],['tri-delta',6,-256,-28]]){
  const t=targets.find(p=>p.id===id)
  t.original=[t.x,-t.z,t.h]
  Object.assign(t,{x,z:-n,h})
}
for(const [x,y,z] of [[74,697,-33],[157,712,-32.16]])
  targets.push({id:'ServiceBay'+x,name:'Service shed '+x,short:'Service shed '+x,x,z:-y,h:z+5.5,floor:z})
// Sample a nine-point neighbourhood of each directory anchor. A close first
// surface is a visibility candidate, not proof of the identity of a facade.
const result=[]
for(const t of targets){
  const radius=t.gate?2.5:5
  const top=t.id==='386124249'?22:t.h
  const target=new V(t.x,top,t.z)
  const candidates=[]
  for(let i=0;i<rows.length;i+=12){
    const eye=eyes[i],dist=eye.distanceTo(target)
    if(dist>225)continue
    cam.position.copy(eye)
    cam.rotation.set(rows[i][5],rows[i][4]-Math.PI/2,0,'YXZ')
    cam.updateMatrixWorld()
    const v=target.clone().project(cam)
    if(v.z>1||v.z<0||Math.abs(v.x)>.9||Math.abs(v.y)>.87)continue
    candidates.push({frame:i+1,x:v.x,y:v.y,dist,score:dist*(1+.75*Math.hypot(v.x,v.y))})
  }
  candidates.sort((a,b)=>a.score-b.score)
  let best
  for(const c of candidates.slice(0,job.transitions?200:60)){
    const o=eyes[c.frame-1]
    let clear=0
    for(const dx of [-radius,0,radius])for(const dz of [-radius,0,radius]){
      const aim=new V(t.x+dx,top,t.z+dz)
      const dir=aim.clone().sub(o).normalize()
      const range=aim.distanceTo(o)
      ray.set(o,dir)
      ray.far=range+28
      const hit=ray.intersectObjects(meshes,false)[0]
      if(!hit || hit.distance<range-23 || hit.distance>range+19)continue
      const blocked=trees.some(([x,n,z,h])=>{
        const d=(x-o.x)*dir.x+(z+.67*h-o.y)*dir.y+(-n-o.z)*dir.z
        return d>0 && d<hit.distance && Math.hypot(x-o.x-d*dir.x,(z+.67*h-o.y-d*dir.y)*.82,-n-o.z-d*dir.z)<Math.min(21,h)*.29
      })
      if(!blocked)clear++
    }
    if(!best || clear>best.clear)best={...c,clear}
    if(clear>=8)break
  }
  result.push({...t,best})
  if(!job.cuts && (!best||best.clear<5||best.dist>150))console.log(t.short,best)
}
writeFileSync(folder+'/coverage.json',JSON.stringify({result,walks,hits:[...hits]},null,2))
assert(!hits.size&&walks.every(w=>w.step<=.05&&w.min>1.55&&w.max<1.70))
assert(result.length===104)
if (!job.cuts) assert(result.every(p=>p.best && p.best.clear>=4))
