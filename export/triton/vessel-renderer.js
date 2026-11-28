import {
  Box3,
  DirectionalLight,
  HemisphereLight,
  Matrix3,
  Matrix4,
  OrthographicCamera,
  Scene,
  Vector3,
  WebGLRenderer,
} from '../prototypes/orbi/vendor/three/build/three.module.js';
import { createVessel } from './vessel.js';

// Broad frontal illumination leaves the undersides and recessed fittings in shadow.
const lights = [
  { position: [-3, 6, 4], color: 0xfffdfa, intensity: 2.25 },
  { position: [4, 2, -3], color: 0xe4eefc, intensity: 1.8 },
  { position: [2, 0, 4], color: 0xeaf1ff, intensity: 0.50 },
];

function webglView(scene) {
  const surface = document.createElement('canvas');
  const options = { alpha: true, antialias: true, powerPreference: 'low-power' };
  const gl = surface.getContext('webgl2', options) || surface.getContext('webgl', options);
  if (!gl) return null;
  const renderer = new WebGLRenderer({ canvas: surface, context: gl, ...options });
  renderer.setClearColor(0x000000, 0);
  return (ctx, camera, w, h) => {
    if (surface.width !== w || surface.height !== h) renderer.setSize(w, h, false);
    renderer.render(scene, camera);
    ctx.drawImage(surface, 0, 0);
  };
}

// On devices without WebGL, rasterize the same mesh with a depth buffer and
// interpolated vertex lighting. Shared triangle edges never get a stroke.
function softwareView(root) {
  const parts = [];
  const direction = new Vector3(), position = new Vector3();
  const normalMatrix = new Matrix3(), projection = new Matrix4();
  const lightDirections = lights.map(({ position }) => new Vector3(...position).normalize());
  root.traverse((mesh) => {
    if (!mesh.isMesh) return;
    const geometry = mesh.geometry;
    const vertices = geometry.getAttribute('position');
    const material = mesh.material;
    const reflection = material.uniforms?.glassReflection?.value.image;
    const tint = material.color?.clone().convertLinearToSRGB().multiplyScalar(255);
    const stride = reflection ? 5 : 4;
    parts.push({
      mesh, vertices, normals: geometry.getAttribute('normal'), indices: geometry.index?.array,
      projected: new Float32Array(vertices.count * stride), stride, tint, reflection,
    });
  });
  // Resolve seats, tanks and exterior occluders before compositing the clear shell.
  parts.sort((a, b) => Number(Boolean(a.reflection)) - Number(Boolean(b.reflection)));

  let pixels, depth;
  return (ctx, camera, w, h) => {
    if (pixels?.width !== w || pixels.height !== h) {
      pixels = ctx.createImageData(w, h);
      depth = new Float32Array(w * h);
    }
    pixels.data.fill(0);
    depth.fill(Infinity);
    const rgba = pixels.data;
    for (const { mesh, vertices, normals, indices, projected, stride, tint, reflection } of parts) {
      projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
        .multiply(mesh.matrixWorld);
      normalMatrix.getNormalMatrix(mesh.matrixWorld);
      for (let i = 0; i < vertices.count; i++) {
        const j = i * stride;
        position.fromBufferAttribute(vertices, i).applyMatrix4(projection);
        direction.fromBufferAttribute(normals, i).applyNormalMatrix(normalMatrix);
        projected[j] = (position.x * 0.5 + 0.5) * w;
        projected[j + 1] = (0.5 - position.y * 0.5) * h;
        projected[j + 2] = position.z;
        if (reflection) {
          projected[j + 3] = direction.x;
          projected[j + 4] = direction.y;
          continue;
        }
        projected[j + 3] = 0.24 + 0.13 * (direction.y + 1)
          + 0.57 * Math.max(0, direction.dot(lightDirections[0]))
          + 0.32 * Math.max(0, direction.dot(lightDirections[1]))
          + 0.13 * Math.max(0, direction.dot(lightDirections[2]));
      }
      const count = indices?.length ?? vertices.count;
      for (let i = 0; i < count; i += 3) {
        const a = (indices ? indices[i] : i) * stride;
        const b = (indices ? indices[i + 1] : i + 1) * stride;
        const c = (indices ? indices[i + 2] : i + 2) * stride;
        const ax = projected[a], ay = projected[a + 1];
        const bx = projected[b], by = projected[b + 1];
        const cx = projected[c], cy = projected[c + 1];
        const abx = bx - ax, aby = by - ay, acx = cx - ax, acy = cy - ay;
        const area = abx * acy - aby * acx;
        if (Math.abs(area) < 0.001 || (reflection && area >= 0)) continue;
        const left = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5));
        const right = Math.min(w - 1, Math.floor(Math.max(ax, bx, cx) - 0.5));
        const top = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5));
        const bottom = Math.min(h - 1, Math.floor(Math.max(ay, by, cy) - 0.5));
        const du = acy / area, dv = -aby / area;
        const dzb = projected[b + 2] - projected[a + 2], dzc = projected[c + 2] - projected[a + 2];
        const dsb = projected[b + 3] - projected[a + 3], dsc = projected[c + 3] - projected[a + 3];
        for (let y = top; y <= bottom; y++) {
          let u = ((left + 0.5 - ax) * acy - (y + 0.5 - ay) * acx) / area;
          let v = (abx * (y + 0.5 - ay) - aby * (left + 0.5 - ax)) / area;
          for (let x = left, pixel = y * w + left; x <= right; x++, pixel++, u += du, v += dv) {
            if (u < 0 || v < 0 || u + v > 1) continue;
            const z = projected[a + 2] + u * dzb + v * dzc;
            if (z >= depth[pixel]) continue;
            const shade = projected[a + 3] + u * dsb + v * dsc;
            const offset = pixel * 4;
            if (reflection) {
              const ny = projected[a + 4] + u * (projected[b + 4] - projected[a + 4])
                + v * (projected[c + 4] - projected[a + 4]);
              const tx = Math.round((shade * 0.5 + 0.5) * (reflection.width - 1));
              const ty = Math.round((ny * 0.5 + 0.5) * (reflection.height - 1));
              const sample = (ty * reflection.width + tx) * 4;
              const alpha = reflection.data[sample + 3] / 255;
              const behind = rgba[offset + 3] / 255 * (1 - alpha);
              const total = alpha + behind;
              for (let channel = 0; channel < 3; channel++) {
                rgba[offset + channel] = (reflection.data[sample + channel] * alpha
                  + rgba[offset + channel] * behind) / total;
              }
              rgba[offset + 3] = total * 255;
              continue;
            }
            depth[pixel] = z;
            rgba[offset] = tint.r * shade;
            rgba[offset + 1] = tint.g * shade;
            rgba[offset + 2] = tint.b * shade;
            rgba[offset + 3] = 255;
          }
        }
      }
    }
    ctx.putImageData(pixels, 0, 0);
  };
}

