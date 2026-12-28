import * as T from 'three'
import { disk, group, ground, tube, box } from './parts.js'
import { canvas, texture, rect, line } from './textures.js'
import { TAU } from './config.js'

// The desk receives a wider filter than the lettering and control surfaces.
// A rotated disk footprint softens the distant edge of a window-lit shadow.
export function penumbra(material) {
  material.onBeforeCompile = (shader) => {
    const src = T.ShaderChunk.shadowmap_pars_fragment
    const head = '#elif defined( SHADOWMAP_TYPE_PCF_SOFT )'
    const start = src.indexOf(head),
      end = src.indexOf('#elif defined( SHADOWMAP_TYPE_VSM )', start)
    const soft =
      [
        head,
        'float a = 6.2831853 * fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(0.06711,0.00584))));',
        'vec2 d = vec2(cos(a), sin(a));',
        'mat2 stepAngle = mat2(-.737368, .67549, -.67549, -.737368);',
        'float coverage = 0.;',
        'for(int j=0; j<22; j++){',
        '  vec2 uv = shadowCoord.xy + d * (0.0006 + float(j) * 0.000798);',
        '  coverage += texture2DCompare(shadowMap,uv,shadowCoord.z);',
        '  d = stepAngle*d;',
        '}',
        'shadow = coverage / 22.;',
      ].join('\n') + '\n'
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <shadowmap_pars_fragment>',
      src.slice(0, start) + soft + src.slice(end)
    )
  }
}
function cordMaterial(m) {
  const c = canvas(256)
  rect(c, 0, 0, 256, 256, 0, '#776c60')
  for (let j = -256; j < 550; j += 16) {
    line(c, -2, j, 258, j + 192, '#201a14', 6)
    line(c, -2, j + 192, 258, j, '#ece4d8', 3)
  }
  const map = texture(c, true)
  map.repeat.set(8, 1)
  return m.std(0x34312b, 0.62, 0.07, { bumpMap: map, bumpScale: 0.011 })
}
function cordContact(scene, cord, size, x, z) {
  const c = canvas(768)
  const path = cord.geometry.parameters.path
  const k = 768 / size
  for (const [spread, opacity, offset] of [
    [0.013, 0.54, 0.006],
    [0.042, 0.35, 0.013],
    [0.079, 0.23, 0.044],
  ]) {
    c.filter = 'blur(' + k * spread + 'px)'
    c.lineWidth = k * (0.034 + spread * 0.21)
    c.lineCap = 'round'
    c.lineJoin = 'round'
    c.strokeStyle = 'rgba(255,255,255,' + opacity + ')'
    c.beginPath()
    for (const p of path.getPoints(340)) {
      const u = 384 + (p.x - x + offset + p.y * 0.15) * k,
        v = 384 + (p.z - z) * k
      if (p.y < 0.058 + spread * 2) c.lineTo(u, v)
      else c.moveTo(u, v)
    }
    c.stroke()
  }
  const map = texture(c)
  map.wrapS = map.wrapT = T.ClampToEdgeWrapping
  const layer = new T.Mesh(
    new T.PlaneGeometry(size, size),
    new T.MeshBasicMaterial({ map, color: 0x211d19, transparent: true, depthWrite: false, toneMapped: false })
  )
  layer.rotation.x = -Math.PI / 2
  layer.position.set(x, 0.0018, z)
  layer.renderOrder = -1
  scene.add(layer)
}
export function accessories(scene, m) {
  const loop = group(scene, 0, 0, 0, 'CAM_WristStrap')
  const braid = cordMaterial(m)
  const eye = group(loop, -2.586, 0.812, 0.07)
  eye.rotation.y = -Math.PI / 2 + 0.24
  disk(eye, m.gun, 0.083, 0.058, 0, 0, 0)
  disk(eye, m.silver, 0.063, 0.055, 0, 0, 0.034)
  disk(eye, m.rubber, 0.058, 0.024, 0, 0, 0.067)
  const wrist = tube(
    loop,
    braid,
    [
      [-2.656, 0.817, 0.095],
      [-2.743, 0.781, 0.139],
      [-2.841, 0.593, 0.175],
      [-2.898, 0.37, 0.233],
      [-2.993, 0.149, 0.32],
      [-3.04, 0.043, 0.47],
      [-3.031, 0.025, 0.677],
      [-2.956, 0.024, 0.885],
      [-2.828, 0.024, 1.097],
      [-2.643, 0.024, 1.265],
      [-2.506, 0.025, 1.25],
      [-2.481, 0.024, 1.11],
      [-2.585, 0.024, 0.91],
      [-2.735, 0.03, 0.672],
      [-2.834, 0.122, 0.436],
      [-2.854, 0.361, 0.276],
      [-2.81, 0.58, 0.211],
      [-2.743, 0.739, 0.168],
      [-2.65, 0.795, 0.104],
    ],
    0.023,
    148
  )
  cordContact(scene, wrist, 2.2, -2.78, 0.81)
  const ferrule = group(loop, -2.816, 0.567, 0.199)
  ferrule.rotation.order = 'YXZ'
  ferrule.rotation.x = 1.813
  ferrule.rotation.z = -0.29
  box(ferrule, m.ring, 0.092, 0.079, 0.156, 0.027, 0, 0, 0)
  for (const z of [-0.057, 0.057]) box(ferrule, m.silver, 0.094, 0.081, 0.013, 0.006, 0, 0, z)
  ground(loop)
  const phones = group(scene, 0, 0, 0, 'DECK_PatchCable')
  const jack = group(phones, 2.808, 1.159, 0.064)
  jack.rotation.y = Math.PI / 2 - 0.22
  disk(jack, m.gold, 0.052, 0.087, 0, 0, 0.006)
  disk(jack, m.black, 0.065, 0.153, 0, 0, 0.125, 0.014)
  disk(jack, m.silver, 0.066, 0.023, 0, 0, 0.073)
  for (let i = 0; i < 4; i++) disk(jack, m.rubber, 0.04 - i * 0.004, 0.019, 0, 0, 0.208 + i * 0.018)
  const wire = tube(
    phones,
    m.rubber,
    [
      [3.061, 1.16, 0.12],
      [3.187, 1.118, 0.188],
      [3.23, 0.875, 0.291],
      [3.152, 0.47, 0.328],
      [3.068, 0.203, 0.372],
      [3.102, 0.067, 0.486],
      [3.26, 0.018, 0.595],
      [3.474, 0.018, 0.631],
      [3.971, 0.018, 0.432],
      [4.629, 0.018, 0.218],
      [4.948, 0.018, 0.55],
      [4.78, 0.018, 1.27],
      [4.465, 0.018, 2.35],
      [5.7, 0.018, 3.22],
      [9, 0.018, 3.58],
    ],
    0.017,
    196
  )
  cordContact(scene, wire, 8, 5.75, 1.5)
  wire.castShadow = true
  ground(phones)
  return { loop, phones }
}
export function ambientPatch(scene, root, w, d, opacity) {
  const c = canvas(384)
  const g = c.createRadialGradient(192, 192, 0, 192, 192, 192)
  g.addColorStop(0, '#fff')
  g.addColorStop(0.52, '#ffffffa1')
  g.addColorStop(1, '#ffffff00')
  c.fillStyle = g
  c.beginPath()
  c.arc(192, 192, 192, 0, TAU)
  c.fill()
  const o = new T.Mesh(
    new T.PlaneGeometry(w, d),
    new T.MeshBasicMaterial({
      color: 0x161411,
      map: texture(c),
      transparent: true,
      opacity,
      depthWrite: false,
      toneMapped: false,
    })
  )
  o.rotation.x = -Math.PI / 2
  o.renderOrder = -1
  const v = root.localToWorld(new T.Vector3())
  o.position.set(v.x, 0.0019, v.z)
  scene.add(o)
  return o
}
