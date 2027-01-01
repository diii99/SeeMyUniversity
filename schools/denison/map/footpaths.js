// Look for clear pedestrian lines in the rendered study. Coordinates are east, north, up.
import {readFileSync,writeFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Vector3 as V,DoubleSide,Raycaster} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshBVH,acceleratedRaycast} from 'three-mesh-bvh'
import {prepareSite,alignDining} from './site.js'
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
const down=new V(0,-1,0)
for(const m of meshes){
  const g=m.geometry
  m.material.side=DoubleSide
  m.raycast=acceleratedRaycast
  g.boundsTree??=new MeshBVH(g)
  g.computeBoundingBox()
}
const variant=process.argv[2]==='--edit'?'edit-paths':'footpaths'
const specs=JSON.parse(readFileSync('tools/'+variant+'.json'))
const results={}
let seed=4321
function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
for(const [name,[at,duration,X,Y,Z,tx,ty,tz,heading,length]] of Object.entries(specs)){
  const bound=length+36
  const local=meshes.filter(m=>m.geometry.boundingBox.distanceToPoint(new V(X,Z,-Y))<bound+50)
  const woods=trees.filter(([x,y])=>Math.hypot(x-X,y-Y)<bound+42)
  function cast(x,y){
    ray.set(new V(x,70,-y),down);ray.far=130
    let h=-100
    for(const m of local){
      const b=m.geometry.boundingBox
      if(b.max.x<x||b.min.x>x||b.min.z>-y||b.max.z<-y||b.max.y<h)continue
      const hit=ray.intersectObject(m,false)[0]
      if(hit)h=hit.point.y
    }
    return h
  }
  const options=[]
  for(let k=0;k<500;k++){
    const f=k===0?0:k<180?.45:1
    const x=X+(rand()-.5)*30*f,y=Y+(rand()-.5)*30*f
    const angle=(heading+(rand()-.5)*75*f)*Math.PI/180
    const len=length*(1-rand()*.31*f)
    const dx=Math.cos(angle)*len,dy=Math.sin(angle)*len
    let score=Math.hypot(x-X,y-Y)+.15*Math.abs(heading-angle*180/Math.PI)+.65*(length-len)
    const points=[]
    let bad=false
    for(let i=0;i<=20;i++){
      const px=x+dx*(i/20-.5),py=y+dy*(i/20-.5)
      const d=Math.min(...woods.map(([a,b,z,h])=>Math.hypot(px-a,py-b)-Math.min(h,21)*.465))
      if(d<1.3){bad=true;break}
      const h=cast(px,py)
      if(Math.abs(h-Z)>5||i&&Math.abs(h-points[i-1][2])>len*.19/20){bad=true;break}
      points.push([px,py,h])
      score+=Math.abs(h-Z)*.13
      if(i%5===0){
        const o=new V(px,h+1.62,-py),dir=new V(tx,tz,-ty).sub(o)
        const distance=dir.length()
        if(distance<10 || distance>115){bad=true;break}
        dir.normalize()
        ray.set(o,dir);ray.far=distance
        const hit=ray.intersectObjects(local,false)[0]
        if(hit&&hit.distance<distance*.5)score+=15
        if(woods.some(([a,b,z,H])=>{
           const diff=new V(a,z+.65*H,-b).sub(o)
           const depth=diff.dot(dir)
           return depth>0&&depth<distance-7&&diff.addScaledVector(dir,-depth).length()<Math.min(21,H)*.29
        }))score+=4
      }
    }
    if(!bad)options.push({x,y,dx,dy,score})
  }
  options.sort((a,b)=>a.score-b.score)
  const ok=[]
  for(const c of options){
    if(ok.some(r=>Math.hypot(r.x-c.x,r.y-c.y)<2))continue
    const n=duration*24
    const path=[]
    for(let i=0;i<=n;i++){
      const t=i/n-.5, x=c.x+c.dx*t, y=c.y+c.dy*t
      const h=cast(x,y)
      if(i&&Math.abs(h-path[i-1][2])>.046)break
      path.push([x,y,h])
    }
    if(path.length===n+1)ok.push({...c,path})
    if(ok.length===5)break
  }
  results[name]=ok
  console.log(name,ok.length,ok.length?[ok[0].score,...ok[0].path[0],...ok[0].path.at(-1)].map(v=>v.toFixed(1)).join(' '):'missing')
}
writeFileSync('work/'+variant+'.json',JSON.stringify(results))
