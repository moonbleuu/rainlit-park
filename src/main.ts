import './style.css';
import { Park } from './experience';
import { RainAudio } from './audio';
import { DESTINATIONS, LANTERNS, parsePreferences } from './navigation';
import type { DestinationId } from './navigation';

const element = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const app = element('app');
const canvas = element<HTMLCanvasElement>('world');
const abort = new AbortController();
const options = { signal: abort.signal };
const storageKey = 'rainlit-park-v1';
const audio = new RainAudio();
let raw: unknown = null;
try { raw = JSON.parse(localStorage.getItem(storageKey) ?? 'null'); } catch { raw = null; }
const preferences = parsePreferences(raw, matchMedia('(prefers-reduced-motion: reduce)').matches);
if (raw === null && innerWidth < 700) preferences.quality = 'low';
let park: Park;
let entered = false;
let soundActive = false;
let toastTimer: ReturnType<typeof setTimeout>;
let travelTimer: ReturnType<typeof setTimeout>;
let storageWarning = false;
let traveling = false;
let soundRequest = 0;
const dialogs = ['map-dialog', 'settings-dialog', 'help-dialog'].map(id => element<HTMLDialogElement>(id));
const syncPause = () => park.setPaused(traveling || dialogs.some(dialog => dialog.open));

function toast(message: string) {
  element('toast').textContent = message;
  element('toast').classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => element('toast').classList.remove('visible'), 4200);
}
function save() {
  try { localStorage.setItem(storageKey, JSON.stringify(preferences)); }
  catch { if (!storageWarning) { toast('浏览器暂不允许保存，仍可继续漫游。'); storageWarning = true; } }
}
function reflectSound() {
  const button = element<HTMLButtonElement>('sound-button');
  button.setAttribute('aria-pressed', String(soundActive));
  button.setAttribute('aria-label', soundActive ? '关闭雨声' : '开启雨声');
  button.title = soundActive ? '关闭雨声' : '开启雨声';
  button.querySelector('use')!.setAttribute('href', soundActive ? '#i-sound' : '#i-mute');
  element<HTMLInputElement>('sound-setting').checked = soundActive;
}
async function setSound(active: boolean) {
  const request = ++soundRequest;
  try {
    await audio.setEnabled(active);
    if (request !== soundRequest) return;
    soundActive = active; preferences.sound = active; save(); reflectSound();
    if (active) toast('雨声已开启。戴上耳机，慢慢走。');
  } catch {
    if (request !== soundRequest) return;
    void audio.setEnabled(false).catch(() => {});
    soundActive = false; preferences.sound = false; reflectSound(); toast('声音暂时无法开启，请再次点击声音按钮。');
  }
}
function openDialog(id: string) {
  dialogs.forEach(dialog => { if (dialog.open) dialog.close(); });
  element<HTMLDialogElement>(id).showModal();
  park.setPaused(true);
}
function setClean(clean: boolean) {
  app.classList.toggle('clean', clean);
  element('restore-ui').hidden = !clean;
}
function enter() {
  if (!entered) {
    entered = true; app.dataset.mode = 'explore'; park.enter();
    toast('拖动画面环顾四周，W A S D 漫步。靠近微光，按 E 拾起。');
    if (preferences.sound && !soundActive) void setSound(true);
  }
}
function travel(destination: DestinationId) {
  clearTimeout(travelTimer);
  dialogs.forEach(dialog => dialog.close());
  element('transition').classList.add('active');
  traveling = true; syncPause();
  travelTimer = setTimeout(() => {
    traveling = false;
    enter(); park.travel(destination); syncPause();
    element('transition').classList.remove('active');
    toast(`已抵达${DESTINATIONS[destination].name}。${DESTINATIONS[destination].poem}`);
  }, preferences.reducedMotion ? 0 : 400);
}
function updateQuest() {
  element('light-count').replaceChildren(document.createTextNode(`${preferences.collected.length} `));
  const total = document.createElement('em'); total.textContent = `/ ${LANTERNS.length}`; element('light-count').append(total);
  element('quest-caption').textContent = preferences.collected.length === LANTERNS.length ? '今夜的星光，因为你而完整' : '让这个雨夜，再亮一点';
}
function fail(error: unknown) {
  console.error(error);
  element('fatal-error').hidden = false;
  element('error-message').textContent = '请使用支持 WebGL 2 的新版 Chrome、Edge 或 Safari，并开启浏览器硬件加速。若已经开启，请刷新后重试。';
}

