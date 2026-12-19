const tracks = ['theatre', 'fundamental', 'fifth', 'o', 'a', 'friction', 'bridge', 'resonance'] as const
type Recordings = Record<(typeof tracks)[number], AudioBuffer>

// The seven cuts open from D2 up to E4. The harp was sampled on D4,
// the choir on F3. The root and fifth are slowed cello sections.
const register = [-24, -17, -12, -9, -5, -2, 2]
const tune = (semitones: number) => 2 ** (semitones / 12)

// Overlap recorded tails with the heads in PCM after decoding. The loop
// starts *after* the overlap so there is no seam even with MP3 padding.
function loopStart(buffer: AudioBuffer) {
  const n = Math.round(buffer.sampleRate * Math.min(1.3, buffer.duration * 0.17))
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const data = buffer.getChannelData(c)
    for (let i = 0; i < n; i++) {
      const x = (Math.PI * 0.5 * i) / n
      const j = data.length - n + i
      data[j] = Math.cos(x) * data[j] + Math.sin(x) * data[i]
    }
  }
  return n / buffer.sampleRate
}

async function load(ctx: AudioContext, signal: AbortSignal): Promise<Recordings> {
  const samples = {} as Recordings
  await Promise.all(
    tracks.map(async (name) => {
      const r = await fetch(import.meta.env.BASE_URL + 'sounds/' + name + '.mp3', { signal })
      if (!r.ok) throw new Error('Audio ' + name + ' HTTP ' + r.status)
      samples[name] = await ctx.decodeAudioData(await r.arrayBuffer())
    }),
  )
  return samples
}

function orchestra(ctx: AudioContext, samples: Recordings) {
  const master = new GainNode(ctx, { gain: 0 })
  const guard = new DynamicsCompressorNode(ctx, {
    threshold: -10,
    knee: 8,
    ratio: 6,
    attack: 0.005,
    release: 0.4,
  })
  const tone = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 1200, Q: -0.8 })
  const room = new ConvolverNode(ctx, { buffer: samples.resonance })
  const reflections = new GainNode(ctx)
  const tactile = new StereoPannerNode(ctx)
  tactile.connect(tone)
  tone.connect(guard)
  tone.connect(room).connect(reflections).connect(guard)
  guard.connect(master).connect(ctx.destination)

  const starts = new Map<AudioBuffer, number>()
  function voice(buffer: AudioBuffer, rate: number, output: AudioNode, offset = 0) {
    if (!starts.has(buffer)) starts.set(buffer, loopStart(buffer))
    const source = new AudioBufferSourceNode(ctx, {
      buffer,
      loop: true,
      loopStart: starts.get(buffer),
      playbackRate: rate,
    })
    const trim = new GainNode(ctx, { gain: 0 })
    source.connect(trim).connect(output)
    source.start(0, offset)
    return { source, gain: trim.gain }
  }
  const air = voice(samples.theatre, 0.917, guard)
  const low = voice(samples.fundamental, 0.5, tone)
  const high = voice(samples.fifth, 0.502, tone)
  const murmur = voice(samples.o, tune(-8), tone)
  const choir = voice(samples.a, 1, tone)
  const edge = voice(samples.friction, 0.84, tactile)
  const origin = ctx.currentTime
  let lastTime = origin,
    previous = -1,
    current = -1,
    impulse = -1,
    held = false
  let sustain: ReturnType<typeof voice> | undefined

  function strike(now: number, layer: number, strength: number) {
    const string = new AudioBufferSourceNode(ctx, {
      buffer: samples.bridge,
      playbackRate: tune(register[layer]),
    })
    const envelope = new GainNode(ctx, { gain: 0 })
    envelope.gain.setTargetAtTime(strength, now, 0.045)
    envelope.gain.setTargetAtTime(0, now + 0.23, 0.6)
    string.connect(envelope).connect(tactile)
    string.start(now, 0.022)
    string.stop(now + 3.2)
    impulse = now
  }

  function update(p: number, touch: number, layer: number, pan: number) {
    const now = ctx.currentTime,
      t = now - origin
    const speed =
      previous < 0 ? 0 : Math.min(1, (Math.abs(p - previous) / Math.max(0.01, now - lastTime)) * 3)
    previous = p
    lastTime = now
    const open = Math.exp(-(((p - 0.65) / 0.205) ** 2))
    const near = Math.exp(-(((p - 0.36) / 0.22) ** 2))
    const body = 1 - 0.78 * p ** 5
    // Independent phrasing keeps the pauses in the bowed and sung parts apart.
    const breath = (0.5 + 0.5 * Math.cos(0.55 * t - 1.4)) ** 2
    const swell = (0.5 + 0.5 * Math.sin(0.334 * t + 0.8)) ** 2
    const shift = 0.5 + 0.5 * Math.sin(0.193 * t)
    const active = layer >= 0 && layer < register.length && touch > 0.016
    if (!active) layer = -1
    const pressed = touch > 0.44 && active
    const change = current !== layer
    if (change && sustain) {
      sustain.gain.setTargetAtTime(0, now, 0.17)
      sustain.source.stop(now + 1.55)
      sustain = undefined
    }
    if (active && change) {
      sustain = voice(samples.o, tune(register[layer] + 9), tactile, 0.5 + shift * 2.8)
    }
    if (active && (change || (pressed && !held)) && now - impulse >= 0.17) {
      strike(now, layer, pressed ? 0.42 : 0.16)
    }
    current = layer
    held = pressed
    sustain?.gain.setTargetAtTime(touch * (0.24 + breath * 0.14), now, 0.145)
    tactile.pan.setTargetAtTime(pan * 0.65, now, 0.115)
    edge.gain.setTargetAtTime(0.14 * speed + 0.125 * touch + (active && change ? 0.08 : 0), now, 0.08)
    edge.source.playbackRate.setTargetAtTime(0.88 + 0.21 * speed + 0.18 * touch, now, 0.26)
    air.gain.setTargetAtTime(0.13 - 0.05 * open + 0.03 * shift, now, 0.65)
    low.gain.setTargetAtTime((0.26 + 0.24 * swell + 0.12 * open) * body + 0.055 * p ** 6, now, 0.55)
    high.gain.setTargetAtTime((0.08 + breath * (0.24 + near * 0.09) + open * 0.19) * body, now, 0.49)
    murmur.gain.setTargetAtTime((0.085 + near * 0.27 + open * 0.21) * (0.67 + 0.33 * shift) * body, now, 0.32)
    choir.gain.setTargetAtTime(open * (0.2 + 0.12 * breath) + near * swell * 0.07, now, 0.34)
    reflections.gain.setTargetAtTime(1.28 - 0.52 * near + 0.36 * open + 0.33 * p, now, 0.48)
    tone.frequency.setTargetAtTime(980 + 1150 * near + 1550 * open + 970 * touch, now, 0.27)
  }
  return { master, update }
}

