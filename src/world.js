import * as T from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'
import { lightSky, makeTerrain, surfaceMaps, rng } from './alpine.js'
import { vegetation } from './flora.js'
import { relay } from './outpost.js'
import { mapId } from './map.js'

function airParticles(scene) {
  const random = rng(3968)
  const geo = new T.BufferGeometry()
  const pos = Float32Array.from({length:(mapId ? 960 : 1800)*3},()=>(random()-.5)*36)
  geo.setAttribute('position',new T.BufferAttribute(pos,3))
  const time = {value:0}
  const mat = new T.ShaderMaterial({
    uniforms:{time},
    defines:{ARENA:mapId},
    transparent:true,
    depthWrite:false,
    vertexShader:`
      uniform float time;
      varying float fade;
      void main() {
        float speed = fract(position.x*7.);
        #if ARENA == 1
          vec3 p = position + vec3(1.54*time,.5*sin(time*.7+position.x),.29*time);
        #elif ARENA == 2
          vec3 p = position + vec3(.42*time+cos(position.x+time),-.21*time,.55*sin(time+speed));
        #else
          vec3 p = position + vec3(1.17*time+sin(time+position.z),-time*(.76+.64*speed),.48*time);
        #endif
        p = mod(p-cameraPosition+18.,36.)-18.;
        float dist = length(p);
        fade = (1.-smoothstep(9.,18.,dist))*smoothstep(.3,1.3,dist);
        gl_Position = projectionMatrix*viewMatrix*vec4(p+cameraPosition,1.);
        gl_PointSize = clamp((9.+speed*13.)/dist,1.1,6.);
      }
    `,
    fragmentShader:`
      varying float fade;
      void main() {
        float a = 1.-smoothstep(.1,.5,length(gl_PointCoord-.5));
        #if ARENA == 1
          gl_FragColor = vec4(1.9,1.18,.47,a*fade*.36);
        #elif ARENA == 2
          gl_FragColor = vec4(3.5,2.2,.49,a*fade*.71);
        #else
          gl_FragColor = vec4(1.45,1.53,1.62,a*fade*.65);
        #endif
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  })
  const flakes = new T.Points(geo,mat)
  flakes.frustumCulled = false
  scene.add(flakes)
  return t => { time.value = t }
}

// Reflected sky and structures in a shallow patch of meltwater in the
// relay yard. Small and distant puddles shouldn't trigger a second render.
function meltwater(scene) {
  const geo = new T.CircleGeometry(1,54)
  const p = geo.attributes.position
  for (let i=1;i<p.count;i++) {
    const a = Math.PI*2*(i-1)/54
    const r = 1+.09*Math.sin(5*a)+.15*Math.cos(3*a)+.04*Math.cos(11*a)
    p.setXY(i, Math.cos(a)*r*2.76, Math.sin(a)*r*1.12)
  }
  const ice = new Reflector(geo,{textureWidth:320,textureHeight:224,
    color:[0x8296a4,0xa57450,0x5e7255][mapId],multisample:0,clipBias:.0002})
  ice.rotation.x = -Math.PI/2
  ice.position.set(1.2,.012,4.32)
  ice.material.transparent = true
  ice.material.fragmentShader = ice.material.fragmentShader.replace(
    'blendOverlay( base.rgb, color ), 1.0', 'blendOverlay( min(base.rgb, vec3(1.75)), color ), .57')
  scene.add(ice)
  return camera => {
    ice.visible = camera.position.distanceToSquared(ice.position)<625
  }
}

export function createWorld(scene, renderer) {
  const updateLight = lightSky(scene,renderer)
  const maps = surfaceMaps()
  makeTerrain(scene,maps)
  vegetation(scene,maps)
  const updateFlag = relay(scene,maps)
  const updateParticles = airParticles(scene)
  const updateIce = meltwater(scene)
  return {
    update(timeSeconds,dt,camera,ownerTeamIndex) {
      updateLight(camera)
      updateFlag(timeSeconds,ownerTeamIndex)
      updateParticles(timeSeconds)
      updateIce(camera)
    }
  }
}
