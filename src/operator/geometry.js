import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { rng } from '../alpine.js'

// A single indexed mesh per moving part. The kit attribute picks a surface
// treatment without splitting sleeves, buckles or badges into draw calls.
export class Builder {
  constructor(seed = 181) {
    this.random = rng(seed)
    this.team = { color: 0x58dbff, kind: 4 }
    this.positions = []
    this.normals = []
    this.colors = []
    this.uv = []
    this.kinds = []
    this.indices = []
  }

  camo(color) { return {color, kind:1} }
  metal(color) { return {color, kind:2} }
  glass(color) { return {color, kind:3} }

  add(geo,c,x=0,y=0,z=0,rx=0,ry=0,rz=0) {
    if (rx) geo.rotateX(rx)
    if (ry) geo.rotateY(ry)
    if (rz) geo.rotateZ(rz)
    if (!geo.attributes.normal) geo.computeVertexNormals()
    const {position:p, normal:n, shade} = geo.attributes
    const color = new T.Color(c.color ?? c)
    const start = this.kinds.length
    const variation = .96 + this.random()*.075
    for(let i=0;i<p.count;i++){
      const vx=p.getX(i)+x, vy=p.getY(i)+y, vz=p.getZ(i)+z
      const light = variation*(.88+.12*n.getY(i))*(shade?shade.getX(i):1)
      this.positions.push(vx,vy,vz)
      this.normals.push(n.getX(i),n.getY(i),n.getZ(i))
      this.colors.push(color.r*light,color.g*light,color.b*light)
      this.kinds.push(c.kind ?? 0)
      this.uv.push((vx+vz*.66)*1.63,(vy+vz*.42)*1.63)
    }
    if(geo.index) for(const i of geo.index.array)this.indices.push(i+start)
    else for(let i=0;i<p.count;i++)this.indices.push(start+i)
    geo.dispose()
  }

  box(c,x,y,z,w,h,d,...r){ this.add(new T.BoxGeometry(w,h,d),c,x,y,z,...r) }
  pad(c,x,y,z,w,h,d,...r){ this.add(new RoundedBoxGeometry(w,h,d,1,Math.min(w,h,d)*.26),c,x,y,z,...r) }
  oval(c,x,y,z,w,h,d,...r){ this.add(new T.SphereGeometry(.5,14,10).scale(w,h,d),c,x,y,z,...r) }
  tube(c,x,y,z,r,len,...rot){ this.add(new T.CylinderGeometry(r,r,len,10),c,x,y,z,...rot) }
  cord(c,points,radius,segments=12,sides=5){
    const path = new T.CatmullRomCurve3(points.map(p=>p.isVector3?p:new T.Vector3(...p)))
    this.add(new T.TubeGeometry(path,segments,radius,sides,false),c)
  }

  // Stack elliptical cross sections along Y. Subdivide loose fabric between
  // landmarks so that diagonal tension folds can cross the whole sleeve or
  // trouser leg. Darken the valleys for contact shading between layers.
  loft(c,rows,sides=16,power=1,wrinkle=0){
    const verts=[],indices=[],shades=[]
    const shape=x=>Math.sign(x)*Math.pow(Math.abs(x),power)
    const phase=this.random()*Math.PI*2
    const fabric=wrinkle>=.005
    if(fabric){
      sides=Math.max(sides,26)
      const sections=[]
      for(let i=1;i<rows.length;i++){
        const from=rows[i-1], to=rows[i], count=Math.ceil((to[0]-from[0])/.012)
        for(let k=0;k<count;k++){
          sections.push(from.map((n,j)=>n+(to[j]-n)*k/count))
        }
      }
      rows=[...sections,rows.at(-1)]
    }
    for(const [j,[y,rx,rz,x=0,z=0]] of rows.entries()){
      for(let i=0;i<sides;i++){
        const a=i*2*Math.PI/sides
        const wave=Math.sin(4*a+phase+y*16)*.54+Math.sin(7*a+y*26)*.4
        let ripple=wrinkle*wave, occlusion=1
        if(fabric){
          const fold=Math.sin(y*105+phase+3.1*Math.sin(a*2+y*11+phase)+.7*wave)
          const tension=.5+.5*Math.cos(a*3-y*37+phase)
          const crease=tension*(fold+.34*Math.sin(2*fold))+.22*Math.sin(y*168+3*a+phase)
          ripple+=wrinkle*crease
          occlusion=.85+.16*crease+.075*wave
        }
        verts.push(x+(rx+ripple)*shape(Math.sin(a)),
          y+wrinkle*Math.sin(a*3+phase+y*22)*.53,z+(rz+ripple)*shape(Math.cos(a)))
        shades.push(occlusion)
        if(j){
          const l=j*sides+i,r=j*sides+(i+1)%sides
          indices.push(l-sides,r-sides,l, l,r-sides,r)
        }
      }
    }
    const end=(rows.length-1)*sides
    for(let i=1;i<sides-1;i++)indices.push(0,i+1,i,end,end+i,end+i+1)
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(verts,3))
    g.setAttribute('shade',new T.Float32BufferAttribute(shades,1))
    g.setIndex(indices)
    this.add(g,c)
  }

  finish(){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(this.positions,3))
    g.setAttribute('normal',new T.Float32BufferAttribute(this.normals,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2))
    g.setAttribute('color',new T.Float32BufferAttribute(this.colors,3))
    g.setAttribute('kit',new T.Uint8BufferAttribute(this.kinds,1))
    g.setIndex(this.indices)
    g.computeBoundingSphere()
    return g
  }
}
