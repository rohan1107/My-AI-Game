import test from 'node:test'
import assert from 'node:assert/strict'
import {
  createMatch, step, aidTarget, eyeHeight, isScanned, raycast, WEAPONS,
  ZONE, CAPTURE, HOLD, DOWN, RESPAWN, COOLDOWN,
} from '../src/sim.js'
import { ground, spawns, covers } from '../src/map.js'
import { walkable } from '../src/collision.js'

const idle = () => Array.from({ length: 9 }, () => ({}))
const close = (actual, expected) => assert.ok(
  Math.abs(actual - expected) < 1e-6, `${actual} ≠ ${expected}`,
)
function place(p, x, z, extra = {}) {
  Object.assign(p, { x, y: ground(x, z), z, yaw: 0, pitch: 0, shield: 0 }, extra)
}

test('each spawn fields one complete squad with distinct role loadouts', () => {
  const state = createMatch(12)
  assert.equal(state.players.length, 9)
  assert.equal(state.owner, -1)
  for (const p of state.players) {
    assert.equal(p.team, Math.floor(p.id / 3))
    assert.equal(p.role, p.id % 3)
    assert.ok(walkable(p))
    assert.ok(Math.hypot(p.x - spawns[p.team].x, p.z - spawns[p.team].z) < 3)
    assert.equal(p.ammo.length, p.role === 1 ? 3 : 2)
    assert.equal(p.kits, p.role === 2 ? 4 : 1)
    close(p.y, ground(p.x, p.z))
  }
})

test('claims require three uninterrupted seconds, contested claims reset and steals erase hold time', () => {
  const state = createMatch()
  const [a, , , b] = state.players
  const inputs = idle()
  place(a, 0, ZONE)
  step(state, inputs, CAPTURE - .1)
  assert.equal(state.capturing, a.team)
  assert.equal(state.owner, -1)
  place(b, 0, -1)
  step(state, inputs, .1)
  assert.equal(state.contested, true)
  assert.equal(state.capture, 0)
  place(b, 0, ZONE + .5)
  step(state, inputs, CAPTURE)
  assert.equal(state.owner, a.team)
  assert.equal(state.hold, 0)
  place(b, 0, -1)
  step(state, inputs, 5)
  assert.equal(state.owner, a.team)
  close(state.hold, 5)
  place(a, 0, 1, { down: DOWN, hp: 0 })
  step(state, inputs, CAPTURE)
  assert.equal(state.owner, b.team)
  assert.equal(state.hold, 0)
  step(state, inputs, HOLD - .1)
  assert.equal(state.winner, -1)
  step(state, inputs, .1)
  assert.equal(state.winner, b.team)
  assert.equal(state.events.at(-1).type, 'win')
  const final = structuredClone(state)
  step(state, inputs, 4)
  assert.deepEqual(state, final)
})

test('movement normalizes diagonal input and enforces map boundary, cover and weapon handling', () => {
  const state = createMatch()
  const p = state.players[1]
  const inputs = idle()
  place(p, 0, 0)
  inputs[p.id] = { forward: 1, right: 1, sprint: true }
  step(state, inputs, .1)
  close(Math.hypot(p.x, p.z), .78)
  place(p, 0, 99)
  inputs[p.id] = { forward: -1 }
  step(state, inputs, 2)
  close(p.z, 100)
  const wall = covers.find(c => c.type === 'wall')
  place(p, wall.x, wall.z + 3)
  inputs[p.id] = { forward: 1, sprint: true, crouch: true }
  step(state, inputs, 2)
  assert.ok(p.z > wall.z + wall.d / 2 && p.z < wall.z + wall.d / 2 + .5)
  assert.equal(p.sprint, false)
  assert.equal(p.crouch, true)
  assert.ok(eyeHeight(p) < eyeHeight(state.players[0]))
  inputs[p.id] = { yaw: NaN, pitch: 'up', weapon: 100, right: Infinity, hp: 10000, botSpread: -1 }
  step(state, inputs)
  assert.ok(Number.isFinite(p.yaw) && Number.isFinite(p.pitch) && Number.isFinite(p.x))
  assert.equal(p.weapon, 0)
  assert.equal(p.hp, 100)
})

