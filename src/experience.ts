import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { createEnvironment } from './environment';
import { createAttractions } from './attractions';
import { createTraveler } from './traveler';
import { constrainPosition, DESTINATIONS, distance, movement, nearestDestination, nearestLantern } from './navigation';
import type { DestinationId, Preferences } from './navigation';

export interface ParkState { location: DestinationId; interaction: string | null; riding: string | null; x: number; z: number; yaw: number }
export class Park {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(48, innerWidth / innerHeight, 0.1, 320);
  readonly renderer: THREE.WebGLRenderer;
  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private environment: ReturnType<typeof createEnvironment>;
  private attractions: ReturnType<typeof createAttractions>;
  private traveler: ReturnType<typeof createTraveler>;
  private abort = new AbortController();
  private keys = new Set<string>();
  private drag: { id: number; x: number; y: number } | null = null;
  private entered = false;
  private paused = false;
  private riding: 'wheel' | 'carousel' | 'bench' | null = null;
  private yaw = 0;
  private pitch = 0.27;
  private zoom = 9.6;
  private verticalSpeed = 0;
  private elapsed = 0;
  private worldTime = 0;
  private lastFrame = 0;
  private stateTimer = 0;
  private targetCamera = new THREE.Vector3();
  private lookAt = new THREE.Vector3(0, 5, -8);
  private targetLook = new THREE.Vector3();
  private ready = false;
  private frameCount = 0;
  private fpsElapsed = 0;
  onState: (state: ParkState) => void = () => {};
  onCollect: (id: number) => void = () => {};

