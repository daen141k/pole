// node proof/performance.cjs http://127.0.0.1:4620/pole/
// Chrome rAF intervals on this computer, including an emulated phone profile.
// No video encoder or screenshots run during the measurements.
const { chromium } = require('playwright-core')
const fs = require('node:fs')
const path = require('node:path')
const url = process.argv[2] || 'http://127.0.0.1:4620/'
const report = { url, start: new Date(), runs: [] }
function save() {
  fs.writeFileSync(path.join(__dirname, 'performance.json'), JSON.stringify(report, null, 2))
}

async function sample(page, type, duration) {
  return page.evaluate(
    async ({ type, duration }) => {
      const root = document.documentElement
      const canvas = document.querySelector('#scene')
      const resolution = () => [canvas.width, canvas.height]
      const resStart = resolution()
      const frame = () => new Promise((resolve) => requestAnimationFrame(resolve))
      const times = []
      const first = await frame()
      let last = first,
        peakTouch = 0
      while (last - first < duration) {
        const t = await frame()
        if (t <= last) continue
        times.push(t - last)
        last = t
        peakTouch = Math.max(peakTouch, Number(root.dataset.touch || '0'))
        if (type === 'scroll') {
          const u = Math.min(1, (t - first) / duration)
          window.scrollTo(0, (root.scrollHeight - innerHeight) * (0.5 - 0.5 * Math.cos(Math.PI * u)))
        }
      }
      times.sort((a, b) => a - b)
      const percentile = (q) => +times[Math.ceil(times.length * q) - 1].toFixed(2)
      return {
        type,
        n: times.length,
        durationMs: +(last - first).toFixed(2),
        meanFPS: +((times.length * 1000) / (last - first)).toFixed(1),
        p50: percentile(0.5),
        p95: percentile(0.95),
        p99: percentile(0.99),
        max: percentile(1),
        over33ms: times.filter((dt) => dt > 33.34).length,
        resStart,
        res: resolution(),
        peakTouch,
        progress: Number(root.dataset.progress),
      }
    },
    { type, duration },
  )
}

async function drag(page, width, height, mobile) {
  const x = width * 0.5,
    y = height * 0.55
  const cdp = mobile ? await page.context().newCDPSession(page) : null
  const touch = (type, px) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: type === 'touchEnd' ? [] : [{ x: px, y, id: 1 }],
    })
  if (mobile) await touch('touchStart', x)
  else {
    await page.mouse.move(x, y)
    await page.mouse.down()
  }
  try {
    const now = Date.now()
    const duration = 3400
    const measure = sample(page, 'drag', duration)
    while (Date.now() - now < duration) {
      const u = (Date.now() - now) / duration
      const px = x + width * 0.21 * Math.sin(u * Math.PI * 2)
      if (mobile) await touch('touchMove', px)
      else await page.mouse.move(px, y)
      await page.waitForTimeout(12)
    }
    return await measure
  } finally {
    if (mobile) {
      await touch('touchEnd')
      await cdp.detach()
    } else await page.mouse.up()
  }
}

async function profile(browser, width, height, deviceScaleFactor) {
  const mobile = width < 600
  const page = await browser.newPage({
    viewport: { width, height },
    deviceScaleFactor,
    hasTouch: mobile,
    isMobile: mobile,
  })
  const errors = []
  const run = { width, height, deviceScaleFactor, emulatedMobile: mobile, errors, metrics: [] }
  report.runs.push(run)
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('html.loaded', { state: 'attached', timeout: 30000 })
    run.loadedObserved = await page.evaluate(() => Math.round(performance.now()))
    const enter = page.locator('#enter')
    if (mobile) await enter.tap()
    else await enter.click()
    await page.waitForSelector('html.ready', { state: 'attached', timeout: 3000 })
    Object.assign(
      run,
      await page.evaluate(() => {
        const gl = document.querySelector('#scene').getContext('webgl2')
        const ext = gl.getExtension('WEBGL_debug_renderer_info')
        const [triangles, calls, geometries, textures] = JSON.parse(
          document.documentElement.dataset.render,
        )
        return {
          readyObserved: Math.round(performance.now()),
          renderer: gl.getParameter(ext?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER),
          info: { triangles, calls, geometries, textures },
          bytes: performance.getEntriesByType('resource').reduce((n, r) => n + r.transferSize, 0),
        }
      }),
    )
    await page.locator('#load').waitFor({ state: 'hidden', timeout: 2200 })
    await page.waitForTimeout(2400)
    if (await page.locator('#sound,audio,video').count()) errors.push('Unexpected audio control')
    run.metrics.push(await sample(page, 'idle', 3000))
    const held = await drag(page, width, height, mobile)
    run.metrics.push(held)
    if (!(held.peakTouch > 0.5)) errors.push('Drag did not activate magnet')
    await page.waitForTimeout(1000)
    run.metrics.push(await sample(page, 'scroll', 6800))
    await page.waitForTimeout(1150)
    run.finalProgress = await page.evaluate(() => Number(document.documentElement.dataset.progress))
    if (!(run.finalProgress > 0.99)) errors.push('Scroll did not reach end')
    console.log(
      width,
      height,
      run.metrics.map((m) => [m.type, m.meanFPS, m.p95, m.res]),
    )
  } catch (e) {
    errors.push(e.message)
    console.error(width, e.message)
  } finally {
    await page.close()
    save()
  }
}

;(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true })
  report.chrome = browser.version()
  try {
    for (const spec of [
      [1920, 1080, 1],
      [1440, 900, 1],
      [390, 844, 2],
    ])
      await profile(browser, ...spec)
  } finally {
    await browser.close()
    report.end = new Date()
    save()
  }
  if (report.runs.some((run) => run.errors.length)) process.exitCode = 1
})().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
