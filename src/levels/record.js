// Level 5 — vinyl record + record player. The record is dusty in its sleeve; the player has lost its drive belt
// and its stylus is worn. Slide the record out and wipe it; then on the player lift the dust cover, take the
// platter off, loop a new belt round the hub and motor pulley, set the platter back, swap the stylus, lay the
// record on, swing the tonearm across and switch on. The record spins and a tune plays.
import { THREE } from '../kit.js';
import { V, ease } from '../engine.js';
import { sfx } from '../sfx.js';
import { decalMesh, dustTexture } from '../materials.js';
import { Q, L, FONT, cloth, tray, loosen, homeOf, notes, hop } from './parts.js';

const C = { walnut: 0x7a4a2a, plate: 0xc9ced6, platter: 0xb8bec8, mat: 0x26272b, vinyl: 0x17181b, arm: 0xd5dae2, belt: 0x1d1e22 };
const TOP = 0.34;                                  // the plinth's top surface
const PLATTER = V(-0.25, TOP, 0);
const PIVOT = V(0.75, TOP, -0.5);
const HUB = V(-0.25, TOP, 0), PULLEY = V(0.25, TOP, -0.38);
const ARM_REST = 0.1, ARM_PLAY = 0.72;            // tonearm angles (rest beside the platter / over the lead-in groove)
const REC_R = 0.62, PLAT_H = 0.08;

// the record: a black disc whose grooves and label are painted on (origin at its underside, centred)
function record(E, dusty) {
  const g = new THREE.Group();
  g.add(E.mesh(k => { k.cyl(REC_R, REC_R, 0.02, 0, 0, 0, C.vinyl, { seg: 64 }); }, 0x000000, true, 'gloss'));
  g.add(decalMesh(REC_R * 2, REC_R * 2, 360, (x, w, h) => {
    const c = w / 2;
    for (let r = c * 0.36; r < c * 0.98; r += 2.2) { x.strokeStyle = `rgba(255,255,255,${0.015 + (Math.sin(r * 0.9) + 1) * 0.012})`; x.lineWidth = 1; x.beginPath(); x.arc(c, c, r, 0, Math.PI * 2); x.stroke(); }
    // a bright sheen across the grooves
    x.save(); x.translate(c, c); x.rotate(-0.6);
    const s = x.createLinearGradient(-c, 0, c, 0); s.addColorStop(0.35, 'rgba(255,255,255,0)'); s.addColorStop(0.5, 'rgba(255,255,255,.12)'); s.addColorStop(0.65, 'rgba(255,255,255,0)');
    x.fillStyle = s; x.beginPath(); x.arc(0, 0, c * 0.97, 0, Math.PI * 2); x.fill(); x.restore();
    // the label
    x.fillStyle = '#e8603c'; x.beginPath(); x.arc(c, c, c * 0.33, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#ffd36a'; x.beginPath(); x.arc(c, c, c * 0.33, Math.PI * 1.05, Math.PI * 1.95); x.lineTo(c, c); x.fill();
    x.fillStyle = '#fff6e6'; x.font = FONT(30); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('SUNDAY', c, c + c * 0.15); x.font = FONT(20); x.fillText('SESSIONS', c, c + c * 0.24);
    x.fillStyle = '#17181b'; x.beginPath(); x.arc(c, c, 5, 0, Math.PI * 2); x.fill();
  }, 0.0205));
  const dirt = [];
  if (dusty) {
    const tx = dustTexture();
    for (const [x, z, s] of [[-0.3, -0.2, 0.42], [0.22, 0.18, 0.46], [0.32, -0.28, 0.34], [-0.18, 0.32, 0.36], [0.02, -0.02, 0.3]]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(s, s * 0.8).rotateX(-L), new THREE.MeshStandardMaterial({ map: tx, transparent: true, opacity: 0.95, depthWrite: false, roughness: 1 }));
      m.position.set(x, 0.022 + dirt.length * 0.0006, z); m.rotation.y = (x * 7 + z * 3) % 1; m.renderOrder = 1;
      g.add(m); dirt.push(m);
    }
  }
  g.userData = { kind: 'record', dirt, liftExtra: -0.15 };
  return g;
}

