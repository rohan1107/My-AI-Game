// Shared, deterministic collision model. Units are metres. The summit road
// descends from each of the three insertion points to a level relay yard.
const { sin, cos, hypot, PI } = Math
const turn = 2 * PI / 3
const ramp = x => Math.max(0, Math.min(1, x))
export function ground(x, z) {
  const r = hypot(x, z)
  if (r < 14) return 0
  const rough = ramp((r - 14) / 23)
  return (r - 14) * 0.153 + rough * (
    1.1 * sin(x * .128 + z * .075) + .92 * sin(z * .186 - x * .046) +
    .45 * sin(x * .275 + z * .187) + .15 * cos(x * .31 - z * .38)
  )
}
export const spawns = []
export const covers = []
for (let i = 0; i < 3; i++) {
  const a = i * turn
  spawns.push({ x: 80 * sin(a), z: 80 * cos(a) })
  // Place the same kit on each approach and swap the long axis for side spawns.
  function place(x, z, w, d, h, type) {
    covers.push({
      x: x * cos(a) + z * sin(a), z: z * cos(a) - x * sin(a),
      w: i ? d : w, d: i ? w : d, h, type
    })
  }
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
