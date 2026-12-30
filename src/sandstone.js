import * as T from 'three'
import { noise, rng, foothill } from './alpine.js'
import { covers, ground } from './map.js'

const { sin, cos, PI, abs, max } = Math

// Sweep a weathered, roughly rectangular profile through a succession of
// caprock ledges. Keep the profile close to the solid footprint at eye level.
function mesaShape(seed) {
  const sides = 30, rows = 14, geo = new T.PlaneGeometry(1,1,sides,rows)
  const {position,uv} = geo.attributes
  const colors = []
  const round = n => Math.sign(n)*abs(n)**.68
  for (let row=0;row<=rows;row++) {
    const t = row/rows
    const shelf = .86 + .11*noise(seed,t*7) - .13*t
      - max(0,(t-.78))**1.35*1.3
    for (let i=0;i<=sides;i++) {
      const k = i + row*(sides+1), a = i/sides*2*PI
      const x = round(sin(a)), z = round(cos(a))
      const cut = noise(x*4+seed,z*4+t*.54)
      const split = noise(x*9+t*1.5,z*7+seed)
      const d = shelf + .32*cut + .16*(split-.5) + .13*(noise(x+t*4,z+seed)-.45)
      const y = t + .058*(noise(x*5+t*3,z*4)-.5) + .053*sin(a*2+seed)*t
      const ambient = (.51+.38*cut+.25*split)*(.6+Math.min(1,t*2)*.4)
      colors.push(ambient,ambient,ambient)
      position.setXYZ(k, x*d*.5, y, z*d*.5)
      uv.setXY(k,i/sides*4,t)
      if (row===rows) position.setXYZ(k,0,1,0)
    }
  }
  // PlaneGeometry indexes its rows top to bottom.
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.index.array.reverse()
  geo.computeVertexNormals()
  return geo
}

export function sandstone(scene,maps,batch) {
  const random = rng(478537)
  const stone = new T.MeshStandardMaterial({...maps,vertexColors:true,flatShading:true,normalScale:new T.Vector2(2,2)})
  stone.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 rockPos;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>',`
        #include <begin_vertex>
        rockPos = (instanceMatrix*vec4(position,1.)).xyz;
      `)
    shader.fragmentShader = 'varying vec3 rockPos;\n'+shader.fragmentShader.replace(
      '#include <map_fragment>',`
        vec2 layerUV = vec2(rockPos.x + rockPos.z,rockPos.y);
        float grit = texture2D(aoMap,layerUV*vec2(.24,.39)).b;
        float fissure = texture2D(aoMap,layerUV*vec2(.073,.61)).b;
        float streak = texture2D(aoMap,layerUV*vec2(.4,.029)).b;
        float t = rockPos.y + .086*rockPos.x + .19*sin(rockPos.z*.54) + grit*.17;
        float bed = texture2D(aoMap,vec2(.25+t*.036,.28+t*.065)).b;
        float iron = smoothstep(.36,.78,bed*.58 + .42*fissure + .07*sin(t*4.1));
        float seam = 1.-.26*pow(.5+.5*sin(t*17.4+fissure),7.);
        vec3 silt = mix(vec3(.39,.093,.044),vec3(.82,.358,.174),iron);
        diffuseColor.rgb *= silt * seam * (.19 + grit*.75 + streak*.87);
      `)
  }
  const formations = [49,115,82,371].map(seed => batch(mesaShape(seed),stone))
  function mesa(x,y,z,w,h,d,yaw=0) {
    const shade = .62 + .42*random()
    formations[Math.floor(random()*formations.length)].add(x,y-h*.27,z,w,h*1.27,d,
      new T.Color().setScalar(shade),yaw)
  }
  for (const {x,z,w,h,d,type} of covers) {
    if (type!=='rock') continue
    const y = ground(x,z)
    mesa(x,y,z,w,h,d)
    // Fractured blocks at the foot of each outcrop.
    for (let j=0;j<6;j++) {
      const a = j*2*PI/6+random()*.41
      const u = x+sin(a)*w*.349, v = z+cos(a)*d*.349
      const size = .27+.2*random()
      mesa(u,ground(u,v),v,w*size,h*(.21+.69*random()),d*size,a)
    }
  }
  // Separate pillars of varying heights break the outer skyline. Leave gaps
  // to frame the distant peaks behind each squad's central sight line.
  for (let i=0;i<18;i++) {
    const a = i*2*PI/18
    if (i%3===0) continue
    const r = random()*23+128
    const h = 10+random()*25
    for (let j=0;j<6;j++) {
      const angle = a + (random()-.5)*.32, dist = r + j*4
      const x = sin(angle)*dist, z = cos(angle)*dist
      mesa(x,foothill(x,z)-7,z,11+random()*22,h*(.41+.79*random()),18+random()*20,angle)
    }
  }
  for (const g of formations) g.build(scene)
}