// the album sleeve (lying flat; the record slides out of its open right-hand edge)
function sleeve(E) {
  const g = new THREE.Group();
  g.add(E.mesh(k => { k.rbox(1.42, 0.045, 1.42, 0, 0, 0, 0xf0e2c4, { r: 0.012 }); }, 0x7a6a4a, true, 'plastic'));
  g.add(decalMesh(1.38, 1.38, 300, (x, w, h) => {
    x.fillStyle = '#2f8f9d'; x.fillRect(0, 0, w, h);
    for (const [cx, cy, r, col] of [[0.32, 0.36, 0.26, '#ffb12e'], [0.66, 0.5, 0.2, '#e8603c'], [0.44, 0.68, 0.14, '#f3ecda']]) { x.fillStyle = col; x.beginPath(); x.arc(w * cx, h * cy, w * r, 0, Math.PI * 2); x.fill(); }
    x.fillStyle = '#f3ecda'; x.font = FONT(58); x.textAlign = 'left'; x.textBaseline = 'alphabetic'; x.fillText('Sunday', w * 0.08, h * 0.9); x.font = FONT(34); x.fillText('SESSIONS', w * 0.09, h * 0.96);
  }, 0.0455));
  return g;
}

// a fresh drive belt: a thin rubber loop that wraps the platter hub and the motor pulley (origin at the hub)
function belt(E) {
  const c1 = V(0, 0, 0), c2 = PULLEY.clone().sub(HUB).setY(0), r1 = 0.2, r2 = 0.05;
  const d = c2.clone().normalize(), n = V(-d.z, 0, d.x), pts = [];
  for (let i = 0; i <= 12; i++) { const a = L + i / 12 * Math.PI; pts.push(c1.clone().addScaledVector(n, Math.sin(a) * r1).addScaledVector(d, Math.cos(a) * r1)); }
  for (let i = 0; i <= 6; i++) { const a = -L + i / 6 * Math.PI; pts.push(c2.clone().addScaledVector(n, Math.sin(a) * r2).addScaledVector(d, Math.cos(a) * r2)); }
  const m = E.mesh(k => { k.tube(pts.map(p => [p.x, 0.012, p.z]), 0.012, C.belt, { closed: true, seg: 80, radial: 6 }); }, 0x000000, false, 'rubber');
  m.userData.kind = 'belt';
  m.userData.liftExtra = -0.2;
  return m;
}

// A stylus cartridge with an aged ivory shell and bent needle when worn.
function stylus(E, worn) {
  const g = E.mesh(k => {
    // a touch wider and longer than the headshell it hangs under, so it still shows from above
    k.rbox(0.16, 0.06, 0.21, 0, 0, 0.04, worn ? 0xd3b788 : 0xd8352a, { r: 0.012 });
    k.cyl(0.007, 0.007, 0.05, 0, -0.04, 0.12, worn ? 0xb3a79a : 0xe9edf2, { rx: worn ? 0.7 : 0, seg: 6 });
  }, 0x222222, true, worn ? 'worn' : 'gloss');
  g.userData.kind = worn ? 'oldStylus' : 'stylus';
  g.userData.liftExtra = -0.2;
  return g;
}

// the lamp's soft round glow (drawn once and shared)
let glowTex = null;
function lampGlow() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  glowTex = new THREE.CanvasTexture(c); glowTex.colorSpace = THREE.SRGBColorSpace;
  return glowTex;
}

