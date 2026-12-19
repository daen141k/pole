const { chromium } = require('playwright-core')
const assert = require('node:assert/strict')
;(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true })
  try {
    const page = await b.newPage({ viewport: { width: 1280, height: 720 } })
    await page.goto(process.argv[2] || 'http://127.0.0.1:4620/')
    await page.waitForSelector('html.loaded', { state: 'attached', timeout: 30000 })
    const gate = page.locator('#enter')
    await gate.waitFor({ state: 'visible' })
    assert.ok(await page.locator('main').evaluate((el) => el.inert), 'locked while waiting')
    assert.equal(await page.locator('html.ready').count(), 0)
    await page.keyboard.press('ArrowRight')
    await page.waitForTimeout(330)
    assert.equal(await page.locator('html.ready').count(), 0, 'unrelated key does not start')
    if (!(await gate.evaluate((el) => document.activeElement === el))) await page.keyboard.press('Tab')
    assert.ok(await gate.evaluate((el) => document.activeElement === el), 'entry reachable by Tab')
    await page.screenshot({ path: __dirname + '/stills/entry-keyboard.jpg', quality: 94 })
    await page.keyboard.press('Enter')
    await page.waitForSelector('html.ready', { state: 'attached', timeout: 3000 })
    await page.locator('#load').waitFor({ state: 'hidden', timeout: 2000 })
    assert.ok(await page.locator('main').evaluate((el) => !el.inert), 'unlocked after Enter')
    assert.ok(
      await page.locator('#scene').evaluate((el) => el === document.activeElement),
      'canvas focused after entry',
    )
    await page.locator('#scene').focus()
    await page.waitForTimeout(1200)
    await page.keyboard.down('Space')
    await page.keyboard.down('ArrowLeft')
    await page.waitForTimeout(425)
    await page.keyboard.up('ArrowLeft')
    await page.waitForTimeout(700)
    const touch = () => page.evaluate(() => Number(document.documentElement.dataset.touch))
    assert.ok((await touch()) > 0.98, 'Space still held after releasing direction')
    await page.keyboard.up('Space')
    await page.waitForTimeout(1050)
    assert.ok((await touch()) < 0.05, 'released')
    await page.evaluate(() => {
      window.loss = document
        .querySelector('#scene')
        .getContext('webgl2')
        .getExtension('WEBGL_lose_context')
      window.loss.loseContext()
    })
    await page.waitForSelector('#load', { state: 'visible' })
    await page.waitForTimeout(450)
    await page.evaluate(() => window.loss.restoreContext())
    await page.waitForSelector('#load', { state: 'hidden', timeout: 8500 })
    await page.waitForTimeout(1100)
    await page.screenshot({ path: __dirname + '/stills/restored.jpg' })
    console.log('Keyboard entry, focus, chord, release and WebGL recovery passed')
  } finally {
    await b.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
