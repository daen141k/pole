import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

export async function collect(show: (progress: number) => void) {
  const base = import.meta.env.BASE_URL
  let done = 0
  const tick = () => show(++done / 10)
  const art = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const tl = new T.TextureLoader()
  const [gltf, maps] = await Promise.all([
    art.loadAsync(base + 'cast.glb').then((g) => {
      tick()
      return g
    }),
    Promise.all(
      ['head', 'head-n', 'head-r', 'floor', 'floor-n', 'floor-r'].map(async (name) => {
        const t = await tl.loadAsync(base + 'grain/' + name + '.jpg')
        t.wrapS = t.wrapT = T.RepeatWrapping
        t.anisotropy = 4
        tick()
        return t
      }),
    ),
    document.fonts.ready.then(tick),
  ])
  return { gltf, maps, tick }
}