function player(E, fixed) {
  const grp = new THREE.Group();
  grp.add(E.mesh(g => { g.rbox(2.2, TOP - 0.02, 1.6, 0, 0, 0, C.walnut, { r: 0.05 }); }, 0x3a2010, true, 'plastic'));
  grp.add(E.mesh(g => {
    g.rbox(2.1, 0.02, 1.5, 0, TOP - 0.02, 0, C.plate, { r: 0.02 });
    g.cyl(0.2, 0.2, 0.05, HUB.x, TOP, HUB.z, 0x9aa1ab, { seg: 32 });        // sub-platter hub (the belt runs round it)
    g.cyl(0.05, 0.05, 0.07, PULLEY.x, TOP, PULLEY.z, 0xe9edf2, { seg: 20 });  // motor pulley
    g.cyl(0.11, 0.13, 0.06, PIVOT.x, TOP, PIVOT.z, 0x8d939e, { seg: 24 });     // tonearm base
    g.cyl(0.05, 0.05, 0.05, 0.92, TOP, 0.45, 0x8d939e, { seg: 16 });          // arm rest post
    for (const s of [-1, 1]) g.cyl(0.08, 0.08, 0.06, s * 0.98, 0, s * 0.66, 0x22242a, { seg: 16 });   // feet (hidden mostly)
  }, 0x444444, false, 'metal'));
  grp.add(E.mesh(g => {
    g.cyl(0.07, 0.07, 0.02, -0.9, TOP, 0.62, 0x2a2c31, { seg: 20 });          // speed selector ring
    g.rbox(0.06, 0.03, 0.02, 0.92, TOP + 0.05, 0.45, 0x22242a, { r: 0.008 });  // rest cradle pad
  }, 0x111111, false, 'rubber'));
  grp.add(decalMesh(0.6, 0.16, 400, (x, w, h) => { x.fillStyle = '#4a4f58'; x.font = FONT(44); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('TONEWELL', w / 2, h / 2 + 2); }, TOP + 0.003).translateX(0.55).translateZ(0.6));
  grp.add(decalMesh(0.36, 0.12, 300, (x, w, h) => { x.fillStyle = '#4a4f58'; x.font = FONT(30); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('33  45', w / 2, h / 2 + 2); }, TOP + 0.003).translateX(-0.86).translateZ(0.42));
  // power button and its lamp
  const power = E.mesh(g => { g.rcyl(0.08, 0.05, 0, 0, 0, 0xe9edf2, { b: 0.02 }); }, 0x555555, true, 'metal');
  power.position.set(-0.66, TOP, 0.62); power.name = 'power';
  grp.add(power);
  // the lamp: a dark green bead when off; on, it lights a clear green with a soft glow round it on the deck, so
  // it reads at a glance that the player has come on
  const lampMat = new THREE.MeshStandardMaterial({ color: 0x1f3a26, emissive: 0x3dff72, emissiveIntensity: 0, roughness: 0.3 });
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.038, 16, 10), lampMat); lamp.position.set(-0.5, TOP + 0.014, 0.66); lamp.userData.fx = true;
  grp.add(lamp);
  // (a green tint rather than added light: on the pale deck added light would only wash out to white)
  const haloMat = new THREE.MeshBasicMaterial({ map: lampGlow(), color: 0x2fe866, transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.34).rotateX(-Math.PI / 2), haloMat);
  halo.position.set(-0.5, TOP + 0.004, 0.66); halo.visible = false; halo.userData.fx = true; halo.raycast = () => {};
  grp.add(halo);
  const lampOn = v => { lampMat.emissiveIntensity = 4 * v; haloMat.opacity = 0.75 * v; halo.visible = v > 0.01; };
  // platter (its rubber mat on top), sitting on the hub
  const platter = new THREE.Group();
  platter.add(E.mesh(g => {
    g.cyl(0.66, 0.66, PLAT_H, 0, 0, 0, C.platter, { seg: 64 });
    for (let i = 0; i < 48; i++) { const a = i / 48 * Math.PI * 2; g.box(0.03, 0.03, 0.012, Math.cos(a) * 0.66, 0.025, Math.sin(a) * 0.66, 0xe9edf2, { ry: -a }); }   // strobe dots
  }, 0x444444, true, 'metal'));
  platter.add(E.mesh(g => { g.cyl(0.62, 0.62, 0.012, 0, PLAT_H, 0, C.mat, { seg: 64 }); g.cyl(0.018, 0.018, 0.1, 0, PLAT_H, 0, 0xe9edf2, { seg: 12 }); }, 0x111111, false, 'rubber'));
  platter.position.copy(PLATTER); platter.name = 'platter'; platter.userData.kind = 'platter';
  grp.add(platter);
  if (fixed) { const b = belt(E); b.position.copy(HUB); grp.add(b); }
  // tonearm: post, S-free straight arm, counterweight and headshell (origin at its pivot)
  const arm = new THREE.Group();
  arm.add(E.mesh(g => {
    g.cyl(0.04, 0.04, 0.27, 0, 0, 0, C.arm, { seg: 16 });
    g.beam([0, 0.25, -0.2], [0, 0.25, 0.9], 0.035, C.arm);
    g.cyl(0.07, 0.07, 0.14, 0, 0.25, -0.38, 0x8d939e, { rx: L, seg: 24 });
    g.rbox(0.13, 0.03, 0.2, 0, 0.2, 0.98, 0x8d939e, { r: 0.008 });
    g.beam([0.05, 0.225, 1.02], [0.11, 0.24, 1.0], 0.016, C.arm);           // finger lift
  }, 0x444444, true, 'metal'));
  arm.position.copy(PIVOT); arm.rotation.y = ARM_REST; arm.name = 'arm';
  const cart = stylus(E, !fixed); cart.position.set(0, 0.145, 0.98); cart.name = fixed ? 'stylusIn' : 'oldStylus';
  arm.add(cart);
  grp.add(arm);
  // the clear dust cover, hinged along the back
  const lid = new THREE.Group();
  const lidMat = new THREE.MeshStandardMaterial({ color: 0xe3edf2, transparent: true, opacity: 0.22, roughness: 0.05, metalness: 0, depthWrite: false });
  for (const [w, h, d, x, y, z] of [[2.18, 0.02, 1.58, 0, 0.4, 0.79], [2.18, 0.42, 0.02, 0, 0, 1.57], [2.18, 0.42, 0.02, 0, 0, 0.01], [0.02, 0.42, 1.58, -1.08, 0, 0.79], [0.02, 0.42, 1.58, 1.08, 0, 0.79]]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z), lidMat);
    m.userData.noGlow = true; m.renderOrder = 4;
    lid.add(m);
  }
  lid.add(E.mesh(g => {
    for (const s of [-1, 1]) g.rbox(0.14, 0.06, 0.05, s * 0.7, -0.01, -0.02, 0x8d939e, { r: 0.01 });   // hinges
    g.rbox(0.3, 0.05, 0.04, 0, 0.02, 1.59, 0x8d939e, { r: 0.012 });                                    // front lip to lift it by
  }, 0x444444, false, 'metal'));
  lid.position.set(0, TOP, -0.79); lid.name = 'lid';
  grp.add(lid);
  grp.userData = { platter, arm, lid, lampMat, lampOn, power };
  return grp;
}

