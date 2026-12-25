import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

type XYZ = [number, number, number];

const TAU = Math.PI * 2;
const WHEEL_RADIUS = 12;
const WHEEL_SPEED = 0.055;
const CAROUSEL_SPEED = 0.13;
const HORSE_RADIUS = 3.35;
const CABIN_FLOOR = -2.1;
const SADDLE_TOP = 2.545;

export function createAttractions(scene: THREE.Scene): {
  update: (time: number, delta: number) => void;
  wheelSeat: (time: number, out: THREE.Vector3) => THREE.Vector3;
  carouselSeat: (time: number, out: THREE.Vector3) => THREE.Vector3;
  dispose: () => void;
} {
  const root = new THREE.Group();
  root.name = 'Rainlit attractions';
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.MeshStandardMaterial>();
  const instances: THREE.InstancedMesh[] = [];
  const geometry = <T extends THREE.BufferGeometry>(value: T): T => {
    geometries.add(value);
    return value;
  };
  const material = (parameters: THREE.MeshStandardMaterialParameters) => {
    const value = new THREE.MeshStandardMaterial(parameters);
    materials.add(value);
    return value;
  };
  const cream = material({ color: '#e4dfc6', roughness: 0.62, side: THREE.DoubleSide });
  const teal = material({ color: '#398d91', metalness: 0.3, roughness: 0.36 });
  const slate = material({ color: '#527b83', roughness: 0.7, side: THREE.DoubleSide });
  const dark = material({ color: '#183c48', metalness: 0.45, roughness: 0.36 });
  const gold = material({ color: '#c7b477', metalness: 0.68, roughness: 0.3 });
  const wood = material({ color: '#786958', roughness: 0.65 });
  const stone = material({ color: '#465d64', metalness: 0.12, roughness: 0.52 });
  const pearl = material({ color: '#f0ece0', metalness: 0.08, roughness: 0.43 });
  const bulb = material({ color: '#fff0c2', emissive: '#ffe4a3', emissiveIntensity: 4.8, roughness: 0.35 });
  const ribbon = material({ color: '#e9d7a3', emissive: '#ffe5ad', emissiveIntensity: 3.3, roughness: 0.4 });
  const coolWindow = material({ color: '#a1d6d3', emissive: '#70c6cb', emissiveIntensity: 1.4, roughness: 0.36 });
  const warmWindow = material({ color: '#eadcba', emissive: '#ffe3af', emissiveIntensity: 2.2, roughness: 0.48 });

  const cube = geometry(new THREE.BoxGeometry(1, 1, 1));
  const ball = geometry(new THREE.SphereGeometry(1, 12, 8));
  const cylinder = geometry(new THREE.CylinderGeometry(1, 1, 1, 12));
  const cone = geometry(new THREE.ConeGeometry(1, 1, 12));
  const octahedron = geometry(new THREE.OctahedronGeometry(1));
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  const rotation = new THREE.Euler();
  const position = new THREE.Vector3();
  const scaling = new THREE.Vector3();
  const axisY = new THREE.Vector3(0, 1, 0);

  // Merge by material within each independently animated part.
  function batch(parent: THREE.Object3D) {
    const parts = new Map<THREE.MeshStandardMaterial, THREE.BufferGeometry[]>();
    function transformed(source: THREE.BufferGeometry, surface: THREE.MeshStandardMaterial) {
      const copy = source.index ? source.toNonIndexed() : source.clone();
      copy.applyMatrix4(matrix);
      const list = parts.get(surface);
      if (list) list.push(copy);
      else parts.set(surface, [copy]);
    }
    function add(source: THREE.BufferGeometry, surface: THREE.MeshStandardMaterial,
      at: XYZ = [0, 0, 0], size: XYZ = [1, 1, 1], turn: XYZ = [0, 0, 0]) {
      position.set(...at);
      scaling.set(...size);
      quaternion.setFromEuler(rotation.set(...turn));
      matrix.compose(position, quaternion, scaling);
      transformed(source, surface);
    }
    function box(surface: THREE.MeshStandardMaterial, at: XYZ, size: XYZ, turn?: XYZ) {
      add(cube, surface, at, size, turn);
    }
    function rod(surface: THREE.MeshStandardMaterial, start: XYZ, end: XYZ, radius: number) {
      const a = new THREE.Vector3(...start);
      const b = new THREE.Vector3(...end);
      const direction = b.clone().sub(a);
      const length = direction.length();
      quaternion.setFromUnitVectors(axisY, direction.multiplyScalar(1 / length));
      matrix.compose(a.add(b).multiplyScalar(0.5), quaternion, scaling.set(radius, length, radius));
      transformed(cylinder, surface);
    }
    function finish() {
      for (const [surface, pieces] of parts) {
        const merged = mergeGeometries(pieces, false);
        for (const piece of pieces) piece.dispose();
        if (!merged) throw new Error('Attraction geometry attributes must match');
        const mesh = new THREE.Mesh(geometry(merged), surface);
        mesh.castShadow = surface.emissiveIntensity < 2;
        mesh.receiveShadow = surface.emissiveIntensity < 2;
        parent.add(mesh);
      }
      parts.clear();
    }
    return { add, box, rod, finish };
  }

  function lamps(parent: THREE.Object3D, points: XYZ[], radius = 0.09) {
    const mesh = new THREE.InstancedMesh(ball, bulb, points.length);
    mesh.name = 'Batched warm pearl lamps';
    for (let index = 0; index < points.length; index++) {
      const point = points[index]!;
      matrix.makeScale(radius, radius, radius).setPosition(...point);
      mesh.setMatrixAt(index, matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    parent.add(mesh);
    instances.push(mesh);
  }

  function ring(radius: number, thickness: number, segments = 96) {
    return geometry(new THREE.TorusGeometry(radius, thickness, 6, segments));
  }

  function curve(points: XYZ[], radius: number) {
    return geometry(new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3(points.map(point => new THREE.Vector3(...point))),
      Math.max(12, points.length * 4), radius, 6, false,
    ));
  }

  const wheel = new THREE.Group();
  wheel.name = 'Twelve lantern wheel';
  wheel.position.set(-17, 15, -15);
  root.add(wheel);
  const support = batch(wheel);
  support.add(geometry(new THREE.CylinderGeometry(7.1, 7.3, 0.32, 48)), stone, [0, -14.84, 0], [1, 1, 0.66]);
  for (const z of [-2.45, 2.45]) {
    for (const x of [-5.55, 5.55]) {
      support.box(stone, [x, -14.62, z], [1.45, 0.44, 1.4]);
      support.box(gold, [x, -14.36, z], [0.92, 0.1, 0.94]);
      support.rod(dark, [x, -14.3, z], [0, 0, z * 0.68], 0.29);
      support.rod(gold, [x + Math.sign(x) * 0.2, -14.25, z + 0.15], [Math.sign(x) * 0.16, -0.2, z * 0.68 + 0.15], 0.045);
    }
    support.rod(dark, [-2.6, -7.3, z * 0.84], [2.6, -7.3, z * 0.84], 0.14);
    support.rod(gold, [-4.95, -12.7, z], [4.95, -12.7, z], 0.07);
  }
  support.rod(gold, [0, 0, -2.15], [0, 0, 2.15], 0.4);
  support.add(ball, gold, [0, 0, 2.15], [0.55, 0.55, 0.2]);
  support.add(ball, ribbon, [0, 0, 2.33], [0.22, 0.22, 0.08]);
  support.box(stone, [0, -14.76, 4.25], [4.1, 0.48, 1.0]);
  support.box(cream, [0, -14.93, 4.95], [4.7, 0.14, 0.55]);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const x = side * (2.55 + i * 0.9);
      support.rod(dark, [x, -14.65, 3.85], [x, -13.65, 3.85], 0.05);
      support.add(ball, gold, [x, -13.62, 3.85], [0.085, 0.085, 0.085]);
    }
    support.rod(gold, [side * 2.55, -13.8, 3.85], [side * 5.25, -13.8, 3.85], 0.035);
  }
  support.finish();

  const wheelRotor = new THREE.Group();
  wheelRotor.name = 'Rotating double rim and spokes';
  wheel.add(wheelRotor);
  const wheelMetal = batch(wheelRotor);
  const rim = ring(WHEEL_RADIUS, 0.105, 128);
  const rimLight = ring(WHEEL_RADIUS, 0.033, 160);
  const innerRim = ring(11.56, 0.045, 128);
  const wheelBulbs: XYZ[] = [];
  for (const z of [-0.75, 0.75]) {
    wheelMetal.add(rim, teal, [0, 0, z]);
    wheelMetal.add(rimLight, ribbon, [0, 0, z + Math.sign(z) * 0.12]);
    wheelMetal.add(innerRim, gold, [0, 0, z]);
    for (let index = 0; index < 12; index++) {
      const angle = index * TAU / 12 - Math.PI / 2;
      const end: XYZ = [12 * Math.cos(angle), 12 * Math.sin(angle), z];
      wheelMetal.rod(cream, [0, 0, z], end, 0.065);
      const offset = angle + Math.PI / 6;
      wheelMetal.rod(gold, [2 * Math.cos(offset), 2 * Math.sin(offset), z], end, 0.026);
      wheelBulbs.push([2.4 * Math.cos(angle), 2.4 * Math.sin(angle), z]);
    }
    for (let index = 0; index < 96; index++) {
      const angle = index * TAU / 96;
      wheelBulbs.push([12 * Math.cos(angle), 12 * Math.sin(angle), z + Math.sign(z) * 0.15]);
    }
  }
  for (let index = 0; index < 24; index++) {
    const angle = index * TAU / 24;
    const x = 12 * Math.cos(angle);
    const y = 12 * Math.sin(angle);
    wheelMetal.rod(gold, [x, y, -0.75], [x, y, 0.75], 0.055);
  }
  wheelMetal.add(cylinder, teal, [0, 0, 0], [0.95, 1.8, 0.95], [Math.PI / 2, 0, 0]);
  wheelMetal.add(ring(1.05, 0.045, 48), ribbon, [0, 0, 0.98]);
  wheelMetal.finish();
  lamps(wheelRotor, wheelBulbs, 0.085);

  const cabinTemplate = new THREE.Group();
  const cabin = batch(cabinTemplate);
  cabin.add(cylinder, teal, [0, -2.19, 0], [1.12, 0.18, 0.86]);
  cabin.box(wood, [0, -2.14, 0], [1.8, 0.08, 1.42]);
  cabin.box(teal, [0, -1.89, -0.68], [1.86, 0.48, 0.15]);
  for (const x of [-0.94, 0.94]) {
    cabin.box(teal, [x, -1.89, 0], [0.15, 0.48, 1.42]);
    cabin.box(coolWindow, [x, -1.13, -0.03], [0.025, 0.94, 1.16]);
    cabin.rod(gold, [x, -1.55, 0], [x, -0.63, 0], 0.025);
    for (const z of [-0.69, 0.69]) {
      cabin.rod(gold, [x, -2.1, z], [x, -0.57, z], 0.044);
      cabin.add(ball, bulb, [x, -0.64, z], [0.07, 0.07, 0.07]);
    }
    cabin.rod(gold, [x, -1.64, 0.72], [x * 0.42, -1.64, 0.72], 0.04);
  }
  cabin.box(coolWindow, [0, -1.13, -0.7], [1.75, 0.94, 0.025]);
  cabin.rod(gold, [0, -1.62, -0.73], [0, -0.61, -0.73], 0.035);
  cabin.box(cream, [0, -1.64, -0.41], [1.55, 0.15, 0.42]);
  cabin.box(cream, [0, -1.38, -0.6], [1.55, 0.43, 0.12]);
  cabin.add(ball, cream, [0, -0.49, 0], [1.21, 0.27, 0.93]);
  cabin.add(cylinder, gold, [0, -0.59, 0], [1.2, 0.055, 0.91]);
  cabin.rod(gold, [-0.4, -0.38, 0], [0, 0, 0], 0.052);
  cabin.rod(gold, [0.4, -0.38, 0], [0, 0, 0], 0.052);
  cabin.add(ball, gold, [0, 0, 0], [0.14, 0.14, 0.14]);
  cabin.finish();
  const cabins: THREE.Group[] = [];
  for (let index = 0; index < 12; index++) {
    const gondola = index === 0 ? cabinTemplate : cabinTemplate.clone(true);
    gondola.name = `Level gondola ${index + 1}`;
    if (index % 2 === 1) {
      gondola.traverse(object => {
        if (object instanceof THREE.Mesh && object.material === teal) object.material = cream;
      });
    }
    wheel.add(gondola);
    cabins.push(gondola);
  }

  const carousel = new THREE.Group();
  carousel.name = 'Pearl horse pavilion';
  carousel.position.set(16, 0, -5);
  root.add(carousel);
  const pavilion = batch(carousel);
  pavilion.add(geometry(new THREE.CylinderGeometry(5.15, 5.3, 0.3, 64)), stone, [0, 0.15, 0]);
  pavilion.box(stone, [0, 0.16, 5.15], [3.1, 0.32, 1.15]);
  pavilion.box(cream, [0, 0.065, 5.83], [3.55, 0.13, 0.46]);
  pavilion.add(cylinder, dark, [0, 3.5, 0], [0.57, 5.7, 0.57]);
  pavilion.add(cylinder, cream, [0, 1.8, 0], [0.76, 2.1, 0.76]);
  for (const y of [0.9, 2.65, 5.65, 6.4]) {
    pavilion.add(ring(y === 6.4 ? 0.85 : 0.63, 0.075, 40), gold, [0, y, 0], [1, 1, 1], [Math.PI / 2, 0, 0]);
  }
  for (let index = 0; index < 8; index++) {
    const angle = index * TAU / 8;
    pavilion.rod(gold, [0.64 * Math.cos(angle), 1.0, 0.64 * Math.sin(angle)], [0.64 * Math.cos(angle), 5.75, 0.64 * Math.sin(angle)], 0.027);
  }
  for (let index = 0; index < 4; index++) {
    const angle = Math.PI / 4 + index * Math.PI / 2;
    const x = 4.75 * Math.cos(angle);
    const z = 4.75 * Math.sin(angle);
    pavilion.rod(gold, [x, 0.32, z], [x, 6.48, z], 0.078);
    pavilion.add(cylinder, dark, [x, 0.65, z], [0.16, 0.65, 0.16]);
    pavilion.add(ball, cream, [x, 6.17, z], [0.16, 0.16, 0.16]);
  }
  const canopyProfile = [
    new THREE.Vector2(5.18, 6.48), new THREE.Vector2(4.45, 6.84),
    new THREE.Vector2(2.7, 7.53), new THREE.Vector2(1.02, 8.18), new THREE.Vector2(0.14, 8.5),
  ];
  const valanceShape = new THREE.Shape();
  valanceShape.moveTo(-0.99, 0);
  valanceShape.lineTo(0.99, 0);
  valanceShape.lineTo(0.99, -0.13);
  valanceShape.quadraticCurveTo(0, -0.66, -0.99, -0.13);
  valanceShape.closePath();
  const valance = geometry(new THREE.ShapeGeometry(valanceShape, 10));
  for (let index = 0; index < 16; index++) {
    const angle = index * TAU / 16;
    const surface = index % 2 === 0 ? cream : slate;
    pavilion.add(geometry(new THREE.LatheGeometry(canopyProfile, 6, angle, TAU / 16)), surface);
    const seam: XYZ[] = canopyProfile.map(point => [point.x * Math.sin(angle), point.y + 0.012, point.x * Math.cos(angle)]);
    pavilion.add(curve(seam, 0.023), gold);
    const middle = angle + Math.PI / 16;
    pavilion.add(valance, surface, [5.07 * Math.sin(middle), 6.49, 5.07 * Math.cos(middle)], [1, 1, 1], [0, middle, 0]);
    pavilion.rod(gold, [0, 6.45, 0], [5.05 * Math.sin(angle), 6.45, 5.05 * Math.cos(angle)], 0.04);
  }
  pavilion.add(ring(5.16, 0.028, 128), ribbon, [0, 6.49, 0], [1, 1, 1], [Math.PI / 2, 0, 0]);
  pavilion.add(cone, gold, [0, 8.61, 0], [0.25, 0.4, 0.25]);
  pavilion.add(ball, bulb, [0, 8.88, 0], [0.12, 0.12, 0.12]);
  const canopyBulbs: XYZ[] = [];
  for (let index = 0; index < 8; index++) {
    const string: XYZ[] = [];
    for (let step = 0; step <= 10; step++) {
      const u = step / 10;
      const angle = (index + u) * TAU / 8;
      const point: XYZ = [5.11 * Math.cos(angle), 6.35 - 0.43 * Math.sin(u * Math.PI), 5.11 * Math.sin(angle)];
      string.push(point);
      if (step < 10) canopyBulbs.push([point[0], point[1] - 0.055, point[2]]);
    }
    pavilion.add(curve(string, 0.012), gold);
  }
  pavilion.finish();
  lamps(carousel, canopyBulbs, 0.075);

  const carouselRotor = new THREE.Group();
  carouselRotor.name = 'Rotating inlaid deck';
  carousel.add(carouselRotor);
  const deck = batch(carouselRotor);
  deck.add(geometry(new THREE.CylinderGeometry(4.85, 4.85, 0.42, 64)), teal, [0, 0.51, 0]);
  deck.add(geometry(new THREE.CylinderGeometry(4.75, 4.75, 0.025, 64)), wood, [0, 0.7325, 0]);
  for (const y of [0.34, 0.7]) deck.add(ring(4.84, 0.042, 96), gold, [0, y, 0], [1, 1, 1], [Math.PI / 2, 0, 0]);
  const deckBulbs: XYZ[] = [];
  for (let index = 0; index < 32; index++) {
    const angle = index * TAU / 32;
    deck.add(octahedron, cream, [4.85 * Math.cos(angle), 0.51, 4.85 * Math.sin(angle)], [0.065, 0.12, 0.065]);
    deckBulbs.push([4.85 * Math.cos(angle), 0.35, 4.85 * Math.sin(angle)]);
    if (index % 2 === 0) deck.rod(gold, [0.85 * Math.cos(angle), 0.752, 0.85 * Math.sin(angle)], [4.63 * Math.cos(angle), 0.752, 4.63 * Math.sin(angle)], 0.009);
  }
  for (let index = 0; index < 8; index++) {
    const angle = index * TAU / 8;
    const x = HORSE_RADIUS * Math.cos(angle) - 0.48 * Math.sin(angle);
    const z = HORSE_RADIUS * Math.sin(angle) + 0.48 * Math.cos(angle);
    deck.rod(gold, [x, 0.74, z], [x, 6.42, z], 0.042);
    deck.add(ball, ribbon, [x, 5.72, z], [0.075, 0.13, 0.075]);
  }
  deck.finish();
  lamps(carouselRotor, deckBulbs, 0.055);

  const horseTemplate = new THREE.Group();
  const horse = batch(horseTemplate);
  horse.add(ball, pearl, [0, 1.99, 0], [0.8, 0.39, 0.31]);
  horse.add(ball, pearl, [0.52, 2.43, 0], [0.26, 0.61, 0.25], [0, 0, -0.37]);
  horse.add(ball, pearl, [0.88, 2.95, 0], [0.36, 0.25, 0.22], [0, 0, -0.15]);
  horse.add(ball, pearl, [1.16, 2.81, 0], [0.29, 0.16, 0.18]);
  for (const z of [-0.13, 0.13]) {
    horse.add(cone, pearl, [0.79, 3.21, z], [0.085, 0.28, 0.07], [0, 0, 0.2]);
    horse.add(ball, dark, [1.0, 3.0, Math.sign(z) * 0.2], [0.035, 0.043, 0.016]);
    horse.add(ball, pearl, [1.012, 3.017, Math.sign(z) * 0.214], [0.011, 0.013, 0.008]);
  }
  for (let index = 0; index < 6; index++) {
    horse.add(ball, slate, [0.32 + index * 0.064, 2.38 + index * 0.123, 0], [0.15, 0.16, 0.25]);
  }
  for (const side of [-1, 1]) {
    const z = side * 0.22;
    horse.rod(pearl, [-0.5, 1.88, z], [-0.68, 1.34, z], 0.105);
    horse.rod(pearl, [-0.68, 1.34, z], [-0.47 + side * 0.09, 0.98, z], 0.073);
    horse.add(ball, dark, [-0.43 + side * 0.09, 0.92, z], [0.16, 0.085, 0.105]);
    horse.rod(pearl, [0.48, 1.87, z], [0.79, 1.45 + side * 0.1, z], 0.1);
    horse.rod(pearl, [0.79, 1.45 + side * 0.1, z], [0.65, 1.05 + side * 0.1, z], 0.071);
    horse.add(ball, dark, [0.69, 1.0 + side * 0.1, z], [0.16, 0.085, 0.105]);
    horse.add(curve([[1.23, 2.86, z], [0.98, 2.69, z * 1.4], [0.25, 2.39, z * 1.7]], 0.022), gold);
    horse.add(ring(0.125, 0.022, 20), gold, [-0.05, 1.89, side * 0.4], [0.7, 1, 1]);
    horse.rod(gold, [-0.05, 2.33, side * 0.33], [-0.05, 2.02, side * 0.4], 0.022);
  }
  horse.add(curve([[-0.66, 2.15, 0], [-0.99, 2.04, 0], [-1.11, 1.58, 0], [-1.32, 1.47, 0]], 0.1), slate);
  horse.add(ball, slate, [-0.12, 2.3, 0], [0.47, 0.14, 0.38]);
  horse.box(gold, [-0.15, 2.465, 0], [0.58, 0.035, 0.49]);
  horse.box(wood, [-0.15, 2.5, 0], [0.52, 0.09, 0.43]);
  horse.finish();
  const horses: THREE.Group[] = [];
  for (let index = 0; index < 8; index++) {
    const mount = index === 0 ? horseTemplate : horseTemplate.clone(true);
    const angle = index * TAU / 8;
    mount.name = `Pearl horse ${index + 1}`;
    mount.position.set(HORSE_RADIUS * Math.cos(angle), 0, HORSE_RADIUS * Math.sin(angle));
    mount.rotation.y = -angle - Math.PI / 2;
    carouselRotor.add(mount);
    horses.push(mount);
  }
  const carouselLight = new THREE.PointLight('#ffe7bd', 48, 13, 2);
  carouselLight.position.set(0, 5.4, 0);
  carousel.add(carouselLight);

  const kiosk = new THREE.Group();
  kiosk.name = 'Warm window ticket shelter';
  kiosk.position.set(8, 0, 17);
  root.add(kiosk);
  const hut = batch(kiosk);
  hut.box(stone, [0, 0.16, 0], [4.75, 0.32, 3.75]);
  hut.box(wood, [0, 0.38, 0], [4.03, 0.13, 3.12]);
  hut.box(teal, [0, 1.04, 0], [3.8, 1.23, 2.8]);
  hut.box(slate, [0, 2.45, -1.35], [3.8, 1.7, 0.14]);
  hut.box(warmWindow, [0, 2.36, 1.35], [3.3, 1.42, 0.055]);
  for (const x of [-1.86, 1.86]) {
    hut.box(teal, [x, 2.38, 0], [0.12, 1.62, 2.7]);
    hut.box(warmWindow, [x + Math.sign(x) * 0.07, 2.39, 0], [0.035, 1.14, 1.65]);
    for (const z of [-1.37, 1.37]) {
      hut.box(cream, [x, 1.98, z], [0.15, 3.12, 0.16]);
      hut.box(gold, [x, 0.59, z], [0.2, 0.18, 0.21]);
    }
    hut.box(gold, [x + Math.sign(x) * 0.09, 2.39, 0], [0.038, 1.19, 0.042]);
  }
  for (const x of [-1.68, 0, 1.68]) hut.box(gold, [x, 2.36, 1.4], [0.055, 1.49, 0.065]);
  for (const y of [1.61, 2.74, 3.1]) hut.box(gold, [0, y, 1.4], [3.42, 0.06, 0.07]);
  hut.box(wood, [0, 1.58, 1.62], [4.0, 0.13, 0.64]);
  hut.box(gold, [0, 1.52, 1.94], [4.03, 0.055, 0.035]);
  hut.box(cream, [0, 3.34, 0], [4.12, 0.23, 3.12]);
  for (let index = 0; index < 9; index++) hut.box(gold, [-1.6 + index * 0.4, 1.0, 1.413], [0.026, 0.91, 0.025]);

  const roofCorners: XYZ[] = [[-2.58, 3.48, -1.95], [2.58, 3.48, -1.95], [2.58, 3.48, 1.95], [-2.58, 3.48, 1.95]];
  for (let index = 0; index < 4; index++) {
    const a = roofCorners[index]!;
    const b = roofCorners[(index + 1) % 4]!;
    const panel = new THREE.BufferGeometry();
    panel.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, 0, 5.18, 0], 3));
    panel.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0.5, 1], 2));
    panel.computeVertexNormals();
    hut.add(geometry(panel), index % 2 === 0 ? cream : slate);
    hut.rod(gold, a, b, 0.04);
    hut.rod(gold, a, [0, 5.18, 0], 0.033);
  }
  hut.rod(gold, [0, 5.1, 0], [0, 5.62, 0], 0.035);
  hut.add(octahedron, ribbon, [0, 5.57, 0], [0.13, 0.23, 0.13]);
  for (let index = 0; index < 12; index++) {
    const x = -2.09 + index * 0.38;
    const surface = index % 2 === 0 ? cream : slate;
    hut.box(surface, [x, 3.33, 1.92], [0.375, 0.055, 1.08], [0.24, 0, 0]);
    hut.add(ball, surface, [x, 3.12, 2.44], [0.185, 0.17, 0.05]);
  }
  const hutBulbs: XYZ[] = [];
  for (let index = 0; index < 15; index++) hutBulbs.push([-2.18 + index * 4.36 / 14, 3.22, 2.44]);
  hut.add(ring(0.32, 0.032, 32), gold, [0, 3.91, 1.95]);
  hut.add(octahedron, ribbon, [0, 3.91, 1.96], [0.14, 0.23, 0.045]);
  for (const side of [-1, 1]) {
    const x = side * 2.1;
    hut.rod(dark, [x, 0.33, 1.9], [x, 3.26, 1.9], 0.05);
    hut.add(cone, teal, [x, 2.98, 1.94], [0.24, 0.17, 0.24]);
    hut.add(ball, bulb, [x, 2.78, 1.94], [0.13, 0.18, 0.13]);
    hut.add(cylinder, gold, [x, 2.55, 1.94], [0.18, 0.07, 0.18]);
    for (const offset of [-0.16, 0.16]) hut.rod(gold, [x + offset, 2.58, 1.94], [x + offset, 2.96, 1.94], 0.018);
    hut.add(geometry(new THREE.CylinderGeometry(0.28, 0.2, 0.44, 10)), teal, [x, 0.55, 0.9]);
    for (let stem = 0; stem < 3; stem++) {
      const dx = (stem - 1) * 0.15;
      hut.rod(gold, [x, 0.75, 0.9], [x + dx, 1.12 + stem * 0.07, 0.9], 0.013);
      hut.add(octahedron, cream, [x + dx, 1.14 + stem * 0.07, 0.9], [0.09, 0.16, 0.07]);
      hut.add(ball, slate, [x + dx * 0.5, 0.93, 0.93], [0.12, 0.04, 0.05], [0, 0, side * 0.5]);
    }
  }
  hut.box(stone, [0, 0.14, 2.2], [2.6, 0.28, 0.95]);
  hut.finish();
  lamps(kiosk, hutBulbs, 0.06);
  const kioskLight = new THREE.PointLight('#ffe7be', 32, 11, 2);
  kioskLight.position.set(0, 2.7, 2.1);
  kiosk.add(kioskLight);

  const bench = new THREE.Group();
  bench.name = 'Rain shelter bench';
  bench.position.set(-9, 0, 14);
  root.add(bench);
  const seat = batch(bench);
  for (let slat = 0; slat < 4; slat++) seat.box(wood, [0, 0.77, -0.36 + slat * 0.24], [3.7, 0.12, 0.2]);
  for (let slat = 0; slat < 3; slat++) seat.box(wood, [0, 1.13 + slat * 0.25, -0.48 - slat * 0.04], [3.7, 0.19, 0.12], [-0.13, 0, 0]);
  for (const side of [-1, 1]) {
    const x = side * 1.5;
    seat.rod(dark, [x, 0.08, -0.42], [x, 1.74, -0.59], 0.063);
    seat.rod(dark, [x, 0.05, 0.48], [x, 0.78, 0.32], 0.072);
    seat.rod(dark, [x, 0.65, -0.47], [x, 0.65, 0.46], 0.065);
    seat.add(curve([[x, 0.76, 0.39], [x, 1.1, 0.37], [x, 1.17, -0.3], [x, 1.08, -0.5]], 0.045), gold);
    seat.box(wood, [x, 1.16, 0.04], [0.17, 0.085, 0.62]);
    for (let slat = 0; slat < 3; slat++) seat.add(ball, gold, [x, 1.13 + slat * 0.25, -0.405 - slat * 0.04], [0.027, 0.027, 0.015]);
    seat.add(cylinder, stone, [side * 2.16, 0.11, 0], [0.24, 0.22, 0.24]);
    seat.rod(dark, [side * 2.16, 0.2, 0], [side * 2.16, 1.4, 0], 0.047);
    seat.add(ball, bulb, [side * 2.16, 1.41, 0], [0.13, 0.18, 0.13]);
    seat.add(cone, teal, [side * 2.16, 1.64, 0], [0.23, 0.17, 0.23]);
  }
  seat.rod(dark, [-1.5, 0.38, -0.22], [1.5, 0.38, -0.22], 0.055);
  seat.finish();

  function wheelPosition(time: number, index: number, out: THREE.Vector3) {
    const angle = time * WHEEL_SPEED + index * TAU / 12 - Math.PI / 2;
    return out.set(WHEEL_RADIUS * Math.cos(angle), WHEEL_RADIUS * Math.sin(angle), 0);
  }
  function horseLift(time: number, index: number) {
    return 0.17 + 0.17 * Math.sin(time * 1.2 + index * TAU / 8);
  }
  let disposed = false;
  function update(time: number, _delta: number) {
    if (disposed) return;
    wheelRotor.rotation.z = time * WHEEL_SPEED;
    for (let index = 0; index < cabins.length; index++) {
      wheelPosition(time, index, cabins[index]!.position);
    }
    carouselRotor.rotation.y = time * CAROUSEL_SPEED;
    for (let index = 0; index < horses.length; index++) horses[index]!.position.y = horseLift(time, index);
  }
  function wheelSeat(time: number, out: THREE.Vector3) {
    wheelPosition(time, 0, out);
    // The front opening is clear; this is the floor, not the suspension point.
    out.x -= 17;
    out.y += 15 + CABIN_FLOOR;
    out.z = -14.78;
    return out;
  }
  function carouselSeat(time: number, out: THREE.Vector3) {
    // First horse faces +Z. Keep the rider behind its brass pole.
    const angle = time * CAROUSEL_SPEED;
    out.set(
      16 + HORSE_RADIUS * Math.cos(angle) - 0.15 * Math.sin(angle),
      SADDLE_TOP + horseLift(time, 0),
      -5 - HORSE_RADIUS * Math.sin(angle) - 0.15 * Math.cos(angle),
    );
    return out;
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    root.removeFromParent();
    for (const mesh of instances) mesh.dispose();
    for (const value of geometries) value.dispose();
    for (const value of materials) value.dispose();
    root.clear();
    geometries.clear();
    materials.clear();
    instances.length = 0;
  }

  scene.add(root);
  update(0, 0);
  root.updateMatrixWorld(true);
  return { update, wheelSeat, carouselSeat, dispose };
}
