import { Vector3 } from 'three'
import { colors, names, powers, teams } from './common.js'
import { ground, covers, mapId } from './map.js'
import { drawCrosshair } from './crosshair.js'
import { canSee, distance } from './collision.js'
import { aidTarget, CAPTURE, COOLDOWN, eyeHeight, HOLD, isScanned, WEAPONS, ZONE } from './sim.js'

const orange = '#ff782d', white = '#f7fafb', muted = '#c1d1dc', dark = '#08131e'
const tau = Math.PI * 2
const clamp = (n, min, max) => Math.min(max, Math.max(min, n))
const clock = seconds => {
  const n = Math.max(0, Math.ceil(seconds - 1e-6))
  return String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0')
}
const bearings = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']
const fonts = { mono: '500 $px "IBM Plex Mono", monospace', bold: '700 $px "Barlow Condensed", sans-serif',
  regular: '600 $px "Barlow Condensed", sans-serif', body: '500 $px Barlow, sans-serif' }

// Cache a shaded relief map derived from the actual playable heightfield.
let chart, chartMap
function terrainChart() {
  if (chart && chartMap === mapId) return chart
  chartMap = mapId
  chart = document.createElement('canvas')
  const n = chart.width = chart.height = 400
  const ctx = chart.getContext('2d')
  const pixels = ctx.createImageData(n, n)
  const heights = new Float32Array(n * n)
  for (let i = 0; i < heights.length; i++) {
    const x = i % n / 2 - 100, z = Math.floor(i / n) / 2 - 100
    const h = heights[i] = ground(x, z)
    const shade = i % n && i >= n ? 106 * (2 * h - heights[i - 1] - heights[i - n]) : 0
    const contour = h > 0 && h % 1.6 < .085 ? 26 : 0
    const lum = Math.max(14, 36 + shade + contour + h * .6)
    const edge = clamp((100 - Math.hypot(x, z)) / 6, 0, 1)
    pixels.data.set([lum, lum + 14, lum + 23, 255 * edge], i * 4)
  }
  ctx.putImageData(pixels, 0, 0)
  ctx.translate(200, 200)
  ctx.scale(2, 2)
  for (const c of covers) {
    ctx.fillStyle = c.type === 'pine' ? '#1a2931' : '#82919b'
    ctx.fillRect(c.x - c.w / 2, c.z - c.d / 2, c.w, c.d)
  }
  return chart
}

