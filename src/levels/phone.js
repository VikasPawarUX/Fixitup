// Level 9 — rotary desk telephone. Its bell has rusted, its dial is missing and its handset cord is loose.
// Lift the handset aside, undo the two casing screws, lift the casing off, swap the bell, put the casing back and
// screw it down, fit the dial, plug the coiled cord into the handset and into the phone, put the handset back on its
// cradle and dial: the dial springs
// back, the phone rings, and lifting the handset answers it.
import { THREE } from '../kit.js';
import { V, ease } from '../engine.js';
import { sfx } from '../sfx.js';
import { decalMesh } from '../materials.js';
import { Q, L, FONT, tray, screwdriver, dish, screw, addTools, clearTools, loosen, hop, notes } from './parts.js';

const C = { shell: 0x5fb3a1, base: 0x2b2f36, chrome: 0xd5dae2, cream: 0xf3ead6, cord: 0x3f8c7c };
const CW = 1.3;                                                 // the casing's width (along x)
// the casing's side profile as (z, y) pairs, front at +z; the dial sits on the front slope
const PROFILE = [[0.6, 0], [0.6, 0.08], [0.22, 0.58], [-0.3, 0.66], [-0.55, 0.42], [-0.6, 0]];
const SHELL_Y = 0.08;
const DIAL = { pos: V(0, SHELL_Y + 0.33 + 0.605 * 0.045, 0.41 + 0.796 * 0.045), tilt: -0.65 };
const DIAL_R = 0.24;
const CRADLE = V(0, 0.92, -0.04);
const SOCK_H = V(-0.58, -0.075, 0), SOCK_B = V(-0.72, 0.14, 0.3);
const BELL = V(-0.25, SHELL_Y, -0.02);

const MAT_TOP = 0.0185 + 0.011 + 0.002;   // the mat's surface, plus the cord's own thickness
// a coiled cord between two moving points: a helix wound round a gently sagging curve
function coil(E, getA, getB) {
  const mat = new THREE.MeshStandardMaterial({ color: C.cord, roughness: 0.5 });
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat);
  mesh.castShadow = true; mesh.userData.noBounds = true; mesh.userData.fx = true; mesh.raycast = () => {};
  E.scene.add(mesh);
  const la = V(1e9), lb = V(), a = V(), b = V();
  const build = () => {
    a.copy(getA()); b.copy(getB());
    if (a.distanceToSquared(la) < 1e-8 && b.distanceToSquared(lb) < 1e-8) return;
    la.copy(a); lb.copy(b);
    const len = a.distanceTo(b), m = a.clone().lerp(b, 0.5);
    m.y = Math.max(0.05, Math.min(a.y, b.y) - Math.max(0, 0.9 - len) * 0.35);
    const base = new THREE.CatmullRomCurve3([a.clone(), a.clone().lerp(m, 0.5).setY((a.y + m.y) / 2 - 0.02), m, b.clone().lerp(m, 0.5).setY((b.y + m.y) / 2 - 0.02), b.clone()]);
    const up = V(0, 1, 0), tmp = V(), n = V(), bn = V();
    const curve = new THREE.Curve();
    curve.getUtoTmapping = u => u;
    curve.getPoint = (t, out = V()) => {
      base.getPoint(t, out);
      if (t < 0.03 || t > 0.97) return out;                 // straight where it leaves each plug
      base.getTangent(t, tmp);
      n.crossVectors(tmp, Math.abs(tmp.y) > 0.9 ? V(1, 0, 0) : up).normalize(); bn.crossVectors(tmp, n);
      const a2 = t * Math.PI * 2 * 30;
      out.addScaledVector(n, Math.cos(a2) * 0.032).addScaledVector(bn, Math.sin(a2) * 0.032);
      out.y = Math.max(out.y, MAT_TOP);                  // loops that reach the mat rest on it instead of sinking in
      return out;
    };
    mesh.geometry.dispose();
    mesh.geometry = new THREE.TubeGeometry(curve, 420, 0.011, 5, false);
  };
  build();
  E.updaters.add(build);
  return { mesh, remove: () => { E.updaters.delete(build); E.scene.remove(mesh); mesh.geometry.dispose(); mat.dispose(); } };
}

