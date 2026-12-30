import { BufferGeometry, Float32BufferAttribute } from 'three'

const { sin, cos, abs, PI, pow, floor, min, max } = Math
const tau = PI*2
const black = 0x191f22, rubber = 0x272f31, graphite = 0x424d50
const strap = 0x535445, steel = 0x828d89, orange = 0xff6922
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
  const skin = color=>({kind:5,color})
  const flesh=skin([0xb88060,0x986045,0xcf9170][role])
  const lip=skin([0x925543,0x824736,0xaa6554][role])
  const shadow=skin(0x492d23), hair=skin([0x50382d,0x28201c,0x513222][role])
  // Cheekbones, temples, jaw angle and chin. The back of the skull rounds
  // off more quickly than the face, which slopes forward at the mouth.
  const profile=[
    [-.134,.018,.022,-.088],[-.129,.045,.045,-.073],[-.119,.068,.069,-.056],
    [-.101,.084,.082,-.039],[-.079,.094,.102,-.026],[-.069,.096,.11,-.018],
    [-.055,.099,.114,-.012],[-.038,.101,.12,-.007],[-.011,.107,.129,-.002],
    [.006,.108,.134],[.021,.105,.131],[.043,.105,.134],[.061,.111,.139],
    [.085,.113,.138],[.119,.103,.121],[.153,.058,.073]
  ]
  const faceAt=(a,i)=>{
    const [height,w,d,z=0]=profile[i], c=cos(a), s=sin(a)
    const jaw=max(0,-height*8), cheek=max(0,1-abs(height+.006)*22)
    return [w*signedPow(s,.89),height+jaw*jaw*(1+c)*.032,
      z+d*signedPow(c,c>0?1:.76)-.007*cheek*pow(sin(a*2),2)]
  }
  const start=b.kinds.length
  surface(b,flesh,42,profile.length-1,(u,v,i)=>faceAt(u*tau,i))
  // Deepen tone under the helmet, glasses, stubble and jaw. Give the
  // exposed cheekbones more warmth to break up the flat skin colour.
  for(let i=start;i<b.kinds.length;i++){
    const x=abs(b.positions[3*i]),y=b.positions[3*i+1]
    const blush=Math.exp(-(((x-.069)/.035)**2+(y/.027)**2))
    const occ=.96-.37*Math.exp(-((y-.033)**2)/.0018)-.24*max(0,min(1,(-y-.043)*23))
    b.colors[3*i]*=occ+.085*blush
    b.colors[3*i+1]*=occ-.08*blush
    b.colors[3*i+2]*=occ-.08*blush
  }
  // The bridge rolls into a flattened tip. Recessed nostrils sit under
  // separate alar wings, just below the nose pads of the glasses.
  const bridge=[[-.038,.008,.127],[-.034,.02,.146],[-.028,.024,.158],
    [-.021,.022,.165],[-.014,.018,.162],[.003,.016,.15],[.036,.015,.135]]
  surface(b,flesh,14,bridge.length-1,(u,v,i)=>{
    const [y,w,d]=bridge[i], x=2*u-1
    return [x*w,y+.004*x*x,-d+(d-.121)*x*x]
  },true)
  for(const s of [-1,1]){
    b.oval(flesh,.017*s,-.027,-.14,.022,.015,.024)
    b.oval(shadow,.013*s,-.032,-.149,.011,.004,.009,0,0,-.27*s)
    b.oval(lip,.013*s,-.061,-.127,.034,.009,.009,0,0,.12*s)
    b.cord(shadow,[[0,-.066,-.132],[.014*s,-.066,-.131],[.03*s,-.068,-.124]],.0019,5)
    b.cord(strap,[[.115*s,.022,-.029],[.106*s,-.016,-.05],[.092*s,-.049,-.068],
      [.075*s,-.09,-.093],[.024*s,-.135,-.094]],.009,10)
  }
  b.oval(lip,0,-.072,-.127,.045,.011,.012)
  // An uneven beard line follows the same skin surface.
  if(role===1){
    const beard=(a,v)=>{
      const edge=min(7.7,4+abs(a)*2.45-.65*sin(4*abs(a)))+b.random()*.34
      const h=v*edge, i=floor(h)
      const p=faceAt(PI+a,i),q=faceAt(PI+a,i+1)
      const length=.008*(1-v*.82)+b.random()*.0025
      return [p[0]+(q[0]-p[0])*(h-i)-sin(a)*length,
        p[1]+(q[1]-p[1])*(h-i)-length-.006*max(0,1-abs(a)*3),
        p[2]+(q[2]-p[2])*(h-i)-cos(a)*length]
    }
    surface(b,hair,56,9,(u,v)=>beard((2*u-1)*1.73,v))
    for(const s of [-1,1]){
      b.oval(hair,s*.022,-.051,-.129,.053,.017,.014,0,s*-.28,-s*.28)
      b.cord(hair,[[s*.034,-.051,-.124],[s*.046,-.066,-.12],[s*.055,-.085,-.111]],.006,5)
    }
  }
  surface(b,hair,32,6,(u,v,i)=> {
    const a=(2*u-1)*1.58, p=faceAt(a,5+i)
    return [p[0]*1.036,p[1]+abs(a)*.02+(i===0?b.random()*.006:0),p[2]*1.031]
  })
  // Two individual swept polycarbonate lenses, with a slim frame,
  // nose bridge, and temple arms disappearing beneath the ear cups.
  const tint=[0x5c391e,0x1e2527,0x374643][role]
  for(const s of [-1,1]){
    const lens=(c,size,out)=>{
      surface(b,c,22,4,(u,v)=>{
        const a=u*tau, scale=(1-v)*size
        const x=.053+scale*.046*signedPow(sin(a),.76)
        const y=.031+scale*.028*signedPow(cos(a),.79)+.085*(x-.05)
        return [s*x,y,-.154+.063*pow(x/.108,2.4)-out-.003*v]
      },s<0)
    }
    lens(black,1.08,.001)
    lens(b.glass(tint),.92,.004)
    b.cord(black,[[0,.048,-.154],[s*.065,.061,-.142],[s*.096,.052,-.11],
      [s*.114,.036,-.072],[s*.115,.028,.012]],.0055,9)
    b.cord(steel,[[s*.098,.047,-.108],[s*.106,.041,-.095],[s*.111,.036,-.083]],.002,4)
  }
  b.cord(black,[[-.016,.025,-.153],[0,.03,-.155],[.016,.025,-.153]],.004,5)
}

