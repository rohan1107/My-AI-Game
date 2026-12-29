// All effects are synthesized locally from noise and short impact envelopes.
// Bake one-shot buffers once so even a nine-player firefight only needs a
// buffer source, a volume control and (for distant sounds) a pan and filter.
import { WEAPONS } from './sim.js'

const clamp = (n, a, b) => Math.min(b, Math.max(a, n))
let context, volume = .75, master, limiter, samples, gameBus, wind
let lastEvent = 0, lastTime = -1, lastSlot = -1
let motion = []

function bake(ctx) {
  const rate = ctx.sampleRate
  let seed = 3117
  const noise = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 2147483648 - 1
  }

  // Layers are [onset, length, low cutoff, high cutoff, level, attack].
  // The difference between two lowpasses yields a broad, aperiodic band.
  function build(...layers) {
    const duration = Math.max(...layers.map(([start, length]) => start + length))
    const buffer = ctx.createBuffer(1, Math.ceil(duration * rate), rate)
    const values = buffer.getChannelData(0)
    const pole = f => 1 - Math.exp(-2 * Math.PI * f / rate)
    for (const [start, length, lo, hi, level, attack = .001] of layers) {
      const a = pole(lo), b = pole(hi), offset = Math.floor(start * rate)
      const scale = level / Math.sqrt(b)
      const count = Math.floor(length * rate)
      let slow = 0, fast = 0
      for (let i = 0; i < count; i++) {
        const n = noise()
        slow += a * (n - slow)
        fast += b * (n - fast)
        const env = Math.min(1, i / (rate * attack)) * (1 - i / count) ** 3
        values[offset + i] += (fast - slow) * env * scale
      }
    }
    let peak = .01
    for (const v of values) peak = Math.max(peak, Math.abs(v))
    for (let i = 0; i < values.length; i++) values[i] = Math.tanh(1.65 * values[i] / peak)
    return buffer
  }

  function report(length, weight, crack) {
    return build(
      [0, .071, 1800, crack, 1.14, .0003],       // snap
      [.002, length, 42, weight, 2.2],            // pressure
      [.006, length * .68, 250, 2100, 1.04],
      [.048, .081, 1200, 6800, .34],             // action
      [.095, length * 1.4, 115, 1100, .33, .012],
      [.214, length * 1.2, 95, 790, .16, .025],  // hillside returns
      [.346, length * 1.5, 72, 460, .1, .032],
    )
  }

  // An overlapping tail makes the band-limited wind bed loop without a pop.
  const gust = ctx.createBuffer(1, Math.round(rate * 5.3), rate)
  const data = gust.getChannelData(0)
  const overlap = Math.floor(rate * .35)
  let lo = 0, mid = 0, top = 0, flow = 0
  for (let i = 0; i < data.length + overlap; i++) {
    const n = noise()
    lo += .006 * (n - lo)
    mid += .044 * (n - mid)
    top += .26 * (n - top)
    flow += .00008 * (noise() - flow)
    const v = (mid - lo + (top - mid) * .14) * clamp(1.1 + flow * 50, .55, 1.7)
    if (i < data.length) data[i] = v * Math.min(1, i / overlap)
    else data[i - data.length] += v * (1 - (i - data.length) / overlap)
  }
  return {
    gust,
    'S-9 DMR': report(.41, 190, 10800),
    'AR-36': report(.235, 305, 9600),
    'K-5 SMG': report(.16, 465, 8300),
    'MG-58': report(.33, 230, 7300),
    P12: report(.21, 395, 11700),
    step: build([0, .235, 56, 275, 1, .012], [.007, .24, 900, 8700, .44, .024],
      [.089, .23, 380, 5300, .37, .021]),
    cloth: build([0, .32, 260, 5900, .85, .026], [.084, .26, 820, 3250, .62, .04]),
    latch: build([0, .083, 140, 945, 1], [.003, .05, 1900, 8300, .8],
      [.047, .077, 580, 4300, .51]),
    rack: build([0, .24, 820, 6000, .46, .04], [.109, .11, 255, 1850, 1.1],
      [.113, .09, 1800, 10100, .69], [.161, .12, 75, 620, .59]),
    impact: build([0, .14, 54, 370, 1.25], [.004, .081, 610, 3340, .63]),
    armor: build([0, .081, 1700, 10900, 1], [.006, .146, 3500, 3980, 1],
      [.016, .17, 370, 1080, .68]),
    hit: build([0, .064, 2150, 7400, 1], [.018, .093, 930, 3380, .73]),
    down: build([0, .49, 55, 240, 1.45], [.022, .39, 340, 1600, .8, .024]),
    hover: build([0, .053, 1430, 3960, .8]),
    click: build([0, .082, 320, 1400, 1], [.008, .043, 1900, 7200, .81]),
    deploy: build([0, .3, 75, 525, 1.4], [0, .092, 1650, 7500, .54],
      [.031, .286, 740, 4800, .4, .059], [.148, .22, 150, 1350, 1],
      [.151, .076, 1980, 9600, .72]),
    scan: build([0, .27, 660, 4600, 1, .042], [.11, .58, 1600, 9400, .7, .083],
      [.22, .7, 170, 650, .74, .105]),
  }
}

