import * as T from 'three'
import { TAU, Spring, clamp, lerp, ease, damp } from './config.js'
import { canvas, texture, rect } from './textures.js'
import { paper, grade, stamp, paperFace, chemistry } from './art.js'
import { group, interactive, mesh } from './parts.js'

const W = 0.8,
  H = (W * paper.height) / paper.width,
  unit = W / paper.width
// A staggered fan within the full footprint of the staging strip, including rotation.
const packSize = 10
const X = new T.Vector3(1, 0, 0),
  Y = new T.Vector3(0, 1, 0)
const flat = (yaw) =>
  new T.Quaternion().setFromAxisAngle(Y, yaw).multiply(new T.Quaternion().setFromAxisAngle(X, -Math.PI / 2))
function sheetGeometry(w, h, shift = 0, z = 0, back = false) {
  const g = new T.PlaneGeometry(w, h, 24, 30)
  if (back) g.rotateY(Math.PI)
  g.translate(0, shift, z)
  const pos = g.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i) / W,
      v = pos.getY(i) / H
    pos.setZ(i, z + 0.0048 * (u * u + v * v))
  }
  g.computeVertexNormals()
  return g
}
function paperMap(meta, back) {
  return texture(paperFace(meta, back, null, 1 / 3))
}
function contactTexture() {
  const c = canvas(384, 468)
  c.filter = 'blur(5px)'
  rect(c, 37, 44, 310, 380, 6, '#ffffffbb')
  c.filter = 'blur(13px)'
  rect(c, 38, 46, 310, 380, 6, '#ffffff5b')
  return texture(c)
}
function makePrint(world, image, ev, id, mask, contact) {
  const meta = stamp(new Date(), ev, id)
  const root = interactive(group(world.scene, 0, 0, 0, 'PRINT_' + id), 'print', 'PRINT  ·  检视')
  const front = world.mats.paper.clone()
  front.map = paperMap(meta, false)
  const back = world.mats.paper.clone()
  back.map = paperMap(meta, true)
  const plane = mesh(root, sheetGeometry(W, H), front, 0, 0, 0)
  mesh(root, sheetGeometry(W, H, 0, -0.0016, true), back, 0, 0, 0, false)
  const shadeMaterial = new T.MeshBasicMaterial({
    map: contact,
    transparent: true,
    depthWrite: false,
    color: 0x161411,
    toneMapped: false,
  })
  const shadow = new T.Mesh(new T.PlaneGeometry(W * 1.24, H * 1.24), shadeMaterial)
  shadow.renderOrder = -1
  world.scene.add(shadow)
  // Limit GPU memory per physical print. Export always uses the native-resolution original.
  const filmMap = canvas(756, 1008)
  filmMap.drawImage(image.canvas, 0, 0, 756, 1008)
  const film = world.mats.phys(0xffffff, {
    map: texture(filmMap),
    // Matte emulsion still receives the desk's diffuse light, without a mirror highlight.
    roughness: 0.8,
    specularIntensity: 0,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  })
  const progress = { value: 0 }
  const inspection = { value: 0 }
  film.onBeforeCompile = (shader) => {
    shader.uniforms.develop = progress
    shader.uniforms.emulsion = { value: mask }
    shader.uniforms.inspection = inspection
    shader.fragmentShader =
      'uniform float develop, inspection;\nuniform sampler2D emulsion;\n' + shader.fragmentShader
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      [
        'float fog = texture2D(emulsion, vMapUv).r;',
        'float reaction = smoothstep(0.0, 0.63, develop * 1.32 - fog * 0.69);',
        'vec3 film = texture2D(map, vMapUv).rgb;',
        'vec3 latent = vec3(0.192, 0.237, 0.201) + (fog - 0.5) * 0.029;',
        'vec3 faded = mix(vec3(dot(film, vec3(0.3,0.6,0.1))), film, reaction);',
        'diffuseColor.rgb *= mix(latent, faded, reaction);',
      ].join('\n')
    )
    // Blend to the developing print's original linear color before sRGB conversion.
    // This keeps contrast and EV stable when tilting, while the paper border stays lit.
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <colorspace_fragment>',
      'gl_FragColor.rgb = mix(gl_FragColor.rgb, diffuseColor.rgb, inspection);\n#include <colorspace_fragment>'
    )
  }
  const coating = mesh(
    root,
    sheetGeometry(
      paper.imageW * unit,
      paper.imageH * unit,
      (paper.height / 2 - paper.border - paper.imageH / 2) * unit,
      0.00046
    ),
    film,
    0,
    0,
    0,
    false
  )
  coating.receiveShadow = false
  const angle = (Math.random() - 0.5) * 0.174
  const stage = { position: new T.Vector3(), rotation: flat(angle) }
  const eject = new Spring(0, 9, 0.76)
  const dispose = () => {
    shadow.removeFromParent()
    shadow.geometry.dispose()
    shadeMaterial.dispose()
    root.removeFromParent()
    for (const o of root.children) {
      o.geometry.dispose()
      o.material.map.dispose()
      o.material.map.image.width = 0
      o.material.dispose()
    }
    image.canvas.width = 0
    root.clear()
  }
  return {
    root,
    plane,
    shadow,
    stage,
    dispose,
    meta,
    image,
    taken: Date.now(),
    progress,
    inspection,
    age: 0,
    eject,
    ev,
    id,
    done: false,
  }
}

