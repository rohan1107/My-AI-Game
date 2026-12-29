import * as T from 'three'
import { covers, ground } from './map.js'
import { foothill, noise, pathWear, rng } from './alpine.js'

const { PI, sin, cos, hypot, max } = Math

// Build a single draw call for a family of static meshes.
export function batch(geometry, material, cast = true, receive = true) {
  const mats = [], colors = [], dummy = new T.Object3D()
  return {
    add(x,y,z,w,h,d,color,yaw=0,tilt=0,roll=0) {
      dummy.position.set(x,y,z)
      dummy.rotation.set(tilt,yaw,roll,'YXZ')
      dummy.scale.set(w,h,d)
      dummy.updateMatrix()
      mats.push(dummy.matrix.clone())
      colors.push(new T.Color(color))
    },
    build(scene) {
      const mesh = new T.InstancedMesh(geometry,material,mats.length)
      for (let i=0;i<mats.length;i++) {
        mesh.setMatrixAt(i,mats[i])
        mesh.setColorAt(i,colors[i])
      }
      mesh.castShadow = cast
      mesh.receiveShadow = receive
      scene.add(mesh)
      return mesh
    }
  }
}

// Draw individual sprays of needles into a texture once on load. Close
// spruce use one quad for each bough, the valley forest uses whole-tree cards.
function foliageTexture(tree, random) {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = tree ? 1024 : 512
  const ctx = canvas.getContext('2d')
  if (!tree) ctx.scale(2,2)
  ctx.lineCap = 'round'
  function line(x,y,dx,dy,width,col) {
    ctx.strokeStyle = col
    ctx.lineWidth = width
    ctx.beginPath()
    ctx.moveTo(x,y)
    ctx.lineTo(x+dx,y+dy)
    ctx.stroke()
  }
  function bough(x,y,len,drop,bright) {
    const shade = bright ? '#385153' : '#1c3437'
    const pitch = tree ? 1 : .76
    line(x,y,len,drop,pitch*3,'#322b27')
    const count = tree?35:82
    for (let i=0;i<count;i++) {
      const t = i/count
      const u = x+t*len, v = y+t*drop+sin(t*PI)*7
      const dy = (i%3 ? 1:-.48)*(.35+random())*Math.sqrt(1-t)*Math.abs(len)*.34
      const dx = (.06+random()*.16)*len
      line(u,v,dx,dy,3.5*pitch,shade)
      const snowy = dy<0 && random()<.53
      for (let j=0;j<14;j++) {
        const q = j/14
        const xx = u+q*dx, yy=v+dy*q
        line(xx,yy,(random()-.29)*16,(random()-.57)*22,2.5*pitch,
          snowy ? '#acbac5' : random()<.4 ? '#58706a' : shade)
      }
    }
  }
  if (tree) {
    line(256,1024,0,-1006,14,'#403e38')
    for (let i=0;i<96;i++) {
      const y = 800-i*8
      const l = (y*.22+10)*(.44+random()*.75)
      bough(256,y,l*(i%2 ? -1 : 1), l*(.2+.38*random())-9, random()>.5)
    }
  } else bough(0,112,226,4,true)
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  texture.anisotropy = 2
  return texture
}

