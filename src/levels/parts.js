// Shared workshop parts for the repair levels: the same screwdriver, screws, parts bowl, parts bin, cloth and
// batteries everywhere, so every object belongs to the same bench. Parts are built once and then cloned (the
// clones share geometry and materials), which keeps memory and start-up cost flat as levels are added.
import { THREE, G } from '../kit.js';
import { V, ease } from '../engine.js';
import { sfx } from '../sfx.js';

export const L = Math.PI / 2;
export const Q = (x = 0, y = 0, z = 0) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z));
export const FONT = px => `${px}px "Lilita One", system-ui, sans-serif`;

const cache = new Map();
// build `make(E)` once, then hand out clones (meshes keep their userData flags; materials are shared)
function once(key, E, make) {
  if (!cache.has(key)) cache.set(key, make(E));
  // clone() JSON-copies userData, which would break shared references (the outline edge geometry), so copy it
  // over from the source node by node
  const src = cache.get(key), c = src.clone(true), from = [];
  src.traverse(o => from.push(o));
  let i = 0;
  c.traverse(o => { o.userData = { ...from[i++].userData }; });
  return c;
}

// where a node sits now, in the level root's space (to make a moved part's new resting spot its home)
// outline of a toothed gear in the XY plane (radius r, n teeth), for k.prism
export function gearPts(r, n) {
  const pts = [], d = Math.min(0.035, r * 0.16);
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2, s = Math.PI * 2 / n;
    for (const [k, rr] of [[0, r - d], [0.18, r], [0.5, r], [0.68, r - d]]) pts.push([Math.cos(a + k * s) * rr, Math.sin(a + k * s) * rr]);
  }
  return pts;
}

export function homeOf(ctx, o) {
  return { pos: ctx.root.worldToLocal(o.getWorldPosition(V())), quat: ctx.root.quaternion.clone().invert().multiply(o.getWorldQuaternion(new THREE.Quaternion())) };
}

// screwdriver: red fluted handle, black rubber grip, chrome shaft (its tip is the origin)
export function screwdriver(E) {
  const d = once('driver', E, E => {
    const g = new THREE.Group();
    g.add(E.mesh(k => {
      k.cyl(0.024, 0.024, 0.42, 0, 0.05, 0, 0xd5dae2, { seg: 16 });
      k.cyl(0.012, 0.024, 0.06, 0, 0, 0, 0x8d939e, { seg: 16 });
      k.cyl(0.04, 0.03, 0.05, 0, 0.44, 0, 0xc0c6cf, { seg: 20 });
    }, 0x444444, true, 'metal'));
    g.add(E.mesh(k => {
      k.rcyl(0.085, 0.42, 0, 0.47, 0, 0xd8352a, { b: 0.04 });
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; k.rbox(0.03, 0.26, 0.03, Math.cos(a) * 0.084, 0.6, Math.sin(a) * 0.084, 0xb92a21, { r: 0.012 }); }
    }, 0x6a1410, true, 'gloss'));
    g.add(E.mesh(k => { k.rcyl(0.09, 0.12, 0, 0.49, 0, 0x22242a, { b: 0.03 }); k.rcyl(0.07, 0.04, 0, 0.88, 0, 0x22242a, { b: 0.018 }); }, 0x111111, false, 'rubber'));
    return g;
  });
  d.userData.held = Q(-0.35, 0, 0.3);
  d.userData.liftExtra = 0.1;
  return d;
}

// a magnetic steel parts bowl on a rubber foot (screws drop into it)
export function dish(E) {
  return once('dish', E, E => {
    const g = new THREE.Group();
    g.add(E.mesh(k => { k.lathe([[0, 0.01], [0.27, 0.01], [0.33, 0.05], [0.35, 0.12], [0.33, 0.125], [0.31, 0.06], [0.26, 0.035], [0, 0.035]], 0, 0, 0, 0x9aa1ab, { seg: 40 }); }, 0x333333, false, 'metal'));
    g.add(E.mesh(k => { k.cyl(0.25, 0.27, 0.012, 0, 0, 0, 0x22242a, { seg: 32 }); }, 0x111111, false, 'rubber'));
    return g;
  });
}

