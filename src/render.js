import * as T from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js'
import {createWorld} from './world.js'
import {mapId} from './map.js'
import {createActors} from './actors.js'
import {eyeHeight,raycast} from './sim.js'
import {$, options} from './common.js'

const vec=()=>new T.Vector3()
const damp=(v,target,speed,dt)=>target+(v-target)*Math.exp(-speed*dt)
const clamp=T.MathUtils.clamp
const opticGrade={
  uniforms:{tDiffuse:{value:null},pan:{value:new T.Vector2()},push:{value:0}},
  vertexShader:`varying vec2 vUv;
    void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec2 vUv;
    uniform sampler2D tDiffuse;
    uniform vec2 pan;
    uniform float push;
    void main(){
      vec2 d=vUv-.5;
      vec2 velocity=(pan+push*d)*smoothstep(.06,.58,length(d));
      vec3 c=texture2D(tDiffuse,vUv).rgb;
      if(dot(velocity,velocity)>.000001){
        c*=.32;
        c+=.22*(texture2D(tDiffuse,vUv+velocity*.25).rgb+texture2D(tDiffuse,vUv-velocity*.25).rgb);
        c+=.12*(texture2D(tDiffuse,vUv+velocity*.5).rgb+texture2D(tDiffuse,vUv-velocity*.5).rgb);
      }
      float l=dot(c,vec3(.2126,.7152,.0722));
      c=mix(vec3(l),c,1.08);
      c=(c-.46)*1.075+.46+mix(vec3(.003,.018,.033),vec3(.027,.011,-.012),l);
      c*=1.-.45*dot(d,d);
      gl_FragColor=vec4(c,1.);
    }`
}
function fireFX(scene){
  const lines=[],glow=new T.PointLight(0xff9c44,0,4)
  scene.add(glow)
  const lineGeo=new T.CylinderGeometry(.005,.012,1,4)
  lineGeo.rotateX(Math.PI/2)
  const burst=new T.DodecahedronGeometry(.085)
  const mk=g=>{
    const obj=new T.Mesh(g,new T.MeshBasicMaterial({color:0xffb657,transparent:true,depthWrite:false,blending:T.AdditiveBlending}))
    obj.visible=false
    scene.add(obj)
    return obj
  }
  for(let i=0;i<30;i++)lines.push({beam:mk(lineGeo),spark:mk(burst),flash:mk(burst),life:0})
  let next=0
  function shot(origin,e,own){
    const l=lines[next++%lines.length]
    l.life=.125
    const end=vec().copy(e)
    const len=end.distanceTo(origin)
    l.beam.scale.z=len
    l.beam.position.lerpVectors(origin,end,.5)
    l.beam.lookAt(end)
    l.flash.position.copy(origin)
    l.flash.scale.setScalar(own?.41:.95)
    l.flash.lookAt(end)
    l.spark.position.copy(end)
    if(own){
      glow.position.copy(origin)
      glow.intensity=2.2
    }
  }
  function tick(dt){
    glow.intensity*=Math.exp(-dt*46)
    for(const l of lines)if(l.life>0){
      l.life=Math.max(0,l.life-dt)
      const t=l.life/.125
      l.beam.visible=t>.48
      l.beam.material.opacity=t*.45
      l.spark.visible=t>0
      l.spark.material.opacity=t
      l.spark.scale.setScalar(1.9-t)
      l.flash.visible=t>.65
      l.flash.material.opacity=t
    }
  }
  return {shot,tick}
}

// Keep a single WebGL context. Release the previous battlefield, including
// shadow maps, planar reflection, environment and custom shader textures.
function disposeScene(scene){
  const resources=new Set([scene.environment,scene.background])
  scene.traverse(obj=>{
    if(obj.geometry)resources.add(obj.geometry)
    if(obj.shadow)resources.add(obj.shadow)
    if(obj.isReflector || obj.isInstancedMesh)resources.add(obj)
    if(!obj.material || obj.isReflector)return
    for(const mat of [obj.material].flat()){
      if(resources.has(mat))continue
      resources.add(mat)
      for(const value of Object.values(mat))if(value?.isTexture)resources.add(value)
      for(const u of Object.values(mat.uniforms??{}))if(u?.value?.isTexture)resources.add(u.value)
    }
  })
  for(const resource of resources)resource?.dispose?.()
}

