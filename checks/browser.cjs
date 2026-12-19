// node checks/browser.cjs [http://127.0.0.1:4620/]
// Inspect the saved frames separately. Numeric checks only cover state and layout.
const { chromium } = require('playwright-core')
const fs = require('node:fs')
const path = require('node:path')

const url = process.argv[2] || 'http://127.0.0.1:4620/'
const stills = path.join(__dirname, 'stills')
fs.mkdirSync(stills, { recursive: true })
const report = { url, start: new Date(), tests: [], frames: {}, errors: [], warnings: [], audio: [] }
function save() {
  fs.writeFileSync(path.join(__dirname, 'results.json'), JSON.stringify(report, null, 2))
}
function check(name, ok, detail) {
  report.tests.push({ name, ok: !!ok, detail })
  if (!ok) console.error('FAIL', name, detail)
}
async function attempt(name, callback) {
  try {
    await callback()
  } catch (error) {
    check(name, false, error.message)
  } finally {
    save()
  }
}

async function open(browser, width, height, options = {}) {
  const page = await browser.newPage({ viewport: { width, height }, ...options })
  page.setDefaultTimeout(4500)
  const size = width + 'x' + height
  const failed = (message) => report.errors.push({ size, message })
  page.on('pageerror', (e) => failed(e.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error') failed(msg.text())
    if (msg.type() === 'warning') report.warnings.push({ size, message: msg.text() })
  })
  page.on('response', (r) => {
    if (r.status() >= 400) failed(r.status() + ' ' + r.url())
  })
  page.on('requestfailed', (r) => {
    const why = r.failure()?.errorText
    if (why !== 'net::ERR_ABORTED') failed(why + ' ' + r.url())
  })
  await page.addInitScript(() => {
    window.addEventListener('webglcontextlost', () => console.error('WebGL context lost'), true)
  })
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 })
  if (width === 1440) {
    const loading = await page.evaluate(() => !document.documentElement.classList.contains('ready'))
    report.firstCaptureDuringLoading = loading
    if (loading) await shot(page, 'startup')
  }
  await page.waitForSelector('html.ready', { timeout: 30000, state: 'attached' })
  const readyAt = await page.evaluate(() => Math.round(performance.now()))
  await page.evaluate(() => document.fonts.ready.then(() => undefined))
  await page.waitForTimeout(options.reducedMotion === 'reduce' ? 350 : 2150)
  check(size + ' loaded', await page.locator('#scene').isVisible(), { readyObservedMs: readyAt })
  return page
}

async function shot(page, name) {
  await page.screenshot({ path: path.join(stills, name + '.jpg'), quality: 94, scale: 'css' })
  report.frames[name] = await page.evaluate(() => {
    const root = document.documentElement
    const canvas = document.querySelector('#scene')
    return {
      width: innerWidth,
      height: innerHeight,
      progress: Number(root.dataset.progress),
      canvas: [canvas?.width, canvas?.height],
      deviceScale: devicePixelRatio,
    }
  })
}

async function frame(page, name) {
  const layout = await page.evaluate(() => {
    const root = document.documentElement
    const rects = {}
    const issues = []
    const controls = document.querySelector('#notes[open]')
      ? ['#notes', '#close']
      : ['#scene', '#about', '#next', '#sound']
    if (root.scrollWidth > root.clientWidth + 1) issues.push('horizontal overflow')
    if (root.scrollHeight <= root.clientHeight) issues.push('no vertical travel')
    for (const selector of controls) {
      const el = document.querySelector(selector)
      if (!el) {
        issues.push('missing ' + selector)
        continue
      }
      const { x, y, width, height, right, bottom } = el.getBoundingClientRect()
      rects[selector] = [x, y, width, height].map(Math.round)
      if (
        width === 0 ||
        height === 0 ||
        x < -1 ||
        y < -1 ||
        right > innerWidth + 1 ||
        bottom > innerHeight + 1
      ) {
        issues.push('outside viewport ' + selector)
      }
      if (selector === '#scene' && (width < root.clientWidth - 1 || height < innerHeight - 1))
        issues.push('canvas cropped')
    }
    return { rects, issues }
  })
  check(name + ' bounds', !layout.issues.length, layout)
  await shot(page, name)
  console.log('Frame', name, report.frames[name].progress)
}

