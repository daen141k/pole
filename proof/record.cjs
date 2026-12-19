// node proof/record.cjs http://127.0.0.1:4620/pole/
// Capture the silent viewport and trim by the first light frame.
const { chromium } = require('playwright-core')
const fs = require('node:fs')
const path = require('node:path')
const { execFileSync, spawnSync } = require('node:child_process')
const url = process.argv[2] || 'http://127.0.0.1:4620/'
const dir = path.join(__dirname, 'capture')
fs.mkdirSync(dir, { recursive: true })
const raw = path.join(dir, 'viewport.webm')
const movie = path.join(__dirname, 'POLE.mp4')
const bundled = path.join(__dirname, '../.work/node_modules/@ffmpeg-installer/win32-x64/ffmpeg.exe')
const ffmpeg = process.env.FFMPEG || (fs.existsSync(bundled) ? bundled : 'ffmpeg')

async function perform(page) {
  const wait = (ms) => page.waitForTimeout(ms)
  const { mouse } = page
  async function glide(x, y, x2, y2, ms) {
    const begin = Date.now()
    while (Date.now() - begin < ms) {
      const t = Math.min(1, (Date.now() - begin) / ms)
      const u = 0.5 - 0.5 * Math.cos(Math.PI * t)
      await mouse.move(x + (x2 - x) * u, y + (y2 - y) * u)
      await wait(15)
    }
    await mouse.move(x2, y2)
  }
  async function scroll(target, ms) {
    await page.evaluate(
      ({ target, ms }) =>
        new Promise((resolve) => {
          const travel = document.documentElement.scrollHeight - innerHeight
          const from = scrollY / travel
          const start = performance.now()
          const step = (now) => {
            const t = Math.min(1, Math.max(0, (now - start) / ms))
            scrollTo(0, travel * (from + (target - from) * (0.5 - 0.5 * Math.cos(Math.PI * t))))
            if (t >= 1) resolve()
            else requestAnimationFrame(step)
          }
          requestAnimationFrame(step)
        }),
      { target, ms },
    )
  }

  await mouse.move(720, 414)
  const sinceClick = await page.evaluate(() => Date.now() - window.enteredAt)
  await wait(Math.max(0, 2800 - sinceClick))
  await scroll(0.13, 3850)
  await wait(550)
  await scroll(0.235, 3200)
  await wait(600)
  await mouse.down()
  await glide(720, 414, 925, 460, 1300)
  await glide(925, 460, 616, 458, 1530)
  await mouse.up()
  await glide(616, 458, 187, 492, 880)
  await scroll(0.35, 2050)
  await wait(420)
  await scroll(0.7, 4460)
  await wait(650)
  await mouse.down()
  await glide(720, 495, 516, 492, 1160)
  await mouse.up()
  await glide(516, 492, 140, 445, 1000)
  await scroll(1, 3400)
  await wait(1800)
  await scroll(0.76, 1900)
  await scroll(1, 2000)
  await wait(2100)
}

