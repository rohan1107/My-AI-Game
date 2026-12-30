import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { ground, covers, mapId } from './map.js'
import { batch } from './flora.js'
import { rng } from './alpine.js'

const { PI, sin, cos } = Math
const teamColors = [0x58dbff,0xff6141,0xffc44b]

function stencil(text, width=512, height=128) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  ctx.font = '900 ' + height*.88 + 'px sans-serif'
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'center'
  ctx.fillStyle = '#ede9d9'
  ctx.fillText(text,width*.5,height*.54,width*.95)
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  return texture
}

export function relay(scene,maps) {
  const random = rng(47)
  const steel = new T.MeshStandardMaterial({...maps,metalness:.38,roughness:.71})
  const matte = new T.MeshStandardMaterial({...maps,metalness:.03})
  const box = new T.BoxGeometry()
  const beams = batch(box,steel)
  const bulk = batch(box,matte)
  const pipes = batch(new T.CylinderGeometry(.5,.5,1,12),steel)
  const bags = batch(new RoundedBoxGeometry(1,1,1,1,.23),matte)
  const lamps = batch(new T.SphereGeometry(.5,8,6),new T.MeshBasicMaterial(),false,false)
  const numbers = batch(new T.PlaneGeometry(1,1),
    new T.MeshLambertMaterial({map:stencil(['R   //   07','IRON   82','PINE   12'][mapId]),alphaTest:.4}),false)
  const dark = 0x363b3c, safety = 0xf49328, pale = 0xd8d7d1, paint = 0xb94625
  let nr = 0
  const aerials = []
  for (const {x,z,h,w,d,type} of covers) {
    const y = ground(x,z)
    const yaw = d>w ? PI/2 : 0
    const long = Math.max(w,d), depth = Math.min(w,d)
    // Local placement in each cover's coordinate frame.
    function put(group,u,v,t,l,b,e,color,roll=0) {
      group.add(x+u*cos(yaw)+t*sin(yaw),y+v,z-u*sin(yaw)+t*cos(yaw),
        l,b,e,color,yaw,0,roll)
    }
    if (type==='wall') {
      put(bulk,0,-.055,0,long,1.21,depth,0x969994)
      put(bulk,0,.77,0,long,.92,depth*.52,0xa6a9a6)
      put(bulk,0,1.26,0,long,.08,depth*.55,0xdee5ea)
      for (let k=-2;k<=2;k++) for (const s of [-1,1]) {
        put(beams,k*.59,.91,s*depth*.261,.31,.54,.035,
          k%2 ? dark:safety,-.39)
      }
      for (const s of [-1,1]) put(beams,s*long*.43,.88,0,.1,.85,depth*.58,dark)
    }
    if (type==='sandbags') {
      // Set the lowest course into the bank on slopes.
      if (mapId && Math.hypot(x,z)>14) put(bulk,0,-.34,0,long,.81,depth*.94,0x705939)
      const cols = Math.round(long/.89)
      for (let row=0;row<5;row++) {
        for (let k=0;k<cols;k++) {
          put(bags,((k+.5)/cols-.5)*long+(row%2-.5)*.32,
            (row+.47)*h/5, (random()-.5)*.13,long/cols,h*.216,depth*(1-row*.04),
            new T.Color(0x938568).multiplyScalar(.7+random()*.42),(random()-.5)*.08)
        }
      }
    }
    if (type==='crate' || type==='cargo') {
      const crate = type==='crate'
      const paintwork = [[0x49606a,0x9b4027,0x445155],[0x526b6e,0xaa501c,0xe3a636],[0x585d42,0x425951,0x917753]]
      const color = crate ? 0x73705a : paintwork[mapId][nr++%3]
      put(bulk,0,(h-1.25)*.5,0,long-.08,h+1.2,depth-.12,color)
      put(beams,0,h,0,long,.07,depth,0xd2d9df)
      for (const side of [-1,1]) {
        for (const v of [.12,h-.14]) {
          put(beams,0,v,side*(depth*.5-.02),long,.16,.08,dark)
          put(beams,side*(long*.5-.02),v,0,.08,.16,depth,dark)
        }
        for (let u=-long*.5+.26;u<long*.5-.13;u+=crate?.67:.25) {
          put(beams,u,h*.5,side*(depth*.5-.04),crate?.12:.095,h-.3,.082,
            crate ? dark : new T.Color(color).multiplyScalar(.8+random()*.25))
        }
        for (const s of [-1,1]) {
          put(beams,side*(long*.5-.055),h*.5-.21,s*(depth*.5-.035),
            .145,h+.46,.14,dark)
          put(beams,side*(long*.5-.05),h-.4,s*(depth*.5-.02),.16,.18,.14,safety)
          put(beams,side*long*.5,h*.5,s*depth*.28,.12,h-.07,.066,0xa2a7a5)
        }
        if (!crate) {
          put(beams,0,h*.61,side*(depth*.5+.016),1.73,.62,.049,dark)
          numbers.add(x+side*(depth*.5+.044)*sin(yaw),y+h*.61,
            z+side*(depth*.5+.044)*cos(yaw),1.56,.49,1,0xffffff,yaw+(side<0?PI:0))
        }
      }
    }
    if (type==='derrick') {
      // Ore hoist, winding wheels and a cross-braced headframe.
      const top = 14.5 + aerials.length*1.5
      const ochre = 0xe9972c
      bulk.add(x,y+h*.39,z,w,h*1.22,d,0x8b7561)
      aerials.push(new T.Vector3(x,y+top+.9,z))
      for (const s of [-1,1]) {
        for (let k=-3;k<=3;k++) {
          beams.add(x+k*.4,y+h*.54,z+s*d*.5,.33,2.65,.14,k%2?paint:0xcc6231)
          beams.add(x+s*w*.5,y+h*.54,z+k*.4,.14,2.65,.33,dark)
        }
        // Braced steel columns taper towards the hoist.
        const run = (top-h)/4
        for (let j=0;j<4;j++) {
          const center = y+h+(j+.5)*run
          const edge = 1.84-.2*(j+.5)
          for (const t of [-1,1]) {
            beams.add(x+s*edge,center,z+t*edge,.21,run+.1,.21,ochre,0,-t*.2/run,s*.2/run)
            const length = Math.hypot(run,edge*2)
            const slope = Math.atan2(edge*2,run)
            beams.add(x,center,z+s*edge,.124,length,.13,dark,0,-s*.2/run,t*slope)
            beams.add(x+s*edge,center,z,.13,length,.124,dark,0,t*slope,s*.2/run)
          }
          beams.add(x,center-run*.5,z+s*edge,edge*2+.56,.19,.27,ochre)
          beams.add(x+s*edge,center-run*.5,z,.27,.19,edge*2+.56,ochre)
        }
        const hub = y+top+1.08
        pipes.add(x+s*.8,hub,z,2.52,.34,2.52,dark,0,0,PI/2)
        pipes.add(x+s*.8,hub,z,2.18,.38,2.18,paint,0,0,PI/2)
        pipes.add(x+s*.8,hub,z,.6,.54,.6,ochre,0,0,PI/2)
        for (let i=0;i<4;i++) {
          beams.add(x+s*.8,hub,z,.41,2.32,.13,ochre,0,i*PI/4)
        }
        for (let k=0;k<3;k++) {
          beams.add(x+s*(.62+k*.14),y+(top+h)*.5,z-.92,.039,top-h,.039,dark)
        }
      }
      beams.add(x,y+h,z,4.36,.4,4.36,dark)
      beams.add(x,y+top,z,3.45,.32,3.55,ochre)
      pipes.add(x,y+top+1.08,z,.38,2.46,.38,dark,0,0,PI/2)
      pipes.add(x,y+top+1.72,z,.14,1.66,.14,dark)
      beams.add(x,y+top+2.38,z,.5,.14,.5,ochre)
      lamps.add(x,y+top+2.59,z,.44,.44,.44,0xff451a)
    }
    if (type==='tower') {
      // Enclosed guard bunker with a louvred observation deck and radio whip.
      const green = 0x53604b, wood = 0x8b6c47, olive = 0x78815a
      const top = h+5
      bulk.add(x,y+h*.4,z,w,h*1.2,d,0x827b68)
      aerials.push(new T.Vector3(x,y+top+2.8,z))
      for (const s of [-1,1]) {
        for (const t of [-1,1]) {
          const u=x+s*1.86, v=z+t*1.86
          beams.add(u,y+top*.5,v,.23,top,.23,wood)
          beams.add(x,y+h+2.55,z+s*1.86,.14,6.21,.16,wood,0,0,t*.635)
          beams.add(x+s*1.86,y+h+2.55,z,.16,6.21,.14,wood,0,t*.635)
          beams.add(u,y+top+1,v,.15,2.45,.15,wood)
        }
        for (let j=-4;j<=4;j++) {
          beams.add(x+j*.44,y+h*.5,z+s*d*.5,.4,h,.11,j%2 ? olive:green)
          beams.add(x+s*w*.5,y+h*.5,z+j*.44,.11,h,.4,j%2 ? green:olive)
          beams.add(x+j*.56,y+top+.46,z+s*2.66,.048,1,.048,dark)
          beams.add(x+s*2.66,y+top+.46,z+j*.56,.048,1,.048,dark)
        }
        beams.add(x,y+top+1,z+s*2.66,5.5,.073,.073,dark)
        beams.add(x+s*2.66,y+top+1,z,.073,.073,5.5,dark)
        beams.add(x+s*1.44,y+top+2.76,z,.19,3.2,5.66,green,0,0,s*1.28)
      }
      beams.add(x,y+h,z,w+.27,.26,d+.27,green)
      beams.add(x,y+top,z,5.5,.25,5.5,wood)
      bulk.add(x,y+top+.61,z,3.9,1.14,3.9,green)
      bulk.add(x,y+top+1.7,z,3.61,1.11,3.61,0x253534)
      pipes.add(x,y+top+4,z,.09,6,.09,dark)
      lamps.add(x,y+top+7,z,.27,.27,.27,0xff451a)
    }
    if (type==='mast') {
      const height = [21,13,9][aerials.length]
      aerials.push(new T.Vector3(x,y+height-.65,z))
      bulk.add(x,y+.76,z,w,h+.6,d,0x626769)
      beams.add(x,y+h,z,w+.1,.16,d+.1,dark)
      for (const side of [-1,1]) {
        for (let i=-4;i<=4;i++) {
          beams.add(x+i*.21,y+1,z+side*d*.5,.089,.9,.053,dark)
        }
      }
      for (let v=2; v<height; v+=1.6) {
        const c = Math.floor(v/3.2)%2 ? paint : pale
        for (const s of [-1,1]) {
          for (const t of [-1,1]) {
            pipes.add(x+s*.59,y+v+.8,z+t*.59,.105,1.62,.105,c)
            beams.add(x,y+v+.8,z+s*.59,.061,1.98,.061,c,0,0,t*.63)
            beams.add(x+s*.59,y+v+.8,z,.061,1.98,.061,c,0,t*.63)
          }
          beams.add(x,y+v,z+s*.59,1.3,.09,.09,c)
          beams.add(x+s*.59,y+v,z,.09,.09,1.3,c)
        }
      }
      beams.add(x,y+height-.65,z,2.33,.18,2.33,dark)
      for (let i=0;i<3;i++) {
        const a = i*2*PI/3
        beams.add(x+sin(a)*.96,y+height+.25,z+cos(a)*.96,.42,1.92,.23,pale,a)
        pipes.add(x+sin(a)*.8,y+height+1,z+cos(a)*.8,.046,3+random()*4,.046,dark)
      }
      pipes.add(x,y+height+1,z,.1,5,.1,paint)
      lamps.add(x,y+height+3.6,z,.37,.37,.37,0xff1908)
      pipes.add(x+1.05,y+height-3,z+.72,2.3,.32,2.3,pale,.77,1.19)
      pipes.add(x+1.32,y+height-2.78,z+1.05,.17,.94,.17,dark,.77,1.19)
    }
  }
  // Sagging power lines between relay masts.
  for (let i=0;i<2;i++) {
    const a=aerials[i], b=aerials[i+1]
    for (const offset of [-.28,.28]) {
      const mid = a.clone().lerp(b,.5)
      mid.y -= 6
      const curve = new T.QuadraticBezierCurve3(a,mid,b)
      const cable = new T.Mesh(new T.TubeGeometry(curve,18,.033,4,false),
        new T.MeshLambertMaterial({color:0x202528}))
      cable.position.x=offset
      scene.add(cable)
    }
  }
  // Flagpole and surveyed perimeter markers.
  pipes.add(0,3.9,0,.15,7.8,.15,dark)
  pipes.add(0,.26,0,.48,.52,.48,safety)
  lamps.add(0,7.9,0,.25,.25,.25,0xff953b)
  for (let i=0;i<78;i++) {
    const a = i*2*PI/78
    bulk.add(7*sin(a),.055,7*cos(a),.385,.02,.106,safety,a)
  }
  for (const b of [beams,bulk,pipes,bags,lamps,numbers]) b.build(scene)
  return flag(scene)
}

