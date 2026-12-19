import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { meshopt } from '@gltf-transform/functions'
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer'
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready])
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder })
const d = await io.read('.work/palim/raw.glb')
await d.transform(
  meshopt({
    encoder: MeshoptEncoder,
    level: 'high',
    quantizePosition: 15,
    quantizeNormal: 12,
    quantizationVolume: 'scene',
  }),
)
await io.write('media/cast.glb', d)
