// Level 8 — wooden music box. Its cylinder has lost its pins, its drive gear and its key are missing and its
// little dancer is gone. Open the lid, lift the velvet platform out, swap the cylinder, fit the gear, put the
// platform back and stand the dancer on it. Close the lid, fit the key, wind it and open the lid: the dancer
// turns in a warm glow while the box plays its tune.
import { THREE } from '../kit.js';
import { V, ease } from '../engine.js';
import { sfx } from '../sfx.js';
import { decalMesh } from '../materials.js';
import { Q, L, FONT, tray, loosen, hop, gearPts } from './parts.js';

const C = { wood: 0x8a5232, woodDark: 0x6a3a22, brass: 0xd9a84a, velvet: 0x9a2c44, steel: 0xc9ced6 };
const W = 1.6, D = 1.1, H = 0.62, T = 0.07, LID_H = 0.2;
const CYL = V(-0.12, 0.2, -0.2), CYL_LEN = 0.7, CYL_R = 0.085;
const GEAR = V(0.3, 0.2, -0.2), GEAR_R = 0.12;
const DRUM = V(0.52, 0.2, -0.3);
const KEY = V(0.52, 0.2, D / 2);
const PLAT_Y = 0.34, FIG = V(0, PLAT_Y + 0.04, 0.12);
const LID_OPEN = -1.9;

// the pinned brass cylinder, axis along x and centred on its origin. old: dull, nearly bare
function cylinder(E, old = false) {
  const c = E.mesh(k => {
    k.cyl(CYL_R, CYL_R, CYL_LEN, -CYL_LEN / 2, 0, 0, old ? 0x8c7a5a : C.brass, { rz: -L, seg: 28 });
    for (const s of [-1, 1]) k.cyl(0.02, 0.02, 0.06, s > 0 ? CYL_LEN / 2 : -CYL_LEN / 2 - 0.06, 0, 0, C.steel, { rz: -L, seg: 10 });
    // pins: a little spiral of them (only a few left on the old one)
    const n = old ? 7 : 46;
    for (let i = 0; i < n; i++) {
      const x = -CYL_LEN / 2 + 0.03 + ((i * 0.37) % 1) * (CYL_LEN - 0.06), a = i * 2.4;
      k.sph(0.011, x, Math.cos(a) * (CYL_R + 0.004), Math.sin(a) * (CYL_R + 0.004), old ? 0x6a5a40 : 0xf4e3b0, { seg: 6 });
    }
  }, old ? 0x3a2a10 : 0x6a4a10, true, old ? 'rubber' : 'metal');
  c.userData.kind = old ? 'oldCyl' : 'cylinder';
  return c;
}

// the drive gear (axis along x)
function gear(E) {
  const g = E.mesh(k => {
    k.prism(gearPts(GEAR_R, 16), 0.035, 0, 0, 0, C.brass, { bevel: 0.006, ry: L });
    k.cyl(0.035, 0.035, 0.06, -0.03, 0, 0, 0xc08f34, { rz: -L, seg: 16 });
  }, 0x6a4a10, true, 'metal');
  g.userData.kind = 'gear';
  return g;
}

// the winding key: a stem along +z with a butterfly bow standing in the plane of the stem
function key(E) {
  const k = E.mesh(g => {
    g.cyl(0.022, 0.022, 0.12, 0, 0, 0, C.brass, { rx: L, seg: 12 });
    g.prism([[0.1, -0.03], [0.16, -0.11], [0.26, -0.11], [0.3, -0.04], [0.3, 0.04], [0.26, 0.11], [0.16, 0.11], [0.1, 0.03]], 0.03, 0, 0, 0, C.brass, { bevel: 0.008, ry: -L });
  }, 0x6a4a10, true, 'metal');
  k.userData.kind = 'key';
  return k;
}

