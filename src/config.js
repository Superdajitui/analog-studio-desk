export const TAU = Math.PI * 2
export const clamp = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x))
export const lerp = (a, b, t) => a + (b - a) * t
export const ease = (t) => ((t = clamp(t)), t * t * (3 - 2 * t))
export const damp = (x, target, k, dt) => lerp(x, target, -Math.expm1(-k * dt))
export const pad = (v, n = 2) => String(Math.floor(v)).padStart(n, '0')
export const clock = (t) => pad(t / 60) + ':' + pad(t % 60)
export const signed = (n) => (n < -0.049 ? '−' : '+') + Math.abs(n).toFixed(1)
export function random(seed) {
  return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
}

// Analytic damped spring. Position and velocity stay continuous at each new target.
export class Spring {
  constructor(value = 0, frequency = 20, damping = 0.74) {
    this.x = this.goal = value
    this.v = 0
    this.w = frequency
    this.z = damping
  }
  step(dt) {
    const a = this.z * this.w,
      b = Math.sqrt(this.w ** 2 - a * a)
    const c = Math.cos(b * dt),
      s = Math.sin(b * dt) / b,
      f = Math.exp(-a * dt)
    const dx = this.x - this.goal
    this.x = this.goal + f * (dx * c + (this.v + a * dx) * s)
    this.v = f * (this.v * c - (a * this.v + this.w ** 2 * dx) * s)
    return this.x
  }
}
export const colors = ['#c45a4a', '#d9934e', '#6c907b', '#4c6c84']
export const themes = [
  {
    id: 'DAY',
    title: '日光',
    bg: 0xeae6df,
    table: 0xded9ce,
    key: 0xffefd9,
    pos: [-5.6, 5, 2.9],
    power: 2.32,
    sky: 0xe7efff,
    fill: 0.35,
    rim: 0xe6efff,
    edge: 0.79,
    env: 0.54,
    spot: 0,
    shade: 0.235,
  },
  {
    id: 'DARKROOM',
    title: '暗房',
    bg: 0x151514,
    table: 0x272729,
    key: 0xffefd8,
    pos: [-2.8, 6, 1],
    power: 0.29,
    sky: 0xb4c1d6,
    fill: 0.24,
    rim: 0xb6d7ff,
    edge: 1.65,
    env: 0.295,
    spot: 22,
    shade: 0,
  },
  {
    id: 'DUSK',
    title: '黄昏',
    bg: 0xae8272,
    table: 0xdcbba4,
    key: 0xffa354,
    pos: [-7, 2.65, 2.1],
    power: 4.3,
    sky: 0x6e8ba8,
    fill: 1.12,
    rim: 0xffbd83,
    edge: 1.28,
    env: 0.62,
    spot: 0,
    shade: 0.47,
  },
]
export const views = [
  { pos: [0.1, 3.1, 7.6], at: [0, 0.72, 0.15], span: 6.5 },
  { pos: [0.135, 2.43, 5.34], at: [-1.65, 0.502, 0.23], span: 3.25 },
  { pos: [-0.47, 2.45, 3.91], at: [1.7, 0.62, -0.05], span: 2.98 },
  { pos: [-1.45, 3.7, 3.42], at: [-1.47, 0.02, 2.17], span: 3.92 },
]
// Physical travel from the nested, powered-down stops, in scene units.
export const lenses = [
  { mm: 24, stop: '2.8', name: '广角', code: 'WIDE', zoom: 0.6, barrel: 0.053, focus: 0.059, guide: 0.91 },
  { mm: 50, stop: '1.8', name: '中焦', code: 'STD', zoom: 1, barrel: 0.155, focus: 0.15, guide: 0.845 },
  { mm: 103, stop: '4', name: '长焦', code: 'TELE', zoom: 2.5, barrel: 0.252, focus: 0.259, guide: 0.766 },
]
export const tapes = [
  {
    name: 'MORNING PIANO',
    duration: 196,
    color: 0xe3d6b7,
    ink: '#292827',
    paper: '#f1ead6',
    bands: ['#bd3820', '#e87534', '#eda949'],
    bpm: 74,
  },
  {
    name: 'RAINY PENTATONIC',
    duration: 242,
    color: 0x4c687c,
    ink: '#16344d',
    paper: '#c9d8d8',
    bands: ['#334762', '#5d8ea0', '#98babb'],
    bpm: 82,
  },
  {
    name: 'DUSK ANALOG',
    duration: 218,
    color: 0xa55c2a,
    ink: '#532c21',
    paper: '#f1cf9d',
    bands: ['#642c31', '#b44826', '#dc892b'],
    bpm: 68,
  },
]
export const keyNames = ['play', 'pause', 'rew', 'ff', 'stop', 'eject']
export const keyLabels = ['播放', '暂停', '快退', '快进', '停止', '弹舱']
export const frameNames = ['光影建筑', '落日海岸', '雨夜街灯', '窗边绿植']
