import { BufferGeometry, Float32BufferAttribute } from 'three'

const { sin, cos, abs, PI, pow, floor, min, max } = Math
const tau = PI*2
const black = 0x191f22, rubber = 0x272f31, graphite = 0x424d50
const strap = 0x575f5e, steel = 0x828d89, orange = 0xff6922
const signedPow = (n,p) => Math.sign(n)*pow(abs(n),p)

// A small patch of curved surface, batched with the rest of the head by the
// operator builder. Work in metres relative to the pivot between the ears.
function surface(b,c,cols,rows,point,flip=false) {
  const positions=[], index=[]
  for (let j=0;j<=rows;j++) for (let i=0;i<=cols;i++) {
    positions.push(...point(i/cols,j/rows,j))
    if (i===cols||j===rows) continue
    const p=j*(cols+1)+i, q=p+cols+1
    if (flip) index.push(p,q,p+1, q,q+1,p+1)
    else index.push(p,p+1,q, q,p+1,q+1)
  }
  const g=new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute(positions,3))
  g.setIndex(index)
  g.computeVertexNormals()
  b.add(g,c)
}

function face(b,role) {
  b.loft(0x262f33,[
    [-.138,.067,.088,0,-.011],[-.115,.078,.108,0,-.014],
    [-.087,.096,.119,0,-.009],[-.035,.109,.128],
    [.012,.117,.137],[.078,.118,.135],[.122,.099,.111],[.155,.044,.047]
  ],20,.88,.002)
  // Fitted balaclava, formed over the bridge and tucked in at the jaw.
  const mask=role===2?0x7e898c:0x373f42
  const profile=[
    [-.13,.076,.131],[-.105,.097,.146],[-.087,.105,.15],
    [-.072,.107,.15],[-.051,.114,.153],[-.024,.117,.155],[.007,.124,.152]
  ]
  surface(b,mask,20,profile.length-1,(u,v,j)=>{
    const [y,x,z]=profile[j], a=(u-.5)*PI, bridge=pow(cos(a),20)
    return [x*sin(a),y+.023*bridge*v*v,-z*cos(a)-.023*bridge*v*v]
  },true)
  for (const side of [-1,1]) {
    b.cord(rubber,[[side*.112,.013,-.031],[side*.101,-.061,-.068],
      [side*.076,-.11,-.097],[side*.026,-.128,-.125]],.006,6,4)
    for (let i=0;i<5;i++) b.box(black,side*(.012+i*.009),-.061,-.152+i*.002,
      .004,.025,.005,0,-side*.24,side*.14)
    b.cord(mask,[[side*.04,-.105,-.14],[side*.071,-.074,-.12],
      [side*.087,-.047,-.105],[side*.108,-.013,-.067]],.002,8,4)
  }
  // The rim turns around the temples. Its lower edge clears the nose.
  function goggles(c,d,h,angle){
    surface(b,c,22,5,(u,v)=>{
      const a=(u-.5)*angle, bridge=pow(max(0,cos(a*2.2)),8)
      const f=1-.56*pow(abs(2*u-1),4)
      const r=d+.006*sin(v*PI)
      return [(r+.118)*sin(a),.034+(2*v-1)*h*f+.021*bridge*(1-v),
        -(.147+r)*cos(a)-.005]
    },true)
  }
  goggles(black,.012,.055,2.89)
  goggles(b.metal(graphite),.017,.048,2.76)
  goggles(b.glass(0x314751),.021,.038,2.4)
  b.box(black,0,-.006,-.16,.032,.019,.015)
  for(const s of [-1,1]){
    b.cord(b.metal(0x707877),[[s*.009,.078,-.16],[s*.079,.078,-.14],
      [s*.121,.072,-.082],[s*.132,.057,-.035]],.003,10,4)
    b.box(rubber,s*.124,.036,-.061,.009,.048,.024,0,-s*.35)
    b.box(b.metal(steel),s*.13,.039,-.063,.012,.013,.019,0,-s*.35)
  }
  if(role!==0)return
  // Twin optical tubes with independent knurled rings and amber front glass.
  b.box(black,0,.057,-.183,.155,.032,.048)
  for(const s of [-1,1]){
    const x=s*.051
    b.tube(b.metal(graphite),x,.034,-.181,.045,.063,PI/2)
    b.tube(black,x,.034,-.213,.047,.036,PI/2)
    for (let i=0;i<3;i++) b.tube(b.metal(strap),x,.034,-.204-.008*i,.049,.003,PI/2)
    b.tube(b.metal(0x5e605b),x,.034,-.231,.036,.006,PI/2)
    b.tube(black,x,.034,-.234,.031,.005,PI/2)
    b.tube(b.glass(0xb66f32),x,.034,-.237,.024,.003,PI/2)
    b.tube(b.glass(0x4a392a),x,.038,-.239,.018,.003,PI/2)
    b.tube(0xffdfa6,x-.009,.043,-.241,.004,.002,PI/2)
    b.tube(b.metal(steel),x,.085,-.189,.012,.022)
    b.tube(black,x,.095,-.189,.018,.01)
  }
  b.box(b.metal(black),0,.069,-.191,.05,.022,.034)
  b.box(steel,0,.077,-.21,.03,.008,.007)
}

