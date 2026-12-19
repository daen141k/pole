// node proof/browser.cjs http://127.0.0.1:4620/pole/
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

// Observe sound at the destination, allowing a suspended context to pre-decode the track.
function watchMix() {
  const connect = AudioNode.prototype.connect
  const meters = new Map()
  window.mixProbe = { peak: 0 }
  AudioNode.prototype.connect = function (target, ...args) {
    const result = connect.call(this, target, ...args)
    if (target === this.context.destination && this.context instanceof AudioContext) {
      let meter = meters.get(this.context)
      if (!meter) {
        meter = this.context.createAnalyser()
        meters.set(this.context, meter)
        const pcm = new Float32Array(meter.fftSize)
        setInterval(() => {
          if (meter.context.state !== 'running') return
          meter.getFloatTimeDomainData(pcm)
          for (const sample of pcm)
            window.mixProbe.peak = Math.max(window.mixProbe.peak, Math.abs(sample))
        }, 25)
      }
      connect.call(this, meter, args[0] ?? 0)
    }
    return result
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
  const cdp = await page.context().newCDPSession(page)
  const audio = []
  for (const event of ['contextCreated', 'contextChanged']) {
    cdp.on('WebAudio.' + event, ({ context }) => {
      const row = [event, context.contextState, context.sampleRate, size]
      audio.push(row)
      report.audio.push(row)
    })
  }
  await cdp.send('WebAudio.enable')
  await page.addInitScript(watchMix)
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 })
  if (width === 1440) {
    const loading = await page.evaluate(() => !document.documentElement.classList.contains('loaded'))
    report.firstCaptureDuringLoading = loading
    if (loading) await shot(page, 'startup')
  }
  await page.waitForSelector('html.loaded', { timeout: 30000, state: 'attached' })
  const loadedAt = await page.evaluate(() => Math.round(performance.now()))
  const enter = page.locator('button#enter')
  await enter.waitFor({ state: 'visible' })
  await page.evaluate(() => document.fonts.ready.then(() => undefined))
  await page.waitForTimeout(650)
  await frame(page, 'entry-' + size, true)
  const gate = await page.evaluate(() => {
    const veil = document.querySelector('#load')
    const style = getComputedStyle(veil)
    return {
      inert: document.querySelector('main').inert,
      ready: document.documentElement.classList.contains('ready'),
      peak: window.mixProbe.peak,
      playing: Array.from(document.querySelectorAll('audio,video')).some((el) => !el.paused),
      opacity: Number(style.opacity),
      background: style.backgroundColor,
      covered: [
        [1, 1],
        [innerWidth - 2, innerHeight - 2],
        [innerWidth / 2, innerHeight / 2],
      ].every(([x, y]) => veil.contains(document.elementFromPoint(x, y))),
    }
  })
  check(
    size + ' entrance cover',
    gate.inert && !gate.ready && gate.opacity >= 0.99 && gate.covered,
    gate,
  )
  check(size + ' silent before entry', !gate.playing && gate.peak < 0.00001, gate)
  const label = (await enter.innerText()).replace(/\s+/g, ' ').trim()
  check(
    size + ' entrance button',
    /нажмите,? чтобы продолжить/i.test(label) && (await enter.isEnabled()),
    label,
  )
  if (options.hasTouch) await enter.tap()
  else if (options.reducedMotion === 'reduce') {
    await enter.focus()
    await page.keyboard.press('Space')
  } else await enter.click()
  await page.waitForSelector('html.ready', { timeout: 4000, state: 'attached' })
  const readyAt = await page.evaluate(() => Math.round(performance.now()))
  const started = await state(page)
  check(size + ' no audio switch', !started.hasAudioControls, started)
  await page.locator('#load').waitFor({ state: 'hidden', timeout: 2200 })
  check(size + ' main active', await page.locator('main').evaluate((el) => !el.inert))
  const render = await page.evaluate(() =>
    JSON.parse(document.documentElement.dataset.render || 'null'),
  )
  check(
    size + ' render stats',
    Array.isArray(render) && render.length === 4 && render[0] > 0 && render[1] > 0,
    render,
  )
  await page.waitForTimeout(options.reducedMotion === 'reduce' ? 600 : 2150)
  check(size + ' loaded', await page.locator('#scene').isVisible(), {
    loadedObservedMs: loadedAt,
    readyObservedMs: readyAt,
  })
  const peak = await page.evaluate(() => window.mixProbe.peak)
  check(size + ' no Web Audio context or output', peak === 0 && audio.length === 0, { peak, audio })
  for (const id of ['#next']) {
    const accessible = await page
      .locator(id)
      .evaluate((el) => el.getAttribute('aria-label') || el.innerText.trim() || el.title)
    check(size + ' accessible name ' + id, Boolean(accessible), accessible)
  }
  await cdp.detach()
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
      render: JSON.parse(root.dataset.render || 'null'),
      deviceScale: devicePixelRatio,
    }
  })
}

