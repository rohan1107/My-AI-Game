const rubber=0x22282b, iron=0x343d40, webbing=0x65716e, metal=0x798286
const black=0x090d12, rescue=0xff5527, PI=Math.PI

export function weapon(b,kind){
  // Receiver, barrel, rails, optic, magazine, butt and bolt.
  const sidearm=kind===1, long=kind===3, compact=kind===4
  const end=muzzleLength(kind)
  b.pad(b.metal(iron),0,0,-.4,.072,.115,.304)
  b.pad(rubber,0,-.07,-.344,.059,.151,.088,.24)
  if(sidearm){
    b.box(b.metal(metal),0,.051,-.442,.044,.026,.17)
    return
  }
  b.pad(b.metal(iron),0,-.032,-.126,.074,.111,.235)
  b.box(rubber,0,-.04,-.016,.076,.138,.03)
  b.box(rubber,0,.06,compact?-.445:-.51,.058,.022,compact?.36:.488)
  b.tube(rubber,0,0,compact?-.572:-.66,.041,compact?.18:.31,PI/2)
  const sleeve=long?.17:compact?.089:.113
  // The barrel overlaps the upper receiver and the end sleeve on every variant.
  b.tube(b.metal(0x434b52),0,0,-(end+.52)/2,.017,end-.52,PI/2)
  b.tube(b.metal(iron),0,0,-end+sleeve*.5,.032,sleeve,PI/2)
  for(let i=0;i<4;i++)b.tube(black,0,0,-end+i*.009+.006,.033,.004,PI/2)
  b.tube(black,0,0,-end,.017,.003,PI/2)
  for(let i=0;i<(compact?11:15);i++)b.box(b.metal(iron),0,.077,-.284-.032*i,.069,.011,.016)
  for(const s of [-1,1]){
    b.pad(0x384345,s*.034,0,-.402,.016,.079,.224)
    b.box(black,s*.044,.014,-.413,.008,.023,.095)
    for(let i=0;i<7;i++)b.box(0x555e5b,s*.044,-.011,-.343-.021*i,.01,.013,.011)
  }
  for(let i=0;i<(compact?4:9);i++)b.tube(0x34383a,0,0,-.535-.029*i,.043,.009,PI/2)
  b.pad(0x47504c,0,-.127,-.492,.067,.198,compact?.07:.104,-.2)
  for(let i=0;i<4;i++)b.box(graphiteBand,0,-.104-.032*i,-.47+i*.006,.072,.008,compact?.066:.105,-.2)
  if(kind===2)b.pad(webbing,0,-.113,-.529,.192,.16,.17)
  b.box(black,0,.092,-.407,.068,.065,.091)
  b.tube(b.metal(iron),0,.127,-.429,.049,long?.274:.095,PI/2)
  b.tube(b.glass(0x426a75),0,.127,long?-.29:-.379,.04,.005,PI/2)
  if(long)b.tube(rubber,0,.127,-.542,.055,.13,PI/2)
  b.tube(b.glass(0x254454),0,.127,long?-.608:-.478,.043,.005,PI/2)
  b.tube(b.metal(0x444e52),0,.176,-.421,.019,.023)
  b.tube(rubber,0,.189,-.421,.022,.008)
  for(let i=0;i<3;i++)b.tube(0x4e5654,0,.127,-.399-.013*i,.051,.005,PI/2)
}
const graphiteBand=0x242b2c
export function muzzleLength(kind){return [.95,.553,1.06,1.18,.77][kind]}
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
