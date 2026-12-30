import {cleanName,validMap} from './profile.js'

export const $ = id => document.getElementById(id)
export const names = ['Recon', 'Assault', 'Medic']
export const teams = ['Viper', 'Talon', 'Lynx']
export const colors = ['#58dbff', '#ff6141', '#ffc44b']
export const powers = ['Scan drone', 'Focus', 'Trauma pulse']
export const reticles = ['Cross','Dot','Circle','T','Chevron']
export const inks = {White:'#ffffff', Lime:'#a4ff31', Cyan:'#4ceaff', Yellow:'#ffdf38', Red:'#ff413d', Pink:'#ff67d9'}
export const options = {
  volume: .55, muted:false, sensitivity: 1, aimSensitivity: 1, detail: 'Auto', blur:true,
  callsign: '', mapId: 0, crosshair:'Cross', crosshairColor:inks.White, crosshairSize:1,
}
try {
  const saved = JSON.parse(localStorage.frostline)
  for(const key in options) if(typeof options[key] === typeof saved[key]) options[key] = saved[key]
} catch { /* Preferences are optional in private sessions. */ }
options.callsign = cleanName(options.callsign)
options.mapId = validMap(options.mapId)
if(!reticles.includes(options.crosshair))options.crosshair='Cross'
if(!Object.values(inks).includes(options.crosshairColor))options.crosshairColor=inks.White
options.crosshairSize=Math.min(2,Math.max(.5,options.crosshairSize))
export function persist() {
  try { localStorage.frostline = JSON.stringify(options) } catch { /* No storage. */ }
}