function headset(b,role) {
  const reach=role===0?.016:0
  for(const s of [-1,1]){
    function cup(c,profile){
      surface(b,c,14,profile.length-1,(u,v,j)=>{
        const [x,r]=profile[j], a=u*tau
        const y=.068*r*signedPow(cos(a),.82)
        return [s*(x+reach),y-.007,.013+.049*r*signedPow(sin(a),.82)+.14*y]
      },s<0)
    }
    cup(black,[[.101,.83],[.118,1],[.134,1.03],[.141,.88]])
    cup(b.metal(0x465052),[[.133,.92],[.15,.91],[.161,.77],[.163,.02]])
    cup(rubber,[[.16,.61],[.167,.53],[.168,.008]])
    const x=s*(.168+reach)
    for(const d of [-1,1]){
      b.cord(b.metal(steel),[[s*.138,.084,.041],[x,.06,.044],[x,.037,d*.031+.02],
        [x,-.005,d*.032+.012]],.0031,6,5)
      b.tube(b.metal(black),x,-.005,d*.032+.012,.008,.015,0,0,PI/2)
    }
    b.box(orange,x,-.003,.019,.004,.013,.023,.17)
    b.cord(black,[[s*.139,.079,.035],[s*.164,.057,.088],
      [s*(.152+reach),.013,.082],[s*(.15+reach),-.012,.055]],.005,9,5)
  }
  b.cord(rubber,[[.167+reach,-.032,-.009],[.162,-.05,-.104],
    [.115,-.058,-.157],[.052,-.069,-.177]],.0045,10,6)
  b.pad(black,.045,-.069,-.177,.052,.025,.027,0,-.26,-.08)
  b.cord(black,[[-.149-reach,-.035,.041],[-.141,-.068,.103],
    [-.094,-.107,.123],[-.056,-.143,.073]],.005,8,5)
}

// Teams share the same silhouette. Keep their tape readable from behind.
function rearPatch(b,y,z) {
  b.pad(black,0,y,z,.118,.048,.013)
  b.box(b.team,0,y,z+.007,.094,.026,.004)
  for(const x of [-.031,-.018])b.box(black,x,y,z+.01,.005,.027,.002,0,0,-.34)
  b.box(orange,.066,y-.01,z-.002,.014,.041,.009,.05,0,.07)
}

function helmet(b,medic) {
  const paint=medic?0xd5dcd9:0x525c60
  // The rim drops over the nape and sweeps up above the earpieces.
  const shell=[
    [.024,.132,.157],[.031,.146,.171],[.071,.151,.173],[.106,.145,.162],
    [.141,.127,.141],[.17,.091,.109],[.184,.05,.063],[.189,.001,.001]
  ]
  function point(a,j,out=0){
    const [y,x,z]=shell[j]
    const rise=.051*pow(abs(sin(a)),4)+.066*max(0,-cos(a))-.029*max(0,cos(a))
    return [(x+out)*sin(a),y+rise*max(0,1-j/3),(z+out)*cos(a)+.002]
  }
  surface(b,b.camo(paint),32,shell.length-1,(u,v,j)=>point(u*tau,j))
  surface(b,rubber,32,1,(u,v,j)=>point(u*tau,j,.002))
  surface(b,graphite,32,1,(u,v,j)=>{
    const [x,y,z]=point(u*tau,1,.002)
    return [x,y+.009*j,z]
  })
  for(const s of [-1,1]){
    // Raised aramid loop panel on each side of the crown.
    surface(b,medic?0xb7c2c3:0x384043,7,4,(u,v,j)=>{
      const a=s*(.55+u*1.62)
      const [x,y,z]=point(a,j+2,.002)
      return [x,y+.002,z]
    },s<0)
    b.box(b.metal(rubber),s*.142,.086,.009,.016,.031,.14,.075)
    for(let j=0;j<6;j++) b.box(b.metal(0x687372),s*.152,.086,-.044+.018*j,.009,.02,.011,.075)
    b.cord(black,[[s*.122,.101,-.068],[s*.092,.143,-.092],
      [s*.06,.18,-.053],[s*.034,.188,.05],[s*.046,.151,.123],
      [s*.071,.103,.146],[s*.066,.068,.178]],.004,15,5)
    b.box(b.metal(rubber),s*.073,.048,.156,.021,.061,.036,0,s*.37)
    b.box(strap,s*.073,.058,.171,.016,.02,.019,0,s*.37)
  }
  // Mount at the brow, low profile beacon and counterweight.
  b.pad(b.metal(graphite),0,.129,-.152,.094,.087,.033,.52)
  b.box(b.metal(black),0,.135,-.169,.052,.055,.023,.52)
  b.box(b.metal(steel),0,.132,-.183,.029,.017,.008,.52)
  for(const s of [-1,1])for(const k of [-1,1]){
    b.tube(rubber,s*.035,.138+.021*k,-.164+.012*k,.006,.011,PI/2+.52)
    b.tube(b.metal(steel),s*.035,.141+.021*k,-.169+.012*k,.003,.003,PI/2+.52)
  }
  // A nape cradle keeps the shell clear of the jacket collar.
  for(const s of [-1,1]){
    b.cord(0x323b3c,[[s*.106,.008,.069],[s*.078,-.05,.107],
      [s*.044,-.073,.117]],.012,6,5)
    b.box(steel,s*.075,-.053,.11,.026,.015,.011,0,s*.48,-s*.26)
    b.cord(black,[[s*.047,-.049,.125],[s*.038,-.025,.134],[s*.033,.015,.15]],.005,6,5)
  }
  b.pad(0x3e4748,0,-.055,.126,.109,.046,.028)
  b.tube(black,0,-.055,.142,.025,.019,PI/2)
  b.tube(b.metal(strap),0,-.055,.151,.016,.007,PI/2)
  b.box(steel,0,-.055,.156,.017,.004,.003)
  b.pad(rubber,0,.184,.012,.069,.029,.083)
  b.box(orange,0,.199,.031,.037,.004,.018)
  b.pad(b.metal(rubber),0,.046,.173,.154,.077,.051,-.04)
  b.box(strap,0,.081,.18,.115,.009,.024)
  rearPatch(b,.046,.199)
  if(medic){
    // Follow the rear slope of the shell with a high-contrast rescue patch.
    b.box(0xe0e8e7,0,.124,.154,.09,.081,.01,-.52)
    b.box(orange,0,.128,.162,.064,.021,.004,-.52)
    b.box(orange,0,.128,.162,.021,.064,.004,-.52)
    for(const s of [-1,1]){
      b.box(orange,s*.14,.128,.004,.007,.022,.068,0,0,s*.52)
      b.box(orange,s*.14,.128,.004,.007,.061,.022,0,0,s*.52)
    }
  }else{
    for (const s of [-1,1]) b.box(0x758080,s*.02,.124,.162,.013,.056,.006,-.52,0,-.16)
  }
}