// Approximate thin-leaf subsurface scattering with a broad, forward-
// scattering phase function and a transmitted warm tint.
function foliageMaterial(texture) {
  const mat = new T.MeshLambertMaterial({side:T.DoubleSide,map:texture,alphaTest:.43})
  mat.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>',`
      #if NUM_DIR_LIGHTS > 0
        float wrap = dot(-normalize(vViewPosition), directionalLights[0].direction);
        outgoingLight += diffuseColor.rgb * vec3(.9,.78,.54) *
          (0.23 + pow(max(wrap,0.),6.) * 1.6);
      #endif
      #include <opaque_fragment>
    `)
  }
  return mat
}

function grassTuft(random) {
  const geo = new T.BufferGeometry(), verts = [], colors = []
  for (let i=0;i<11;i++) {
    const a = random()*2*PI
    const r = .39*random()
    const x = r*sin(a), z = r*cos(a)
    const h = .37+.64*random()
    const d = .021+.019*random()
    const l = [x-d*cos(a),0,z+d*sin(a)], b = [x+d*cos(a),0,z-d*sin(a)]
    const m = [x*1.69+.06-d*cos(a)*.6,h*.71,z*1.65+d*sin(a)*.6]
    const n = [x*1.69+.06+d*cos(a)*.6,h*.71,z*1.65-d*sin(a)*.6]
    verts.push(...l,...b,...m,...m,...b,...n,...m,...n,x*2.68+.19,h,z*2.87)
    const dark = [.2,.14,.12], straw = [.68,.56,.39]
    colors.push(...dark,...dark,...straw,...straw,...dark,...straw,...straw,...straw,1,.92,.86)
  }
  geo.setAttribute('position',new T.Float32BufferAttribute(verts,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.computeVertexNormals()
  return geo
}
function rockShape() {
  const geo = new T.DodecahedronGeometry(.5,2)
  const p = geo.attributes.position, colors = []
  for (let k=0;k<p.count;k++) {
    const x=p.getX(k), y=p.getY(k), z=p.getZ(k)
    const band = noise(x*3+y*12,z*5-y*2)
    const s = .85 + .28*noise(x*5+y*2,z*4-y)+.18*(band-.5)
    p.setXYZ(k,x*s,Math.sign(y)*Math.abs(2*y)**.69*.5*s,z*s)
    const snow = y+band*.19>.46 ? .87 : 0
    const tint = .125+band*.23
    colors.push(tint+snow,tint+.012+snow,tint+.024+snow)
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.computeVertexNormals()
  return geo
}

export function vegetation(scene,maps) {
  const random = rng(2934)
  const bark = new T.MeshStandardMaterial({...maps,normalScale:new T.Vector2(1.6,1.6)})
  bark.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      float stripe = texture2D(aoMap,vMapUv*vec2(5.,1.)).b;
      diffuseColor.rgb *= .36 + 1.66*stripe;
    `)
  }
  const trunk = batch(new T.CylinderGeometry(.045,.5,1,9),bark)
  const bough = batch(new T.PlaneGeometry(1,1).translate(.5,0,0),
    foliageMaterial(foliageTexture(false,random)))
  const forest = batch(new T.PlaneGeometry(1,1).translate(0,.5,0),
    foliageMaterial(foliageTexture(true,random)),false,false)
  const rocks = batch(rockShape(),new T.MeshStandardMaterial({...maps,vertexColors:true}))
  const scree = batch(new T.IcosahedronGeometry(.5,0),
    new T.MeshStandardMaterial({flatShading:true,roughness:.86}),false)
  const grassMat = foliageMaterial(null)
  grassMat.vertexColors = true
  const grass = batch(grassTuft(random),grassMat,false)
  for (const {x,z,h,w,d,type} of covers) {
    const y = ground(x,z)
    if (type==='pine') {
      trunk.add(x,y+h*.5-.35,z,w,h+.5,w,0x60534b)
      const n = Math.ceil(h*14)
      const branchesFrom = Math.min(1.72+random()*1.63,h*.3)
      const spread = .89 + random()*.29
      const slope = .24 + random()*.46
      for (let i=0;i<n;i++) {
        const t = i/n
        const length = spread*h*(.021+.186*(1-t))*(.46+.83*random())
        const yaw = i*2.4 + random()*.34
        bough.add(x,y+branchesFrom+(h-branchesFrom)*t,z,length,length*(.76+.48*random()),1,
          new T.Color().setScalar(.41+.47*random()+.45*t),yaw,
          (random()-.5)*2.32,-slope*(1-t)+.54*t*t+(random()-.5)*.48)
      }
    }
    if (type==='rock') {
      rocks.add(x,y+h*.29,z,w,1.46*h,d,0xb1b6be)
      for (let k=0;k<8;k++) {
        const a = k*PI/4
        rocks.add(x+cos(a)*w*.37,y,z+sin(a)*d*.39,
          .52*w,h*(.48+random()*.71),.42*d,0x9d9ea0,a,.2)
      }
    }
  }
  for (let i=0;i<3400;i++) {
    const a = random()*PI*2, r = 103+random()*139
    const x = r*sin(a), z = r*cos(a), y=foothill(x,z)
    const h = (6+random()*14)*(.56+.77*noise(x*.042,z*.042))
    const tint = new T.Color().setScalar(.35+.54*random())
    const width = (.33+random()*.21)*h
    for (let k=0;k<2;k++) forest.add(x,y-1.2,z,width,h,1,tint,a+k*1.57)
  }
  for (let i=0;i<16400;i++) {
    const x=random()*206-103,z=random()*206-103
    const r=hypot(x,z)
    if (r>102) continue
    const patch=noise(x*.14,z*.14), y=ground(x,z)
    const wear = pathWear(x,z)
    if (patch<.38 && r>14 && wear<.5) {
      const h=.26+random()*.47
      grass.add(x,y-.05,z,h,h,h,random()<.5?0xbda886:0xa4996e,random()*6)
      grass.add(x+.14,y-.05,z+.08,h,h*.77,h,0x97865a,random()*6)
    } else if (patch<.59 || wear>.4) {
      const size = .046 + (r<14 || wear>.24 ? .14 : .41)*random()**3
      scree.add(x,y,z,size,size*(.36+random()*.54),size*.84,
        random()<.5?0x91847b:0x55525a,random()*6,.32)
    }
  }
  for (const group of [trunk,bough,forest,rocks,scree,grass]) group.build(scene)
}
