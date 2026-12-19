import * as T from 'three'
import { surface } from './material'
export function portrait(src: T.Group, maps: T.Texture[]) {
  const root = new T.Group()
  const parts = Array.from({ length: 7 }, (_, i) => {
    const part = new T.Group(),
      materials = surface(maps, i)
    root.add(part)
    for (const kind of ['stone', 'silver'] as const) {
      const m = src.getObjectByName(kind + i) as T.Mesh<T.BufferGeometry, T.Material>
      m.geometry.computeBoundingBox()
      m.material.dispose()
      m.material = materials[kind]
      m.castShadow = true
      m.receiveShadow = true
      m.userData.layer = i
      part.add(m)
    }
    return { part, ...materials }
  })
  return { root, parts }
}
