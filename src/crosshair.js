import { inks, options } from './common.js'

// The menu preview and the HUD use the same drawing space, in logical pixels.
export function drawCrosshair(ctx, x, y, { zoom = 0, spread = 0, hit = 0, sprint = false } = {}) {
  const { crosshair: shape, crosshairColor: color, crosshairSize: size } = options
  const standard = shape === 'Cross' && color === inks.White && size === 1
  const gap = 7 + spread * (1 - zoom)
  const scale = size * (1 - .32 * zoom)
  ctx.save()
  ctx.translate(x, y)

  function stroke(width, ink) {
    // Thin dark edges keep every color visible over sunlit snow and sky.
    ctx.lineWidth = width + 2
    ctx.strokeStyle = '#08111dbc'
    ctx.stroke()
    ctx.lineWidth = width
    ctx.strokeStyle = ink
    ctx.stroke()
  }
  function dot(radius, fill) {
    ctx.beginPath()
    ctx.arc(0, 0, radius, 0, 2 * Math.PI)
    ctx.fillStyle = fill
    ctx.fill()
  }

  if (!standard || zoom < .995) {
    ctx.save()
    ctx.globalAlpha *= (standard ? 1 - zoom : 1) * (sprint ? .58 : 1)
    ctx.scale(scale, scale)
    ctx.lineJoin = 'round'
    ctx.beginPath()
    if (shape === 'Circle') {
      ctx.arc(0, 0, gap + 3, 0, 2 * Math.PI)
    } else if (shape === 'Chevron') {
      // The apex marks the actual point of aim.
      ctx.moveTo(-gap - 3, gap + 2)
      ctx.lineTo(0, 0)
      ctx.lineTo(gap + 3, gap + 2)
    } else if (shape !== 'Dot') {
      for (const direction of [-1, 1]) {
        ctx.moveTo(direction * gap, 0)
        ctx.lineTo(direction * (gap + 7), 0)
        if (shape === 'T' && direction < 0) continue
        ctx.moveTo(0, direction * gap)
        ctx.lineTo(0, direction * (gap + 7))
      }
    }
    if (shape !== 'Dot') stroke(Math.max(2, 1.1 / scale), color)
    if (shape !== 'Chevron') {
      const radius = shape === 'Dot' ? 3 + spread * .12 * (1 - zoom) : 1.4
      dot(radius + 1, '#08111dbc')
      dot(radius, color)
    }
    ctx.restore()
  }
  if (standard && zoom > 0) {
    ctx.save()
    ctx.globalAlpha *= zoom
    ctx.shadowColor = '#ff1900'
    ctx.shadowBlur = 9
    dot(2.6, '#ff2510')
    dot(.9, '#ffe3cb')
    ctx.restore()
  }
  if (hit > 0) {
    const clearance = shape === 'Circle' ? gap + 5 : shape === 'Chevron' ? (gap + 3) * Math.SQRT2 + 2 : 6
    const inner = Math.max(7 + 2 * hit, scale * clearance)
    ctx.globalAlpha *= Math.sqrt(hit)
    ctx.rotate(Math.PI / 4)
    ctx.beginPath()
    for (let i = 0; i < 4; i++) {
      ctx.moveTo(0, inner)
      ctx.lineTo(0, inner + 9)
      ctx.rotate(Math.PI / 2)
    }
    stroke(2.3, hit > .8 ? '#ff782d' : '#f7fafb')
  }
  ctx.restore()
}
