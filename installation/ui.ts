import { ease, chapter } from './track'
import { Sound } from './sound'
export const byId = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
export const html = document.documentElement
export function ui(audio: Sound) {
  const sign = byId('sound'),
    next = byId('next'),
    notes = byId<HTMLDialogElement>('notes')
  let enabled = false,
    chosen = false
  function sound(on: boolean) {
    chosen = true
    enabled = on
    sign.setAttribute('aria-pressed', String(enabled))
    sign.querySelector('span')!.textContent = enabled ? 'Звук вкл' : 'Звук выкл'
    if (enabled)
      audio.enable().catch(() => {
        sound(false)
        byId('status').textContent = 'Звук недоступен'
        setTimeout(() => (byId('status').textContent = ''), 2700)
      })
    else audio.disable()
  }
  const unlock = () => {
    if (!chosen) sound(true)
  }
  sign.onclick = () => sound(!enabled)
  byId('about').onclick = () => notes.showModal()
  byId('close').onclick = () => notes.close()
  notes.onclick = (e) => {
    if (e.target === notes) notes.close()
  }
  const title = document.querySelector('h1')!
  const letters: Array<HTMLElement> = []
  title.querySelectorAll('span').forEach((span) => {
    const text = span.textContent!
    span.textContent = ''
    for (const c of text) {
      const l = document.createElement('b')
      l.textContent = c
      letters.push(l)
      span.append(l)
    }
  })
  let priorIntro = -1,
    last = -1,
    lastChapter = -1,
    hint = ''
  next.onclick = () => {
    unlock()
    scrollTo({
      top: chapter(last) * (html.scrollHeight - innerHeight),
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    })
  }
  function update(p: number, intro: number, active: number, touch: number, hold: boolean) {
    if (last !== p || intro !== priorIntro) {
      priorIntro = intro
      last = p
      title.style.opacity = String(1 - ease(0.025, 0.135, p))
      title.style.visibility = p > 0.14 ? 'hidden' : 'visible'
      if (p <= 0.15)
        letters.forEach((l, i) => {
          const step = Math.abs(i - 2.5)
          const out = ease(0.006 + 0.009 * step, 0.12 + 0.008 * step, p)
          const mask = ease(0.0, 0.97, intro * (1 + 0.28 * step))
          l.style.transform =
            'translate3d(' +
            (i < 3 ? -1 : 1) * out * 40 +
            '%,' +
            (mask - out) * 46 +
            '%,0) scaleX(' +
            (1 - out * 0.23) +
            ')'
          l.style.clipPath = 'inset(0 -20% ' + mask * 100 + '% -20%)'
        })
      html.style.setProperty('--at', String(0.025 + 0.975 * p))
      html.dataset.progress = p.toFixed(5)
      const part = p < 0.185 ? 0 : p < 0.49 ? 1 : p < 0.86 ? 2 : 3
      if (lastChapter !== part) {
        byId('roman').textContent = ['I', 'II', 'III', 'IV'][part]
        byId('label').textContent = ['Вдох', 'Касание', 'Созвучие', 'Тишина'][part]
        if (lastChapter !== -1 && !matchMedia('(prefers-reduced-motion: reduce)').matches)
          byId('label').animate([{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0)' }], {
            duration: 480,
          })
        lastChapter = part
      }
      const end = p > 0.956
      html.classList.toggle('end', end)
      html.classList.toggle('beyond', p > 0.136)
      const text = end ? 'Сначала' : p < 0.04 ? 'Листайте' : 'Дальше'
      if (next.firstElementChild!.textContent !== text) next.firstElementChild!.textContent = text
    }
    html.classList.toggle('active', active !== -1)
    html.classList.toggle('holding', hold)
    html.dataset.layer = String(active)
    html.dataset.touch = touch.toFixed(3)
    const prompt = html.classList.contains('key')
      ? 'Отпустите клавишу'
      : hold
        ? 'Ведите в сторону'
        : 'Удерживайте срез'
    if (hint !== prompt) {
      hint = prompt
      byId('gesture').lastElementChild!.textContent = hint
    }
  }
  return { unlock, update, notes }
}
