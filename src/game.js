import { controls } from './input.js'
import { renderer } from './render.js'
import { step } from './sim.js'
import { createHUD } from './hud.js'
import { sound } from './sound.js'
import { $ } from './common.js'

export function startGame({state,slot,room,lobby,pauseMenu,end}){
  const graphics=renderer(),hud=createHUD($('hud'))
  const guest=room&&!lobby.host
  const inputs={},arrived={}
  for(const id of lobby?.occupied??[])if(state.callsigns[id])inputs[id]={}
  const keys=controls(state.players[slot],pause)
  let paused=true,finished=false,first=true,destroyed=false
  let lastEvent=0,wasDead=false,damage=0,hit=0,attacker=null,zoom=0
  let lastTick=performance.now(),lastDraw=lastTick,lastSent=0,frame
  let input=keys.read(state.players[slot],0)
  function pause(){
    if(paused||finished||destroyed)return
    paused=true
    keys.suspend()
    sound.stop()
    pauseMenu()
  }
  function resume(){
    paused=false
    lastTick=lastDraw=performance.now()
    keys.resume()
  }
  // A separate simulation clock keeps network input independent
  // of display refresh. Remote clients never author damage or flag progress.
  function tick(){
    if(destroyed||finished||first||(!room&&paused))return
    const now=performance.now()
    const dt=Math.min((now-lastTick)*.001,.25)
    lastTick=now
    if(state.winner>=0)return
    const p=state.players[slot]
    if(wasDead&&p.hp)keys.respawn(p)
    wasDead=!!p.respawn
    input=keys.read(p,dt)
    inputs[slot]=input.fire?graphics.adjust(state,slot,input):input
    keys.consume()
    if(guest){
      room.sendInput(inputs[slot])
    }else{
      for(const id in arrived)if(inputs[id]&&now-arrived[id]>500)inputs[id]={}
      step(state,inputs,dt)
      if(room&&(now-lastSent>=61||state.winner>=0)){
        room.sendState(state)
        lastSent=now
      }
    }
  }
  function draw(now){
    if(finished||destroyed)return
    frame=requestAnimationFrame(draw)
    if(paused&&!room)return
    const dt=Math.max(.001,Math.min(.25,(now-lastDraw)/1000))
    lastDraw=now
    const events=state.events.filter(e=>e.id>lastEvent)
    hit=Math.max(0,hit-dt*4)
    damage=Math.max(0,damage-dt*1.6)
    for(const e of events){
      lastEvent=e.id
      if(e.type==='shot'&&e.damage){
        if(e.by===slot)hit=1
        if(e.target===slot){damage=1;attacker=state.players[e.by]}
      }
    }
    zoom=graphics.render(state,slot,input,events,dt,first)
    if(first)lastTick=performance.now()
    first=false
    if(!paused)sound.update(state,slot,dt)
    hud.update(state,slot,graphics.camera,dt,{scoreboard:keys.scoreboard,aim:input.aim,hit,damage,attacker,zoom})
    if(state.winner>=0){
      finished=true
      keys.suspend()
      sound.stop()
      end(state,slot)
    }
  }
  const clock=setInterval(tick,guest?33:1000/60)
  frame=requestAnimationFrame(draw)
  return {
    get online(){return !!room},
    get finished(){return finished}, resume,
    remoteInput(id,data){
      if(guest||id===slot)return
      inputs[id]=data
      arrived[id]=performance.now()
    },
    snapshot(snapshot){
      if(guest&&snapshot?.time>=state.time&&snapshot?.players?.length===9)state=snapshot
    },
    destroy(){
      destroyed=true
      clearInterval(clock)
      cancelAnimationFrame(frame)
      keys.destroy()
      hud.destroy()
    }
  }
}
