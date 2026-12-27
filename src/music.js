// "Desk Disco": an original loop written for this site and synthesised in the browser.
// No samples and no recordings. 118 bpm, 16 bars: 8 of groove, then 8 with the hook.
export const BPM = 118, BEAT = 60 / BPM, STEP = BEAT / 4, STEPS = 16 * 16;
const hz = m => 440 * Math.pow(2, (m - 69) / 12);
// C - G - Am - F
const CHORDS = [[60,64,67], [59,62,67], [60,64,69], [60,65,69]];
const ROOTS = [36, 43, 45, 41];
// hook: [16th-note position in a 2-bar phrase, midi note, length in 16ths]
const HOOK = [
  [[0,76,2],[3,79,2],[6,81,2],[8,79,3],[12,76,2],[14,74,2],[16,74,3],[20,71,2],[22,74,2],[24,79,4]],
  [[0,81,2],[3,84,2],[6,81,2],[8,79,3],[12,76,2],[14,79,2],[16,81,3],[20,79,2],[22,77,2],[24,76,2],[26,74,2],[28,72,4]],
];

export function makeBand(ctx, out) {
  const bus = ctx.createDynamicsCompressor();
  bus.threshold.value = -14; bus.ratio.value = 4; bus.attack.value = .004; bus.release.value = .16;
  bus.connect(out);
  const pump = ctx.createGain(); pump.connect(bus);            // ducks under each kick
  const noise = ctx.createBuffer(1, ctx.sampleRate / 2, ctx.sampleRate);
  let seed = 1; const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) { seed = (seed * 16807) % 2147483647; d[i] = seed / 1073741823 - 1; }

  const env = (g, t, level, len, attack = .004) => {
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + attack);
    g.gain.exponentialRampToValueAtTime(.0008, t + len);
  };
  function note(t, midi, len, { type = 'sawtooth', level = .1, cutoff = 3000, detune = 0, to = pump, attack } = {}) {
    const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = type; o.frequency.value = hz(midi); o.detune.value = detune;
    f.type = 'lowpass'; f.frequency.setValueAtTime(cutoff, t); f.frequency.exponentialRampToValueAtTime(cutoff * .35, t + len);
    env(g, t, level, len, attack); o.connect(f).connect(g).connect(to); o.start(t); o.stop(t + len + .02);
  }
  function hit(t, level, len, type, freq) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise; f.type = type; f.frequency.value = freq;
    env(g, t, level, len, .001); s.connect(f).connect(g).connect(bus); s.start(t); s.stop(t + len + .02);
  }
  function kick(t) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(46, t + .11);
    env(g, t, .62, .26, .002); o.connect(g).connect(bus); o.start(t); o.stop(t + .3);
    pump.gain.setValueAtTime(.35, t); pump.gain.linearRampToValueAtTime(1, t + .22);
  }

  return function play(step, t) {
    const s = step % STEPS, bar = s >> 4, i = s % 16, chord = bar % 4, chorus = bar >= 8;
    if (i % 4 === 0) kick(t);
    if (i === 4 || i === 12) { hit(t, .26, .17, 'bandpass', 1900); hit(t + .011, .18, .12, 'bandpass', 1300); }   // clap
    if (i % 4 === 2) hit(t, .13, .09, 'highpass', 7800);                                                          // open hat
    else if (i % 2 === 1) hit(t, .045, .035, 'highpass', 9500);
    if (i % 2 === 0) {                                                                                            // bouncing bass
      const n = ROOTS[chord] + (i % 4 === 2 ? 12 : 0);
      note(t, n, STEP * 1.7, { type: 'square', level: .13, cutoff: 900 });
      note(t, n - 12 < 28 ? n : n - 12, STEP * 1.7, { type: 'sine', level: .18, cutoff: 600 });
    }
    if (i === 0 || i === 3 || i === 6 || i === 10)                                                                // chord stabs
      for (const m of CHORDS[chord]) for (const c of [-7, 7]) note(t, m, STEP * 2.2, { level: .028, cutoff: 3200, detune: c });
    if (chorus) {
      const phrase = HOOK[((bar - 8) >> 1) % 2], pos = ((bar % 2) * 16) + i;
      for (const [at, m, len] of phrase) if (at === pos) {
        note(t, m, STEP * len * 1.15, { type: 'square', level: .06, cutoff: 5200, to: bus });
        note(t, m + 12, STEP * len, { type: 'triangle', level: .035, cutoff: 8000, to: bus });
        note(t + STEP * 3, m, STEP * len * .8, { type: 'square', level: .016, cutoff: 2500, to: bus });             // echo
      }
    } else if (bar % 4 === 3 && i >= 12) hit(t, .08 + (i - 12) * .03, .08, 'bandpass', 2400);                     // fill
    if (i % 2 === 0 && !chorus && bar >= 4) note(t, CHORDS[chord][(i / 2) % 3] + 12, STEP * 1.2, { type: 'triangle', level: .05, cutoff: 6000 });
  };
}
