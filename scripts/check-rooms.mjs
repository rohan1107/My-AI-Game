// Run with Chrome installed. Pass --live to contact PeerJS Cloud for signaling.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'

const server = await createServer({
  server: { host: '127.0.0.1', port: 0, hmr: false },
  cacheDir: 'node_modules/.vite-room-test',
})
await server.listen()
const sockets = new Map()
const live = process.argv.includes('--live')
const errors = []
let browser

async function client(context, code = '', slot = 0, callsign = '') {
  const page = await context.newPage()
  page.setDefaultTimeout(live ? 20000 : 8000)
  page.on('pageerror', e => errors.push(e.message))
  await page.route('**/room-test', route => route.fulfill({ contentType: 'text/html', body: '<title>Room test</title>' }))
  // Stand in for the public broker, but use real PeerJS and RTC data channels.
  if (!live) await page.routeWebSocket('wss://**/peerjs?**', socket => {
    const src = new URL(socket.url()).searchParams.get('id')
    sockets.set(src, socket)
    socket.onClose(() => sockets.delete(src))
    socket.onMessage(data => {
      const msg = JSON.parse(data)
      if (msg.dst) sockets.get(msg.dst)?.send(JSON.stringify({ ...msg, src }))
    })
    socket.send(JSON.stringify({ type: 'OPEN' }))
  })
  await page.goto(server.resolvedUrls.local[0] + 'room-test')
  await page.evaluate(async ({ code, slot, callsign }) => {
    const { openRoom } = await import('/src/room.js')
    const { createMatch } = await import('/src/sim.js')
    const { selectMap } = await import('/src/map.js')
    window.deploy = () => {
      selectMap(window.info.mapId)
      window.state = createMatch()
      window.room.start(window.state)
    }
    window.inputs = []
    window.room = openRoom({
      code, slot, callsign, mapId: code ? 0 : 1, onLobby: info => window.info = info, onError: reason => window.problem = reason,
      onStart: state => window.start = state, onState: state => window.update = state,
      onInput: (seat, data) => window.inputs.push([seat, data]),
    })
  }, { code, slot, callsign })
  return page
}

try {
  browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' })
  const context = await browser.newContext()
  const host = await client(context, '', 0, 'Hawk')
  await host.waitForFunction(() => window.info && !window.info.localOnly)
  const code = await host.evaluate(() => window.info.code)
  const same = await client(context, code.toLowerCase(), 0, 'Scout 2')
  await same.waitForFunction(() => window.info?.slot === 1)
  assert.equal(await same.evaluate(() => info.mapId), 1)
  await same.evaluate(() => { room.selectMap(2); room.select(8) })
  await host.waitForFunction(() => window.info.occupied.includes(8))
  assert.deepEqual(await host.evaluate(() => [info.mapId, info.callsigns[1], info.callsigns[8]]), [1, '', 'Scout 2'])
  await host.evaluate(() => room.select(8))
  assert.equal(await host.evaluate(() => window.info.slot), 0)
  const remote = await client(await browser.newContext(), code, 4, '  Nóva<1> ')
  await remote.waitForFunction(() => window.info?.slot === 4)
  assert.equal(await host.evaluate(() => info.callsigns[4]), 'Nóva1')
  await host.evaluate(() => room.selectMap(2))
  await remote.waitForFunction(() => window.info.mapId === 2)
  if (!live) assert.equal(sockets.size, 2)

  const others = await Promise.all(Array.from({ length: 6 }, () => client(context, code)))
  await host.waitForFunction(() => window.info.occupied.length === 9)
  const players = [host, same, remote, ...others]
  await Promise.all(players.map(p => p.waitForFunction(() => window.info?.occupied.length === 9)))
  const seats = await Promise.all(players.map(p => p.evaluate(() => window.info.slot)))
  assert.deepEqual(seats.sort(), [0,1,2,3,4,5,6,7,8])
  const extra = await client(context, code)
  await extra.waitForFunction(() => window.problem?.includes('full'))

  await host.evaluate(() => window.deploy())
  await Promise.all(players.map(p => p.waitForFunction(() => window.start?.players.length === 9)))
  for (const p of players) {
    assert.deepEqual(await p.evaluate(() => [start.mapId, start.callsigns[0], start.callsigns[4], start.callsigns[8]]),
      [2, 'Hawk', 'Nóva1', 'Scout 2'])
  }
  await remote.evaluate(() => room.sendInput({ fire: true }))
  await host.waitForFunction(() => window.inputs.length > 0)
  assert.deepEqual(await host.evaluate(() => inputs[0]), [4, { fire: true }])
  await host.evaluate(() => room.sendState({ ...state, time: 3 }))
  await Promise.all(players.slice(1).map(p => p.waitForFunction(() => window.update?.time === 3)))
  await remote.evaluate(() => room.close())
  await host.waitForFunction(() => window.inputs.some(([s, d]) => s === 4 && d === null))
  assert.equal(await host.evaluate(() => state.callsigns[4]), '')
  const late = await client(context, code)
  await late.waitForFunction(() => window.problem?.includes('started'))
  await host.evaluate(() => room.sendState({ ...state, winner: 2 }))
  await same.waitForFunction(() => window.update?.winner === 2)
  await host.evaluate(() => room.close())
  await same.waitForFunction(() => window.problem?.includes('lost'))
  assert.deepEqual(errors, [])
  console.log('Room checks passed for nine players, map changes, callsigns, local tabs, WebRTC, controls, snapshots and disconnects.',
    live ? 'Used PeerJS Cloud.' : 'Used a local signaling proxy.')
} finally {
  await browser?.close()
  await server.close()
}
