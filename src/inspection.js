import * as T from 'three'
import { ease } from './config.js'

// Close focusing uses a second scene. The print keeps its world transform while
// the desk is sampled behind it with a soft, circular out-of-focus kernel.
export function inspectionPass(renderer, scene, camera, size) {
  const foreground = new T.Scene()
  foreground.environment = scene.environment
  foreground.environmentIntensity = 0.42
  const key = new T.DirectionalLight(0xfff3dd, 1.74)
  const fill = new T.HemisphereLight(0xf1f3ff, 0xe0c5a6, 0.36)
  foreground.add(key, fill)
  const buffer = new T.WebGLRenderTarget(1, 1, {
    type: renderer.extensions.has('EXT_color_buffer_float') ? T.HalfFloatType : T.UnsignedByteType,
    depthBuffer: true,
  })
  const uniforms = {
    sceneColor: { value: buffer.texture },
    blur: { value: new T.Vector2() },
    focus: { value: 0 },
  }
  const material = new T.ShaderMaterial({
    uniforms,
    depthTest: false,
    depthWrite: false,
    vertexShader: 'varying vec2 st; void main(){ st=uv; gl_Position=vec4(position.xy,0.,1.); }',
    fragmentShader: [
      'varying vec2 st;',
      'uniform vec2 blur;',
      'uniform float focus;',
      'uniform sampler2D sceneColor;',
      'void main(){',
      '  vec3 color=min(vec3(2.),texture2D(sceneColor,st).rgb);',
      '  vec2 v = vec2(.85,.526);',
      '  mat2 rot = mat2(-.737368, .67549, -.67549, -.737368);',
      '  for(int i=1;i<=24;i++){',
      '    v=rot*v;',
      '    color+=min(vec3(2.),texture2D(sceneColor,st+blur*v*sqrt(float(i)/24.)).rgb);',
      '  }',
      '  color*=.04*(1.-focus*.61);',
      '  gl_FragColor=vec4(color,1.);',
      '  #include <tonemapping_fragment>',
      '  #include <colorspace_fragment>',
      '}',
    ].join('\n'),
  })
  const backdrop = new T.Mesh(new T.PlaneGeometry(2, 2), material)
  backdrop.frustumCulled = false
  backdrop.renderOrder = -100
  foreground.add(backdrop)
  let subject
  return (card = null, amount = 0) => {
    const t = ease((amount - 0.18) / 0.64)
    const next = t > 0 ? card : null
    if (subject !== next) {
      if (subject) scene.add(subject)
      if (next) foreground.add(next)
      subject = next
      renderer.shadowMap.needsUpdate = true
    }
    if (!subject) return renderer.render(scene, camera)
    buffer.setSize(Math.max(2, Math.round(size.width * 0.55)), Math.max(2, Math.round(size.height * 0.55)))
    renderer.setRenderTarget(buffer)
    renderer.render(scene, camera)
    renderer.setRenderTarget(null)
    uniforms.focus.value = t
    uniforms.blur.value.set(((0.012 * size.height) / size.width) * t, 0.012 * t)
    key.position.set(-2.3, 3.8, 3.9).applyQuaternion(camera.quaternion)
    renderer.render(foreground, camera)
  }
}
