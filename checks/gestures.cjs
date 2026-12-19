const { chromium } = require('playwright-core')
const assert = require('node:assert/strict')
const bUrl = process.argv[2] || 'http://127.0.0.1:4620/'
;(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true })
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } })
  const wait = (n) => p.waitForTimeout(n)
  const state = () => p.evaluate(() => ({ ...document.documentElement.dataset }))
  const shot = (n) => p.screenshot({ path: __dirname + '/stills/' + n + '.jpg', quality: 92 })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.goto(bUrl)
  await p.waitForSelector('html.ready')
  await wait(2000)
  for (let i = 1; i <= 7; i++) {
    await p.keyboard.down('Digit' + i)
    await wait(330)
    const { layer, touch } = await state()
    console.log('key', i, layer, touch)
    assert.equal(layer, String(i - 1))
    assert.ok(+touch > 0.8)
    await p.keyboard.up('Digit' + i)
    await wait(280)
  }
  await p.mouse.move(720, 450)
  await p.mouse.down()
  await p.mouse.move(1240, 450, { steps: 8 })
  await p.mouse.up()
  await wait(1000)
  assert.equal((await state()).layer, '-1')
  await p.locator('#sound').click()
  for (let n of [34, 68, 100]) {
    await p.evaluate((n) => scrollTo(0, ((document.documentElement.scrollHeight - innerHeight) * n) / 100), n)
    await wait(1900)
    await shot('act-' + n)
  }
  await p.keyboard.press('Home')
  await wait(2260)
  await p.emulateMedia({ reducedMotion: 'reduce' })
  for (let [width, height] of [
    [568, 320],
    [844, 390],
    [768, 1024],
    [390, 844],
  ]) {
    await p.setViewportSize({ width, height })
    await wait(410)
    await shot('rotate-' + width)
  }
  await p.locator('#about').click()
  await p.locator('.page').evaluate((page) => page.scrollTo(0, 2000))
  await p.locator('#close').click()
  assert.equal(await p.locator('#notes').isVisible(), false)
  await p.mouse.move(195, 422)
  await p.mouse.down()
  await p.mouse.move(250, 422, { steps: 10 })
  await wait(400)
  assert.ok(+(await state()).touch > 0.9)
  await p.mouse.up()
  assert.equal(await p.locator('#sound').getAttribute('aria-pressed'), 'false')
  assert.deepEqual(errors, [])
  await b.close()
  console.log('PASS')
})().catch((e) => {
  console.error(e)
  process.exit(1)
})