function state(page) {
  return page.evaluate(() => {
    const { dataset, scrollHeight, clientHeight } = document.documentElement
    return {
      progress: Number(dataset.progress),
      layer: Number(dataset.layer),
      touch: Number(dataset.touch),
      scroll: scrollY / (scrollHeight - clientHeight),
      sound: document.querySelector('#sound')?.getAttribute('aria-pressed'),
    }
  })
}
async function settle(page, target, label, timeout = 4000) {
  await page
    .waitForFunction(
      (value) => {
        const root = document.documentElement
        const pos = scrollY / (root.scrollHeight - root.clientHeight)
        return Math.abs(pos - value) < 0.003 && Math.abs(Number(root.dataset.progress) - value) < 0.003
      },
      target,
      { timeout },
    )
    .catch(() => {})
  await page.waitForTimeout(570)
  const s = await state(page)
  check(label, Math.abs(s.progress - target) < 0.005 && Math.abs(s.scroll - target) < 0.005, s)
}
async function seek(page, percent, name) {
  await page.evaluate(
    (p) => window.scrollTo(0, p * (document.documentElement.scrollHeight - innerHeight)),
    percent / 100,
  )
  await settle(page, percent / 100, 'seek ' + name)
  await frame(page, name)
}

async function notes(page, mobile = false) {
  const name = mobile ? 'notes-mobile' : 'notes'
  await page.locator('#about').click()
  await page.locator('#notes[open]').waitFor()
  await page.waitForTimeout(550)
  await frame(page, name)
  if (mobile) await page.keyboard.press('Escape')
  else await page.locator('#close').click()
  await page.locator('#notes').waitFor({ state: 'hidden' })
  check(name + ' closes', true)
}
async function play(page) {
  const sound = page.locator('#sound')
  const cdp = await page.context().newCDPSession(page)
  for (const event of ['contextCreated', 'contextChanged']) {
    cdp.on('WebAudio.' + event, ({ context }) =>
      report.audio.push([event, context.contextState, context.sampleRate]),
    )
  }
  await cdp.send('WebAudio.enable')
  if ((await state(page)).sound !== 'true') await sound.click()
  await page.waitForTimeout(1300)
  const enabled = await state(page)
  check('sound on', enabled.sound === 'true', enabled)
  await sound.click()
  await page.waitForTimeout(420)
  const muted = await state(page)
  check('sound off', muted.sound === 'false', muted)
  await cdp.detach()
}
async function sculpt(page) {
  const mouse = page.mouse
  await mouse.move(125, 160)
  await mouse.move(720, 450, { steps: 32 })
  await page.waitForTimeout(400)
  const hover = await state(page)
  check('slow hover hits plaster', hover.layer >= 0 && hover.layer <= 6, hover)
  await mouse.click(720, 450)
  await mouse.move(1390, 770)
  await mouse.move(60, 320)
  await mouse.move(720, 450)
  await page.waitForTimeout(280)
  await mouse.down()
  try {
    await page.waitForTimeout(850)
    const hold = await state(page)
    check('fast return and hold', hold.layer >= 0 && hold.touch > 0.5, hold)
    await mouse.move(897, 450, { steps: 19 })
    await page.waitForTimeout(380)
    const drag = await state(page)
    check('horizontal drag holds layer', drag.layer === hold.layer && drag.touch > 0.5, drag)
    await shot(page, 'drag')
  } finally {
    await mouse.up()
  }
  await mouse.move(121, 352)
  await page.waitForTimeout(1100)
  const released = await state(page)
  check('release away from face', released.touch < 0.1, released)
  check('mute survives click, hold, drag', released.sound === 'false', released)
}
async function navigate(page) {
  const keyboard = page.keyboard
  await page.locator('#next').click()
  await page.waitForTimeout(1900)
  const next = await state(page)
  check('advance button', next.progress > 0.03, next)
  await keyboard.press('Home')
  await settle(page, 0, 'keyboard Home')
  await keyboard.press('ArrowDown')
  await page.waitForTimeout(1050)
  const down = await state(page)
  await keyboard.press('ArrowUp')
  await page.waitForTimeout(1050)
  const up = await state(page)
  check('keyboard arrows', down.progress > 0 && up.progress < down.progress, { down, up })
  await keyboard.press('End')
  await settle(page, 1, 'keyboard End')
  await page.locator('#next').click()
  await settle(page, 0, 'replay button')
  await page.mouse.move(1100, 510)
  for (let i = 0; i < 10; i++) {
    await page.mouse.wheel(0, 95)
    await page.waitForTimeout(100)
  }
  await page.waitForTimeout(1250)
  const slow = await state(page)
  check('slow scroll', slow.progress > 0 && slow.progress < 1, slow)
  await page.mouse.wheel(0, 30000)
  await settle(page, 1, 'fast scroll')
  await page.mouse.wheel(0, -920)
  await page.waitForTimeout(1300)
  const reverse = await state(page)
  check('reverse scroll', reverse.progress > 0 && reverse.progress < 1, reverse)
  await page.mouse.wheel(0, -30000)
  await settle(page, 0, 'reverse to start')
  const now = await state(page)
  check('mute persists through navigation', now.sound === 'false', now)
}

