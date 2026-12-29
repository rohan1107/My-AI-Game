import { $,options,powers } from './common.js'
import { WEAPONS } from './sim.js'
import './game.css'

export function controls(player,pause){
  const view=$('view'),abort=new AbortController(),keys=new Set()
  const mobile=matchMedia('(pointer:coarse)').matches
  const bind=(el,type,fn)=>el.addEventListener(type,fn,{signal:abort.signal})
  let yaw=player.yaw,pitch=player.pitch,locked=false,crouch=false,active=false
  let fire=false,aim=false,weapon,ability=false,reload=false,tap=false
  let forward=0,right=0,stick,swipe,lastX=0,lastY=0,gamepad
  function clear(){
    keys.clear()
    fire=aim=crouch=ability=reload=tap=false
    stick=swipe=weapon=undefined
    forward=right=0
    if(gamepad){
      gamepad.querySelector('.knob').style.transform=''
      gamepad.querySelectorAll('.on').forEach(b=>b.classList.remove('on'))
    }
  }
  function cycle(step=1){
    const n=WEAPONS[player.role].length
    weapon=((weapon??player.weapon)+n+step)%n
  }
  function turn(dx,dy){
    const zoomScale=player.role===0 && player.weapon===0 ? .37 : .64
    const speed=.00235*options.sensitivity*(aim ? zoomScale*options.aimSensitivity : 1)
    yaw+=dx*speed
    pitch=Math.min(1.26,Math.max(-1.28,pitch-dy*speed))
  }
  const lock=()=>{
    if(!mobile&&!document.pointerLockElement&&active){
      try{view.requestPointerLock?.()?.catch(()=>{})}catch{ /* Drag to look if unavailable. */ }
    }
  }
  bind(document,'pointerlockchange',()=>{
    const had=locked
    locked=document.pointerLockElement===view
    if(active&&had&&!locked)pause()
  })
  bind(window,'keydown',e=>{
    if(!active||e.altKey||e.ctrlKey||e.metaKey)return
    if(e.code==='Escape'){e.preventDefault();pause();return}
    if(e.code==='Tab'||e.code.startsWith('Arrow'))e.preventDefault()
    keys.add(e.code)
    if(e.repeat)return
    if(e.code==='KeyC')crouch=!crouch
    if(e.code==='KeyR')reload=true
    if(e.code==='KeyQ')ability=true
    if(/^Digit[123]$/.test(e.code))weapon=+e.code.slice(-1)-1
  })
  bind(window,'keyup',e=>keys.delete(e.code))
  bind(window,'blur',()=>{clear();if(active)pause()})
  bind(view,'wheel',e=>{if(active)cycle(Math.sign(e.deltaY))})
  bind(view,'contextmenu',e=>e.preventDefault())
  bind(view,'mousedown',e=>{
    if(!active||mobile)return
    lock()
    if(e.button===0)fire=tap=true
    if(e.button===2)aim=true
  })
  bind(window,'mouseup',e=>{if(e.button===0)fire=false;if(e.button===2)aim=false})
  bind(document,'mousemove',e=>{
    if(active&&!mobile&&(locked||e.buttons||e.target===view))turn(e.movementX,e.movementY)
  })

  if(mobile){
    gamepad=document.createElement('div')
    gamepad.id='touch'
    $('game').appendChild(gamepad)
    gamepad.innerHTML=`<button id="menuKey" aria-label="Pause">II</button>
     <div id="stick"><div class="knob"></div></div>
     <div class="touchset"><button id="aimKey">Aim</button><button id="shootKey">Fire</button>
       <button id="healKey">Aid</button><button id="powerKey">${powers[player.role]}</button>
       <button id="swapKey">Swap</button><button id="reloadKey">Reload</button><button id="duckKey">Crouch</button></div>`
    bind(gamepad,'contextmenu',e=>e.preventDefault())
    bind(view,'pointerdown',e=>{
      if(swipe!=null||!active)return
      view.setPointerCapture(swipe=e.pointerId)
      lastX=e.clientX;lastY=e.clientY
    })
    bind(view,'pointermove',e=>{
      if(swipe!==e.pointerId)return
      turn(2.1*(e.clientX-lastX),2.1*(e.clientY-lastY))
      lastX=e.clientX;lastY=e.clientY
    })
    bind(view,'lostpointercapture',()=>{swipe=undefined})
    const pad=$('stick'),knob=pad.firstChild
    function joystick(e){
      if(stick!==e.pointerId)return
      const r=pad.getBoundingClientRect()
      const x=e.clientX-r.x-r.width/2,y=e.clientY-r.y-r.height/2
      const scale=Math.max(Math.hypot(x,y),r.width*.37)
      right=x/scale;forward=-y/scale
      knob.style.transform='translate('+(right*r.width*.32)+'px,'+(-forward*r.width*.32)+'px)'
    }
    bind(pad,'pointerdown',e=>{pad.setPointerCapture(stick=e.pointerId);joystick(e)})
    bind(pad,'pointermove',joystick)
    bind(pad,'lostpointercapture',()=>{forward=right=0;stick=undefined;knob.style.transform=''})
    // Finish the tap before opening a modal so the same click cannot dismiss it.
    bind($('menuKey'),'click',pause)
    for(const b of gamepad.querySelectorAll('button')){
      if(b.id==='menuKey')continue
      bind(b,'pointerdown',e=>{
        b.setPointerCapture(e.pointerId)
        if(b.id==='aimKey')b.classList.toggle('on',aim=!aim)
        if(b.id==='shootKey')fire=tap=true
        if(b.id==='powerKey')ability=true
        if(b.id==='healKey')keys.add('KeyF')
        if(b.id==='reloadKey')reload=true
        if(b.id==='duckKey')b.classList.toggle('on',crouch=!crouch)
        if(b.id==='swapKey')cycle()
      })
      bind(b,'lostpointercapture',()=>{
        if(b.id==='shootKey')fire=false
        if(b.id==='healKey')keys.delete('KeyF')
      })
    }
  }
  const key=k=>Number(keys.has(k))
  return {
    get scoreboard(){return keys.has('Tab')},
    read(p,dt){
      player=p
      if(!active)return {yaw,pitch}
      const d=dt*795
      turn(d*(key('ArrowRight')-key('ArrowLeft')),d*(key('ArrowDown')-key('ArrowUp')))
      return {yaw,pitch,aim,fire:fire||tap,ability,weapon,reload,crouch,interact:!!key('KeyF'),
        forward:forward+key('KeyW')-key('KeyS'),right:right+key('KeyD')-key('KeyA'),
        sprint:!!(key('ShiftLeft')||key('ShiftRight')||Math.hypot(forward,right)>.97)}
    },
    consume(){ability=reload=tap=false;weapon=undefined},
    respawn(p){clear();yaw=p.yaw;pitch=p.pitch},
    resume(){active=true;view.focus();lock()},
    suspend(){active=false;clear();if(document.pointerLockElement)document.exitPointerLock()},
    destroy(){abort.abort();gamepad?.remove();this.suspend()}
  }
}
