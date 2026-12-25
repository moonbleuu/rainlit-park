import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { LANTERNS } from './navigation';

function seededRandom(seed: number) {
  return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
}

export function createEnvironment(scene: THREE.Scene) {
  const random = seededRandom(11723);
  const root = new THREE.Group();
  scene.add(root);
  scene.fog = new THREE.FogExp2('#294f5c', 0.011);
  scene.add(new THREE.HemisphereLight('#b0dbe0', '#2a454c', 2.2));
  const moonlight = new THREE.DirectionalLight('#c5e4e3', 2.5);
  moonlight.position.set(-35, 55, -20);
  scene.add(moonlight);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(260, 32, 20), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: { zenith: { value: new THREE.Color('#0d2537') }, horizon: { value: new THREE.Color('#608589') } },
    vertexShader: 'varying vec3 vPosition; void main(){vPosition=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 vPosition; uniform vec3 zenith; uniform vec3 horizon;
      float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
      void main(){vec3 dir=normalize(vPosition);float h=max(dir.y,0.); vec3 color=mix(horizon,zenith,smoothstep(0.,.72,h));
      vec2 uv=dir.xz/max(.15,dir.y+.2)*2.5;float cloud=noise(uv)*.55+noise(uv*2.3)*.28+noise(uv*5.1)*.17;
      color+=vec3(.03,.055,.065)*smoothstep(.38,.8,cloud)*(1.-smoothstep(.4,.9,h));
      float stars=pow(hash(floor(dir.xz*470.)),95.)*smoothstep(.25,.7,h)*.18;gl_FragColor=vec4(color+stars,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`,
  }));
  root.add(sky);
  const moon = new THREE.Mesh(new THREE.SphereGeometry(4.8, 32, 24), new THREE.MeshBasicMaterial({ color: '#e7ebd2', fog: false, toneMapped: false }));
  moon.position.set(-33, 48, -93);
  root.add(moon);
  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = glowCanvas.height = 128;
  const context = glowCanvas.getContext('2d')!;
  const gradient = context.createRadialGradient(64, 64, 0, 64, 64, 64);
  gradient.addColorStop(0, 'rgba(255,255,255,.8)');
  gradient.addColorStop(0.2, 'rgba(255,255,255,.32)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 128, 128);
  const glowTexture = new THREE.CanvasTexture(glowCanvas);
  const moonGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture, color: '#b5d8c9', transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  moonGlow.position.copy(moon.position);
  moonGlow.scale.set(37, 37, 1);
  root.add(moonGlow);

  const hillsMaterial = new THREE.MeshStandardMaterial({ color: '#254753', roughness: 1, flatShading: true });
  const hills = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), hillsMaterial, 24);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 24; i++) {
    const angle = i / 24 * Math.PI * 2;
    dummy.position.set(Math.sin(angle) * (95 + random() * 30), -3, Math.cos(angle) * (95 + random() * 30));
    dummy.scale.set(20 + random() * 35, 19 + random() * 24, 25 + random() * 15);
    dummy.rotation.set(0, random() * 6, random() * 0.3);
    dummy.updateMatrix(); hills.setMatrixAt(i, dummy.matrix);
  }
  root.add(hills);
  const reflection = new Reflector(new THREE.PlaneGeometry(220, 220), { color: '#72888c', textureWidth: 768, textureHeight: 768, clipBias: 0.003 });
  reflection.rotation.x = -Math.PI / 2;
  reflection.position.y = 0.005;
  root.add(reflection);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(220, 220), new THREE.MeshStandardMaterial({ color: '#365d61', roughness: 0.29, metalness: 0.2, transparent: true, opacity: 0.82, depthWrite: false }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = 0.018;
  root.add(ground);
  const path = new THREE.Shape();
  path.moveTo(-4.8, -39); path.bezierCurveTo(-6, -21, -2, -8, -3.6, 3); path.bezierCurveTo(-5.5, 14, -4, 25, -2.3, 30);
  path.lineTo(4.3, 30); path.bezierCurveTo(2, 15, 5.5, 10, 4.1, 0); path.bezierCurveTo(2.8, -15, 5, -24, 4.8, -39); path.closePath();
  const pathMesh = new THREE.Mesh(new THREE.ShapeGeometry(path, 35), new THREE.MeshStandardMaterial({ color: '#82968e', roughness: 0.38, metalness: 0.15, transparent: true, opacity: 0.3, depthWrite: false }));
  pathMesh.rotation.x = -Math.PI / 2; pathMesh.position.y = 0.038; root.add(pathMesh);
  const tileMaterial = new THREE.MeshStandardMaterial({ color: '#6e8683', metalness: 0.25, roughness: 0.4, transparent: true, opacity: 0.42, depthWrite: false });
  const tiles = new THREE.InstancedMesh(new THREE.BoxGeometry(1.82, 0.018, 1.12), tileMaterial, 115);
  for (let i = 0; i < 115; i++) {
    const row = Math.floor(i / 3);
    dummy.position.set((i % 3 - 1) * 2 + Math.sin(row * 0.21) * 0.65, 0.041, 32 - row * 1.52);
    dummy.rotation.set(0, Math.sin(row * 0.13) * 0.03, 0); dummy.scale.setScalar(1); dummy.updateMatrix(); tiles.setMatrixAt(i, dummy.matrix);
  }
  root.add(tiles);
  const sidePathMaterial = new THREE.MeshStandardMaterial({ color: '#687e78', transparent: true, opacity: 0.48, roughness: 0.4, depthWrite: false });
  const sideTiles = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.8, 0.88, 0.04, 7), sidePathMaterial, 28);
  for (let i = 0; i < 28; i++) {
    const side = i < 14 ? -1 : 1;
    const index = i % 14;
    dummy.position.set(side * (4 + index * 0.9), 0.04, 8 - index * 0.65 + Math.sin(index) * 0.25);
    dummy.rotation.set(0, random() * 6, 0); dummy.scale.set(1, 1, 0.85); dummy.updateMatrix(); sideTiles.setMatrixAt(i, dummy.matrix);
  }
  root.add(sideTiles);

  const trunkMaterial = new THREE.MeshStandardMaterial({ color: '#263e40', roughness: 1 });
  const leafMaterial = new THREE.MeshStandardMaterial({ color: '#355854', roughness: 1, flatShading: true });
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.16, 0.37, 4, 6), trunkMaterial, 60);
  const leaves = new THREE.InstancedMesh(new THREE.ConeGeometry(2.6, 5.8, 7), leafMaterial, 180);
  for (let i = 0; i < 60; i++) {
    const x = (i % 2 ? -1 : 1) * (28 + random() * 29);
    const z = -55 + random() * 96;
    const scale = 0.7 + random() * 1.1;
    dummy.position.set(x, 2 * scale, z); dummy.scale.setScalar(scale); dummy.rotation.set(0, random() * 6, 0); dummy.updateMatrix(); trunks.setMatrixAt(i, dummy.matrix);
    for (let j = 0; j < 3; j++) {
      dummy.position.y = (4.4 + j * 1.9) * scale;
      dummy.scale.setScalar(scale * (1 - j * 0.2)); dummy.updateMatrix(); leaves.setMatrixAt(i * 3 + j, dummy.matrix);
      leaves.setColorAt(i * 3 + j, new THREE.Color().setHSL(0.45 + random() * 0.03, 0.15, 0.17 + random() * 0.11));
    }
  }
  root.add(trunks, leaves);
  const shrubs = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ color: '#40625d', flatShading: true, roughness: 0.9 }), 90);
  for (let i = 0; i < 90; i++) {
    const side = i % 2 ? -1 : 1;
    const x = side * (6 + random() * 31);
    const z = random() * 71 - 36;
    const avoidRides = Math.hypot(x + 17, z + 15) < 14 || Math.hypot(x - 16, z + 5) < 9 || Math.hypot(x - 8, z - 17) < 5;
    dummy.position.set(x, avoidRides ? -3 : 0.2, z); dummy.scale.set(0.8 + random(), 0.6 + random() * 0.7, 0.8 + random()); dummy.updateMatrix(); shrubs.setMatrixAt(i, dummy.matrix);
  }
  root.add(shrubs);
  const stoneMaterial = new THREE.MeshStandardMaterial({ color: '#587271', roughness: 0.65, metalness: 0.13, flatShading: true });
  const stones = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), stoneMaterial, 70);
  for (let i = 0; i < 70; i++) {
    dummy.position.set((i % 2 ? -1 : 1) * (5 + random() * 0.9), 0.06, 33 - Math.floor(i / 2) * 1.9);
    dummy.scale.set(0.18 + random() * 0.4, 0.12 + random() * 0.15, 0.3 + random() * 0.2); dummy.rotation.set(random(), random(), random()); dummy.updateMatrix(); stones.setMatrixAt(i, dummy.matrix);
  }
  root.add(stones);

  const metal = new THREE.MeshStandardMaterial({ color: '#667772', metalness: 0.65, roughness: 0.45 });
  const lampMaterial = new THREE.MeshStandardMaterial({ color: '#ffe7ba', emissive: '#ffdc98', emissiveIntensity: 3.6 });
  const lampGlowMaterial = new THREE.SpriteMaterial({ map: glowTexture, color: '#ffda9a', blending: THREE.AdditiveBlending, transparent: true, opacity: 0.4, depthWrite: false });
  const lampPositions: THREE.Vector3[] = [];
  for (let i = 0; i < 12; i++) {
    const side = i % 2 ? 1 : -1;
    const x = side * (6.8 + Math.sin(i) * 0.7);
    const z = 28 - Math.floor(i / 2) * 10;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.12, 4.7, 7), metal); pole.position.set(x, 2.35, z); root.add(pole);
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(x, 4.3, z), new THREE.Vector3(x - side * 0.25, 5, z), new THREE.Vector3(x - side * 0.9, 4.8, z), new THREE.Vector3(x - side * 0.95, 4.45, z)]);
    root.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.045, 5, false), metal));
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.23, 10, 8), lampMaterial); lamp.scale.y = 1.4; lamp.position.set(x - side * 0.95, 4.3, z); root.add(lamp); lampPositions.push(lamp.position.clone());
    const hat = new THREE.Mesh(new THREE.ConeGeometry(0.4, 0.2, 8), metal); hat.position.set(lamp.position.x, 4.7, z); root.add(hat);
    const halo = new THREE.Sprite(lampGlowMaterial); halo.position.copy(lamp.position); halo.scale.set(2.8, 2.8, 1); root.add(halo);
    const pool = new THREE.Mesh(new THREE.CircleGeometry(2.7, 32), new THREE.MeshBasicMaterial({ color: '#dac78d', transparent: true, opacity: 0.075, depthWrite: false })); pool.position.set(lamp.position.x, 0.065, z); pool.rotation.x = -Math.PI / 2; root.add(pool);
  }
  const bulbs: THREE.Vector3[] = [];
  const wire = new THREE.LineBasicMaterial({ color: '#708684', transparent: true, opacity: 0.55 });
  for (let row = 0; row < 3; row++) {
    const z = 19 - row * 17;
    const points: THREE.Vector3[] = [];
    for (let i = 0; i <= 60; i++) {
      const t = i / 60;
      const point = new THREE.Vector3(-26 + t * 54, 11.5 - Math.sin(t * Math.PI) * 3.3, z - Math.sin(t * Math.PI) * 2);
      points.push(point);
      if (i % 2 === 0) bulbs.push(point.clone());
    }
    root.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), wire));
    for (const x of [-26, 28]) { const post = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.15, 11.6, 7), metal); post.position.set(x, 5.8, z); root.add(post); }
  }
  const stringBulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.07, 6, 5), lampMaterial, bulbs.length);
  bulbs.forEach((position, i) => { dummy.position.copy(position); dummy.scale.setScalar(1); dummy.rotation.set(0, 0, 0); dummy.updateMatrix(); stringBulbs.setMatrixAt(i, dummy.matrix); });
  root.add(stringBulbs);

  const stars = LANTERNS.map((position, index) => {
    const group = new THREE.Group(); group.position.set(position.x, 1.6, position.z);
    const material = new THREE.MeshStandardMaterial({ color: '#ffe8ab', emissive: '#ffe6a1', emissiveIntensity: 3.6 });
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(index === 4 ? 0.55 : 0.23), material); core.scale.y = 1.5; group.add(core);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(index === 4 ? 0.9 : 0.48, 0.018, 6, 40), material); ring.rotation.x = 0.8; group.add(ring);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture, color: '#ffe19f', transparent: true, blending: THREE.AdditiveBlending, opacity: 0.4, depthWrite: false })); glow.scale.set(3.5, 3.5, 1); group.add(glow);
    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(index === 4 ? 1.6 : 0.6, index === 4 ? 2.1 : 0.8, 0.22, 12), stoneMaterial); pedestal.position.set(position.x, 0.14, position.z); root.add(pedestal);
    root.add(group);
    return { group, core, ring, material, glow };
  });
  const gardenRing = new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.045, 6, 80), lampMaterial); gardenRing.rotation.x = -Math.PI / 2; gardenRing.position.set(1, 0.1, -27); root.add(gardenRing);

  const rainCount = 2100;
  const rainPositions = new Float32Array(rainCount * 6);
  for (let i = 0; i < rainCount; i++) {
    rainPositions[i * 6] = (random() - 0.5) * 70;
    rainPositions[i * 6 + 1] = random() * 52;
    rainPositions[i * 6 + 2] = (random() - 0.5) * 70;
  }
  const rainGeometry = new THREE.BufferGeometry(); rainGeometry.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3).setUsage(THREE.DynamicDrawUsage));
  const rain = new THREE.LineSegments(rainGeometry, new THREE.LineBasicMaterial({ color: '#bddeea', transparent: true, opacity: 0.17, depthWrite: false })); rain.frustumCulled = false; root.add(rain);
  const ripples = new THREE.InstancedMesh(new THREE.RingGeometry(0.92, 1, 24), new THREE.MeshBasicMaterial({ color: '#bfddd9', transparent: true, opacity: 0.13, depthWrite: false, side: THREE.DoubleSide }), 65);
  const rippleLocations = Array.from({ length: 65 }, () => ({ x: (random() - 0.5) * 76, z: (random() - 0.5) * 65, phase: random() }));
  root.add(ripples);
  const motesPositions = new Float32Array(170 * 3);
  for (let i = 0; i < 170; i++) { motesPositions[i * 3] = (random() - 0.5) * 66; motesPositions[i * 3 + 1] = random() * 4 + 0.5; motesPositions[i * 3 + 2] = (random() - 0.5) * 66; }
  const motesGeometry = new THREE.BufferGeometry(); motesGeometry.setAttribute('position', new THREE.BufferAttribute(motesPositions, 3));
  const motes = new THREE.Points(motesGeometry, new THREE.PointsMaterial({ color: '#e9e4ad', size: 0.12, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false })); root.add(motes);
  let rainLevel = 0.65;
  let collected: readonly number[] = [];
  return {
    reflection,
    setRain(value: number) { rainLevel = value; rainGeometry.setDrawRange(0, Math.floor(rainCount * value) * 2); ripples.visible = value > 0; rain.visible = value > 0; },
    setQuality(high: boolean) { reflection.visible = high; ground.material.opacity = high ? 0.82 : 1; },
    setCollected(ids: readonly number[]) { collected = ids; stars.forEach((star, index) => { const lit = ids.includes(index); star.material.emissiveIntensity = lit ? 0.6 : 3.6; star.glow.material.opacity = lit ? 0.1 : 0.4; }); },
    update(time: number, delta: number, camera: THREE.Camera, reducedMotion: boolean) {
      rain.position.set(camera.position.x, 0, camera.position.z);
      for (let i = 0; i < Math.floor(rainCount * rainLevel); i++) {
        const offset = i * 6;
        rainPositions[offset + 1] -= delta * (reducedMotion ? 7 : 14);
        if (rainPositions[offset + 1] < 0) rainPositions[offset + 1] = 52;
        rainPositions[offset + 3] = rainPositions[offset] + 0.055;
        rainPositions[offset + 4] = rainPositions[offset + 1] + 0.55;
        rainPositions[offset + 5] = rainPositions[offset + 2];
      }
      rainGeometry.attributes.position.needsUpdate = true;
      rippleLocations.forEach((position, index) => {
        const phase = (time * (reducedMotion ? 0.12 : 0.48) + position.phase) % 1;
        dummy.position.set(position.x, 0.073, position.z); dummy.rotation.set(-Math.PI / 2, 0, 0); dummy.scale.setScalar(phase * 0.55 + 0.025); dummy.updateMatrix(); ripples.setMatrixAt(index, dummy.matrix);
      });
      ripples.instanceMatrix.needsUpdate = true;
      stars.forEach((star, index) => {
        star.group.position.y = 1.6 + (reducedMotion ? 0 : Math.sin(time * 1.3 + index) * 0.2);
        star.core.rotation.y = time * (reducedMotion ? 0.05 : 0.5);
        star.ring.rotation.z = time * 0.2;
        star.core.scale.setScalar(collected.includes(index) ? 0.5 : 1);
        star.core.scale.y *= 1.5;
      });
      motes.position.y = reducedMotion ? 0 : Math.sin(time * 0.3) * 0.25;
    },
    dispose() { reflection.dispose(); glowTexture.dispose(); },
  };
}