async function frame(page, name, entry = false) {
  const layout = await page.evaluate((entry) => {
    const root = document.documentElement
    const rects = {}
    const issues = []
    const controls = entry ? ['#load', '#enter'] : ['#scene', '#next']
    if (root.scrollWidth > root.clientWidth + 1) issues.push('horizontal overflow')
    if (!entry && root.scrollHeight <= root.clientHeight) issues.push('no vertical travel')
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
      if (
        selector === '#scene' &&
        (width < root.clientWidth - 1 ||
          height < innerHeight - 1 ||
          getComputedStyle(el).position !== 'fixed')
      )
        issues.push('canvas cropped')
    }
    return { rects, issues }
  }, entry)
  check(name + ' bounds', !layout.issues.length, layout)
  await shot(page, name)
  console.log('Frame', name, report.frames[name].progress)
}

function state(page) {
  return page.evaluate(() => {
    const { dataset, scrollHeight, clientHeight } = document.documentElement
    return {
      progress: Number(dataset.progress),
      touch: Number(dataset.touch),
      scroll: scrollY / (scrollHeight - clientHeight),
      hasAudioControls: !!document.querySelector('#sound,audio,video'),
      silent:
        window.mixProbe.peak === 0 &&
        !performance
          .getEntriesByType('resource')
          .some((r) => /\.(mp3|wav|ogg|aac|webm|m4a)(\?|$)/i.test(r.name)),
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

async function magnet(page, reduced = false) {
  const { width, height } = page.viewportSize()
  const x = width * 0.5
  const y = height * 0.55
  const prefix = reduced ? 'reduced-' : ''
  const mouse = page.mouse
  await mouse.move(width * 0.18, height * 0.48)
  await mouse.move(x, y, { steps: 34 })
  await page.waitForTimeout(400)
  await shot(page, prefix + 'hover')
  await mouse.click(x, y, { delay: 95 })
  await page.waitForTimeout(90)
  await shot(page, prefix + 'click')
  await mouse.move(width * 0.88, height * 0.72)
  await mouse.move(width * 0.15, height * 0.42)
  await mouse.move(x, y)
  await page.waitForTimeout(420)
  const before = await state(page)
  await mouse.down()
  try {
    await page.waitForTimeout(750)
    const hold = await state(page)
    check(prefix + 'magnet hold', hold.touch > 0.5 && hold.touch <= 1, hold)
    await shot(page, prefix + 'hold')
    await mouse.move(width * 0.712, y, { steps: 29 })
    await page.waitForTimeout(320)
    const drag = await state(page)
    check(
      prefix + 'horizontal drag',
      drag.touch > 0.5 && Math.abs(drag.scroll - before.scroll) < 0.003,
      drag,
    )
    await shot(page, prefix + 'drag')
    await mouse.move(width * 0.88, y, { steps: 6 })
  } finally {
    await mouse.up()
  }
  // Release far from the centre without a subsequent pointermove.
  await page.waitForTimeout(1200)
  const released = await state(page)
  check(prefix + 'release without moving', released.touch < 0.1, released)
  check(prefix + 'silent on click, hold, drag', released.silent, released)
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
  check('silent through navigation', now.silent, now)
}

async function touch(page) {
  const cdp = await page.context().newCDPSession(page)
  const dispatch = (type, x, y) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }],
    })
  const y = Math.round(page.viewportSize().height * 0.55)
  await dispatch('touchStart', 195, y)
  await page.waitForTimeout(600)
  for (let x = 200; x <= 275; x += 5) await dispatch('touchMove', x, y)
  await page.waitForTimeout(200)
  const held = await state(page)
  await shot(page, 'touch')
  await dispatch('touchEnd')
  check('touch hold and drag', held.touch > 0.5 && held.scroll < 0.002, held)
  await page.waitForTimeout(1050)
  const up = await state(page)
  check('touch release', up.touch < 0.1, up)
  await dispatch('touchStart', 185, 640)
  for (let y = 620; y >= 210; y -= 18) {
    await dispatch('touchMove', 185, y)
    await page.waitForTimeout(17)
  }
  await dispatch('touchEnd')
  await page.waitForTimeout(1800)
  const swiped = await state(page)
  check('vertical swipe', swiped.progress > 0.01 && swiped.touch < 0.1, swiped)
  await dispatch('touchStart', 166, 240)
  for (let y = 260; y <= 675; y += 20) {
    await dispatch('touchMove', 166, y)
    await page.waitForTimeout(16)
  }
  await dispatch('touchEnd')
  await page.waitForTimeout(1500)
  const back = await state(page)
  check('reverse swipe', back.progress < swiped.progress && back.touch < 0.1, back)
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
  await page.evaluate(() => scrollTo(0, 0))
  await settle(page, 0, 'return to field')
  await attempt('mouse', () => magnet(page))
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
        if (w === 390) {
          await attempt('touch', () => touch(page))
          const after = await state(page)
          check('silent during touch', after.silent, after)
        }
        for (const p of [13, 23, 50, 90, 100]) await seek(page, p, size + '-' + p)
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
      await page.evaluate(() => scrollTo(0, 0))
      await settle(page, 0, 'reduced reset')
      await attempt('reduced magnet', () => magnet(page, true))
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