// a cord plug: tip at its origin, body running up +y; the cord leaves from its back end
function plug(E, kind) {
  const p = E.mesh(g => {
    g.cyl(0.012, 0.012, 0.035, 0, -0.03, 0, C.chrome, { seg: 8 });
    g.rbox(0.07, 0.09, 0.07, 0, 0, 0, C.cord, { r: 0.02 });
  }, 0x1a3a30, true, 'rubber');
  p.userData.kind = kind;
  p.userData.tail = V(0, 0.09, 0);
  return p;
}

// the bell unit: two gongs on a bracket with a striker between. old: rusted, one gong cracked off
function bell(E, old = false) {
  const b = E.mesh(g => {
    const metal = old ? 0x8a6a4a : C.chrome;
    g.rbox(0.36, 0.04, 0.22, 0, 0, 0, old ? 0x5a4a3a : 0x3a3e46, { r: 0.012 });
    g.beam([0, 0.04, 0], [0, 0.2, 0], 0.03, metal);
    for (const s of old ? [-1] : [-1, 1]) {
      g.lathe([[0, 0.12], [0.06, 0.115], [0.1, 0.08], [0.11, 0.03], [0.1, 0.02], [0.09, 0.07], [0.05, 0.1], [0, 0.105]], s * 0.1, 0.12, 0, metal, { seg: 28 });
    }
    if (old) g.rbox(0.09, 0.02, 0.06, 0.12, 0.04, 0.03, 0x7a5a3a, { r: 0.01, rz: 0.4 });   // the broken-off piece
    g.sph(0.028, 0, 0.21, 0, old ? 0x6a5040 : C.chrome);
  }, old ? 0x2a1a0a : 0x444444, true, old ? 'rubber' : 'metal');
  b.userData.kind = old ? 'oldBell' : 'bell';
  return b;
}

// the finger wheel: a cream disc with ten finger holes, facing +z, centred on its origin
function dial(E) {
  const d = new THREE.Group();
  d.add(E.mesh(g => {
    g.cyl(DIAL_R, DIAL_R, 0.035, 0, 0, 0, C.chrome, { rx: L, seg: 48 });
    g.cyl(0.05, 0.05, 0.05, 0, 0, 0, C.chrome, { rx: L, seg: 20 });
  }, 0x444444, true, 'metal'));
  const face = decalMesh(2 * DIAL_R, 2 * DIAL_R, 500, (x, w) => {
    const c = w / 2, k = c / DIAL_R;
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI * 0.35 - i / 10 * Math.PI * 1.55, hx = c + Math.cos(a) * 0.165 * k, hy = c + Math.sin(a) * 0.165 * k;
      x.fillStyle = '#23262c'; x.beginPath(); x.arc(hx, hy, 0.042 * k, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#f3ead6'; x.font = FONT(0.04 * k); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText((i + 1) % 10, hx, hy + 2);
    }
    x.fillStyle = '#f3ead6'; x.beginPath(); x.arc(c, c, 0.085 * k, 0, Math.PI * 2); x.fill();
    x.strokeStyle = '#5fb3a1'; x.lineWidth = 6; x.stroke();
    x.fillStyle = '#2f6f62'; x.font = FONT(0.03 * k); x.fillText('HALLO', c, c - 0.018 * k); x.fillText('7-24', c, c + 0.024 * k);
  });
  face.rotation.x = L; face.position.z = 0.037;
  d.add(face);
  d.userData.kind = 'dial';
  return d;
}

// the handset: a bar with an earpiece and a mouthpiece hanging below each end (along x, centred on its origin)
function handset(E) {
  return E.mesh(g => {
    g.beam([-0.5, 0, 0], [0.5, 0, 0], 0.12, C.shell);
    for (const s of [-1, 1]) {
      g.beam([s * 0.5, 0, 0], [s * 0.58, -0.05, 0], 0.12, C.shell);
      g.rcyl(0.12, 0.09, s * 0.58, -0.08, 0, C.shell, { b: 0.03 });
      g.cyl(0.08, 0.08, 0.004, s * 0.58, -0.082, 0, 0x2b2f36, { seg: 24 });
    }
  }, 0x1a4a40, true, 'gloss');
}

