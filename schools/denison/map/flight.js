import source from './flight.bin.gz?url&inline'

export async function loadFlight() {
  const response = await fetch(source)
  if (!response.ok) throw Error('Missing campus flight')
  const bytes = await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
  const poses = new Float32Array(bytes, 0, 14300 * 5)
  const metadata = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, poses.byteLength)))
  if (metadata.fps !== 24 || metadata.lens !== 21 || metadata.count * 5 !== poses.length ||
      !poses.every(Number.isFinite)) throw Error('Invalid flight')
  return { ...metadata, poses }
}

export const campusFlight = loadFlight()
