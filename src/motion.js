// Pose numbers come from the robot's own "Try it" program.
import { makeBand, STEP, BEAT } from './music.js';
export const MOODS = {
  relax:     { pitch: 3, roll: -4, yaw: 0, lift: 0, antr: 14, antl: 26, glow: .12 },
  curious:   { pitch: -6.5, roll: -19.6, yaw: -8, lift: 9, antr: 80, antl: -4, glow: .7 },
  confused:  { pitch: 4, roll: 18, yaw: 10, lift: 3, antr: 62, antl: -22, glow: .25 },
  happy:     { pitch: -10, roll: 6, yaw: 0, lift: 13, antr: 42, antl: 42, glow: 1 },
  sad:       { pitch: 16.2, roll: -3.8, yaw: 0, lift: -3, antr: 120, antl: 120, glow: .12 },
  surprised: { pitch: -14, roll: 0, yaw: 0, lift: 18, antr: 0, antl: 0, glow: 1 },
  sleepy:    { pitch: 10.9, roll: 9, yaw: 0, lift: -4, antr: 100, antl: 72, glow: .12 },
  proud:     { pitch: -20, roll: 0, yaw: -9, lift: 7, antr: 20, antl: 20, glow: .7 },
};
// [pitch, roll, yaw, lift, body, antr, antl, seconds]
export const DANCE = [
  [-6,0,0,10,0,0,0,1.2],[7,10,0,-4,0,50,0,.6],[-7,-10,0,11,0,0,50,.6],[7,10,0,-4,0,50,0,.6],[-7,-10,0,11,0,0,50,.6],
  [-4,-12,-12,8,38,70,30,1.2],[-4,12,12,2,-38,30,70,1.2],[-4,-12,-12,8,38,70,30,1.2],[-4,12,12,2,-38,30,70,1.2],
  [11,0,0,5,0,20,50,1.2],[0,11,0,5,0,50,20,.6],[-11,0,0,5,0,20,50,.6],[0,-11,0,5,0,50,20,.6],[11,0,0,5,0,20,50,.6],
  [-8,8,8,10,45,0,80,1.2],[-8,-8,-8,10,-45,80,0,1.2],[-14,0,0,13,0,-10,-10,1.2],[-12,0,0,13,0,-10,-10,.6],[3,-4,0,0,0,14,26,1.2],
];
const BEEPS = {
  relax: [[520,.2]], curious: [[660,.08],[990,.2]], confused: [[440,.2],[415,.2]], happy: [[620,.08],[830,.08],[740,.1]],
  sad: [[440,.18],[330,.35]], surprised: [[500,.06],[1200,.18]], sleepy: [[300,.4]], proud: [[523,.12],[659,.12],[784,.3]],
};
let ctx = null, master = null, on = false, song = null;
function open() {
  if (ctx) return;
  ctx = new AudioContext(); master = ctx.createGain(); master.gain.value = on ? 1 : 0; master.connect(ctx.destination);
}
export function setSound(v) {
  on = v; if (v) { open(); ctx.resume(); }
  if (master) master.gain.setTargetAtTime(v ? 1 : 0, ctx.currentTime, .02);
}
export const soundOn = () => on;
export function beep(name) {
  if (!on) return; let at = ctx.currentTime;
  for (const [f, len] of BEEPS[name] || []) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = f; g.gain.setValueAtTime(.1, at); g.gain.exponentialRampToValueAtTime(.001, at + len);
    o.connect(g).connect(master); o.start(at); o.stop(at + len); at += len;
  }
}

/* The song runs on the audio clock, and the dance reads its position, so moves land on the beat. */
export function startSong() {
  open(); ctx.resume(); stopSong();
  const gain = ctx.createGain(); gain.connect(master);
  const play = makeBand(ctx, gain), t0 = ctx.currentTime + .08;
  let step = 0;
  const fill = () => {
    if (ctx.currentTime > t0 + step * STEP + .1) step = Math.ceil((ctx.currentTime - t0) / STEP);  // tab was asleep
    while (t0 + step * STEP < ctx.currentTime + .25) { play(step, t0 + step * STEP); step++; }
  };
  fill();
  song = { gain, t0, timer: setInterval(fill, 60) };
}
export function stopSong() {
  if (!song) return;
  clearInterval(song.timer);
  const g = song.gain; g.gain.setTargetAtTime(0, ctx.currentTime, .04); setTimeout(() => g.disconnect(), 700);
  song = null;
}
export const songBeat = () => song ? Math.max(0, (ctx.currentTime - song.t0) / BEAT) : null;
