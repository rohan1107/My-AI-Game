export const $ = id => document.getElementById(id)
export const names = ['Recon', 'Assault', 'Medic']
export const teams = ['Viper', 'Talon', 'Lynx']
export const colors = ['#58dbff', '#ff6141', '#ffc44b']
export const powers = ['Scan drone', 'Focus', 'Trauma pulse']
export const options = {volume: .55, muted:false, sensitivity: 1, aimSensitivity: 1, detail: 'Auto', blur:true}
try {
  const saved = JSON.parse(localStorage.frostline)
  for(const key in options) if(typeof options[key] === typeof saved[key]) options[key] = saved[key]
} catch { /* Preferences are optional in private sessions. */ }
export function persist() {
  try { localStorage.frostline = JSON.stringify(options) } catch { /* No storage. */ }
}
