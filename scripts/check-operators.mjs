// Run with Chrome installed: node scripts/check-operators.mjs [--export]
// Outputs go to .qa/. Each optional GLB is an assembled pose, with the
// animated pivots preserved and standard materials for use outside the game.
import { mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'

await mkdir('.qa', { recursive: true })
// Let Vite resolve the exact Three build, add-ons and local fonts the game uses.
await writeFile('.qa/operators.html', `<!doctype html><link rel="icon" href="data:,"><script type="module">
  import * as T from 'three'
  import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
  import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
  import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
  import '@fontsource/barlow-condensed/latin-700.css'
  import { createActors } from '/src/actors.js'
  import { createMatch } from '/src/sim.js'
  import { selectMap } from '/src/map.js'
  import { names } from '/src/common.js'
  Object.assign(window, { T, RoomEnvironment, GLTFExporter, GLTFLoader, createActors, createMatch, selectMap, names })
</script>`)
const server = await createServer({
  server: { host: '127.0.0.1', port: 0, hmr: false }, cacheDir: '.qa/.vite-operators',
})
const errors = []
let browser
try {
  await server.listen()
  browser = await chromium.launch({
    channel: process.env.CHROME_CHANNEL || 'chrome', args: ['--enable-unsafe-swiftshader'],
  })
  const page = await browser.newPage()
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', m => { if (m.type() === 'error') errors.push(m.location().url + ' ' + m.text()) })
  await page.goto(server.resolvedUrls.local[0] + '.qa/operators.html')
  assert.deepEqual(errors, [])
  const roles = await page.evaluate(checkPoses)
  const images = await page.evaluate(studio)
  for (const [path, url] of Object.entries(images)) await save(path, url)
  if (process.argv.includes('--export')) {
    for (const [i, role] of roles.entries()) await save(role.toLowerCase() + '.glb', await page.evaluate(exportPose, i))
  }
  assert.deepEqual(errors, [])
  console.log('All nine operator rigs passed. See .qa/operators.jpg and .qa/operators-small.jpg.')
} finally {
  await browser?.close()
  await server.close()
}

async function save(file, url) {
  await writeFile('.qa/' + file, Buffer.from(url.split(',')[1], 'base64'))
}

function checkPoses() {
  const scene = new T.Scene()
  const actors = createActors(scene), { players } = createMatch()
  const checked = new Set()
  if (actors.length !== 9) throw Error('Expected nine operator rigs')
  window.roots = actors.map((actor, id) => {
    const { root } = actor
    if (root?.parent !== scene) throw Error('Missing operator root ' + id)
    const base = { ...players[id], x: 0, y: 0, z: 0, yaw: 0, pitch: 0 }
    let count = 0, time = 0
    function pose(label, changes = {}, hide = false, frames = 24) {
      const p = { ...base, ...changes }
      for (let f = 0; f < frames; f++) {
        // Displacement, not just the moving flag, drives the stride.
        if (p.moving) p.z -= .1
        actor.update(p, 1 / 60, time += 1 / 60, p.yaw, id < 3, hide)
      }
      const fail = message => { throw Error(`Operator ${id}, ${label}: ${message}`) }
      if (root.visible !== !(hide || p.respawn)) fail('unexpected visibility')
      if (!root.visible) return
      root.updateMatrixWorld(true)
      let meshes = 0
      root.traverseVisible(node => {
        if (!node.isMesh) return
        if (!node.matrixWorld.elements.every(Number.isFinite)) fail('invalid transform')
        if (!node.material || !node.geometry.attributes.position.count) fail('missing geometry or material')
        if (!checked.has(node.geometry)) {
          for (const attr of Object.values(node.geometry.attributes)) {
            if (!attr.array.every(Number.isFinite)) fail('invalid vertex data')
          }
          checked.add(node.geometry)
        }
        if (!node.geometry.boundingBox) node.geometry.computeBoundingBox()
        if (node.geometry.boundingBox.isEmpty()) fail('empty geometry')
        meshes++
      })
      count ||= meshes
      if (!count || count !== meshes) fail('lost a mesh')
      const bounds = new T.Box3().setFromObject(root)
      const size = bounds.getSize(new T.Vector3())
      const muzzle = actor.muzzle()
      if (![...size, ...muzzle].every(Number.isFinite) || size.length() > 4 ||
          muzzle.distanceTo(root.position) > 3) fail('invalid bounds or muzzle')
      const gun = root.getObjectByName('Weapon')
      const tip = gun.worldToLocal(muzzle)
      if (Math.abs(gun.geometry.boundingBox.min.z - tip.z) > .003) fail('shot origin missed barrel')
      if (!p.weapon && -tip.z < .8) fail('expected a full-length rifle as the primary')
      for (const side of ['Left', 'Right']) {
        const hand = root.getObjectByName(side + 'Hand')
        const wrist = root.getObjectByName(side + 'Forearm')
        if (hand.parent !== gun) fail(side + ' grip is detached')
        const end = wrist.localToWorld(new T.Vector3(0, -.291, 0))
        const palm = hand.getWorldPosition(new T.Vector3())
        if (end.distanceTo(palm) > .09) fail(side + ' wrist is too far from glove')
      }
      if (label === 'idle' && (size.y < 1.55 || size.y > 2.1)) fail('standing height outside playable range')
      return size.y
    }
    const height = pose('idle')
    if (pose('crouch', { crouch: true }) >= height) throw Error('Crouching did not lower the model')
    pose('sprint', { moving: true, sprint: true })
    for (let weapon = 1; weapon < base.ammo.length; weapon++) pose('swap', { weapon })
    actor.kick()
    pose('fire', { pitch: .3 }, false, 1)
    pose('reload', { reload: 1 })
    pose('aid', { help: (id + 1) % 9 })
    pose('down', { hp: 0, down: 3 })
    pose('respawn', { hp: 0, respawn: 2 })
    pose('redeploy')
    pose('raise sights', { aim: true })
    pose('look up', { aim: true, pitch: 1.3 })
    pose('look down', { pitch: -1.3 })
    pose('local scope', { aim: true }, true)
    pose('turn', { yaw: 1.7 })
    pose('idle')
    return root
  })
  return names
}

async function studio() {
  await document.fonts.load('700 42px "Barlow Condensed"')
  const sheet = document.createElement('canvas'), ctx = sheet.getContext('2d')
  const w = 700, h = 1120, header = 120, portrait = 650
  sheet.width = 3 * w
  sheet.height = header + 2 * h + portrait
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true })
  renderer.setSize(w, h)
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.16
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  const scene = new T.Scene(), camera = new T.OrthographicCamera(-.68, .68, 1.088, -1.088, .01, 30)
  scene.environment = new T.PMREMGenerator(renderer).fromScene(new RoomEnvironment()).texture
  scene.environmentIntensity = .45
  scene.add(new T.HemisphereLight(0xe0efff, 0x836b58, .95))
  const key = new T.DirectionalLight(0xffe7ca, 3.6), rim = new T.DirectionalLight(0xabdeff, 5.2)
  key.position.set(-2, 4, 3)
  key.castShadow = true
  key.shadow.mapSize.set(1536, 1536)
  Object.assign(key.shadow.camera, { left: -2, right: 2, top: 2, bottom: -2, far: 12 })
  key.shadow.normalBias = .008
  key.shadow.bias = -.00025
  rim.position.set(3, 3, -3)
  const floor = new T.Mesh(new T.PlaneGeometry(30, 30), new T.ShadowMaterial({ opacity: .38 }))
  floor.rotation.x = -Math.PI / 2
  floor.receiveShadow = true
  scene.add(floor, key, rim)
  camera.position.set(0, 1.85, 6)
  camera.lookAt(0, .9, 0)
  ctx.fillStyle = '#121c24'
  ctx.fillRect(0, 0, sheet.width, sheet.height)
  ctx.font = '700 44px "Barlow Condensed"'
  ctx.textBaseline = 'middle'
  ctx.letterSpacing = '5px'
  for (let i = 0; i < 3; i++) {
    const root = roots[i]
    scene.add(root)
    ctx.fillStyle = '#ff782d'
    ctx.fillRect(w * i + 54, 40, 6, 40)
    ctx.fillStyle = '#e5edf4'
    ctx.fillText(names[i].toUpperCase(), w * i + 90, 60)
    for (let row = 0; row < 3; row++) {
      const y = header + row * h
      const detail = row === 2
      selectMap(detail ? (i === 1 ? 1 : 2) : 0)
      ctx.save()
      ctx.translate(i * w, y)
      ctx.beginPath()
      ctx.rect(1, 1, w - 2, (detail ? portrait : h) - 2)
      ctx.clip()
      const steel = ctx.createRadialGradient(w * .48, h * .41, 0, w * .48, h * .41, h * .79)
      steel.addColorStop(0, '#75828b')
      steel.addColorStop(.67, '#3e4c56')
      steel.addColorStop(1, '#26313a')
      ctx.fillStyle = steel
      ctx.fillRect(0, 0, w, h)
      root.rotation.y = detail ? Math.PI + .7 : row ? .51 : Math.PI + .51
      root.position.x = detail ? -.08 : row ? .04 : -.04
      floor.position.y = new T.Box3().setFromObject(root, true).min.y
      ctx.save()
      ctx.translate(w / 2 + root.position.x * w / 1.36, h * .914)
      ctx.scale(1, .18)
      const contact = ctx.createRadialGradient(0, 0, 0, 0, 0, 232)
      contact.addColorStop(0, '#03060cb3')
      contact.addColorStop(1, '#03060c00')
      ctx.fillStyle = contact
      ctx.fillRect(-235, -235, 470, 470)
      ctx.restore()
      camera.zoom = detail ? 1.96 : 1
      camera.position.y = detail ? 2.13 : 1.85
      camera.lookAt(0, detail ? 1.465 : .9, 0)
      camera.updateProjectionMatrix()
      renderer.render(scene, camera)
      ctx.drawImage(renderer.domElement, 0, detail ? (portrait - h) / 2 : 0)
      ctx.restore()
    }
    root.rotation.y = root.position.x = 0
    scene.remove(root)
  }
  selectMap(0)
  const small = document.createElement('canvas')
  small.width = sheet.width / 2
  small.height = sheet.height / 2
  small.getContext('2d').drawImage(sheet, 0, 0, small.width, small.height)
  return { 'operators.jpg': sheet.toDataURL('image/jpeg', .96), 'operators-small.jpg': small.toDataURL('image/jpeg', .92) }
}

