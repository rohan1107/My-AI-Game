import { ground, mapId, spawns } from './map.js'
import { canSee, distance, eyeHeight, move, raycast } from './collision.js'
import { botInput } from './bots.js'

export { eyeHeight, raycast }
export const ZONE = 7
export const CAPTURE = 3
export const HOLD = 60
export const DOWN = 10
export const RESPAWN = 5
export const COOLDOWN = 24
export const DURATION = [10, 8, 1.5]
export const KITS = [1, 1, 4]
export const SCAN = 65

const pistol = { name: 'P12', mag: 14, damage: 26, rpm: 320, spread: .008, reload: 1.55 }
export const WEAPONS = [
  [{ name: 'AR-9S', mag: 30, damage: 28, rpm: 540, spread: .0026, reload: 2.2 }, pistol],
  [
    { name: 'AR-36', mag: 32, damage: 27, rpm: 690, spread: .0045, reload: 1.7 },
    pistol,
    { name: 'MG-58', mag: 65, damage: 29, rpm: 580, spread: .008, reload: 3.2 },
  ],
  [{ name: 'AR-5C', mag: 30, damage: 22, rpm: 750, spread: .0065, reload: 1.95 }, pistol],
]

const clamp = (v, lo, hi) => Math.max(lo, Math.min(v, hi))
const number = (v, fallback = 0) => Number.isFinite(v) ? v : fallback
const remaining = (t, dt) => t - dt < 1e-8 ? 0 : t - dt
// Navigation caches and direct references to other actors stay off the wire.
const brainsByMatch = new WeakMap()

function spawn(id) {
  const team = Math.floor(id / 3)
  const role = id % 3
  const anchor = spawns[team]
  const side = (role - 1) * 2.4
  const x = anchor.x + side * anchor.z / 80
  const z = anchor.z - side * anchor.x / 80
  const yaw = Math.atan2(-x, z)
  const y = ground(x, z)
  return {
    id, team, role, x, y, z, yaw, pitch: Math.atan2(-y, 80),
    hp: 100, shield: 2, down: 0, respawn: 0,
    aim: false, sprint: false, crouch: false, moving: false,
    weapon: 0, ammo: WEAPONS[role].map(w => w.mag), reserve: WEAPONS[role].map(w => w.mag * 5),
    reload: 0, delay: 0, cooldown: 0, active: 0, kits: KITS[role], help: -1, progress: 0,
    kills: 0, deaths: 0,
  }
}

export function createMatch(seed = 1) {
  return {
    seed: seed >>> 0, time: 0, players: Array.from({ length: 9 }, (_, i) => spawn(i)),
    mapId, callsigns: Array(9).fill(''),
    owner: -1, hold: 0, capturing: -1, capture: 0, contested: false, winner: -1,
    events: [], sequence: 0,
  }
}

function emit(state, type, payload) {
  state.events.push({ id: ++state.sequence, time: state.time, type, ...payload })
  if (state.events.length > 40) state.events.shift()
}

export function isScanned(state, viewerTeam, target) {
  const recon = state.players[viewerTeam * 3]
  return !!(recon?.active && target.hp && target.team !== viewerTeam && distance(recon, target) <= SCAN)
}

function activate(state, p) {
  p.active = DURATION[p.role]
  p.cooldown = COOLDOWN
  if (p.role === 2) {
    for (const ally of state.players) {
      if (ally.team === p.team && ally.hp && distance(p, ally) <= 14) {
        ally.hp = Math.min(100, ally.hp + 65)
      }
    }
  }
  emit(state, 'ability', { by: p.id })
}

export function aidTarget(state, p) {
  if (!p.hp) return -1
  let target = -1, best = Infinity
  for (const ally of state.players) {
    if (ally.team !== p.team || ally.respawn || ally.hp === 100 || (!ally.down && !p.kits)) continue
    const d = distance(p, ally)
    if (d > 3.5 || !canSee(p, ally)) continue
    const priority = d + (ally.down ? 0 : ally === p ? 10 : 5)
    if (priority < best) {
      best = priority
      target = ally.id
    }
  }
  return target
}

function help(state, p, id, dt) {
  if (p.help !== id) {
    p.help = id
    p.progress = 0
  }
  if (id < 0) return
  const target = state.players[id]
  const revive = !!target.down
  const duration = p.role === 2 ? (revive ? 1.75 : 1.2) : (revive ? 4 : 3)
  p.progress += dt / duration
  if (p.progress < 1 - 1e-8) return
  if (revive) {
    target.down = 0
    target.shield = 1.5
    target.hp = p.role === 2 ? 85 : 55
  } else {
    p.kits--
    target.hp = Math.min(100, target.hp + (p.role === 2 ? 100 : 55))
  }
  emit(state, revive ? 'revive' : 'heal', { by: p.id, target: id })
  p.progress = 0
  p.help = -1
}

function knock(state, p, victim) {
  victim.down = DOWN
  victim.deaths++
  victim.active = victim.reload = victim.progress = 0
  victim.aim = victim.sprint = victim.crouch = victim.moving = false
  victim.help = -1
  p.kills++
  emit(state, 'down', { by: p.id, target: victim.id })
}

