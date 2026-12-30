import * as T from 'three'
import { covers, ground, mapId } from './map.js'
import { sandstone } from './sandstone.js'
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
    const shade = mapId===2 ? (bright ? '#4b6428' : '#1b3822') : bright ? '#385153' : '#1c3437'
    const pitch = tree ? 1 : .76
    line(x,y,len,drop,pitch*3,'#322b27')
    const count = tree?35:82
    for (let i=0;i<count;i++) {
      const t = i/count
      const u = x+t*len, v = y+t*drop+sin(t*PI)*7
      const dy = (i%3 ? 1:-.48)*(.35+random())*Math.sqrt(1-t)*Math.abs(len)*.34
      const dx = (.06+random()*.16)*len
      line(u,v,dx,dy,3.5*pitch,shade)
      const snowy = mapId===0 && dy<0 && random()<.53
      for (let j=0;j<14;j++) {
        const q = j/14
        const xx = u+q*dx, yy=v+dy*q
        line(xx,yy,(random()-.29)*16,(random()-.57)*22,2.5*pitch,
          snowy ? '#acbac5' : random()<.4 ? (mapId===2?'#83944d':'#58706a') : shade)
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
      // Thin needles between the follow camera and the player's shoulder.
      float fade = smoothstep(.8,2.5,length(vViewPosition));
      float dither = fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
      if (dither>fade) discard;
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

// One cutout per leafy branch or fern frond. Individual leaves are drawn
// onto the cutout at startup to retain a broken silhouette at close range.
function leafTexture(random,fern) {
  const canvas = document.createElement('canvas')
  canvas.width=canvas.height=512
  const ctx = canvas.getContext('2d')
  ctx.lineCap = 'round'
  function stem(x,y,u,v,width,color) {
    ctx.strokeStyle=color
    ctx.lineWidth=width
    ctx.beginPath()
    ctx.moveTo(x,y)
    ctx.lineTo(u,v)
    ctx.stroke()
  }
  if (fern) {
    const height = t => 250-430*t+437*t*t
    for (let i=0;i<38;i++) {
      const t = i/38, x = t*488, y = height(t)
      const size = Math.sqrt(1-t)
      stem(x,y,x+14,height(t+1/38),6*size,'#96b34c')
      if (!i) continue
      for (const side of [-1,1]) {
        const dx = size*57, dy = side*size*(84+random()*46)
        stem(x,y,x+dx,y+dy,5,'#55762e')
        for (let j=0;j<14;j++) {
          const u=x+dx*j/14,v=y+dy*j/14
          const c = random()>.5?'#82a536':'#6d982b'
          stem(u,v,u-11*size,v+dy*.18,9*size,c)
          stem(u,v,u+16*size,v+dy*.11,8*size,c)
        }
      }
    }
  } else {
    stem(0,256,472,218,8,'#6a5239')
    for (let i=0;i<20;i++) {
      const x = 84+random()*332, y=256-x*.08, dx = 44+random()*67
      const dy = (i%2?1:-1)*(.35+random()*.8)*Math.sqrt(480-x)*11
      stem(x-50,y,x+dx,y+dy,4,'#665135')
      for (let j=0;j<86;j++) {
        const t = random(), r = (random()-.5)*79
        const u = x+t*dx + r, v=y+t*dy+random()*65-32
        ctx.fillStyle = ['#d76f1f','#ffbd32','#ffdc5a','#c59519'][j%4]
        ctx.beginPath()
        ctx.ellipse(u,v,5+random()*4,10+random()*5,random()*PI,0,2*PI)
        ctx.fill()
      }
    }
  }
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace=T.SRGBColorSpace
  texture.anisotropy=2
  return texture
}

// Branching sagebrush, with the dry seed clusters catching sunset light.
function sageTexture(random) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const ctx = canvas.getContext('2d')
  function branch(x,y,a,length,depth) {
    const u = x+sin(a)*length, v=y-cos(a)*length
    ctx.lineWidth=1.8+depth*1.1
    ctx.strokeStyle=depth>1?'#665036':'#aa8b53'
    ctx.beginPath()
    ctx.moveTo(x,y)
    ctx.lineTo(u,v)
    ctx.stroke()
    if (depth>0) {
      for (const s of [-1,1]) branch(u,v,a+s*random()*.71,length*.7,depth-1)
    } else {
      for (let j=0;j<18;j++) {
        ctx.fillStyle = ['#8b915a','#b2ad5e','#e3c37b'][j%3]
        ctx.beginPath()
        ctx.ellipse(u+24*random()-12,v+20*random()-10,3,6,random()*PI,0,PI*2)
        ctx.fill()
      }
    }
  }
  for (let k=0;k<15;k++) branch(256,512,1.85*random()-.925,49+random()*48,4)
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  return texture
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
    const dark = mapId===2 ? [.11,.21,.06] : [.2,.14,.12]
    const straw = mapId===2 ? [.58,.75,.34] : [.68,.56,.39]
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
    const snow = !mapId && y+band*.19>.46 ? .87 : 0
    const tint = .125+band*.23
    if (mapId===2 && y+band*.29>.32) colors.push(tint*.58,tint*.83,tint*.25)
    else colors.push(tint+snow,tint+.012+snow,tint+.024+snow)
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.computeVertexNormals()
  return geo
}

export function vegetation(scene,maps) {
  const random = rng(2934)
  const desert = mapId===1, valley = mapId===2
  if (desert) sandstone(scene,maps,batch)
  const bark = new T.MeshStandardMaterial({...maps,normalScale:new T.Vector2(1.6,1.6)})
  bark.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      float stripe = texture2D(aoMap,vMapUv*vec2(5.,1.)).b;
      diffuseColor.rgb *= .36 + 1.66*stripe;
    `)
  }
  const trunk = batch(new T.CylinderGeometry(.045,.5,1,9),bark)
  const bough = !desert && batch(new T.PlaneGeometry(1,1).translate(.5,0,0),
    foliageMaterial(foliageTexture(false,random)))
  const forest = !desert && batch(new T.PlaneGeometry(1,1).translate(0,.5,0),
    foliageMaterial(foliageTexture(true,random)),false,false)
  const gold = valley && batch(new T.PlaneGeometry(1,1).translate(.5,0,0),
    foliageMaterial(leafTexture(random,false)))
  const fern = valley && batch(new T.PlaneGeometry(1,1).translate(.5,0,0),
    foliageMaterial(leafTexture(random,true)),false)
  const sage = desert && batch(new T.PlaneGeometry(1,1).translate(0,.5,0),
    foliageMaterial(sageTexture(random)))
  const litter = valley && batch(new T.OctahedronGeometry(.5),
    new T.MeshLambertMaterial(),false)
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
      const autumn = valley && (h<15 || random()<.14)
      const n = Math.ceil(h*(autumn?6:valley?10:14))
      const branchesFrom = Math.min((valley?3.22:1.72)+random()*1.63,h*.32)
      const spread = .89 + random()*.29
      const slope = .24 + random()*.46
      for (let i=0;i<n;i++) {
        const t = i/n
        const length = spread*h*(.021+.186*(1-t))*(.46+.83*random())
        const yaw = i*2.4 + random()*.34
        if (autumn) {
          const width = length*1.13 + 1.08
          gold.add(x,y+3.1+(h-4)*t,z,width,width,1,
            new T.Color().setScalar(.19+.39*random()+.29*t),yaw,(random()-.5)*2.38,.33+.44*t)
        } else bough.add(x,y+branchesFrom+(h-branchesFrom)*t,z,length,length*(.76+.48*random()),1,
          new T.Color().setScalar(.41+.47*random()+.45*t),yaw,
          (random()-.5)*2.32,-slope*(1-t)+.54*t*t+(random()-.5)*.48)
      }
    }
    if (type==='rock' && !desert) {
      rocks.add(x,y+h*.29,z,w,1.46*h,d,valley ? 0xe0d7c8 : 0xb1b6be)
      for (let k=0;k<8;k++) {
        const a = k*PI/4
        rocks.add(x+cos(a)*w*.37,y,z+sin(a)*d*.39,
          .52*w,h*(.48+random()*.71),.42*d,0x9d9ea0,a,.2)
      }
    }
  }
  if (!desert) for (let i=0;i<3400;i++) {
    const a = random()*PI*2, r = 103+random()*139
    const x = r*sin(a), z = r*cos(a), y=foothill(x,z)
    const h = (valley?1.22:1)*(6+random()*14)*(.56+.77*noise(x*.042,z*.042))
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
    if (valley && patch>.69 && r>17 && wear<.35 && random()<.46) {
      const size = .39+random()*.69
      for (let j=0;j<11;j++) {
        const w = size*(.63+random()*.54)
        fern.add(x,y-.04,z,w,w,1,0xc7d79b,j*2.4,1.3*random(),.28+random()*.81)
      }
    } else if (patch<(desert?.26:valley?.66:.38) && r>14 && wear<.5) {
      const h=.26+random()*.47
      grass.add(x,y-.05,z,h,h,h,valley ? 0xb9cf70 : random()<.5?0xbda886:0xa4996e,random()*6)
      grass.add(x+.14,y-.05,z+.08,h,h*.77,h,valley ? 0xa8b63f : 0x97865a,random()*6)
    } else if (patch<.59 || wear>.4) {
      const size = .046 + (r<14 || wear>.24 ? .14 : .41)*random()**3
      scree.add(x,y,z,size,size*(.36+random()*.54),size*.84,
        desert?(random()<.5?0xb5653e:0xd39869):random()<.5?0x91847b:0x55525a,random()*6,.32)
    }
  }
  if (valley) {
    for (const {x,z,h,type} of covers) {
      if (type!=='pine' || h>=15) continue
      for (let i=0;i<225;i++) {
        const a = random()*2*PI, r = .6 + random()*7
        const u = x + sin(a)*r, v = z + cos(a)*r
        const size = .08 + random()*.13
        litter.add(u,ground(u,v)+.04,v,size,.022,size*1.8,
          random()<.5?0xd48728:0xae5c1f,a,.19)
      }
    }
  }
  if (desert) {
    for (let i=0;i<3800;i++) {
      const x=random()*198-99, z=random()*198-99, r = hypot(x,z)
      if (r<14 || r>100 || pathWear(x,z)>.03 || noise(x*.19,z*.19)<.64) continue
      const h = .34 + random()*.58
      for (let k=0;k<3;k++) {
        sage.add(x,ground(x,z)-.07,z,h*1.46,h*1.3,1,0xc4b793,k*PI/3+random()*.38,-.12)
      }
    }
  }
  for (const group of [trunk,bough,forest,gold,fern,sage,litter,rocks,scree,grass]) {
    if (group) group.build(scene)
  }
}
