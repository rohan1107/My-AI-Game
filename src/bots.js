import { covers, spawns, mapId } from './map.js'
import { canSee, canWalk, distance, eyeHeight, walkable } from './collision.js'

// Route round the solid objects only. Reuse a sparse visibility graph across
// all nine bots, computing a path only when their destination is obstructed.
let corners, graphMap
function buildGraph() {
  graphMap = mapId
  corners = []
  for (const c of covers) {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const node = { x: c.x + sx * (c.w / 2 + .7), z: c.z + sz * (c.d / 2 + .7), edges: [] }
      if (!walkable(node)) continue
      for (const other of corners) {
        const d = distance(node, other)
        if (d < 27 && canWalk(node, other)) {
          node.edges.push([other, d])
          other.edges.push([node, d])
        }
      }
      corners.push(node)
    }
  }
}

function route(start, goal) {
  if (canWalk(start, goal)) return []
  if (graphMap !== mapId) buildGraph()
  const previous = new Map()
  const cost = new Map()
  const open = new Map()
  function visit(v, d, from) {
    if (cost.has(v) && cost.get(v) <= d) return
    cost.set(v, d)
    previous.set(v, from)
    open.set(v, d + distance(v, goal))
  }
  for (const node of corners) {
    const d = distance(start, node)
    if (d < 27 && canWalk(start, node)) visit(node, d, null)
  }
  while (open.size) {
    let current, best = Infinity
    for (const [node, score] of open) {
      if (score < best) { current = node; best = score }
    }
    if (canWalk(current, goal)) {
      const path = []
      for (let n = current; n; n = previous.get(n)) path.unshift(n)
      return path
    }
    open.delete(current)
    for (const [next, d] of current.edges) visit(next, cost.get(current) + d, current)
  }
  return []
}

function usablePoint(x, z) {
  if (walkable({ x, z })) return { x, z }
  for (let radius = .5; radius <= 3; radius += .5) {
    for (let angle = 0; angle < 6.28; angle += Math.PI / 4) {
      const p = { x: x + Math.sin(angle) * radius, z: z + Math.cos(angle) * radius }
      if (walkable(p)) return p
    }
  }
  return { x: 0, z: 0 }
}

// The vanguard pushes directly, the medic takes the near barricade and the
// marksman can spend a few seconds covering the approach before committing.
function rally(p, b, defend, time) {
  const spawn = spawns[p.team]
  const side = b.flank
  const anchor = (along, across) => usablePoint(
    (spawn.x * along + spawn.z * across) / 80,
    (spawn.z * along - spawn.x * across) / 80,
  )
  if (p.role === 0 && time < b.start + 16 && !defend) return anchor(9.7, 4.3)
  if (p.role === 2 && time < b.start + 12 && !defend) return anchor(11.7, -3)
  if (defend && p.role === 0) return anchor(3.6, -4)
  if (defend && p.role === 2) return anchor(5, 2)
  const wave = Math.floor((time - b.start) / 4)
  return anchor(2.9 + Math.sin(wave * 1.9 + p.id) * 1.6, side * (p.role === 1 ? 1 : 3))
}

// Perception and route planning run at a lower frequency than simulation.
function think(state, p, b, random) {
  const time = state.time
  b.next = time + .18 + random() * .09
  let enemy = null, closest = 66
  let aid = null, reach = p.role === 2 ? 18 : 8
  let injured = p.hp < 65
  for (const q of state.players) {
    if (q.id === p.id || q.respawn) continue
    const d = distance(p, q)
    if (q.team === p.team) {
      if (q.hp && q.hp < 65 && d <= 14) injured = true
      if (q.down && d < reach && d < q.down * 5) {
        aid = q
        reach = d
      }
    } else if (q.hp && !q.shield && d < closest && canSee(p, q)) {
      enemy = q
      closest = d
    }
  }
  if (b.enemy !== enemy) b.react = time + .28 + random() * .35
  b.enemy = enemy
  b.burst = random() < .78
  b.ability = !p.cooldown && (
    p.role === 0 ? Math.hypot(p.x, p.z) < 35 :
    p.role === 1 ? closest < 38 : injured
  )
  if (closest < 6 && p.role !== 2) aid = null
  b.aid = aid
  b.heal = !aid && closest > 35 && p.hp < 55 && p.kits
  const goal = aid || rally(p, b, state.owner === p.team, time)
  if (!b.goal || distance(b.goal, goal) > .5 || time > b.reroute) {
    b.goal = goal
    b.path = route(p, goal)
    b.reroute = time + 1.7
  }
}

export function botInput(state, p, brains, random) {
  const t = state.time
  const b = brains[p.id] ??= { start: t, flank: random() < .5 ? -1 : 1, next: 0 }
  if (t >= b.next) think(state, p, b, random)
  while (b.path.length && (distance(p, b.path[0]) < .32 ||
          canWalk(p, b.path[1] || b.goal))) b.path.shift()
  const to = b.path[0] || b.goal
  const moving = distance(p, to) > (b.path.length ? .1 : b.aid ? 1.8 : .5)
  const interact = b.aid ? distance(p, b.aid) < 2.6 && canSee(p, b.aid) : !!b.heal
  const target = b.enemy?.hp ? b.enemy : null
  const d = target ? distance(p, target) : Infinity
  const shooting = target && t >= b.react && !interact
  const moveYaw = Math.atan2(to.x - p.x, p.z - to.z)
  const yaw = target ? Math.atan2(target.x - p.x, p.z - target.z) : moving ? moveYaw : p.yaw
  const pitch = target ? Math.atan2(target.y + eyeHeight(target) - .24 - p.y - eyeHeight(p), d) : 0
  const hurry = moving && d > (b.aid ? 10 : 34)
  return {
    yaw, pitch, forward: moving ? Math.cos(moveYaw - yaw) : 0,
    right: moving ? Math.sin(moveYaw - yaw) : 0,
    fire: shooting && !hurry && b.burst,
    reload: !p.ammo[0] || (d > 50 && p.ammo[0] < 6),
    weapon: p.ammo[0] || p.reserve[0] ? 0 : p.role === 1 ? 2 : 1,
    sprint: hurry, crouch: !moving && (p.reload > 0 || d > 30),
    aim: !!shooting && !hurry, interact, ability: b.ability,
    // Angular dispersion decreases as the target approaches. A lateral
    // error floor keeps point-blank encounters survivable for the player.
    botSpread: .018 + .77 / (d + 3),
  }
}