const playerView = { persp: true, margin: 1.12 };
function playerFrame(ctx, E) {
  // Reserve space for the open lid, parked record and platter, and stylus tools.
  const corners = E.portrait
    ? [[-1.43, 0, -0.95], [1.53, 0, -0.95], [-1.43, 0.2, 3.34], [1.53, 0.2, 3.34]]
    : [[-3.16, 0.2, -1.69], [3.10, 0.2, -1.69], [-3.16, 0.2, 1.33], [3.10, 0.2, 1.33]];
  return [...corners, [-1.15, 1.92, -0.4], [1.15, 1.92, -0.4]]
    .map(at => ctx.root.localToWorld(V(...at)));
}

function stylusFrame(ctx, E) {
  if (!E.portrait && !E.mobile) return playerFrame(ctx, E);
  const { parent, pos } = ctx.slots.stylusSlot;
  const tip = [-0.28, 0.28].flatMap(x => [-0.25, 0.32].map(z =>
    parent.localToWorld(pos.clone().add(V(x, 0.12, z)))));
  const [x, z] = E.portrait ? [0.1, 2.95] : [2.45, 0.05];
  return [...tip, ...[-0.22, 0.22].flatMap(dx => [-0.23, 0.23].map(dz =>
    ctx.root.localToWorld(V(x + dx, 0.09, z + dz))))];
}