test('hitscan clips against terrain and physical cover, and distinguishes headshots', () => {
  const state = createMatch()
  const target = state.players[4]
  place(target, 0, -2)
  const shot = (x, y, z) => raycast(state, 1, { x, y, z }, { x: 0, y: 0, z: -1 })
  assert.equal(shot(0, 1.1, 2).target, target.id)
  assert.equal(shot(0, 1.1, 2).head, false)
  assert.equal(shot(0, eyeHeight(target), 2).head, true)
  assert.equal(shot(0, 2.5, 2).target, -1)
  const wall = covers.find(c => c.type === 'wall')
  place(target, wall.x, wall.z - 2)
  const block = shot(wall.x, 1, wall.z + 2)
  assert.equal(block.target, -1)
  close(block.z, wall.z + wall.d / 2)
  const terrain = raycast(state, 0, { x: 0, y: 2, z: 0 }, { x: 0, y: -1, z: 0 })
  assert.ok(Math.abs(terrain.y) < .03)
})

test('each primary rifle sustains its rated fire, stops on release and reloads when empty', () => {
  for (const role of [0, 1, 2]) {
    const gun = WEAPONS[role][0]
    assert.match(gun.name, /^AR-/)
    assert.ok(gun.mag >= 30 && gun.rpm >= 500)
    for (const hz of [30, 60, 120]) {
      const state = createMatch()
      const p = state.players[role]
      const inputs = idle()
      const tick = () => step(state, inputs, 1 / hz)
      inputs[p.id] = { fire: true, pitch: 1 }
      for (let i = 0; i < hz; i++) tick()
      const spent = Math.ceil(gun.rpm / 60)
      assert.equal(p.ammo[0], gun.mag - spent)
      assert.equal(state.events.filter(e => e.type === 'shot').length, spent)
      inputs[p.id].fire = false
      step(state, inputs, .3)
      assert.equal(p.ammo[0], gun.mag - spent)
      inputs[p.id].fire = true
      for (let i = 0; !p.reload && i < 4 * hz; i++) tick()
      assert.equal(p.ammo[0], 0)
      close(p.reload, gun.reload)
      step(state, inputs, gun.reload - .05)
      assert.equal(p.ammo[0], 0)
      assert.equal(p.reserve[0], gun.mag * 5)
      step(state, inputs, .05)
      assert.equal(p.ammo[0], gun.mag - 1)
      assert.equal(p.reserve[0], gun.mag * 4)
    }
  }
})

test('a held trigger only fires the remaining reserve after the last partial reload', () => {
  const state = createMatch()
  const inputs = idle()
  const p = state.players[1]
  p.ammo[0] = 1
  p.reserve[0] = 3
  inputs[p.id] = { fire: true, pitch: 1 }
  step(state, inputs, 5)
  assert.equal(state.sequence, 4)
  assert.equal(p.ammo[0], 0)
  assert.equal(p.reserve[0], 0)
  assert.equal(p.reload, 0)
  assert.equal(p.ammo[1], WEAPONS[p.role][1].mag)
})

test('fire consumes rounds, knocks an enemy, then bleedout and respawn restore their loadout', () => {
  const state = createMatch(83)
  const a = state.players[0], b = state.players[3]
  const inputs = idle()
  place(a, 0, 2)
  place(b, 0, -2)
  inputs[a.id] = { fire: true, aim: true }
  step(state, inputs, .2)
  assert.equal(a.ammo[0], WEAPONS[0][0].mag - 2)
  assert.equal(b.hp, 0)
  assert.ok(b.down > 0)
  assert.equal(a.kills, 1)
  assert.equal(b.deaths, 1)
  assert.equal(state.events.at(-1).type, 'down')
  inputs[a.id] = { reload: true }
  step(state, inputs, DOWN)
  assert.equal(a.ammo[0], WEAPONS[0][0].mag)
  assert.equal(a.reserve[0], WEAPONS[0][0].mag * 5 - 2)
  assert.ok(b.respawn > 0)
  step(state, inputs, RESPAWN)
  assert.equal(b.hp, 100)
  assert.ok(b.shield > 0)
  assert.equal(b.deaths, 1)
  assert.ok(Math.hypot(b.x, b.z) > 75)
})

