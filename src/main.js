import './style.css'
import {createIcons, ScanEye, Flag, Cross, ChevronsUp, ChevronsRight, Users, Volume2, VolumeX, Keyboard, MapPin, Maximize, Minimize, Drone, ShieldPlus, Crosshair, X, Copy, ArrowLeft} from 'lucide'
import {$,names,teams,colors,options,persist} from './common.js'
import {createMatch} from './sim.js'
import {sound} from './sound.js'

const icons = () => createIcons({icons:{ScanEye,Flag,Cross,ChevronsUp,ChevronsRight,Users,Volume2,VolumeX,Keyboard,MapPin,Maximize,Minimize,Drone,ShieldPlus,Crosshair,X,Copy,ArrowLeft}})
const modal = $('modal'), dialog = $('dialog')
let role = 0, room, lobby, session, busy = false, connecting = 0
let roomStatus = '', noticeTimer

function notice(text) {
  clearTimeout(noticeTimer)
  $('notice').textContent = text
  $('notice').hidden = false
  noticeTimer = setTimeout(()=> $('notice').hidden = true,4400)
}
function choose(i) {
  role = i
  for (const [n,b] of [...$('roles').children].entries()) b.setAttribute('aria-pressed', i === n)
  $('ability').innerHTML = [
    '<i data-lucide="drone"></i>Deploy a drone to reveal nearby enemies.',
    '<i data-lucide="crosshair"></i>Carry a third weapon and steady your aim.',
    '<i data-lucide="shield-plus"></i>Heal your squad and revive teammates faster.'
  ][i]
  icons()
}
function updateTools() {
  sound.setVolume(options.muted ? 0 : options.volume)
  $('sound').innerHTML = '<i data-lucide="'+(options.muted || !options.volume ? 'volume-x':'volume-2')+'"></i>'
  $('sound').setAttribute('aria-pressed', String(!options.muted && options.volume>0))
  $('full').innerHTML = document.fullscreenElement ? '<i data-lucide="minimize"></i>' : '<i data-lucide="maximize"></i>'
  icons()
}
function disconnect() {
  ++connecting
  room?.close()
  lobby = room = null
  roomStatus = ''
}
function dismiss() {
  if (busy) return
  if (session) {
    if (session.finished) return leave()
    if (modal.dataset.page !== 'pause') return pauseMenu()
    modal.close()
    session.resume()
  } else {
    disconnect()
    modal.close()
  }
}
function panel(title, html, page='', close=true) {
  modal.dataset.page = page
  dialog.innerHTML = (close ? '<button id="close" class="close icon" aria-label="Close"><i data-lucide="x"></i></button>':'')+
     '<h3>'+title+'</h3>'+html
  if(close) $('close').onclick = dismiss
  icons()
  if (!modal.open) modal.showModal()
  modal.scrollTop = 0
}
modal.addEventListener('cancel',e=>{e.preventDefault(); dismiss()})
modal.onclick = e => {if(e.target===modal) dismiss()}

