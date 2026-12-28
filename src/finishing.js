import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import * as T from 'three'
import { disk, group, ground, tube, box } from './parts.js'
import { canvas, texture, rect, line } from './textures.js'
import { TAU } from './config.js'

// All stationary contact shadows are painted once in table coordinates.
// No transparent surfaces have to compete with the stone for depth.
export function contactAtlas() {
  const c = canvas(2048)
  c.translate(1024, 1024)
  c.scale(128, 128)
  return {
    c,
    stamp(ctx, w, h, x, z, angle = 0) {
      c.save()
      c.translate(x, z)
      c.rotate(-angle)
      c.drawImage(ctx.canvas, -w / 2, -h / 2, w, h)
      c.restore()
    },
  }
}

// Orthographic key-light depth -> coverage at y=0 -> separable Gaussian.
// The result stays in light space while the observer orbits the desk.
export function penumbra(material, atlas, windowMask) {
  const targets = [0, 1].map(
    () => new T.WebGLRenderTarget(640, 640, { depthBuffer: false, format: T.RedFormat })
  )
  const uniforms = {
    coverage: { value: targets[1].texture },
    contacts: { value: texture(atlas.c, true) },
    panes: { value: texture(windowMask, true) },
    curtain: { value: 0 },
    ready: { value: 0 },
  }
  for (const key of ['contacts', 'panes'])
    uniforms[key].value.wrapS = uniforms[key].value.wrapT = T.ClampToEdgeWrapping
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    const src = T.ShaderChunk.shadowmap_pars_fragment
    const head = '#elif defined( SHADOWMAP_TYPE_PCF_SOFT )'
    const start = src.indexOf(head),
      end = src.indexOf('#elif defined( SHADOWMAP_TYPE_VSM )', start)
    const lookup = head + '\n shadow = 1.0 - ready * texture2D(coverage,shadowCoord.xy).r;\n'
    shader.vertexShader =
      'varying vec2 tableXY;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n tableXY = position.xy;')
    shader.fragmentShader = [
      'varying vec2 tableXY;',
      'uniform sampler2D coverage, contacts, panes;',
      'uniform float ready, curtain;',
      shader.fragmentShader
        .replace('#include <shadowmap_pars_fragment>', src.slice(0, start) + lookup + src.slice(end))
        .replace(
          '#include <fog_fragment>',
          [
            'float windowShade=texture2D(panes,tableXY/17.0+0.5).a;',
            'float contactShade=texture2D(contacts,tableXY/16.0+0.5).a * (1.0-smoothstep(7.7,8.0,abs(tableXY.x)));',
            'gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(.29,.28,.31),windowShade*curtain);',
            'gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(.073,.065,.056),contactShade);',
            '#include <fog_fragment>',
          ].join('\n')
        ),
    ].join('\n')
  }
  const pass = new FullScreenQuad(
    new T.ShaderMaterial({
      depthWrite: false,
      depthTest: false,
      uniforms: { source: { value: null }, horizontal: { value: true }, receiver: { value: new T.Vector3() } },
      vertexShader: 'varying vec2 coord;void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: [
        '#include <packing>',
        'varying vec2 coord;uniform sampler2D source;uniform bool horizontal;uniform vec3 receiver;',
        'void main(){',
        'vec2 axis=horizontal?vec2(1.,0.):vec2(0.,1.);',
        'float v=0., w=0.;',
        'for(int j=-10;j<=10;j++){',
        ' float k=float(j);vec2 uv=coord+axis*k/640.;',
        ' vec4 sampleDepth=texture2D(source,uv);',
        ' float a=horizontal?step(unpackRGBAToDepth(sampleDepth),dot(receiver,vec3(uv,1.))):sampleDepth.r;',
        ' float weight=exp(-.028*k*k);v+=weight*a;w+=weight;',
        '}',
        'gl_FragColor=vec4(v/w,0.,0.,1.);}',
      ].join('\n'),
    })
  )
  const inv = new T.Matrix4()
  return {
    curtain: uniforms.curtain,
    refresh(renderer, shadow) {
      if (!shadow.map) return
      const u = pass.material.uniforms,
        prev = renderer.getRenderTarget()
      const a = inv.copy(shadow.matrix).invert().elements
      // Solve y = a1*u + a5*v + a9*depth + a13 for the desk plane.
      u.receiver.value.set(-a[1] / a[9], -a[5] / a[9], -a[13] / a[9] + shadow.bias)
      for (let i = 0; i < 2; i++) {
        u.source.value = i === 0 ? shadow.map.texture : targets[0].texture
        u.horizontal.value = i === 0
        renderer.setRenderTarget(targets[i])
        pass.render(renderer)
      }
      renderer.setRenderTarget(prev)
      uniforms.ready.value = 1
    },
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
function cordContact(atlas, cord, size, x, z) {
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
  atlas.stamp(c, size, size, x, z)
}
export function accessories(scene, m, atlas) {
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
  cordContact(atlas, wrist, 2.2, -2.78, 0.81)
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
  cordContact(atlas, wire, 8, 5.75, 1.5)
  wire.castShadow = true
  ground(phones)
  return { loop, phones }
}
export function ambientPatch(atlas, root, w, d, opacity) {
  const c = canvas(384)
  const g = c.createRadialGradient(192, 192, 0, 192, 192, 192)
  g.addColorStop(0, '#fff')
  g.addColorStop(0.52, '#ffffffa1')
  g.addColorStop(1, '#ffffff00')
  c.fillStyle = g
  c.beginPath()
  c.arc(192, 192, 192, 0, TAU)
  c.fill()
  const v = root.localToWorld(new T.Vector3())
  atlas.c.save()
  atlas.c.globalAlpha = opacity
  atlas.stamp(c, w, d, v.x, v.z)
  atlas.c.restore()
}