export function createHUD(container) {
  const canvas = document.createElement('canvas')
  canvas.style.cssText = 'display:block;width:100%;height:100%;pointer-events:none'
  container.append(canvas)
  const ctx = canvas.getContext('2d')
  const touch = matchMedia('(pointer:coarse)').matches
  const point = new Vector3()
  let w, h, cx, cy, small, short, narrow, margin, bottom, instruments, scale
  let feedback = '', fade = 0, lastEvent = 0, recoil = 0
  let state, me, camera, teamColor, flagColor, heading, spotted

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const width = Math.round(innerWidth * dpr), height = Math.round(innerHeight * dpr)
    if (canvas.width === width && canvas.height === height && scale) return
    canvas.width = width
    canvas.height = height
    scale = clamp(Math.min(innerWidth / 1280, innerHeight / 760), .85, 1.8)
    w = innerWidth / scale
    h = innerHeight / scale
    cx = w / 2
    cy = h / 2
    short = h < 570
    small = touch || short || w < 900
    narrow = w < 600
    margin = small ? 16 : 32
    bottom = (touch ? h * .69 : h) - margin
    instruments = narrow && !short ? (w < 540 ? 170 : 210) : bottom
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0)
    ctx.textBaseline = 'middle'
    ctx.lineJoin = 'round'
  }

  function text(label, x, y, size, color = white, align = 'left', font = 'bold', maxWidth = w) {
    ctx.fillStyle = color
    ctx.font = fonts[font].replace('$', size)
    ctx.textAlign = align
    ctx.fillText(label, x, y, maxWidth)
  }
  function box(x, y, width, height, fill) {
    ctx.fillStyle = fill
    ctx.fillRect(x, y, width, height)
  }
  function path(points, fill, stroke, weight = 1) {
    ctx.beginPath()
    ctx.moveTo(points[0], points[1])
    for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1])
    if (fill) {
      ctx.closePath()
      ctx.fillStyle = fill
      ctx.fill()
    }
    if (stroke) {
      ctx.strokeStyle = stroke
      ctx.lineWidth = weight
      ctx.stroke()
    }
  }
  function circle(x, y, r, fill, stroke, weight = 1, from = 0, to = tau) {
    ctx.beginPath()
    ctx.arc(x, y, r, from, to)
    if (fill) {
      ctx.fillStyle = fill
      ctx.fill()
    }
    if (stroke) {
      ctx.strokeStyle = stroke
      ctx.lineWidth = weight
      ctx.stroke()
    }
  }
  function gradient(x, y, x2, y2, start, end) {
    const g = ctx.createLinearGradient(x, y, x2, y2)
    g.addColorStop(0, start)
    g.addColorStop(1, end)
    return g
  }
  function shadow(power = .7) {
    ctx.shadowColor = 'rgba(2,8,14,' + power + ')'
    ctx.shadowBlur = 3
    ctx.shadowOffsetY = 1
  }
  function flag(x, y, color, size = 1) {
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(size, size)
    box(-6, -8, 2, 17, color)
    path([-5, -8, 1, -8, 7, -6, 7, 2, 1, 0, -5, 0], color)
    ctx.restore()
  }
  function cross(x, y, color, size = 6) {
    box(x - size / 3, y - size, size * 2 / 3, size * 2, color)
    box(x - size, y - size / 3, size * 2, size * 2 / 3, color)
  }
  function key(label, x, y, width, color = white) {
    box(x, y - 10, width, 20, '#06101cb8')
    ctx.lineWidth = 1
    ctx.strokeStyle = color
    ctx.strokeRect(x + .5, y - 9.5, width - 1, 19)
    text(label, x + width / 2, y, 11, color, 'center', 'mono')
  }

  function compass() {
    const hidden = short || w < 540
    const top = hidden ? 26 : 66
    box(0, 0, w, top + 68, gradient(0, 0, 0, top + 68, '#060e18c9', '#060e1800'))
    ctx.save()
    if (!hidden) {
      const degrees = heading * 360 / tau
      const half = Math.min(225, w * .23)
      const step = half / 52
      for (let i = Math.floor(degrees / 5) - 10; i <= Math.ceil(degrees / 5) + 10; i++) {
        const angle = (i * 5 + 360) % 360
        const offset = (i * 5 - degrees) * step
        const x = cx + offset
        ctx.globalAlpha = clamp((half - Math.abs(offset)) / 55, 0, 1)
        const major = angle % 45 === 0
        box(x, 32, major ? 2 : 1, angle % 15 ? 4 : 8, '#e6f6ffcc')
        if (major) text(bearings[angle / 45], x, 20, 15, white, 'center')
        else if (angle % 15 === 0) text(angle, x, 20, 10, muted, 'center', 'mono')
      }
      ctx.globalAlpha = 1
      path([cx - 4, 43, cx, 36, cx + 4, 43], orange)
    }
    const bar = ctx.createLinearGradient(cx - 136, 0, cx + 136, 0)
    bar.addColorStop(0, '#07101b00')
    bar.addColorStop(.25, '#07101bb3')
    bar.addColorStop(.75, '#07101bb3')
    bar.addColorStop(1, '#07101b00')
    box(cx - 136, top - 17, 272, 34, bar)
    const owner = state.owner < 0 ? 'NEUTRAL' : teams[state.owner].toUpperCase()
    flag(cx - 78, top, flagColor)
    text(owner, cx - 34, top, 18, state.owner < 0 ? white : flagColor, 'center')
    box(cx + 8, top - 9, 1, 18, '#ffffff54')
    text(clock(HOLD - state.hold), cx + 52, top, 20, white, 'center', 'mono')
    const claiming = state.capturing >= 0
    const track = claiming ? colors[state.capturing] : flagColor
    box(cx - 88, top + 17, 176, 2, '#cfdae076')
    box(cx - 88, top + 17, 176 * (claiming ? state.capture / CAPTURE : state.hold / HOLD), 2, track)
    shadow()
    if (state.contested || claiming) {
      const status = state.contested ? 'CONTESTED' :
        state.capturing === me.team ? 'CAPTURING' : teams[state.capturing].toUpperCase() + ' CAPTURING'
      box(cx - 85, top + 20, 170, 22, bar)
      text(status, cx, top + 31, 15, state.contested ? '#ffad68' : track, 'center')
    }
    ctx.restore()
  }

  function markers(zoom) {
    const flagDist = Math.hypot(me.x, me.z)
    if (flagDist > ZONE + 2) {
      point.set(0, 8.5, 0).project(camera)
      let x = cx * (point.x + 1), y = cy * (1 - point.y) - 34
      const behind = point.z > 1
      if (behind) { x = point.x > 0 ? 0 : w; y = cy }
      const offscreen = x < 23 || x > w - 23
      const side = x > cx ? 1 : -1
      x = clamp(x, 31, w - 31)
      y = clamp(y, short ? 80 : 133, cy + h * .21)
      // Leave room to see a target directly beneath the waypoint.
      if (Math.abs(x - cx) < 51) y = Math.min(y, cy - 72)
      ctx.save()
      ctx.globalAlpha = 1 - (Math.hypot(x - cx, y - cy) < 165 ? 1 : .55) * zoom
      ctx.translate(x, y)
      if (small) ctx.scale(.83, .83)
      path([0, -19, 19, 0, 0, 19, -19, 0], '#05101cd4', flagColor, 1.6)
      flag(0, 0, white, .9)
      if (offscreen) path([side * 23, -5, side * 28, 0, side * 23, 5], null, flagColor, 2)
      shadow(1)
      text(Math.round(flagDist) + ' m', 0, 30, 15, white, 'center')
      ctx.restore()
    }
    for (const p of spotted) {
      const allied = p.team === me.team
      point.set(p.x, p.y + (p.down ? .85 : eyeHeight(p) + .35), p.z).project(camera)
      if (Math.abs(point.x) > .98 || point.z > 1 || point.z < -1) continue
      const x = cx * (1 + point.x), y = cy * (1 - point.y) - 9
      if (y < (short ? 60 : 86) || y > bottom || Math.hypot(x - cx, y - cy) < 24) continue
      ctx.save()
      ctx.translate(x, y)
      const color = colors[p.team]
      const callsign = state.callsigns[p.id]
      const labelY = p.down ? -36 : -16
      if (allied && callsign && (Math.abs(x - cx) > 84 || Math.abs(y + labelY - cy) > 32)) {
        ctx.save()
        shadow(1)
        const labelX = clamp(x, 61, w - 61) - x
        text(callsign, labelX, labelY, 15, white, 'center', 'regular', 114)
        ctx.restore()
      }
      if (p.down) {
        circle(0, 0, 10, '#08121dd9', color, 1.5)
        cross(0, 0, color, 6)
        shadow()
        text(Math.ceil(p.down) + 's', 0, -20, 13, white, 'center')
      } else if (allied) {
        path([-7, -4, 0, -1, 7, -4, 0, 5], color, '#02111ebf', 1.4)
      } else {
        const scan = isScanned(state, me.team, p)
        path([-6, -4, 6, -4, 0, 5], color, '#100902c4', 1.4)
        if (scan) path([-10, 0, -10, -8, 10, -8, 10, 0], null, color, 1.5)
      }
      ctx.restore()
    }
  }

  function radar() {
    if (w < 410 || h < 385) return
    const r = small ? 44 : 81
    const x = w - margin - r - 6, y = instruments - r - 4
    const k = r / (small ? 54 : 69)
    const sin = Math.sin(heading), cos = Math.cos(heading)
    ctx.save()
    ctx.translate(x, y)
    circle(0, 0, r + 3, '#08131d87', '#def1ff7d')
    ctx.save()
    circle(0, 0, r, '#07111bca')
    ctx.clip()
    ctx.save()
    ctx.rotate(-heading)
    ctx.scale(k, k)
    ctx.translate(-me.x, -me.z)
    ctx.globalAlpha = .83
    ctx.drawImage(terrainChart(), -100, -100, 200, 200)
    circle(0, 0, ZONE, flagColor + '55', flagColor, 1.2 / k)
    ctx.restore()
    const angle = Math.atan(Math.tan(camera.fov * tau / 720) * camera.aspect)
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.arc(0, 0, r, -tau / 4 - angle, -tau / 4 + angle)
    ctx.closePath()
    ctx.fillStyle = gradient(0, 0, 0, -r, '#e6f7ff3a', '#e6f7ff04')
    ctx.fill()
    circle(0, 0, r / 2, null, '#ffffff22')
    if (!small) {
      for (let i = 0; i < 36; i++) {
        ctx.rotate(tau / 36)
        box(0, -r, 1, i % 3 === 2 ? 5 : 2, '#e6f7ff73')
      }
    }
    const dot = (dx, dz, edge) => {
      const t = Math.min(k, (r - edge) / Math.hypot(dx, dz))
      ctx.translate((cos * dx + sin * dz) * t, (cos * dz - sin * dx) * t)
    }
    if (Math.hypot(me.x, me.z) > ZONE) {
      ctx.save()
      dot(-me.x, -me.z, 9)
      circle(0, 0, 8, dark)
      flag(0, 0, flagColor, .64)
      ctx.restore()
    }
    for (const p of spotted) {
      ctx.save()
      dot(p.x - me.x, p.z - me.z, 5)
      if (p.down) cross(0, 0, teamColor, 4)
      else if (p.team === me.team) circle(0, 0, 3.8, teamColor, dark)
      else path([0, -5, 4, 0, 0, 5, -4, 0], colors[p.team], dark)
      ctx.restore()
    }
    path([0, -8, 6, 6, 0, 3, -6, 6], white, dark, 1.5)
    ctx.restore()
    if (!small) {
      const nx = -(r + 4) * sin, ny = -(r + 4) * cos
      circle(nx, ny, 9, dark)
      text('N', nx, ny, 12, white, 'center')
    }
    ctx.restore()
  }

  function squad() {
    if (w < 645 || short) return
    const x = margin, y = margin + 2
    ctx.save()
    shadow()
    box(x, y - 8, 3, 16, teamColor)
    text(teams[me.team].toUpperCase(), x + 11, y, 18, teamColor)
    text('/  ' + names[me.role].toUpperCase(), x + 70, y, 13, white, 'left', 'regular')
    const labelWidth = Math.min(120, cx - x - 235)
    text(state.callsigns[me.id], x + 139, y, 15, white, 'left', 'regular', labelWidth)
    let row = y + 26
    for (const p of state.players) {
      if (p.team !== me.team || p.id === me.id) continue
      text(names[p.role], x, row, 14, white, 'left', 'body')
      text(state.callsigns[p.id], x + 139, row, 15, white, 'left', 'regular', labelWidth)
      if (p.hp) {
        box(x + 67, row - 2, 62, 4, '#0b1922ab')
        box(x + 67, row - 2, 62 * p.hp / 100, 4, teamColor)
      } else {
        const label = p.down ? 'DOWN ' : 'OUT '
        text(label + Math.ceil(p.down || p.respawn) + 's', x + 67, row, 13, '#ffb079')
      }
      row += 21
    }
    ctx.restore()
  }

  function loadout() {
    const x = margin, y = instruments
    const ammo = me.ammo[me.weapon], gun = WEAPONS[me.role][me.weapon]
    const danger = me.hp < 35 ? '#ff745d' : white
    const ready = !me.cooldown, accent = ready || me.active ? orange : muted
    const ability = me.active ? Math.ceil(me.active) + 's ACTIVE' :
      ready ? 'READY' : Math.ceil(me.cooldown) + 's'
    ctx.save()
    if (small) {
      box(x - 8, y - 69, 182, 72, gradient(x - 8, y, x + 174, y, '#06101dc2', '#06101d00'))
      shadow()
      text(ammo, x, y - 48, 32, ammo <= 5 ? orange : white)
      text('/ ' + me.reserve[me.weapon], x + 34, y - 46, 15, muted)
      cross(x + 93, y - 47, danger, 5)
      text(me.hp, x + 104, y - 47, 19, danger)
      box(x, y - 29, 133, 4, '#09151fbd')
      box(x, y - 29, 133 * me.hp / 100, 4, danger)
      text(powers[me.role].toUpperCase(), x, y - 11, 13)
      text(ability, x + 78, y - 11, 13, accent)
    } else {
      box(0, h - 161, w, 161, gradient(0, h, 0, h - 161, '#040d17bb', '#040d1700'))
      shadow()
      text(gun.name, x + 2, y - 57, 16, white, 'left', 'regular')
      if (me.weapon === 0) text('AUTO', x + 96, y - 57, 12, muted, 'right', 'mono')
      text(String(ammo).padStart(2, '0'), x, y - 22, 51, ammo <= gun.mag * .2 ? orange : white)
      text('/ ' + me.reserve[me.weapon], x + 53, y - 16, 22, muted, 'left', 'regular')
      box(x + 113, y - 54, 1, 51, '#c1d5e45e')
      cross(x + 142, y - 34, danger, 7)
      text(me.hp, x + 156, y - 35, 29, danger)
      text(me.kits + (me.kits === 1 ? ' KIT' : ' KITS'), x + 262, y - 32, 14, muted, 'right', 'regular')
      for (let i = 0; i < 5; i++) {
        box(x + 135 + i * 26, y - 11, 24, 6, '#d7e5ec4f')
        box(x + 135 + i * 26, y - 11, 24 * clamp(me.hp / 20 - i, 0, 1), 6, danger)
      }
      box(x - 6, y - 113, 277, 34, gradient(x, y, x + 270, y, '#06101d9e', '#06101d55'))
      key('Q', x, y - 96, 22, accent)
      text(powers[me.role].toUpperCase(), x + 32, y - 96, 17)
      text(ability, x + 262, y - 96, 14, accent, 'right', 'regular')
      if (!ready) box(x, y - 79, 262 * (1 - me.cooldown / COOLDOWN), 2, accent)
      if (w > 1120) {
        key('TAB', cx - 78, y - 16, 32, muted)
        text('Scores', cx - 38, y - 16, 13, white, 'left', 'body')
        key('ESC', cx + 18, y - 16, 32, muted)
        text('Menu', cx + 58, y - 16, 13, white, 'left', 'body')
      }
    }
    ctx.restore()
  }

  function damageOverlay(damage, attacker) {
    if (damage <= 0 && me.hp > 33) return
    ctx.save()
    ctx.globalAlpha = clamp(damage + (!me.hp ? .65 : me.hp <= 33 ? .28 : 0), 0, 1)
    const vignette = ctx.createRadialGradient(cx, cy, Math.min(cx, cy) * .38, cx, cy, Math.hypot(cx, cy))
    vignette.addColorStop(0, '#970d0300')
    vignette.addColorStop(.62, '#bd170a73')
    vignette.addColorStop(1, '#870b03f2')
    box(0, 0, w, h, vignette)
    if (attacker && damage > 0 && me.hp) {
      ctx.translate(cx, cy)
      ctx.rotate(Math.atan2(attacker.x - me.x, me.z - attacker.z) - heading)
      const r = Math.min(151, cy * .53)
      ctx.globalAlpha = Math.sqrt(damage)
      circle(0, 0, r, null, '#ea361d', 4, -1.89, -1.25)
      path([-6, -r - 6, 0, -r - 14, 6, -r - 6], '#ff442c')
    }
    ctx.restore()
  }

  function reticle(zoom, hit) {
    if (!me.hp) return
    if (zoom > 0) {
      ctx.save()
      ctx.translate(cx, cy)
      ctx.globalAlpha = zoom
      const r = Math.min(132, cy * .42, cx * .52) * (1.17 - .17 * zoom)
      const tint = gradient(0, -r, 0, r, '#3457692b', '#43768f0d')
      circle(0, 0, r, tint, '#0c1720bc', 6)
      circle(0, 0, r - 4, null, '#a1bdcb87', 1)
      circle(0, 0, r + 4, null, '#111820b0', 1.5)
      for (let i = 0; i < 4; i++) {
        ctx.rotate(tau / 4)
        box(-1, r - 13, 2, 11, '#0d1928b3')
        box(-1, r - 9, 2, 3, '#cad8dba3')
      }
      ctx.restore()
    }
    const spread = (me.sprint ? 8 : me.moving ? 3 : me.crouch ? -2 : 0) + recoil
    drawCrosshair(ctx, cx, cy, { zoom, spread, hit, sprint: me.sprint })
  }

  function prompts(zoom) {
    ctx.save()
    shadow()
    const row = Math.min(cy + (short ? 60 : 114), bottom - 25)
    if (!me.hp) {
      const down = me.down > 0
      box(cx - 128, row - 26, 256, 65, '#0f1019ce')
      box(cx - 128, row - 26, 256, 2, '#f35c43')
      text(down ? 'DOWNED' : 'REDEPLOYING', cx, row - 4, 24, white, 'center')
      text((down ? 'Awaiting revive  ·  ' : 'Back in  ') + Math.ceil(me.down || me.respawn) + 's',
        cx, row + 20, 15, muted, 'center', 'body')
    } else {
      const target = state.players[aidTarget(state, me)]
      let label = '', progress = 0
      const aid = target && (me.help >= 0 || (!me.reload && !me.aim && zoom < .1))
      if (aid) {
        label = (touch ? '' : 'HOLD TO ') + (target.down ? 'REVIVE ' : 'HEAL ') +
          (target === me ? 'SELF' : state.callsigns[target.id] || names[target.role].toUpperCase())
        progress = me.progress
      } else if (me.reload) {
        label = 'RELOADING'
        progress = 1 - me.reload / WEAPONS[me.role][me.weapon].reload
      } else if (!me.ammo[me.weapon]) label = 'OUT OF AMMO'
      if (label) {
        const named = aid && target !== me && state.callsigns[target.id]
        const width = Math.min(w - 24, (aid && !touch ? 194 : 124) + (named ? 72 : 0))
        const left = cx - width / 2
        box(left, row - 16, width, 32, '#07101bd1')
        if (aid && !touch) key('F', left + 8, row, 21)
        text(label, cx + (aid && !touch ? 14 : 0), row, 15, white, 'center', 'bold', width - (aid && !touch ? 48 : 14))
        box(left, row + 15, progress * width, 2, orange)
      }
    }
    if (fade > 0 && me.hp) {
      ctx.globalAlpha = Math.min(1, fade * 3)
      const y = zoom > .2 && !small ? cy - 164 : row - cy > 70 ? row - 41 : cy - 39
      text(feedback, cx, y, 17, white, 'center', 'bold', w - 32)
    }
    ctx.restore()
  }

  function scoreboard() {
    ctx.save()
    box(0, 0, w, h, '#0308129c')
    ctx.translate(cx, cy)
    const fit = Math.min(1, (w - 32) / 490, (h - 28) / 570)
    ctx.scale(fit, fit)
    box(-245, -285, 490, 570, '#0b151ff2')
    box(-245, -285, 490, 3, orange)
    text('SQUAD SCORES', -218, -250, 29)
    text(clock(Math.floor(state.time)), 217, -250, 16, muted, 'right', 'mono')
    text('OPERATOR', -217, -213, 13, muted)
    text('STATUS', 1, -213, 13, muted, 'center')
    text('DOWNS', 135, -213, 13, muted, 'right')
    text('DEATHS', 217, -213, 13, muted, 'right')
    for (let i = 0; i < teams.length; i++) {
      const y = -181 + i * 154
      box(-218, y - 16, 436, 32, colors[i] + '22')
      box(-218, y - 16, 3, 32, colors[i])
      text(teams[i].toUpperCase(), -204, y, 17, colors[i])
      if (state.owner === i) {
        flag(137, y, colors[i], .8)
        text(clock(HOLD - state.hold), 205, y, 15, colors[i], 'right', 'mono')
      }
      for (const p of state.players) {
        if (p.team !== i) continue
        const row = y + 35 + 33 * p.role
        const callsign = state.callsigns[p.id]
        const operator = (callsign ? callsign + '  ·  ' : '') + names[p.role] + (p === me ? '  ·  You' : '')
        text(operator, -204, row, 16, p === me ? orange : white, 'left', 'body', 169)
        text(p.down ? 'DOWN' : p.respawn ? 'OUT' : p.hp + ' HP', 1, row, 14, p.hp ? muted : orange, 'center')
        text(p.kills, 135, row, 15, white, 'right', 'mono')
        text(p.deaths, 217, row, 15, white, 'right', 'mono')
      }
    }
    ctx.restore()
  }

  function update(match, id, view, dt, opts = {}) {
    state = match
    me = state.players[id]
    camera = view
    const { hit = 0, damage = 0, attacker, zoom = opts.aim ? 1 : 0 } = opts
    teamColor = colors[me.team]
    flagColor = colors[state.owner] || orange
    camera.getWorldDirection(point)
    heading = Math.atan2(point.x, -point.z)
    spotted = state.players.filter(p => p.id !== id && !p.respawn &&
      (p.team === me.team || isScanned(state, me.team, p) || (p.hp && distance(p, me) <= 38 && canSee(me, p))))
    fade -= dt
    recoil *= Math.exp(-dt * 16)
    for (const e of state.events) {
      if (e.id <= lastEvent) continue
      lastEvent = e.id
      if (e.by !== id) continue
      const target = state.players[e.target]
      if (e.type === 'shot') recoil = me.role === 1 ? 2 : 3.5
      if (e.type === 'down') {
        feedback = 'ENEMY DOWN  /  ' + (state.callsigns[target.id] || teams[target.team].toUpperCase())
        fade = 1.7
      } else if (e.type === 'shot' && e.head && e.damage) {
        feedback = 'HEADSHOT'
        fade = .8
      } else if (e.type === 'revive' || e.type === 'heal') {
        feedback = (e.type === 'revive' ? 'REVIVED' : 'HEALED') +
          (target === me ? '' : '  /  ' + (state.callsigns[target.id] || names[target.role].toUpperCase()))
        fade = 1.4
      }
    }
    resize()
    ctx.clearRect(0, 0, w, h)
    markers(zoom)
    damageOverlay(damage, attacker)
    reticle(zoom, hit)
    compass()
    squad()
    if (me.hp || !small) {
      loadout()
      radar()
    }
    prompts(zoom)
    if (opts.scoreboard) scoreboard()
  }
  return { update, destroy: () => canvas.remove() }
}