async function touch(page) {
  const cdp = await page.context().newCDPSession(page)
  const dispatch = (type, x, y) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }],
    })
  await dispatch('touchStart', 195, 422)
  await page.waitForTimeout(600)
  for (let x = 200; x <= 275; x += 5) await dispatch('touchMove', x, 422)
  await page.waitForTimeout(200)
  const held = await state(page)
  await shot(page, 'touch')
  await dispatch('touchEnd')
  check('touch hold and drag', held.touch > 0.5 && held.layer >= 0 && held.scroll < 0.002, held)
  await page.waitForTimeout(500)
  await dispatch('touchStart', 185, 640)
  for (let y = 620; y >= 210; y -= 18) {
    await dispatch('touchMove', 185, y)
    await page.waitForTimeout(17)
  }
  await dispatch('touchEnd')
  await page.waitForTimeout(1800)
  const swiped = await state(page)
  check('vertical swipe', swiped.progress > 0.01 && swiped.touch < 0.1, swiped)
  await cdp.detach()
}

async function run(browser) {
  const page = await open(browser, 1440, 900)
  for (const p of [0, 10, 25, 50, 75, 90, 100]) {
    await seek(page, p, String(p).padStart(2, '0'))
    if (p === 50) {
      await page.waitForTimeout(850)
      const pause = await state(page)
      check('stop halfway', Math.abs(pause.progress - 0.5) < 0.003, pause)
    }
  }
  await page.keyboard.press('Home')
  await settle(page, 0, 'return to face')
  await attempt('audio', () => play(page))
  await attempt('mouse', () => sculpt(page))
  await attempt('about', () => notes(page))
  await attempt('navigation', () => navigate(page))
  await page.keyboard.press('Home')
  await settle(page, 0, 'reset for resize')
  for (const [width, height] of [
    [1920, 1080],
    [1366, 768],
    [1280, 720],
    [1024, 768],
  ]) {
    await page.setViewportSize({ width, height })
    await page.waitForTimeout(800)
    await frame(page, width + 'x' + height)
  }
  await page.close()
}

;(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true })
  report.chrome = browser.version()
  try {
    await attempt('desktop', () => run(browser))
    for (const [w, h] of [
      [390, 844],
      [360, 800],
      [320, 568],
    ]) {
      const size = w + 'x' + h
      await attempt(size, async () => {
        const page = await open(browser, w, h, { isMobile: true, hasTouch: true, deviceScaleFactor: 2 })
        await frame(page, size)
        if (w === 390) await attempt('touch', () => touch(page))
        if (w === 320) await attempt('about small', () => notes(page, true))
        for (const p of [50, 100]) await seek(page, p, size + '-' + p)
        await page.close()
      })
    }
    await attempt('reduced motion', async () => {
      const page = await open(browser, 1280, 720, { reducedMotion: 'reduce' })
      await page.evaluate(() => scrollTo(0, (document.documentElement.scrollHeight - innerHeight) / 2))
      await page.waitForTimeout(180)
      const reduced = await state(page)
      check('reduced motion direct seek', Math.abs(reduced.progress - 0.5) < 0.005, reduced)
      await frame(page, 'reduced')
      await page.close()
    })
  } finally {
    await browser.close()
    report.end = new Date()
    save()
  }
  const count = report.tests.filter((t) => !t.ok).length
  console.log(report.tests.length, 'checks,', count, 'failed,', report.errors.length, 'browser errors')
  if (count || report.errors.length) process.exitCode = 1
})().catch((error) => {
  report.errors.push({ message: error.message })
  save()
  console.error(error)
  process.exitCode = 1
})
