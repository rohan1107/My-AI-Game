import * as T from 'three'
import { Builder } from './operator/geometry.js'
import { operatorMaterials } from './operator/materials.js'
import { jacket, belt, upperArm, forearm, glove, thigh, shin, boot, limbName } from './operator/uniform.js'
import { buildHead } from './operator/head.js'
import { buildPack } from './operator/pack.js'
import { weapon, drone, muzzleLength } from './operator/equipment.js'

const vec=(...args)=>new T.Vector3(...args)
const down=vec(0,-1,0)
const axis=vec(), bend=vec(), target=vec(), grip=vec()
const sides=[-1,1]
const approach=(v,goal,k)=>v+(goal-v)*k

// Intersect the two joint spheres in parent space. The pole chooses a point
// on that circle so elbows bend out and down while knees advance forward.
function limb(a,b,end,pole,lengthA,lengthB){
  axis.subVectors(end,a.position)
  const distance=Math.max(.001,axis.length())
  axis.divideScalar(distance)
  const d=T.MathUtils.clamp(distance,Math.abs(lengthA-lengthB)+.001,lengthA+lengthB-.0001)
  const along=(lengthA*lengthA-lengthB*lengthB+d*d)/(2*d)
  const out=Math.sqrt(Math.max(0,lengthA*lengthA-along*along))
  bend.copy(pole).addScaledVector(axis,-pole.dot(axis)).normalize()
  b.position.copy(a.position).addScaledVector(axis,along).addScaledVector(bend,out)
  a.quaternion.setFromUnitVectors(down,bend.subVectors(b.position,a.position).normalize())
  b.quaternion.setFromUnitVectors(down,bend.subVectors(end,b.position).normalize())
}

function shape(seed,build,...args){
  const b=new Builder(seed)
  build(b,...args)
  return b.finish()
}

function outfit(role){
  const pair=fn=>sides.map(s=>shape(110+role+s,fn,role,s))
  return {
    head:shape(221+role,buildHead,role),
    torso:shape(340+role,(b)=>{jacket(b,role);buildPack(b,role)}),
    arms:pair(upperArm), wrists:pair(forearm),
    thighs:pair(thigh), shins:shape(589+role,shin,role)
  }
}

function group(parent,name){
  const g=new T.Group()
  g.name=name
  parent.add(g)
  return g
}

