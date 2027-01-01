import * as T from 'three'
import { install } from './map-models.js'
import { campusFlight } from './flight.js'

const { geometry } = await campusFlight

export function installOlin(scene, root, trees, trunk, canopy) {
  // Remove these two records from near and middle detail batches. Leave
  // other trees' random seeds, colours and low-detail instance IDs intact.
  const hidden = new T.Matrix4().makeTranslation(0, -9000, 0)
  for (const [x,z] of [[-304,-46],[-326,-49]]) {
    const index = trees.findIndex(t => t.x === x && t.z === z)
    if (index < 0) throw Error('Olin canopy records changed')
    const [tree] = trees.splice(index, 1)
    trunk.setMatrixAt(tree.i, hidden)
    for (let j=0; j<6; j++) canopy.setMatrixAt(6*tree.i+j, hidden)
  }
  const roots = install(root, 'Olin | paired evergreen', geometry['Olin | paired evergreen'])
  install(scene, 'Olin | raised capitals', geometry['Olin | raised capitals'])
  if (roots.length !== 2) throw Error('Olin requires a pair of trees')
  return (x,z) => roots.some(p => Math.hypot(p.x-x, p.z-z) < 1.55)
}