function drawLabels(ctx, root, camera, width, height) {
  if (width < 460 || height < 140) return;
  ctx.font = '11px ui-monospace, monospace';
  ctx.lineWidth = 0.75;
  const point = new Vector3();
  for (const { text, point: anchor, side } of root.userData.labels || []) {
    point.copy(anchor).applyMatrix4(root.matrixWorld).project(camera);
    const x = (point.x + 1) * width / 2, y = (1 - point.y) * height / 2;
    const right = side === 1;
    const textWidth = ctx.measureText(text).width;
    const reach = width * 0.20;
    const end = right
      ? Math.min(width - 35 - textWidth, x + reach)
      : Math.max(12 + textWidth, x - reach);
    // Keep leaders on the visible side of the vessel throughout the rotation.
    if ((end - x) * side < width * 0.12 || (x - width / 2) * side < -width * 0.055) continue;
    const labelY = Math.max(15, y - height * 0.17);
    ctx.strokeStyle = '#87908f';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (end - x) * 0.48, labelY);
    ctx.lineTo(end, labelY);
    ctx.stroke();
    ctx.fillStyle = '#ced3d1';
    ctx.textAlign = right ? 'left' : 'right';
    ctx.fillText(text, end, labelY - 4);
  }
}

export function createVesselView(canvas) {
  const ctx = canvas.getContext('2d');
  const scene = new Scene();
  const root = createVessel();
  scene.add(root);
  const center = new Box3().setFromObject(root, true).getCenter(new Vector3());
  const camera = new OrthographicCamera(-3, 3, 2, -2, 0.1, 30);
  camera.position.z = 9;
  camera.updateMatrixWorld();
  scene.add(new HemisphereLight(0xf1f3f5, 0x54565a, 1.15));
  for (const { color, intensity, position } of lights) {
    const light = new DirectionalLight(color, intensity);
    light.position.set(...position);
    scene.add(light);
  }
  let draw, hardware = false;
  let previousYaw, previousPitch, previousWidth, previousHeight;
  return (yaw, pitch) => {
    const width = canvas.clientWidth, height = canvas.clientHeight;
    if (!ctx || !width || !height) return;
    if (!draw) {
      try {
        draw = webglView(scene);
      } catch {
        // Some browsers expose a context but cannot initialize its shaders.
      }
      hardware = Boolean(draw);
      draw ??= softwareView(root);
    }
    // Limit the number of software-shaded pixels on large or high-DPI displays.
    const ratio = hardware ? Math.min(devicePixelRatio, 2) : Math.min(devicePixelRatio, 1.5, 1000 / width);
    const w = Math.max(1, Math.round(width * ratio)), h = Math.max(1, Math.round(height * ratio));
    if (yaw === previousYaw && pitch === previousPitch && w === previousWidth && h === previousHeight) return;
    previousYaw = yaw;
    previousPitch = pitch;
    previousWidth = w;
    previousHeight = h;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const elevation = 0.30 + pitch;
    root.rotation.set(elevation, yaw, 0, 'XYZ');
    root.position.copy(center).applyQuaternion(root.quaternion).multiplyScalar(-1);
    root.updateMatrixWorld(true);
    const halfHeight = Math.max(1.48 + 0.66 * Math.abs(Math.sin(elevation)), 2.55 * h / w);
    camera.top = halfHeight;
    camera.bottom = -halfHeight;
    camera.right = halfHeight * w / h;
    camera.left = -camera.right;
    camera.updateProjectionMatrix();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, w, h);
    draw(ctx, camera, w, h);
    ctx.setTransform(w / width, 0, 0, h / height, 0, 0);
    drawLabels(ctx, root, camera, width, height);
  };
}
