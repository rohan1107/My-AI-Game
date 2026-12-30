import test from 'node:test'
import assert from 'node:assert/strict'
import { maps, cleanName, playerName, validMap } from '../src/profile.js'
import { mapId, covers, selectMap, spawns, ground } from '../src/map.js'
import { canWalk, walkable } from '../src/collision.js'
import { createMatch, step } from '../src/sim.js'

test('names are bounded and cleaned before use on a roster', () => {
  assert.equal(cleanName("  Li  O'Neil 7  "), "Li O'Neil 7")
  assert.equal(cleanName('先锋 <b>_Æ-2'), '先锋 b_Æ-2')
  assert.equal(cleanName('AlphaBravoCharlie'), 'AlphaBravoChar')
  assert.equal(playerName('  ', 7), 'Operator 8')
  assert.equal(playerName({}, 3), 'Operator 4')
  for (const bad of [null, '2', -1, .5, 3, NaN]) assert.equal(validMap(bad), 0)
})

test('switching maps updates collision, spawn height and bot routes without a reload', () => {
  const flag = { x: 0, z: 0 }
  const layouts = new Map()
  for (const id of [0, 2, 1, 0]) {
    selectMap(id)
    const match = createMatch(43)
    assert.equal(mapId, id)
    assert.equal(match.mapId, id)
    assert.equal(ground(0, 0), 0)
    assert.ok(walkable(flag))
    assert.ok(covers.every(c => !walkable(c)), maps[id].name + ' cover should block movement')
    for (const p of match.players) {
      assert.equal(p.y, ground(p.x, p.z))
      assert.ok(walkable(p))
      const lane = spawns[p.team]
      assert.ok(canWalk(p, lane) && canWalk(lane, flag), maps[id].name + ' starting lane ' + p.id)
    }
    const layout = JSON.stringify([match.players, covers])
    if (layouts.has(id)) assert.equal(layout, layouts.get(id))
    layouts.set(id, layout)
    for (let t = 0; match.owner < 0 && t < 120; t++) step(match, {}, 1)
    assert.notEqual(match.owner, -1, maps[id].name + ' should be capturable by bots')
  }
  assert.equal(new Set(layouts.values()).size, maps.length)
})
