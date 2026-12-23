import { BackSide, Mesh, ShaderMaterial, SphereGeometry } from 'three'
import type { Environment } from './light.ts'
import sky from './sky.glsl?raw'

export function makeSky(env: Environment) {
  const mesh = new Mesh(
    new SphereGeometry(250, 48, 24),
    new ShaderMaterial({
      uniforms: env,
      side: BackSide,
      depthWrite: false,
      vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * viewMatrix * vec4(cameraPosition + position,1.);
        gl_Position.z = gl_Position.w;
      }`,
      fragmentShader:
        sky +
        `
      varying vec3 vDir;
      void main() {
        vec3 dir = normalize(vDir);
        vec3 color = skyColor(dir);
        float beam = max(0., dot(dir,uSun));
        color += uSunlight * (.052 * pow(beam, 16.) + .16 * pow(beam, 540.));
        gl_FragColor=sRGBTransferEOTF(vec4(color,1.));
      }`,
    })
  )
  mesh.renderOrder = -10
  mesh.frustumCulled = false
  return mesh
}
