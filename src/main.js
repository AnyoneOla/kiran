import * as THREE from 'three';
import { buildKiran, makeStudio, NEUTRAL, savedFinish, saveFinish } from './kiran.js';
import { initDesk } from './desk.js';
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
const pick = savedFinish();
const summary = () => `${pick.shell} shell, ${pick.accent} strip, ${pick.eye} eye, ${pick.rim} rim`;
let paint = () => {};
const showPick = () => {
  $$('.swatches button').forEach(b => b.setAttribute('aria-pressed', pick[b.parentElement.dataset.kind] === b.dataset.name));
  $$('[data-pick]').forEach(e => e.textContent = summary());
};
$$('.swatches button').forEach(b => {
  b.style.setProperty('--c', b.dataset.color);
  b.onclick = () => {
    const k = b.parentElement.dataset.kind;
    pick[k] = b.dataset.name; saveFinish(pick); paint(k, b.dataset.name); showPick();
    dispatchEvent(new CustomEvent('kiran-finish', { detail: [k, b.dataset.name] }));
  };
});
showPick();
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
let studio = null;
try { studio = makeStudio(canvas); } catch { document.documentElement.classList.add('no3d'); }
if (studio) { start(); initDesk(); }
else document.getElementById('desk').hidden = true;

function start() {
  const { scene, camera, floor, renderer } = studio;
  const robot = buildKiran(); scene.add(robot.root);
  paint = robot.finish;

  /* one shot per section: angle, what to frame (height y, h tall, w wide) and how far pulled apart */
  const WHOLE = { y: 2.65, h: 6.0, w: 4.0, ex: 0 };
  const SHOTS = {
    hero:    { ...WHOLE, az: -18, el: 8 },
    eye:     { az: 8,   el: 3,  y: 3.45, h: 4.2, w: 4.1, ex: 0 },
    senses:  { ...WHOLE, az: 16,  el: 6 },
    rods:    { ...WHOLE, az: -36, el: 16 },
    ears:    { ...WHOLE, az: 24,  el: 6, y: 3.0, h: 5.8 },
    moods:   { ...WHOLE, az: 0,   el: 7, h: 6.2, w: 4.6 },
    dance:   { ...WHOLE, az: 0,   el: 10, h: 6.3, w: 4.8 },
    inside:  { az: -34, el: 12, y: 6.9, h: 16.2, w: 4.6, ex: 1 },
    build:   { az: -30, el: 14, y: 4.3, h: 9.8, w: 4.2, ex: .4 },
    finish:  { ...WHOLE, az: 20,  el: 9 },
    reserve: { ...WHOLE, az: 0,   el: 6 },
  };
  const sections = $$('[data-shot]').map(el => ({ el, name: el.dataset.shot, copy: [...el.querySelectorAll('.copy')] }));
  const header = $('header');

  /* the free part of the screen for a section, measured from its own text blocks */
  function room(sec) {
    const W = innerWidth, H = innerHeight, top = header.getBoundingClientRect().bottom + 6;
    if (sec.name === 'moods') {
      const [head, chips] = sec.copy;
      const t = head.offsetTop + head.offsetHeight + 4, b = Math.max(t + 150, H - chips.offsetHeight - 40);
      return { cx: W / 2, cy: (t + b) / 2, rw: W * .94, rh: b - t };
    }
    const c = sec.copy[0].getBoundingClientRect();
    if (c.width > W * .68) {                                  // stacked: robot above the card
      const b = H - c.height - (W < 860 ? 24 : 40);
      return { cx: W / 2, cy: (top + b) / 2, rw: W * .94, rh: b - top };
    }
    const left = c.left + c.width / 2 < W / 2;                // side by side
    const l = left ? c.right + 10 : 10, r = left ? W - 10 : c.left - 10;
    return { cx: (l + r) / 2, cy: (top + H) / 2, rw: r - l, rh: (H - top) * .9 };
  }

  function shotNow() {
    const mid = innerHeight / 2;
    const c = sections.map(s => { const r = s.el.getBoundingClientRect(); return r.top + r.height / 2; });
    let i = 0; while (i < c.length - 1 && c[i + 1] < mid) i++;
    const j = Math.min(i + 1, c.length - 1), a = sections[i], b = sections[j];
    let t = i === j ? 0 : clamp((mid - c[i]) / (c[j] - c[i]), 0, 1);
    t = smooth(clamp((t - .18) / .64, 0, 1));                 // hold, then glide to the next
    const A = { ...SHOTS[a.name], ...room(a) }, B = { ...SHOTS[b.name], ...room(b) }, o = {};
    for (const k in A) o[k] = lerp(A[k], B[k], t);
    o.name = t < .5 ? a.name : b.name;
    return o;
  }

  const cur = { ...NEUTRAL, glow: .6 };
  let shot = null, lastName = '', last = performance.now() / 1000, grab = null;
  addEventListener('pointermove', e => {
    state.px = e.clientX / innerWidth * 2 - 1; state.py = e.clientY / innerHeight * 2 - 1; state.lastMove = performance.now() / 1000;
    if (grab !== null) { state.dragV = (e.clientX - grab) * .35; state.drag += state.dragV; grab = e.clientX; }
  }, { passive: true });
  addEventListener('pointerdown', e => { if (!e.target.closest('button,a,summary,.copy,header,.solid')) grab = e.clientX; });
  addEventListener('pointerup', () => grab = null);
  addEventListener('pointercancel', () => grab = null);

  const labels = $$('.tag');
  const anchors = { head: [0, 12.7, 0], platform: [0, 9.5, 0], drive: [0, 2.9, 0], body: [0, 5.7, 0], base: [0, .2, 0] };
  const v = new THREE.Vector3(), level = { right: [1, 1, 1], left: [1, 1, 1] };

  function frame(ms) {
    const now = ms / 1000, dt = clamp(now - last, 0, .05); last = now;
    const want = shotNow();
    if (!shot || calm) shot = want;
    const k = 1 - Math.exp(-dt * 7);
    for (const key in want) if (key !== 'name') shot[key] = lerp(shot[key], want[key], k);
    shot.name = want.name;
    if (want.name !== lastName) { if (lastName === 'dance') stopDance(); lastName = want.name; }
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
    const spin = section === 'inside' ? 0 : state.drag;
    robot.pose({ ...cur, body: cur.body + spin }, shot.ex);
    const g = .45 + .55 * cur.glow;
    level.right.fill(g); level.left.fill(g);
    robot.lights(level, g, shot.ex);
    studio.size();
    studio.frame({ ...shot, az: shot.az + (section === 'inside' ? state.drag : 0) });
    floor.visible = shot.ex < .5;
    if ($('.solid').getBoundingClientRect().top > 0) studio.render(dt);
    if (document.body.classList.contains('loading')) document.body.classList.remove('loading');

    const show = shot.ex > .85 && studio.W >= 860;
    for (const tag of labels) {
      v.set(...anchors[tag.dataset.at]).project(camera);
      tag.style.opacity = show ? 1 : 0;
      const x = (v.x + 1) / 2 * studio.W + Math.min(Number(tag.dataset.dx || 130), studio.W * .09);
      tag.style.transform = `translate(${x}px, ${(1 - v.y) / 2 * studio.H}px)`;
    }
  }
  renderer.setAnimationLoop(frame);
  window.kiran = { frame, renderer, scene, camera, ready: true };
}
const word = $('.word');
const fade = () => word.style.opacity = .045 * Math.max(0, 1 - scrollY / (innerHeight * .6));
addEventListener('scroll', fade, { passive: true }); fade();
