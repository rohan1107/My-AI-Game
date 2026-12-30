import { cleanName, playerName, validMap } from './profile.js'

const seats = Array.from({ length: 9 }, (_, i) => i)
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const id = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => alphabet[b % 32]).join('')
const noop = () => {}
const expiry = 15000

// One host owns all seat assignments and match state. Joiners send controls
// only. A transport is bound to a seat here, never by a field in an input.
export function openRoom({
  code = '', slot = 0, callsign = '', mapId = 0, onLobby = noop, onStart = noop, onInput = noop,
  onState = noop, onError = noop, onStatus = noop,
}) {
  code = code.trim().toUpperCase()
  const host = !code
  if (host) code = id(6)
  if (!seats.includes(slot)) slot = 0
  callsign = cleanName(callsign)
  mapId = validMap(mapId)
  const roomId = 'frostline-v2-' + code
  const self = host ? 'host' : id(16)
  const guests = new Map()
  let peer, local, server, discovery, signalTimeout, match
  let closed = false, started = false, online = false, joined = false, warned = false
  let sequence = 0
  const opened = Date.now()

  function close() {
    if (closed) return
    closed = true
    window.removeEventListener('pagehide', close)
    clearTimeout(discovery)
    clearTimeout(signalTimeout)
    clearInterval(heartbeat)
    if (host) {
      for (const link of guests.values()) link.send({ type: 'leave' })
    } else server?.send({ type: 'leave' })
    local?.close()
    peer?.destroy()
    guests.clear()
  }

  function fail(message) {
    if (closed) return
    close()
    onError(message)
  }

  function roster() {
    const names = seats.map(() => '')
    names[slot] = playerName(callsign, slot)
    for (const guest of guests.values()) names[guest.slot] = playerName(guest.callsign, guest.slot)
    return names
  }

  function lobby() {
    if (closed || started) return
    const occupied = [slot, ...Array.from(guests.values(), g => g.slot)].sort((a, b) => a - b)
    const info = { code, occupied, mapId, callsigns: roster(), localOnly: !online }
    for (const g of guests.values()) g.send({ type: 'lobby', ...info, slot: g.slot })
    onLobby({ ...info, slot, host: true })
  }

  function lost(link) {
    if (closed) return
    if (link === server) return fail('Connection to the host was lost.')
    if (guests.get(link.id) !== link) return
    guests.delete(link.id)
    link.close()
    if (started) {
      match.callsigns[link.slot] = ''
      onInput(link.slot, null)
    } else lobby()
  }

  const free = s => seats.includes(s) && s !== slot && !Array.from(guests.values()).some(g => g.slot === s)

  function hostMessage(link, msg) {
    if (!guests.has(link.id)) {
      if (msg.type !== 'join') return
      if (started || guests.size >= 8) {
        link.send({ type: 'reject', reason: started ? 'started' : 'full' })
        setTimeout(link.close, 500)
        return
      }
      const team = seats.includes(msg.slot) ? Math.floor(msg.slot / 3) : -1
      link.callsign = cleanName(msg.callsign)
      link.slot = free(msg.slot) ? msg.slot :
        seats.find(s => free(s) && Math.floor(s / 3) === team) ?? seats.find(free)
      guests.set(link.id, link)
      lobby()
    } else if (!started && msg.type === 'select') {
      if (free(msg.slot)) link.slot = msg.slot
      lobby()
    } else if (started && msg.type === 'input' && msg.data && typeof msg.data === 'object') {
      onInput(link.slot, msg.data)
    }
  }

  function guestMessage(msg) {
    if (msg.type === 'reject') return fail(msg.reason === 'full' ? 'Room is full.' : 'Match already started.')
    if (!started && msg.type === 'lobby') {
      if (!seats.includes(msg.slot) || !Array.isArray(msg.occupied) || !msg.occupied.every(s => seats.includes(s))
          || validMap(msg.mapId) !== msg.mapId || !Array.isArray(msg.callsigns)) {
        return fail('Incompatible room. Ask the host to refresh.')
      }
      joined = true
      slot = msg.slot
      mapId = msg.mapId
      const callsigns = seats.map(i => msg.occupied.includes(i) ? playerName(msg.callsigns[i], i) : '')
      onLobby({ code, slot, mapId, callsigns, occupied: msg.occupied, host: false, localOnly: !!msg.localOnly })
    } else if (joined && !started && msg.type === 'start') {
      if (msg.data?.mapId !== mapId) return fail('Map mismatch. Ask the host to refresh.')
      started = true
      onStart(msg.data)
    } else if (started && msg.type === 'state') onState(msg.data)
  }

  function receive(link, msg) {
    if (closed || !msg || typeof msg !== 'object') return
    link.seen = Date.now()
    if (msg.type === 'leave') return lost(link)
    if (msg.type === 'ping') return
    if (msg.type === 'state' || msg.type === 'input') {
      if (!Number.isSafeInteger(msg.seq) || msg.seq <= (link.seq ?? 0)) return
      link.seq = msg.seq
    }
    if (host) hostMessage(link, msg)
    else if (server === link) guestMessage(msg)
  }

  function connect(link) {
    server = link
    link.seen = Date.now()
    link.send({ type: 'join', slot, callsign })
  }

  // Probe before reserving a seat. A late response after WebRTC starts must
  // never create a second player. BroadcastChannel also works without a network.
  function localLink(to) {
    return {
      id: to, close: noop,
      send: msg => local.postMessage({ to, from: self, msg }),
    }
  }

  function localMessage({ data }) {
    if (closed || data?.to !== self) return
    const { from, msg } = data
    if (host) {
      if (typeof from !== 'string' || from === 'host') return
      const link = guests.get(from) ?? localLink(from)
      if (msg?.type === 'probe') link.send({ type: 'found' })
      else receive(link, msg)
    } else if (from === 'host') {
      if (server) receive(server, msg)
      else if (msg?.type === 'found') {
        clearTimeout(discovery)
        connect(localLink('host'))
      }
    }
  }

  function attach(conn) {
    if (!conn) return fail('Could not reach the host.')
    let fast
    const link = {
      id: conn,
      close: () => conn.close(),
      send(msg, transient = false) {
        if (!conn.open) return
        const channel = transient && fast?.readyState === 'open' ? fast : conn.dataChannel
        if (transient && channel.bufferedAmount > 32768) return
        try { channel.send(JSON.stringify(msg)) } catch { lost(link) }
      },
    }
    function parse(data) {
      if (typeof data !== 'string' || data.length > (host ? 2048 : 65536)) return
      let message
      try { message = JSON.parse(data) } catch { return }
      receive(link, message)
    }
    conn.on('close', () => lost(link))
    conn.on('error', () => lost(link))
    conn.on('data', parse)
    conn.on('open', () => {
      if (closed) return conn.close()
      // PeerJS handles reliable room control. A separate negotiated channel
      // lets stale snapshots expire without delaying the next update.
      try {
        fast = conn.peerConnection.createDataChannel('ticks', {
          negotiated: true, id: 2, ordered: false, maxRetransmits: 0,
        })
        fast.onmessage = e => parse(e.data)
      } catch { /* Use the ordered channel with the same backpressure limit. */ }
      if (!host) connect(link)
    })
  }

  function unavailable() {
    if (closed || started || warned || (!host && joined)) return
    clearTimeout(signalTimeout)
    if (!host) return fail('Could not reach the host. Check the code and network.')
    if (!local) return fail('Online rooms are unavailable on this network.')
    if (online) {
      online = false
      lobby()
    }
    warned = true
    onStatus('Online invites unavailable. Other tabs in this browser can still join.')
  }

  async function signal() {
    if (closed || started) return
    // Switch entirely to WebRTC if the local probe was unanswered.
    if (!host) {
      local?.close()
      local = null
    }
    try {
      const { Peer } = await import('peerjs')
      if (closed || started) return
      peer = new Peer(host ? roomId : 'frostline-guest-' + self, { secure: true })
    } catch { return unavailable() }
    peer.on('error', e => {
      if (closed || started) return
      if (e.type === 'unavailable-id') return fail('Invite code in use. Create another room.')
      if (!host || !peer.open) unavailable()
    })
    peer.on('disconnected', unavailable)
    peer.on('connection', conn => {
      if (host && conn.serialization === 'raw') attach(conn)
      else conn.close()
    })
    peer.on('open', () => {
      if (closed || started) return
      clearTimeout(signalTimeout)
      if (host) {
        online = true
        if (warned) onStatus('')
        warned = false
        lobby()
      } else attach(peer.connect(roomId, { serialization: 'raw', reliable: true }))
    })
  }

  const heartbeat = setInterval(() => {
    const now = Date.now()
    if (!host && !joined && now - opened > expiry) return fail('Host did not respond. Check the room code.')
    for (const link of host ? guests.values() : server ? [server] : []) {
      if (now - link.seen > expiry) lost(link)
      else link.send({ type: 'ping' })
    }
  }, 2000)
  window.addEventListener('pagehide', close)
  queueMicrotask(() => {
    if (closed) return
    if (!/^[A-Z0-9]{6}$/.test(code)) return fail('Enter the six-character invite code.')
    try {
      local = new BroadcastChannel(roomId)
      local.onmessage = localMessage
    } catch { /* WebRTC is also usable when browser storage is isolated. */ }
    if (host) {
      signalTimeout = setTimeout(unavailable, 6000)
      if (local) lobby()
      signal()
    } else if (local) {
      localLink('host').send({ type: 'probe' })
      discovery = setTimeout(signal, 350)
    } else signal()
  })

  return {
    close,
    select(s) {
      if (closed || started || !seats.includes(s)) return
      if (!host) return server?.send({ type: 'select', slot: s })
      if (free(s)) slot = s
      lobby()
    },
    selectMap(id) {
      if (closed || started || !host || id !== validMap(id)) return
      mapId = id
      lobby()
    },
    start(state) {
      if (closed || started || !host) return
      if (state.mapId !== mapId) return fail('Map mismatch. Please reopen the room.')
      state.callsigns = roster()
      match = state
      started = true
      for (const g of guests.values()) g.send({ type: 'start', data: state })
      onStart(state)
    },
    sendInput(data) {
      if (!host && started && !closed) server.send({ type: 'input', seq: ++sequence, data }, true)
    },
    sendState(data) {
      if (!host || !started || closed) return
      const msg = { type: 'state', seq: ++sequence, data }
      for (const g of guests.values()) g.send(msg, !(data.winner >= 0))
    },
  }
}