function hood(b) {
  // The same curved profile shapes the cowl and the overlapping camouflage
  // strips. The crown wraps around the brow and the lower hem opens over the face.
  const profile=[
    [-.12,.179,.18,.022,2.1],[-.093,.17,.181,.021,2.11],
    [-.033,.163,.18,.019,2.03],[.036,.16,.177,.016,2.04],
    [.071,.158,.177,.009,2.23],[.095,.158,.183,.002,PI],
    [.123,.146,.17,.005,PI],[.161,.116,.141,.011,PI],
    [.185,.079,.097,.017,PI],[.195,.044,.055,.02,PI],[.2,.0001,.0001,.02,PI]
  ]
  function at(a,h,out=0){
    const j=min(floor(h),profile.length-2), f=h-j
    const mix=i=>profile[j][i]*(1-f)+profile[j+1][i]*f
    const fold=sin(a*12+.46*h)+.47*sin(a*23-.43*h)
    const r=out+.008*fold*min(1,(10-h)*.33)
    return [(mix(1)+r)*sin(a),mix(0)+.003*sin(a*9+h),mix(3)+(mix(2)+r)*cos(a)]
  }
  surface(b,b.camo(0x778584),48,10,(u,v,j)=>at((u*2-1)*profile[j][4],j))
  const tones=[0x9aa5a4,0x656f70,0x526060,0x7f8e90,0xaab6b5,0x454f52]
  for(let j=0;j<4;j++){
    const amount=[39,47,53,37][j]
    for(let i=0;i<amount;i++){
      const a=(2*(i+b.random())/amount-1)*(j===3?PI:2)
      const start=2.05+j*2.21+b.random()*1.34
      const end=max(.02,start-1.85-b.random()*2.3,j===3&&abs(a)>2?5:0)
      const w=.027+b.random()*.078, sway=.17*b.random()-.085
      const depth=b.random()*.012+.007, twist=b.random()*tau
      const tip=b.random()*.023
      const shade=tones[floor(b.random()*tones.length)]
      surface(b,b.camo(shade),1,6,(u,v)=>{
        const angle=a+sway*(1-v)+(u-.5)*w*(.57+.43*sin(v*PI))+.019*sin(twist+7*v)
        const h=end+(start-end)*v+.26*(u-.5)*(1-v)
        const p=at(angle,max(0,h),depth*(1-v*v)+.005*sin(6*v+twist+2*u)-.003*v)
        p[1]-=tip*(1-v)*(1-u*.64)
        return p
      })
    }
  }
  // Radio ID fixed over the folds, with side straps running into the hood.
  b.pad(0x414b4a,0,.039,.197,.148,.062,.042)
  rearPatch(b,.039,.218)
  for (const s of [-1,1]) b.box(strap,s*.079,.038,.187,.022,.036,.043,0,s*.4)
}

export function buildHead(b,role) {
  face(b,role)
  headset(b,role)
  if(role===0)hood(b)
  else helmet(b,role===2)
}