function unlock() {
  const WebAudio = window.AudioContext || window.webkitAudioContext
  if (!WebAudio) return
  if (!context) {
    context = new WebAudio()
    master = context.createGain()
    master.gain.value = volume
    limiter = context.createDynamicsCompressor()
    limiter.threshold.value = -15
    limiter.knee.value = 10
    limiter.ratio.value = 5
    limiter.attack.value = .003
    limiter.release.value = .18
    limiter.connect(master).connect(context.destination)
    samples = bake(context)
  }
  if (context.state === 'suspended') context.resume().catch(() => {})
}

function setVolume(value) {
  if (!Number.isFinite(value)) return
  volume = clamp(value, 0, 1)
  if (master) master.gain.setTargetAtTime(volume, context.currentTime, .012)
}

function play(name, level, position, listener, delay = 0, rate = 1, bus = gameBus) {
  if (!context || !volume || !bus || !samples[name]) return
  const source = context.createBufferSource()
  source.buffer = samples[name]
  source.playbackRate.value = rate
  let output = source
  if (position && position !== listener) {
    const dx = position.x - listener.x, dz = position.z - listener.z
    const d = Math.hypot(dx, dz)
    level /= 1 + d / 9
    if (d > 8) {
      const filter = context.createBiquadFilter()
      filter.frequency.value = 14000 / (1 + d / 20)
      output = output.connect(filter)
    }
    if (context.createStereoPanner) {
      const stereo = context.createStereoPanner()
      const side = dx * Math.cos(listener.yaw) + dz * Math.sin(listener.yaw)
      stereo.pan.value = clamp(side / (d + .5), -.92, .92)
      output = output.connect(stereo)
    }
  }
  const gain = context.createGain()
  gain.gain.value = level
  output.connect(gain).connect(bus)
  source.start(context.currentTime + delay)
}

function ui(kind = 'click') {
  const levels = { hover: .061, click: .19, deploy: .42 }
  play(kind, levels[kind], null, null, 0, 1, limiter)
}

function begin() {
  gameBus = context.createGain()
  gameBus.connect(limiter)
  wind = context.createBufferSource()
  wind.buffer = samples.gust
  wind.loop = true
  const bed = context.createGain()
  bed.gain.value = 0
  bed.gain.setTargetAtTime(.14, context.currentTime, .48)
  wind.connect(bed).connect(gameBus)
  wind.start()
}

function stop() {
  if (gameBus) {
    const old = gameBus
    old.gain.setTargetAtTime(0, context.currentTime, .012)
    wind.onended = () => old.disconnect()
    wind.stop(context.currentTime + .08)
    gameBus = wind = null
  }
  lastTime = lastSlot = -1
  lastEvent = 0
  motion = []
}

const vary = () => .93 + Math.random() * .14

function cue(e, players, me) {
  const actor = players[e.by]
  const local = actor === me
  switch (e.type) {
    case 'shot':
      play(WEAPONS[actor.role][e.weapon].name, local ? .82 : .56, actor, me, 0, vary())
      if (e.target === me.id && e.damage) play('impact', .84, actor, me, .022)
      if (local && e.damage) play(e.head ? 'armor' : 'hit', .52, null, null, .05)
      if (e.target < 0 && Math.hypot(me.x - e.x, me.z - e.z) < 12) {
        play('impact', .36, e, me, .039, vary())
      }
      break
    case 'down':
      if (local || e.target === me.id) play('down', .48, null, null, .06)
      break
    case 'ability':
      play(['scan', 'rack', 'cloth'][actor.role], .37, actor, me)
      break
    case 'heal':
    case 'revive':
      play('cloth', .36, actor, me)
      play('latch', .21, actor, me, .158)
      break
    case 'win':
    case 'capture':
      play('deploy', .32)
      break
  }
}

function update(state, mySlot, dt) {
  if (!context) return
  const me = state.players[mySlot]
  if (!me) return
  if (state.time < lastTime || lastSlot !== mySlot) stop()
  if (!gameBus) begin()
  const freshFor = lastTime < 0 ? Math.min(.12, dt || 0) : .3
  for (const e of state.events) {
    if (e.id <= lastEvent) continue
    lastEvent = e.id
    if (state.time - e.time <= freshFor) cue(e, state.players, me)
  }
  lastTime = state.time
  lastSlot = mySlot
  for (const p of state.players) {
    const m = motion[p.id] ??= { x: p.x, z: p.z, stride: 0, weapon: p.weapon, reload: p.reload }
    const d = Math.hypot(p.x - m.x, p.z - m.z)
    m.x = p.x
    m.z = p.z
    const nearby = me === p || Math.hypot(p.x - me.x, p.z - me.z) < 17
    if (p.hp && nearby) {
      if (p.weapon !== m.weapon) play('rack', .34, p, me)
      if (p.reload && !m.reload) play('latch', .3, p, me)
      if (!p.reload && m.reload > 0 && m.reload < .3 && p.weapon === m.weapon) play('rack', .35, p, me)
      if (p.moving && d < 3) {
        m.stride += d
        const length = p.sprint ? 1.95 : p.crouch ? 1 : 1.52
        if (m.stride >= length) {
          m.stride %= length
          play('step', p.sprint ? .22 : p.crouch ? .064 : .145, p, me, 0, vary())
        }
      } else m.stride = 0
    }
    m.weapon = p.weapon
    m.reload = p.reload
  }
}

export const sound = { unlock, setVolume, ui, update, stop }