async function exportPose(i) {
  const model = roots[i].clone()
  model.name = 'Frostline_' + names[i]
  // The in-game shader branches on a per-vertex surface ID. Rebuild these
  // surfaces as portable glTF material groups, sharing the mesh vertices.
  const { uniformTexture, dyes } = await import('/src/operator/materials.js')
  const { data, width, height } = uniformTexture().image
  function textile(camo) {
    const pixels = new Uint8Array(data.length)
    const srgb = n => Math.min(255, Math.round(255 * (1.055 * n ** (1 / 2.4) - .055)))
    for (let j = 0; j < data.length; j += 4) {
      const ink = dyes[0][Math.round(data[j] / 64)], grain = .18 + data[j + 1] / 255
      for (let i = 0; i < 3; i++) pixels[j + i] = srgb(grain * (camo ? ink[i] : 1))
      pixels[j + 3] = 255
    }
    const texture = new T.DataTexture(pixels, width, height)
    texture.wrapS = texture.wrapT = T.RepeatWrapping
    texture.colorSpace = T.SRGBColorSpace
    texture.magFilter = T.LinearFilter
    texture.minFilter = T.LinearMipmapLinearFilter
    texture.generateMipmaps = true
    texture.needsUpdate = true
    return texture
  }
  const materials = [
    { name: 'Ripstop', map: textile(false) }, { name: 'Snow camo', map: textile(true) },
    { name: 'Hardware', metalness: .56, roughness: .4 },
    { name: 'Optics', metalness: .42, roughness: .13 }, { name: 'Unit tape' },
    { name: 'Skin and hair', roughness: .69 },
  ].map(props => new T.MeshStandardMaterial({ vertexColors: true, roughness: .86, ...props }))
  model.traverse(node => {
    if (!node.isMesh || !node.geometry.attributes.kit) return
    const g = node.geometry = node.geometry.clone()
    const batches = materials.map(() => [])
    const { kit, color } = g.attributes
    for (const idx of g.index.array) batches[kit.getX(idx)].push(idx)
    for (let j = 0; j < color.array.length; j++) color.array[j] = Math.min(1, color.array[j])
    g.deleteAttribute('kit')
    g.clearGroups()
    g.setIndex(batches.flat())
    let start = 0
    node.material = []
    for (const [k, batch] of batches.entries()) {
      if (!batch.length) continue
      g.addGroup(start, batch.length, node.material.length)
      node.material.push(materials[k])
      start += batch.length
    }
  })
  const file = await new GLTFExporter().parseAsync(model, { binary: true })
  const { scene, parser } = await new GLTFLoader().parseAsync(file, '')
  if (!parser.json.images?.length || parser.json.images.some(img => img.uri)) throw Error('Expected embedded textures')
  const original = new T.Box3().setFromObject(model, true)
  const loaded = new T.Box3().setFromObject(scene, true)
  if (loaded.isEmpty() || !Number.isFinite(loaded.max.y) ||
      loaded.min.distanceTo(original.min) > .001 || loaded.max.distanceTo(original.max) > .001) {
    throw Error('GLB dimensions changed on import')
  }
  scene.traverse(node => {
    if (node.isMesh && !node.material?.isMeshStandardMaterial) throw Error('Missing GLB material')
  })
  const reader = new FileReader()
  return new Promise((resolve, reject) => {
    reader.onload = () => resolve(reader.result)
    reader.onerror = reject
    reader.readAsDataURL(new Blob([file]))
  })
}
