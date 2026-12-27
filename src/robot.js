// Kiran: the approved CAD model, rigged for the web.
import * as THREE from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import data from './model.json';

const bytes = Uint8Array.from(atob(data.bin), c => c.charCodeAt(0)).buffer;
const MM = 1 / data.scale;                       // model units per millimetre
const C = new THREE.Vector3(1924, 1900, 0);      // turning axis on the desk
const HEAD = new THREE.Vector3(1924, 1896, 3540);// centre the head tilts about
const rad = THREE.MathUtils.degToRad;

const geos = data.parts.map(p => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(new Int16Array(bytes, p.p[0], p.p[1])), 3));
  g.setIndex(new THREE.BufferAttribute(new Uint16Array(bytes, p.c[0], p.c[1]), 1));
  return toCreasedNormals(g, rad(38));
});
// The lens details are tiny in the CAD preview mesh, so redraw them as smooth domes.
for (const i of [36, 42, 44]) {
  geos[i].computeBoundingBox();
  const size = geos[i].boundingBox.getSize(new THREE.Vector3()), mid = geos[i].boundingBox.getCenter(new THREE.Vector3());
  geos[i] = new THREE.SphereGeometry(.5, 48, 24).scale(size.x, size.y, size.z).translate(mid.x, mid.y, mid.z);
}

export const materials = {
  shell: new THREE.MeshPhysicalMaterial({ color: '#efebe4', roughness: .42, clearcoat: .35, clearcoatRoughness: .45 }),
  dark:  new THREE.MeshPhysicalMaterial({ color: '#272b31', roughness: .48, clearcoat: .25 }),
  accent:new THREE.MeshPhysicalMaterial({ color: '#e9a13b', roughness: .35, emissive: '#e9a13b', emissiveIntensity: .25 }),
  glass: new THREE.MeshPhysicalMaterial({ color: '#07090c', roughness: .06, clearcoat: 1, clearcoatRoughness: .04 }),
  iris:  new THREE.MeshPhysicalMaterial({ color: '#2f6b86', roughness: .15, emissive: '#47b7e8', emissiveIntensity: .7 }),
  rim:   new THREE.MeshStandardMaterial({ color: '#d9d6d0', roughness: .5, emissive: '#e9a13b', emissiveIntensity: 1.3 }),
  eye:   new THREE.MeshPhysicalMaterial({ color: '#2a2f36', roughness: .3, emissive: '#e9a13b', emissiveIntensity: .8 }),
  lip:   new THREE.MeshBasicMaterial({ color: '#ffbf5a', toneMapped: false }),
  spark: new THREE.MeshBasicMaterial({ color: '#ffffff' }),
  glow:  new THREE.MeshBasicMaterial({ color: '#ffbf5a', transparent: true, opacity: 0 }),
};
const cache = {};
function matFor(part, color) {
  if (part === 36) return materials.iris;
  if (part === 12) return materials.glass;
  if (part === 44) return materials.spark;
  if (part === 4) return materials.rim;       // white band with 12 LEDs behind it
  if (part === 20) return materials.eye;      // ring around the lens
  if (color === '#f3f1ec') return materials.shell;
  if (color === '#e9a13b') return materials.accent;
  if (color === '#2f343a') return materials.dark;
  return cache[color] ||= new THREE.MeshPhysicalMaterial({ color, roughness: .5, metalness: color === '#c9d0d4' ? .5 : 0 });
}

const HEADPARTS = new Set([2, 9, 12, 20, 29, 36, 42, 44, 45, 46]);
const BASE = new Set([3, 6, 14, 34, 35, 39, 43]);
const SHELL = new Set([0, 1, 4, 5]);

