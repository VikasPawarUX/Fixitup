// Level 2 — Mixtape + Tape Player (connected objects).
// Wipe and rewind the tape, slide it aside, then fix the player (cover, batteries), insert the tape, shut the door
// and press Play.
import { THREE } from '../kit.js';
import { V, ease } from '../engine.js';
import { sfx } from '../sfx.js';
import { decalMesh, dustTexture } from '../materials.js';
import { cloth } from './parts.js';


// an ivory mixtape with a hand-labelled sticker, and a tomato-red player with a brushed aluminium deck
const C = {
  shell: 0xefe8db, shellSeam: 0xc9c0b0, window: 0x2a2c33, tapeBrown: 0x4a2e22, hub: 0xf6f4ef,
  body: 0xd8443a, bodyDark: 0xb0342c, alu: 0xc9ced6, aluDark: 0x9aa1ab, well: 0x1f2126, green: 0x3fbf62, blue: 0x3d8de0,
  battery: 0x1f2024, copper: 0xd9822f, old: 0x8f8a7c, crust: 0xd8e6b8, cloth: 0x4fb2e6, pencil: 0xf2b630,
};
const Q = (x = 0, y = 0, z = 0) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z));
const WELL = V(0, 0.36, -0.2), BAT = { a: V(-0.36, 0.36, 0.83), b: V(0.36, 0.36, 0.83) }, COVER = V(0, 0.36, 0.83);
const HUB = { L: V(-0.3, 0.12, -0.02), R: V(0.3, 0.12, -0.02) };
const L = Math.PI / 2;
const FONT = px => `${px}px "Lilita One", system-ui, sans-serif`;

