// "On your desk": a ray-traced picture of a workspace with the live Kiran standing in it.
// The camera here matches the one used to render the pictures, so the robot sits exactly on the desk.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildKiran, NEUTRAL } from './kiran.js';

const VIEWS = {
  wide: { t: [0, 3.3, -.6], d: 28, el: 15, fov: 28, kiran: [4.0, .06, 1.2], turn: -.27 },
  tall: { t: [0, 4.3, -.4], d: 33, el: 19, fov: 28, kiran: [2.4, .06, 1.2], turn: -.1 },
};

export function initDesk() {
  const section = document.getElementById('desk');
  if (!section) return;
  const stage = section.querySelector('.desk-stage');
  const upright = matchMedia('(max-width: 700px) and (orientation: portrait)');
  let layout = '', time = 'day';
  const pictures = () => {
    layout = upright.matches ? 'tall' : 'wide';
    stage.dataset.layout = layout;
    stage.querySelectorAll('img').forEach(i => { const src = `assets/desk/${layout}-${i.dataset.for}.jpg`; if (i.getAttribute('src') !== src) i.src = src; });
  };
  const near = new IntersectionObserver(es => {                 // nothing is downloaded until the visitor gets close
    if (!es.some(e => e.isIntersecting)) return;
    near.disconnect(); pictures(); upright.addEventListener('change', pictures);
    try { live(section.querySelector('canvas'), () => VIEWS[layout], () => time); } catch {}
  }, { rootMargin: '700px' });
  near.observe(section);
  const buttons = section.querySelectorAll('.desk-time button');
  buttons.forEach(b => b.onclick = () => {
    time = stage.dataset.time = b.dataset.time;
    buttons.forEach(o => o.setAttribute('aria-pressed', o === b));
  });
}

function live(canvas, viewNow, timeNow) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: location.hash === '#shot' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), .04).texture;
  const camera = new THREE.PerspectiveCamera(28, 1.6, 1, 200);
  const robot = buildKiran(), spot = new THREE.Group(); spot.add(robot.root); scene.add(spot);
  addEventListener('kiran-finish', e => robot.finish(...e.detail));

  const light = (color, x, y, z) => { const l = new THREE.DirectionalLight(color, 1); l.position.set(x, y, z); scene.add(l); return l; };
  const key = light('#ffedd2', -14, 17, 11), fill = light('#cfe0ff', -16, 5, 4), back = light('#ffffff', 8, 6, -6);
  const TIMES = {
    day: { key: 1.9, fill: .7, back: .5, env: .42, keyc: '#ffedd2', fillc: '#d5e4ff', backc: '#ffffff', exp: 1 },
    evening: { key: 1.25, fill: .35, back: .55, env: .17, keyc: '#ffc48a', fillc: '#9aa8d8', backc: '#a9bcf0', exp: .9 },
  };
  const colours = Object.fromEntries(Object.entries(TIMES).map(([n, t]) => [n, [t.keyc, t.fillc, t.backc].map(c => new THREE.Color(c))]));
  const now = { ...TIMES.day };

  let W = 0, H = 0, tapAt = -9, last = performance.now() / 1000;
  const tap = () => tapAt = performance.now() / 1000;
  canvas.addEventListener('click', tap);
  const pose = { ...NEUTRAL, body: 0 }, level = { right: [1, 1, 1], left: [1, 1, 1] };

  function draw(ms) {
    const t = ms / 1000, dt = Math.max(0, Math.min(.05, t - last)); last = t;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    if (w !== W || h !== H) { W = w; H = h; renderer.setSize(W, H, false); }
    const view = viewNow(), el = view.el * Math.PI / 180, [tx, ty, tz] = view.t;
    camera.fov = view.fov; camera.aspect = W / H;
    camera.position.set(tx, ty + view.d * Math.sin(el), tz + view.d * Math.cos(el)); camera.lookAt(tx, ty, tz); camera.updateProjectionMatrix();
    spot.position.set(...view.kiran); spot.rotation.y = view.turn;

    const want = TIMES[timeNow()], k = 1 - Math.exp(-dt * 3), c = colours[timeNow()];
    for (const n of ['key', 'fill', 'back', 'env', 'exp']) now[n] += (want[n] - now[n]) * k;
    key.intensity = now.key; fill.intensity = now.fill; back.intensity = now.back;
    [key, fill, back].forEach((l, i) => l.color.lerp(c[i], k));
    scene.environmentIntensity = now.env; renderer.toneMappingExposure = now.exp;

    // now at you, now at the screen, now at the laptop
    const beat = Math.floor(t / 4) % 4, target = { ...NEUTRAL, body: 0 };
    if (!calm) {
      if (beat === 1) Object.assign(target, { body: -24, pitch: -7, antr: 30, antl: 34 });
      if (beat === 2) Object.assign(target, { roll: 10, antr: 42, antl: 8 });
      if (beat === 3) Object.assign(target, { body: -34, pitch: 9, roll: 6 });
    }
    const hop = Math.max(0, 1 - (t - tapAt) / 1.6);
    if (hop) Object.assign(target, { body: 0, pitch: -6, roll: 9 * Math.sin(t * 9) * hop, lift: 9 * Math.abs(Math.sin(t * 7)) * hop, antr: 40 + 30 * Math.sin(t * 16), antl: 40 - 30 * Math.sin(t * 16) });
    const ease = 1 - Math.exp(-dt * (hop ? 14 : 3.5));
    for (const n in target) pose[n] = (pose[n] ?? 0) + (target[n] - (pose[n] ?? 0)) * ease;
    robot.pose({ ...pose, lift: (pose.lift || 0) + (calm ? 0 : Math.sin(t * 1.57)) });
    const blink = t % 4.6 < .14 ? .1 : 1; level.right.fill(blink); level.left.fill(blink);
    robot.lights(level, hop ? 1 : .7);
    renderer.render(scene, camera);
  }
  new IntersectionObserver(es => renderer.setAnimationLoop(es[es.length - 1].isIntersecting ? draw : null)).observe(canvas);
  window.kiranDesk = { draw, renderer };
}
