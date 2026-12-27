import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildRobot, materials } from './robot.js';
import { MOODS, DANCE, setSound, soundOn, beep, startSong, stopSong, songBeat } from './motion.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
const smooth = t => t * t * (3 - 2 * t);

const state = { mood: 'relax', moodAt: 0, dancing: false, step: 0, next: 0, drag: 0, dragV: 0, px: 0, py: 0, lastMove: -9 };

/* ---------- page behaviour that must work with or without 3D ---------- */
const io = new IntersectionObserver(es => es.forEach(e => e.isIntersecting && e.target.classList.add('in')), { threshold: .2 });
$$('.rise').forEach(el => io.observe(el));

const snd = $('#sound');
snd.onclick = () => { setSound(!soundOn()); snd.setAttribute('aria-pressed', soundOn()); snd.textContent = soundOn() ? 'Sound on' : 'Sound off'; beep('curious'); };

const LINES = {
  relax: 'Calm company beside your keyboard.',
  curious: 'Head tilted, one antenna up. “Tell me more.”',
  happy: 'Chin up, lights on. It’s glad you’re here.',
  sad: 'A gentle bow, antennas back. A quiet little moment.',
  surprised: 'Wow! Straight up, antennas to attention.',
  confused: 'A thoughtful tilt while it works out an answer.',
  sleepy: 'Winding down after a long day with you.',
  proud: 'Head held high. Nailed it!',
};
function setMood(m) {
  state.mood = m; state.moodAt = performance.now() / 1000; stopDance();
  $$('#moods button').forEach(b => b.setAttribute('aria-pressed', b.dataset.mood === m));
  $('#moodline').textContent = LINES[m];
  document.body.dataset.mood = m; beep(m);
}
$$('#moods button').forEach(b => b.onclick = () => setMood(b.dataset.mood));

const danceBtn = $('#dance');
function stopDance() { if (state.dancing) stopSong(); state.dancing = false; danceBtn.textContent = 'Make Kiran dance'; document.body.classList.remove('dancing'); }
danceBtn.onclick = () => {
  if (state.dancing) return stopDance();
  state.dancing = true; state.step = 0; state.next = 0;
  danceBtn.textContent = 'Stop the music'; document.body.classList.add('dancing');
  if (!soundOn()) { setSound(true); snd.setAttribute('aria-pressed', true); snd.textContent = 'Sound on'; }
  startSong();
};

/* finishes and reservation */
const pick = { shell: 'Chalk', accent: 'Amber', eye: 'Amber', rim: 'Amber' };
const summary = () => `${pick.shell} shell, ${pick.accent} strip, ${pick.eye} eye, ${pick.rim} rim`;
let paintRim = () => {};
$$('.swatches button').forEach(b => {
  b.style.setProperty('--c', b.dataset.color);
  b.onclick = () => {
    const k = b.parentElement.dataset.kind, c = b.dataset.color;
    $$('button', b.parentElement).forEach(x => x.setAttribute('aria-pressed', x === b));
    pick[k] = b.dataset.name;
    if (k === 'shell') materials.shell.color.set(c);
    if (k === 'accent') { materials.accent.color.set(c); materials.accent.emissive.set(c); }
    if (k === 'eye') { materials.glow.color.set(c); materials.eye.emissive.set(c); }
    if (k === 'rim') { materials.rim.emissive.set(c); materials.lip.color.set(c); paintRim(c); }
    $$('[data-pick]').forEach(e => e.textContent = summary());
  };
});
const url = (window.KIRAN && window.KIRAN.reserveUrl) || '';
$('#buildBtn').onclick = () => {
  if (!url) { $('#buildNote').textContent = 'Sign-ups are not open yet. Please check back soon.'; return; }
  const u = new URL(url); u.searchParams.set('interest', 'build'); window.open(u, '_blank', 'noopener');
};
$('#reserveBtn').onclick = () => {
  if (url) {
    const u = new URL(url, location.href);
    u.searchParams.set('finish', Object.values(pick).join('-'));
    window.open(u, '_blank', 'noopener');
  } else $('#reserveNote').textContent = 'Reservations are not open yet. Please check back soon.';
};