function faceWrap(b){
  // The scout's knit gaiter is pulled over the bridge and gathered in
  // diagonal folds under the chin. Keep the boom mic outside the fabric.
  const rows=[
    [-.196,.109,.105],[-.18,.123,.119],[-.162,.114,.123],[-.152,.113,.133],
    [-.143,.102,.126],[-.134,.105,.134],[-.12,.101,.143],[-.108,.106,.146],
    [-.098,.104,.141],[-.087,.109,.148],[-.069,.11,.148],[-.051,.111,.149],
    [-.033,.114,.149],[-.021,.112,.146],[-.015,.113,.146]
  ]
  function point(u,i,out=0){
    const [y,w,d]=rows[i], a=(u-.5)*3.82, c=cos(a)
    const bridge=pow(max(0,c),20)*max(0,(i-9)/5)
    const pleat=sin(a*3+i*.53)*.009+sin(a*5-i*.6)*.006
    const fold=min(1,(14-i)*.25)*pleat
    return [(w+out)*sin(a), y+fold+.028*bridge+.017*a*a/4,
      -(d+out+fold*.39)*signedPow(c,.81)-.031*bridge]
  }
  surface(b,0x2c302f,38,14,(u,v,i)=>point(u,i),true)
  surface(b,0x444842,38,1,(u,v,i)=>point(u,i+13,.002),true)
  for(const s of [-1,1]){
    b.cord(0x4e514a,[[s*.012,.005,-.174],[s*.038,-.023,-.154],
      [s*.072,-.073,-.126],[s*.08,-.124,-.111],[s*.081,-.16,-.096]],.0022,13)
  }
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
  const paint=medic?0xb9c0b8:0x74776d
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
    surface(b,medic?0x878c7e:0x44493e,7,4,(u,v,j)=>{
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
    // Retention elastic follows the shell around the rails, with the
    // ends tucked under the hook-and-loop strip at the counterweight.
    for(const y of [.067,.098]){
      b.cord(strap,[[s*.06,y,.17],[s*.091,y+.01,.141],
        [s*.127,y+.013,.094],[s*.142,y+.016,.052]],.004,9)
    }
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
  b.loft(strap,[[.005,.061,.016,0,.17],[.012,.078,.023,0,.171],
    [.062,.079,.025,0,.172],[.082,.071,.02,0,.168]],14,.49,.002)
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
    [-.18,.208,.214,.028,2.1],[-.112,.176,.191,.025,2.11],
    [-.033,.163,.18,.019,2.03],[.036,.16,.177,.016,2.04],
    [.071,.158,.177,.009,2.23],[.095,.158,.183,.002,PI],
    [.123,.146,.17,.005,PI],[.161,.116,.141,.011,PI],
    [.185,.079,.097,.017,PI],[.195,.044,.055,.02,PI],[.2,.0001,.0001,.02,PI]
  ]
  function at(a,h,out=0){
    const j=min(floor(h),profile.length-2), f=h-j
    const mix=i=>profile[j][i]*(1-f)+profile[j+1][i]*f
    const fold=sin(a*12+.46*h)+.47*sin(a*23-.43*h)
    const r=out+.009*fold*min(1,(10-h)*.33)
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
      const w=.038+b.random()*.108, sway=.21*b.random()-.105
      const depth=b.random()*.025+.009, twist=b.random()*tau
      const tip=b.random()*(j===0?.056:.032)
      const shade=tones[floor(b.random()*tones.length)]
      surface(b,b.camo(shade),1,6,(u,v)=>{
        const angle=a+sway*(1-v)+(u-.5)*w*(.53+.47*sin(v*PI))+.041*sin(twist+7*v)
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
  if(role===0)faceWrap(b)
  headset(b,role)
  if(role===0)hood(b)
  else helmet(b,role===2)
}