function cassette(E, fixed) {
  const grp = new THREE.Group();
  // two-part shell: crisp moulding, a seam around the middle, the tape-head bump on the bottom edge
  grp.add(E.mesh(g => {
    g.rbox(1.3, 0.055, 0.85, 0, 0, 0, C.shell, { r: 0.018 });
    g.rbox(1.296, 0.008, 0.846, 0, 0.055, 0, C.shellSeam, { r: 0.016 });
    g.rbox(1.3, 0.057, 0.85, 0, 0.063, 0, C.shell, { r: 0.018 });
    g.prism([[-0.42, 0], [0.42, 0], [0.34, 0.14], [-0.34, 0.14]], 0.03, 0, 0.105, 0.29, 0xe4dccd, { rx: -L, bevel: 0.006 });
    for (const x of [-0.2, 0, 0.2]) g.rbox(0.08, 0.01, 0.05, x, 0.12, 0.38, 0x23252b, { r: 0.004 });   // head openings
    for (const x of [-0.45, 0.45]) g.cyl(0.035, 0.035, 0.012, x, 0.12, 0.37, 0x23252b);                // drive holes
  }, 0x6a6050, true, 'plastic'));
  grp.add(E.mesh(g => {
    for (const [x, z] of [[-0.6, -0.37], [0.6, -0.37], [-0.6, 0.37], [0.6, 0.37], [0, 0.36]]) { g.rcyl(0.026, 0.008, x, 0.12, z, 0xb8bec8, { b: 0.004, seg: 16 }); g.box(0.03, 0.004, 0.006, x, 0.128, z, 0x50555e); }
  }, 0x333333, false, 'metal'));
  // the smoky window over the two spools
  grp.add(E.mesh(g => { g.rbox(0.84, 0.006, 0.3, 0, 0.12, -0.02, C.window, { r: 0.06 }); }, 0x111111, false, 'gloss'));
  // the hand-written sticker
  grp.add(decalMesh(1.18, 0.66, 400, (x, w, h) => {
    const r = 18; x.fillStyle = '#fff7e6';
    x.beginPath(); x.roundRect(0, 0, w, h, r); x.fill();
    x.fillStyle = '#ff6f61'; x.fillRect(0, h * 0.06, w, h * 0.07);
    x.fillStyle = '#ffc23d'; x.fillRect(0, h * 0.13, w, h * 0.05);
    x.fillStyle = '#2ab3a6'; x.fillRect(0, h * 0.18, w, h * 0.05);
    x.globalCompositeOperation = 'destination-out';
    x.beginPath(); x.roundRect(w / 2 - 0.43 * 400, h * 0.25, 0.86 * 400, 0.32 * 400, 0.07 * 400); x.fill();
    x.globalCompositeOperation = 'source-over';
    x.fillStyle = '#3a2a2a'; x.font = FONT(44); x.textBaseline = 'middle'; x.fillText('A', 26, h * 0.42);
    x.font = `italic ${FONT(40)}`; x.textAlign = 'center'; x.fillStyle = '#2b3a8a'; x.fillText('Summer Mix ’89', w / 2, h * 0.86);
    x.strokeStyle = 'rgba(43,58,138,.35)'; x.lineWidth = 2; x.beginPath(); x.moveTo(w * 0.12, h * 0.93); x.lineTo(w * 0.88, h * 0.93); x.stroke();
  }, 0.1275));
  const hubs = {};
  for (const k of ['L', 'R']) {
    // the tape pack (fuller on the left before rewinding) with a toothed white hub
    const h = E.mesh(g => {
      g.cyl(k === 'L' ? 0.13 : 0.09, k === 'L' ? 0.13 : 0.09, 0.006, 0, 0, 0, C.tapeBrown, { seg: 40 });
      g.cyl(0.062, 0.062, 0.012, 0, 0.002, 0, C.hub, { seg: 32 });
      g.cyl(0.035, 0.035, 0.014, 0, 0.002, 0, 0x3a3d46, { seg: 24 });
      for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; g.box(0.012, 0.016, 0.022, Math.cos(a) * 0.03, 0.002, Math.sin(a) * 0.03, C.hub, { ry: -a }); }
    }, 0x3a2a20, false, 'gloss');
    h.position.copy(HUB[k]).setY(0.124);
    grp.add(h); hubs[k] = h;
  }
  // the unspooled tape loop hanging out of the bottom edge
  const loop = E.mesh(g => {
    g.tube([[-0.2, 0, 0], [-0.38, -0.03, 0.3], [-0.15, -0.05, 0.62], [0.2, -0.05, 0.55], [0.36, -0.03, 0.25], [0.2, 0, 0]], 0.012, C.tapeBrown, { seg: 60, caps: false, s: [1, 0.25, 1] });
  }, 0x2a1a10, false, 'gloss');
  loop.position.set(0, 0.05, 0.43);
  loop.visible = !fixed;
  grp.add(loop);
  // dust smudges (each fades on its own as it is wiped)
  const dirt = [];
  if (!fixed) {
    const tx = dustTexture();
    for (const [x, z, s] of [[-0.35, -0.2, 0.42], [0.1, 0.15, 0.48], [0.4, -0.25, 0.36], [-0.05, -0.28, 0.32], [0.42, 0.2, 0.3], [-0.4, 0.2, 0.34]]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(s, s * 0.8).rotateX(-L), new THREE.MeshStandardMaterial({ map: tx, transparent: true, opacity: 0.95, depthWrite: false, roughness: 1 }));
      m.position.set(x, 0.128 + dirt.length * 0.0006, z);
      m.rotation.y = (x * 7 + z * 3) % 1;
      m.renderOrder = 1;
      grp.add(m); dirt.push(m);
    }
  }
  grp.userData = { hubs, loop, dirt, kind: 'cassette' };
  return grp;
}

// an AA cell lying on its side, centred on its spot (old: dull and corroded)
function battery(E, old = false) {
  const b = new THREE.Group();
  const shift = m => { m.geometry.translate(-0.26, 0.07, 0); m.userData.lines?.translate(-0.26, 0.07, 0); return m; };
  b.add(shift(E.mesh(g => {
    g.rcyl(0.07, 0.38, 0, 0, 0, old ? C.old : C.battery, { rz: -L, b: 0.012 });
    g.rcyl(0.07, 0.12, 0.38, 0, 0, old ? 0x9a7a52 : C.copper, { rz: -L, b: 0.012 });
  }, 0x111111, true, 'gloss')));
  b.add(shift(E.mesh(g => {
    g.cyl(0.028, 0.028, 0.04, 0.5, 0, 0, old ? 0x9a9488 : 0xd7dce8, { rz: -L });
    g.cyl(0.05, 0.05, 0.01, -0.005, 0, 0, old ? 0x9a9488 : 0xc9ced6, { rz: -L });
  }, 0x333333, false, 'metal')));
  if (old) b.add(shift(E.mesh(g => {
    // dried leak: flat crusty blobs sitting on the barrel's curve, gathered toward the + end where it seeped out
    for (const [x, z, r] of [[0.1, 0.03, 0.03], [0.22, -0.035, 0.026], [0.31, 0.04, 0.027], [0.42, -0.015, 0.025], [0.47, 0.035, 0.02]]) {
      const y = Math.sqrt(0.07 ** 2 - z * z);
      g.sph(r, x, y - r * 0.2, z, C.crust, { s: [1, 0.45, 1], rx: Math.atan2(z, y) });
    }
  }, 0x5a6a40, false, 'rubber')));
  b.userData.kind = old ? 'old' : 'battery';
  return b;
}