function controls() {
  const list = [
    ['Move','W A S D'],['Sprint · Crouch','Shift / C'],['Look','Mouse'],['Fire · Aim','Left / Right click'],
    ['Class ability','Q'],['Heal or revive in reach','Hold F'],['Change weapon','1 2 3 / Wheel'],['Reload','R'],['Scoreboard','Tab'],['Menu','Esc']
  ]
  panel('Controls', '<h2>Keyboard & mouse</h2>'+list.map(([a,b])=>'<div class="row">'+a+'<kbd>'+b+'</kbd></div>').join('')+
    '<p>On touchscreens, drag the left pad to move and the right side to look. Push the pad to its edge to sprint. Hold the fire or aid buttons to use them.</p>')
}
function manual(){
  panel('Field manual',`
    <h2>Kestrel Ridge</h2>
    <p>Deploy for a solo match with eight bots, or create a private multiplayer room. Viper, Talon and Lynx start on separate ridges. Each squad has one of each class.</p>
    <h2>Capture the flag</h2>
    <p>Enter the marked circle at the relay. Keep rivals out for <strong>3 seconds</strong> to capture it. The clock runs even when you leave or the zone is contested. A steal resets the clock. Hold for <strong>60 continuous seconds</strong> to win.</p>
    <h2>Class abilities · Q</h2>
    <p><strong>Recon</strong> • S-9 DMR and a drone that marks enemies within 65 m for 10 seconds.</p>
    <p><strong>Assault</strong> • AR-36, an extra MG-58 and tighter handling. Focus improves accuracy and halves reload time for 8 seconds.</p>
    <p><strong>Medic</strong> • K-5 SMG, four kits, faster treatment and revives. Trauma pulse restores 65 HP to allies within 14 m.</p>
    <p>Hold <kbd>F</kbd> within 3.5 m of a hurt teammate to treat them, or use a kit on yourself. Revives are free. After 10 seconds downed, you redeploy in 5.</p>
    <button class="secondary" id="keys">View controls</button>`)
  $('keys').onclick = controls
}
function settings(){
  panel('Settings',`
    <h2>Audio & controls</h2>
    <div class="row slider">
      <label for="vol">Sound effects</label>
      <input id="vol" type="range" min="0" max="100" step="5">
      <output for="vol"></output>
    </div>
    <div class="row slider">
      <label for="sens">Look speed</label>
      <input id="sens" type="range" min="25" max="250" step="5">
      <output for="sens"></output>
    </div>
    <div class="row slider">
      <label for="aimSens">Aim sensitivity</label>
      <input id="aimSens" type="range" min="10" max="200" step="5" aria-describedby="aimHint">
      <output for="aimSens"></output>
    </div>
    <p id="aimHint">Lower this for finer control when aiming down sights. 100% keeps each weapon’s usual aim speed.</p>
    <h2>Graphics</h2>
    <label class="row">Quality<select id="detail"><option>Auto</option><option>Performance</option><option>High</option></select></label>
    <label class="row">Motion blur<input id="blur" type="checkbox"></label>
    <p>Auto adjusts render resolution to your frame rate. Performance reduces shadow and post-processing costs.</p>
    <button class="secondary" id="save">Done</button>`)
  $('detail').value=options.detail
  $('blur').checked=options.blur
  function bindPercent(id,key){
    const slider=$(id), readout=slider.nextElementSibling
    slider.value=Math.round(100*(key==='volume' && options.muted ? 0 : options[key]))
    function display(){
      readout.value=slider.value+'%'
      slider.setAttribute('aria-valuetext',readout.value)
    }
    display()
    slider.oninput=()=>{
      options[key]=slider.valueAsNumber/100
      if(key==='volume'){options.muted=false;updateTools()}
      display()
      persist()
    }
  }
  bindPercent('vol','volume')
  bindPercent('sens','sensitivity')
  bindPercent('aimSens','aimSensitivity')
  $('blur').onchange=e=>{options.blur=e.target.checked;persist()}
  $('detail').onchange=e=>{options.detail=e.target.value;persist()}
  $('save').onclick=dismiss
}
function online(message=''){
  disconnect()
  panel('Multiplayer',`
    <h2>Private match</h2>
    <p>Invite up to eight friends. Everyone picks a squad and class. Bots fill the remaining slots.</p>
    <button id="host" class="primary">Create room</button>
    <h2>Join a room</h2>
    <form id="join"><input aria-label="Room code" type="text" maxlength="6" minlength="6" pattern="[a-zA-Z0-9]{6}" autocomplete="off" required placeholder="CODE">
    <button class="secondary">Join</button></form>
    <p class="status" id="status"></p>
    <p>Peer-to-peer play works best on a stable connection. The host must stay in the match.</p>`)
  $('status').textContent=message
  $('host').onclick=()=>connect('')
  $('join').onsubmit=e=>{e.preventDefault();connect(e.target.elements[0].value.trim().toUpperCase())}
}
async function connect(code){
  const token=++connecting
  panel(code?'Joining room':'Opening room','<p>Connecting to the squad…</p>')
  try{
    const {openRoom}=await import('./room.js')
    if(token!==connecting) return
    room=openRoom({code,slot:role,
      onLobby(data){if(token===connecting && !session && !busy){lobby=data;showRoom()}},
      onStart(state){if(token===connecting) deploy(state,lobby.slot)},
      onInput(id,input){session?.remoteInput(id,input)},
      onState(state){session?.snapshot(state)},
      onError(message){if(token===connecting&&!session?.finished){leave();online(message)}},
      onStatus(message){roomStatus=message;if($('status')) $('status').textContent=message}
    })
  } catch(e) {console.error(e);online('Could not open the room. Check your connection and retry.')}
}
function showRoom(){
  const {code,host,slot,occupied,localOnly}=lobby
  panel('Squad lobby',`
    <div class="invite">${code}<button id="copy" class="icon" aria-label="Copy code"><i data-lucide="copy"></i></button></div>
    <p>${occupied.length} / 9 players · ${localOnly?'Local tabs only':'Invite by code'} · Bots fill empty slots</p>
    ${teams.map((team,i)=>'<h2 style="color:'+colors[i]+'">'+team+'</h2><div class="slots">'+
      names.map((name,j)=>{
        const id=i*3+j, mine=id===slot, taken=occupied.includes(id)
        return '<button data-id="'+id+'" aria-pressed="'+mine+'" '+(taken&&!mine?'disabled':'')+'>'+name+(mine?' • You':taken?' • In':'')+'</button>'
      }).join('')+'</div>').join('')}
    <p class="status" id="status"></p>
    ${host?'<button id="launch" class="primary">Start match</button>':'<p>Waiting for the host to start…</p>'}
    <button id="exit" class="secondary">Leave room</button>`)
  $('status').textContent=roomStatus
  $('copy').onclick=async()=>{try{await navigator.clipboard.writeText(code);$('status').textContent='Room code copied.'}catch{$('status').textContent='Share this code with your squad — '+code}}
  for(const b of dialog.querySelectorAll('[data-id]')) b.onclick=()=>room.select(+b.dataset.id)
  if(host) $('launch').onclick=()=>room.start(createMatch(Date.now()))
  $('exit').onclick=()=>online()
}
function pauseMenu(){
  panel(session.online?'Match in progress':'Paused',`
    <p>${session.online?'Your squad is still fighting.':'Kestrel Ridge · Capture the flag'}</p>
    <button class="primary" id="resume">Resume</button>
    <button class="secondary" id="pauseKeys">Controls</button>
    <button class="secondary" id="pauseSettings">Settings</button>
    <button class="secondary" id="exit">${lobby?.host?'End match for all':'Leave match'}</button>`,'pause')
  $('resume').onclick=dismiss
  $('pauseKeys').onclick=controls
  $('pauseSettings').onclick=settings
  $('exit').onclick=leave
}
function end(state,id){
  const me=state.players[id]
  panel(state.winner===me.team?'Victory':'Defeat',`
    <h2>${teams[state.winner]} held the flag</h2>
    <p>60 seconds of control. Match time ${Math.floor(state.time/60)}m ${Math.floor(state.time%60)}s.</p>
    <div class="row">${teams[me.team]} · ${names[me.role]}<strong>${me.kills} downs / ${me.deaths} deaths</strong></div>
    ${teams.map((t,i)=>'<div class="row" style="color:'+colors[i]+'">'+t+'<span>'+state.players.filter(p=>p.team===i).reduce((s,p)=>s+p.kills,0)+' downs</span></div>').join('')}
    <button id="exit" class="primary">Return to base</button>`,'results',false)
  $('exit').onclick=leave
}
function leave(){
  session?.destroy()
  session=null
  sound.stop()
  disconnect()
  busy=false
  $('game').hidden=true
  $('menu').hidden=false
  modal.close()
  if(document.pointerLockElement)document.exitPointerLock()
}
async function deploy(state,slot){
  if(busy||session) return
  const token=connecting
  busy=true
  sound.unlock()
  sound.ui('deploy')
  panel('Deploying','<h2>Kestrel Ridge</h2><p>Preparing the summit…</p>','loading',false)
  try{
    const {startGame}=await import('./game.js')
    if(token!==connecting)return
    $('game').hidden=false
    session=startGame({state,slot,room,lobby,pauseMenu,end,leave})
    busy=false
    $('menu').hidden=true
    modal.close()
    session.resume()
  } catch(e){
    console.error(e)
    leave()
    notice('Could not load the map. Enable WebGL 2 and hardware acceleration, then reload.')
  }
}

