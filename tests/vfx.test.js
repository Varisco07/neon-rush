import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { trail } from '../src/trail.js'
import { explosions } from '../src/burst.js'
import { LIFE } from '../src/sim.js'

const point = (x, life, t) => ({ x, y: 0, z: 0, life, t })
test('Trail uses the collision lifetime, follows elevation and leaves no bridge between lives', () => {
  const scene = new T.Scene()
  const draw = trail(scene, '#19faff', false)
  const p = {
    ...point(80, 1, 10),
    y: 4,
    lives: 2,
    wait: 0,
    trail: [
      point(-10, 0, 6),
      point(-7, 0, 6.05),
      point(74, 1, 9.9),
      point(77, 1, 9.95),
    ],
  }
  draw(p, 10)
  const mesh = scene.children[0]
  const { attributes, index, drawRange } = mesh.geometry
  assert.equal(mesh.material.uniforms.duration.value, LIFE)
  assert.equal(attributes.band.getZ(0), 4)
  assert.equal(attributes.band.getZ(index.getX(drawRange.count - 1)), 0)
  let triangles = 0
  for (let i = 0; i < drawRange.count; i += 3) {
    const [a, b, c] = index.array.slice(i, i + 3)
    const xs = [a, b, c].map((n) => attributes.position.getX(n))
    assert.ok(Math.max(...xs) - Math.min(...xs) < 5)
    triangles++
  }
  assert.equal(triangles, 18)
  assert.ok(attributes.position.getY(index.getX(drawRange.count - 1)) >= 4)
  p.wait = 2
  draw(p, 10.05)
  assert.equal(drawRange.count, 36)
  p.trail = []
  draw(p, 21)
  assert.equal(drawRange.count, 0)
  assert.equal(scene.children[1].geometry.drawRange.count, 0)
})
test('Crowded and low settings retain the ribbon but skip the extra particles', () => {
  for (const [crowded, low] of [
    [true, false],
    [false, true],
  ]) {
    const scene = new T.Scene()
    const draw = trail(scene, '#ff3344', crowded, low)
    draw(
      {
        ...point(220, 0, 10),
        lives: 1,
        trail: Array.from({ length: 215 }, (_, i) => point(i, 0, i * 0.046)),
      },
      10,
    )
    assert.equal(scene.children.length, 1)
    const g = scene.children[0].geometry
    assert.equal(g.drawRange.count, 215 * 18)
    assert.ok(g.attributes.position.array.every(Number.isFinite))
  }
})
test('Simultaneous bursts keep individual colors and recycle after fading', (t) => {
  t.mock.method(T.TextureLoader.prototype, 'load', () => new T.Texture())
  const scene = new T.Scene()
  const fx = explosions(scene, new T.Texture(), 'auto')
  const fire = (x, color) =>
    fx.trigger({ x, y: 2, z: 5 }, color, { speed: 45, a: 1 })
  fire(1, '#ff0000')
  fire(2, '#00ff00')
  fx.update(0.1)
  assert.equal(scene.children.length, 2)
  const color = (group) =>
    group.children[0].material.uniforms.tint.value.getHex()
  assert.deepEqual(scene.children.map(color), [0xff0000, 0x00ff00])
  for (let i = 0; i < 18; i++) fx.update(0.1)
  assert.ok(scene.children.every((group) => !group.visible))
  fire(3, '#2222ff')
  fx.update(0.05)
  assert.equal(scene.children.length, 2)
  const active = scene.children.filter((g) => g.visible)
  assert.equal(active.length, 1)
  assert.equal(active[0].position.x, 3)
  assert.equal(color(active[0]), 0x2222ff)
  fx.dispose()
  assert.equal(scene.children.length, 0)
})
