import * as T from 'three'
import { ground, covers, mapId } from './map.js'

const { PI, sin, cos, abs, max, min, floor, hypot } = Math
const clamp = x => max(0,min(1,x))
export function rng(seed) {
  return () => ((seed = Math.imul(seed, 1664525) + 1013904223 | 0) >>> 0) / 4294967296
}
const rand = rng(824131)
const grid = Float32Array.from({ length: 65536 }, rand)
const value = (x,z) => grid[(x & 255) + ((z & 255) << 8)]
const mix = (a,b,t) => a + (b-a)*t
export function noise(x,z) {
  const i = floor(x), j = floor(z)
  let u = x-i, v = z-j
  u *= u*(3-2*u)
  v *= v*(3-2*v)
  return mix(mix(value(i,j), value(i+1,j), u), mix(value(i,j+1), value(i+1,j+1), u),v)
}
// The distant photographic-scale ridge sits beyond the 3D foothills. A
// narrow overlap hides the panorama seam, the sky blends back into the HDRI.
function backdrop(scene, sun) {
  const texture = new T.TextureLoader().load(['/ridge.webp','/canyon.webp','/valley.webp'][mapId])
  texture.colorSpace = T.SRGBColorSpace
  const mat = new T.ShaderMaterial({
    uniforms:{ridge:{value:texture}, sun:{value:sun}},side:T.BackSide,transparent:true,
    defines:{ARENA:mapId},
    depthWrite:false,
    vertexShader:`
      varying vec2 coord;
      varying vec3 ray;
      void main() {
        ray = position;
        coord = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }
    `,
    fragmentShader:`
      varying vec2 coord;
      uniform sampler2D ridge;
      varying vec3 ray;
      uniform vec3 sun;
      void main() {
        float rotation = ARENA == 1 ? 2.04 : ARENA == 2 ? 2.16 : 2.29;
        float u = fract(rotation - coord.x*3.);
        float v = coord.y;
        vec2 st = vec2(-coord.x*2.88, v);
        vec2 dx = dFdx(st)*.72, dy = dFdy(st)*.72;
        vec3 colour = textureGrad(ridge,vec2(u*.96, v),dx,dy).rgb;
        #if ARENA > 0
          float s = max(0.,dot(sun,normalize(ray+vec3(0.,94.,0.))));
          // The source panorama repeats around the perimeter. Mask the sun
          // on the two off-axis panels using the adjacent patch of sky.
          float sunU = ARENA == 1 ? .823 : .868;
          float sunV = ARENA == 1 ? .67 : .58;
          float sunMask = 1.-smoothstep(.04,.096,length(vec2(u-sunU,v-sunV)));
          if ((s<.75 || ARENA==2) && sunMask>0.) {
            vec3 skyPatch = textureGrad(ridge,vec2((u-.137)*.96,v),dx,dy).rgb;
            colour = mix(colour,skyPatch,sunMask);
          }
          // Fade the lower hills into the same haze as the playable ground.
          vec3 horizon = ARENA == 1 ? vec3(.46,.165,.102) : vec3(.31,.44,.48);
          colour = mix(horizon,colour,smoothstep(.19,.61,v));
        #endif
        if(u<.042) {
          vec3 tail = textureGrad(ridge,vec2(.96 + .96*u, v),dx,dy).rgb;
          colour = mix(tail, colour, smoothstep(0.,.041,u));
        }
        float sky = smoothstep(.74,.998,v);
        colour *= .94+smoothstep(.39,.75,v)*.52;
        #if ARENA > 0
          float glow = pow(s,23.)*.46 + pow(s,240.)*.91 + pow(s,2000.)*1.4;
          colour += vec3(1.,.57,.24)*glow;
          // Blend out the solar disc near the upper boundary of the panorama.
          sky = max(sky,smoothstep(.9996,.99995,s));
        #endif
        gl_FragColor = vec4(colour,1.-sky);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  })
  const band = new T.Mesh(new T.CylinderGeometry(780,780,540,96,1,true),mat)
  band.renderOrder = -10
  scene.add(band)
  return band
}

// Shafts of sunlight in the tree mist, attenuated along the view direction.
// Use a single set of camera-facing strips for the visible gaps in the canopy.
// Scattering against opaque ground is handled by the shadow-map march below.
function canopyLight(scene, sun) {
  const random = rng(451)
  const material = new T.ShaderMaterial({
    uniforms:{sun:{value:sun}},depthWrite:false,transparent:true,
    side:T.DoubleSide,blending:T.AdditiveBlending,forceSinglePass:true,
    vertexShader:`
      uniform vec3 sun;
      varying vec2 coord;
      varying vec3 ray;
      void main() {
        vec3 center = instanceMatrix[3].xyz;
        vec3 side = normalize(cross(sun,cameraPosition-center));
        vec3 world = center + instanceMatrix[1][1]*position.y*sun
          + side*position.x*instanceMatrix[0][0]*(1.4-uv.y*.6);
        ray = world-cameraPosition;
        coord = uv;
        gl_Position = projectionMatrix*viewMatrix*vec4(world,1.);
      }
    `,
    fragmentShader:`
      uniform vec3 sun;
      varying vec2 coord;
      varying vec3 ray;
      void main() {
        float dist = length(ray);
        float phase = max(0.,dot(normalize(ray),sun));
        float fade = smoothstep(1.,9.,dist)*(1.-smoothstep(24.,62.,dist));
        float beam = pow(max(0.,4.*coord.x*(1.-coord.x)),3.);
        beam *= smoothstep(0.,.33,coord.y)*(1.-smoothstep(.57,1.,coord.y));
        gl_FragColor = vec4(1.,.83,.44,beam*fade*(.018+.15*pow(phase,4.)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  })
  const trees = covers.filter(c => c.type==='pine' && c.h>=18)
  const shafts = new T.InstancedMesh(new T.PlaneGeometry(),material,trees.length*2)
  const matrix = new T.Matrix4()
  for (const [index,{x,z}] of trees.entries()) {
    const anchor = new T.Vector3(x+random()*5-2.5,ground(x,z)+5,z+1.7)
    for (let j=0;j<2;j++) {
      matrix.makeScale(j ? 1.8:5,26+random()*12,1)
      matrix.setPosition(anchor)
      shafts.setMatrixAt(index*2+j,matrix)
      anchor.x += 2.9
    }
  }
  scene.add(shafts)
}

// A high dynamic range equirectangular environment. Values are linear and
// retain the solar highlights for reflections on snow, ice and equipment.
export function lightSky(scene, renderer) {
  const desert = mapId === 1, forest = mapId === 2
  const sun = new T.Vector3(...[[.71,.37,-.84],[.58,.234,-.86],[.41,.35,-.87]][mapId]).normalize()
  const w = 1024, h = 512
  const pixels = new Uint16Array(w*h*4)
  const half = T.DataUtils.toHalfFloat
  for (let j=0, k=0; j<h; j++) {
    const lat = ((j+.5)/h-.5)*PI
    const y = sin(lat), r = cos(lat)
    for (let i=0; i<w; i++) {
      const u = ((i+.5)/w-.5)*2*PI
      const x = r*cos(u), z = r*sin(u)
      const d = max(0, x*sun.x+y*sun.y+z*sun.z)
      const zenith = Math.pow(clamp(y), .55)
      const cx = x*2.6 / max(.06,y), cz = z*4 / max(.06,y)
      const cloud = y < .025 ? 0 : clamp(y*4)*clamp(2.6*(
        .6*noise(cx,cz)+.24*noise(cx*2.3,cz*2.3)+.12*noise(cx*5,cz*5)
          +.08*noise(cx*11,cz*11)+.04*noise(cx*24,cz*24)-.475))
      const haze = d**5
      const beam = d**80 * 1.85 + d**500 * 3 + (d>(desert?.99986:.99993) ? 28 : 0)
      const base = 1 + cloud*.45
      pixels[k++] = half(mix(desert?1.45:.99,desert?.17:.075,zenith) + cloud*.6 + haze*.85*base + beam)
      pixels[k++] = half(mix(1.21,.215,zenith) + cloud*.6 + haze*.45*base + beam*.75)
      pixels[k++] = half(mix(desert?.98:1.45,.45,zenith) + cloud*.55 + haze*.17*base + beam*.43)
      pixels[k++] = half(1)
    }
  }
  const sky = new T.DataTexture(pixels,w,h,T.RGBAFormat,T.HalfFloatType)
  sky.mapping = T.EquirectangularReflectionMapping
  sky.minFilter = sky.magFilter = T.LinearFilter
  sky.needsUpdate = true
  scene.background = scene.environment = sky
  const mountains = backdrop(scene,sun)
  if (forest) canopyLight(scene,sun)
  scene.environmentIntensity = forest ? .17 : .21
  scene.fog = new T.FogExp2(...[[0x8d9fae,.0035],[0xc6826b,.00325],[0x97acaa,.0044]][mapId])
  const sunLight = new T.DirectionalLight(...[[0xffd396,3.62],[0xffbf89,5.5],[0xffe2ac,4.85]][mapId])
  sunLight.castShadow = true
  Object.assign(sunLight.shadow.camera, {left:-48,right:48,top:48,bottom:-48,near:1,far:240})
  sunLight.shadow.mapSize.set(2048,2048)
  sunLight.shadow.normalBias = .038
  sunLight.shadow.bias = -.00022
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  scene.add(sunLight, sunLight.target, new T.HemisphereLight(0x9bc6ff,[0x9a9dab,0xc5825e,0x677e59][mapId],forest?.97:.86))
  const v = new T.Vector3()
  // Quantize in light space so panning the camera does not make shadows crawl.
  const right = new T.Vector3().crossVectors(T.Object3D.DEFAULT_UP,sun).normalize()
  const up = new T.Vector3().crossVectors(sun,right)
  const step = 96/sunLight.shadow.mapSize.x
  return camera => {
    mountains.position.copy(camera.position)
    mountains.position.y += 94
    camera.getWorldDirection(v)
    const target = sunLight.target.position
    target.copy(camera.position).addScaledVector(v,15)
    target.y=6
    target.addScaledVector(right,-(target.dot(right)%step))
    target.addScaledVector(up,-(target.dot(up)%step))
    sunLight.position.copy(sunLight.target.position).addScaledVector(sun,120)
  }
}

// Derive seamless detail normals and packed occlusion / roughness from
// a single periodic height field so that crevices coincide at every scale.
export function surfaceMaps() {
  const w = 512
  const heights = new Float32Array(w*w)
  const n = new Uint8Array(w*w*4), pbr = new Uint8Array(w*w*4), color = new Uint8Array(w*w*4)
  const sample = (x,y) => heights[(x&511) + ((y&511)*w)]
  const random = rng(173)
  function tile(x,y,step) {
    const i = Math.floor(x/step)*step, j = Math.floor(y/step)*step
    const a = x/step%1,b = y/step%1
    return mix(mix(value(i,j),value(i+step,j),a),
      mix(value(i,j+step),value(i+step,j+step),a),b)
  }
  for (let y=0; y<w; y++) for (let x=0; x<w; x++) {
    const layer = .42*tile(x,y,32)+.29*tile(x,y,16)+.17*tile(x,y,8)+.12*tile(x,y,4)
    const grain = .39*noise(x*.5,y*.5)+.31*random()+.3*random()**6
    const scatter = .51*layer+.32*grain+.17*tile(x,y,2)
    heights[x+y*w] = .55*grain+.45*layer
    pbr[(x+y*w)*4+2] = clamp((scatter-.42)*1.72+.5)*255
  }
  for (let y=0,k=0; y<w; y++) for (let x=0; x<w; x++, k+=4) {
    const a = sample(x,y), avg = (sample(x-1,y)+sample(x+1,y)+sample(x,y-1)+sample(x,y+1))*.25
    const occlusion = clamp(.96+(a-avg)*1.25)
    n[k] = 255*clamp(.5+.68*(sample(x-1,y)-sample(x+1,y)))
    n[k+1] = 255*clamp(.5+.68*(sample(x,y-1)-sample(x,y+1)))
    n[k+2] = n[k+3] = 255
    pbr[k] = 255*occlusion
    pbr[k+1] = 254-a*72
    pbr[k+3] = 255
    color[k] = color[k+1] = color[k+2] = 100 + a*155
    color[k+3] = 255
  }
  function map(bytes) {
    const tex = new T.DataTexture(bytes,w,w)
    tex.wrapS = tex.wrapT = T.RepeatWrapping
    tex.magFilter = T.LinearFilter
    tex.minFilter = T.LinearMipmapLinearFilter
    tex.generateMipmaps = true
    tex.anisotropy = 4
    tex.needsUpdate = true
    return tex
  }
  const packed = map(pbr)
  return { normalMap:map(n), roughnessMap:packed, aoMap:packed, map:map(color) }
}

export function foothill(x,z) {
  const r = hypot(x,z)
  const t = clamp((r-101)/40)
  return mix(ground(x,z), (mapId===2?6:9)+(r-98)*(.015+.125*noise(x*.01,z*.01))
    + 8*noise(x*.024,z*.024) + 3*noise(x*.084,z*.084),t*t*(3-2*t))
}

export function pathWear(x,z) {
  const d = min(abs(x),abs(x*.5+.866*z),abs(x*.5-.866*z))
  return clamp((2.4-d + (noise(x*.37,z*.37)-.5)*1.8)*.8)
}
export function makeTerrain(scene, maps) {
  const geo = new T.PlaneGeometry(206,206,250,250)
  geo.rotateX(-PI/2)
  const {position,uv} = geo.attributes
  const colors = new Float32Array(position.count*3)
  const snow = new T.Color(0xe4edf6)
  const tint = new T.Color()
  for (let k=0;k<position.count;k++) {
    const x = position.getX(k), z = position.getZ(k)
    const r = hypot(x,z), h = ground(x,z)
    const patch = noise(x*.11,z*.11)*.58+noise(x*.65,z*.65)*.32+noise(x*1.8,z*1.8)*.1
    const wear = pathWear(x,z)
    let shade = 1
    for (const c of covers) {
      if (abs(c.x-x)>7 || abs(c.z-z)>7) continue
      const d = hypot(max(0,abs(c.x-x)-c.w*.5),max(0,abs(c.z-z)-c.d*.5))
      shade *= 1 - .82*clamp(1-d/(c.type==='pine'?4:2.5))**2
    }
    const clear = clamp((15-r)*.25)
    const snowpack = clamp(2.6*(patch-.22-clear*.19-wear*.16-(1-shade)*.21))
    // Vertex data stores accumulation, dirt intensity and baked contact shade.
    colors[k*3] = snowpack
    colors[k*3+1] = noise(x*.21,z*.21)
    colors[k*3+2] = shade
    position.setY(k,h + (snowpack-.5)*.075)
    uv.setXY(k,x*.13,z*.13)
  }
  geo.setAttribute('color',new T.BufferAttribute(colors,3))
  geo.computeVertexNormals()
  const indices = []
  for (let n=0; n<geo.index.count; n+=3) {
    const k = geo.index.array[n]
    if (hypot(position.getX(k),position.getZ(k))<102.5) {
      indices.push(k,geo.index.array[n+1],geo.index.array[n+2])
    }
  }
  geo.setIndex(indices)
  const mat = new T.MeshStandardMaterial({...maps,vertexColors:true,normalScale:new T.Vector2(1.3,1.3)})
  mat.defines = { ...mat.defines, ARENA: mapId }
  // Integrate direct light scattered along the eye ray through the sun's
  // shadow volume. Reuse the scene's directional shadow depth buffer.
  mat.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <color_fragment>',`
        float d0 = texture2D(aoMap,vMapUv).b;
        float d1 = texture2D(aoMap,vMapUv*.34).b;
        float d2 = texture2D(aoMap,vMapUv*3.3).b;
        float field = .58*d0 + .25*d1 + .17*d2;
        // The supply trucks approach along each of the three ridge roads.
        vec2 p = vMapUv/.13;
        float r = length(p);
        float lane = min(abs(p.x), min(abs(dot(p,vec2(.5,.866))), abs(dot(p,vec2(.5,-.866)))));
        float path = lane + .17*sin(.31*r) + .08*(d1-.5);
        float tread = 1.-smoothstep(.09,.24,abs(path-1.06));
        tread *= smoothstep(10.,20.,r) * (1.-smoothstep(40.,80.,vFogDepth));
        // Packed vertex field gives each material local accumulation and
        // path wear at metre scale. Three octaves of grit break up the edges.
        #if ARENA == 1
          float deposit = smoothstep(.67,1.28,vColor.r + field);
          float grain = .48 + field;
          float ripple = sin(d1*5.4 + 7.*p.y + 3.*p.x + sin(p.x*1.84));
          vec3 clay = mix(vec3(.24,.075,.054),vec3(.55,.194,.084),vColor.g);
          vec3 sand = mix(vec3(.48,.18,.085),vec3(.92,.52,.276),field);
          diffuseColor.rgb *= mix(clay*grain,sand*(1.+.075*ripple),deposit)*vColor.b;
        #elif ARENA == 2
          float moss = smoothstep(.71,1.13,vColor.r + field - .23*tread);
          vec3 earth = mix(vec3(.088,.062,.051),vec3(.37,.256,.155),vColor.g);
          vec3 turf = mix(vec3(.022,.053,.027),vec3(.231,.329,.075),field);
          diffuseColor.rgb *= mix(earth,turf,moss)*vColor.b*(.18+field*1.81);
        #else
        float powder = smoothstep(.82,1.14,vColor.r + field - .29*tread);
        vec3 gravel = mix(vec3(.095,.092,.10),vec3(.21,.15,.086),vColor.g);
        vec3 snow = mix(vec3(.53,.60,.71),vec3(1.21,1.28,1.32),field);
        diffuseColor.rgb *= mix(gravel*(.36+1.4*field),snow,powder)*vColor.b;
        #endif
        diffuseColor.rgb *= 1.-tread*(.22+.15*cos(33.*r+abs(path-1.06)*14.));
      `)
      .replace('#include <shadowmap_pars_fragment>',`
        #include <shadowmap_pars_fragment>
        #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
          uniform mat4 directionalShadowMatrix[NUM_DIR_LIGHT_SHADOWS];
        #endif
      `)
      .replace('#include <opaque_fragment>',`
        #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
          vec3 eye = (directionalShadowMatrix[0]*vec4(cameraPosition,1.)).xyz;
          vec3 ray = vDirectionalShadowCoord[0].xyz-eye;
          float dist = length(vViewPosition);
          float limit = min(dist,40.);
          float jitter = fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
          float lightSum = 0.;
          for(int i=0;i<8;i++) {
            vec3 q = eye+ray*((float(i)+jitter)*.125*limit/dist);
            lightSum += texture2DCompare(directionalShadowMap[0],q.xy,q.z);
          }
          float phase = max(0.,dot(-normalize(vViewPosition),directionalLights[0].direction));
          float gain = ARENA == 2 ? 2.35 : 1.;
          outgoingLight += vec3(1.,.74,.42) * limit * lightSum * gain * (.000027 + .00052*pow(phase,4.));
        #endif
        #include <opaque_fragment>
      `)
  }
  const terrain = new T.Mesh(geo,mat)
  terrain.receiveShadow = true
  scene.add(terrain)

  // The angular grid places more of the geometry close to the tree line.
  const ring = new T.PlaneGeometry(1,1,440,60)
  const vert = ring.attributes.position
  const rgb = new Float32Array(vert.count*3)
  for (let k=0;k<vert.count;k++) {
    const a = 2*PI*(k%441)/440
    const r = 100.25 + 168*(floor(k/441)/60)**1.28
    const x = -r*sin(a), z = -r*cos(a)
    vert.setXYZ(k,x,foothill(x,z)-clamp((143-r)/35)*.18,z)
    ring.attributes.uv.setXY(k,x*.02,z*.02)
  }
  ring.computeVertexNormals()
  const norm = ring.attributes.normal
  const basalt = new T.Color(0x424454)
  for (let k=0;k<vert.count;k++) {
    const x = vert.getX(k), y = vert.getY(k), z = vert.getZ(k)
    const field = noise(x*.08,z*.08)*.2 + noise(x*.29,z*.29)*.15
    const ice = clamp((norm.getY(k)+field+clamp(y/160)*.27-.79)*7)
    const forest = clamp((89-y)/52)
    if (mapId === 0) tint.copy(basalt).lerp(snow,ice).multiplyScalar((.65+field*1.55)*(1-forest*.54))
    else tint.setHex(mapId===1 ? 0xb77147 : 0x4c552c).multiplyScalar(.46+field*2.4)
    tint.toArray(rgb,k*3)
  }
  ring.setAttribute('color',new T.BufferAttribute(rgb,3))
  const rock = new T.MeshStandardMaterial({vertexColors:true,map:maps.map,roughness:.97})
  // The high cold air is clearer than the valley mist.
  if (mapId === 0) rock.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <fog_fragment>', `
      float haze=0.16+0.27*smoothstep(130.,700.,vFogDepth);
      gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,haze);
    `)
  }
  scene.add(new T.Mesh(ring,rock))
}
