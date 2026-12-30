export const maps = [
  { name: 'Kestrel Ridge', site: 'Alpine relay', art: 'alpine', view: 'ridge', description: 'Cross exposed snowfields to reach a fortified summit.' },
  { name: 'Ember Canyon', site: 'Desert mine', art: 'ember', view: 'canyon', description: 'Flank through sandstone terraces beneath the derricks.' },
  { name: 'Pinefall Valley', site: 'Forest station', art: 'pinefall', view: 'valley', description: 'Use the pines for cover on the approach to the watchtower.' },
]

export const validMap = id => Number.isInteger(id) && id >= 0 && id < maps.length ? id : 0

// Names travel with the player between seats. Empty slots are reserved for bots.
export function cleanName(value) {
  if (typeof value !== 'string') return ''
  return Array.from(value.normalize('NFC').replace(/[^\p{L}\p{M}\p{N} ._'-]/gu, '').trim().replace(/ +/g, ' '))
    .slice(0, 14).join('').trim()
}
export const playerName = (name, slot) => cleanName(name) || 'Operator ' + (slot + 1)