// the little dancer on her brass stand (origin at the base)
function figure(E) {
  const f = E.mesh(g => {
    g.rcyl(0.07, 0.03, 0, 0, 0, C.brass, { seg: 24 });
    g.cyl(0.012, 0.012, 0.08, 0, 0.03, 0, C.brass, { seg: 8 });
    g.beam([0.015, 0.1, 0], [0.01, 0.17, 0], 0.022, 0xf2d3c4);          // leg
    g.cyl(0.02, 0.11, 0.08, 0, 0.16, 0, 0xf3a8c4, { seg: 24 });            // skirt
    g.cyl(0.035, 0.028, 0.08, 0, 0.23, 0, 0xf3a8c4, { seg: 16 });          // bodice
    g.sph(0.04, 0, 0.35, 0, 0xf2d3c4);                                      // head
    g.sph(0.025, 0, 0.385, -0.02, 0x5a3424);                                // bun
    g.torus(0.07, 0.01, 0, 0.34, 0, 0xf2d3c4, { arc: Math.PI * 0.8, from: Math.PI * 0.1 });   // arms over the head
  }, 0x6a3a4a, true, 'gloss');
  f.userData.kind = 'figure';
  return f;
}

function musicBox(E, fixed) {
  const grp = new THREE.Group();
  // the open-topped wooden case on four brass feet
  grp.add(E.mesh(g => {
    g.rbox(W, 0.06, D, 0, 0.0, 0, C.wood, { r: 0.02 });
    g.rbox(W, H, T, 0, 0, D / 2 - T / 2, C.wood, { r: 0.02 });
    g.rbox(W, H, T, 0, 0, -D / 2 + T / 2, C.wood, { r: 0.02 });
    for (const s of [-1, 1]) g.rbox(T, H, D - 0.02, s * (W / 2 - T / 2), 0, 0, C.wood, { r: 0.02 });
    g.rbox(W + 0.04, 0.05, D + 0.04, 0, 0.0, 0, C.woodDark, { r: 0.02 });   // base moulding
  }, 0x3a1a0a, true, 'wood'));
  grp.add(E.mesh(g => {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.sph(0.045, sx * (W / 2 - 0.1), -0.005, sz * (D / 2 - 0.1), C.brass);
    for (const s of [-1, 1]) g.rbox(0.14, 0.05, 0.03, s * 0.5, H - 0.03, -D / 2 - 0.005, C.brass, { r: 0.01 });   // hinges
    g.rbox(0.1, 0.06, 0.02, 0, H - 0.07, D / 2 + 0.006, C.brass, { r: 0.01 });                                 // clasp
    g.cyl(0.05, 0.05, 0.012, KEY.x, KEY.y, KEY.z, C.brass, { rx: L, seg: 20 });                               // key escutcheon
    // the works: bearings, the spring drum, the steel comb
    for (const x of [CYL.x - CYL_LEN / 2 - 0.08, CYL.x + CYL_LEN / 2 + 0.06]) g.rbox(0.04, CYL.y - 0.04, 0.08, x, 0.05, CYL.z, C.brass, { r: 0.01 });
    g.cyl(0.13, 0.13, 0.3, DRUM.x, DRUM.y, DRUM.z, C.brass, { rx: L, seg: 28 });
    g.cyl(0.025, 0.025, KEY.z - DRUM.z - 0.3, DRUM.x, DRUM.y, DRUM.z + 0.3, C.steel, { rx: L, seg: 10 });
    g.rbox(CYL_LEN + 0.04, 0.16, 0.08, CYL.x, 0.05, CYL.z + 0.16, 0x8e949c, { r: 0.015 });
    for (let i = 0; i < 18; i++) g.box(0.026, 0.012, 0.09, CYL.x - CYL_LEN / 2 + 0.03 + i * (CYL_LEN - 0.06) / 17, CYL.y - 0.01, CYL.z + 0.1, C.steel);
  }, 0x444444, false, 'metal'));
  // a brass maker's plate on the front
  const plate = decalMesh(0.5, 0.14, 400, (x, w, h) => {
    x.fillStyle = '#d9a84a'; x.beginPath(); x.roundRect(4, 4, w - 8, h - 8, 18); x.fill();
    x.strokeStyle = '#8a6420'; x.lineWidth = 4; x.beginPath(); x.roundRect(12, 12, w - 24, h - 24, 12); x.stroke();
    x.fillStyle = '#5a3a10'; x.font = FONT(h * 0.5); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('MELODIA', w / 2, h / 2 + 2);
  });
  plate.rotation.x = L; plate.position.set(-0.3, 0.32, D / 2 + 0.004);
  grp.add(plate);
  // the velvet platform over the works (it lifts out), with a little brass socket for the dancer
  const platform = E.mesh(g => {
    g.rbox(W - 2 * T - 0.02, 0.04, D - 2 * T - 0.02, 0, 0, 0, C.velvet, { r: 0.015 });
    g.cyl(0.08, 0.08, 0.045, FIG.x, 0, FIG.z, C.brass, { seg: 24 });
    g.rbox(0.18, 0.05, 0.05, 0.5, 0, 0.3, C.brass, { r: 0.02 });       // a finger pull
  }, 0x3a0a1a, true, 'rubber');
  platform.position.set(0, PLAT_Y, 0); platform.name = 'platform'; platform.userData.kind = 'platform';
  grp.add(platform);
  // the works' moving parts
  const cyl = cylinder(E, !fixed); cyl.position.copy(CYL); cyl.name = fixed ? 'cylinder' : 'oldCyl'; grp.add(cyl);
  if (fixed) {
    const g = gear(E); g.position.copy(GEAR); g.name = 'gear'; grp.add(g);
    const k = key(E); k.position.copy(KEY); k.name = 'key'; grp.add(k);
    const f = figure(E); f.position.copy(FIG); f.name = 'figure'; grp.add(f);
  }
  // the hollow lid, hinged at the back, with a mirror inside and an inlaid star on top
  const lid = new THREE.Group();
  lid.add(E.mesh(g => {
    g.rbox(W, 0.05, D, 0, LID_H - 0.05, D / 2, C.wood, { r: 0.02 });
    g.rbox(W, LID_H, T, 0, 0, D - T / 2, C.wood, { r: 0.02 });
    g.rbox(W, LID_H, T, 0, 0, T / 2, C.wood, { r: 0.02 });
    for (const s of [-1, 1]) g.rbox(T, LID_H, D - 0.02, s * (W / 2 - T / 2), 0, D / 2, C.wood, { r: 0.02 });
  }, 0x3a1a0a, true, 'wood'));
  lid.add(E.mesh(g => { g.box(W - 2 * T - 0.06, 0.01, D - 2 * T - 0.06, 0, LID_H - 0.062, D / 2, 0xcfe4ee); }, 0x5a7a8a, false, 'gloss'));
  const inlay = decalMesh(0.8, 0.6, 300, (x, w, h) => {
    x.strokeStyle = 'rgba(240,210,150,0.85)'; x.lineWidth = 5;
    x.beginPath(); x.roundRect(8, 8, w - 16, h - 16, 26); x.stroke();
    x.fillStyle = 'rgba(240,210,150,0.9)'; x.beginPath();
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 - Math.PI / 2, r = i % 2 ? 26 : 62; x.lineTo(w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r); }
    x.fill();
  }, LID_H + 0.002);
  inlay.position.z = D / 2;
  lid.add(inlay);
  lid.position.set(0, H, -D / 2); lid.name = 'lid';
  grp.add(lid);
  // a warm glow inside, for when it plays
  const glow = new THREE.PointLight(0xffc27a, 0, 2.6, 2);
  glow.position.set(0, 0.9, 0.1);
  grp.add(glow);
  grp.userData = { lid, glow };
  return grp;
}

