// Triton's horseshoe-shaped flotation deck wraps around the forward pressure sphere.
import {
  BufferGeometry,
  CapsuleGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  Shape,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector3,
} from '../prototypes/orbi/vendor/three/build/three.module.js';
import { createPressureGlass } from './pressure-glass.js';

const TAU = Math.PI * 2;

// Cross section of the moulded fairing, traced from the inboard shoulder over
// the crown and down the flared outer face. All sections share this topology.
const fairingSection = [
  [0.025, 0.91], [0.065, 0.974], [0.16, 0.994], [0.40, 1], [0.69, 0.995],
  [0.88, 0.974], [0.949, 0.939], [0.989, 0.873], [1, 0.782],
  [0.988, 0.631], [0.939, 0.386], [0.84, 0.126], [0.773, 0.037],
  [0.683, 0.007], [0.32, 0], [0.143, 0.016], [0.064, 0.063],
  [0.024, 0.159], [0.009, 0.36], [0, 0.675], [0.008, 0.824],
];

// Each station specifies x, inboard/outboard z, and keel/deck y. Closing
// the ends separately keeps the rounded casting crisp at the lamp bulkhead.
function loft(stations) {
  const positions = [];
  const indices = [];
  const n = fairingSection.length;
  for (const [x, inner, outer, bottom, top] of stations) {
    for (const [s, t] of fairingSection) {
      positions.push(x, bottom + t * (top - bottom), inner + s * (outer - inner));
    }
  }
  for (let row = 1; row < stations.length; row++) {
    const aft = (row - 1) * n, fore = row * n;
    for (let i = 0; i < n; i++) {
      const next = (i + 1) % n;
      indices.push(aft + i, aft + next, fore + next, aft + i, fore + next, fore + i);
    }
  }
  for (const row of [0, stations.length - 1]) {
    const start = positions.length / 3;
    const end = positions.slice(row * n * 3, (row + 1) * n * 3);
    positions.push(...end);
    for (let i = 1; i < n - 1; i++) {
      if (row === 0) indices.push(start, start + i + 1, start + i);
      else indices.push(start, start + i, start + i + 1);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function finish(color, roughness, metalness) {
  return new MeshStandardMaterial({ color, roughness, metalness });
}

export function createVessel() {
  const vessel = new Group();
  const graphite = finish(0x555659, 0.73, 0.19);
  const aluminium = finish(0x85878a, 0.50, 0.40);
  const titanium = finish(0x64666a, 0.62, 0.26);
  const rubber = finish(0x282a2d, 0.91, 0.06);
  const upholstery = finish(0x50545a, 0.9, 0.02);
  const lamp = finish(0xd7e1d9, 0.53, 0.13);
  const ball = new SphereGeometry(1, 36, 24);
  function mesh(name, geometry, material, x = 0, y = 0, z = 0) {
    const part = new Mesh(geometry, material);
    part.name = name;
    part.position.set(x, y, z);
    vessel.add(part);
    return part;
  }
  function oval(name, material, x, y, z, rx, ry, rz, geometry = ball) {
    const part = mesh(name, geometry, material, x, y, z);
    part.scale.set(rx, ry, rz);
    return part;
  }
  function disc(name, material, x, y, z, radius, height, segments = 32) {
    return mesh(name, new CylinderGeometry(radius, radius, height, segments), material, x, y, z);
  }

  const pod = loft([
    [-1.88, 0.69, 1.01, -0.12, 0.15],
    [-1.84, 0.60, 1.13, -0.18, 0.23],
    [-1.71, 0.47, 1.28, -0.27, 0.272],
    [-1.46, 0.39, 1.374, -0.39, 0.281],
    [-1.12, 0.41, 1.438, -0.532, 0.27],
    [-0.76, 0.505, 1.458, -0.654, 0.245],
    [-0.35, 0.65, 1.467, -0.747, 0.212],
    [0.12, 0.797, 1.48, -0.778, 0.176],
    [0.59, 0.826, 1.493, -0.765, 0.139],
    [1.13, 0.811, 1.495, -0.711, 0.095],
    [1.61, 0.808, 1.49, -0.633, 0.055],
    [1.84, 0.812, 1.476, -0.546, 0.032],
    [1.965, 0.825, 1.439, -0.411, 0.016],
    [2.004, 0.845, 1.41, -0.332, -0.003],
  ]);
  const stern = loft([
    [-1.912, -0.64, 0.64, -0.155, 0.14],
    [-1.86, -0.86, 0.86, -0.25, 0.225],
    [-1.62, -1.09, 1.09, -0.395, 0.264],
    [-1.18, -1.12, 1.12, -0.485, 0.255],
    [-0.79, -1.07, 1.07, -0.58, 0.20],
    [-0.48, -0.86, 0.86, -0.62, 0.07],
    [-0.34, -0.55, 0.55, -0.58, -0.1],
  ]);
  mesh('Stern bridge', stern, graphite);
  const aftCover = loft([
    [-1.79, -0.255, 0.255, 0.21, 0.309],
    [-1.70, -0.323, 0.323, 0.21, 0.393],
    [-1.44, -0.345, 0.345, 0.209, 0.466],
    [-1.08, -0.349, 0.349, 0.205, 0.514],
    [-0.67, -0.382, 0.382, 0.201, 0.553],
    [-0.51, -0.37, 0.37, 0.20, 0.538],
  ]);
  mesh('Service trunk', aftCover, graphite);

  const cx = 0.165;
  oval('Pressure sphere', createPressureGlass(), cx, 0.274, 0, 0.86, 0.88, 0.86);
  disc('Cabin floor', rubber, cx, -0.22, 0, 0.65, 0.055);
  const seatProfile = new Shape();
  seatProfile.moveTo(-0.096, -0.22);
  seatProfile.quadraticCurveTo(-0.14, -0.22, -0.14, -0.14);
  seatProfile.lineTo(-0.152, 0.126);
  seatProfile.quadraticCurveTo(-0.15, 0.237, -0.084, 0.249);
  seatProfile.quadraticCurveTo(0, 0.262, 0.084, 0.249);
  seatProfile.quadraticCurveTo(0.15, 0.237, 0.152, 0.126);
  seatProfile.lineTo(0.14, -0.14);
  seatProfile.quadraticCurveTo(0.14, -0.22, 0.096, -0.22);
  seatProfile.closePath();
  const backrest = new ExtrudeGeometry(seatProfile, {
    depth: 0.048, bevelThickness: 0.023, bevelSize: 0.012, bevelSegments: 3, curveSegments: 7,
  });
  backrest.translate(0, 0, -0.024).rotateY(Math.PI / 2);
  for (const z of [-0.36, 0, 0.36]) {
    disc('Seat pedestal', titanium, cx, -0.13, z, 0.09, 0.13, 16);
    oval('Seat cushion', upholstery, cx + 0.04, -0.032, z, 0.224, 0.07, 0.15);
    const seat = mesh('Cabin seat back', backrest, upholstery, cx - 0.14, 0.22, z);
    seat.rotation.z = 0.13;
    oval('Headrest pad', upholstery, cx - 0.135, 0.418, z, 0.052, 0.072, 0.119);
  }
  disc('Cabin mounting collar', titanium, cx, -0.285, 0, 0.685, 0.075);
  disc('Cabin cradle', aluminium, cx, -0.377, 0, 0.637, 0.12);
  disc('Hatch gasket', rubber, cx, 1.092, 0, 0.335, 0.034);
  disc('Upper hatch flange', aluminium, cx, 1.117, 0, 0.358, 0.048);
  oval('Access hatch', graphite, cx, 1.143, 0, 0.327, 0.06, 0.327);
  const smallBall = new SphereGeometry(1, 12, 8);
  oval('Hatch latch', titanium, cx, 1.204, 0, 0.085, 0.015, 0.018, smallBall);

  const bottle = new CapsuleGeometry(0.185, 0.66, 6, 28);
  const tankFinish = finish(0x77797c, 0.56, 0.31);
  const strap = new CylinderGeometry(0.192, 0.192, 0.058, 28);
  const valveWheel = new TorusGeometry(0.068, 0.012, 6, 18);
  // A pair of strapped cylinders straddles the stern service trunk.
  for (const side of [-1, 1]) {
    const tankZ = side * 0.70;
    mesh('Aft air cylinder', bottle, tankFinish, -1.19, 0.51, tankZ).rotation.z = Math.PI / 2;
    for (const x of [-1.42, -0.96]) {
      mesh('Tank retaining band', strap, rubber, x, 0.51, tankZ).rotation.z = Math.PI / 2;
      oval('Tank saddle', graphite, x, 0.314, tankZ, 0.085, 0.07, 0.18, smallBall);
    }
    disc('Cylinder neck', aluminium, -1.725, 0.51, tankZ, 0.067, 0.11, 20).rotation.z = Math.PI / 2;
    disc('Valve body', titanium, -1.79, 0.54, tankZ, 0.056, 0.15, 6);
    disc('Valve spindle', aluminium, -1.79, 0.631, tankZ, 0.022, 0.09, 12);
    mesh('Shutoff wheel', valveWheel, titanium, -1.79, 0.678, tankZ).rotation.x = Math.PI / 2;
    for (const angle of [0, Math.PI / 2]) {
      oval('Valve wheel spoke', titanium, -1.79, 0.678, tankZ, 0.064, 0.009, 0.01, smallBall).rotation.y = angle;
    }
    const hosePath = new CatmullRomCurve3([
      new Vector3(-1.79, 0.54, tankZ), new Vector3(-1.87, 0.49, side * 0.58),
      new Vector3(-1.75, 0.39, side * 0.39), new Vector3(-1.54, 0.46, side * 0.25),
    ]);
    mesh('Air manifold hose', new TubeGeometry(hosePath, 18, 0.021, 8, false), rubber);
  }
  const manifold = disc('Air manifold', aluminium, -1.54, 0.46, 0, 0.041, 0.53, 12);
  manifold.rotation.x = Math.PI / 2;
  // A shallow open duct with rolled lips, independent rotor and centre hub.
  const ductRadius = 0.218;
  const shroud = new CylinderGeometry(ductRadius, ductRadius, 0.262, 28, 1, true);
  const innerShroud = new CylinderGeometry(0.194, 0.194, 0.262, 28, 1, true);
  innerShroud.scale(-1, 1, 1);
  // Reverse the winding along with the normals to expose the bore.
  const boreNormals = innerShroud.attributes.normal;
  for (let i = 0; i < boreNormals.count; i++) {
    boreNormals.setXYZ(i, -boreNormals.getX(i), -boreNormals.getY(i), -boreNormals.getZ(i));
  }
  const lip = new TorusGeometry(0.206, 0.013, 6, 28);
  const fastener = new CylinderGeometry(0.058, 0.058, 0.012, 16);
  const deckStrip = new SphereGeometry(1, 16, 8);
  const intakeLip = new TorusGeometry(0.149, 0.009, 6, 28);
  for (const side of [-1, 1]) {
    const z = (width) => side * width;
    mesh('Flotation fairing', pod, graphite).scale.z = side;
    const thrusterX = -1.522, thrusterY = -0.385, thrusterZ = z(1.044);
    for (const [shape, material] of [[shroud, aluminium], [innerShroud, rubber]]) {
      mesh('Aft propulsion duct', shape, material, thrusterX, thrusterY, thrusterZ).rotation.z = Math.PI / 2;
    }
    for (const offset of [-0.131, 0.131]) {
      mesh('Duct lip', lip, titanium, thrusterX + offset, thrusterY, thrusterZ).rotation.y = Math.PI / 2;
    }
    oval('Propeller hub', aluminium, thrusterX, thrusterY, thrusterZ, 0.18, 0.064, 0.064, smallBall);
    for (let i = 0; i < 4; i++) {
      const a = (TAU * i) / 4 + 0.23;
      const blade = oval('Rotor blade', titanium, thrusterX, thrusterY + Math.cos(a) * 0.114,
        thrusterZ + Math.sin(a) * 0.114, 0.024, 0.089, 0.034, smallBall);
      blade.rotation.x = a + 0.25;
    }
    oval('Landing runner', rubber, 0.12, -0.738, z(1.095), 1.172, 0.076, 0.087, deckStrip);
    for (const x of [-0.74, 0.83]) {
      disc('Skid mounting foot', titanium, x, -0.676, z(1.094), 0.065, 0.117, 12);
    }
    // Bonded strips follow the camber and pitch of the deck.
    for (const [width, y] of [[1.04, 0.105], [1.174, 0.105], [1.304, 0.103]]) {
      const tread = oval('Forward deck tread', titanium, 1.025, y, z(width), 0.775, 0.011, 0.021, deckStrip);
      tread.rotation.z = -0.082;
    }
    for (const width of [0.94, 1.075]) {
      const tread = oval('Aft deck tread', titanium, -1.245, 0.276, z(width), 0.31, 0.009, 0.018, deckStrip);
      tread.rotation.z = -0.033;
    }
    const intake = new Group();
    intake.position.set(-0.52, 0.226, z(1.071));
    intake.rotation.z = -0.08;
    vessel.add(intake);
    const opening = new Mesh(new CylinderGeometry(0.15, 0.15, 0.009, 28), rubber);
    opening.name = 'Vertical thruster intake';
    intake.add(opening);
    const rim = new Mesh(intakeLip, aluminium);
    rim.name = 'Intake flange';
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.008;
    intake.add(rim);
    for (const offset of [-0.067, 0, 0.067]) {
      const bar = new Mesh(deckStrip, titanium);
      bar.name = 'Intake guard';
      bar.position.set(0, 0.012, offset);
      bar.scale.set(Math.sqrt(0.15 ** 2 - offset ** 2), 0.006, 0.009);
      intake.add(bar);
    }
    mesh('Forward lifting socket', fastener, aluminium, 1.837, 0.034, z(1.132)).rotation.z = -0.08;
    oval('Socket recess', rubber, 1.837, 0.042, z(1.132), 0.035, 0.003, 0.009, smallBall);
    const collar = disc('Bow lamp mounting', rubber, 2.008, -0.148, z(1.135), 0.094, 0.035, 20);
    collar.rotation.z = Math.PI / 2;
    oval('Bow lamp lens', lamp, 2.026, -0.148, z(1.135), 0.013, 0.069, 0.069, smallBall);
  }

  for (const [x, z, mastHeight] of [[-1.23, 0.28, 0.296], [-1.154, 0.28, 0.355]]) {
    disc('Mast gland', titanium, x, 0.481, z, 0.037, 0.076, 12);
    disc('Communications mast', aluminium, x, 0.50 + mastHeight / 2, z, 0.012, mastHeight, 8);
  }
  vessel.userData.labels = [
    { text: 'Pressure hull', point: new Vector3(0.546, 0.803, 0.549), side: 1 },
    { text: 'Air tanks', point: new Vector3(-1.22, 0.69, 0.70), side: -1 },
    { text: 'Thruster', point: new Vector3(-1.554, -0.399, 1.242), side: -1 },
  ];
  return vessel;
}