export class Prints {
  constructor(world, sound) {
    this.world = world
    this.sound = sound
    this.currentPackPrints = []
    this.serial = 0
    this.mask = texture(chemistry(), true)
    this.contact = contactTexture()
    this.rotateX = new Spring(0, 17)
    this.rotateY = new Spring(0, 17)
    this.flipAngle = new Spring(0, 12, 0.82)
    this.lift = new Spring(0, 10, 0.92)
    this.lastSign = 0
    this.lastShake = -10
  }
  get items() {
    return this.currentPackPrints
  }
  clearPack() {
    for (const p of this.items) p.dispose()
    this.currentPackPrints.length = 0
    this.serial = 0
    this.world.clearPrints()
    this.onClear?.()
  }
  get busy() {
    return this.items.some((p) => !p.done)
  }
  shoot(src, ev) {
    if (this.busy || this.focus || this.replacing) return
    if (this.items.length >= packSize) return
    const p = makePrint(
      this.world,
      grade(src, ev, ++this.serial * 2817),
      ev,
      this.serial,
      this.mask,
      this.contact
    )
    src.width = 0
    p.order = this.serial
    this.items.push(p)
    this.layout()
    this.eject(p, 0)
    return p
  }
  layout() {
    const stack = this.items.slice().sort((a, b) => a.order - b.order)
    const n = stack.length
    // Keep a visible edge of every shot. Open a little space as each print comes out.
    stack.forEach((p, i) => {
      const x = n < 3 ? [-1.35, -2.42][p.id - 1] : lerp(-2.82, -0.59, (p.id - 1) / (n - 1))
      p.stage.position.set(x, 0.008 + i * 0.006, 2.15 + 0.011 * Math.sin(p.id * 2.3))
      if (p.done && p !== this.focus) p.root.position.y = p.stage.position.y
    })
  }
  eject(p, dt) {
    const t = p.age,
      exit = this.world.cam.exit
    const advance = ease((t - 0.135) / 1.203)
    p.eject.goal = t > 1.22 ? 1 : 0
    const kick = p.eject.step(dt)
    const center = -H * 0.5 + 0.002 + advance * (H + 0.031) + kick * 0.112
    // Keep the leading sheet flat between the rollers until its tail clears the lip.
    const tilt = 0.099 * ease((advance - 0.972) / 0.028) - 0.019 * kick
    const pos = exit.localToWorld(new T.Vector3(0, -Math.tan(tilt) * center, center))
    const yaw = this.world.cam.root.rotation.y
    const rot = flat(yaw).multiply(new T.Quaternion().setFromAxisAngle(X, tilt))
    const fall = ease((t - 1.5) / 0.693)
    p.root.position.copy(pos).lerp(p.stage.position, fall)
    p.root.position.y += Math.sin(Math.PI * fall) * 0.036
    p.root.quaternion.copy(rot).slerp(p.stage.rotation, fall)
    if (fall === 1) p.done = true
  }
  pick(root) {
    const p = this.items.find((x) => x.root === root)
    if (!p || this.focus || !p.done || this.replacing) return false
    p.order = Math.max(...this.items.map((item) => item.order)) + 0.01
    this.layout()
    this.focus = p
    this.lift.goal = 1
    this.world.orbit.enabled = false
    this.rotateX.goal = this.rotateY.goal = this.flipAngle.goal = 0
    this.lastSign = 0
    this.lastShake = -10
    this.sound.shake()
    return true
  }
  flip() {
    if (!this.focus) return
    this.flipAngle.goal = this.flipAngle.goal === 0 ? Math.PI : 0
    this.sound.shake()
  }
  drag(dx, dy, now) {
    if (!this.focus) return
    this.rotateY.goal = clamp(this.rotateY.goal + dx * 0.009, -1.35, 1.35)
    this.rotateX.goal = clamp(this.rotateX.goal + dy * 0.008, -1.06, 1.06)
    const sign = Math.sign(dx)
    if (Math.abs(dx) > 3) {
      if (this.lastSign && sign !== this.lastSign && now - this.lastShake < 0.38) {
        this.focus.progress.value = clamp(this.focus.progress.value + 0.065)
        this.sound.shake()
      }
      this.lastSign = sign
      this.lastShake = now
    }
  }
  release() {
    this.rotateX.goal = this.rotateY.goal = 0
  }
  putDown() {
    if (!this.focus) return
    this.lift.goal = 0
    this.release()
    this.flipAngle.goal = 0
    this.sound.shake()
  }
  inspect(dt) {
    const p = this.focus,
      camera = this.world.camera
    const amount = clamp(this.lift.step(dt))
    p.inspection.value = ease((amount - 0.05) / 0.32)
    const distance = 1.42
    const height = (2 * distance * Math.tan((camera.fov * TAU) / 720)) / camera.zoom
    const size = Math.min((height * 0.626) / H, (height * camera.aspect * 0.825) / W)
    const at = new T.Vector3(0, height * 0.032, -distance).applyMatrix4(camera.matrixWorld)
    const rot = camera.quaternion
      .clone()
      .multiply(new T.Quaternion().setFromAxisAngle(Y, this.flipAngle.step(dt) + this.rotateY.step(dt)))
      .multiply(new T.Quaternion().setFromAxisAngle(X, this.rotateX.step(dt)))
    p.root.position.copy(p.stage.position).lerp(at, amount)
    p.root.position.y += Math.sin(amount * Math.PI) * 0.42
    p.root.quaternion.copy(p.stage.rotation).slerp(rot, amount)
    p.root.scale.setScalar(lerp(1, size, amount))
    p.plane.castShadow = amount < 0.25
    if (!this.lift.goal && amount < 0.001) {
      p.root.position.copy(p.stage.position)
      p.root.quaternion.copy(p.stage.rotation)
      p.root.scale.setScalar(1)
      this.lift.x = this.lift.v = 0
      this.flipAngle.x = this.flipAngle.v = 0
      this.focus = null
      this.world.orbit.enabled = true
    }
  }
  update(dt) {
    for (const p of this.items) {
      p.age += dt
      p.progress.value = clamp(p.progress.value + dt / 7.32)
      if (!p.done) this.eject(p, dt)
      else if (p !== this.focus) {
        const x = p.stage.position.x
        p.root.position.x = Math.abs(x - p.root.position.x) < 0.00001 ? x : damp(p.root.position.x, x, 9, dt)
      }
    }
    if (this.focus) this.inspect(dt)
    for (const p of this.items) {
      const s = p.shadow
      s.visible = p !== this.focus && p.root.position.y < 0.15
      if (s.visible) {
        s.position.copy(p.root.position)
        s.position.y = Math.max(0.003, p.root.position.y - 0.0024)
        s.position.x += 0.008
        s.quaternion.copy(p.stage.rotation)
        s.material.opacity = 0.6 * clamp(1 - p.root.position.y / 0.15)
      }
    }
  }
}