// the orange parts bin for damaged parts
export function tray(E, w = 1.0, d = 0.8) {
  return once(`tray${w}x${d}`, E, E => E.mesh(k => {
    k.rbox(w, 0.05, d, 0, 0, 0, 0xe2702c, { r: 0.02 });
    for (const s of [-1, 1]) k.rbox(w, 0.16, 0.05, 0, 0, s * (d / 2 - 0.025), 0xec7b33, { r: 0.018 });
    for (const s of [-1, 1]) k.rbox(0.05, 0.16, d, s * (w / 2 - 0.025), 0, 0, 0xec7b33, { r: 0.018 });
  }, 0x6a2a08, false, 'plastic'));
}

// a soft pad: a sphere pressed into a rounded square, flat on top with plump rounded edges; `wave(x, z)` lifts it
function pillow(w, h, d, wave, wob = 0) {
  const g = new THREE.SphereGeometry(1, 48, 18), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), r = Math.hypot(x, z);
    const f = (1 + wob * Math.sin(a * 2 + 0.8)) / Math.pow(Math.abs(Math.cos(a)) ** 6 + Math.abs(Math.sin(a)) ** 6, 1 / 6);   // a little uneven, like real fabric
    const X = Math.cos(a) * r * f * w / 2, Z = Math.sin(a) * r * f * d / 2;
    p.setXYZ(i, X, Math.max(0.002, Math.sign(y) * Math.abs(y) ** 0.4 * h / 2 + h / 2 + wave(X, Z)), Z);   // never dips through what it lies on
  }
  g.computeVertexNormals();
  return g;
}

// a soft microfibre cleaning cloth, folded in half: plump rounded edges, a slightly uneven outline, gentle ripples,
// a rolled fold at the back, one corner of the top half turned up and a sewn-in tag poking out from the hem
const MAT_Y = 0.018;    // the cutting mat's surface: the cloth lies on it, not in it
export function cloth(E, col = 0x4fb2e6) {
  const shade = d => new THREE.Color(col).offsetHSL(0, 0, d).getHex();
  const c = once('cloth' + col, E, E => E.mesh(g => {
    g.add(pillow(0.66, 0.03, 0.62, (x, z) => 0.008 * Math.sin(x * 12 + z * 5) + 0.004 * Math.sin(z * 17 - x * 3), 0.015), col, G.mat(0, MAT_Y, 0));
    g.add(pillow(0.64, 0.03, 0.38, (x, z) => 0.008 * Math.sin(x * 10 - 0.6) * (0.5 + z) + 0.004 * Math.sin(x * 23 + 1) + 0.05 * Math.max(0, (x - 0.12) / 0.2) ** 2 * Math.max(0, (z + 0.02) / 0.2) ** 2, 0.012), shade(0.06), G.mat(0, MAT_Y + 0.026, -0.11));
    g.add(new THREE.CapsuleGeometry(0.03, 0.55, 6, 14).rotateZ(Math.PI / 2), shade(-0.03), G.mat(0, MAT_Y + 0.03, -0.285));   // the rolled fold
    g.box(0.11, 0.005, 0.08, -0.2, MAT_Y + 0.012, 0.29, 0xffffff, { ry: -0.08 });             // sewn-in tag
  }, 0x1a5a80, true, 'rubber'));
  c.userData.liftExtra = -0.25;
  return c;
}

// a Phillips screw standing in its hole: steel head with a cross recess and a threaded shank.
// `parent` is the part it holds down; it lifts `rise` out when undone.
export function screw(E, parent, x, y, z, { rise = 0.22, scale = 1, name } = {}) {
  const s = once('screw', E, E => E.mesh(k => {
    k.rcyl(0.062, 0.032, 0, 0, 0, 0xb8bec8, { b: 0.016 });
    k.box(0.085, 0.012, 0.018, 0, 0.026, 0, 0x50555e);
    k.box(0.018, 0.012, 0.085, 0, 0.026, 0, 0x50555e);
    k.cyl(0.022, 0.022, 0.2, 0, -0.2, 0, 0xa9afb9, { seg: 12 });
    for (let i = 0; i < 6; i++) k.cyl(0.028, 0.028, 0.008, 0, -0.18 + i * 0.03, 0, 0x9aa0aa, { seg: 12 });
  }, 0x444444, false, 'metal'));
  s.scale.setScalar(scale);
  s.position.set(x, y, z);
  s.userData = { ...s.userData, head: 0.04 * scale, inPos: V(x, y, z), outPos: V(x, y + rise, z), parent0: parent };
  if (name) s.name = name;
  parent.add(s);
  return s;
}