function player(E, fixed) {
  const grp = new THREE.Group();
  // the body: a crisp red moulding with a seam, rubber side grips and an aluminium deck plate
  grp.add(E.mesh(g => {
    g.rbox(1.8, 0.16, 2.4, 0, 0, 0, C.body, { r: 0.04 });
    g.rbox(1.79, 0.01, 2.39, 0, 0.16, 0, C.bodyDark, { r: 0.04 });
    g.rbox(1.8, 0.19, 2.4, 0, 0.17, 0, C.body, { r: 0.04 });
    g.rbox(0.3, 0.06, 0.18, -0.15, 0.36, -1.0, C.bodyDark, { r: 0.015 });              // a third key, stop
  }, 0x5a1410, false, 'plastic'));
  grp.add(E.mesh(g => {
    for (const s of [-1, 1]) for (let i = 0; i < 9; i++) g.rbox(0.03, 0.22, 0.05, s * 0.905, 0.07, -0.8 + i * 0.2, 0x2a2b30, { r: 0.012 });
    g.rbox(1.62, 0.008, 1.14, 0, 0.358, WELL.z, C.well, { r: 0.03 });                   // the tape well floor
    g.rbox(1.56, 0.008, 0.56, 0, 0.358, COVER.z, C.well, { r: 0.03 });                  // the battery bay floor
    g.cyl(0.06, 0.06, 0.03, 0.7, 0.36, -1.02, 0x15161a);                                // headphone socket
  }, 0x0a0a0a, false, 'rubber'));
  grp.add(E.mesh(g => {
    g.rbox(1.7, 0.012, 0.36, 0, 0.36, -1.0, C.alu, { r: 0.02 });                       // brushed deck plate behind the keys
    for (const x of [-0.45, 0.45]) { g.cyl(0.03, 0.03, 0.08, x, 0.36, WELL.z + 0.37, C.alu, { seg: 16 }); }   // capstans
    g.rbox(0.18, 0.08, 0.06, 0, 0.36, WELL.z + 0.46, C.aluDark, { r: 0.012 });           // the play head
    for (const x of [-0.3, 0.3]) { g.cyl(0.04, 0.04, 0.05, x, 0.36, WELL.z - 0.02, C.alu, { seg: 20 }); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; g.box(0.012, 0.05, 0.02, x + Math.cos(a) * 0.04, 0.36, WELL.z - 0.02 + Math.sin(a) * 0.04, C.alu, { ry: -a }); } }
    for (const x of [-0.72, 0.72]) for (let k = 0; k < 4; k++) g.ring(0.045, 0.008, x, 0.43, COVER.z - 0.05 + k * 0.03, C.alu, { ry: L });   // battery springs
  }, 0x555555, false, 'metal'));
  // printed deck: brand, function names, battery polarity
  grp.add(decalMesh(1.7, 0.36, 400, (x, w, h) => {
    x.textBaseline = 'middle'; x.font = FONT(20); x.fillStyle = '#5a5f68'; x.textAlign = 'center';
    x.fillText('EJECT', w * 0.18, h * 0.88); x.fillText('STOP', w * 0.41, h * 0.88); x.fillText('PLAY', w * 0.68, h * 0.88);
  }, 0.373).translateZ(-1.0));
  const play = E.mesh(g => {
    g.rbox(0.34, 0.06, 0.18, 0, 0, 0, C.green, { r: 0.015 });
    g.prism([[-0.04, -0.05], [-0.04, 0.05], [0.06, 0]], 0.01, 0, 0.065, 0, 0xffffff, { rx: -L });
  }, 0x1f6a30, true, 'gloss');
  play.position.set(0.3, 0.36, -1.0);
  const eject = E.mesh(g => {
    g.rbox(0.26, 0.06, 0.18, 0, 0, 0, C.blue, { r: 0.015 });
    g.prism([[-0.05, 0.0], [0.05, 0.0], [0, 0.05]], 0.01, 0, 0.065, 0.01, 0xffffff, { rx: -L });
    g.box(0.1, 0.006, 0.018, 0, 0.065, 0.045, 0xffffff);
  }, 0x1a4a80, true, 'gloss');
  eject.position.set(-0.55, 0.36, -1.0);
  // cassette door: hinged on its far edge, a smoked window in a red frame
  const door = new THREE.Group();
  door.position.set(0, 0.36, WELL.z - 0.57);
  door.add(E.mesh(g => {
    g.rbox(1.64, 0.12, 0.12, 0, 0, 0.06, C.body, { r: 0.02 });
    g.rbox(1.64, 0.12, 0.12, 0, 0, 1.08, C.body, { r: 0.02 });
    for (const s of [-1, 1]) g.rbox(0.12, 0.12, 1.14, s * 0.76, 0, 0.57, C.body, { r: 0.02 });
    g.rbox(0.3, 0.03, 0.06, 0.45, 0.12, 1.1, C.bodyDark, { r: 0.01 });                     // finger lip
  }, 0x5a1410, true, 'plastic'));
  const glass = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.015, 0.92), new THREE.MeshStandardMaterial({ color: 0x3a2a30, transparent: true, opacity: 0.38, roughness: 0.06, metalness: 0, depthWrite: false, envMapIntensity: 1.6 }));
  glass.position.set(0, 0.11, 0.57);
  glass.userData.fx = true;
  door.add(glass);
  door.add(decalMesh(1.4, 0.2, 400, (x, w, h) => { x.fillStyle = 'rgba(255,240,230,.75)'; x.font = FONT(22); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('AUTO REVERSE  ·  STEREO', w / 2, h / 2); }, 0.121).translateZ(0.06));
  door.add(decalMesh(0.9, 0.2, 400, (x, w, h) => { x.fillStyle = 'rgba(255,244,236,.92)'; x.font = `italic ${FONT(58)}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('Tapemate', w / 2, h * 0.55); }, 0.121).translateZ(1.08).translateX(-0.48));
  // battery cover: ridged for the thumb, an arrow to show it slides
  const cover = new THREE.Group();
  cover.add(E.mesh(g => {
    g.rbox(1.56, 0.06, 0.56, 0, 0.14, 0, C.body, { r: 0.015 });
    for (let i = 0; i < 5; i++) g.rbox(0.9, 0.012, 0.03, 0, 0.2, -0.05 + i * 0.05, C.bodyDark, { r: 0.006 });
  }, 0x5a1410, true, 'plastic'));
  cover.add(decalMesh(1.5, 0.5, 300, (x, w, h) => {
    x.fillStyle = 'rgba(255,240,230,.85)'; x.font = FONT(26); x.textBaseline = 'middle';
    x.fillText('OPEN', w * 0.06, h * 0.22);
    const ax = w * 0.27; x.beginPath(); x.moveTo(ax - 8, h * 0.1); x.lineTo(ax + 8, h * 0.1); x.lineTo(ax + 8, h * 0.28); x.lineTo(ax + 18, h * 0.28); x.lineTo(ax, h * 0.42); x.lineTo(ax - 18, h * 0.28); x.lineTo(ax - 8, h * 0.28); x.fill();
  }, 0.2015));
  cover.position.copy(COVER);
  cover.userData.kind = 'cover';
  play.name = 'play'; eject.name = 'eject'; door.name = 'door'; cover.name = 'cover';
  grp.add(play, eject, door, cover);
  grp.userData = { play, eject, door, cover, glass };
  if (fixed) for (const k of ['a', 'b']) { const b = battery(E); b.position.copy(BAT[k]); grp.add(b); }
  else { const old = battery(E, true); old.position.copy(BAT.a); old.name = 'oldBattery'; grp.add(old); grp.userData.old = old; }
  return grp;
}

// floating music notes
const noteGeo = (() => { let g = null; return E => g ??= E.mesh(k => { k.sph(0.07, 0, 0, 0, 0xffffff, { s: [1.2, 0.9, 0.6] }); k.box(0.022, 0.24, 0.022, 0.07, 0, 0, 0xffffff); k.box(0.1, 0.03, 0.022, 0.11, 0.21, 0, 0xffffff, { rz: -0.4 }); }).geometry; })();
function notes(E, at, n = 5) {
  const cols = [0xff78a8, 0xffd23f, 0x5aa8ff, 0x47d36f, 0xb38cff];
  for (let i = 0; i < n; i++) {
    E.wait(i * 0.38).then(() => {
      const m = new THREE.Mesh(noteGeo(E), new THREE.MeshBasicMaterial({ color: cols[i % cols.length], transparent: true }));
      const p0 = at.clone().add(V((Math.random() - 0.5) * 0.8, 0.3, (Math.random() - 0.5) * 0.4));
      m.position.copy(p0); m.scale.setScalar(0.01);
      E.scene.add(m);
      E.tween(1.6, t => {
        m.position.set(p0.x + Math.sin(t * 6 + i) * 0.15, p0.y + t * 1.3, p0.z);
        m.scale.setScalar(Math.min(1, t * 5) * 1.1);
        m.quaternion.copy(E.cam.quaternion);
        m.material.opacity = t > 0.7 ? (1 - t) / 0.3 : 1;
      }).then(() => { E.scene.remove(m); m.material.dispose(); });
    });
  }
}

const handoffView = { persp: true, margin: 1.1 };
const tapePark = (ctx, E) => E.portrait ? ctx.lay(-0.6, 0, 2.75) : ctx.lay(-2.3, 0, 0);
function handoffFrame(ctx, E) {
  const corners = E.portrait
    ? [[-1.12, 0, -1.22], [1.12, 0.52, 1.20], [-1.04, 0, 3.52], [1.06, 0.18, 3.52]]
    : [[-3.0, 0, -1.22], [0.94, 0.52, 1.20], [-0.95, 0, -1.22], [2.86, 0.18, 1.22]];
  return corners.map(at => ctx.root.localToWorld(ctx.lay(...at)));
}

export default {
  id: 'cassette',
  name: 'Mixtape Player',
  memory: { name: 'Cassette Player', note: 'When making a playlist meant recording your favourite songs onto a tape.' },   // the workshop journal's page for it
  // the same elevated workbench view as every repair
  view: { az: 0, pol: 0.42, polPortrait: 0.36 },

  build(E, fixed) {
    const root = new THREE.Group(), obj = new THREE.Group();
    root.add(obj);
    const tape = cassette(E, fixed), pl = player(E, fixed);
    tape.name = 'cassette'; pl.name = 'player';
    obj.add(pl);
    if (fixed) { pl.add(tape); tape.position.copy(WELL); }
    else { obj.add(tape); tape.position.set(-0.45, 0, 1.55); tape.rotation.y = 0.22; pl.position.set(0.2, 0, -0.35); }
    const nodes = { main: obj, cassette: tape, player: pl, ...pl.userData, hubL: tape.userData.hubs.L, hubR: tape.userData.hubs.R };
    nodes.dust = tape; nodes.dirt = tape.userData.dirt;
    tape.userData.dirt.forEach((m, i) => { nodes['dirt' + i] = m; });
    if (pl.userData.old) nodes.oldBattery = pl.userData.old;
    let spin = 0;
    for (const h of Object.values(tape.userData.hubs)) h.userData.spinner = true;   // turning on its own axis: its shadow does not change, so it never asks for the shadows to be redrawn (engine _shadows)
    const ctx = {
      root, nodes, loose: new Set(), home: {},
      focus: ['main'],
      shadows: fixed ? ['player'] : ['cassette', 'player'],
      slots: {
        hub: { parent: tape, pos: HUB.L.clone().setY(0.1), quat: Q(), kind: 'pencil' },
        batA: { parent: pl, pos: BAT.a, quat: Q(), kind: 'battery' },
        batB: { parent: pl, pos: BAT.b, quat: Q(), kind: 'battery' },
        coverSlot: { parent: pl, pos: COVER, quat: Q(), kind: 'cover' },
        well: { parent: pl, pos: WELL, quat: Q(), kind: 'cassette' },
      },
      playing: fixed ? 0.4 : 0,
      update(dt) {
        spin += dt * (ctx.playing ? 6 * ctx.playing : 0);
        tape.userData.hubs.L.rotation.y = spin; tape.userData.hubs.R.rotation.y = spin;
      },
      // the dust smudges share one texture drawn for this visit: free it with the level (wiped or not)
      dispose() { tape.userData.dirt[0]?.material.map?.dispose(); },
    };
    return ctx;
  },

  arrangePlay(ctx) {
    const { cassette: tape, player: pl } = ctx.nodes;
    tape.position.set(0, 0, 0); tape.rotation.set(0, 0, 0);
    pl.position.set(8, 0, 0); pl.visible = false;
  },

  tools(E, ctx) {
    const { nodes } = ctx;
    nodes.cloth = cloth(E, C.cloth);                       // the shared soft folded cleaning cloth
    // a hexagonal pencil: lacquered barrel, sharpened wood, aluminium ferrule, pink eraser (its tip is the origin)
    const pencil = nodes.pencil = new THREE.Group();
    pencil.add(E.mesh(g => {
      g.cyl(0.016, 0.002, 0.04, 0, 0, 0, 0x2b2d33, { seg: 12 });                         // graphite point
      g.cyl(0.055, 0.016, 0.13, 0, 0.035, 0, 0xe8c79a, { seg: 6 });                       // the sharpened wood, as wide as the barrel where they meet
      g.cyl(0.055, 0.055, 0.8, 0, 0.165, 0, C.pencil, { seg: 6 });
    }, 0x7a5010, true, 'gloss'));
    pencil.add(E.mesh(g => { g.cyl(0.058, 0.058, 0.07, 0, 0.965, 0, 0xc9ced6); for (let i = 0; i < 3; i++) g.ring(0.059, 0.004, 0, 0.98 + i * 0.02, 0, 0xa9aeb6, { rx: L }); }, 0x444444, false, 'metal'));
    pencil.add(E.mesh(g => { g.rcyl(0.055, 0.1, 0, 1.035, 0, 0xf28aa0, { b: 0.025 }); }, 0x7a3040, false, 'rubber'));
    pencil.userData.held = Q(-0.3, 0, 0.25);
    pencil.userData.kind = 'pencil';
    nodes.bat1 = battery(E); nodes.bat2 = battery(E);
    // the same orange parts bin as the console's
    nodes.tray = E.mesh(g => {
      g.rbox(1.0, 0.05, 0.8, 0, 0, 0, 0xe2702c, { r: 0.02 });
      for (const s of [-1, 1]) g.rbox(1.0, 0.16, 0.05, 0, 0, s * 0.375, 0xec7b33, { r: 0.018 });
      for (const s of [-1, 1]) g.rbox(0.05, 0.16, 0.8, s * 0.475, 0, 0, 0xec7b33, { r: 0.018 });
    }, 0x6a2a08, false, 'plastic');
    const names = ['cloth', 'pencil', 'bat1', 'bat2', 'tray'];
    for (const k of names) { nodes[k].name = k; ctx.root.add(nodes[k]); }
    for (const k of ['cloth', 'pencil', 'bat1', 'bat2']) ctx.loose.add(k);
    return names;
  },

  layout(portrait) {
    // on a narrow screen the cassette parks upright on the left below the battery cover's resting spot, the new
    // batteries and the tray on the right, so nothing overlaps and the player stays in the middle
    return portrait ? {
      cloth: [-0.55, 0, 2.0], pencil: [1.0, 0.055, 1.65, 0, 0, L], bat1: [0.47, 0, 2.17], bat2: [0.47, 0, 2.47], tray: [0.5, 0, 3.1],
    } : {
      cloth: [-2.3, 0, -0.6], pencil: [-1.75, 0.055, 0.55, 0, 0, L], bat1: [2.2, 0, -0.75], bat2: [2.2, 0, -0.4], tray: [2.3, 0, 0.6],
    };
  },

  steps: [
    { t: 'rub', item: 'cassette', tool: 'cloth', dirt: ['dirt0', 'dirt1', 'dirt2', 'dirt3', 'dirt4', 'dirt5'], px: 700, focus: ['cassette', 'cloth'] },
    { t: 'place', items: ['pencil'], slots: ['hub'], teach: true, focus: ['cassette', 'pencil'] },
    {
      // the pencil turns with the player's circling (clockwise, a turn and a half) and winds the loose tape back in
      t: 'turn', item: 'pencil', dir: 1, turns: 1.5, anywhere: true, sound: 'rewind', tickEvery: 0.22, focus: ['cassette'], zoom: { margin: 1.5 },
      onProgress(p, ctx, acc) {
        const { cassette: tape } = ctx.nodes, h = tape.userData.hubs;
        h.r0 ??= [h.L.rotation.y, h.R.rotation.y];
        h.L.rotation.y = h.r0[0] - acc; h.R.rotation.y = h.r0[1] - acc;
        const loop = tape.userData.loop, k = Math.max(0.001, 1 - p);
        loop.scale.set(0.6 + 0.4 * k, 1, k);
      },
      async after(ctx, E, r) {
        const { pencil, cassette: tape } = ctx.nodes;
        tape.userData.loop.visible = false;
        sfx.sparkle();
        E.ripple(tape.getWorldPosition(V()).add(V(0, 0.15, 0.4)), 0.3);
        pencil.userData.done = false;
        await r.home(pencil);
      },
    },
    {
      // the cassette is ready: it slides aside and the player comes in
      t: 'auto', focus: handoffFrame, zoom: handoffView, dim: false,
      async run(ctx, E, r) {
        const { cassette: tape, player: pl, cloth, pencil } = ctx.nodes;
        const park = tapePark(ctx, E);
        for (const o of [cloth, pencil]) {
          ctx.loose.delete(o.name); delete ctx.home[o.name]; o.userData.frameBox = null;
          E.move(o, { pos: o.position.clone().add(ctx.lay(o.position.dot(ctx.lay(1, 0, 0)) < 0.3 ? -6 : 6, 0, 0)), dur: 0.5, ez: ease.in }).then(() => { o.visible = false; });
        }
        sfx.slide();
        await E.move(tape, { pos: park, rot: [0, ctx.az + (E.portrait ? L : 0), 0], dur: 0.55, arc: 0.4 });
        ctx.root.attach(tape);
        ctx.loose.add('cassette');
        ctx.home.cassette = { pos: tape.position.clone(), quat: tape.quaternion.clone() };
        tape.userData.frameBox = E.bounds([tape]).clone();
        pl.visible = true;
        sfx.whoosh();
        await E.move(pl, { pos: V(0, 0, 0), dur: 0.6, ez: ease.out });
        E.squash(pl, 0.05);
      },
    },
    {
      // teach: the hand shows the pull at once (only the second level: nobody should be left wondering what to do)
      t: 'pull', item: 'cover', dir: [0, 0, 1], dist: 0.55, sound: 'slide', rest: [0, 0, 1.62], teach: true, focus: handoffFrame, zoom: handoffView, dim: false,
      after: (ctx, E) => { ctx.loose.add('cover'); ctx.home.cover = { pos: ctx.root.worldToLocal(ctx.nodes.cover.getWorldPosition(V())), quat: ctx.nodes.cover.quaternion.clone() }; },
    },
    { t: 'remove', item: 'oldBattery', to: 'tray', at: [0, 0.06, 0], atRot: [0, 0.4, 0], teach: true, focus: ['player', 'tray'] },
    { t: 'place', items: ['bat1', 'bat2'], slots: ['batA', 'batB'], focus: ['player', 'bat1', 'bat2'] },
    { t: 'place', items: ['cover'], slots: ['coverSlot'], teach: true, focus: ['player', 'cover'] },
    {
      t: 'tap', item: 'eject', focus: ['player', 'cassette'],
      async run(ctx, E) {
        const { door } = ctx.nodes;
        sfx.open();
        await E.tween(0.4, t => { door.rotation.x = -1.15 * t; }, ease.back);
      },
    },
    { t: 'place', items: ['cassette'], slots: ['well'], teach: true, focus: ['player', 'cassette'] },
    {
      // the player shuts the door themselves
      t: 'tap', item: 'door', press: false, focus: ['player'],
      async run(ctx, E) {
        const { door } = ctx.nodes;
        await E.tween(0.22, t => { door.rotation.x = -1.15 * (1 - t); }, ease.in);
        sfx.close();
        E.squash(ctx.nodes.player, 0.04);
      },
    },
    {
      t: 'tap', item: 'play', focus: ['player'],
      async run(ctx, E) {
        ctx.playing = 1;
        sfx.tape(1);
        notes(E, ctx.nodes.player.getWorldPosition(V()), 6);
        await E.wait(0.35);
      },
    },
  ],

  tapHome(ctx, E, fixed) {
    const { root } = ctx;
    if (fixed) { ctx.playing = 1; sfx.tape(1); notes(E, ctx.nodes.player.getWorldPosition(V()), 5); E.wait(2.9).then(() => { ctx.playing = 0.4; }); }
    else sfx.back();
    const y0 = root.position.y;
    return E.tween(0.6, t => { root.position.y = y0 + Math.sin(Math.PI * t) * (fixed ? 0.3 : 0.1); root.rotation.z = fixed ? 0 : Math.sin(t * Math.PI * 4) * 0.04 * (1 - t); });
  },
};