test('recon drone reveals nearby live enemies to its squad only, then expires before cooldown', () => {
  const state = createMatch()
  const [p, ally, , target, far] = state.players
  const inputs = idle()
  place(p, 0, 1)
  place(target, 0, -2)
  inputs[p.id] = { ability: true }
  step(state, inputs)
  assert.ok(isScanned(state, 0, target))
  assert.ok(!isScanned(state, 0, ally))
  assert.ok(!isScanned(state, 0, far))
  assert.ok(!isScanned(state, 2, target))
  step(state, inputs, 11)
  assert.ok(!isScanned(state, 0, target))
  assert.ok(p.cooldown > 0 && p.cooldown < COOLDOWN)
})

test('assault can use a third weapon and focus cuts its reload time in half', () => {
  const state = createMatch()
  const [recon, assault, medic] = state.players
  const inputs = idle()
  for (const p of [recon, assault, medic]) inputs[p.id] = { weapon: 2 }
  step(state, inputs, .5)
  assert.equal(assault.weapon, 2)
  assert.equal(recon.weapon, 0)
  assert.equal(medic.weapon, 0)
  assault.ammo[2] = 4
  inputs[1] = { reload: true, ability: true }
  step(state, inputs)
  close(assault.reload, WEAPONS[1][2].reload / 2)
})

test('medic heals nearby allies instantly, prioritizes revives, and has faster aid', () => {
  const state = createMatch()
  const [a, b, medic, enemy] = state.players
  const inputs = idle()
  place(medic, 0, 0, { hp: 70 })
  place(a, 0, 2, { hp: 10 })
  place(b, 0, -2, { hp: 0, down: DOWN })
  place(enemy, 1, 1, { hp: 20 })
  inputs[medic.id] = { ability: true }
  step(state, inputs)
  assert.equal(a.hp, 75)
  assert.equal(medic.hp, 100)
  assert.equal(enemy.hp, 20)
  assert.equal(b.hp, 0)
  assert.equal(aidTarget(state, medic), b.id)
  inputs[medic.id] = { interact: true }
  step(state, inputs, 1.75)
  assert.equal(b.down, 0)
  assert.equal(b.hp, 85)
  assert.equal(medic.kits, 4)
  step(state, inputs, 1.2)
  assert.equal(a.hp, 100)
  assert.equal(medic.kits, 3)
  inputs[medic.id] = {}
  place(medic, 0, 1, { hp: 0, down: DOWN })
  inputs[a.id] = { interact: true }
  step(state, inputs, 2)
  close(a.progress, .5)
  assert.equal(medic.hp, 0)
  inputs[a.id] = {}
  step(state, inputs)
  assert.equal(a.progress, 0)
  inputs[a.id] = { interact: true }
  step(state, inputs, 4)
  assert.equal(medic.hp, 55)
})

test('missing controllers drive bots, idle humans stay still, events and snapshots remain bounded', () => {
  const state = createMatch(6)
  const human = structuredClone(state.players[0])
  step(state, { 0: {} }, 1)
  close(state.players[0].z, human.z)
  assert.ok(state.players[1].z < human.z)
  let shot = false, captured = false
  for (let i = 0; i < 90 && state.winner < 0; i++) {
    step(state, {}, 1)
    assert.ok(state.events.length <= 40)
    assert.ok(state.players.every(walkable))
    if (state.events.some(x => x.type === 'shot')) shot = true
    if (state.owner >= 0) captured = true
  }
  assert.ok(shot && captured)
  assert.deepEqual(JSON.parse(JSON.stringify(state)), state)
})