function phone(E, fixed) {
  const grp = new THREE.Group();
  // the base plate with the works on it (hidden under the casing)
  grp.add(E.mesh(g => {
    g.rbox(1.42, SHELL_Y, 1.3, 0, 0, 0, C.base, { r: 0.03 });
    g.rbox(0.38, 0.2, 0.32, 0.3, SHELL_Y, -0.18, 0x3a3e46, { r: 0.03 });         // the network block
    g.rbox(0.16, 0.06, 0.12, 0.3, SHELL_Y + 0.2, -0.18, 0xc9a050, { r: 0.015 });
    g.cyl(0.05, 0.05, 0.1, 0.2, SHELL_Y, 0.25, 0x9aa1ab, { seg: 16 });         // the dial's spindle post
    g.rbox(0.05, 0.06, 0.1, -0.69, 0.11, SOCK_B.z, 0x1a1c20, { r: 0.015 });     // the cord socket
  }, 0x111111, true, 'rubber'));
  const b = bell(E, !fixed); b.position.copy(BELL); b.name = fixed ? 'bell' : 'oldBell'; grp.add(b);
  // the removable casing, with its cradle forks on top
  const casing = E.mesh(g => {
    g.rbox(CW + 0.06, 0.1, 1.28, 0, 0, 0, 0x4c9a8a, { r: 0.04 });                      // a wide skirt round the bottom
    g.prism(PROFILE.map(([z, y]) => [-z, y]), CW - 0.2, 0, 0, 0, C.shell, { bevel: 0.03, ry: L });
    for (const s of [-1, 1]) {
      g.beam([s * 0.42, CRADLE.y - SHELL_Y - 0.26, CRADLE.z], [s * 0.42, CRADLE.y - SHELL_Y - 0.04, CRADLE.z], 0.07, C.shell);
      g.prism([[-0.09, 0.08], [-0.05, 0], [0.05, 0], [0.09, 0.08], [0.06, 0.08], [0, 0.03], [-0.06, 0.08]], 0.07, s * 0.42, CRADLE.y - SHELL_Y - 0.1, CRADLE.z, C.chrome, { ry: L });
    }
  }, 0x1a4a40, true, 'gloss');
  casing.position.y = SHELL_Y; casing.name = 'casing'; casing.userData.kind = 'casing';
  const stop = E.mesh(g => { g.beam([0, 0, 0], [0.06, -0.05, 0.03], 0.025, C.chrome); }, 0x444444, false, 'metal');
  stop.position.copy(V(DIAL_R * 0.8, -DIAL_R * 0.5, 0.01).applyEuler(new THREE.Euler(DIAL.tilt, 0, 0)).add(DIAL.pos).sub(V(0, SHELL_Y, 0))); stop.rotation.x = DIAL.tilt;
  casing.add(stop);
  // two screws hold the casing down, one in each front corner of the skirt
  const screws = Object.fromEntries([['screwL', -1], ['screwR', 1]].map(([k, s]) => [k, screw(E, casing, s * 0.625, 0.1, 0.56, { name: k, scale: 0.7, rise: 0.16 })]));
  grp.add(casing);
  const hs = handset(E); hs.position.copy(CRADLE); hs.name = 'handset'; hs.userData.kind = 'handset';
  grp.add(hs);
  const parts = { casing, handset: hs, bell: b, ...screws };
  if (fixed) {
    const d = dial(E); d.position.copy(DIAL.pos); d.rotation.x = DIAL.tilt; d.name = 'dial'; grp.add(d);
    const ph = plug(E, 'plugH'); ph.position.copy(SOCK_H); ph.quaternion.copy(Q(Math.PI, 0, 0)); ph.name = 'plugH'; hs.add(ph);
    const pb = plug(E, 'plugB'); pb.position.copy(SOCK_B); pb.quaternion.copy(Q(0, 0, L)); pb.name = 'plugB'; grp.add(pb);
    Object.assign(parts, { dial: d, plugH: ph, plugB: pb });
  }
  grp.userData = parts;
  return grp;
}

const aside = (ctx, E) => ({ parent: ctx.root, pos: E.portrait ? V(0, 0.13, 1.35) : V(0.15, 0.13, 1.2), quat: Q(0, 0.08, 0) });

const hookupView = { persp: true, margin: 1.12 };
function hookupFrame(ctx, E) {
  const near = E.portrait
    ? [[-1.35, 0, 2.98], [1.18, 0.32, 1.76]]
    : [[-2.66, 0, 0.96], [-1.62, 0.12, 1.55], [1.44, 0.32, 1.64]];
  return [...near, [-1.25, 0, -0.90], [1.25, 0, -0.90],
    [-1.16, 1.69, 0.42], [1.16, 1.69, 0.42]]
    .map(at => ctx.root.localToWorld(V(...at)));
}

