import { RepeatWrapping, TextureLoader, type Texture } from 'three'
import oahu from '../assets/oahu.webp'
import bali from '../assets/bali.webp'
import lofoten from '../assets/lofoten.webp'
import waves from '../assets/ripples.png'
import foam from '../assets/foam.png'

export const landscapes = { oahu, bali, lofoten }

const loader = new TextureLoader()
const loaded = new Map<string, Promise<Texture>>()
function texture(url: string, wrap = false) {
  let promise = loaded.get(url)
  if (!promise) {
    promise = loader.loadAsync(url).then((item) => {
      if (wrap) {
        item.wrapS = item.wrapT = RepeatWrapping
        item.anisotropy = 4
      }
      return item
    })
    loaded.set(url, promise)
    promise.catch(() => loaded.delete(url))
  }
  return promise
}
export function loadOcean(id: keyof typeof landscapes) {
  return Promise.all([texture(landscapes[id]), texture(waves, true), texture(foam, true)])
}
