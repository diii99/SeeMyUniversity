// A fixed-residency render of the local study. No map UI or time-based animation.
import * as T from 'three'
import {world} from './world.js'
import {places} from './places.js'

globalThis.startTake = async (rows, lens, scale) => {
  const canvas = document.createElement('canvas')
  const map = await world(canvas, message => {throw Error(message)},true)
  map.setQuality('high')
  const {renderer,scene,light,dome,trees,forest} = await map.film()
  // Alpha-to-coverage with opaque fog produced white distant crowns on D3D11.
  forest.root.traverse(m=>{ if(m.material?.alphaToCoverage) m.material.alphaToCoverage=false })
  const gl = renderer.getContext()
  const debug = gl.getExtension('WEBGL_debug_renderer_info')
  const device = gl.getParameter(debug.UNMASKED_RENDERER_WEBGL)
  if (!device.includes('RTX 3080')) throw Error(device)
  renderer.setPixelRatio(1)
  renderer.setSize(640*scale,360*scale,false)
  light.shadow.mapSize.set(8192,8192)
  light.target.position.set(-65,0,-214)
  light.position.copy(light.target.position).add(new T.Vector3(-730,1250,645))
  Object.assign(light.shadow.camera,{left:-795,right:795,top:795,bottom:-795,near:100,far:3100})
  light.shadow.camera.updateProjectionMatrix()
  light.shadow.normalBias=.09
  light.shadow.bias=-.000016
  light.shadow.radius=1.25
  renderer.shadowMap.needsUpdate=true
  const cam=map.camera
  cam.aspect=16/9
  cam.fov=T.MathUtils.radToDeg(2*Math.atan(18/lens/cam.aspect))
  cam.far=4000
  // Haze below the horizon keeps the finite survey edge distinct from the sky.
  scene.fog.color.setHex(0xe1e6df)
  dome.material.onBeforeCompile = shader => {
    shader.vertexShader='varying vec3 viewRay;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nviewRay=position;')
    shader.fragmentShader='varying vec3 viewRay;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 dir=normalize(viewRay);
      float depth=(cameraPosition.y+47.)/max(.001,-dir.y);
      vec2 uvPaper=(cameraPosition.xz+dir.xz*depth)/25.;
      vec2 grid=abs(fract(uvPaper-.5)-.5)/max(fwidth(uvPaper),vec2(.001));
      float line=1.-min(min(grid.x,grid.y),1.);
      vec3 paper=vec3(.295,.352,.262)+.049*line;
      vec3 matte=mix(paper,vec3(.742,.791,.738),smoothstep(15.,420.,depth));
      outgoingLight=mix(matte,outgoingLight,smoothstep(-.035,.18,dir.y));
      #include <opaque_fragment>`)
  }
  const out = document.createElement('canvas')
  out.width=640
  out.height=360
  const ctx=out.getContext('2d',{alpha:false})
  ctx.imageSmoothingQuality='high'
  function pose(i) {
    const [f,x,y,z,yaw,pitch]=rows[i-1]
    if(f!==i)throw Error('frame number')
    cam.position.set(x,z,-y)
    cam.rotation.set(pitch, yaw-Math.PI/2, 0,'YXZ')
    cam.near=Math.max(.18,(z+12)*.018)
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
    dome.position.copy(cam.position)
    scene.fog.density=.00265/Math.max(1,(z+100)/146)
  }
  function frame(i) {
    pose(i)
    renderer.render(scene,cam)
    ctx.drawImage(canvas,0,0,640,360)
    if(gl.isContextLost())throw Error('lost GPU context')
    return out.toDataURL('image/jpeg',.97).split(',')[1]
  }
  globalThis.captureTake = ids => ids.map(frame)
  frame(1)
  return {device, triangles:renderer.info.render.triangles, treeCount:trees.length,
    targets:places(map.data.places), shadows:light.shadow.mapSize.x, size:[canvas.width,canvas.height]}
}