export class Sound {
  private ctx?: AudioContext
  private mix?: ReturnType<typeof orchestra>
  private loading?: Promise<void>
  private controller = new AbortController()
  private wanted = false
  private hidden = false
  private stopTimer?: number

  async enable() {
    this.wanted = true
    clearTimeout(this.stopTimer)
    const ctx = (this.ctx ??= new AudioContext())
    // Resume inside the user gesture, before any fetch has yielded.
    const start = ctx.resume()
    this.loading ??= load(ctx, this.controller.signal)
      .then((samples) => {
        if (!this.controller.signal.aborted) this.mix = orchestra(ctx, samples)
      })
      .catch((err) => {
        this.loading = undefined
        throw err
      })
    try {
      await Promise.all([start, this.loading])
      if (!this.wanted || this.hidden || !this.mix) return
      this.mix.master.gain.setTargetAtTime(0.41, ctx.currentTime, 0.18)
    } catch (error) {
      this.disable()
      throw error
    }
  }

  disable() {
    this.wanted = false
    const ctx = this.ctx
    if (!ctx) return
    this.mix?.master.gain.setTargetAtTime(0, ctx.currentTime, 0.022)
    clearTimeout(this.stopTimer)
    this.stopTimer = window.setTimeout(() => {
      if (!this.wanted && ctx.state === 'running') void ctx.suspend()
    }, 190)
  }

  freeze(hidden: boolean) {
    this.hidden = hidden
    if (!this.ctx || !this.wanted) return
    if (hidden) void this.ctx.suspend()
    else void this.enable().catch(() => {})
  }

  update(progress: number, touch: number, layer: number, pan: number) {
    if (this.wanted && !this.hidden) this.mix?.update(progress, touch, layer, pan)
  }

  dispose() {
    clearTimeout(this.stopTimer)
    this.wanted = false
    this.controller.abort()
    if (this.ctx) void this.ctx.close()
    this.mix = this.loading = this.ctx = undefined
  }
}