function mux(timing) {
  // Estimate frame zero from the end of the actual screencast to account for browser startup.
  const info = spawnSync(ffmpeg, ['-hide_banner', '-i', raw], { encoding: 'utf8', windowsHide: true })
  if (info.error) throw info.error
  const match = /Duration: (\d+):(\d+):([\d.]+)/.exec(info.stderr)
  let duration = match && +match[1] * 3600 + +match[2] * 60 + +match[3]
  // Playwright may leave a streaming WebM with no duration in its header.
  if (!duration) {
    const scan = execFileSync(
      ffmpeg,
      [
        '-loglevel',
        'error',
        '-progress',
        'pipe:1',
        '-i',
        raw,
        '-map',
        '0:v:0',
        '-c:v',
        'copy',
        '-f',
        'null',
        '-',
      ],
      { encoding: 'utf8', windowsHide: true },
    )
    const stamps = [...scan.matchAll(/out_time=(\d+):(\d+):([\d.]+)/g)]
    const last = stamps.at(-1)
    if (last) duration = +last[1] * 3600 + +last[2] * 60 + +last[3]
  }
  timing.rawDuration = duration
  // Screencast frame timestamps can drift while the recording is being flushed.
  // Align the first transition to the entry click measured on the page.
  const scan = execFileSync(
    ffmpeg,
    [
      '-loglevel',
      'error',
      '-i',
      raw,
      '-t',
      '8',
      '-vf',
      'fps=25,scale=1:1,format=gray',
      '-f',
      'rawvideo',
      '-',
    ],
    { windowsHide: true },
  )
  let dark = 0
  let opening = -1
  for (let i = 0; i < scan.length; i++) {
    if (scan[i] < 29) dark++
    else {
      if (dark >= 12 && scan[i] >= 29) {
        opening = i / 25
        break
      }
      dark = 0
    }
  }
  timing.firstLightRaw = opening
  const trim =
    opening >= 0
      ? opening - timing.click - 0.1
      : duration
        ? duration - timing.untilClose
        : timing.clipStart
  timing.trim = Math.max(0, trim)
  const args = [
    '-loglevel',
    'error',
    '-y',
    '-ss',
    String(timing.trim),
    '-i',
    raw,
    '-map',
    '0:v:0',
    '-an',
    '-t',
    String(timing.length),
    '-c:v',
    'libx264',
    '-pix_fmt',
    'yuv420p',
    '-preset',
    'fast',
    '-crf',
    '16',
    '-movflags',
    '+faststart',
    movie,
  ]
  execFileSync(ffmpeg, args, { stdio: 'inherit', windowsHide: true })
}
;(async () => {
  if (process.argv.includes('--remux')) {
    const file = path.join(dir, 'sync.json')
    const timing = JSON.parse(fs.readFileSync(file, 'utf8'))
    mux(timing)
    fs.writeFileSync(file, JSON.stringify(timing, null, 2))
    console.log(timing)
    return
  }
  const browser = await chromium.launch({ channel: 'chrome', headless: true })
  const size = { width: 1440, height: 900 }
  const timing = { url, size, chrome: browser.version(), errors: [] }
  try {
    const page = await browser.newPage({ viewport: size, recordVideo: { dir, size } })
    const saved = Date.now()
    page.on('pageerror', (e) => timing.errors.push(e.message))
    await page.addInitScript(() =>
      document.addEventListener('click', () => (window.enteredAt = Date.now()), {
        capture: true,
        once: true,
      }),
    )
    await page.goto(url, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('html.loaded', { state: 'attached', timeout: 30000 })
    const enter = page.locator('button#enter')
    await enter.waitFor({ state: 'visible' })
    await page.evaluate(() => document.fonts.ready.then(() => undefined))
    await page.waitForTimeout(600)
    const gate = Date.now()
    await page.waitForTimeout(650)
    await page.screenshot({ path: path.join(dir, 'entry.jpg'), quality: 96, scale: 'css' })
    await page.waitForTimeout(Math.max(0, 1300 - (Date.now() - gate)))
    await enter.click()
    await page.waitForSelector('html.ready', { state: 'attached', timeout: 3000 })
    const ready = Date.now()
    if (await page.locator('#sound,audio,video').count()) throw new Error('Unexpected audio control')
    await page.locator('#load').waitFor({ state: 'hidden', timeout: 2200 })
    await perform(page)
    const end = Date.now()
    const video = page.video()
    const zero = await page.evaluate(() => window.enteredAt - 1300)
    timing.clipStart = (zero - saved) / 1000
    timing.click = 1.3
    timing.ready = (ready - zero) / 1000
    timing.length = (end - zero) / 1000
    timing.untilClose = (Date.now() - zero) / 1000
    await page.close()
    await video.saveAs(raw)
    await video.delete()
  } finally {
    await browser.close()
    fs.writeFileSync(path.join(dir, 'sync.json'), JSON.stringify(timing, null, 2))
  }
  mux(timing)
  fs.writeFileSync(path.join(dir, 'sync.json'), JSON.stringify(timing, null, 2))
  console.log(movie, timing)
  if (timing.errors.length) process.exitCode = 1
})().catch((err) => {
  console.error(err)
  process.exitCode = 1
})