  constructor(private canvas: HTMLCanvasElement, private preferences: Preferences) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(innerWidth, innerHeight);
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, preferences.quality === 'high' ? 1.5 : 1));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.environment = createEnvironment(this.scene);
    this.attractions = createAttractions(this.scene);
    this.traveler = createTraveler(this.scene);
    this.traveler.root.position.set(0, 0.1, 25);
    this.traveler.root.rotation.y = Math.PI;
    this.traveler.root.visible = false;
    this.camera.position.set(34, 20, 48);
    this.camera.lookAt(this.lookAt);
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.6, 0.65, 1.0);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.applyPreferences();
    this.bindInput();
  }

  async start() {
    await this.renderer.compileAsync(this.scene, this.camera);
    this.ready = true;
    this.renderer.setAnimationLoop(this.frame);
  }

  private bindInput() {
    const options = { signal: this.abort.signal };
    window.addEventListener('resize', this.resize, options);
    window.addEventListener('keydown', event => {
      if (!this.entered || this.paused || event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) return;
      if (event.code === 'Space' && event.target instanceof HTMLButtonElement) return;
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
        event.preventDefault(); this.keys.add(event.code);
        if (event.code === 'Space' && !event.repeat) this.jump();
      }
      if (event.code === 'KeyE' && !event.repeat) this.interact();
    }, options);
    window.addEventListener('keyup', event => this.keys.delete(event.code), options);
    window.addEventListener('blur', () => { this.keys.clear(); this.drag = null; }, options);
    document.addEventListener('visibilitychange', () => { this.keys.clear(); this.lastFrame = 0; }, options);
    this.canvas.addEventListener('pointerdown', event => {
      if (!this.entered || this.paused) return;
      this.drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
      this.canvas.setPointerCapture(event.pointerId);
      this.canvas.focus({ preventScroll: true });
    }, options);
    this.canvas.addEventListener('pointermove', event => {
      if (!this.drag || this.drag.id !== event.pointerId) return;
      this.yaw -= (event.clientX - this.drag.x) * 0.005;
      this.pitch = THREE.MathUtils.clamp(this.pitch + (event.clientY - this.drag.y) * 0.003, 0.08, 0.9);
      this.drag.x = event.clientX; this.drag.y = event.clientY;
    }, options);
    const endDrag = () => { this.drag = null; };
    this.canvas.addEventListener('pointerup', endDrag, options);
    this.canvas.addEventListener('pointercancel', endDrag, options);
    this.canvas.addEventListener('lostpointercapture', endDrag, options);
    this.canvas.addEventListener('wheel', event => { if (this.entered && !this.paused) this.zoom = THREE.MathUtils.clamp(this.zoom + event.deltaY * 0.005, 5, 16); }, { ...options, passive: true });
  }

  enter() {
    this.entered = true;
    this.traveler.root.visible = true;
    this.canvas.focus({ preventScroll: true });
    this.emitState();
  }
  home() {
    if (this.riding) { const exit = DESTINATIONS[this.riding]; this.traveler.root.position.set(exit.x, 0.1, exit.z); }
    this.entered = false; this.riding = null; this.verticalSpeed = 0; this.keys.clear(); this.traveler.root.visible = false;
  }
  setPaused(paused: boolean) { this.paused = paused; this.keys.clear(); this.drag = null; }
  setMovement(direction: string, active: boolean) {
    const key = ({ forward: 'KeyW', backward: 'KeyS', left: 'KeyA', right: 'KeyD' } as Record<string, string>)[direction];
    if (key) { if (active) this.keys.add(key); else this.keys.delete(key); }
  }
  jump() { if (this.entered && !this.paused && !this.riding && this.traveler.root.position.y <= 0.12) this.verticalSpeed = 5.1; }
  setJumpHeld(held: boolean) { if (held) { this.keys.add('Space'); this.jump(); } else this.keys.delete('Space'); }
  travel(destination: DestinationId) {
    const target = DESTINATIONS[destination];
    this.riding = null; this.verticalSpeed = 0; this.keys.clear();
    this.traveler.root.position.set(target.x, 0.1, target.z);
    this.yaw = target.yaw; this.pitch = 0.27;
    this.traveler.root.rotation.y = Math.PI;
    this.enter();
    this.updateCamera(1, true);
    this.emitState();
  }
  applyPreferences() {
    const high = this.preferences.quality === 'high';
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, high ? 1.5 : 1));
    this.composer?.setPixelRatio(this.renderer.getPixelRatio());
    this.environment.setQuality(high);
    this.environment.setRain(this.preferences.rain);
    this.environment.setCollected(this.preferences.collected);
    this.bloom.enabled = high;
  }
  private interaction() {
    if (this.riding) return '离开座位，继续漫游';
    const position = this.traveler.root.position;
    if (nearestLantern(position, this.preferences.collected) !== -1) return '拾起这一束星光';
    if (distance(position, DESTINATIONS.wheel) < 4.8) return '乘上听雨摩天轮';
    if (distance(position, DESTINATIONS.carousel) < 3.5) return '坐上云朵旋转木马';
    if (distance(position, DESTINATIONS.bench) < 2.7) return '坐下来，听一会儿雨';
    return null;
  }
  interact() {
    if (!this.entered || this.paused) return;
    if (this.riding) { const destination = this.riding; this.travel(destination); return; }
    const position = this.traveler.root.position;
    const lantern = nearestLantern(position, this.preferences.collected);
    if (lantern !== -1) { this.onCollect(lantern); this.environment.setCollected(this.preferences.collected); this.emitState(); return; }
    if (distance(position, DESTINATIONS.wheel) < 4.8) this.riding = 'wheel';
    else if (distance(position, DESTINATIONS.carousel) < 3.5) this.riding = 'carousel';
    else if (distance(position, DESTINATIONS.bench) < 2.7) this.riding = 'bench';
    this.keys.clear(); this.emitState();
  }
  private updateMovement(delta: number) {
    const position = this.traveler.root.position;
    if (this.riding) {
      if (this.riding === 'wheel') this.attractions.wheelSeat(this.worldTime, position);
      if (this.riding === 'carousel') this.attractions.carouselSeat(this.worldTime, position);
      if (this.riding === 'bench') position.set(-9, 0.48, 14);
      this.traveler.root.rotation.y = this.riding === 'carousel' ? this.worldTime * 0.13 : 0;
      return false;
    }
    const forward = Number(this.keys.has('KeyW') || this.keys.has('ArrowUp')) - Number(this.keys.has('KeyS') || this.keys.has('ArrowDown'));
    const strafe = Number(this.keys.has('KeyD') || this.keys.has('ArrowRight')) - Number(this.keys.has('KeyA') || this.keys.has('ArrowLeft'));
    const direction = movement(forward, strafe, this.yaw, delta * 4.6);
    const next = constrainPosition({ x: position.x + direction.x, z: position.z + direction.z });
    position.x = next.x; position.z = next.z;
    const walking = forward !== 0 || strafe !== 0;
    if (walking) {
      const angle = Math.atan2(direction.x, direction.z);
      const change = Math.atan2(Math.sin(angle - this.traveler.root.rotation.y), Math.cos(angle - this.traveler.root.rotation.y));
      this.traveler.root.rotation.y += change * (1 - Math.exp(-delta * 12));
    }
    const floating = this.keys.has('Space') && this.verticalSpeed < 0;
    this.verticalSpeed -= delta * (floating ? 2.4 : 12);
    if (floating) this.verticalSpeed = Math.max(this.verticalSpeed, -1.6);
    position.y += this.verticalSpeed * delta;
    if (position.y <= 0.1) { position.y = 0.1; this.verticalSpeed = 0; }
    return walking;
  }
  private updateCamera(delta: number, instant = false) {
    if (!this.entered) {
      const orbit = this.preferences.reducedMotion ? 0 : Math.sin(this.elapsed * 0.025) * 2.2;
      this.targetCamera.set(34 + orbit, innerWidth < 600 ? 22 : 20, 48);
      this.targetLook.set(innerWidth < 600 ? 0 : -1, 6.3, -9);
    } else {
      const position = this.traveler.root.position;
      const zoom = this.riding === 'wheel' ? 14 : this.riding === 'carousel' ? 11 : this.zoom;
      this.targetCamera.set(position.x + Math.sin(this.yaw) * zoom * Math.cos(this.pitch), position.y + 1.8 + Math.sin(this.pitch) * zoom, position.z + Math.cos(this.yaw) * zoom * Math.cos(this.pitch));
      this.targetLook.copy(position); this.targetLook.y += 1.3;
    }
    const alpha = instant || this.preferences.reducedMotion ? 1 : 1 - Math.exp(-delta * 3.5);
    this.camera.position.lerp(this.targetCamera, alpha);
    this.lookAt.lerp(this.targetLook, alpha);
    this.camera.lookAt(this.lookAt);
  }
  private emitState() {
    const position = this.traveler.root.position;
    this.onState({ location: this.riding ?? nearestDestination(position), interaction: this.entered ? this.interaction() : null, riding: this.riding, x: position.x, z: position.z, yaw: this.yaw });
    this.canvas.dataset.position = `${position.x.toFixed(2)},${position.y.toFixed(2)},${position.z.toFixed(2)}`;
    this.canvas.dataset.riding = this.riding ?? '';
  }
  private frame = (timestamp: number) => {
    if (!this.ready || document.hidden) { this.lastFrame = 0; return; }
    const delta = this.lastFrame ? Math.min((timestamp - this.lastFrame) / 1000, 0.05) : 0.016;
    this.lastFrame = timestamp; this.elapsed += delta;
    if (!this.paused) this.worldTime += delta * (this.preferences.reducedMotion ? 0.2 : 1);
    this.attractions.update(this.worldTime, delta);
    const walking = this.entered && !this.paused ? this.updateMovement(delta) : false;
    this.traveler.setSeated(this.riding !== null);
    this.traveler.update(this.elapsed, walking, this.traveler.root.position.y > 0.2 && !this.riding, this.preferences.reducedMotion);
    this.updateCamera(delta);
    this.environment.update(this.elapsed, delta, this.camera, this.preferences.reducedMotion);
    this.composer.render();
    this.stateTimer += delta; this.fpsElapsed += delta; this.frameCount++;
    if (this.stateTimer > 0.12) { this.emitState(); this.stateTimer = 0; }
    if (this.fpsElapsed > 2) { this.canvas.dataset.fps = Math.round(this.frameCount / this.fpsElapsed).toString(); this.fpsElapsed = 0; this.frameCount = 0; }
  };
  private resize = () => {
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(innerWidth, innerHeight);
    this.composer.setSize(innerWidth, innerHeight);
  };
  async photograph(): Promise<Blob> {
    this.composer.render();
    return new Promise((resolve, reject) => this.canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('照片生成失败，请稍后重试。')), 'image/png'));
  }
  dispose() {
    this.ready = false; this.renderer.setAnimationLoop(null); this.abort.abort();
    this.environment.dispose(); this.attractions.dispose();
    const geometries = new Set<THREE.BufferGeometry>(); const materials = new Set<THREE.Material>();
    this.scene.traverse(object => {
      if (object instanceof THREE.Mesh || object instanceof THREE.Line || object instanceof THREE.Points) {
        geometries.add(object.geometry);
        for (const material of Array.isArray(object.material) ? object.material : [object.material]) materials.add(material);
      }
    });
    geometries.forEach(geometry => geometry.dispose()); materials.forEach(material => material.dispose());
    this.composer.passes.forEach(pass => pass.dispose()); this.composer.dispose(); this.renderer.dispose();
  }
}
