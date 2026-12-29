import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { colors } from './common.js'
import { rng, noise } from './alpine.js'

const rubber=0x22282b, iron=0x343d40, webbing=0x65716e, nylon=0x4a565c, strap=0x737972, metal=0x798286
const white=0xe9edec, black=0x090d12, rescue=0xff5527
const rand=rng(4232), PI=Math.PI
const palette=[0x98a2a3,0x798583,0xd2dadf]

// Build one vertex-coloured, batched mesh per articulated segment.
let parts=[]
function add(geo,c,x,y,z,rx=0,ry=0,rz=0){
  geo.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x,y,z)
  if(geo.index)geo=geo.toNonIndexed()
  const rgb=new T.Color(c),pos=geo.attributes.position, a=new Float32Array(pos.count*3)
  const light=.93+.1*rand()
  for(let i=0;i<pos.count;i++){
    const k=light+.036*rand()
    // Keep the fabric grain at a consistent scale across seams and pockets.
    const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i)
    geo.attributes.uv.setXY(i,(x+.63*z)*1.8,(y+.36*z)*1.8)
    a.set([rgb.r*k,rgb.g*k,rgb.b*k],i*3)
  }
  geo.setAttribute('color',new T.BufferAttribute(a,3))
  parts.push(geo)
}
const box=(color,x,y,z,w,h,d,...r)=>add(new T.BoxGeometry(w,h,d),color,x,y,z,...r)
const pad=(color,x,y,z,w,h,d,...r)=>add(new RoundedBoxGeometry(w,h,d,1,Math.min(w,h,d)*.27),color,x,y,z,...r)
const oval=(color,x,y,z,w,h,d,...r)=>add(new T.SphereGeometry(.5,14,10).scale(w,h,d),color,x,y,z,...r)
const tube=(color,x,y,z,r,len,...rot)=>add(new T.CylinderGeometry(r,r,len,10),color,x,y,z,...rot)
function batch(){
  const geo=mergeGeometries(parts)
  for(const p of parts)p.dispose()
  parts=[]
  return geo
}
function frostFabric(){
  const n=512, data=new Uint8Array(n*n*4)
  for(let i=0;i<data.length;i+=4){
    const x=(i/4)%n,y=Math.floor(i/4/n)
    const t=.52*noise(x*.023,y*.023)+.27*noise(x*.087,y*.087)+.21*noise(x*.235,y*.235)
    const ink=t<.31?80:t<.44?135:t<.58?175:210
    const c=Math.min(255,ink+Math.floor(54*rand())+((x+y)%4===0?10:0))
    data.set([c,c,c,255],i)
  }
  const texture=new T.DataTexture(data,n,n)
  texture.wrapS=texture.wrapT=T.RepeatWrapping
  texture.magFilter=T.LinearFilter
  texture.minFilter=T.LinearMipmapLinearFilter
  texture.generateMipmaps=true
  texture.needsUpdate=true
  return texture
}
function pack(role,team){
  const cloth=palette[role]
  oval(cloth,0,.295,0,.495,.69,.345)
  pad(nylon,0,.314,-.006,.47,.42,.355)
  // Plate carrier, equipment belt, magazines
  pad(iron,0,.02,.008,.484,.105,.364)
  for(const s of [-1,1]){
    pad(rubber,.172*s,.472,.032,.092,.126,.283)
    pad(webbing,.172*s,.486,.026,.078,.107,.291)
    pad(nylon,s*.236,.06,.035,.084,.166,.135)
    for(let j=0;j<2;j++){
      const x=s*(.055+j*.105)
      pad(iron,x,.225,-.198,.1,.204,.081)
      box(strap,x,.24,-.241,.086,.041,.009)
      box(webbing,x,.303,-.237,.089,.034,.016)
      box(black,x,.333,-.196,.068,.024,.062)
    }
  }
  oval(cloth,0,.526,.01,.41,.162,.356)
  oval(nylon,0,.549,.013,.383,.138,.352)
  // Pack shell and MOLLE webbing
  pad(iron,0,.289,.211,.422,.544,.263,-.06)
  pad(nylon,0,.37,.247,.406,.428,.255,-.08)
  pad(role===2?0x987261:0x647174,0,.31,.29,.36,.38,.234)
  pad(webbing,0,.15,.36,.346,.214,.147)
  pad(nylon,0,.489,.311,.361,.046,.163)
  pad(iron,0,.506,.331,.359,.019,.106)
  pad(strap,0,.513,.306,.207,.023,.053)
  for(let j=0;j<5;j++){
    const z=j<2?.435:.409
    for(let k=-2;k<=2;k++)box(iron,k*.06,.105+.066*j,z,.055,.026,.009)
  }
  for(const s of [-1,1]){
    box(rubber,s*.109,.292,.405,.034,.285,.018)
    box(black,s*.11,.359,.423,.048,.059,.019)
    box(strap,s*.11,.359,.434,.033,.027,.012)
    pad(iron,s*.212,.245,.232,.095,.244,.141)
    box(strap,s*.215,.263,.306,.085,.022,.009)
    box(black,s*.175,.15,.386,.026,.159,.027)
    box(team,s*.175,.103,.401,.023,.055,.009)
    for(let j=0;j<9;j++){
      box(strap,s*.158,.293+j*.014,.402,.015,.004,.014)
    }
    box(webbing,s*.109,.266,.429,.028,.117,.011)
    box(iron,s*.11,.222,.437,.037,.045,.008)
    box(strap,s*.11,.222,.442,.021,.026,.005)
    tube(metal,s*.165,.255,.412,.009,.036)
  }
  // Antenna, transceiver and unit tape
  pad(rubber,-.219,.432,.219,.093,.176,.123)
  tube(black,-.224,.667,.222,.008,.388,.095)
  tube(iron,-.224,.56,.213,.014,.14,.095)
  tube(metal,-.224,.854,.24,.01,.028)
  if(role===2){
    box(white,0,.324,.416,.136,.137,.01)
    box(rescue,0,.324,.422,.105,.032,.006)
    box(rescue,0,.324,.423,.032,.105,.006)
  }
  pad(black,0,.458,.405,.176,.069,.018)
  box(team,0,.458,.416,.138,.039,.01)
  for(const x of [-.033,0,.033])box(iron,x,.458,.423,.012,.042,.004,0,0,-.48)
  return batch()
}
function helmet(role,team){
  const color=role===2?white:role===1?0x384044:0x626e70
  oval(nylon,0,.013,0,.249,.335,.29)
  oval(iron,0,-.041,-.047,.238,.198,.248)
  oval(black,0,.051,-.091,.278,.143,.19)
  pad(0x293b45,0,.048,-.152,.233,.088,.064,.07)
  pad(rubber,0,.019,.008,.289,.082,.323)
  oval(color,0,.102,.01,.332,.247,.373)
  pad(color,0,.087,-.078,.304,.062,.262)
  pad(rubber,0,.136,-.177,.089,.09,.053,-.21)
  pad(metal,0,.14,-.204,.052,.058,.028)
  pad(black,0,.07,.181,.162,.091,.042)
  box(webbing,0,.082,.204,.124,.035,.009)
  box(team,0,.085,.21,.062,.018,.005)
  for(const s of [-1,1]){
    oval(rubber,s*.147,.011,.011,.076,.151,.128)
    pad(webbing,s*.175,.018,.013,.041,.102,.088)
    pad(iron,s*.143,.09,.017,.038,.053,.166)
    tube(black,s*.161,.11,.047,.011,.121,.26)
    for(let j=0;j<3;j++)box(nylon,s*.05,.174,.112-j*.081,.032,.024,.06,.59-j*.5)
    if(role===0){
      tube(iron,s*.062,.049,-.201,.052,.118,PI/2)
      tube(0xc77435,s*.062,.049,-.263,.035,.01,PI/2)
    }
  }
  if(role===0){
    // Individual strips of snow-camouflage scrim draped over the shell.
    for(let i=0;i<390;i++){
      const a=(rand()-.5)*4.68,h=.08+rand()*.253,d=.135+rand()*.068
      const c=[0x949c9b,0x5a6564,0x717975,0x434b4a,0x9fa9a7][i%5]
      box(c,Math.sin(a)*d,.173-h*.47+rand()*.044,Math.cos(a)*d,.004+rand()*.014,h,.006,-.18-rand()*.49,a,rand()*.65-.325)
    }
    oval(0x818a8a,0,.181,.018,.296,.127,.31)
    for(let i=0;i<78;i++){
      const a=rand()*6.28
      box(i%2?0xaab2b2:0x62696a,Math.sin(a)*.095,.21+rand()*.037,Math.cos(a)*.095,.015,.14,.009,1.12,a)
    }
  }
  return batch()
}
function arms(role,team){
  const fabric=palette[role]
  for(const s of [-1,1]){
    const z=s>0?-.1:-.17
    oval(fabric,.25*s,-.093,z,.226,.24,.396,s>0?-.77:-.6)
    oval(fabric,.276*s,-.177,z-.044,.19,.193,.183)
    pad(nylon,.339*s,-.099,z,.034,.151,.155,-.78)
    box(team,.358*s,-.099,z,.009,.069,.118,-.78)
    const fore=s>0?-.278:-.397
    oval(fabric,s>0?.213:-.09,-.115,fore,.164,.16,s>0?.31:.49,.34,s>0?.44:-.92)
    oval(iron,s>0?.143:.111,-.052,s>0?-.362:-.553,.137,.14,.182,.38)
  }
  return batch()
}
function weapon(kind){
  // Receiver, barrel, rails, optic, magazine, butt and bolt.
  const sidearm=kind===1, long=kind===3
  const end=long?1.16:kind===2?1.04:.925
  pad(iron,0,0,-.4,.072,.115,.304)
  pad(rubber,0,-.07,-.344,.059,.151,.088,.24)
  if(sidearm){
    box(metal,0,.051,-.442,.044,.026,.17)
    return batch()
  }
  pad(iron,0,-.032,-.126,.074,.111,.235)
  box(rubber,0,-.04,-.016,.076,.138,.03)
  box(rubber,0,.066,-.51,.058,.028,.488)
  tube(rubber,0,0,-.66,.045,.31,PI/2)
  tube(metal,0,0,-.84,.018,.19,PI/2)
  tube(black,0,0,-(end-.066),.037,.178,PI/2)
  for(let i=0;i<15;i++)box(iron,0,.08,-.284-.032*i,.069,.011,.016)
  box(webbing,0,-.127,-.492,.067,.198,.132,-.2)
  if(kind===2)pad(webbing,0,-.113,-.529,.192,.16,.17)
  box(black,0,.092,-.407,.068,.065,.091)
  tube(iron,0,.135,-.429,.059,long?.274:.095,PI/2)
  tube(0x285061,0,.135,long?-.29:-.379,.043,.005,PI/2)
  if(long)tube(rubber,0,.135,-.542,.068,.13,PI/2)
  return batch()
}
function legs(){
  oval(nylon,0,-.211,0,.226,.543,.243)
  pad(webbing,0,-.217,.036,.225,.178,.211)
  box(iron,0,-.24,.12,.188,.051,.05)
  const thigh=batch()
  oval(nylon,0,-.138,0,.181,.46,.194)
  pad(iron,0,-.025,-.071,.163,.181,.119)
  pad(rubber,0,-.293,-.011,.166,.195,.179)
  pad(iron,0,-.366,-.056,.175,.137,.302)
  box(black,0,-.42,-.048,.174,.04,.292)
  return [thigh,batch()]
}
function drone(){
  pad(rubber,0,0,0,.47,.16,.32)
  oval(black,0,-.095,0,.163,.148,.158)
  for(const x of [-1,1])for(const z of [-1,1]){
    box(iron,x*.18,0,z*.17,.48,.044,.044,0,-x*z*.75)
    tube(rubber,x*.329,.003,z*.319,.057,.084)
    tube(0x454c50,x*.329,.059,z*.319,.167,.008)
    box(rescue,x*.329,-.047,z*.319,.067,.033,.052)
  }
  return batch()
}
export function createActors(scene){
  const fabric=frostFabric()
  const cloth=new T.MeshStandardMaterial({map:fabric,roughness:.84,vertexColors:true,bumpMap:fabric,bumpScale:.006,envMapIntensity:.6})
  cloth.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      float rim=pow(1.0-max(0.0,dot(normal,normalize(vViewPosition))),3.0);
      outgoingLight+=diffuseColor.rgb*(.28+rim*vec3(.81,.79,.73));
      #include <opaque_fragment>
    `)
  }
  const hardware=new T.MeshStandardMaterial({map:fabric,roughness:.4,metalness:.42,vertexColors:true})
  const [thigh,shin]=legs(), guns=[0,1,2,3].map(weapon), uav=drone()
  const group=(parent,x=0,y=0,z=0)=>{
    const g=new T.Group()
    g.position.set(x,y,z)
    parent.add(g)
    return g
  }
  const mesh=(parent,geo,x=0,y=0,z=0,mat=cloth)=>{
    const m=new T.Mesh(geo,mat)
    m.position.set(x,y,z)
    m.receiveShadow=m.castShadow=true
    parent.add(m)
    return m
  }
  return Array.from({length:9},(_,id)=>{
    const role=id%3, team=colors[Math.floor(id/3)]
    const root=group(scene), hips=group(root), upper=group(hips)
    mesh(upper,pack(role,team))
    const head=mesh(upper,helmet(role,team),.04,.673,-.066)
    const shoulder=group(upper,0,.48,-.015)
    mesh(shoulder,arms(role,team))
    const gun=mesh(shoulder,guns[0],.15,.012,-.041,hardware)
    const flight=role===0?mesh(scene,uav,0,0,0,hardware):null
    const knees=[-.12,.12].map(x=>{
      const hip=mesh(hips,thigh,x,0,0)
      return [hip,mesh(hip,shin,0,-.464,0)]
    })
    let stride=rand()*6,move=0, duck=0, lean=0, pitch=0, recoil=0
    function update(p,dt,time,yaw,local,hide){
      root.visible=!p.respawn&&!hide
      if(flight){
        flight.visible=p.active>0
        if(flight.visible){
          flight.position.set(p.x+2*Math.sin(time*2),p.y+4.8+.3*Math.sin(time*4),p.z+2*Math.cos(time*2))
          flight.rotation.set(.13*Math.sin(time),time*.8,.12)
        }
      }
      if(!root.visible)return
      let k=1-Math.exp(-dt*13)
      if(local || root.position.distanceToSquared(p)>16)root.position.copy(p)
      else root.position.lerp(p,1-Math.exp(-dt*23))
      root.rotation.y=-yaw
      move+=((p.moving?1:0)-move)*k
      stride+=dt*(p.sprint?15:p.crouch?8:10.5)
      duck+=((p.crouch?1:0)-duck)*k
      lean+=((p.down?1:0)-lean)*k
      pitch+=(p.pitch-pitch)*k
      hips.position.y=.90-duck*.397-lean*.66-.048*move*Math.abs(Math.sin(stride))
      hips.position.z=duck*.129
      hips.rotation.x=-lean*1.44
      upper.rotation.set(-.103-.105*duck-(p.sprint?.22:0)+pitch*.32+.009*Math.cos(time*3),.046*Math.cos(stride)*move,.038*move*Math.cos(stride))
      head.rotation.x=.071+pitch*.4
      shoulder.rotation.x=pitch*.63+.035-recoil*.7-(p.sprint?.43:0)-(p.reload||p.help>=0?.92:0)
      shoulder.rotation.y=(p.sprint?.41:0)+(p.reload?.34:0)
      shoulder.rotation.z=p.reload?.46:0
      recoil*=Math.exp(-dt*17)
      gun.geometry=guns[p.weapon===0&&role===0?3:p.weapon]
      gun.position.z=-.041+recoil
      for(let i=0;i<2;i++){
        const [hip,knee]=knees[i]
        const phase=stride+i*PI
        const bend=.18+.89*duck+.74*Math.max(0,-Math.sin(phase))*move+.2*lean
        hip.rotation.x=bend+.53*move*Math.cos(phase)
        knee.rotation.x=-2*bend
      }
    }
    return {update,kick(){recoil=.083},muzzle(){
      return gun.localToWorld(new T.Vector3(0,0,gun.geometry===guns[1]?-.55:role===0?-1.17:-.95))
    }}
  })
}
