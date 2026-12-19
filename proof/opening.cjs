const { chromium } = require('playwright-core')
const assert = require('node:assert/strict')
const fs = require('node:fs')
;(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true })
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } })
  const url = process.argv[2] || 'http://127.0.0.1:4630/pole/'
  const evidence = { url, errors: [] }
  p.on('pageerror', (e) => evidence.errors.push(e.message))
  try {
    const requests = []
    p.on('request', (req) => {
      if (req.resourceType() === 'media' || /\.(mp3|ogg|wav|m4a)(\?|$)/i.test(req.url()))
        requests.push(req.url())
    })
    await p.goto(url)
    await p.waitForSelector('html.loaded')
    await p.mouse.wheel(0, 800)
    await p.waitForTimeout(1000)
    evidence.scrollBefore = await p.evaluate(() => scrollY)
    assert.equal(evidence.scrollBefore, 0)
    const travel = Date.now()
    await p.mouse.click(100, 300)
    await p.waitForSelector('html.ready')
    for (const n of [550, 810, 1190, 1620, 2300]) {
      await p.waitForTimeout(Math.max(0, travel + n - Date.now()))
      await p.screenshot({ path: __dirname + '/stills/rise' + n + '.jpg', quality: 94 })
    }
    assert.equal(await p.locator('#sound,audio,video').count(), 0)
    const content = await p.locator('main').innerText()
    evidence.copy = content
    assert.doesNotMatch(content, /О работе|Зажмите|Прокрутите|Ведите|Звук/)
    await p.mouse.move(720, 486)
    await p.waitForTimeout(1000)
    await p.screenshot({ path: __dirname + '/stills/near.jpg', quality: 94 })
    assert.equal(await p.locator('main h1, main #mark').count(), 0)
    assert.equal(await p.locator('#load h1').getAttribute('aria-label'), 'Поле')
    assert.equal(await p.evaluate(() => document.documentElement.dataset.progress), '0.00000')
    await p.mouse.move(160, 280)
    for (const n of [5, 13, 20, 23, 35]) {
      await p.evaluate(
        (n) => scrollTo(0, ((document.documentElement.scrollHeight - innerHeight) * n) / 100),
        n,
      )
      await p.waitForTimeout(1000)
      await p.screenshot({
        path: __dirname + '/stills/' + String(n).padStart(2, '0') + '.jpg',
        quality: 94,
      })
    }
    await p.evaluate(() => scrollTo(0, 0))
    await p.waitForTimeout(1300)
    await p.setViewportSize({ width: 844, height: 390 })
    await p.waitForTimeout(480)
    await p.screenshot({ path: __dirname + '/stills/landscape.jpg', quality: 94 })
    await p.emulateMedia({ reducedMotion: 'reduce' })
    evidence.steps = []
    for (const to of [0.13, 0.235, 0.41, 0.74, 0.9, 1, 0]) {
      await p.locator('#next').click()
      await p.waitForFunction(
        (to) => Math.abs(Number(document.documentElement.dataset.progress) - to) < 0.002,
        to,
        { timeout: 3000 },
      )
      evidence.steps.push(await p.evaluate(() => Number(document.documentElement.dataset.progress)))
    }
    evidence.audioRequests = requests
    assert.deepEqual(requests, [])
    assert.deepEqual(evidence.errors, [])
    console.log(evidence)
  } finally {
    fs.writeFileSync(__dirname + '/opening.json', JSON.stringify(evidence, null, 2))
    await b.close()
  }
})().catch((err) => {
  console.error(err)
  process.exitCode = 1
})
