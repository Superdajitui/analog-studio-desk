// Sample the same desk positions across a small orbit instead of comparing fixed screen pixels.
export async function shadowSweep(page) {
  return page.evaluate(() => {
    const { world: w } = window.desk
    const { camera, renderer, orbit } = w
    const target = orbit.target.clone(),
      from = camera.position.clone(),
      zoom = camera.zoom
    const axis = from.clone().set(0, 1, 0)
    const source = renderer.domElement
    const c = document.createElement('canvas')
    c.width = source.width
    c.height = source.height
    const ctx = c.getContext('2d', { willReadFrequently: true })
    const points = []
    for (let x = -0.43; x < 0.37; x += 0.024)
      for (let z = -1.45; z < 0.6; z += 0.024) points.push(from.clone().set(x, 0, z))
    function pixels(theta, y) {
      camera.position.set(0.1, y, 7.6).sub(target).applyAxisAngle(axis, theta).add(target)
      camera.lookAt(target)
      camera.updateMatrixWorld()
      w.render()
      ctx.drawImage(source, 0, 0)
      const buf = ctx.getImageData(0, 0, c.width, c.height).data
      const read = (x, y) => buf[4 * (x + y * c.width) + 1]
      return points.map((pt) => {
        const p = pt.clone().project(camera)
        const u = ((1 + p.x) * c.width) / 2 - 0.5,
          v = ((1 - p.y) * c.height) / 2 - 0.5
        const i = Math.floor(u),
          j = Math.floor(v),
          a = u - i,
          b = v - j
        return (
          ((1 - a) * read(i, j) + a * read(i + 1, j)) * (1 - b) +
          ((1 - a) * read(i, j + 1) + a * read(i + 1, j + 1)) * b
        )
      })
    }
    function sample(height) {
      let prev = pixels(-0.03, height)
      const changes = []
      for (let j = 1; j <= 10; j++) {
        const next = pixels(-0.03 + j * 0.006, height)
        next.forEach((v, i) => changes.push(Math.abs(v - prev[i])))
        prev = next
      }
      changes.sort((a, b) => a - b)
      return {
        p95: changes[Math.floor(changes.length * 0.95)],
        p99: changes[Math.floor(changes.length * 0.99)],
        max: changes.at(-1),
      }
    }
    const results = { default: sample(3.1), low: sample(1.26) }
    camera.position.copy(from)
    camera.zoom = zoom
    camera.lookAt(target)
    camera.updateMatrixWorld()
    w.render()
    return results
  })
}
