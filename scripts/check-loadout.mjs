import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { maps } from '../src/profile.js'

// Test the built game or pass its deployed URL. Captures are opt-in and local.
const live = process.argv[2]?.startsWith('https://') ? process.argv[2] : ''
const server = live ? null : await preview({ preview: { port: 5153, host: '127.0.0.1' } })
let browser
const errors = []
try {
  browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome',
    args: ['--enable-unsafe-swiftshader', '--disable-background-networking'] })
  for (const [width, height] of [[1280,720], [390,844], [844,390], [320,568]]) {
    const touch = width < 1000
    const page = await browser.newPage({ viewport: {width, height}, isMobile: touch, hasTouch: touch })
    const click = selector => touch ? page.tap(selector) : page.click(selector)
    page.setDefaultTimeout(30000)
    page.on('pageerror', e => errors.push(e.message))
    page.on('console', msg => { if(msg.type() === 'error') errors.push(msg.text().slice(0,500)) })
    const capture = async name => {
      if (!process.env.FROSTLINE_CAPTURES) return
      await page.waitForTimeout(300)
      await page.screenshot({path: '.qa/' + (live?'prod':'local') + width + '-' + name + '.jpg', quality: 93})
    }
    await page.goto(live || server.resolvedUrls.local[0])
    await page.waitForSelector('#mapThumb[src]')
    await page.evaluate(() => document.fonts.ready)
    await capture('home')
    await page.locator('#callsign').pressSequentially('Fox 23')
    await page.keyboard.press('Enter')
    assert.equal(await page.locator('#roles [aria-pressed=true]').innerText(), 'RECON')
    await click('#mapPicker')
    assert.equal(await page.locator('[data-map]').count(), maps.length)
    await capture('maps')
    await click('[data-map="1"]')
    await capture('ember')
    await click('nav [data-page=settings]')
    await page.selectOption('#crosshair', 'Circle')
    await click('[aria-label="Lime"]')
    await page.fill('#crosshairSize','145')
    assert.equal(await page.textContent('[for="crosshairSize"]:is(output)'), '145%')
    assert.ok(await page.evaluate(() => {
      const el = document.getElementById('preview')
      const rgba = el.getContext('2d').getImageData(el.width/2, el.height/2, 1, 1).data
      return rgba[1] === 255 && rgba[2] < 100
    }))
    await capture('settings')
    assert.ok(await page.evaluate(() => {
      const modal = document.querySelector('dialog')
      return modal.scrollWidth <= modal.clientWidth && document.body.scrollWidth <= innerWidth
    }))
    await click('#save')
    await page.reload()
    await page.waitForSelector('#mapThumb[src]')
    assert.equal(await page.inputValue('#callsign'), 'Fox 23')
    assert.equal(await page.textContent('#mapName'), maps[1].name)

    // Repeated deployments catch stale scenes, HUD caches and WebGL resources.
    const order = touch ? (width === 390 ? [2] : []) : [1,2,0]
    for (const id of order) {
      await click('#mapPicker')
      await click('[data-map="'+id+'"]')
      await click('#roles button:nth-child('+(id+1)+')')
      await click('#deploy')
      await page.waitForSelector('#hud canvas')
      await page.waitForTimeout(950)
      assert.equal(await page.getAttribute('#view','aria-label'),maps[id].name+' battleground')
      await capture('spawn'+id)
      if (!touch) {
        await page.mouse.down()
        await page.waitForTimeout(700)
        await page.mouse.up()
        await capture('fire'+id)
        await page.keyboard.down('Tab')
        await capture('score'+id)
        await page.keyboard.up('Tab')
        await page.keyboard.press('Escape')
      } else await click('#menuKey')
      await click('#pauseSettings')
      assert.equal(await page.inputValue('#crosshair'),'Circle')
      assert.equal(await page.inputValue('#crosshairSize'),'145')
      assert.equal(await page.getAttribute('[aria-label="Lime"]','aria-pressed'),'true')
      await click('#save')
      await click('#exit')
    }
    await click('nav [data-page=settings]')
    await click('#resetSight')
    assert.equal(await page.inputValue('#crosshair'),'Cross')
    assert.equal(await page.inputValue('#crosshairSize'),'100')
    assert.equal(await page.getAttribute('[aria-label="White"]','aria-pressed'),'true')
    await page.close()
    console.log(width+'x'+height+': name, map and reticle preferences passed, '+order.length+' deployments')
    assert.deepEqual(errors,[])
  }
} finally {
  await browser?.close()
  await server?.close()
}