export function createActors(scene){
  // Share each class's static geometry across squads. Only transforms and
  // the squad tape uniform change per soldier.
  const uniforms=[0,1,2].map(outfit)
  const materials=operatorMaterials()
  const boots=shape(513,boot), harness=shape(813,belt)
  const gloves=sides.map(s=>shape(820+s,glove,s))
  const guns=[0,1,2,3,4].map(i=>shape(91+i,weapon,i))
  const quad=shape(731,drone)

  return Array.from({length:9},(_,id)=>{
    const role=id%3, uniform=uniforms[role], team=Math.floor(id/3)
    function mesh(parent,name,geo,x=0,y=0,z=0){
      const m=new T.Mesh(geo,materials[team])
      m.name=name
      m.position.set(x,y,z)
      m.receiveShadow=m.castShadow=true
      parent.add(m)
      return m
    }

    const root=group(scene,'Operator_'+id),hips=group(root,'Hips'),upper=group(hips,'Spine')
    mesh(hips,'Belt',harness)
    mesh(upper,'Parka_Pack',uniform.torso)
    const head=mesh(upper,'Head',uniform.head,.022,.673,-.05)
    const shoulder=group(upper,'Stock')
    shoulder.position.set(.126,.466,-.009)
    let currentGun=[3,0,4][role]
    const gun=mesh(shoulder,'Weapon',guns[currentGun])
    const flight=role===0?mesh(scene,'ScanDrone_'+id,quad):null
    const limbs=sides.map((s,i)=>{
      const part=(parent,key,geo,...xyz)=>mesh(parent,limbName(key,s),geo,...xyz)
      return {
        arm:part(upper,'Arm',uniform.arms[i],s*.216,.437,0),
        wrist:part(upper,'Forearm',uniform.wrists[i]),
        hand:part(gun,'Hand',gloves[i]),
        thigh:part(hips,'Thigh',uniform.thighs[i],s*.104,0,0),
        shin:part(hips,'Shin',uniform.shins),
        foot:part(hips,'Boot',boots),
        elbowPole:vec(s*.63,-1,.24),kneePole:vec(s*.18,0,-1)
      }
    })
    let phase=id*2.1,move=0,duck=0,lean=0,pitch=0,recoil=0,run=0,lower=0
    let vx=0,vz=0,previousX,previousZ,previousWeapon=0,swap=0

    function update(p,dt,time,yaw,local,hide){
      root.visible=!p.respawn&&!hide
      if(flight){
        flight.visible=p.active>0&&!p.respawn
        if(flight.visible){
          flight.position.set(p.x+2*Math.sin(time*2),p.y+4.8+.3*Math.sin(time*4),p.z+2*Math.cos(time*2))
          flight.rotation.set(.13*Math.sin(time),time*.8,.12)
        }
      }
      if(!root.visible){
        previousX=previousZ=undefined
        return
      }
      const instant=previousX===undefined||root.position.distanceToSquared(p)>16
      const k=instant?1:1-Math.exp(-dt*14)
      if(local||instant)root.position.copy(p)
      else root.position.lerp(p,1-Math.exp(-dt*23))
      root.rotation.y=-yaw

      // Stride follows displacement, including backward steps and strafing.
      const dx=instant?0:p.x-previousX,dz=instant?0:p.z-previousZ
      previousX=p.x
      previousZ=p.z
      const distance=Math.hypot(dx,dz)
      if(distance>.0001){
        vx=approach(vx,(dx*Math.cos(yaw)+dz*Math.sin(yaw))/distance,k)
        vz=approach(vz,(dz*Math.cos(yaw)-dx*Math.sin(yaw))/distance,k)
      }
      phase+=distance*(p.sprint?2.75:p.crouch?5.1:3.84)
      move=approach(move,p.moving?1:0,k)
      run=approach(run,p.sprint?1:0,k)
      duck=approach(duck,p.crouch?1:0,k)
      lean=approach(lean,p.down?1:0,k)
      pitch=approach(pitch,p.pitch,k)
      lower=approach(lower,p.reload||p.help>=0?1:0,k)
      const sway=Math.cos(phase)*move
      const lift=Math.abs(Math.sin(phase))*move
      const height=.895-duck*.392-.053*lift-.021*run
      hips.position.set(.023*sway,height*(1-lean)+.229*lean,.103*duck)
      hips.rotation.x=-lean*1.42
      const breath=Math.sin(time*2.6+id)
      const spine=-.102-.151*duck-.189*run+pitch*.29+.008*breath
      upper.rotation.set(spine,.062*sway+.045,.034*sway)
      head.rotation.set(pitch*.65-spine*.61,-.056-.044*sway,-.021*sway)
      if(previousWeapon!==p.weapon)swap=1
      previousWeapon=p.weapon
      swap*=Math.exp(-dt*7)
      shoulder.rotation.set(pitch*.9-spine-.134+recoil*.84-.55*run-.54*lower-.43*swap,
        .091+.36*run+.24*lower,-.083-.49*lower,'YXZ')
      recoil*=Math.exp(-dt*20)
      currentGun=p.weapon||[3,0,4][role]
      gun.geometry=guns[currentGun]
      gun.position.z=.018+recoil-(p.weapon===1?.116:0)
      for(let i=0;i<2;i++){
        const s=sides[i], l=limbs[i]
        // Both hands follow the same moving weapon through recoil and swaps.
        const support=s<0
        if(!support)l.hand.position.set(0,-.084,-.345)
        else if(p.weapon===1)l.hand.position.set(-.038,-.087,-.377)
        else l.hand.position.set(0,-.024-.082*lower,-.591+.093*lower)
        grip.copy(l.hand.position).add(gun.position)
        grip.x+=s*.041
        grip.y-=.012
        grip.z+=.047
        target.copy(grip).applyQuaternion(shoulder.quaternion).add(shoulder.position)
        limb(l.arm,l.wrist,target,l.elbowPole,.32,.287)

        const step=s*Math.cos(phase)*move*(.30+.068*run-.126*duck)
        const raise=Math.max(0,s*Math.sin(phase))*move
        const ankle=l.foot.position
        ankle.set(s*(.15+.049*duck)+step*vx-.023*sway,
          .099-height+raise*(.154+.084*run),s*.099*(1-.88*move)+step*vz-.103*duck)
        // Shorten the horizontal stride at full extension to keep heel contact.
        const reach=Math.sqrt(Math.max(0,.819**2-ankle.y**2))
        const scale=Math.min(1,reach/Math.hypot(ankle.x-l.thigh.position.x,ankle.z))
        ankle.x=approach(l.thigh.position.x,ankle.x,scale)
        ankle.z*=scale
        l.foot.rotation.set(-.47*raise,-s*.102,0)
        limb(l.thigh,l.shin,ankle,l.kneePole,.444,.377)
      }
    }
    return {
      root, update,
      kick(){recoil=.056},
      muzzle(){return gun.localToWorld(vec(0,0,-muzzleLength(currentGun)))}
    }
  })
}
