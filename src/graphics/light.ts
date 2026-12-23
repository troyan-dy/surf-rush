import { Texture, Vector3 } from 'three'
import type { Spot } from '../play/spots.ts'

export const palettes = {
  oahu: {
    sun: [-0.13, 0.23],
    horizon: 0.87,
    film: [1, 0.937, 0.815],
    deep: [0.008, 0.132, 0.19],
    glass: [0.027, 0.67, 0.655],
    lip: [0.59, 0.973, 0.84],
    haze: [0.81, 0.872, 0.889],
    sky: 0xc4e4ff,
    bounce: 0x61b8bd,
    key: 0xffe6c6,
  },
  bali: {
    sun: [-0.15, 0.046],
    horizon: 0.891,
    film: [1, 0.68, 0.393],
    deep: [0.059, 0.099, 0.192],
    glass: [0.108, 0.456, 0.495],
    lip: [0.83, 0.725, 0.564],
    haze: [0.863, 0.645, 0.618],
    sky: 0xffc7b5,
    bounce: 0x7d99ba,
    key: 0xffb16c,
  },
  lofoten: {
    sun: [-0.09, 0.27],
    horizon: 0.884,
    film: [0.98, 0.986, 1],
    deep: [0.03, 0.097, 0.157],
    glass: [0.093, 0.403, 0.501],
    lip: [0.6, 0.866, 0.914],
    haze: [0.725, 0.812, 0.86],
    sky: 0xced8ff,
    bounce: 0x6ab7cb,
    key: 0xf6faff,
  },
}
export function environment(spot: Spot, sky: Texture) {
  const p = palettes[spot.id]
  const [az, el] = p.sun
  return {
    uSky: { value: sky },
    uSun: { value: new Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)) },
    uSunlight: { value: new Vector3(...p.film) },
    uSkyMap: { value: new Vector3(az, p.horizon, spot.id === 'bali' ? 0.526 : 0.53) },
    uDeep: { value: new Vector3(...p.deep) },
    uGlass: { value: new Vector3(...p.glass) },
    uLip: { value: new Vector3(...p.lip) },
    uHaze: { value: new Vector3(...p.haze) },
  }
}
export type Environment = ReturnType<typeof environment>
