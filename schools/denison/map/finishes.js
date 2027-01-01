import * as T from 'three'

// Coordinates in this export are already in world space. The dominant face
// projection avoids smearing the joints on diagonal and end walls.
export function facade(brick, joints, sky, high) {
  const mat = new T.MeshStandardMaterial({
    side: T.DoubleSide,
    flatShading: true,
    vertexColors: true,
    roughness: 0.78,
  })
  mat.customProgramCacheKey = () => (high ? 'masonry-detail' : 'masonry')
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      bond: { value: brick },
      relief: { value: joints },
      horizon: { value: sky },
    })
    shader.vertexShader =
      'varying vec3 site;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nsite=position;',
      )
    const common = `
      float finishId = floor(255.5 - diffuseColor.a * 255.);
      diffuseColor.a = 1.;
      vec3 worldN = inverseTransformDirection(normal, viewMatrix);
      vec3 tangent = abs(worldN.y)>.95 ? vec3(1.,0.,0.) : normalize(cross(vec3(0.,1.,0.),worldN));
      vec3 across = normalize(cross(worldN,tangent));
      vec2 uvWall = vec2(dot(site,tangent),dot(site,across))/1.17;
      vec3 pigment = texture2D(bond,uvWall).rgb;
      if(finishId==1.) diffuseColor.rgb *= .28+pigment.r*3.3;
      if(finishId==2.) diffuseColor.rgb *= vec3(1.4,1.6,1.8);
      // Pressed buff brick, rough foundation and the entrance wall have
      // different joint scales and mortar. Preserve each in the base mesh.
      if(finishId>=5. && finishId<=7.) {
        bool rock = finishId==6., gate = finishId==7.;
        vec2 size = rock ? vec2(.779,.294) : gate ? vec2(.205,.071) : vec2(.218,.069);
        // The derivatives of distant coordinates make a per-pixel tangent
        // jitter across millimetre joints. Use the dominant world plane.
        vec2 wall = abs(worldN.y)>.95 ? site.xz :
          (abs(worldN.x)>abs(worldN.z) ? site.zy : site.xy);
        vec2 footprint = max(vec2(.0001),fwidth(wall));
        vec2 unit = wall/size;
        unit.x += .5*mod(floor(unit.y),2.);
        vec2 edge = (.5-abs(fract(unit)-.5))*size;
        float joint = rock ? .006 : gate ? .0045 : .002;
        // Integrate both edges of a narrow joint across a pixel, then
        // converge to its area fraction as the rows become subpixel.
        vec2 overlap = min(edge+.5*footprint,vec2(joint))-max(edge-.5*footprint,vec2(-joint));
        vec2 fill = 1.-clamp(overlap/footprint,0.,1.);
        vec2 resolve = 1.-smoothstep(vec2(.24),vec2(.82),footprint/size);
        fill = mix(1.-2.*joint/size,fill,resolve);
        vec3 hash = fract(vec3(floor(unit),floor(unit.x)) * vec3(.1031,.1030,.0973));
        hash += dot(hash,hash.yzx+33.33);
        float variation = fract((hash.x+hash.y)*hash.z)-.5;
        vec3 mortar = rock ? vec3(.12,.094,.08) : gate ? vec3(.49,.43,.36) : vec3(.507,.391,.269);
        vec3 face = diffuseColor.rgb * (1.+variation*min(resolve.x,resolve.y)*(gate ? .66 : .29));
        diffuseColor.rgb = mix(mortar,face,fill.x*fill.y) * (.94+.31*pigment.r);
      }
    `
    const detail = `
      vec3 pressed = texture2D(relief,uvWall).xyz * 2. - 1.;
      vec3 viewRay = normalize(site-cameraPosition);
      vec3 reflected = reflect(viewRay,worldN);
      vec2 skyUV = vec2(atan(reflected.z,reflected.x)*.159155+.5,asin(clamp(reflected.y,-1.,1.))*.31831+.5);
      vec3 clouds = texture2D(horizon,skyUV).rgb;
      vec2 course = vec2(dot(site,tangent)/.38, dot(site,across)/.24);
      course.x += .5*mod(floor(course.y),2.);
      vec2 seam = smoothstep(vec2(.012),vec2(.023)+fwidth(course),fract(course));
      float fade = 1.-smoothstep(.16,.72,length(fwidth(course)));
      if(finishId==1.) {
        normal = normalize(normal + mat3(viewMatrix)*(tangent*pressed.x+across*pressed.y)*.68);
        diffuseColor.rgb *= mix(vec3(1.),clamp(pigment*vec3(4.,9.,11.),.65,1.45),.28);
        roughnessFactor=.84;
      } else if(finishId==2.) {
        float fresnel = pow(1.-abs(dot(worldN,viewRay)),3.);
        totalEmissiveRadiance += clouds * vec3(.79,.88,.99)*(.32+.46*fresnel);
        roughnessFactor=.22;
      } else if(finishId==3.) {
        diffuseColor.rgb *= mix(1.,.56+.52*seam.x*seam.y,fade);
        roughnessFactor=.56;
      } else if(finishId>=5. && finishId<=7.) {
        normal=normalize(normal+mat3(viewMatrix)*(tangent*pressed.x+across*pressed.y)*.13);
        roughnessFactor=.83;
      } else if(finishId==4.) {
        diffuseColor.rgb *= .88 + .56*pigment.r;
        normal=normalize(normal+mat3(viewMatrix)*(tangent*pressed.x+across*pressed.y)*.11);
      }
    `
    shader.fragmentShader =
      'varying vec3 site; uniform sampler2D bond,relief,horizon;\n' +
      shader.fragmentShader.replace(
        '#include <normal_fragment_begin>',
        '#include <normal_fragment_begin>\n' + common + (high ? detail : ''),
      )
  }
  return mat
}

// Analytic coverage keeps distant chain link translucent instead of aliasing.
export function meshNet() {
  const mat = new T.MeshBasicMaterial({
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
    color: 0x223631,
  })
  mat.forceSinglePass = true
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 site;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nsite=position;',
      )
    shader.fragmentShader =
      'varying vec3 site;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      vec2 uv = (site.x+site.z+vec2(site.y,-site.y))/.096;
      vec2 fw = max(fwidth(uv),vec2(.0001));
      vec2 wire = 1.-smoothstep(vec2(.027),.027+fw,abs(fract(uv)-.5));
      wire = mix(wire, vec2(.104),smoothstep(vec2(.05),vec2(.62),fw));
      diffuseColor.a = max(wire.x,wire.y)*.9+.075;
      `,
      )
  }
  return mat
}
