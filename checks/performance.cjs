const { chromium } = require('playwright-core')
const fs = require('node:fs')
;(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true })
  const out = { chrome: b.version(), url: process.argv[2] || 'http://127.0.0.1:4620/', runs: [] }
  for (let [width, height, deviceScaleFactor] of [
    [1920, 1080, 1],
    [1440, 900, 1],
    [390, 844, 2],
  ]) {
    const p = await b.newPage({
      viewport: { width, height },
      deviceScaleFactor,
      hasTouch: width < 600,
      isMobile: width < 600,
    })
    const errors = []
    p.on('pageerror', (e) => errors.push(String(e)))
    p.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text())
    })
    await p.goto(out.url, { waitUntil: 'domcontentloaded' })
    await p.waitForSelector('html.ready', { timeout: 20000 })
    let data = await p.evaluate(() => {
      const root = document.documentElement
      const c = document.querySelector('canvas'),
        gl = c.getContext('webgl2')
      return {
        readyObserved: performance.now(),
        renderer: gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),
        info: root.dataset.render,
        bytes: performance.getEntriesByType('resource').reduce((n, r) => n + r.transferSize, 0),
      }
    })
    await p.waitForTimeout(2300)
    async function measure(type, duration) {
      return p.evaluate(
        async ({ type, duration }) => {
          const root = document.documentElement,
            c = document.querySelector('canvas')
          const dt = []
          const a = performance.now()
          let last
          while (performance.now() - a < duration) {
            const now = await new Promise((r) => requestAnimationFrame(r))
            if (type === 'scroll')
              scrollTo(
                0,
                (root.scrollHeight - innerHeight) * (0.5 - 0.5 * Math.cos(((now - a) / duration) * Math.PI)),
              )
            if (type === 'cursor')
              c.dispatchEvent(
                new PointerEvent('pointermove', {
                  clientX: innerWidth * (0.5 + 0.11 * Math.cos(now / 306)),
                  clientY: innerHeight * (0.5 + 0.285 * Math.sin(now / 385)),
                  isPrimary: true,
                  pointerType: 'mouse',
                }),
              )
            if (last !== undefined && now > last) dt.push(now - last)
            last = now
          }
          dt.sort((a, b) => a - b)
          const m = dt.reduce((a, b) => a + b) / dt.length
          return {
            type,
            n: dt.length,
            meanFPS: +(1000 / m).toFixed(1),
            p50: +dt[Math.floor(dt.length * 0.5)].toFixed(2),
            p95: +dt[Math.floor(dt.length * 0.95)].toFixed(2),
            max: +dt[dt.length - 1].toFixed(2),
            over33ms: dt.filter((x) => x > 33.34).length,
            res: [c.width, c.height],
          }
        },
        { type, duration },
      )
    }
    const metrics = [await measure('idle', 3000)]
    if (width > 600) metrics.push(await measure('cursor', 3000))
    await p.mouse.click(width * 0.5, height * 0.5)
    await p.waitForTimeout(900)
    metrics.push(await measure('scroll', 6800))
    const result = { width, height, deviceScaleFactor, ...data, metrics, errors }
    console.log(result)
    out.runs.push(result)
    await p.close()
  }
  await b.close()
  fs.writeFileSync(__dirname + '/performance.json', JSON.stringify(out, null, 2))
})().catch((e) => {
  console.error(e)
  process.exit(1)
})
