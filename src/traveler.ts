import * as THREE from 'three';

export function createTraveler(scene: THREE.Scene) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  const ivory = new THREE.MeshStandardMaterial({ color: '#e4e7d9', roughness: 0.85 });
  const dark = new THREE.MeshStandardMaterial({ color: '#203b43', roughness: 0.95 });
  const gold = new THREE.MeshStandardMaterial({ color: '#f5e3b5', emissive: '#ffd992', emissiveIntensity: 2 });
  const capeMaterial = new THREE.MeshStandardMaterial({ color: '#91c7c9', roughness: 0.85, side: THREE.DoubleSide, emissive: '#376878', emissiveIntensity: 0.18 });
  const mesh = (geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number) => {
    const object = new THREE.Mesh(geometry, material);
    object.position.set(x, y, z);
    body.add(object);
    return object;
  };
  mesh(new THREE.ConeGeometry(0.34, 1.1, 9), ivory, 0, 0.83, 0);
  const head = mesh(new THREE.SphereGeometry(0.32, 20, 16), ivory, 0, 1.5, 0);
  head.scale.set(1, 1.13, 1);
  const mask = mesh(new THREE.SphereGeometry(0.23, 16, 12), dark, 0, 1.49, 0.19);
  mask.scale.set(1, 1.1, 0.5);
  mesh(new THREE.SphereGeometry(0.027, 8, 8), gold, -0.078, 1.51, 0.306);
  mesh(new THREE.SphereGeometry(0.027, 8, 8), gold, 0.078, 1.51, 0.306);
  mesh(new THREE.TorusGeometry(0.21, 0.065, 6, 16), gold, 0, 1.25, 0.03).rotation.x = Math.PI / 2;
  const legs = [-1, 1].map(sign => mesh(new THREE.CapsuleGeometry(0.095, 0.27, 4, 8), dark, sign * 0.13, 0.23, 0));
  const capeGeometry = new THREE.PlaneGeometry(1.3, 0.95, 12, 10);
  const attribute = capeGeometry.getAttribute('position') as THREE.BufferAttribute;
  const base = new Float32Array(attribute.array);
  for (let i = 0; i < attribute.count; i++) {
    const x = base[i * 3];
    const y = base[i * 3 + 1];
    const down = 0.5 - y / 0.95;
    base[i * 3] = x * (0.49 + down * 0.8);
    base[i * 3 + 1] = 1.22 - down * 0.84 + Math.abs(x) * down * 0.2;
    base[i * 3 + 2] = -0.18 - down * 0.35 + Math.abs(x) * 0.17;
  }
  attribute.array.set(base);
  capeGeometry.computeVertexNormals();
  const cape = new THREE.Mesh(capeGeometry, capeMaterial);
  body.add(cape);
  const lantern = mesh(new THREE.OctahedronGeometry(0.105), gold, 0.45, 0.7, 0.1);
  const light = new THREE.PointLight('#ffdf9f', 3, 6, 2);
  light.position.set(0, 1, 0.5);
  body.add(light);
  root.add(body);
  scene.add(root);
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.75, 24), new THREE.MeshBasicMaterial({ color: '#082d36', transparent: true, opacity: 0.3, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.08;
  scene.add(shadow);
  const standingPositions = body.children.map(child => child.position.clone());
  let seated = false;
  return {
    root,
    setSeated(value: boolean) {
      if (seated === value) return;
      seated = value;
      body.children.forEach((child, index) => child.position.copy(standingPositions[index]));
      if (value) {
        body.children.forEach(child => { if (!legs.some(leg => leg === child)) child.position.y -= 0.24; });
        legs.forEach(leg => { leg.position.y = 0.23; leg.position.z = 0.24; });
      }
    },
    update(time: number, walking: boolean, floating: boolean, reducedMotion: boolean) {
      const stride = reducedMotion ? 0 : Math.sin(time * 10) * (walking ? 0.5 : 0);
      legs[0].rotation.x = seated ? -0.9 : stride;
      legs[1].rotation.x = seated ? -0.9 : -stride;
      body.position.y = walking && !reducedMotion ? Math.abs(Math.sin(time * 10)) * 0.055 : 0;
      for (let i = 0; i < attribute.count; i++) {
        const down = (1.22 - base[i * 3 + 1]) / 0.84;
        attribute.setZ(i, base[i * 3 + 2] + (reducedMotion ? 0 : Math.sin(time * 3.5 + base[i * 3] * 4) * down * 0.07) - (floating ? down * 0.28 : 0));
      }
      attribute.needsUpdate = true;
      lantern.rotation.y = time * 0.6;
      shadow.position.x = root.position.x;
      shadow.position.z = root.position.z;
      shadow.visible = root.visible && root.position.y < 2;
      shadow.scale.setScalar(1 + root.position.y * 0.2);
      shadow.material.opacity = 0.3 / (1 + root.position.y);
    },
  };
}