export default {
  id: 'record',
  name: 'Record Player',
  memory: { name: 'Record Player', note: 'A little crackle before the music made everything feel special.' },   // the workshop journal's page for it
  benchScale: 0.8,
  view: { az: 0, pol: 0.62, polPortrait: 0.5 },

  build(E, fixed) {
    const root = new THREE.Group(), obj = new THREE.Group();
    root.add(obj);
    const pl = player(E, fixed), vinyl = new THREE.Group(), slv = sleeve(E), rec = record(E, !fixed);
    pl.name = 'player'; vinyl.name = 'vinyl'; slv.name = 'sleeve'; rec.name = 'record';
    slv.position.set(-0.75, 0, 0);
    vinyl.add(slv);
    if (fixed) { rec.position.set(0, PLAT_H + 0.012, 0); pl.userData.platter.add(rec); }
    else { rec.position.set(-0.75, 0.012, 0); vinyl.add(rec); }
    obj.add(pl, vinyl);
    pl.position.set(0.3, 0, -0.35);
    vinyl.position.set(1.0, 0, 1.2); vinyl.rotation.y = -0.06;      // the sleeve lies in front of the player on the bench
    const nodes = { main: obj, player: pl, vinyl, sleeve: slv, record: rec, ...pl.userData };
    pl.traverse(o => { if (o.name && !nodes[o.name]) nodes[o.name] = o; });
    rec.userData.dirt.forEach((m, i) => { nodes['dirt' + i] = m; });
    pl.userData.platter.userData.spinner = true;   // (and the record on it) turning on its own axis: its shadow does not change, so it never asks for the shadows to be redrawn (engine _shadows)
    const ctx = {
      root, nodes, loose: new Set(), home: {},
      focus: ['main'],
      shadows: ['player', 'vinyl'],
      slots: {
        beltSlot: { parent: pl, pos: HUB.clone().setY(TOP + 0.005), quat: Q(), kind: 'belt' },
        platterSlot: { parent: pl, pos: PLATTER, quat: Q(), kind: 'platter' },
        stylusSlot: { parent: pl.userData.arm, pos: V(0, 0.145, 0.98), quat: Q(), kind: 'stylus' },
        recordSlot: { parent: pl.userData.platter, pos: V(0, PLAT_H + 0.012, 0), quat: Q(), kind: 'record' },
      },
      spin: 0,
      update(dt) { pl.userData.platter.rotation.y -= dt * ctx.spin; },
      dispose() { ctx.vinyl?.stop(); },
    };
    return ctx;
  },

  arrangePlay(ctx) {
    const { player: pl, vinyl } = ctx.nodes;
    vinyl.position.set(0, 0, 0); vinyl.rotation.set(0, 0, 0);
    pl.position.set(9, 0, 0); pl.rotation.set(0, 0, 0); pl.visible = false;
  },

  tools(E, ctx) {
    const parts = { cloth: cloth(E), tray: tray(E, 0.9, 0.7), belt: belt(E), newStylus: stylus(E, false) };
    for (const [k, o] of Object.entries(parts)) { o.name = k; ctx.nodes[k] = o; ctx.root.add(o); }
    for (const k of ['cloth', 'belt', 'newStylus']) ctx.loose.add(k);
    return Object.keys(parts);
  },

  layout(portrait) {
    return portrait ? {
      cloth: [0.7, 0, 1.3, 0.2], belt: [-0.95, 0, 2.95], newStylus: [0.1, 0.0, 2.95, 0.5], tray: [1.05, 0, 2.95],
    } : {
      cloth: [0.75, 0, 1.4, 0.15], belt: [2.6, 0, -0.85], newStylus: [2.45, 0, 0.05, 0.5], tray: [2.6, 0, 0.95],
    };
  },

  steps: [
    // the hand shows at once (teach): sliding the record out of its sleeve is not obvious from the sleeve alone
    { t: 'pull', item: 'record', dir: [1, 0, 0], dist: 0.7, sound: 'slide', rest: [0.72, 0.012, 0], focus: ['vinyl', 'cloth'], teach: true },
    { t: 'rub', item: 'record', tool: 'cloth', dirt: ['dirt0', 'dirt1', 'dirt2', 'dirt3', 'dirt4'], px: 650, focus: ['vinyl', 'cloth'] },
    ...[
      {
        // the clean record is set aside, the sleeve is put away and the record player comes in
        t: 'auto',
        async run(ctx, E) {
          const { record: rec, sleeve: slv, player: pl, cloth: cl } = ctx.nodes;
          ctx.loose.delete('cloth'); delete ctx.home.cloth; cl.userData.frameBox = null;
          E.move(cl, { pos: cl.position.clone().add(V(7, 0, 0)), dur: 0.5, ez: ease.in }).then(() => { cl.visible = false; });
          E.move(slv, { pos: slv.position.clone().add(V(-8, 0, 0)), dur: 0.55, ez: ease.in }).then(() => { slv.visible = false; });
          ctx.portraitPlay = E.portrait;
          sfx.slide();
          ctx.root.attach(rec);
          await E.move(rec, { pos: E.portrait ? V(-0.75, 0.0, 1.75) : V(-2.45, 0, 0.6), dur: 0.55, arc: 0.4 });
          ctx.loose.add('record'); ctx.home.record = homeOf(ctx, rec);
          rec.userData.frameBox = E.bounds([rec]).clone();
          pl.visible = true;
          sfx.whoosh();
          await E.move(pl, { pos: V(0, 0, 0), dur: 0.6, ez: ease.out });
          E.squash(pl, 0.05);
        },
      },
      {
        t: 'tap', item: 'lid', press: false,
        async run(ctx, E) { sfx.open(); await E.tween(0.5, t => { ctx.nodes.lid.rotation.x = -1.25 * t; }, ease.out); },
      },
      {
        t: 'pull', item: 'platter', dir: [0, 1, 0], dist: 0.4, sound: 'open',
        before: (ctx, E, r) => { r.step.rest = E.portrait ? [0.85, 0, 1.75] : [-2.45, 0, -1.0]; },
        after: (ctx) => loosen(ctx, 'platter'),
      },
      { t: 'place', items: ['belt'], slots: ['beltSlot'], onSnap: () => sfx.click() },
      { t: 'place', items: ['platter'], slots: ['platterSlot'], onSnap: () => sfx.drop() },
      { t: 'remove', item: 'oldStylus', to: 'tray', at: [0, 0.06, 0], atRot: [0, 0.5, 0] },
      { t: 'place', items: ['newStylus'], slots: ['stylusSlot'], focus: stylusFrame, onSnap: () => sfx.click() },
      { t: 'place', items: ['record'], slots: ['recordSlot'], onSnap: () => sfx.drop() },
      {
        // swing the tonearm across: drag its head round the pivot until the needle is over the lead-in groove
        t: 'turn', item: 'arm', axis: 'y', at: [0, 0, 0], dir: 1, sign: -1, turns: (ARM_PLAY - ARM_REST) / (Math.PI * 2), tickEvery: 0.2, sound: 'tick',
        after: async (ctx, E) => {
          const arm = ctx.nodes.arm, y0 = arm.position.y;
          await E.tween(0.35, t => { arm.position.y = y0 - 0.03 * t; }, ease.inOut);
          sfx.click();
        },
      },
      {
        t: 'tap', item: 'power', depth: 0.02,
        async run(ctx, E) {
          const { player: pl } = ctx.nodes;
          await E.tween(0.8, t => { ctx.spin = 3.5 * t; pl.userData.lampOn(Math.min(1, t * 3)); });
          ctx.vinyl = sfx.vinyl();
          const at = pl.localToWorld(PLATTER.clone().setY(0.6));
          notes(E, at, 5, [0xffd36a, 0xe8603c, 0xfff6e6]);
          await E.wait(0.35);
        },
      },
    ].map(step => ({ ...step, focus: step.focus ?? playerFrame, zoom: playerView, dim: false })),
  ],

  returnToShelf(ctx) { ctx.vinyl?.fade(0.6); },

  tapHome(ctx, E, fixed) {
    return hop(ctx, E, fixed, () => {
      ctx.vinyl?.stop();
      const preview = ctx.vinyl = sfx.vinyl(true);
      E.wait(1.6).then(() => {
        if (ctx.vinyl !== preview) return;
        preview?.stop();
        ctx.vinyl = null;
      });
      const on = ctx.nodes.player.userData.lampOn;
      ctx.spin = 3.5; on(1);
      E.wait(1.6).then(() => E.tween(0.6, t => { ctx.spin = 3.5 * (1 - t); on(1 - t); }));
    });
  },
};