/* ---------- 3D ---------- */
const canvas = $('#stage');
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: location.hash === '#shot' }); }
catch { document.documentElement.classList.add('no3d'); }
if (renderer) start();

function start() {
  let ratio = Math.min(devicePixelRatio, 2);
  renderer.setPixelRatio(ratio);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  const scene = new THREE.Scene();
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), .04).texture;
  scene.environmentIntensity = .55;
  const camera = new THREE.PerspectiveCamera(26, 1, 3, 90);
  const key = new THREE.DirectionalLight('#fff1dd', 2.2); key.position.set(5, 11, 7);
  const rim = new THREE.DirectionalLight('#7db8ff', 1.8); rim.position.set(-8, 5, -6);
  const rim2 = new THREE.DirectionalLight('#ffb45a', 1.2); rim2.position.set(8, 3, -5);
  scene.add(key, rim, rim2);
  // a painted contact shadow: soft, cheap, and it cannot shimmer
  const c2d = Object.assign(document.createElement('canvas'), { width: 256, height: 256 }), g2d = c2d.getContext('2d');
  const fall = g2d.createRadialGradient(128, 128, 20, 128, 128, 128);
  fall.addColorStop(0, 'rgba(0,0,0,.75)'); fall.addColorStop(.55, 'rgba(0,0,0,.4)'); fall.addColorStop(1, 'rgba(0,0,0,0)');
  g2d.fillStyle = fall; g2d.fillRect(0, 0, 256, 256);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 7.2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c2d), transparent: true, depthWrite: false }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -.02; scene.add(floor);
  const robot = buildRobot(); scene.add(robot.root);
  paintRim = c => robot.inner.color.set(c);

  /* one shot per section: camera angle, distance, aim height, where on screen */
  const sections = $$('[data-shot]');
  const SHOTS = {
    hero:   { az: -18, el: 8,  d: 17.5, y: 2.9, x: .2,  s: .02, ex: 0, my: 0.21, md: 1.12 },
    eye:    { az: 8,   el: 3,  d: 11.5, y: 3.6, x: .22, s: 0,   ex: 0, my: 0.19, md: 1.12 },
    rods:   { az: -36, el: 14, d: 16.5, y: 3.0, x: .2, s: 0,   ex: 0, my: 0.19, md: 1.05 },
    ears:   { az: 24,  el: 6,  d: 15.5, y: 3.8, x: -.22, s: 0,   ex: 0, my: 0.19, md: 1.1 },
    senses: { az: 16,  el: 6,  d: 16,   y: 3.2, x: -.21,s: 0,   ex: 0, my: 0.27, md: 1.35 },
    build:  { az: -30, el: 14, d: 27,   y: 4.6, x: .2,  s: 0,   ex: .35,my: 0.25, md: 1.08 },
    moods:  { az: 0,   el: 7,  d: 26,   y: 2.9, x: 0,   s: -.01,ex: 0, my: 0.02, md: 0.9 },
    dance:  { az: 0,   el: 10, d: 18,   y: 3.0, x: .2,  s: 0,   ex: 0, my: 0.19, md: 1.12 },
    inside: { az: -34, el: 12, d: 41,   y: 7.3, x: .12, s: 0,   ex: 1, my: 0.2, md: 1.12 },
    finish: { az: 20,  el: 9,  d: 17,   y: 2.9, x: -.2, s: 0,   ex: 0, my: 0.22, md: 1.2 },
    reserve:{ az: 0,   el: 6,  d: 17,   y: 2.9, x: .22, s: 0,   ex: 0, my: 0.19, md: 1.12 },
  };
  let W = 0, H = 0, mobile = false;
  const resize = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (w === W && h === H) return;          // resizing clears the canvas, so only when it really changed
    W = w; H = h; mobile = W < 860;
    renderer.setSize(W, H, false); camera.aspect = W / H;
  };
  addEventListener('resize', resize); resize();

  function shotNow() {
    const mid = innerHeight / 2;
    const c = sections.map(s => { const r = s.getBoundingClientRect(); return { name: s.dataset.shot, c: r.top + r.height / 2, h: r.height }; });
    let i = 0; while (i < c.length - 1 && c[i + 1].c < mid) i++;
    const a = c[i], b = c[Math.min(i + 1, c.length - 1)];
    // hold each shot while its section is on screen, then glide to the next
    let t = b === a ? 0 : clamp((mid - a.c) / (b.c - a.c), 0, 1);
    t = smooth(clamp((t - .18) / .64, 0, 1));
    const A = SHOTS[a.name], B = SHOTS[b.name], o = {};
    for (const k in A) o[k] = lerp(A[k], B[k], t);
    o.name = t < .5 ? a.name : b.name;
    return o;
  }

  const cur = { ...MOODS.relax, body: 0 };
  let slow = 0;
  let shot = null, lastName = '', last = performance.now() / 1000;

  addEventListener('pointermove', e => {
    state.px = e.clientX / innerWidth * 2 - 1; state.py = e.clientY / innerHeight * 2 - 1; state.lastMove = performance.now() / 1000;
    if (grab !== null) { state.dragV = (e.clientX - grab) * .35; state.drag += state.dragV; grab = e.clientX; }
  }, { passive: true });
  let grab = null;
  addEventListener('pointerdown', e => { if (!e.target.closest('button,a,summary,.card,.copy,header,.solid')) grab = e.clientX; });
  addEventListener('pointerup', () => grab = null);
  addEventListener('pointercancel', () => grab = null);

  const labels = $$('.tag');
  const anchors = { head: [0, 13.2, 0], platform: [0, 9.6, 0], drive: [0, 2.7, 0], body: [0, 5.9, 0], base: [0, .25, 0] };
  const v = new THREE.Vector3();

  function frame(ms) {
    const now = ms / 1000, dt = clamp(now - last, 0, .05); last = now;
    const want = shotNow();
    if (!shot || calm) shot = want;
    const k = 1 - Math.exp(-dt * 7);
    for (const key in want) if (key !== 'name') shot[key] = lerp(shot[key], want[key], k);
    shot.name = want.name;
    if (want.name !== lastName) {
      if (lastName === 'dance') stopDance();
      lastName = want.name;
    }

    /* what the robot is doing */
    let t = { ...MOODS.relax, body: 0 };
    const section = want.name;
    if (state.dancing) {
      const beatNow = songBeat() ?? 0;
      while (beatNow >= state.next) {            // short moves last one beat, long ones two
        state.step = (state.step + 1) % DANCE.length;
        state.next += DANCE[state.step][7] > 1 ? 2 : 1;
      }
      const [pitch, roll, yaw, lift, body, antr, antl] = DANCE[state.step];
      const pulse = Math.pow(1 - (beatNow % 1), 2);     // a small bob on every kick
      t = { pitch: pitch + 3 * pulse, roll, yaw, lift: lift - 3 * pulse, body, antr, antl, glow: .35 + .65 * pulse };
    } else if (section === 'moods') {
      t = { ...MOODS[state.mood], body: 0 };
      const age = now - state.moodAt;
      if (state.mood === 'happy' && age < 3) { t.antr += 12 * Math.sin(age * 6.3); t.antl += 12 * Math.sin(age * 6.3); t.roll += 3 * Math.sin(age * 3.1); }
    } else if (section === 'eye') t = { ...MOODS.curious, body: 0 };
    else if (section === 'senses') t = { ...(now % 7 < 2.6 ? MOODS.curious : MOODS.happy), body: 0 };
    else if (section === 'ears') { t = { ...MOODS.relax, body: 0, antr: 45 + 45 * Math.sin(now * 1.7), antl: 45 + 45 * Math.sin(now * 1.7 + 2) }; }
    else if (section === 'rods') { t = { ...MOODS.relax, body: 0, pitch: 9 * Math.sin(now * 1.1), roll: 11 * Math.sin(now * .8), lift: 5 + 6 * Math.sin(now * 1.4), glow: .12 }; }
    else if (section === 'reserve') t = { ...MOODS.happy, body: 0, glow: .6 };
    else if (section === 'hero' || section === 'finish') {
      if (now - state.lastMove < 4) { t.yaw = state.px * 18; t.pitch = state.py * 11; t.body = state.px * 9; t.roll = -4 - state.px * 5; t.lift = 4; t.antr = 30; t.antl = 8; }
      else if (now % 9 > 6.5) t = { ...MOODS.curious, body: 8 };
      if (section === 'finish') { t.body += calm ? 0 : Math.sin(now * .5) * 30; t.glow = .8; }
    }
    if (!calm && !state.dancing) { t.lift += 1.4 * Math.sin(now * 1.6); t.antr += 2 * Math.sin(now * 1.6); t.antl += 2 * Math.sin(now * 1.6); }
    const e = 1 - Math.exp(-dt * (state.dancing ? 12 : 5));
    for (const key in cur) cur[key] = lerp(cur[key], t[key] ?? 0, calm ? 1 : e);
    if (grab === null) { state.dragV *= Math.exp(-dt * 4); state.drag += state.dragV * dt * 8; state.drag *= Math.exp(-dt * .9); }
    robot.pose({ ...cur, body: cur.body + (section === 'inside' ? 0 : state.drag) }, shot.ex);
    materials.iris.emissiveIntensity = .7 + .5 * cur.glow;

    /* camera */
    const narrow = mobile ? clamp(1.05 / camera.aspect, 1, 2.1) : clamp(1.5 / camera.aspect, 1, 1.5);
    let d = shot.d * narrow * (mobile ? shot.md : 1);
    const az = THREE.MathUtils.degToRad(shot.az + (section === 'inside' ? state.drag : 0)), el = THREE.MathUtils.degToRad(shot.el);
    camera.position.set(d * Math.sin(az) * Math.cos(el), shot.y + d * Math.sin(el), d * Math.cos(az) * Math.cos(el));
    camera.lookAt(0, shot.y, 0);
    const offX = mobile ? 0 : shot.x * W, offY = mobile ? H * shot.my : shot.s * H;
    camera.setViewOffset(W, H, -offX, offY, W, H);
    camera.updateProjectionMatrix();
    floor.visible = shot.ex < .5;

    // if frames run slow, draw fewer pixels
    slow = slow * .95 + (dt > .024 ? .05 : 0);
    if (slow > .5 && ratio > 1) { ratio = Math.max(1, ratio - .25); renderer.setPixelRatio(ratio); renderer.setSize(W, H, false); slow = 0; }

    if ($('.solid').getBoundingClientRect().top > 0) renderer.render(scene, camera);

    const show = shot.ex > .85 && !mobile;
    for (const tag of labels) {
      v.set(...anchors[tag.dataset.at]).project(camera);
      tag.style.opacity = show ? 1 : 0;
      tag.style.transform = `translate(${(v.x + 1) / 2 * W + Number(tag.dataset.dx || 130)}px, ${(1 - v.y) / 2 * H}px)`;
    }
  }
  renderer.setAnimationLoop(frame);
  window.kiran = { frame, renderer, scene, camera, ready: true };
}
const word = $('.word');
const fade = () => word.style.opacity = .045 * Math.max(0, 1 - scrollY / (innerHeight * .6));
addEventListener('scroll', fade, { passive: true }); fade();