let cached, gl
export function renderer(){
  if(cached?.mapId===mapId)return cached
  cached?.dispose()
  cached=null
  gl??=new T.WebGLRenderer({canvas:$('view'),powerPreference:'high-performance',antialias:false})
  gl.toneMapping=T.ACESFilmicToneMapping
  gl.toneMappingExposure=1.1
  const camera=new T.PerspectiveCamera(60,innerWidth/innerHeight,.05,1300)
  const scene=new T.Scene()
  const world=createWorld(scene,gl), actors=createActors(scene), fx=fireFX(scene)
  const pipeline=new EffectComposer(gl)
  const grade=new ShaderPass(opticGrade),smooth=new ShaderPass(FXAAShader)
  pipeline.addPass(new RenderPass(scene,camera))
  pipeline.addPass(new OutputPass())
  pipeline.addPass(smooth)
  pipeline.addPass(grade)
  const eye=vec(), dir=vec(), offset=vec(), look=vec(), center=vec()
  let width=0,height=0,scale=1,quality='',frames=0,elapsed=0
  let lastYaw=0,lastPitch=0,zoom=0,bob=0,shake=0,t=0,slide=0
  function resolution(dt){
    if(quality!==options.detail){
      quality=options.detail
      scale=quality==='High'?Math.min(devicePixelRatio,1.6):quality==='Performance'?.68:1
      frames=elapsed=0
      gl.shadowMap.enabled=quality!=='Performance'
    }
    if(quality==='Auto'){
      elapsed+=dt
      if(++frames>10 && elapsed>1.6){
        const fps=frames/elapsed
        if(fps<39)scale=Math.max(.55,scale-.125)
        if(fps>56)scale=Math.min(1,scale+.08)
        frames=elapsed=0
      }
    }
    const w=Math.floor(innerWidth*scale),h=Math.floor(innerHeight*scale)
    if(width!==w||height!==h){
      width=w;height=h
      camera.aspect=innerWidth/innerHeight
      gl.setSize(w,h,false)
      pipeline.setSize(w,h)
      smooth.uniforms.resolution.value.set(1/w,1/h)
    }
  }

  function render(state,id,input,events,dt,first){
    const p=state.players[id]
    const yaw=input.yaw,pitch=input.pitch
    if(first){
      center.copy(p)
      zoom=shake=bob=slide=0
      lastPitch=pitch;lastYaw=yaw
      fx.tick(1)
    }
    resolution(dt)
    fx.tick(dt)
    for(const e of events){
      if(e.type!=='shot')continue
      actors[e.by].kick()
      if(e.by===id)shake=p.role===1?.009:.017
    }
    zoom=damp(zoom,input.aim&&p.hp?1:0,18,dt)
    slide=damp(slide,p.sprint?1:0,8,dt)
    shake*=Math.exp(-dt*19)
    bob=damp(bob,p.moving?.025:0,11,dt)
    t+=dt
    if(center.distanceToSquared(p)>4)center.copy(p)
    center.lerp(p,1-Math.exp(-dt*32))
    const wave=bob*Math.sin(t*(p.sprint?23:16))
    eye.copy(center)
    eye.y+=(p.hp?eyeHeight(p):.65)+wave*(1-zoom)
    dir.set(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch))
    const shoulder=.715*clamp(camera.aspect*1.4,.62,1)
    offset.set(shoulder*Math.cos(yaw),.34+.15*slide,shoulder*Math.sin(yaw))
    offset.addScaledVector(dir,-2.04-slide*.52)
    const length=offset.length()
    offset.normalize()
    const hit=raycast(state,id,eye,offset,length)
    const room=Math.max(.01,eye.distanceTo(hit)-.16)
    const dist=(1-zoom)*room
    camera.position.copy(eye).addScaledVector(offset,dist)
    camera.fov=(60+slide*6)*(1-zoom)+(p.role===0&&p.weapon===0?24:38)*zoom
    camera.fov+=Math.max(0,.85-camera.aspect)*20
    camera.updateProjectionMatrix()
    look.copy(eye).addScaledVector(dir,43)
    look.y+=shake*43
    camera.lookAt(look)
    camera.updateMatrixWorld()
    const hide=dist<.75||zoom>.25
    for(const other of state.players){
      const local=other.id===id
      actors[other.id].update(other,dt,t,local?yaw:other.yaw,local,local&&hide)
    }
    for(const e of events){
      if(e.type!=='shot')continue
      const from=e.by===id&&hide?eye.clone().addScaledVector(dir,1.15).add(new T.Vector3(.12*Math.cos(yaw),-.24,.12*Math.sin(yaw))):actors[e.by].muzzle()
      fx.shot(from,e,e.by===id)
    }
    grade.uniforms.pan.value.set(
      clamp((yaw-lastYaw)*.35,-.035,.035),
      clamp((pitch-lastPitch)*.35,-.035,.035)).multiplyScalar(options.blur?1:0)
    grade.uniforms.push.value=options.blur?.024*slide:0
    lastPitch=pitch;lastYaw=yaw
    world.update(t,dt,camera,state.owner)
    if(quality==='Performance')gl.render(scene,camera)
    else pipeline.render()
    return zoom
  }
  // Resolve the parallax between a shoulder camera and the muzzle at short range.
  function adjust(state,id,input){
    if(zoom>.96)return input
    const p=state.players[id]
    const d=camera.getWorldDirection(vec())
    const h=raycast(state,id,camera.position,d)
    const dx=h.x-p.x, dz=h.z-p.z, dy=h.y-p.y-eyeHeight(p)
    if(Math.hypot(dx,dz)<.5||dx*d.x+dz*d.z<0)return input
    return {...input,yaw:Math.atan2(dx,-dz),pitch:Math.atan2(dy,Math.hypot(dx,dz))}
  }
  function dispose(){
    disposeScene(scene)
    for(const pass of pipeline.passes)pass.dispose()
    pipeline.dispose()
    gl.renderLists.dispose()
  }
  cached={mapId,camera,render,adjust,dispose}
  return cached
}