const dancerCamera = view => ({ ...view, pol: view.pol + 0.07, speed: 3.2, persp: true });

export default {
  id: 'musicbox',
  name: 'Music Box',
  memory: { name: 'Music Box', note: 'A tiny melody that could bring back a thousand memories.' },   // the workshop journal's page for it
  view: { az: 0, pol: 0.62, polPortrait: 0.5 },
  celebrationView: dancerCamera,

  build(E, fixed) {
    const root = new THREE.Group(), obj = new THREE.Group();
    root.add(obj);
    const b = musicBox(E, fixed);
    b.name = 'mbox';
    obj.add(b);
    const nodes = { main: obj, mbox: b };
    b.traverse(o => { if (o.name && !nodes[o.name]) nodes[o.name] = o; });
    const slots = {
      cylSlot: { parent: b, pos: CYL, quat: Q(), kind: 'cylinder' },
      gearSlot: { parent: b, pos: GEAR, quat: Q(), kind: 'gear' },
      platSlot: { parent: b, pos: V(0, PLAT_Y, 0), quat: Q(), kind: 'platform' },
      figSlot: { parent: b, pos: FIG, quat: Q(0, 0.4, 0), kind: 'figure' },
      keySlot: { parent: b, pos: KEY, quat: Q(), kind: 'key' },
    };
    const ctx = {
      root, nodes, loose: new Set(), home: {}, slots,
      focus: ['main'],
      shadows: ['mbox'],
      play: 0,
      update(dt) {
        if (!ctx.play) return;
        const n = ctx.nodes, k = ctx.play;
        // each part turning on its own axis (they arrive during the repair, so marked here): its shadow does not change, so it never asks for the shadows to be redrawn (engine _shadows)
        for (const o of [n.figure, n.cylinder, n.gear, n.key]) if (o) o.userData.spinner = true;
        if (n.figure) n.figure.rotation.y += dt * 2.2 * k;
        if (n.cylinder) n.cylinder.rotation.x -= dt * 0.9 * k;
        if (n.gear) n.gear.rotation.x += dt * 0.9 * k * (CYL_R / GEAR_R) * 1.6;
        if (n.key) n.key.rotation.z += dt * 0.6 * k;
      },
      dispose() { ctx.sound?.stop(0.2); b.userData.glow.dispose?.(); },
    };
    if (fixed) b.userData.lid.rotation.x = 0;
    return ctx;
  },

  tools(E, ctx) {
    const parts = { cylinder: cylinder(E), gear: gear(E), figure: figure(E), key: key(E), tray: tray(E, 0.95, 0.7) };
    for (const [k, o] of Object.entries(parts)) { o.name = k; ctx.nodes[k] = o; ctx.root.add(o); }
    for (const k of ['cylinder', 'gear', 'figure', 'key']) ctx.loose.add(k);
    return Object.keys(parts);
  },

  layout(portrait) {
    return portrait ? {
      cylinder: [-0.55, CYL_R + 0.01, 2.45, 0.15], gear: [0.75, 0.03, 2.45, 0, 0, L], figure: [-0.75, 0, 3.3],
      key: [0.05, 0.016, 3.3, 0.5, 0, L], tray: [0.9, 0, 3.35],
    } : {
      cylinder: [2.3, CYL_R + 0.01, -0.95, 0.15], gear: [2.45, 0.03, -0.2, 0, 0, L], figure: [2.3, 0, 0.55],
      key: [-2.3, 0.016, 1.05, 0.4, 0, L], tray: [2.45, 0, 1.4],
    };
  },

  steps: [
    {
      t: 'tap', item: 'lid', press: false, focus: (ctx) => ['mbox', ctx.nodes.mbox.localToWorld(V(0, H + 1.05, -D / 2 - 0.3))],
      async run(ctx, E) { sfx.open(); await E.tween(0.55, t => { ctx.nodes.lid.rotation.x = LID_OPEN * t; }, ease.out); },
    },
    {
      t: 'pull', item: 'platform', dir: [0, 1, 0], dist: 0.45, sound: 'open', focus: ['mbox'],
      before: (ctx, E, r) => { r.step.rest = E.portrait ? [0, 0, 1.55] : [-2.25, 0, -0.25]; r.step.restRot = E.portrait ? [0, 0, 0] : [0, L, 0]; },
      after: (ctx) => loosen(ctx, 'platform'),
    },
    { t: 'remove', item: 'oldCyl', to: 'tray', at: [0, CYL_R + 0.02, 0], atRot: [0, 0.3, 0], focus: ['mbox', 'tray'] },
    { t: 'place', items: ['cylinder'], slots: ['cylSlot'], focus: ['mbox', 'cylinder'], onSnap: () => sfx.click() },
    { t: 'place', items: ['gear'], slots: ['gearSlot'], focus: ['mbox', 'gear'], zoom: { margin: 1.4 }, onSnap: () => sfx.click() },
    { t: 'place', items: ['platform'], slots: ['platSlot'], focus: ['mbox', 'platform'], onSnap: () => sfx.drop() },
    { t: 'place', items: ['figure'], slots: ['figSlot'], focus: ['mbox', 'figure'], onSnap: () => sfx.click() },
    {
      t: 'tap', item: 'lid', press: false, focus: ['mbox'],
      async run(ctx, E) { await E.tween(0.45, t => { ctx.nodes.lid.rotation.x = LID_OPEN * (1 - t); }, ease.in); sfx.close(); E.squash(ctx.nodes.mbox, 0.04); },
    },
    { t: 'place', items: ['key'], slots: ['keySlot'], focus: ['mbox', 'key'], zoom: { margin: 1.5 }, onSnap: () => sfx.click() },
    { t: 'turn', item: 'key', axis: 'z', dir: 1, sign: -1, turns: 2, tickEvery: 0.4, focus: ['mbox'], zoom: { margin: 1.5 } },
    {
      // open the lid: the tune plays, the dancer turns and the box glows warm inside
      t: 'tap', item: 'lid', press: false, cameraView: dancerCamera,
      zoom: { margin: 1.15 }, dim: false, focus: (ctx) => ['mbox', ctx.nodes.mbox.localToWorld(V(0, H + 1.05, -D / 2 - 0.3))],
      async run(ctx, E) {
        const { mbox: b, lid, figure: f } = ctx.nodes, glow = b.userData.glow;
        sfx.open();
        await E.tween(0.6, t => { lid.rotation.x = LID_OPEN * t; }, ease.out);
        ctx.sound = sfx.musicbox(1);
        ctx.play = 1;
        const at = b.localToWorld(FIG.clone().add(V(0, 0.3, 0)));
        await E.tween(0.8, t => { glow.intensity = 2.4 * t; f.position.y = FIG.y + Math.sin(t * Math.PI / 2) * 0.04; }, ease.out);
        for (let i = 0; i < 5; i++) { E.sparks(at.clone().add(V((Math.random() - 0.5) * 0.6, Math.random() * 0.3, 0)), 0.25, 3, [0xffe9a0, 0xffc27a, 0xffffff]); await E.wait(0.6); }
        await E.wait(0.8);
        await E.tween(1.2, t => { ctx.play = 1 - t * 0.8; glow.intensity = 2.4 * (1 - t * 0.7); }, ease.inOut);
        ctx.sound.stop(0.8);
        ctx.play = 0.15;
      },
    },
  ],

  tapHome(ctx, E, fixed) {
    const { lid, mbox: b } = ctx.nodes;
    return hop(ctx, E, fixed, () => {
      const s = sfx.musicbox(1);
      ctx.play = 1;
      E.tween(0.4, t => { lid.rotation.x = -0.9 * t; b.userData.glow.intensity = 1.6 * t; }, ease.out)
        .then(() => E.wait(1.6))
        .then(() => { s.stop(0.4); return E.tween(0.4, t => { lid.rotation.x = -0.9 * (1 - t); b.userData.glow.intensity = 1.6 * (1 - t); ctx.play = 1 - t; }); })
        .then(() => { ctx.play = 0; });
    });
  },
};