function flag(scene) {
  const geo = new T.PlaneGeometry(3.65,2.2,32,14)
  // Paint the summit insignia into the fabric. The alpha channel masks
  // the emblem so it stays ivory as the winning squad changes colour.
  const canvas = document.createElement('canvas')
  canvas.width=512
  canvas.height=320
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#fff'
  ctx.fillRect(0,0,512,320)
  ctx.fillStyle = '#999'
  ctx.fillRect(0,0,16,320)
  ctx.strokeStyle = '#aaa'
  ctx.setLineDash([3,2])
  ctx.strokeRect(20,6,486,308)
  ctx.save()
  ctx.translate(137,73)
  ctx.scale(3.92,3.92)
  ctx.globalCompositeOperation='destination-out'
  ctx.fill(new Path2D('M0 41 21 9l6 9-5 8-1-2-6 9h7L41 2l27 39H42l-6-8h16L41 17 26 41Z M29 41l5-8 5 8Z'))
  ctx.restore()
  const logo = new T.CanvasTexture(canvas)
  logo.anisotropy=4
  const mat = new T.MeshStandardMaterial({color:0xff421c,emissive:0xff421c,map:logo,
    emissiveIntensity:.25,side:T.DoubleSide,roughness:.87})
  mat.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <map_fragment>',`
        vec4 cloth = texture2D(map,vMapUv);
        diffuseColor.rgb = mix(vec3(1.,.98,.94), diffuseColor.rgb * cloth.rgb, cloth.a);
      `)
      .replace('#include <opaque_fragment>',`
        float ripple = .89 + .21*sin(35.*vMapUv.x+vMapUv.y*5.);
        outgoingLight = (outgoingLight + diffuseColor.rgb*.14) * ripple;
        outgoingLight += (1.-cloth.a)*vec3(.46,.48,.51);
        #include <opaque_fragment>
      `)
  }
  const cloth = new T.Mesh(geo,mat)
  cloth.castShadow = true
  cloth.position.set(0,6.48,0)
  scene.add(cloth)
  const {position,uv} = geo.attributes
  return (time,owner) => {
    mat.color.setHex(teamColors[owner]??0xff421c)
    mat.emissive.copy(mat.color)
    cloth.rotation.y = .09*sin(1.9*time)
    for (let i=0;i<position.count;i++) {
      const u=uv.getX(i), v=uv.getY(i)
      const phase=11*u-6.5*time+v*.75
      position.setXYZ(i,3.56*u, (v-.5)*2.2+u*(.18*cos(phase)-.23+.18*sin(2*time)),
        u*(.39*sin(phase)+.11*sin(phase*2.1+v)+.41*sin(time*1.6)))
    }
    position.needsUpdate=true
    geo.computeVertexNormals()
  }
}