export function buildRobot() {
  const root = new THREE.Group();           // model space: z up, face towards -y
  const base = new THREE.Group(), turn = new THREE.Group(), head = new THREE.Group();
  const antR = new THREE.Group(), antL = new THREE.Group();
  root.add(base, turn);
  head.matrixAutoUpdate = false; turn.add(head);
  antR.matrixAutoUpdate = antL.matrixAutoUpdate = false; head.add(antR, antL);
  const explodable = [], rods = [];

  function add(parent, i, m, color, lift, forward = 0) {
    const mesh = new THREE.Mesh(geos[i], matFor(i, color));
    mesh.matrixAutoUpdate = false;
    const holder = new THREE.Group();       // carries the exploded-view offset
    mesh.matrix.fromArray(m);
    holder.add(mesh); parent.add(holder);
    explodable.push({ holder, lift, forward });
    return { mesh, holder };
  }

  data.parts.forEach((p, i) => p.copies.forEach((c, k) => {
    const z = c.m[14];
    if (i === 11) {                          // the six printed rods
      const r = add(turn, i, c.m, c.color, 6600);
      const pos = geos[i].getAttribute('position'), v = new THREE.Vector3();
      let lo = 1e9, hi = -1e9;
      for (let n = 0; n < pos.count; n++) { const q = pos.getZ(n); lo = Math.min(lo, q); hi = Math.max(hi, q); }
      const end = (t) => {
        const s = new THREE.Vector3(); let n0 = 0;
        for (let n = 0; n < pos.count; n++) if (Math.abs(pos.getZ(n) - t) < 90) { s.add(v.fromBufferAttribute(pos, n)); n0++; }
        return s.divideScalar(n0).applyMatrix4(r.mesh.matrix);
      };
      let a = end(lo), b = end(hi);
      if (a.z > b.z) [a, b] = [b, a];
      rods.push({ mesh: r.mesh, rest: r.mesh.matrix.clone(), a, b });
      return;
    }
    if (i === 16) return add(k === 0 ? antR : antL, i, c.m, c.color, 9200);
    if (i === 32) return add(antR, i, c.m, c.color, 9200);
    if (i === 33) return add(antL, i, c.m, c.color, 9200);
    if (i === 40) return z > 2000 ? add(head, i, c.m, c.color, 7200) : add(turn, i, c.m, c.color, 1700);
    if (HEADPARTS.has(i)) {
      const face = { 12: -700, 20: -1050, 36: -1400, 42: -1200, 44: -1650 }[i] || 0;
      const lift = [9, 29, 45, 46].includes(i) ? 7200 : 9200;
      return add(head, i, c.m, c.color, lift, face);
    }
    if (BASE.has(i)) return add(base, i, c.m, c.color, i === 43 || i === 6 ? -700 : 0);
    if (SHELL.has(i)) return add(turn, i, c.m, c.color, 4200);
    const servo = i === 17 || i === 23 || i === 41;
    add(turn, i, c.m, c.color, servo ? 1700 : i === 7 || i === 8 ? 600 : 1200);
  }));

  // Amber light strips that shine through the shell (six short arcs, three per side).
  const strips = [];
  const shellMesh = new THREE.Mesh(geos[2], new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  shellMesh.matrixAutoUpdate = false; shellMesh.matrixWorld.fromArray(data.parts[2].copies[0].m);
  const ray = new THREE.Raycaster(), forward = new THREE.Vector3(0, 1, 0);
  const onSurface = v => {                  // drop each point onto the face of the shell
    ray.set(new THREE.Vector3(v.x, v.y - 3000, v.z), forward);
    const hit = ray.intersectObject(shellMesh)[0];
    return hit ? hit.point.add(new THREE.Vector3(0, -1.2 * MM, 0)) : v;
  };
  for (const side of [-1, 1]) {
    const pts = [[46.9,-74.4,-27],[50.5,-74.7,-19.5],[52.7,-75.8,-12],[53.9,-79.1,2],[53.7,-80.6,9],[50.5,-82.8,23.5],[46.9,-83.1,31]]
      .map(([x,y,z]) => onSurface(new THREE.Vector3(HEAD.x + side*x*MM, HEAD.y + y*MM, HEAD.z + z*MM)));
    const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 1.5*MM, 8), materials.glow);
    const h = new THREE.Group(); h.add(tube); head.add(h); strips.push(tube);
    explodable.push({ holder: h, lift: 9200, forward: 0 });
  }

  // the glowing line just inside the rim, traced from the lip of the body shell
  {
    const shellCopy = data.parts[0].copies[0], m = new THREE.Matrix4().fromArray(shellCopy.m);
    const pos = geos[0].getAttribute('position'), v = new THREE.Vector3(), N = 72, bins = Array.from({ length: N }, () => []);
    for (let n = 0; n < pos.count; n++) {
      v.fromBufferAttribute(pos, n).applyMatrix4(m);
      const a = Math.atan2(v.y - C.y, v.x - C.x), k = Math.floor((a + Math.PI) / (2 * Math.PI) * N) % N;
      bins[k].push([Math.hypot(v.x - C.x, v.y - C.y), v.z]);
    }
    const lip = bins.map(b => {                 // inner edge of the highest part of the wall
      if (!b.length) return null;
      const zt = Math.max(...b.map(p => p[1])), near = b.filter(p => p[1] > zt - 90);
      return [Math.min(...near.map(p => p[0])), zt];
    });
    const pts = [];
    lip.forEach((p, k) => {
      if (!p) return;
      const around = [-2, -1, 0, 1, 2].map(j => lip[(k + j + N) % N]).filter(Boolean);
      const r = around.reduce((s, q) => s + q[0], 0) / around.length - 1.2 * MM;
      const z = around.reduce((s, q) => s + q[1], 0) / around.length - 2 * MM;
      const a = (k + .5) / N * 2 * Math.PI - Math.PI;
      pts.push(new THREE.Vector3(C.x + r * Math.cos(a), C.y + r * Math.sin(a), z));
    });
    const ring = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 200, 2 * MM, 8, true), materials.lip);
    const holder = new THREE.Group(); holder.add(ring); turn.add(holder);
    explodable.push({ holder, lift: 4200, forward: 0 });
  }

  // soft spill from the rim LEDs onto the rods and the underside of the head
  const inner = new THREE.PointLight('#e9a13b', 1.5, 2.6, 1.5);
  inner.position.set(C.x, C.y, 2900); turn.add(inner);

  const hingeR = new THREE.Vector3(1060, 3290, 4130), hingeL = new THREE.Vector3(2700, 3290, 4240);
  const M = new THREE.Matrix4(), T = new THREE.Matrix4(), q = new THREE.Quaternion();
  const d0 = new THREE.Vector3(), d1 = new THREE.Vector3(), top = new THREE.Vector3();
  const Ry = new THREE.Matrix4(), Rx = new THREE.Matrix4(), R = new THREE.Matrix4();
  const euler = (p, r, y, m = new THREE.Matrix4()) => m.makeRotationZ(rad(y))
    .multiply(Ry.makeRotationY(rad(r))).multiply(Rx.makeRotationX(rad(p)));
  const restInv = euler(3, -4, 0).invert();    // the CAD file is saved at pitch 3, roll -4

  function antenna(group, hinge, angle) {
    group.matrix.makeTranslation(hinge).multiply(M.makeRotationY(rad(angle))).multiply(T.makeTranslation(-hinge.x, -hinge.y, -hinge.z));
  }

  function pose(s, explode = 0) {
    euler(s.pitch, s.roll, s.yaw, R).multiply(restInv);
    head.matrix.makeTranslation(HEAD.x, HEAD.y, HEAD.z + s.lift * MM).multiply(R)
      .multiply(T.makeTranslation(-HEAD.x, -HEAD.y, -HEAD.z));
    antenna(antR, hingeR, -(s.antr - 14));
    antenna(antL, hingeL, (s.antl - 26));
    turn.matrix.makeTranslation(C).multiply(M.makeRotationZ(rad(s.body))).multiply(T.makeTranslation(-C.x, -C.y, 0));
    turn.matrixAutoUpdate = false; turn.matrixWorldNeedsUpdate = true; head.matrixWorldNeedsUpdate = true;
    antR.matrixWorldNeedsUpdate = antL.matrixWorldNeedsUpdate = true;

    for (const r of rods) {                   // rods stay joined to the head
      top.copy(r.b).applyMatrix4(head.matrix);
      d0.subVectors(r.b, r.a); d1.subVectors(top, r.a);
      const stretch = d1.length() / d0.length();
      q.setFromUnitVectors(d0.normalize(), d1.normalize());
      r.mesh.matrix.makeTranslation(r.a).multiply(M.makeRotationFromQuaternion(q)).multiply(M.makeScale(1,1,stretch))
        .multiply(T.makeTranslation(-r.a.x, -r.a.y, -r.a.z)).multiply(r.rest);
      r.mesh.matrixWorldNeedsUpdate = true;
    }
    materials.glow.opacity = (.55 + .45 * s.glow) * (1 - explode);   // never fully off
    strips.forEach(t => t.visible = materials.glow.opacity > .01);
    inner.intensity = (.5 + s.glow) * 1.6 * (1 - explode);
    for (const e of explodable) e.holder.position.set(0, e.forward * explode, e.lift * explode);
  }

  // Stand the model up: z-up CAD space into y-up scene, centred on the desk.
  root.rotation.x = -Math.PI / 2;
  root.scale.setScalar(.001);
  root.position.set(-C.x * .001, 0, C.y * .001);
  return { root, pose, inner };
}