async function boot() {
  try { park = new Park(canvas, preferences); } catch (error) { fail(error); return; }
  park.onState = state => {
    element('location-name').textContent = DESTINATIONS[state.location].name;
    element('location-poem').textContent = state.riding ? '此刻不用赶路，让世界慢慢经过。' : DESTINATIONS[state.location].poem;
    element('interact-button').hidden = !state.interaction || !entered || dialogs.some(dialog => dialog.open);
    element('interact-label').textContent = state.interaction ?? '';
    element('compass-needle').style.transform = `rotate(${-state.yaw}rad)`;
    const marker = document.getElementById('map-player')!;
    marker.setAttribute('cx', String(Math.max(35, Math.min(505, 270 + state.x * 6))));
    marker.setAttribute('cy', String(Math.max(22, Math.min(294, 153 + state.z * 4.6))));
  };
  park.onCollect = id => {
    if (preferences.collected.includes(id)) return;
    preferences.collected.push(id); save(); updateQuest(); audio.chime(true);
    toast(preferences.collected.length === LANTERNS.length ? '五束星光，已为你亮起。愿你走过的每个雨夜，都有光。' : `拾起一束星光 · ${preferences.collected.length} / ${LANTERNS.length}。谢谢你，让这里更亮了一点。`);
  };
  element('enter-button').addEventListener('click', enter, options);
  element('home').addEventListener('click', event => {
    event.preventDefault(); clearTimeout(travelTimer); traveling = false; element('transition').classList.remove('active');
    entered = false; park.home(); app.dataset.mode = 'intro'; setClean(false); element('interact-button').hidden = true;
  }, options);
  element('sound-button').addEventListener('click', () => { void setSound(!soundActive); }, options);
  element<HTMLInputElement>('sound-setting').addEventListener('change', event => { void setSound((event.target as HTMLInputElement).checked); }, options);
  element('map-button').addEventListener('click', () => openDialog('map-dialog'), options);
  element('quest-button').addEventListener('click', () => openDialog('map-dialog'), options);
  element('settings-button').addEventListener('click', () => openDialog('settings-dialog'), options);
  element('help-button').addEventListener('click', () => openDialog('help-dialog'), options);
  for (const dialog of dialogs) {
    dialog.querySelectorAll('.close-dialog').forEach(button => button.addEventListener('click', () => dialog.close(), options));
    dialog.addEventListener('close', syncPause, options);
    dialog.addEventListener('click', event => {
      const bounds = dialog.getBoundingClientRect();
      if (event.target === dialog && (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom)) dialog.close();
    }, options);
  }
  document.querySelectorAll<HTMLButtonElement>('[data-destination]').forEach(button => {
    button.addEventListener('click', () => travel(button.dataset.destination as DestinationId), options);
  });
  const rain = element<HTMLInputElement>('rain-level');
  rain.value = String(Math.round(preferences.rain * 100)); element('rain-value').textContent = `${rain.value}%`;
  rain.addEventListener('input', () => { preferences.rain = Number(rain.value) / 100; element('rain-value').textContent = `${rain.value}%`; audio.setRain(preferences.rain); park.applyPreferences(); save(); }, options);
  audio.setRain(preferences.rain);
  const quality = element<HTMLSelectElement>('quality-setting'); quality.value = preferences.quality;
  quality.addEventListener('change', () => { preferences.quality = quality.value === 'low' ? 'low' : 'high'; park.applyPreferences(); save(); toast(preferences.quality === 'high' ? '柔光与水面倒影已开启。' : '已切换轻盈模式，暂时关闭倒影与泛光。'); }, options);
  const motion = element<HTMLInputElement>('motion-setting'); motion.checked = preferences.reducedMotion;
  motion.addEventListener('change', () => { preferences.reducedMotion = motion.checked; save(); }, options);
  element('reset-position').addEventListener('click', () => travel('entrance'), options);
  element('interact-button').addEventListener('click', () => park.interact(), options);
  element('hide-button').addEventListener('click', () => setClean(true), options);
  element('restore-ui').addEventListener('click', () => setClean(false), options);
  element('photo-button').addEventListener('click', async () => {
    try {
      const image = await park.photograph();
      const url = URL.createObjectURL(image);
      const link = document.createElement('a'); link.href = url; link.download = `雨夜游乐园-${new Date().toISOString().replace(/[:.]/g, '-')}.png`; link.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      toast('这一刻的雨夜，已为你存成照片。');
    } catch { toast('照片暂时没有保存成功，请再试一次。'); }
  }, options);
  window.addEventListener('keydown', event => {
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement || event.repeat) return;
    if (event.code === 'KeyM') { event.preventDefault(); const dialog = element<HTMLDialogElement>('map-dialog'); if (dialog.open) dialog.close(); else openDialog('map-dialog'); }
    if (event.code === 'KeyP' && entered && !dialogs.some(dialog => dialog.open)) setClean(!app.classList.contains('clean'));
    if (event.code === 'Escape') setClean(false);
  }, options);
  document.querySelectorAll<HTMLButtonElement>('[data-move]').forEach(button => {
    button.addEventListener('pointerdown', event => { event.preventDefault(); button.setPointerCapture(event.pointerId); park.setMovement(button.dataset.move!, true); }, options);
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) button.addEventListener(type, () => park.setMovement(button.dataset.move!, false), options);
  });
  const jump = element('touch-jump');
  jump.addEventListener('pointerdown', event => { event.preventDefault(); jump.setPointerCapture(event.pointerId); park.setJumpHeld(true); }, options);
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) jump.addEventListener(type, () => park.setJumpHeld(false), options);
  document.addEventListener('visibilitychange', () => { void (document.hidden ? audio.suspend() : audio.resume()).catch(() => {}); }, options);
  canvas.addEventListener('webglcontextlost', event => { event.preventDefault(); element('fatal-error').hidden = false; element('error-message').textContent = '显卡暂时中断了连接。请关闭其他高负载页面后重新进入；进度已经保存在本机。'; }, options);
  updateQuest(); reflectSound();
  try {
    await park.start();
    element<HTMLButtonElement>('enter-button').disabled = false;
    element('entry-label').textContent = '走进雨夜';
    element('load-track').hidden = true;
    app.dataset.ready = 'true';
  } catch (error) { fail(error); }
}
void boot();
if (import.meta.hot) import.meta.hot.dispose(() => { clearTimeout(toastTimer); clearTimeout(travelTimer); abort.abort(); audio.dispose(); park?.dispose(); });
