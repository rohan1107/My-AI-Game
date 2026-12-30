import { covers, ground, mapId } from './map.js'

export const eyeHeight = p => p.crouch ? 1.08 : 1.55
export const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const radius = .34
const limit = 100
let cachedId, boxes
function obstacles() {
  if (cachedId !== mapId) {
    boxes = covers.map(c => ({
      left: c.x - c.w / 2, right: c.x + c.w / 2,
      back: c.z - c.d / 2, front: c.z + c.d / 2,
      top: ground(c.x, c.z) + c.h,
    }))
    cachedId = mapId
  }
  return boxes
}

function inside(x, z, b, pad) {
  return x > b.left - pad && x < b.right + pad &&
         z > b.back - pad && z < b.front + pad
}

// Axis separation allows sliding along edges. Steps never exceed a body radius.
export function move(p, dx, dz) {
  let x = p.x + dx
  let z = p.z + dz
  const scale = Math.max(1, Math.hypot(x, z) / limit)
  x /= scale
  z /= scale
  for (const b of obstacles()) {
    if (inside(x, p.z, b, radius)) x = p.x
    if (inside(x, z, b, radius)) z = p.z
  }
  p.x = x
  p.z = z
  p.y = ground(x, z)
}

// Horizontal slab test shared by walking routes and bullet rays. A ray may
// enter from above a crate, so also clip to the half-space below its top.
function firstBox(a, dx, dz, max, pad, dy = 0) {
  const ix = 1 / (dx || 1e-12)
  const iz = 1 / (dz || 1e-12)
  for (const b of obstacles()) {
    const xa = (b.left - pad - a.x) * ix
    const xb = (b.right + pad - a.x) * ix
    const za = (b.back - pad - a.z) * iz
    const zb = (b.front + pad - a.z) * iz
    const near = Math.max(0, Math.min(xa, xb), Math.min(za, zb))
    const far = Math.min(max, Math.max(xa, xb), Math.max(za, zb))
    if (far < near) continue
    if (pad || a.y + near * dy <= b.top) max = near
    else if (a.y + far * dy <= b.top) max = (b.top - a.y) / dy
  }
  return max
}

export function canWalk(a, b) {
  return firstBox(a, b.x - a.x, b.z - a.z, 1, radius - .001) >= 1
}

export function walkable(p) {
  return Math.hypot(p.x, p.z) < limit &&
         !obstacles().some(b => inside(p.x, p.z, b, radius))
}

function terrain(a, dx, dy, dz, max) {
  let t = firstBox(a, dx, dz, max, 0, dy)
  const blocked = s => a.y + dy * s <= ground(a.x + dx * s, a.z + dz * s)
  for (let s = .8; s < t + .8; s += .8) {
    if (!blocked(Math.min(s, t))) continue
    let near = s - .8
    t = Math.min(t, s)
    for (let i = 0; i < 5; i++) {
      const mid = (near + t) / 2
      if (blocked(mid)) t = mid
      else near = mid
    }
    break
  }
  return t
}

export function canSee(a, b) {
  const origin = { x: a.x, y: a.y + eyeHeight(a), z: a.z }
  const dx = b.x - a.x, dy = b.y + eyeHeight(b) - .22 - origin.y, dz = b.z - a.z
  const length = Math.hypot(dx, dy, dz)
  return !length || terrain(origin, dx / length, dy / length, dz / length, length) >= length
}

// Input directions are normalized. Test the body as a finite vertical cylinder
// and the helmet as a sphere, then clip the nearest contact to the scenery.
export function raycast(state, shooterId, origin, dir, range = 230) {
  const team = state.players[shooterId]?.team
  let target = -1, head = false
  const horizontal = dir.x ** 2 + dir.z ** 2
  for (const p of state.players) {
    if (!p.hp || p.team === team) continue
    const x = p.x - origin.x, z = p.z - origin.z
    const y = p.y + eyeHeight(p) - origin.y
    const dot = x * dir.x + z * dir.z
    const sq = x * x + z * z
    const half = dot * dot - horizontal * (sq - .32 ** 2)
    if (half >= 0 && horizontal > 1e-10) {
      const low = (p.y - origin.y) / (dir.y || 1e-12)
      const high = (y - .08) / (dir.y || 1e-12)
      const near = Math.max(0, (dot - Math.sqrt(half)) / horizontal, Math.min(low, high))
      const far = Math.min(range, (dot + Math.sqrt(half)) / horizontal, Math.max(low, high))
      if (near < far) {
        range = near
        target = p.id
        head = false
      }
    }
    const center = dot + dir.y * y
    const cap = center ** 2 - sq - y ** 2 + .22 ** 2
    if (cap < 0 || center < 0) continue
    const contact = Math.max(0, center - Math.sqrt(cap))
    if (contact < range) {
      range = contact
      target = p.id
      head = true
    }
  }
  const t = terrain(origin, dir.x, dir.y, dir.z, range)
  return {
    x: origin.x + dir.x * t, y: origin.y + dir.y * t, z: origin.z + dir.z * t,
    target: t < range ? -1 : target, head: head && t >= range,
  }
}
