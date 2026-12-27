// One Kiran for every page: the detailed design model, its movements, lights and studio lighting.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const data = window.KIRAN_MODEL;
export const clips = data.clips;
export const MM = 1 / 60.29;               // scene units per millimetre
const D = Math.PI / 180, V = a => new THREE.Vector3(...a), Z = V([0, 0, 1]);
const bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer;

export const NEUTRAL = { pitch: 3, roll: -4, yaw: 0, lift: 0, body: 0, antr: 14, antl: 26 };
export const COLOURS = {
  shell: { Chalk: '#efebe4', Clay: '#c4674a', Sage: '#8ea391', Cobalt: '#3556a8', Graphite: '#4a4e57' },
  accent: { Amber: '#e9a13b', Coral: '#ff5a48', Mint: '#3fe0a5', Sky: '#3bbcff', Violet: '#9b6bff' },
  eye: { Amber: '#e9a13b', Coral: '#ff5a48', Mint: '#3fe0a5', Sky: '#3bbcff', Violet: '#9b6bff', White: '#f4f1ff' },
  rim: { Amber: '#e9a13b', Coral: '#ff5a48', Mint: '#3fe0a5', Sky: '#3bbcff', Violet: '#9b6bff', White: '#f4f1ff' },
};
export function savedFinish() {
  const f = { shell: 'Chalk', accent: 'Amber', eye: 'Amber', rim: 'Amber' };
  try { Object.assign(f, JSON.parse(localStorage.getItem('kiran-finish') || '{}')); } catch {}
  for (const k in f) if (!COLOURS[k]?.[f[k]]) f[k] = Object.keys(COLOURS[k] || {})[0];
  return f;
}
export const saveFinish = f => { try { localStorage.setItem('kiran-finish', JSON.stringify(f)); } catch {} };

/* ---------- studio: identical renderer, lights and shadow on both pages ---------- */
export function makeStudio(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: location.hash === '#shot' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), .04).texture;
  scene.environmentIntensity = .55;
  const light = (c, i, x, y, z) => { const l = new THREE.DirectionalLight(c, i); l.position.set(x, y, z); scene.add(l); };
  light('#fff1dd', 2.0, 5, 11, 7); light('#7db8ff', 1.7, -8, 5, -6); light('#ffb45a', 1.1, 8, 3, -5);
  const c = Object.assign(document.createElement('canvas'), { width: 256, height: 256 }), g = c.getContext('2d');
  const fall = g.createRadialGradient(128, 128, 20, 128, 128, 128);
  fall.addColorStop(0, 'rgba(0,0,0,.75)'); fall.addColorStop(.55, 'rgba(0,0,0,.4)'); fall.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = fall; g.fillRect(0, 0, 256, 256);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 7.2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -.04; scene.add(floor);

  let W = 0, H = 0, ratio = Math.min(devicePixelRatio || 1, 2), slow = 0;
  renderer.setPixelRatio(ratio);
  const camera = new THREE.PerspectiveCamera(26, 1, 3, 400);
  function size() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h || (w === W && h === H)) return;   // resizing clears the canvas, so only when it really changed
    W = w; H = h; renderer.setSize(W, H, false); camera.aspect = W / H;
  }
  /* Frame `h` x `w` scene units around height `y` inside a screen rectangle. Works for any screen shape. */
  function frame({ az, el, y, h, w, cx, cy, rw, rh }) {
    size();
    const k = 2 * Math.tan(camera.fov * D / 2);
    const d = Math.max(h * H / (k * Math.max(rh, 120)), w * H / (k * Math.max(rw, 120)));
    camera.position.set(d * Math.sin(az * D) * Math.cos(el * D), y + d * Math.sin(el * D), d * Math.cos(az * D) * Math.cos(el * D));
    camera.lookAt(0, y, 0);
    camera.setViewOffset(W, H, W / 2 - cx, H / 2 - cy, W, H);
    camera.updateProjectionMatrix();
  }
  function render(dt) {
    slow = slow * .95 + (dt > .024 ? .05 : 0);      // if frames run slow, draw fewer pixels
    if (slow > .5 && ratio > 1) { ratio = Math.max(1, ratio - .25); renderer.setPixelRatio(ratio); renderer.setSize(W, H, false); slow = 0; }
    renderer.render(scene, camera);
  }
  return { renderer, scene, camera, floor, frame, render, size, get W() { return W; }, get H() { return H; } };
}

