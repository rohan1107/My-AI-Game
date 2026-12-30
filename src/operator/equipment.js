import { Shape, ExtrudeGeometry } from 'three'

const rubber=0x202422, iron=0x383d3d, metal=0x737972
const black=0x0d1012, rescue=0xff6224, PI=Math.PI
const side=PI/2
export function muzzleLength(kind){return [.963,.547,1.039,1.085,.824][kind]}

export function weapon(b,kind){
  const pistol=kind===1, heavy=kind===2, scoped=kind===3, compact=kind===4
  const end=muzzleLength(kind), finish=b.metal(iron), edge=b.metal(metal)
  const polymer=[0x665f4e,rubber,0x505247,0x515a49,0x52554d][kind]
  // Outline in bore distance and height. Extrude through the centreline
  // with a small bevel for the forged receiver, curved magazine and stock.
  function profile(color,width,outline) {
    const shape=new Shape()
    for(const [i,[d,y]] of outline.entries())shape[i?'lineTo':'moveTo'](d,y)
    shape.closePath()
    const g=new ExtrudeGeometry(shape,{depth:width,steps:1,bevelSegments:1,bevelSize:.002,bevelThickness:.002})
    b.add(g,color,-width/2,0,0,0,side)
  }
  const barrel=(c,r,from,to,y=0)=>b.tube(c,0,y,-(from+to)/2,r,to-from,side)
  const pin=(c,d,y,r,length)=>b.tube(c,0,y,-d,r,length,0,0,side)
  profile(rubber,.035,[[.312,-.015],[.375,-.039],[.334,-.161],[.282,-.15]])
  for(let j=0;j<5;j++)b.box(iron,0,-.147+.017*j,-.311-.005*j,.04,.005,.048,.32)
  b.cord(finish,[[0,-.039,-.356],[0,-.087,-.359],[0,-.089,-.408],[0,-.044,-.411]],.005)
  b.cord(finish,[[0,-.041,-.38],[0,-.067,-.38],[0,-.076,-.39]],.004,5)
  if(pistol){
    b.pad(finish,0,.004,-.427,.049,.051,.237)
    b.pad(rubber,0,-.028,-.419,.045,.033,.216)
    b.box(finish,0,.034,-.359,.051,.011,.016)
    b.box(finish,0,.034,-.524,.009,.011,.013)
    for(let j=0;j<7;j++)b.box(edge,0,.006,-.326-.008*j,.051,.033,.003,.2)
    barrel(black,.014,end-.01,end)
    return
  }

  // Collapsible skeleton stock and buffer tube.
  barrel(finish,.021,.012,.312)
  barrel(polymer,.028,.015,.176)
  b.pad(rubber,0,-.032,-.013,.051,.132,.023,-.04)
  profile(polymer,.034,[[.021,.019],[.158,.019],[.181,-.023],[.11,-.04],[.029,-.071]])
  b.cord(polymer,[[0,-.089,-.016],[0,-.076,-.078],[0,-.038,-.174],[0,-.025,-.182]],.009,8)
  b.box(black,0,-.043,-.165,.035,.014,.045,.26)
  for(const z of [.18,.255,.272])barrel(rubber,.024,z,z+.014)
  pin(black,.06,-.038,.011,.047)
  pin(edge,.06,-.038,.006,.049)

  // Split upper and lower, forward assist, ejection cover and safety.
  profile(finish,.052,[[.275,.029],[.5,.029],[.5,-.029],[.315,-.029],[.275,-.012]])
  profile(polymer,.045,[[.28,-.017],[.498,-.017],[.497,-.068],[.402,-.083],
    [.391,-.043],[.352,-.043],[.302,-.059]])
  b.pad(finish,0,.024,-.269,.081,.013,.035)
  for(const [z,y] of [[.306,-.012],[.331,-.036],[.451,-.03],[.477,-.027]]){
    pin(black,z,y,.007,.06)
    pin(edge,z,y,.003,.062)
  }
  b.box(rubber,.029,.004,-.408,.009,.025,.094)
  b.box(edge,.034,.004,-.408,.003,.012,.08)
  b.box(iron,.036,-.015,-.407,.01,.011,.085)
  b.box(edge,.03,-.024,-.345,.011,.009,.034,-.48)
  b.box(finish,.034,.001,-.323,.02,.021,.04,0,.39)
  b.box(black,-.029,.001,-.371,.013,.028,.018)

  if(heavy){
    b.pad(0x424636,0,-.136,-.452,.147,.154,.135)
    for(const z of [.406,.493])b.box(rubber,0,-.14,-z,.151,.158,.019)
  }else{
    profile(0x343633,.041,[[.414,-.055],[.49,-.055],[.493,-.126],
      [.524,-.231],[.448,-.253],[.423,-.18]])
    for(const z of [.43,.45,.468])for(const s of [-1,1]){
      b.cord(iron,[[s*.022,-.088,-z],[s*.022,-.154,-z-.006],[s*.022,-.228,-z-.026]],.003,5)
    }
    b.box(rubber,0,-.242,-.486,.052,.016,.086,-.27)
    b.box(polymer,0,-.184,-.468,.049,.022,.078,-.28)
  }

  // Vented free-float guard, rail, flip-up sight and muzzle device.
  const guard=compact?.674:scoped?.811:.759
  const sleeve=scoped?.151:compact?.079:.071
  barrel(finish,.015,.44,end)
  barrel(finish,.034,.487,guard)
  barrel(rubber,.039,.479,.505)
  for(let d=.516;d<guard-.024;d+=.047){
    for(const angle of [-.69,0,.69])for(const s of [-1,1]){
      b.box(black,s*.034*Math.cos(angle),.034*Math.sin(angle),-d,.004,.01,.032,0,0,s*angle)
    }
  }
  b.box(finish,0,.033,-(guard+.264)*.5,.034,.012,guard-.264)
  for(let d=.266;d<guard;d+=.018)b.box(finish,0,.041,-d,.041,.007,.01)
  b.box(rubber,0,.051,.041-guard,.043,.013,.072)
  pin(edge,guard-.021,.05,.006,.043)
  barrel(rubber,.022,guard-.012,guard+.026)
  barrel(black,.019,end-sleeve-.022,end-sleeve)
  barrel(finish,.025,end-sleeve,end)
  for(let i=0;i<4;i++){
    const d=end-.014-i*.012
    barrel(scoped?iron:black,.026,d,d+.005)
  }
  barrel(black,.015,end-.005,end+.0004)
  // Offset white light with a scalloped front bezel.
  const accessory=guard-.074
  b.box(polymer,.039,.006,-accessory,.033,.045,.086)
  b.tube(finish,.053,.003,-accessory,.019,.129,side)
  b.tube(rubber,.053,.003,-accessory-.066,.022,.031,side)
  b.tube(b.glass(0x9a9279),.053,.003,-accessory-.083,.016,.004,side)

  // Recon uses a magnified tube. The carbines use shorter red-dot optics.
  const rear=scoped?.24:compact?.373:.318, front=scoped?.546:compact?.435:.437
  const y=.096, lens=scoped?.034:compact?.028:.032
  b.pad(rubber,0,.058,-.386,.063,.026,.104)
  barrel(finish,lens,scoped?.318:rear,front,y)
  barrel(finish,lens+.004,rear,scoped?.339:rear+.036,y)
  barrel(rubber,lens+.006,rear-.006,rear+.008,y)
  barrel(b.glass(0x264751),lens-.004,rear-.008,rear-.005,y)
  barrel(black,lens*.66,rear-.009,rear-.008,y)
  barrel(b.glass(0x612a1d),lens-.003,front,front+.002,y)
  b.tube(rescue,0,y,-rear+.01,.002,.002,side)
  b.tube(finish,.034,y,-.402,.016,.028,0,0,side)
  b.tube(rubber,.048,y,-.402,.017,.008,0,0,side)
  b.tube(b.metal(0x444e52),0,y+lens,-.403,.014,.019)
  b.tube(rubber,0,y+lens+.01,-.403,.016,.008)
  if(scoped){
    for(const d of [.348,.422])barrel(rubber,.038,d,d+.018,y)
    for(let j=0;j<5;j++)barrel(iron,lens+.006,.281+j*.009,.285+j*.009,y)
    barrel(rubber,.038,.479,.546,y)
  }
}
export function drone(b){
  b.pad(rubber,0,0,0,.47,.16,.32)
  b.oval(black,0,-.095,0,.163,.148,.158)
  for(const x of [-1,1])for(const z of [-1,1]){
    b.box(b.metal(iron),x*.18,0,z*.17,.48,.044,.044,0,-x*z*.75)
    b.tube(rubber,x*.329,.003,z*.319,.057,.084)
    b.tube(0x454c50,x*.329,.059,z*.319,.167,.008)
    b.box(rescue,x*.329,-.047,z*.319,.067,.033,.052)
  }
}
