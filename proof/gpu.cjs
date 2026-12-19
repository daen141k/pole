// Independent check. Wait for a WebGL fence after every rendered frame.
// The threshold includes one polling interval and compositor scheduling.
const { chromium } = require('playwright-core')
const fs = require('node:fs')
const path = require('node:path')
;(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true })
  const url = process.argv[2] || 'http://127.0.0.1:4630/pole/'
  try {
    const page = await b.newPage({ viewport: { width: 1920, height: 1080 } })
    await page.goto(url)
    await page.waitForSelector('html.loaded', { state: 'attached', timeout: 30000 })
    await page.locator('button#enter').click()
    await page.waitForSelector('html.ready', { state: 'attached', timeout: 3000 })
    await page.locator('#load').waitFor({ state: 'hidden', timeout: 2200 })
    if (await page.locator('#sound,audio,video').count()) throw new Error('Unexpected audio control')
    await page.waitForTimeout(2100)
    const data = await page.evaluate(async () => {
      const gl = document.querySelector('#scene').getContext('webgl2')
      const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2')
      const samples = [],
        fences = [],
        queue = []
      let frames = 0,
        bad = 0,
        skipped = 0,
        begin = 0,
        prev = 0
      const base = window.requestAnimationFrame.bind(window)
      const result = await new Promise((resolve) => {
        // Queue a companion callback after the site's callback.
        const track = (now) => {
          if (!begin) begin = now
          if (now <= prev) {
            base(track)
            return
          }
          if (prev) samples.push(now - prev)
          prev = now
          const elapsed = (now - begin) / 1000
          frames++
          for (let i = queue.length - 1; i >= 0; i--) {
            const [sync, stamp] = queue[i]
            const status = gl.clientWaitSync(sync, 0, 0)
            if (status === gl.TIMEOUT_EXPIRED) continue
            if (status === gl.WAIT_FAILED) bad++
            else fences.push(now - stamp)
            gl.deleteSync(sync)
            queue.splice(i, 1)
          }
          if (queue.length < 8) {
            const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
            if (sync) {
              gl.flush()
              queue.push([sync, now])
            } else bad++
          } else skipped++
          const x = Math.min(1, elapsed / 7.2)
          scrollTo(
            0,
            (0.5 - 0.5 * Math.cos(Math.PI * x)) * (document.documentElement.scrollHeight - innerHeight),
          )
          if (elapsed < 8.2) {
            base(track)
            return
          }
          for (const [sync] of queue) gl.deleteSync(sync)
          const summary = (a) => {
            a.sort((x, y) => x - y)
            const rank = (q) => +a[Math.floor(q * a.length)]?.toFixed(2)
            return {
              count: a.length,
              median: rank(0.5),
              p95: rank(0.95),
              p99: rank(0.99),
              max: rank(0.9999),
            }
          }
          resolve({
            seconds: elapsed,
            frames,
            callbacksPerSecond: (frames - 1) / elapsed,
            completedFencesPerSecond: fences.length / elapsed,
            skipped,
            bad,
            stillQueued: queue.length,
            intervalMS: summary(samples),
            fenceDetectedAfterMs: summary(fences),
            timerAvailable: !!timer,
            progress: document.documentElement.dataset.progress,
          })
        }
        base(track)
      })
      return result
    })
    console.log(data)
    fs.writeFileSync(path.join(__dirname, 'gpu.json'), JSON.stringify({ url, ...data }, null, 2))
  } finally {
    await b.close()
  }
})().catch((err) => {
  console.error(err)
  process.exitCode = 1
})
