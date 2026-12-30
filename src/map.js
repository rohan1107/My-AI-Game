// Three approaches to a level, seven-metre capture zone. Simulation, terrain
// and collision all use this same metre-scale height field.
const { sin, cos, hypot, PI, abs, min, max } = Math
const turn = 2 * PI / 3
const ramp = x => max(0, min(1, x))
function curve(x) {
  const t = ramp(x)
  return t*t*(3-2*t)
}
export let mapId = 0
export const spawns = Array.from({ length: 3 }, (_, i) => ({
  x: 80 * sin(i * turn), z: 80 * cos(i * turn)
}))
export const covers = []

export function ground(x, z) {
  const r = hypot(x, z)
  if (r < 14) return 0
  const rough = ramp((r - 14) / 23)
  if (mapId === 1) {
    // Two cut benches in the sandstone, with high ground between the roads.
    const flank = min(abs(x), abs(x*.5+z*.866), abs(x*.5-z*.866))
    return 3.9*curve((r-19)/24) + 6.3*curve((r-52)/26) + rough*(
      4.8*curve((flank-8)/22) + .54*sin(.16*x+.12*z) + .33*cos(.37*z-.17*x))
  }
  if (mapId === 2) {
    // A shallow wooded valley dips below the relay before the ascent to camp.
    return 10.55*curve((r-43)/40) - 4*curve((r-14)/23) + rough*(
      1.25*sin(.18*x+.051*z) + .86*sin(.127*z-.1*x) + .38*cos(.23*x+.24*z))
  }
  return (r - 14) * 0.153 + rough * (
    1.1 * sin(x * .128 + z * .075) + .92 * sin(z * .186 - x * .046) +
    .45 * sin(x * .275 + z * .187) + .15 * cos(x * .31 - z * .38)
  )
}

function ridge(place) {
  place(-4.3, 2.2, 3.5, .95, 1.1, 'sandbags')
  place(4.4, 8.2, 3.6, 1.4, 1.3, 'wall')
  place(-7, 10, 4.5, 2.6, 2.7, 'cargo')
  place(-12, 15, 2.8, 2.8, 2.1, 'mast')
  place(6, 19, 5.5, 2.6, 2.65, 'cargo')
  place(-5.5, 24, 2.8, 2.2, 1.5, 'crate')
  place(-13, 31, 5.8, 3.9, 2.8, 'rock')
  place(7, 33, 3.9, 1.2, 1.3, 'wall')
  place(13, 37, .65, .65, 12, 'pine')
  place(-5, 43, 3.8, 1.1, 1.25, 'sandbags')
  place(-23, 44, .8, .8, 16, 'pine')
  place(-28, 42, .6, .6, 11, 'pine')
  place(-20, 40, .45, .45, 8, 'pine')
  place(23, 50, 6.2, 5, 4.1, 'rock')
  place(6, 53, 4.5, 3.6, 2.5, 'rock')
  place(-9, 57, .75, .75, 15, 'pine')
  place(-12, 59, .42, .42, 8, 'pine')
  place(17, 62, .75, .75, 13, 'pine')
  place(-5.2, 65, 5.2, 3.5, 2.5, 'rock')
  place(-15, 71, .9, .9, 18, 'pine')
  place(8, 73, .8, .8, 16, 'pine')
  place(10.5, 77, .6, .6, 9, 'pine')
  place(-10, 79, .85, .85, 17, 'pine')
  place(-9, 75, .6, .6, 9, 'pine')
}

function canyon(place) {
  place(4.1, 2.8, 3.2, 1.15, 1.3, 'wall')
  place(-5.6, 7.5, 3.2, 2.2, 1.5, 'crate')
  place(8, 11, 5.2, 2.6, 2.8, 'cargo')
  place(-8.5, 16.5, 4.1, 4.1, 3.5, 'derrick')
  place(4.6, 20, 4.2, .91, 1.2, 'sandbags')
  place(-18, 23, 7.5, 6, 6.8, 'rock')
  place(-4.8, 29, 4.6, 3.5, 2.4, 'rock')
  place(8.2, 33, 7.6, 4, 3.9, 'rock')
  place(24, 34, 10, 9, 11, 'rock')
  place(-17, 39, 8, 8, 8.2, 'rock')
  place(4.8, 43, 3.1, 2.1, 1.4, 'crate')
  place(-6, 48, 5.4, 2.7, 2.6, 'cargo')
  place(13, 51, 5.3, 3, 2.9, 'rock')
  place(4.7, 55, 4.2, 1, 1.3, 'wall')
  place(-7, 60, 6, 3, 4.6, 'rock')
  place(17, 63, 9.3, 7.8, 7.6, 'rock')
  place(-22, 66, 12, 9, 12, 'rock')
  place(6.2, 68, 5.4, 4, 2.7, 'rock')
  place(-6.5, 74, 4.5, 1.25, 1.3, 'wall')
  place(11.5, 77, 6.2, 6.2, 5, 'rock')
  place(-12, 81, 7, 7, 6.2, 'rock')
}

function valley(place) {
  place(-4.2, 2, 3.5, 1, 1.18, 'sandbags')
  place(4.9, 9, 4.1, 1.3, 1.25, 'sandbags')
  place(-7, 10, 5.3, 2.6, 2.7, 'cargo')
  place(10.3, 15, 5.2, 4.6, 3.7, 'tower')
  place(-13, 21, 5.2, 2.6, 2.75, 'cargo')
  place(-5.3, 25, 4.8, 1.1, 1.3, 'wall')
  place(6.8, 28, 5.8, 4, 3.2, 'rock')
  place(-8, 36, 6.5, 4.6, 3.5, 'rock')
  place(19, 44, 5.9, 4.8, 3.7, 'rock')
  place(-5.1, 49, 4.3, 1.2, 1.25, 'sandbags')
  place(7, 57, 5.5, 4.5, 2.8, 'rock')
  place(-6.4, 68, 4.9, 3.7, 2.4, 'rock')
  place(6, 72, 3.1, 2.2, 1.45, 'crate')
  for (const [x,z,h] of [
    [17,21,17], [15,24,12], [-19,27,20], [-16,29,11], [9,35,21],
    [12,37,13], [-24,38,23], [24,40,16], [-6,42,15], [5,46,20],
    [-16,51,22], [-13,53,14], [16,54,21], [-7,56,19], [-10,58,10],
    [5,64,22], [8,65,13], [-17,66,23], [18,69,24], [-9,73,19],
    [-11,76,14], [9,77,22], [12,80,15], [-7,81,20], [6,85,24],
    [22,82,22], [-20,84,13]
  ]) place(x, z, h*.048, h*.048, h, 'pine')
}

export function selectMap(id) {
  mapId = id === 1 || id === 2 ? id : 0
  covers.length = 0
  const populate = [ridge, canyon, valley][mapId]
  for (let i = 0; i < 3; i++) {
    const a = i * turn
    // Keep the solids axis-aligned and swap the long axis for side spawns.
    populate((x, z, w, d, h, type) => {
      covers.push({
        x: x * cos(a) + z * sin(a), z: z * cos(a) - x * sin(a),
        w: i ? d : w, d: i ? w : d, h, type
      })
    })
  }
}
selectMap(0)
