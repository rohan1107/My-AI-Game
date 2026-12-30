// Ruck, hardware and role-specific field kit. Patterns here are measured in mm.
export function buildPack(b, role) {
  const tape = [0x565c45, 0x5e5744, 0x707064][role]
  const canvas = [0x707661, 0x756f61, 0x92968a][role]
  const face = [0x82836e, 0x887f6e, 0x99a296][role]
  const seam = 0x393d30, trim = 0x272922, rubber = 0x191e20
  const orange = 0xff6922, snow = 0xd6dcd5, alloy = b.metal(0x8c958e)
  const buckle = b.metal(0x424a48), pull = b.metal(0x788377), iron = b.metal(0x515958)
  const m = v => v * .001
  const box = (c, x, y, z, w, h, d, rx, ry, rz) =>
    b.box(c, m(x), m(y), m(z), m(w), m(h), m(d), rx, ry, rz)
  const pad = (c, x, y, z, w, h, d, rx, ry, rz) =>
    b.pad(c, m(x), m(y), m(z), m(w), m(h), m(d), rx, ry, rz)
  const shell = (c, rows, wrinkle = 1.9, sides = 20) =>
    b.loft(c, rows.map(row => row.map(m)), sides, .61, m(wrinkle))
  const cord = (c, pts, thickness, steps = pts.length + 2) =>
    b.cord(c, pts.map(p => p.map(m)), m(thickness), steps, 5)
  const tube = (c, x, y, z, radius, h, rx = 0, rz = 0) =>
    b.tube(c, m(x), m(y), m(z), m(radius), m(h), rx, 0, rz)

  // Follow the changing depth of the lid with a flat band. Adjacent panels
  // overlap slightly so that a fold still has thickness from the side.
  function band(c, x, width, points, depth = 4) {
    for (let i = 1; i < points.length; i++) {
      const [y, z] = points[i - 1], [v, u] = points[i]
      box(c, x, (y + v) / 2, (z + u) / 2, width, Math.hypot(v-y, u-z) + 2,
        depth, Math.atan2(u-z, v-y))
    }
  }

  // The bag tapers towards the bottom lumbar pad and puckers under its lid.
  shell(tape, [
    [38,106,33,0,200],[47,134,60,0,206],[72,148,70,0,208],
    [109,151,75,1,208],[136,149,76,0,208],[160,153,77,0,209],
    [220,152,76,-2,208],[255,146,75,-1,207],[263,151,78,0,207],
    [296,155,80,-2,209],[336,153,83,-1,209],[376,144,78,0,206],
    [425,146,71,0,207],[451,108,58,0,203]
  ], 5.4)
  shell(b.camo(canvas), [
    [338,132,77,0,220],[353,151,93,0,223],[372,160,103,0,224],
    [402,162,105,-1,223],[425,158,102,-2,221],[439,155,93,-2,222],
    [462,151,89,0,218],[481,136,78,0,212],[493,109,64,0,209],
    [497,58,34,-3,209]
  ], 5.5, 24)
  // Rain flap, lid zip and folded handle.
  const edge = [[-158,389,206],[-152,368,282],[-110,357,317],
    [-54,351,328],[0,349,329],[57,351,327],[113,357,316],[152,366,280],[159,391,211]]
  cord(seam, edge, 5, 26)
  cord(face, edge.map(([x,y,z]) => [x,y+5,z+1]), 2, 24)
  const zip = [[-148,427,172],[-153,436,260],[-135,437,300],
    [-78,439,313],[2,440,318],[83,440,314],[139,435,301],[157,429,239],[148,425,172]]
  cord(trim, zip, 4.4, 21)
  cord(tape, zip.map(([x,y,z])=>[x,y+5,z]), 3, 21)
  pad(tape, -2, 507, 185, 98, 15, 20)
  for (const s of [-1,1]) box(seam, s*45, 495, 185, 19, 35, 14, -.14, 0, .26*s)
  // A high-visibility crest above the individual squad tape.
  pad(trim, 0, 395, 326, 121, 63, 16)
  box(0xe17337, 0, 395, 334, 107, 51, 3)
  const summit = [[-43,380,-20,404],[-20,404,-7,390],[-18,380,11,411],
    [11,411,40,380],[11,407,13,390]]
  for (const [x,y,u,v] of summit)
    box(rubber,(x+u)/2,(y+v)/2,336,(Math.hypot(u-x,v-y)+4),6,2,0,0,Math.atan2(v-y,u-x))
  pad(rubber, 0, 313, 288, 155, 38, 26)
  box(b.team, 0, 313, 302, 139, 26, 3)
  for (const x of [-54,-41,-28]) box(seam,x,313,304,5,27,2,0,0,-.37)
  for (let i = 0; i < 7; i++) {
    box(0xa0a89e,-48 + 16*i,422,334,8,1.4,1)
    box(0xa0a89e,-48 + 16*i,368,334,8,1.4,1)
  }

  // Bellows pocket, zip teeth and paired paracord pulls.
  shell(b.camo(face), [
    [65,92,22,0,264],[76,118,38,0,275],[91,131,42,0,278],
    [109,132,52,0,276],[118,127,50,0,277],[144,133,55,0,277],
    [180,132,54,0,277],[216,127,51,0,277],[246,130,47,0,279],
    [263,116,43,0,278],[277,100,35,0,275],[286,75,20,0,273]
  ], 5.1)
  const lower = [[-123,100,307],[-131,180,305],[-124,245,312],[-89,266,319],
    [0,271,320],[89,266,319],[124,245,312],[129,181,302],[126,100,306]]
  cord(seam, lower, 5, 25)
  cord(tape, lower.map(([x,y,z]) => [x*.95,y-6,z+4]), 3, 24)
  for(let j = -8; j <= 8; j++)
    box(0x6a716d, 10*j, 271-j*j*.07, 325, 3, 6, 2)
  for (const x of [30,47]) {
    box(pull,x,271,327,14,9,9)
    cord(trim,[[x,274,331],[x+4,269,341],[x+11,235,343],[x+5,244,343],[x-2,272,331]],2.5)
    box(x===30?orange:tape,x+11,237,344,8,18,6,0,0,.28)
  }

  for(const s of [-1,1]){
    // Compression straps, ladder-locks and bar tacks.
    const x = s*100
    const path = [[461,130],[484,163],[494,204],[487,263],[472,292],
      [440,315],[412,327],[364,323],[340,314],[302,311],[278,314],
      [264,327],[224,333],[158,335],[104,330],[79,309],[60,276],[54,228]]
    band(seam,x,31,path,6)
    band(tape,x,23,path.map(([y,z])=>[y+(y>460?3:0),z+(y>460?0:3)]))
    pad(rubber,x,309,319,43,61,18)
    box(buckle,x,320,330,44,14,10)
    box(buckle,x,293,330,38,13,9)
    box(trim,x,307,330,24,15,6)
    box(pull,x,321,336,28,3,2)
    for (const k of [-1,1]) {
      box(iron,x+k*16,306,333,6,18,7)
      box(0xa8a89b,x+k*11,406,333,1.5,52,2)
    }
    band(tape,x,21,[[293,328],[270,334],[244,342],[214,341],[195,346]])
    box(seam,x,243,344,30,15,9)
    box(x>0?orange:tape,x,200,348,22,11,5,.1)
    for(const y of [103,136,169]){
      box(seam,x,y,338,32,18,7)
      box(tape,x,y,342,28,14,3)
    }
    // Side pockets and the lower belt wrapping around them.
    shell(b.camo(canvas), [
      [83,20,23,s*168,207],[94,38,42,s*175,208],[112,42,52,s*175,208],
      [177,43,55,s*175,208],[207,42,48,s*174,208],[222,39,45,s*174,208]
    ],3.3,16)
    for(const [y,depth] of [[135,105],[209,94]]){
      box(seam,s*216,y,208,7,21,depth-14)
      box(seam,s*172,y,210+depth/2,74,20,8)
      for(const k of [-1,1]) box(trim,s*210,y,208+k*(depth/2-5),21,20,8,0,k*.78*s)
      box(tape,s*168,y,207-depth/2,82,20,6)
      box(pull,s*183,y,215+depth/2,20,11,4)
      box(trim,s*182,y,217+depth/2,14,5,4)
    }
    cord(tape,[[s*150,218,251],[s*193,220,252],[s*212,221,235],
      [s*214,222,193],[s*200,221,167],[s*144,218,164]],4,11)
    cord(seam,[[s*157,102,247],[s*151,184,247],[s*151,231,246],
      [s*153,300,235],[s*147,358,240]],3,9)
  }

  // A radio in the left sleeve, with an asymmetric bent whip and mic lead.
  pad(trim,-178,309,206,69,204,89)
  pad(tape,-179,352,250,58,82,16)
  for(let i=0;i<6;i++) box(rubber,-179,338+i*8,260,47,4,4)
  box(seam,-179,289,249,77,31,14)
  box(seam,-211,289,206,11,31,84)
  box(tape,-176,289,159,79,31,8)
  pad(buckle,-177,290,256,33,27,8)
  box(tape,-177,290,261,23,14,4)
  tube(iron,-155,418,193,13,21)
  tube(buckle,-193,411,217,12,38)
  tube(rubber,-195,459,216,8,92,-.05,.062)
  const h=role===0?795:role===1?698:647
  cord(trim,[[-197,493,215],[-198,532,211],[-204,h-100,199],[-220,h,191]],4.4,9)
  tube(rubber,-219,h-3,191,5.8,25,-.074,.15)
  tube(orange,-216,h-23,193,5,9,-.074,.15)
  cord(rubber,[[-161,407,231],[-181,455,244],[-189,505,210],[-165,510,117],[-120,493,44]],5,14)
  // Flask in an open ripstop sleeve, with tether, collar and cap.
  shell(b.metal(role===2?0xb8c4c4:0x717362), [
    [212,36,44,174,209],[279,36,42,174,209],[296,33,39,174,209],
    [309,22,27,174,209],[319,22,26,174,209]
  ],0,16)
  tube(orange,174,318,209,29,9)
  tube(trim,174,333,209,31,24)
  for (let i=0; i<12; i++) box(tape,174+31*Math.sin(i*.524),332,209+31*Math.cos(i*.524),3,15,3)
  cord(seam,[[190,315,204],[214,321,225],[212,350,241],[189,351,231],[185,342,226]],4)
  shell(tape,[[195,40,47,174,209],[207,41,48,174,209],[221,43,47,174,209],
    [239,41,45,174,209],[254,42,48,174,209],[261,41,47,174,209]],2.4,16)
  cord(trim,[[153,258,250],[186,257,258],[212,261,236],[216,263,204],[208,260,177]],4,10)
  // Asymmetric alloy gear clip and sliding gate, sewn to the lid binding.
  pad(tape,155,388,265,22,45,21,0,-.2,.19)
  cord(tape,[[149,404,263],[170,403,271],[186,399,278],
    [187,385,282],[171,379,272],[145,380,260]],7,10)
  box(seam,163,394,271,16,33,16,0,-.38,.1)
  cord(alloy,[[170,377,285],[177,393,278],[188,395,282],[199,380,289],
    [182,335,292],[169,332,290],[162,343,289],[165,360,287]],3.5,16)
  tube(orange,168,369,286,4.5,24,0,-.23)

  if (role === 0) {
    // Recon stows a rolled insulation layer under crossed shock cord.
    shell(0x737c72, [
      [110,51,7,0,326],[121,73,13,0,328],[143,77,14,0,328],
      [176,68,11,0,328],[205,74,13,0,328],[220,68,13,0,328],[228,48,7,0,326]
    ],3,12)
    for (const s of [-1,1]) {
      const points = [[84*s,230,333],[0,199,349],[-84*s,166,337],
        [0,132,345],[84*s,103,333]]
      cord(trim,points,3.4,13)
      for (const y of [103,166,230]) box(buckle,84*s,y,337,13,16,9)
    }
    pad(trim,-5,132,348,28,17,10)
    box(orange,-5,133,354,14,7,3)
    // A weather cover rolled across the lumbar pad, with concentric
    // exposed folds at the ends and compression under the two straps.
    const roll=[[0,54],[51,55],[74,51],[92,43],[111,46],[124,52],[155,54],[173,48],[178,39]]
    const cloth=b.camo(0x717766)
    for(const s of [-1,1]){
      for(let j=1;j<roll.length;j++){
        const [x,r]=roll[j-1], [u,k]=roll[j]
        tube(cloth,s*(x+u)/2,34,248,(r+k)/2,u-x+2,0,Math.PI/2)
      }
      for(let j=0;j<4;j++)tube(j%2?tape:seam,s*(179+j),34,248,39-j*9,2,0,Math.PI/2)
      tube(trim,s*98,35,248,49,29,0,Math.PI/2)
      band(tape,s*98,24,[[106,330],[76,310],[45,299],[10,294],[-12,268]])
      box(buckle,s*98,49,303,35,29,9,-.14)
      box(pull,s*98,55,307,24,4,6,-.14)
    }
  } else if (role === 1) {
    // Assault wears a pair of quick-release magazine pouches.
    for (const s of [-1,1]) {
      shell(tape,[[95,26,12,43*s,329],[107,37,19,43*s,329],
        [172,37,22,43*s,329],[212,34,19,43*s,330],[233,30,17,43*s,329]],2.4,12)
      shell(canvas,[[184,35,17,43*s,338],[195,39,18,43*s,338],
        [221,39,15,43*s,337],[236,33,12,43*s,332]],1.4,12)
      box(seam,43*s,193,355,65,7,5)
      box(trim,43*s,164,351,19,71,7)
      box(buckle,43*s,168,355,31,19,6)
      box(pull,43*s,168,359,18,4,3)
      box(orange,43*s,136,356,20,8,4)
    }
    // Coiled utility line clipped at the right shoulder.
    for(let i=0;i<6;i++){
      const x=i*3, t=i%2?0x87805b:0x5f5a3d
      cord(t,[[175+x,374,286],[153+x,353,306],[143+x,284,315],
        [155+x,251-i*3,303],[181+x,255-i*3,288],[194+x,297,278],
        [185+x,353,282],[175+x,374,286]],4.2,20)
    }
    for(let i=0;i<3;i++)cord(trim,[[142,339+i*6,294],[152,335+i*6,314],
      [184,335+i*6,312],[203,339+i*6,283]],3.5)
  } else {
    shell(0x8f4326,[[99,45,11,0,324],[110,68,17,0,327],[145,76,19,0,327],
      [207,76,18,0,327],[225,72,16,0,327],[238,56,13,0,326]],2.8,16)
    pad(snow,0,181,344,109,106,14)
    box(orange,0,181,353,88,28,5)
    box(orange,0,181,354,28,88,5)
    for (const x of [-60,60]){
      box(tape,x,113,344,19,21,9)
      cord(seam,[[x,108,335],[x*1.23,153,335],[x*1.2,211,335],[x,233,335]],3.5,9)
    }
  }
}