function shoot(state, p, gun, botSpread, random) {
  const focus = p.role === 1 && p.active > 0
  let spread = gun.spread
  if (!p.aim) spread += p.role === 1 ? .013 : .025
  if (p.moving) spread *= 1.35
  if (p.crouch) spread *= .72
  if (focus) spread *= .42
  const error = spread + botSpread
  const yaw = p.yaw + (2 * random() - 1) * error
  const pitch = p.pitch + (2 * random() - 1) * error
  const hit = raycast(state, p.id, { x: p.x, y: p.y + eyeHeight(p), z: p.z }, {
    x: Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: -Math.cos(yaw) * Math.cos(pitch),
  })
  const victim = state.players[hit.target]
  let damage = 0
  if (victim && !victim.shield) {
    damage = Math.min(victim.hp, Math.round(gun.damage * (hit.head ? 1.8 : 1)))
    victim.hp -= damage
  }
  p.ammo[p.weapon]--
  p.delay += 60 / gun.rpm
  emit(state, 'shot', { by: p.id, weapon: p.weapon, damage, ...hit })
  if (damage && !victim.hp) knock(state, p, victim)
}

function updatePlayer(state, p, input, bot, dt, random) {
  p.shield = remaining(p.shield, dt)
  p.cooldown = remaining(p.cooldown, dt)
  p.active = remaining(p.active, dt)
  p.yaw = number(input.yaw, p.yaw)
  p.pitch = clamp(number(input.pitch, p.pitch), -1.5, 1.5)
  const loadout = WEAPONS[p.role]
  if (Number.isInteger(input.weapon) && loadout[input.weapon] && input.weapon !== p.weapon) {
    p.weapon = input.weapon
    p.reload = 0
    p.delay = p.role === 1 ? .18 : .3
  }
  const slot = p.weapon
  const gun = loadout[slot]
  if (p.reload) {
    p.reload = remaining(p.reload, dt)
    if (!p.reload) {
      const rounds = Math.min(p.reserve[slot], gun.mag - p.ammo[slot])
      p.ammo[slot] += rounds
      p.reserve[slot] -= rounds
    }
  }
  if (input.ability && !p.cooldown) activate(state, p)
  const aiding = input.interact && !input.fire ? aidTarget(state, p) : -1
  const forward = clamp(number(input.forward), -1, 1)
  const right = clamp(number(input.right), -1, 1)
  const magnitude = Math.hypot(forward, right)
  p.moving = magnitude > .01 && aiding < 0
  p.crouch = !!input.crouch
  p.aim = !!input.aim && aiding < 0
  p.sprint = !!input.sprint && p.moving && !p.crouch && !p.aim && !input.fire
  if (p.moving) {
    const speed = p.sprint ? 7.8 : p.crouch ? 2.35 : p.aim ? 3.25 : 5
    const stride = dt * speed / Math.max(1, magnitude)
    const sin = Math.sin(p.yaw), cos = Math.cos(p.yaw)
    move(p, (forward * sin + right * cos) * stride, (-forward * cos + right * sin) * stride)
  }
  help(state, p, aiding, dt)
  const firing = input.fire && !p.reload && p.ammo[slot] > 0
  // Carry the fractional frame over to keep RPM invariant across tick rates.
  p.delay = Math.max(firing && p.delay > 0 ? -dt : 0, p.delay - dt)
  if (firing && p.delay <= 1e-8) shoot(state, p, gun, bot ? input.botSpread : 0, random)
  if (!p.reload && (input.reload || !p.ammo[slot]) && p.ammo[slot] < gun.mag && p.reserve[slot]) {
    p.reload = gun.reload * (p.role === 1 && p.active ? .5 : 1)
  }
}

function updateFlag(state, dt) {
  let inside = -1
  state.contested = false
  for (const p of state.players) {
    if (!p.hp || Math.hypot(p.x, p.z) > ZONE) continue
    if (inside >= 0 && inside !== p.team) {
      state.contested = true
      break
    }
    inside = p.team
  }
  const claiming = state.contested || inside === state.owner ? -1 : inside
  if (claiming !== state.capturing) state.capture = 0
  state.capturing = claiming
  if (claiming >= 0) state.capture += dt
  if (state.capture >= CAPTURE - 1e-8) {
    state.owner = claiming
    state.capturing = -1
    state.hold = state.capture = 0
    emit(state, 'capture', { team: claiming })
  } else if (state.owner >= 0) {
    state.hold += dt
    if (state.hold >= HOLD - 1e-8) {
      state.hold = HOLD
      state.winner = state.owner
      emit(state, 'win', { team: state.owner })
    }
  }
}

/**
 * Advance the authoritative match. Missing inputs are bots, {} is an idle
 * human. Each input is a held control state, never privileged game data.
 */
export function step(state, inputs = {}, dt = 1 / 60) {
  if (state.winner >= 0 || !Number.isFinite(dt) || dt <= 0) return state
  if (!brainsByMatch.has(state)) brainsByMatch.set(state, [])
  const brains = brainsByMatch.get(state)
  const random = () => {
    state.seed = (Math.imul(1664525, state.seed) + 1013904223) >>> 0
    return state.seed / 4294967296
  }
  const steps = Math.ceil(dt * 30)
  dt /= steps
  for (let tick = 0; tick < steps && state.winner < 0; tick++) {
    state.time += dt
    while (state.events.length && state.events[0].time < state.time - 1) state.events.shift()
    // Vary update order so no squad consistently fires the first shot.
    const start = Math.floor(random() * 9)
    for (let i = 0; i < 9; i++) {
      const id = (start + i) % 9
      const p = state.players[id]
      if (p.down) {
        p.down = remaining(p.down, dt)
        if (!p.down) p.respawn = RESPAWN
      } else if (p.respawn) {
        p.respawn = remaining(p.respawn, dt)
        if (!p.respawn) {
          Object.assign(p, spawn(id), { kills: p.kills, deaths: p.deaths })
          brains[id] = null
        }
      } else {
        const bot = inputs[id] == null
        if (!bot) brains[id] = null
        const input = bot ? botInput(state, p, brains, random) : inputs[id]
        updatePlayer(state, p, input, bot, dt, random)
      }
    }
    updateFlag(state, dt)
  }
  return state
}
