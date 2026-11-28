import {
  DataTexture,
  LinearFilter,
  ShaderMaterial,
} from '../prototypes/orbi/vendor/three/build/three.module.js';

// Reflections of two studio lights plus the grazing-angle reflection at the
// acrylic edge. Both renderers sample this finish in view-normal coordinates.
export function createPressureGlass() {
  const size = 192;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const nx = (2 * (x + 0.5)) / size - 1;
      const ny = (2 * (y + 0.5)) / size - 1;
      const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
      const rim = (1 - nz) ** 3;
      const strip = ny - (0.66 - 0.42 * (nx + 0.28) ** 2 + 0.14 * nx);
      const key = Math.exp(-(((nx + 0.35) / 0.43) ** 4) - (strip / 0.065) ** 2);
      const fill = Math.exp(-(((nx - 0.72 + 0.18 * ny) / 0.074) ** 2) - ((ny - 0.22) / 0.46) ** 4);
      const highlight = Math.min(1, key + 0.65 * fill + 0.52 * rim);
      const i = 4 * (y * size + x);
      data[i] = 154 + 95 * highlight;
      data[i + 1] = 185 + 67 * highlight;
      data[i + 2] = 194 + 60 * highlight;
      data[i + 3] = Math.min(244, 16 + 140 * rim + 125 * key + 92 * fill);
    }
  }
  const reflections = new DataTexture(data, size, size);
  reflections.minFilter = reflections.magFilter = LinearFilter;
  reflections.needsUpdate = true;
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { glassReflection: { value: reflections } },
    vertexShader: `
      varying vec3 viewNormal;
      void main() {
        viewNormal = normalMatrix * normal;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform sampler2D glassReflection;
      varying vec3 viewNormal;
      void main() {
        vec2 uv = normalize(viewNormal).xy * 0.5 + 0.5;
        gl_FragColor = texture2D(glassReflection, uv);
      }`,
  });
}
