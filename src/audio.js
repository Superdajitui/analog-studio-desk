import { clamp, random, tapes, keyNames } from './config.js'

const floor = 0.0001
const hz = (n) => 440 * 2 ** ((n - 69) / 12)
function gain(ac, value, out) {
  const g = ac.createGain()
  g.gain.value = value
  g.connect(out)
  return g
}
function filter(ac, type, freq, Q, out) {
  const node = ac.createBiquadFilter()
  node.type = type
  node.frequency.value = freq
  node.Q.value = Q
  node.connect(out)
  return node
}
function noiseBuffer(ac, pink = false) {
  const buf = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate)
  const f = buf.getChannelData(0),
    rnd = random(pink ? 682 : 109)
  let a = 0,
    b = 0,
    c = 0
  for (let i = 0; i < f.length; i++) {
    const w = rnd() * 2 - 1
    a = 0.99765 * a + w * 0.099046
    b = 0.963 * b + w * 0.2965164
    c = 0.57 * c + w * 1.0526913
    f[i] = pink ? (a + b + c + w * 0.1848) * 0.22 : w
  }
  return buf
}
function space(ac) {
  const ir = ac.createBuffer(2, Math.floor(ac.sampleRate * 1.94), ac.sampleRate)
  for (let k = 0; k < 2; k++) {
    const f = ir.getChannelData(k),
      rnd = random(934 + k)
    let u = 0
    for (let i = 0; i < f.length; i++) {
      u = 0.48 * u + 0.52 * (2 * rnd() - 1)
      f[i] = i > ac.sampleRate * 0.023 ? u * Math.exp((-4.6 * i) / f.length) : 0
    }
  }
  return ir
}
function playNode(node, output, time, end) {
  node.connect(output)
  node.start(time)
  if (end) node.stop(end)
  return node
}
function osc(ac, type, freq) {
  const n = ac.createOscillator()
  n.type = type
  n.frequency.value = freq
  return n
}
function env(ac, t, peak, attack, length, out) {
  const f = gain(ac, 0, out)
  f.gain.setValueAtTime(0, t)
  f.gain.linearRampToValueAtTime(peak, t + attack)
  f.gain.exponentialRampToValueAtTime(floor, t + length)
  return f
}
function modulate(ac, target, rate, amount, t, end) {
  const g = gain(ac, amount, target)
  return playNode(osc(ac, 'sine', rate), g, t, end)
}
export class Sound {
  constructor() {
    this.muted = false
    this.volume = 0.62
    this.failed = false
  }
  unlock() {
    if (this.failed) return false
    if (!this.ac) {
      try {
        const ac = (this.ac = new AudioContext({ latencyHint: 'interactive' }))
        const limit = ac.createDynamicsCompressor()
        limit.threshold.value = -14
        limit.ratio.value = 4
        limit.knee.value = 13
        limit.attack.value = 0.004
        limit.release.value = 0.19
        limit.connect(ac.destination)
        this.master = gain(ac, this.muted ? 0 : this.volume, limit)
        this.analyser = ac.createAnalyser()
        this.analyser.fftSize = 2048
        this.wave = new Float32Array(this.analyser.fftSize)
        this.analyser.connect(this.master)
        this.white = noiseBuffer(ac)
        this.pink = noiseBuffer(ac, true)
        this.ir = space(ac)
      } catch {
        this.failed = true
        return false
      }
    }
    if (this.ac.state === 'suspended')
      this.ac.resume().catch(() => {
        this.failed = true
      })
    return true
  }
  set(volume, muted) {
    this.muted = muted
    this.volume = clamp(volume)
    if (this.ac) this.master.gain.setTargetAtTime(muted ? 0 : this.volume, this.ac.currentTime, 0.012)
  }
  rms() {
    if (!this.analyser || this.muted) return 0
    this.analyser.getFloatTimeDomainData(this.wave)
    let s = 0
    for (const v of this.wave) s += v * v
    return Math.sqrt(s / this.wave.length) * this.volume
  }
  noise(pink = true) {
    const n = this.ac.createBufferSource()
    n.buffer = pink ? this.pink : this.white
    n.loop = true
    return n
  }
  tick(t, freq = 2030, amp = 0.26, length = 0.047) {
    const ac = this.ac
    const e = env(ac, t, amp, 0.001, length, this.master)
    playNode(this.noise(false), filter(ac, 'highpass', freq, 0.6, e), t, t + length)
    const body = osc(ac, 'sine', freq / 8)
    body.frequency.exponentialRampToValueAtTime(freq / 23, t + length)
    playNode(body, env(ac, t, amp * 0.82, 0.001, length, this.master), t, t + length)
  }
  button(id = 'select') {
    if (!this.ac) return
    const ac = this.ac,
      t = ac.currentTime,
      fr = 1790 + keyNames.indexOf(id) * 142
    this.tick(t, fr, 0.26, 0.041)
    this.tick(t + 0.065, fr * 0.79, 0.16, 0.066)
    if (id === 'eject' || id === 'reload') {
      this.tick(t + 0.158, 1175, 0.22, 0.12)
      const spring = osc(ac, 'triangle', 390)
      spring.frequency.exponentialRampToValueAtTime(137, t + 0.31)
      playNode(spring, env(ac, t + 0.069, 0.072, 0.01, 0.39, this.master), t + 0.069, t + 0.49)
    }
  }
  // The gear motor has its own envelope so a reversal can cut the previous run short.
  zoom(dir) {
    if (!this.ac) return
    const ac = this.ac,
      t = ac.currentTime,
      end = t + 0.325
    const motor = osc(ac, 'triangle', dir > 0 ? 112 : 201)
    motor.frequency.setValueAtTime(motor.frequency.value, t)
    motor.frequency.exponentialRampToValueAtTime(dir > 0 ? 231 : 90, end)
    modulate(ac, motor.frequency, 35, 4, t, end)
    const bus = gain(ac, 0, this.master)
    bus.gain.linearRampToValueAtTime(0.039, t + 0.03)
    bus.gain.linearRampToValueAtTime(0.031, end - 0.055)
    bus.gain.linearRampToValueAtTime(0, end)
    playNode(motor, bus, t, end)
    playNode(this.noise(), filter(ac, 'bandpass', 1230, 1.13, bus), t, end)
    for (let n = 0; n < 6; n++) this.tick(t + n * 0.048, 1180 + n * 90, 0.025, 0.023)
  }
  motor(direction) {
    if (!this.ac) return
    const ac = this.ac,
      t = ac.currentTime
    const card = direction === 'slide',
      up = direction === 'extend'
    if (!card && this.gear) {
      if (this.gear.cancelAndHoldAtTime) this.gear.cancelAndHoldAtTime(t)
      else {
        const v = this.gear.value
        this.gear.cancelScheduledValues(t)
        this.gear.setValueAtTime(v, t)
      }
      this.gear.linearRampToValueAtTime(0, t + 0.018)
    }
    const bus = gain(ac, 0, this.master)
    if (!card) this.gear = bus.gain
    const end = t + (card ? 0.84 : 0.55)
    bus.gain.linearRampToValueAtTime(card ? 0.125 : 0.082, t + 0.064)
    bus.gain.setValueAtTime(card ? 0.11 : 0.055, end - 0.105)
    bus.gain.linearRampToValueAtTime(0, end)
    const motor = osc(ac, 'sawtooth', card ? 76 : up ? 84 : 173)
    motor.frequency.setValueAtTime(motor.frequency.value, t)
    motor.frequency.exponentialRampToValueAtTime(card ? 131 : up ? 177 : 72, end - 0.12)
    motor.frequency.exponentialRampToValueAtTime(54, end)
    modulate(ac, motor.frequency, 28, 2.1, t, end)
    playNode(motor, filter(ac, 'bandpass', card ? 349 : 526, 1.52, bus), t, end)
    playNode(this.noise(), filter(ac, 'bandpass', card ? 1298 : 989, 1.4, bus), t, end)
    if (!card) this.tick(t, 2780, 0.16, 0.044)
  }
  foley(action) {
    if (!this.ac) return
    const ac = this.ac,
      t = ac.currentTime
    const rub = (hz, level, duration) => {
      const b = filter(ac, 'bandpass', hz, 1.02, env(ac, t, level, 0.048, duration, this.master))
      b.frequency.linearRampToValueAtTime(hz * 0.54, t + duration)
      playNode(this.noise(false), b, t, t + duration)
    }
    switch (action) {
      case 'dry':
        playNode(
          this.noise(),
          filter(ac, 'lowpass', 650, 0.73, env(ac, t, 0.17, 0.004, 0.099, this.master)),
          t,
          t + 0.1
        )
        break
      case 'release':
        this.tick(t, 2320, 0.19, 0.06)
        rub(1140, 0.052, 0.52)
        break
      case 'door':
        rub(864, 0.065, 0.44)
        break
      case 'closed':
        this.tick(t, 1230, 0.21, 0.075)
        this.tick(t + 0.054, 2890, 0.19, 0.052)
        break
      case 'pull':
        rub(2180, 0.105, 0.59)
        break
      case 'insert':
        rub(1450, 0.132, 0.62)
        break
      case 'seated':
        this.tick(t, 1125, 0.194, 0.083)
        break
      case 'lock':
        this.tick(t, 1956, 0.112, 0.048)
        break
      case 'paper':
        rub(3450, 0.112, 0.306)
        this.tick(t + 0.024, 3560, 0.051, 0.031)
        break
      case 'ratchet':
        this.tick(t, 2580, 0.05, 0.02)
        break
    }
  }
  shutter() {
    if (!this.ac) return
    const ac = this.ac,
      t = ac.currentTime
    this.tick(t, 2420, 0.46, 0.081)
    this.tick(t + 0.046, 1350, 0.39, 0.115)
    this.tick(t + 0.151, 1050, 0.18, 0.075)
    const recharge = osc(ac, 'sine', 3650)
    recharge.frequency.exponentialRampToValueAtTime(6460, t + 0.77)
    playNode(recharge, env(ac, t + 0.068, 0.012, 0.036, 1, this.master), t + 0.068, t + 1.08)
    const g = gain(ac, 0, this.master)
    g.gain.setValueAtTime(0, t + 0.143)
    g.gain.linearRampToValueAtTime(0.134, t + 0.244)
    g.gain.setValueAtTime(0.121, t + 1.26)
    g.gain.linearRampToValueAtTime(0, t + 1.44)
    const motor = osc(ac, 'sawtooth', 53)
    motor.frequency.setValueAtTime(53, t + 0.14)
    motor.frequency.linearRampToValueAtTime(109, t + 0.32)
    motor.frequency.setValueAtTime(108, t + 1.25)
    motor.frequency.exponentialRampToValueAtTime(41, t + 1.426)
    modulate(ac, motor.frequency, 18, 3, t + 0.15, t + 1.47)
    playNode(motor, filter(ac, 'bandpass', 335, 1.57, g), t + 0.148, t + 1.46)
    playNode(this.noise(), filter(ac, 'bandpass', 986, 1.2, g), t + 0.16, t + 1.43)
    this.tick(t + 1.413, 1207, 0.145, 0.071)
  }
  shake() {
    if (!this.ac) return
    const ac = this.ac,
      t = ac.currentTime
    if (t - (this.lastShake ?? -1) < 0.132) return
    this.lastShake = t
    const f = filter(ac, 'bandpass', 3300, 0.67, env(ac, t, 0.113, 0.024, 0.23, this.master))
    f.frequency.linearRampToValueAtTime(855, t + 0.19)
    playNode(this.noise(false), f, t, t + 0.25)
  }
  stop() {
    clearInterval(this.timer)
    const s = this.session
    if (!s) return
    this.session = null
    const t = this.ac.currentTime
    s.bus.gain.cancelScheduledValues(t)
    s.bus.gain.setTargetAtTime(0, t, 0.011)
    for (const node of s.voices) {
      try {
        node.stop(t + 0.07)
      } catch {}
    }
    setTimeout(() => {
      s.bus.disconnect()
      s.feedback?.disconnect()
    }, 220)
  }
  track(s, n) {
    s.voices.add(n)
    n.onended = () => s.voices.delete(n)
    return n
  }
  start(mode, tape, position) {
    this.stop()
    if (!this.ac || !['play', 'ff', 'rew'].includes(mode)) return
    const ac = this.ac,
      t = ac.currentTime
    const s = (this.session = { voices: new Set(), bus: gain(ac, 0, this.analyser), tape })
    s.bus.gain.setTargetAtTime(1, t, 0.018)
    if (mode !== 'play') {
      const f = osc(ac, 'triangle', mode === 'ff' ? 430 : 350)
      f.frequency.setValueAtTime(124, t)
      f.frequency.exponentialRampToValueAtTime(mode === 'ff' ? 623 : 507, t + 0.27)
      this.track(s, modulate(ac, f.frequency, 7.2, 18, t))
      this.track(s, playNode(f, gain(ac, 0.038, s.bus), t))
      this.track(s, playNode(this.noise(), filter(ac, 'bandpass', 1760, 2, gain(ac, 0.092, s.bus)), t))
      return
    }
    this.track(s, playNode(this.noise(), filter(ac, 'highpass', 3700, 0.64, gain(ac, 0.013, s.bus)), t))
    const tone = filter(ac, 'lowpass', [4300, 3050, 1470][tape] ?? 15700, 0.54, s.bus)
    if (tapes[tape].local) {
      const src = ac.createBufferSource()
      src.buffer = this.local
      src.connect(tone)
      this.track(s, src)
      this.track(s, modulate(ac, src.detune, 0.64, 1.9, t))
      this.track(s, modulate(ac, src.detune, 6.7, 0.44, t))
      src.start(t, position)
      return
    }
    const reverb = ac.createConvolver()
    reverb.buffer = this.ir
    reverb.connect(gain(ac, 0.33, tone))
    const delay = ac.createDelay(1)
    delay.delayTime.value = [0.386, 0.321, 0.562][tape]
    delay.connect(gain(ac, 0.183, tone))
    s.feedback = gain(ac, 0.278, delay)
    delay.connect(filter(ac, 'lowpass', 2150, 0.6, s.feedback))
    s.notes = gain(ac, 0.85, tone)
    s.notes.connect(reverb)
    s.notes.connect(delay)
    if (tape === 1) {
      const rain = filter(ac, 'lowpass', 2700, 0.42, gain(ac, 0.108, s.bus))
      this.track(s, playNode(this.noise(false), rain, t))
      this.track(s, modulate(ac, rain.frequency, 0.115, 660, t))
      this.track(s, playNode(this.noise(), filter(ac, 'lowpass', 700, 0.4, gain(ac, 0.086, s.bus)), t))
    }
    s.wow = gain(ac, 1, ac.createGain())
    this.track(s, modulate(ac, s.wow, 0.57, 3, t))
    this.track(s, modulate(ac, s.wow, 6.87, 0.79, t))
    const beat = 30 / tapes[tape].bpm
    s.step = Math.floor(position / beat)
    s.epoch = t - position
    const schedule = () => {
      if (s !== this.session) return
      const now = ac.currentTime
      s.step = Math.max(s.step, Math.floor((now - s.epoch) / beat))
      while (s.epoch + s.step * beat < now + 0.26) {
        this.compose(s, s.step, Math.max(now + 0.005, s.epoch + s.step * beat), beat)
        s.step++
      }
    }
    schedule()
    this.timer = setInterval(schedule, 53)
  }
  note(s, midi, t, amp, len, kind = 'keys', pan = 0) {
    const ac = this.ac
    const stereo = ac.createStereoPanner()
    stereo.pan.value = pan
    stereo.connect(s.notes)
    const slow = kind === 'pad',
      bass = kind === 'bass'
    const attack = slow ? 0.68 : bass ? 0.038 : 0.008
    const e = gain(ac, 0, stereo)
    e.gain.setValueAtTime(0, t)
    e.gain.linearRampToValueAtTime(amp, t + attack)
    e.gain.exponentialRampToValueAtTime(amp * (slow ? 0.64 : 0.29), t + len * 0.54)
    e.gain.exponentialRampToValueAtTime(floor, t + len)
    const fundamental = hz(midi)
    const waves = slow
      ? [
          ['triangle', 1, 0.72, -6],
          ['sawtooth', 1, 0.31, 5],
        ]
      : bass
        ? [
            ['sine', 1, 1, 0],
            ['triangle', 2, 0.15, -3],
          ]
        : [
            ['sine', 1, 1, 0],
            ['sine', 2, 0.25, 1.3],
            ['sine', 3.003, 0.079, 0],
          ]
    for (const [type, ratio, volume, cents] of waves) {
      const node = osc(ac, type, fundamental * ratio)
      node.detune.value = cents
      s.wow.connect(node.detune)
      const harmonic = gain(ac, volume, e)
      if (!slow && ratio > 1) {
        harmonic.gain.setValueAtTime(volume, t)
        harmonic.gain.exponentialRampToValueAtTime(0.0002, t + 0.29 + len * 0.17)
      }
      this.track(s, playNode(node, harmonic, t, t + len + 0.03))
      node.onended = () => {
        s.voices.delete(node)
        s.wow.disconnect(node.detune)
      }
    }
  }
  // Each bar is generated from its position, including after a seek.
  compose(s, i, t, b) {
    const bar = Math.floor(i / 8),
      beat = i % 8,
      r = random(131 + Math.imul(i, 89921))
    const chordSets = [
      [
        [41, 48, 57, 60, 64, 67],
        [45, 52, 55, 60, 64, 71],
        [38, 45, 53, 57, 60, 64],
        [43, 50, 53, 57, 62, 67],
        [36, 43, 52, 55, 59, 62],
        [40, 47, 55, 59, 62, 67],
        [41, 48, 52, 57, 60, 67],
        [43, 50, 57, 60, 65, 69],
      ],
      [
        [38, 45, 53, 57, 60],
        [34, 41, 50, 53, 57],
        [41, 48, 53, 57, 60],
        [36, 43, 52, 55, 62],
      ],
      [
        [36, 43, 51, 58, 62],
        [32, 39, 48, 55, 58],
        [39, 46, 55, 58, 65],
        [34, 41, 50, 55, 60],
      ],
    ][s.tape]
    const chord = chordSets[bar % chordSets.length]
    if (s.tape === 0) {
      if (!beat) this.note(s, chord[0], t, 0.12, b * 8, 'bass', -0.12)
      const pattern = bar % 2 ? [1, 3, 4, 5, 2, 4, 3, 5] : [2, 3, 4, 1, 5, 3, 4, 2]
      const pitch = chord[pattern[beat]]
      this.note(s, pitch, t, 0.12 + r() * 0.039, b * (5 + r()), 'keys', (pitch - 54) / 53)
      if ((beat === 2 || beat === 6) && r() > 0.38)
        this.note(s, chord[3] + 12, t + 0.03, 0.062, b * 5, 'keys', 0.26)
    } else if (s.tape === 1) {
      if (!beat)
        chord
          .slice(0, 4)
          .forEach((n, j) => this.note(s, n, t + j * 0.02, 0.071, b * 8, 'keys', -0.19 + j * 0.11))
      const scale = [57, 60, 62, 65, 67, 69, 72, 74]
      if (r() > (beat % 2 ? 0.64 : 0.27))
        this.note(
          s,
          scale[Math.floor(r() * scale.length)],
          t + (beat % 2 ? 0.048 : 0.005),
          0.127,
          b * 5,
          'keys',
          0.22
        )
      if (r() > 0.41) {
        const at = t + 0.27 * r()
        this.track(
          s,
          playNode(this.noise(false), env(this.ac, at, 0.047, 0.0008, 0.02, s.notes), at, at + 0.024)
        )
      }
    } else {
      if (!beat)
        chord.slice(1).forEach((n, j) => this.note(s, n, t + 0.026 * j, 0.091, b * 10, 'pad', -0.45 + j * 0.27))
      if (beat % 2 === 0 || beat === 7)
        this.note(s, chord[0] + (beat === 7 ? 12 : 0), t, 0.149, b * 2.2, 'bass')
    }
  }
  async decode(file) {
    if (!this.unlock()) throw Error('此浏览器不支持音频解码')
    return this.ac.decodeAudioData(await file.arrayBuffer())
  }
}
