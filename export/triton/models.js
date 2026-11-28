import {
  Group,
  Matrix4,
  PerspectiveCamera,
  Vector3,
} from '../prototypes/orbi/vendor/three/build/three.module.js';
import { createVesselView } from './vessel-renderer.js';

const rad = Math.PI / 180;

function createArmView(canvas) {
  const ctx = canvas.getContext('2d');
  const root = new Group();
  const parts = [];
  function pivot(parent, x = 0, y = 0, z = 0) {
    const node = new Group();
    node.position.set(x, y, z);
    parent.add(node);
    return node;
  }

  // Closed profiles form opaque housings. Only silhouette edges, caps and
  // deliberate hard corners are inked, so hidden joints never show through.
  function housing(parent, shape, depth, color = '#101214', ink = '#d6dbde') {
    const n = shape.length;
    const area = shape.reduce((sum, [x, y], i) => {
      const [nx, ny] = shape[(i + 1) % n];
      return sum + x * ny - nx * y;
    }, 0);
    if (area < 0) shape.reverse();
    const vertices = [1, -1].flatMap((sign) =>
      shape.map(([x, y]) => new Vector3(x, y, (sign * depth) / 2)),
    );
    const ring = shape.map((_, i) => i);
    const sides = ring.map((i) => {
      const j = (i + 1) % n;
      return [i, i + n, j + n, j];
    });
    const corners = ring.map((i) => {
      const [ax, ay] = shape[(i + n - 1) % n],
        [bx, by] = shape[i],
        [cx, cy] = shape[(i + 1) % n];
      return (
        (bx - ax) * (cx - bx) + (by - ay) * (cy - by) <
        0.86 * Math.hypot(bx - ax, by - ay) * Math.hypot(cx - bx, cy - by)
      );
    });
    parts.push({
      parent,
      vertices,
      faces: [...sides, ring, ring.map((i) => i + n).reverse()],
      n,
      corners,
      color,
      ink,
    });
  }
  function drum(parent, x, y, z, r, d, ink) {
    const pts = Array.from({ length: 32 }, (_, i) => [
      r * Math.cos((i * Math.PI) / 16),
      r * Math.sin((i * Math.PI) / 16),
    ]);
    housing(pivot(parent, x, y, z), pts, d, '#101214', ink);
  }
  function link(parent, length, rootRadius, tipRadius, depth, color, ink) {
    const a = rootRadius,
      b = tipRadius,
      l = length;
    housing(
      parent,
      [
        [-0.1, -a * 0.6],
        [0.06, -a],
        [l - 0.12, -b],
        [l + 0.06, -b * 0.45],
        [l + 0.06, b * 0.45],
        [l - 0.12, b],
        [0.06, a],
        [-0.1, a * 0.6],
      ],
      depth,
      color,
      ink,
    );
  }
  function pin(parent, r, d) {
    drum(parent, 0, 0, 0, r, d);
    for (const side of [-1, 1]) {
      drum(parent, 0, 0, side * (d / 2 + 0.018), r * 0.68, 0.036, '#acb4b8');
      drum(parent, 0, 0, side * (d / 2 + 0.045), r * 0.23, 0.022, '#d6dcde');
    }
  }
  const turret = pivot(root);
  const foot = pivot(root, 0, -0.24, 0);
  foot.rotation.x = Math.PI / 2;
  // A shallow flange is fixed to the bow. Only its turret and joint chain rotate.
  drum(foot, 0, 0, 0, 0.59, 0.15);
  drum(foot, 0, 0, -0.11, 0.46, 0.13, '#9ca4a8');
  const shoulder = pivot(turret);
  const upper = 1.62,
    lower = 1.7;
  link(shoulder, upper, 0.2, 0.13, 0.38);
  pin(shoulder, 0.29, 0.56);
  const elbow = pivot(shoulder, upper, 0);
  link(elbow, lower, 0.15, 0.095, 0.28);
  pin(elbow, 0.205, 0.44);
  const wrist = pivot(elbow, lower, 0);
  pin(wrist, 0.14, 0.34);
  const hand = pivot(wrist);
  const fingers = [-1, 1].map((sign) => {
    const knuckle = pivot(hand, 0, sign * 0.055);
    const shape = [
      [0, -0.055],
      [0.17, -0.04],
      [0.36, -0.015],
      [0.58, -0.095],
      [0.49, 0.022],
      [0.31, 0.108],
      [0.11, 0.081],
      [-0.035, 0.045],
    ];
    housing(
      knuckle,
      shape.map(([x, y]) => [x * 1.26, sign * y * 1.23]),
      0.105,
      '#0d0f10',
      '#f0f3f4',
    );
    return knuckle;
  });

  const camera = new PerspectiveCamera(49, 1, 0.1, 50);
  camera.position.set(-2.05, 4.7, 3);
  camera.lookAt(0.85, 0.55, 0);
  camera.updateMatrixWorld();
  const proj = new Matrix4(), local = new Matrix4();
  const mount = new Vector3();
  return ({ lift, slew, roll, opening, pitch, elbow: bend }) => {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!ctx || !w || !h) return;
    const ratio = Math.min(devicePixelRatio, 2);
    if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
      canvas.width = Math.round(w * ratio);
      canvas.height = Math.round(h * ratio);
    }
    turret.rotation.y = -slew * rad;
    shoulder.rotation.z = (44 + lift * 28) * rad;
    elbow.rotation.z = (-22 + bend) * rad;
    wrist.rotation.z = pitch * rad;
    hand.rotation.x = roll * rad;
    fingers.forEach((finger, i) => (finger.rotation.z = (i ? 1 : -1) * (0.084 + opening * 0.65)));
    root.updateMatrixWorld(true);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    proj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const surfaces = [];
    for (const part of parts) {
      local.multiplyMatrices(proj, part.parent.matrixWorld);
      const points = part.vertices.map((v) => {
        const p = v.clone().applyMatrix4(local);
        return { x: ((1 + p.x) * w) / 2, y: ((1 - p.y) * h) / 2, z: p.z };
      });
      const faces = part.faces.map((ids) => ids.map((i) => points[i]));
      const visible = faces.map(
        (face) =>
          face.reduce((s, a, i) => {
            const b = face[(i + 1) % face.length];
            return s + a.x * b.y - b.x * a.y;
          }, 0) < 0,
      );
      faces.forEach((face, i) => {
        if (!visible[i]) return;
        const edges =
          i >= part.n
            ? face.map(() => true)
            : [
                part.corners[i] || !visible[(i + part.n - 1) % part.n],
                true,
                part.corners[(i + 1) % part.n] || !visible[(i + 1) % part.n],
                true,
              ];
        surfaces.push({
          face,
          edges,
          depth: face.reduce((v, p) => v + p.z, 0) / face.length,
          part,
        });
      });
    }
    surfaces.sort((a, b) => b.depth - a.depth);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, w, h);
    // Frame the rigid attachment once per screen size, independent of the arm pose.
    mount.set(0, 0, 0).applyMatrix4(proj);
    ctx.translate((0.265 - (1 + mount.x) / 2) * w, (0.935 - (1 - mount.y) / 2) * h);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(0.65, Math.min(1.65, h / 260));
    for (const { face, edges, part } of surfaces) {
      ctx.beginPath();
      ctx.moveTo(face[0].x, face[0].y);
      for (const p of face.slice(1)) ctx.lineTo(p.x, p.y);
      ctx.closePath();
      ctx.fillStyle = part.color;
      ctx.fill();
      ctx.strokeStyle = part.ink;
      ctx.beginPath();
      face.forEach((p, i) => {
        if (!edges[i]) return;
        const next = face[(i + 1) % face.length];
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(next.x, next.y);
      });
      ctx.stroke();
    }
  };
}

export function createModels() {
  return {
    vessel: createVesselView(document.querySelector('#vessel')),
    arm: createArmView(document.querySelector('#arm')),
  };
}
