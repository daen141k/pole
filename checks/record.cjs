// Record the actual Chrome viewport and the same session's Web Audio master.
const { chromium } = require('playwright-core')
const fs = require('node:fs')
const path = require('node:path')
const dir = path.resolve('.work/palim')
;(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true })
  const size = { width: 1440, height: 900 }
  const p = await b.newPage({ viewport: size, recordVideo: { dir, size } })
  const saved = Date.now()
  const wait = (ms) => p.waitForTimeout(ms)
  p.on('pageerror', console.error)
  await p.addInitScript(() => {
    const original = AudioNode.prototype.connect
    AudioNode.prototype.connect = function (o, ...args) {
      if (o === this.context.destination && !window.recording) {
        const target = this.context.createMediaStreamDestination()
        original.call(this, target)
        window.chunks = []
        window.recording = new MediaRecorder(target.stream, {
          mimeType: 'audio/webm;codecs=opus',
          audioBitsPerSecond: 192000,
        })
        recording.ondataavailable = (e) => chunks.push(e.data)
        window.began = Date.now()
        recording.start(500)
      }
      return original.call(this, o, ...args)
    }
  })
  await p.goto(process.argv[2] || 'http://127.0.0.1:4622/lacuna/')
  await p.waitForSelector('html.ready', { timeout: 30000 })
  const ready = Date.now()
  await wait(2650)
  await p.mouse.click(1008, 564)
  await wait(800)
  async function glide(x, y, x2, y2, ms) {
    const t0 = Date.now()
    while (Date.now() < t0 + ms) {
      const u = 0.5 - 0.5 * Math.cos((Math.PI * (Date.now() - t0)) / ms)
      await p.mouse.move(x + (x2 - x) * u, y + (y2 - y) * u)
      await wait(15)
    }
  }
  async function move(target, ms) {
    await p.evaluate(
      async ({ target, ms }) => {
        const d = document.documentElement.scrollHeight - innerHeight,
          from = scrollY / d
        const a = performance.now()
        await new Promise((resolve) => {
          const step = (now) => {
            const u = Math.min(1, (now - a) / ms)
            scrollTo(0, d * (from + (target - from) * (0.5 - 0.5 * Math.cos(Math.PI * u))))
            if (u >= 1) resolve()
            else requestAnimationFrame(step)
          }
          requestAnimationFrame(step)
        })
      },
      { target, ms },
    )
  }
  await glide(1008, 564, 692, 356, 1520)
  await p.mouse.down()
  await wait(460)
  await glide(692, 356, 858, 361, 1150)
  await wait(250)
  await p.mouse.up()
  await glide(858, 361, 1090, 544, 950)
  await move(0.34, 4450)
  await wait(1000)
  await glide(1090, 544, 650, 600, 1000)
  await wait(360)
  await glide(650, 600, 54, 465, 1100)
  await move(0.68, 5200)
  await wait(800)
  await glide(54, 465, 620, 448, 980)
  await p.mouse.down()
  await glide(620, 448, 525, 458, 930)
  await p.mouse.up()
  await glide(525, 458, 158, 496, 810)
  await move(1, 4900)
  await wait(2100)
  await move(0.76, 1840)
  await move(1, 1950)
  await wait(2150)
  const end = Date.now()
  const recorded = await p.evaluate(async () => {
    await new Promise((resolve) => {
      recording.onstop = resolve
      recording.stop()
    })
    return {
      start: window.began,
      data: await new Promise((resolve) => {
        let r = new FileReader()
        r.onload = () => resolve(r.result.split(',')[1])
        r.readAsDataURL(new Blob(chunks))
      }),
    }
  })
  const result = {
    ready: (ready - saved) / 1000,
    lead: (recorded.start - ready) / 1000,
    length: (end - ready) / 1000,
  }
  console.log(result)
  fs.writeFileSync(dir + '/master.webm', Buffer.from(recorded.data, 'base64'))
  fs.writeFileSync(dir + '/sync.json', JSON.stringify(result))
  const video = p.video()
  await p.close()
  await video.saveAs(dir + '/viewport.webm')
  await b.close()
})().catch((e) => {
  console.error(e)
  process.exit(1)
})