document.addEventListener('pointerdown',()=>sound.unlock(),{once:true})
document.addEventListener('pointerover',e=>{if(e.target.matches('button'))sound.ui('hover')})
document.addEventListener('click',e=>{if(e.target.closest('button')){sound.unlock();sound.ui('click')}},true)
for(const [n,b] of [...$('roles').children].entries())b.onclick=()=>choose(n)
for(const b of document.querySelectorAll('[data-page]')) b.onclick={manual,controls,settings}[b.dataset.page]
$('play').onclick=()=>$('deploy').focus()
$('deploy').onclick=()=>deploy(createMatch(Date.now()),role)
$('online').onclick=()=>online()
$('sound').onclick=()=>{options.muted=!options.muted;if(!options.volume){options.volume=.55;options.muted=false}persist();updateTools()}
$('full').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{notice('Fullscreen is unavailable in this browser.')}}
document.addEventListener('fullscreenchange',updateTools)
document.addEventListener('keydown',e=>{
  if(session || modal.open || e.repeat || e.altKey || e.ctrlKey || e.metaKey)return
  if(['1','2','3'].includes(e.key)) choose(+e.key-1)
  if(e.key==='Enter' && document.activeElement===document.body) $('deploy').click()
})
updateTools()
choose(0)

// Wind drift across the menu. Idle entirely during a match.
const ctx=$('snow').getContext('2d')
const flakes=Array.from({length:105},()=>[Math.random(),Math.random(),.2+Math.random()])
let previous=0
function drift(t){
  requestAnimationFrame(drift)
  if(session||t-previous<33||matchMedia('(prefers-reduced-motion: reduce)').matches)return
  previous=t
  const w=$('snow').clientWidth,h=$('snow').clientHeight
  if(ctx.canvas.width!==w||ctx.canvas.height!==h){ctx.canvas.width=w;ctx.canvas.height=h}
  ctx.clearRect(0,0,w,h)
  for(const [x,y,z] of flakes){
    ctx.fillStyle='rgba(225,239,255,'+(.48*z)+')'
    ctx.beginPath();ctx.ellipse((x+t*.000027*z)%1*w,(y+t*.000044*z)%1*h,z*.8,z*1.65,-.86,0,7);ctx.fill()
  }
}
requestAnimationFrame(drift)
