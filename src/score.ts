const samples = ['wind', 'key', 'pianoG3', 'pianoC3', 'celloA2', 'celloD2', 'bassD1'] as const
type Sample = (typeof samples)[number]

// Splice only the quiet stretches between the window whistles. Crossfade the last
// stretch back into the first so that both stereo beds can loop at different rates.
function conditionWind(c: AudioContext, buffer: AudioBuffer) {
  const rate = buffer.sampleRate
  const takes = [
    [2.3, 5.86],
    [27.22, 33.18],
    [50.57, 52.65],
    [57.87, 59.72],
  ]
  const blend = Math.round(0.86 * rate)
  const frames = takes.map(([from, to]) => Math.round((to - from) * rate))
  const length = frames.reduce((sum, n) => sum + n - blend, 0)
  const bed = c.createBuffer(buffer.numberOfChannels, length, rate)
  for (let side = 0; side < buffer.numberOfChannels; side++) {
    const data = buffer.getChannelData(side)
    const out = bed.getChannelData(side)
    let start = 0
    for (const [k, [from]] of takes.entries()) {
      const offset = Math.round(from * rate)
      for (let i = 0; i < frames[k]; i++) {
        const edge = Math.min(i, frames[k] - 1 - i, blend) / blend
        out[(start + i) % length] += data[offset + i] * Math.sin((edge * Math.PI) / 2) * 2.85
      }
      start += frames[k] - blend
    }
  }
  return bed
}

// A short, diffuse stereo tail. Only the instrument and contact microphones feed it.
function room(c: AudioContext) {
  const reverb = c.createConvolver()
  const impulse = c.createBuffer(2, Math.floor(c.sampleRate * 1.8), c.sampleRate)
  for (let side = 0; side < 2; side++) {
    const data = impulse.getChannelData(side)
    let low = 0
    for (let i = 0; i < data.length; i++) {
      const t = i / c.sampleRate - 0.024
      if (t <= 0) continue
      low += 0.31 * (Math.random() * 2 - 1 - low)
      data[i] = low * Math.min(1, t * 32) * Math.exp(-4.3 * t)
    }
  }
  reverb.buffer = impulse
  return reverb
}

export class Score {
  private ctx?: AudioContext
  private loading?: Promise<void>
  private master!: GainNode
  private keys!: GainNode
  private music!: GainNode
  private breeze!: GainNode
  private air!: BiquadFilterNode
  private stereo!: StereoPannerNode
  private analyser!: AnalyserNode
  private data = new Float32Array(1024)
  private buffers = new Map<Sample, AudioBuffer>()
  private current = 0
  private typing = -1
  private phase = 0
  private latchTime = -1
  private nextPhrase = 0
  private suspendTimer = 0
  on = false
  busy = false

  private play(
    name: Sample,
    when: number,
    volume: number,
    semitones = 0,
    pan = 0,
    duration = 100,
    offset = 0,
    bus = this.music,
  ) {
    const buffer = this.buffers.get(name)
    if (!buffer) return
    const c = this.ctx!
    const s = c.createBufferSource()
    const g = c.createGain()
    const p = c.createStereoPanner()
    s.buffer = buffer
    s.playbackRate.value = 2 ** (semitones / 12)
    p.pan.value = pan
    const length = Math.min(duration, (buffer.duration - offset) / s.playbackRate.value)
    if (length <= 0) return
    const end = when + length
    const bowed = name.startsWith('cello') || name.startsWith('bass')
    const attack = bowed ? 2.8 : name.startsWith('piano') ? 0.073 : 0.004
    g.gain
      .setValueAtTime(0, when)
      .linearRampToValueAtTime(volume, when + Math.min(attack, length * 0.4))
      .setValueAtTime(volume, end - Math.min(3, length * 0.46))
      .linearRampToValueAtTime(0, end)
    s.connect(g).connect(p).connect(bus)
    s.start(when, offset)
    s.stop(end)
  }

  preload() {
    return (this.loading ??= this.init())
  }

  private async init() {
    const c = (this.ctx = new AudioContext())
    this.master = c.createGain()
    this.master.gain.value = 0
    this.analyser = c.createAnalyser()
    this.analyser.fftSize = 1024
    this.master.connect(this.analyser).connect(c.destination)
    const send = c.createGain()
    send.gain.value = 0.2
    send.connect(room(c)).connect(this.master)
    const channel = (cutoff: number, level: number) => {
      const gain = c.createGain()
      gain.gain.value = level
      const filter = c.createBiquadFilter()
      filter.frequency.value = cutoff
      filter.Q.value = -3
      gain.connect(filter).connect(this.master)
      filter.connect(send)
      return gain
    }
    this.keys = channel(2620, 0.72)
    this.music = channel(1650, 1)
    this.breeze = c.createGain()
    this.stereo = c.createStereoPanner()
    this.air = c.createBiquadFilter()
    this.air.frequency.value = 1350
    this.air.Q.value = -5
    this.breeze.connect(this.air).connect(this.stereo).connect(this.master)

    const decoded = await Promise.allSettled(
      samples.map(async (name) => {
        const response = await fetch(import.meta.env.BASE_URL + 'audio/' + name + '.mp3', {
          signal: AbortSignal.timeout(12000),
        })
        if (!response.ok) throw Error(name)
        const buffer = await c.decodeAudioData(await response.arrayBuffer())
        this.buffers.set(name, name === 'wind' ? conditionWind(c, buffer) : buffer)
      }),
    )
    if (decoded.every((r) => r.status === 'rejected')) throw Error('Audio unavailable')
  }

