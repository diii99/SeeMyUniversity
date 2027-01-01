import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'bun:test'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { cartParts } from './cart-model.js'

const source = readFileSync(new URL('./cart/VisitorCart.glb', import.meta.url))
async function load() {
  return (await new GLTFLoader().parseAsync(Uint8Array.from(source).buffer, '')).scene
}

test('the exported cart exposes steering order, driver eye and both tone controls', async () => {
  const { wheels, eye, skin, freckles } = cartParts(await load())
  assert.deepEqual(wheels.map(w => w.name), ['FrontLeft', 'FrontRight', 'RearLeft', 'RearRight'])
  assert.ok(Math.abs(eye.y - 1.483) < 1e-5)
  assert.ok([...skin].some(m => m.name === 'Skin'))
  assert.ok([...freckles].some(m => m.name === 'Freckles'))
})

for (const name of ['Skin', 'Freckles']) {
  test('rejects a renamed ' + name + ' material', async () => {
    const rig = await load()
    rig.traverse(o => {
      if (o.material?.name === name) o.material.name = 'Speckles'
    })
    assert.throws(() => cartParts(rig), new RegExp(name))
  })
}

for (const name of ['Eye', 'Head', 'Hands', 'FrontLeft']) {
  test('rejects a detached ' + name + ' even if its name still matches', async () => {
    const rig = await load()
    rig.add(rig.getObjectByName(name))
    assert.throws(() => cartParts(rig), new RegExp(name))
  })
}