/* ---------- the robot ---------- */
export function buildKiran() {
  const geos = {};
  for (const [k, s] of Object.entries(data.shapes)) {
    const flat = new THREE.BufferGeometry();
    flat.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(new Int16Array(bytes(s.p)), v => v / 100), 3));
    flat.setIndex(new THREE.BufferAttribute(new Uint16Array(bytes(s.i)), 1));
    const g = toCreasedNormals(flat, 38 * D);       // smooth curves, crisp edges
    if (s.dn) {                                      // the insides of the speaker holes sit in shadow
      const count = g.attributes.position.count, col = new Float32Array(count * 3).fill(1);
      col.fill(.035, (count - s.dn * 3) * 3);
      g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.userData.holes = true;
    }
    geos[k] = g;
  }
  const paint = o => new THREE.MeshPhysicalMaterial(o);
  const materials = {
    shell: paint({ color: '#efebe4', roughness: .42, clearcoat: .35, clearcoatRoughness: .45 }),
    dark: paint({ color: '#272b31', roughness: .48, clearcoat: .25 }),
    accent: paint({ color: '#e9a13b', roughness: .35, emissive: '#e9a13b', emissiveIntensity: .25 }),
    glass: paint({ color: '#07090c', roughness: .06, clearcoat: 1, clearcoatRoughness: .04 }),
    iris: paint({ color: '#222b36', roughness: .06, clearcoat: 1, clearcoatRoughness: .03, emissive: '#47b7e8', emissiveIntensity: .1 }),
    ring: paint({ color: '#2a2f36', roughness: .3, emissive: '#e9a13b', emissiveIntensity: 1 }),
    rim: new THREE.MeshStandardMaterial({ color: '#d9d2c8', roughness: .5, emissive: '#e9a13b', emissiveIntensity: 1 }),
    spark: new THREE.MeshBasicMaterial({ color: '#ffffff' }),
  };
  const cache = {};
  const matFor = (name, c) =>
    name === 'rim_light' ? materials.rim : name === 'eye_glass' || name === 'camera' ? materials.glass : name === 'lens_ring' ? materials.ring :
    name === 'lens_iris' ? materials.iris : name === 'catch_light' ? materials.spark :
    c === '#f3f1ec' ? materials.shell : c === '#e9a13b' ? materials.accent : c === '#2f343a' ? materials.dark :
    cache[c] ||= paint({ color: c, roughness: .5, metalness: c === '#c9ced4' ? .5 : 0 });

  const root = new THREE.Group();                   // millimetres, z up, face towards -y
  root.rotation.x = -Math.PI / 2; root.scale.setScalar(MM);
  const turning = new THREE.Group(), head = new THREE.Group();
  head.matrixAutoUpdate = false; root.add(turning); turning.add(head);

  // how far each piece travels in the exploded view (mm up, mm forward)
  const travel = n => {
    if (/^(head_shell|camera|antenna)/.test(n) && !/servo/.test(n)) return [554, 0];
    if (n === 'eye_glass') return [554, 42]; if (n === 'lens_ring') return [554, 63];
    if (n === 'lens_iris') return [554, 84]; if (n === 'catch_light') return [554, 99];
    if (/^(platform|pivot_|ball_high_|antenna_servo)/.test(n)) return [434, 0];
    if (/^(rod_|ball_low_)/.test(n)) return [398, 0];
    if (/^(body_shell|rim_light|fold_light)/.test(n)) return [253, 0];
    if (/^(base_lid|rubber_feet|usb_inlet|xt60)/.test(n)) return [-42, 0];
    if (/^(base_shell|gear_|yaw_cap|turn_horn|main_fuse)/.test(n)) return [0, 0];
    if (n === 'slide_ring') return [36, 0];
    if (/^(arm_|horn_|servo_|turn_servo|pi_board|speaker|amplifier)/.test(n)) return [103, 0];
    return [72, 0];
  };
  const FIXED = /^(base_shell|base_lid|gear_fixed|yaw_cap|xt60_inlet|usb_inlet|rubber_feet)/;
  const HEAD = /^(pivot_|platform|head_shell|eye_glass|lens_|catch_light|camera|ball_high_|antenna(?!_servo))/;
  const movers = {}, explodable = [];
  const holderIn = (parent, name) => {
    const h = new THREE.Group(), [up, fwd] = travel(name);
    parent.add(h); explodable.push({ h, up, fwd }); return h;
  };
  for (const b of data.bodies) {
    let material = matFor(b.n, b.c);
    if (geos[b.s].userData.holes) { material = material.clone(); material.vertexColors = true; if (b.c === '#f3f1ec') cache.holes = material; }
    const m = new THREE.Mesh(geos[b.s], material);
    m.matrixAutoUpdate = false;
    const base = new THREE.Matrix4().set(...b.m); m.matrix.copy(base);
    movers[b.n] = { m, base };
    holderIn(FIXED.test(b.n) ? root : HEAD.test(b.n) ? head : turning, b.n).add(m);
  }

  /* a smooth glass dome in the middle of the lens */
  {
    const iris = movers.lens_iris.m, box = new THREE.Box3().setFromBufferAttribute(iris.geometry.attributes.position).applyMatrix4(movers.lens_iris.base);
    const size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
    const dome = new THREE.Mesh(new THREE.SphereGeometry(size.x * .3, 40, 20), materials.iris);
    dome.scale.y = .35; dome.position.copy(mid); dome.position.y -= .6;
    holderIn(head, 'lens_iris').add(dome);
  }

  /* side lights: a slim tapered inlay beside each edge of the eye window, lit in three steps */
  const eyeColour = new THREE.Color('#e9a13b'), white = new THREE.Color('#fff'), dim = new THREE.Color(), lit = new THREE.Color(), tmp = new THREE.Color();
  const eyes = {};
  for (const side of ['right', 'left']) {
    const pts = []; ['low', 'mid', 'high'].forEach((q, i) => data.eyes[side + '_' + q].forEach((p, j) => { if (!(i && j === 0)) pts.push(V(p)); }));
    const curve = new THREE.CatmullRomCurve3(pts), N = 90, R = 12;
    const g = new THREE.TubeGeometry(curve, N, 1.45, R, false), pos = g.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i <= N; i++) {
      const c = curve.getPointAt(i / N), k = Math.max(.08, Math.pow(Math.sin(Math.PI * (.03 + .94 * i / N)), .6));
      for (let j = 0; j <= R; j++) { const n = i * (R + 1) + j; v.fromBufferAttribute(pos, n).sub(c).multiplyScalar(k).add(c); pos.setXYZ(n, v.x, v.y, v.z); }
    }
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(pos.count * 3), 3));
    const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, transparent: true, opacity: .9 }));
    mesh.matrixAutoUpdate = false; mesh.matrix.copy(movers.head_shell.base);
    holderIn(head, 'head_shell').add(mesh);
    eyes[side] = { g, N, R };
  }
  function paintEyes(level) {
    dim.copy(eyeColour).lerp(white, .65);
    lit.copy(eyeColour).lerp(white, .1);
    for (const side in eyes) {
      const { g, N, R } = eyes[side], col = g.attributes.color, L = level[side];
      for (let i = 0; i <= N; i++) {
        const u = i / N * 2.999, x = Math.max(0, Math.min(2, u - .5)), a = Math.floor(x), f = x - a;
        tmp.copy(dim).lerp(lit, L[a] * (1 - f) + L[Math.min(2, a + 1)] * f);
        for (let j = 0; j <= R; j++) col.setXYZ(i * (R + 1) + j, tmp.r, tmp.g, tmp.b);
      }
      col.needsUpdate = true;
    }
  }

  // a soft glowing lip just inside the opening, traced from the body's own top edge
  const lip = new THREE.MeshBasicMaterial({ color: '#e9a13b', toneMapped: false }), lipColour = new THREE.Color('#e9a13b');
  {
    const shellGeo = movers.body_shell.m.geometry.attributes.position, m = movers.body_shell.base, v = new THREE.Vector3();
    const bins = Array.from({ length: 72 }, () => []);
    for (let i = 0; i < shellGeo.count; i++) {
      v.fromBufferAttribute(shellGeo, i).applyMatrix4(m);
      bins[Math.floor((Math.atan2(v.y, v.x) / (2 * Math.PI) + .5) * 72) % 72].push([Math.hypot(v.x, v.y), v.z]);
    }
    const pts = [];
    bins.forEach((bin, i) => {
      if (!bin.length) return;
      const top = Math.max(...bin.map(q => q[1])), r = Math.min(...bin.filter(q => q[1] > top - 2.5).map(q => q[0])) - .4;
      const a = ((i + .5) / 72 - .5) * 2 * Math.PI;
      pts.push(V([r * Math.cos(a), r * Math.sin(a), top - 2.2]));
    });
    const ring = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 216, 1.3, 8, true), lip);
    holderIn(turning, 'body_shell').add(ring);
    const floorIn = new THREE.Mesh(new THREE.CircleGeometry(79, 72), new THREE.MeshStandardMaterial({ color: '#15171b', roughness: .85 }));
    floorIn.position.z = 136;
    holderIn(turning, 'body_shell').add(floorIn);
  }

  // the light strip hidden under the rim also washes the inside of the body
  const spill = new THREE.PointLight('#e9a13b', 1.2, 2.4, 1.5);
  spill.position.set(0, 0, 150); turning.add(spill);

  /* head: R(pitch, roll, yaw) about a point 192 mm up; six arms and rods follow it */
  const C = V([0, 0, 192]);
  function headMatrix(p, r, y, lift, out = new THREE.Matrix4()) {
    const cp = Math.cos(p * D), sp = Math.sin(p * D), cr = Math.cos(r * D), sr = Math.sin(r * D), cy = Math.cos(y * D), sy = Math.sin(y * D);
    return out.set(cy * cr - sy * sp * sr, -sy * cp, cy * sr + sy * sp * cr, 0, sy * cr + cy * sp * sr, cy * cp, sy * sr - cy * sp * cr, 0, -cp * sr, sp, cp * cr, C.z + lift, 0, 0, 0, 1);
  }
  const B = data.built, builtInv = headMatrix(B.pitch, B.roll, B.yaw, 0).invert();
  const solve = M => data.legs.map(l => {
    const s = V(l.s), t = V(l.t), nx = V(l.nx), ball = V(l.up).applyMatrix4(M), d = ball.clone().sub(s);
    const dt = d.dot(t), dn = d.dot(nx), dz = d.z, AL = data.AL, RL = data.RL;
    const q = (dt * dt + dn * dn + dz * dz - (RL * RL - AL * AL)) / (2 * AL * Math.hypot(dz, dt));
    const a = Math.asin(Math.max(-1, Math.min(1, q))) - Math.atan2(dt, dz);
    const low = s.clone().addScaledVector(t, AL * Math.cos(a)); low.z += AL * Math.sin(a);
    return { a, q, s, t, low, ball };
  });
  const rest = solve(headMatrix(B.pitch, B.roll, B.yaw, 0));
  const about = (point, quat, to = point) => new THREE.Matrix4().makeTranslation(to.x, to.y, to.z)
    .multiply(new THREE.Matrix4().makeRotationFromQuaternion(quat)).multiply(new THREE.Matrix4().makeTranslation(-point.x, -point.y, -point.z));
  const move = (name, T) => { const o = movers[name]; if (o) o.m.matrix.multiplyMatrices(T, o.base); };

  function pose(state, explode = 0) {
    const p = { ...state };
    let M, legs;
    for (let i = 0; i < 10; i++) {                  // stay inside what the arms can reach
      M = headMatrix(p.pitch, p.roll, p.yaw, p.lift); legs = solve(M);
      if (legs.every(l => Math.abs(l.q) <= 1 && Math.abs(l.a) <= 53 * D)) break;
      for (const k of ['pitch', 'roll', 'yaw', 'lift']) p[k] = NEUTRAL[k] + (p[k] - NEUTRAL[k]) * .92;
    }
    turning.rotation.z = p.body * D;
    head.matrix.multiplyMatrices(M, builtInv); head.matrixWorldNeedsUpdate = true;
    legs.forEach((l, i) => {
      const r = rest[i], n = i + 1, axis = l.t.clone().cross(Z).normalize();
      const A = about(r.s, new THREE.Quaternion().setFromAxisAngle(axis, l.a - r.a));
      move('arm_' + n, A); move('horn_' + n, A);
      const q = new THREE.Quaternion().setFromUnitVectors(r.ball.clone().sub(r.low).normalize(), l.ball.clone().sub(l.low).normalize());
      const R = about(r.low, q, l.low); move('rod_' + n, R); move('ball_low_' + n, R);
    });
    for (const [name, joint, val] of [['right', 'antenna_right_swing', p.antr], ['left', 'antenna_left_swing', p.antl]]) {
      const [o, a] = data.ax[joint], S = about(V(o), new THREE.Quaternion().setFromAxisAngle(V(a).normalize(), (val - B['ant_' + name[0]]) * D));
      move('antenna_' + name, S); move('antenna_' + name + '_blade', S);
    }
    const gear = about(V(data.ax.gear_turn[0]), new THREE.Quaternion().setFromAxisAngle(Z, .5 * p.body * D));
    move('gear_turning', gear); move('turn_horn', gear);
    for (const e of explodable) e.h.position.set(0, -e.fwd * explode, e.up * explode);
  }

  /* lights: `level` is brightness of the three side-light steps on each side, `rim` 0..1 */
  function lights(level, rim, explode = 0) {
    paintEyes(level);
    materials.rim.emissiveIntensity = .15 + 1.15 * rim;
    lip.color.copy(lipColour).multiplyScalar(.3 + .7 * Math.min(1, rim));
    materials.ring.emissiveIntensity = .4 + .9 * Math.max(level.right[1], level.left[1]);
    spill.intensity = 2.2 * rim * Math.max(0, 1 - explode);
  }
  function finish(kind, name) {
    const c = COLOURS[kind][name]; if (!c) return;
    if (kind === 'shell') { materials.shell.color.set(c); cache.holes?.color.set(c); }
    if (kind === 'accent') { materials.accent.color.set(c); materials.accent.emissive.set(c); }
    if (kind === 'eye') { eyeColour.set(c); materials.ring.emissive.set(c); }
    if (kind === 'rim') { materials.rim.emissive.set(c); spill.color.set(c); lipColour.set(c); }
  }
  for (const [k, n] of Object.entries(savedFinish())) finish(k, n);
  return { root, pose, lights, finish, materials };
}