// an AA cell lying along x, centred on its origin and resting on y = 0 (old: dull and corroded)
export function battery(E, old = false) {
  const b = once(old ? 'aaOld' : 'aa', E, E => {
    const g = new THREE.Group();
    g.add(E.mesh(k => {
      k.rcyl(0.07, 0.38, -0.26, 0.07, 0, old ? 0x8f8a7c : 0x1f2024, { rz: -L, b: 0.012 });
      k.rcyl(0.07, 0.12, 0.12, 0.07, 0, old ? 0x9a7a52 : 0xd9822f, { rz: -L, b: 0.012 });
    }, 0x111111, true, 'gloss'));
    g.add(E.mesh(k => {
      k.cyl(0.028, 0.028, 0.04, 0.24, 0.07, 0, old ? 0x9a9488 : 0xd7dce8, { rz: -L });
      k.cyl(0.05, 0.05, 0.01, -0.265, 0.07, 0, old ? 0x9a9488 : 0xc9ced6, { rz: -L });
    }, 0x333333, false, 'metal'));
    if (old) g.add(E.mesh(k => { for (const [x, z, r] of [[-0.16, 0.04, 0.028], [0.0, -0.035, 0.027], [0.17, 0.03, 0.024]]) { const y = Math.sqrt(0.07 ** 2 - z * z); k.sph(r, x, 0.07 + y - r * 0.2, z, 0xd8e6b8, { s: [1, 0.45, 1], rx: Math.atan2(z, y) }); } }, 0x5a6a40, false, 'rubber'));   // dried leak, sitting on the barrel's curve
    return g;
  });
  b.userData.kind = old ? 'old' : 'battery';
  return b;
}

// add tool / spare-part nodes to the level root; `loose` names the ones the player picks up
export function addTools(ctx, parts, loose) {
  for (const [k, o] of Object.entries(parts)) { o.name = k; ctx.nodes[k] = o; ctx.root.add(o); }
  for (const k of loose) ctx.loose.add(k);
  return Object.keys(parts);
}

// clear tools away off the mat (when a level moves on to its second object)
export function clearTools(ctx, E, names) {
  for (const k of names) {
    const o = ctx.nodes[k]; if (!o) continue;
    ctx.loose.delete(k); delete ctx.home[k]; o.userData.frameBox = null;
    E.move(o, { pos: o.position.clone().add(V(o.position.x < 0.3 ? -7 : 7, 0, 0)), dur: 0.5, ez: ease.in }).then(() => { o.visible = false; });
  }
}

// a part of the object becomes a loose part with its current spot as home (after it was opened / pulled off)
export function loosen(ctx, name) { ctx.loose.add(name); ctx.home[name] = homeOf(ctx, ctx.nodes[name]); }

// floating music notes rising from a point (the reward for anything that plays)
export function notes(E, at, n = 5, col = 0xffffff) {
  const mat = new THREE.MeshBasicMaterial({ color: col, transparent: true, depthWrite: false });
  const geo = new THREE.Group();
  for (let i = 0; i < n; i++) {
    const g = new THREE.Group();
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8).scale(1.3, 1, 1), mat);
    const stem = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.22, 0.02).translate(0.07, 0.11, 0), mat);
    g.add(head, stem);
    g.position.copy(at);
    g.userData.fx = true;
    E.scene.add(g);
    geo.add(g);
    const dx = (Math.random() - 0.5) * 1.2, delay = i * 0.22;
    E.wait(delay).then(() => E.tween(1.6, t => {
      g.position.set(at.x + dx * t + Math.sin(t * 6 + i) * 0.1, at.y + 0.3 + t * 1.4, at.z - t * 0.4);
      g.rotation.z = Math.sin(t * 5 + i) * 0.3;
      mat.opacity = t < 0.15 ? t / 0.15 : 1 - Math.max(0, (t - 0.6) / 0.4);
    })).then(() => { E.scene.remove(g); head.geometry.dispose(); stem.geometry.dispose(); });
  }
  E.wait(n * 0.22 + 1.8).then(() => mat.dispose());
}

// the default home tap: a little hop (repaired: a happy one plus `show`; broken: a sad wobble)
export function hop(ctx, E, fixed, show) {
  const { root } = ctx;
  if (fixed) show?.(); else sfx.back();
  const y0 = root.position.y;
  return E.tween(0.6, t => { root.position.y = y0 + Math.sin(Math.PI * t) * (fixed ? 0.3 : 0.1); root.rotation.z = fixed ? 0 : Math.sin(t * Math.PI * 4) * 0.04 * (1 - t); });
}