  private windLayer(offset: number, rate: number, volume: number, pan: number) {
    const buffer = this.buffers.get('wind')
    if (!buffer) return
    const c = this.ctx!
    const source = c.createBufferSource()
    const gain = c.createGain()
    const position = c.createStereoPanner()
    source.buffer = buffer
    source.loop = true
    source.playbackRate.value = rate
    position.pan.value = pan
    gain.gain.value = volume
    source.connect(gain).connect(position).connect(this.breeze)
    source.start(c.currentTime, offset)
  }

  private phrase(start: number) {
    this.play('pianoG3', start + 2.7, 0.083, 2, 0.13, 5.3, 0.018)
    this.play('pianoC3', start + 8.6, 0.054, 2, -0.18, 5, 0.025)
    this.play('celloD2', start + 18, 0.021, 0, -0.18)
    this.play('pianoG3', start + 25.4, 0.063, 0, 0.24, 5.4)
    this.play('bassD1', start + 39, 0.019, 0, 0.13)
    this.play('pianoC3', start + 45, 0.058, 2, -0.18, 5)
    this.play('pianoG3', start + 49.2, 0.049, 2, 0.19, 5.4)
    this.play('celloA2', start + 64, 0.019, 0, -0.24)
    this.play('pianoG3', start + 72, 0.062, 0, 0.18, 5.4)
    this.nextPhrase = start + 83
  }

  unlock() {
    if (this.ctx?.state === 'suspended' && !document.hidden) void this.ctx.resume().catch(() => {})
  }

  visibility() {
    if (!this.on) return
    if (document.hidden) void this.ctx?.suspend()
    else this.unlock()
  }

  async toggle() {
    if (this.busy) return
    this.busy = true
    try {
      const ready = this.preload()
      if (!this.on) this.unlock()
      await ready
      const c = this.ctx!
      if (!this.nextPhrase) {
        this.windLayer(0, 0.94, 0.47, -0.44)
        this.windLayer(5, 0.71, 0.36, 0.48)
        this.phrase(c.currentTime)
      }
      this.on = !this.on
      clearTimeout(this.suspendTimer)
      this.master.gain.setTargetAtTime(this.on ? 0.76 : 0, c.currentTime, this.on ? 0.12 : 0.045)
      if (!this.on) this.suspendTimer = window.setTimeout(() => void c.suspend(), 410)
      else this.visibility()
    } catch (e) {
      void this.ctx?.close()
      this.ctx = undefined
      this.loading = undefined
      this.nextPhrase = 0
      this.on = false
      throw e
    } finally {
      this.busy = false
    }
  }

  type() {
    if (!this.on) return
    const now = this.ctx!.currentTime
    if (now - this.typing < 0.21) return
    this.typing = now
    this.play('key', now, 0.019, -3 + Math.random() * 1.5, -0.2, 0.13, 0, this.keys)
  }

  release() {
    if (this.on) this.play('pianoG3', this.ctx!.currentTime, 0.066, 2, -0.14, 4.7, 0.09)
  }

  update(p: number, hold: number, x: number, wind: number) {
    const previous = this.phase
    this.phase = p
    if (!this.on) return 0
    const now = this.ctx!.currentTime
    if (now >= this.nextPhrase - 1) this.phrase(Math.max(now, this.nextPhrase))
    if (previous < 0.43 !== p < 0.43 && now - this.latchTime > 1.7) {
      this.latchTime = now
      this.play('pianoC3', now, 0.086, p > previous ? -5 : 2, -0.12, 6, 0.022)
    }
    this.stereo.pan.setTargetAtTime(0.12 * Math.sin(now * 0.17) - x * 0.11 + x * wind * 0.32, now, 0.2)
    this.air.frequency.setTargetAtTime(1340 + wind * 640 + 130 * Math.sin(now * 0.43) - 960 * p, now, 0.27)
    this.breeze.gain.setTargetAtTime((1 - 0.58 * p + 0.21 * wind) * (1 - 0.89 * hold), now, 0.21)
    this.music.gain.setTargetAtTime(1 - 0.78 * hold, now, 0.2)
    this.analyser.getFloatTimeDomainData(this.data)
    let sum = 0
    for (const n of this.data) sum += n * n
    this.current += 0.09 * (Math.min(1, Math.sqrt(sum / this.data.length) * 55) - this.current)
    return this.current
  }
}
