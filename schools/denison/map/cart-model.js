import { Vector3 } from 'three'

export function cartParts(rig) {
  function child(parent, name) {
    const object = parent.children.find(o => o.name === name)
    if (!object) throw Error('Visitor cart requires ' + name + ' under ' + (parent.name || 'the root'))
    return object
  }
  const cart = child(rig, 'Cart')
  const guide = child(rig, 'Guide')
  const head = child(guide, 'Head')
  const hands = child(guide, 'Hands')
  const eye = child(guide, 'Eye').getWorldPosition(new Vector3())
  const wheels = ['FrontLeft', 'FrontRight', 'RearLeft', 'RearRight'].map(name => child(cart, name))
  const skin = new Set()
  const freckles = new Set()
  guide.traverse(o => {
    if (o.material?.name === 'Skin') skin.add(o.material)
    if (o.material?.name === 'Freckles') freckles.add(o.material)
  })
  if (!skin.size) throw Error('Visitor cart requires Skin on Guide')
  if (!freckles.size) throw Error('Visitor cart requires Freckles on Guide')
  return { cart, guide, head, hands, eye, wheels, skin, freckles }
}
