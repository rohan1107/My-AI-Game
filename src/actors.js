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
const rifleAngles=new T.Euler(0,0,0,'YXZ'), spineInverse=new T.Quaternion()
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
  const pair=(fn,w)=>sides.map(s=>shape(110+role+s,fn,role,s).scale(w,1,w))
  return {
    head:shape(221+role,buildHead,role).scale(.79,.86,.83),
    torso:shape(340+role,(b)=>{jacket(b,role);buildPack(b,role)}).scale(.94,1,.91),
    arms:pair(upperArm,.89), wrists:pair(forearm,.86),
    thighs:pair(thigh,.89), shins:shape(589+role,shin,role).scale(.88,1,.86)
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
  const boots=shape(513,boot).scale(.81,1,.93), harness=shape(813,belt).scale(.9,1,.89)
  const gloves=sides.map(s=>shape(820+s,glove,s).scale(.81,.87,.86))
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
    const head=mesh(upper,'Head',uniform.head,.022,.695,-.05)
    const shoulder=group(upper,'Stock')
    let currentGun=[3,0,4][role]
    const gun=mesh(shoulder,'Weapon',guns[currentGun])
    const flight=role===0?mesh(scene,'ScanDrone_'+id,quad):null
    const limbs=sides.map((s,i)=>{
      const part=(parent,key,geo,...xyz)=>mesh(parent,limbName(key,s),geo,...xyz)
      return {
        arm:part(upper,'Arm',uniform.arms[i],s*.207,.445,0),
        wrist:part(upper,'Forearm',uniform.wrists[i]),
        hand:part(gun,'Hand',gloves[i]),
        thigh:part(hips,'Thigh',uniform.thighs[i],s*.096,0,0),
        shin:part(hips,'Shin',uniform.shins),
        foot:part(hips,'Boot',boots),
        elbowPole:vec(s*(s>0?.46:.23),-1,.16),kneePole:vec(s*.23,0,-1)
      }
    })
    let phase=id*2.1,move=0,duck=0,lean=0,pitch=0,recoil=0,run=0,lower=0,ready=0,burst=0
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
      burst=Math.max(0,burst-dt)
      ready=approach(ready,p.aim||burst>0?1:0,k)
      const sway=Math.cos(phase)*move
      const lift=Math.abs(Math.sin(phase))*move
      const height=.885-duck*.376-.042*lift-.03*run
      hips.position.set(.019*sway,height*(1-lean)+.229*lean,.094*duck)
      hips.rotation.x=-lean*1.42
      const breath=Math.sin(time*2.6+id)
      const spine=-.149-.115*duck-.158*run+pitch*.35+.007*breath
      // Right shoulder back, left shoulder forward. The head and the stock
      // turn independently of this twist, keeping the eyes over the sights.
      const twist=-.34+.13*run+.091*sway+.012*breath
      upper.rotation.set(spine,twist,.035*sway-.047-.04*ready)
      head.position.set(.013+.03*ready,.691-.052*ready,-.078-.019*ready)
      head.rotation.set(pitch*.64-spine*.51-.048-.059*ready,-twist*.86,-.052*ready-.031*sway)
      if(previousWeapon!==p.weapon)swap=1
      previousWeapon=p.weapon
      swap*=Math.exp(-dt*7)
      shoulder.position.set(.178-.054*ready,.458+.097*ready,-.086+.024*ready)
      spineInverse.copy(upper.quaternion).invert()
      rifleAngles.set(pitch*(.88+.12*ready)-.233*(1-ready)+recoil*.84-.51*run-.54*lower-.43*swap+.02*sway,
        -.033*(1-ready)+.41*run+.19*lower,-.134*(1-ready)-.49*lower-.13*run)
      shoulder.quaternion.setFromEuler(rifleAngles).premultiply(spineInverse)
      recoil*=Math.exp(-dt*20)
      currentGun=p.weapon||[3,0,4][role]
      gun.geometry=guns[currentGun]
      gun.position.z=.012+recoil-(p.weapon===1?.11:0)
      for(let i=0;i<2;i++){
        const s=sides[i], l=limbs[i]
        // Both hands follow the same moving weapon through recoil and swaps.
        const support=s<0
        if(!support)l.hand.position.set(0,-.084,-.345)
        else if(p.weapon===1)l.hand.position.set(-.038,-.087,-.377)
        else l.hand.position.set(0,-.018-.082*lower,-.546+.093*lower+.048*run)
        grip.copy(l.hand.position).add(gun.position)
        grip.x+=s*.035
        grip.y-=.012
        grip.z+=.047
        target.copy(grip).applyQuaternion(shoulder.quaternion).add(shoulder.position)
        limb(l.arm,l.wrist,target,l.elbowPole,.323,.291)

        const step=s*Math.cos(phase)*move*(.30+.068*run-.126*duck)
        const raise=Math.max(0,s*Math.sin(phase))*move
        const ankle=l.foot.position
        ankle.set(s*(.168+.045*duck)+step*vx-.019*sway,
          .099-height+raise*(.154+.084*run),s*.143*(1-.88*move)+step*vz-.094*duck)
        // Shorten the horizontal stride at full extension to keep heel contact.
        const reach=Math.sqrt(Math.max(0,.819**2-ankle.y**2))
        const scale=Math.min(1,reach/Math.hypot(ankle.x-l.thigh.position.x,ankle.z))
        ankle.x=approach(l.thigh.position.x,ankle.x,scale)
        ankle.z*=scale
        l.foot.rotation.set(-.52*raise,(s>0?-.46:.08)*(1-.7*move),0)
        limb(l.thigh,l.shin,ankle,l.kneePole,.444,.377)
      }
    }
    return {
      root, update,
      kick(){recoil=.044;burst=.24;ready=1},
      muzzle(){return gun.localToWorld(vec(0,0,-muzzleLength(currentGun)))}
    }
  })
}