function connectorFrame(ctx, E) {
  if (!E.portrait && !E.mobile) return hookupFrame(ctx, E);
  const parked = E.portrait
    ? [V(-1.26, 0.09, 2.96), V(-0.84, 0.09, 1.80)]
    : [V(-2.56, 0.09, 0.49), V(-1.64, 0.09, 1.46)];
  const sockets = ['sockH', 'sockB'].flatMap(name => {
    const { parent, pos } = ctx.slots[name];
    return [-0.2, 0.2].flatMap(x => [-0.18, 0.18].map(z =>
      parent.localToWorld(pos.clone().add(V(x, 0.08, z)))));
  });
  return [...parked.map(point => ctx.root.localToWorld(point)), ...sockets];
}

export default {
  id: 'phone',
  name: 'Telephone',
  memory: { name: 'Vintage Telephone', note: 'When calling a friend meant remembering their phone number.' },   // the workshop journal's page for it
  view: { az: 0, pol: 0.74, polPortrait: 0.64 },

  build(E, fixed) {
    const root = new THREE.Group(), obj = new THREE.Group();
    root.add(obj);
    const p = phone(E, fixed);
    p.name = 'phone';
    obj.add(p);
    const nodes = { main: obj, phone: p };
    p.traverse(o => { if (o.name && !nodes[o.name]) nodes[o.name] = o; });
    const slots = {
      cradle: { parent: p, pos: CRADLE, quat: Q() },
      casingSlot: { parent: p, pos: V(0, SHELL_Y, 0), quat: Q(), kind: 'casing' },
      bellSlot: { parent: p, pos: BELL, quat: Q(), kind: 'bell' },
      dialSlot: { parent: p, pos: DIAL.pos, quat: Q(DIAL.tilt, 0, 0), kind: 'dial' },
      sockH: { parent: p.userData.handset, pos: SOCK_H, quat: Q(Math.PI, 0, 0), kind: 'plugH', beacon: true },
      sockB: { parent: p, pos: SOCK_B, quat: Q(0, 0, L), kind: 'plugB', beacon: true },
    };
    const ctx = {
      root, nodes, loose: new Set(), home: {}, slots,
      focus: ['main'],
      shadows: ['phone'],
      ringing: 0, t: 0,
      cord: null,
      update(dt) {
        ctx.t += dt;
        if (ctx.ringing) { p.rotation.z = Math.sin(ctx.t * 80) * 0.012; p.position.y = Math.abs(Math.sin(ctx.t * 40)) * 0.012; }
      },
      dispose() { ctx.cord?.remove(); ctx.ring?.stop(0.1); },
    };
    // the cord runs from the back of one plug to the back of the other (built once both plugs exist)
    ctx.wireCord = () => {
      if (ctx.cord) return;
      const end = k => () => { const o = ctx.nodes[k]; return o.localToWorld(o.userData.tail.clone()); };
      ctx.cord = coil(E, end('plugH'), end('plugB'));
    };
    if (fixed) ctx.wireCord();
    return ctx;
  },

  tools(E, ctx) {
    const parts = { bell: bell(E), dial: dial(E), plugH: plug(E, 'plugH'), plugB: plug(E, 'plugB'), tray: tray(E, 0.85, 0.7), driver: screwdriver(E), dish: dish(E) };
    const names = addTools(ctx, parts, ['bell', 'dial', 'plugH', 'plugB', 'driver']);
    ctx.wireCord();
    return names;
  },

  layout(portrait) {
    return portrait ? {
      plugH: [-1.05, 0.035, 2.0, 0, 0, L], plugB: [-1.05, 0.035, 2.75, 0, 0, L],
      bell: [-0.75, 0, 3.45], dial: [0.15, 0, 3.4, 0, -L], tray: [1.0, 0, 3.45],
      driver: [1.35, 0.085, 2.05, 0, 0, L], dish: [1.0, 0, 2.75],
    } : {
      plugH: [-2.35, 0.035, 0.7, 0, 0, L], plugB: [-1.85, 0.035, 1.25, 0, 0, L],
      bell: [2.3, 0, -0.85], dial: [2.4, 0, 0.25, 0, -L], tray: [2.45, 0, 1.35],
      driver: [-1.05, 0.085, 1.95, 0, 0, L], dish: [1.35, 0, 1.95],
    };
  },

  steps: [
    { t: 'move', item: 'handset', open: true, to: aside, focus: (ctx, E) => ['phone', ctx.root.localToWorld(aside(ctx, E).pos.clone())] },
    { t: 'tool', tool: 'driver', at: ['screwL', 'screwR'], mode: 'out', dish: 'dish', focus: ['phone', 'driver', 'dish'] },
    {
      // the cover is set down beside the phone; in portrait, in the gap between the cord's plugs and the screwdriver and dish
      t: 'pull', item: 'casing', dir: [0, 1, 0], dist: 0.45, sound: 'open', focus: ['phone'],
      before: (ctx, E, r) => { r.step.rest = E.portrait ? [-0.3, 0, 2.3] : [-2.2, 0, -0.5]; r.step.restRot = E.portrait ? [0, 0, 0] : [0, L, 0]; },
      after: (ctx) => loosen(ctx, 'casing'),
    },
    { t: 'remove', item: 'oldBell', to: 'tray', at: [0, 0.02, 0], atRot: [0, 0.4, 0], focus: ['phone', 'tray'] },
    { t: 'place', items: ['bell'], slots: ['bellSlot'], focus: ['phone', 'bell'], onSnap: () => sfx.ding() },
    { t: 'place', items: ['casing'], slots: ['casingSlot'], focus: ['phone', 'casing'], onSnap: () => sfx.close() },
    { t: 'tool', tool: 'driver', at: ['screwL', 'screwR'], mode: 'in', focus: ['phone', 'driver'], after: (ctx, E) => clearTools(ctx, E, ['driver', 'dish']) },
    { t: 'place', items: ['dial'], slots: ['dialSlot'], focus: ['phone', 'dial'], onSnap: () => sfx.click() },
    { t: 'place', items: ['plugH'], slots: ['sockH'], focus: connectorFrame, zoom: hookupView, dim: false, onSnap: () => sfx.plug() },
    { t: 'place', items: ['plugB'], slots: ['sockB'], focus: connectorFrame, zoom: hookupView, dim: false, onSnap: () => sfx.plug() },
    { t: 'move', item: 'handset', to: 'cradle', focus: hookupFrame, zoom: hookupView, dim: false },
    {
      // dial a number: pull the wheel round to the finger stop; it springs back, and the phone rings
      t: 'turn', item: 'dial', axis: 'z', dir: 1, sign: -1, turns: 0.72, tickEvery: 0.3, spring: true, springSecs: 0.9, focus: hookupFrame, zoom: hookupView, dim: false,
      after: async (ctx, E) => {
        await E.wait(0.5);
        ctx.ring = sfx.ring(); ctx.ringing = 1;
      },
    },
    {
      // answer it: lift the handset off the cradle
      t: 'pull', item: 'handset', dir: [0, 1, 0], dist: 0.4, sound: 'pick', focus: hookupFrame, zoom: hookupView, dim: false,
      keepHintUntilDone: true,
      before: (ctx, E, r) => { r.step.rest = [0.1, 1.45, 0.45]; r.step.restRot = [0.35, 0, -0.25]; },
      after: async (ctx, E) => {
        const p = ctx.nodes.phone;
        ctx.ring?.stop(0.08); ctx.ringing = 0; p.rotation.z = 0; p.position.y = 0;
        sfx.coin();
        notes(E, ctx.nodes.handset.getWorldPosition(V()), 4);
        await E.wait(0.24);
        await E.move(ctx.nodes.handset, { pos: CRADLE, quat: Q(), dur: 0.45, arc: 0.2, ez: ease.inOut });
        sfx.drop(); E.squash(p, 0.05);
      },
    },
  ],

  tapHome(ctx, E, fixed) {
    const p = ctx.nodes.phone;
    return hop(ctx, E, fixed, () => {
      const r = sfx.ring(1.2);
      ctx.ringing = 1;
      E.wait(1.2).then(() => { r.stop(0.1); ctx.ringing = 0; p.rotation.z = 0; p.position.y = 0; });
    });
  },
};
