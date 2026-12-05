// Level 6 — retro tabletop radio. Its tuning knob is missing and its speaker has gone. Fit the knob, turn the
// radio round to its back, undo the four screws and lift the back off, unclip both speaker leads, lift the dead
// speaker out and fit the new one, clip the leads back on one at a time, close it up and screw it down. Pull the
// antenna up, turn the radio to face you, switch it on and tune: static gives way to music as the needle finds
// the station.
import { THREE } from '../kit.js';
import { V, ease } from '../engine.js';
import { sfx } from '../sfx.js';
import { decalMesh } from '../materials.js';
import { Q, L, FONT, screwdriver, dish, tray, screw, addTools, loosen, notes, hop } from './parts.js';

const C = { case: 0xe9dcc0, trim: 0xc9a25a, cover: 0x7a5236, chassis: 0x9aa1ab, knob: 0x6a3f24 };
const W = 2.2, H = 1.3, D = 0.8;
const SPK = V(-0.5, 0.6, 0.24);                  // the speaker's front ring (it faces the grille)
const TERM = { R: V(-0.42, 0.6 - 0.2, 0.04), K: V(-0.58, 0.6 - 0.2, 0.04) };
const KNOB = { vol: V(0.3, 0.32, D / 2), tune: V(0.82, 0.32, D / 2) };
const COVER = V(0, 0.68, -D / 2 + 0.03);
const ANT = V(-0.86, H, -0.22);
const NEEDLE = [0.3, 0.86];                       // the dial needle's travel in x
// where the station sits on the dial: the end of the needle's travel. Reaching this share of the turn is close
// enough (a little earlier on a phone), and the needle glides the rest of the way
const TUNE_AT = { desk: 0.85, phone: 0.78 };

// the station's zone on the dial: a soft-edged band of light behind the needle, yellow while tuning, green once on it
let zoneTex = null;
function tuneZone(x0, x1) {
  if (!zoneTex) {
    const c = document.createElement('canvas'); c.width = 64; c.height = 32;
    const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 64, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.22, 'rgba(255,255,255,1)'); g.addColorStop(0.78, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 3, 64, 26);
    zoneTex = new THREE.CanvasTexture(c); zoneTex.colorSpace = THREE.SRGBColorSpace;
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, 0.3), new THREE.MeshBasicMaterial({ map: zoneTex, color: 0xffd23f, transparent: true, opacity: 0, depthWrite: false }));
  m.position.set((x0 + x1) / 2, 0.8, D / 2 + 0.0155);
  m.userData.fx = true; m.raycast = () => {}; m.renderOrder = 2;
  return m;
}

// the front: woven grille cloth with a gold trim and the maker's badge
function grille(x, w, h) {
  x.fillStyle = '#b88a52'; x.fillRect(0, 0, w, h);
  for (let i = 0; i < w; i += 4) { x.fillStyle = `rgba(80,50,20,${0.18 + (i / 4 % 2) * 0.12})`; x.fillRect(i, 0, 2, h); }
  for (let j = 0; j < h; j += 4) { x.fillStyle = 'rgba(255,230,180,.12)'; x.fillRect(0, j, w, 1.5); }
  x.strokeStyle = '#e8c77a'; x.lineWidth = 8; x.strokeRect(4, 4, w - 8, h - 8);
  for (let k = 1; k <= 3; k++) { x.strokeStyle = 'rgba(232,199,122,.85)'; x.lineWidth = 4; x.beginPath(); x.moveTo(w * 0.12, h * (0.2 + k * 0.15)); x.lineTo(w * 0.88, h * (0.2 + k * 0.15)); x.stroke(); }
  x.fillStyle = '#5a3a1c'; x.beginPath(); x.ellipse(w / 2, h * 0.2, w * 0.3, h * 0.08, 0, 0, Math.PI * 2); x.fill();
  x.fillStyle = '#f5dfa4'; x.font = FONT(44); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('AURORA', w / 2, h * 0.2 + 2);
}
function dialFace(x, w, h) {
  x.fillStyle = '#f3e6c4'; x.fillRect(0, 0, w, h);
  x.fillStyle = '#5a3a1c'; x.font = FONT(19); x.textAlign = 'center'; x.textBaseline = 'middle';
  const nums = [55, 60, 70, 80, 100, 120, 140, 160];
  nums.forEach((n, i) => { const px = w * (0.08 + i * 0.12); x.fillText(n, px, h * 0.32); });
  for (let i = 0; i <= 40; i++) { const px = w * (0.06 + i * 0.022); x.fillRect(px, h * 0.55, 2, i % 5 ? h * 0.12 : h * 0.22); }
  x.font = FONT(16); x.fillText('KC   ·   AM   ·   BROADCAST', w / 2, h * 0.88);
}

// a speaker facing +z: pressed frame, paper cone (torn on the old one) and a magnet with two terminal tabs
function speaker(E, torn) {
  const g = new THREE.Group();
  g.add(E.mesh(k => {
    k.ring(0.37, 0.03, 0, 0, 0, 0x8d939e);
    for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + 0.78; k.beam([Math.cos(a) * 0.35, Math.sin(a) * 0.35, -0.01], [Math.cos(a) * 0.1, Math.sin(a) * 0.1, -0.16], 0.03, 0x8d939e, { caps: false }); }
    k.cyl(0.12, 0.12, 0.12, 0, 0, -0.27, 0x5a5e66, { rx: L, seg: 28 });
    for (const s of [-1, 1]) k.box(0.03, 0.06, 0.02, s * 0.08, -0.2, -0.2, 0xd9a80f);
  }, 0x333333, true, 'metal'));
  g.add(E.mesh(k => {
    k.lathe([[0.34, 0.0], [0.3, -0.03], [0.12, -0.13], [0.06, -0.15]], 0, 0, 0, torn ? 0x6b5a44 : 0xc9a272, { rx: -L, seg: 40 });
    k.sph(0.06, 0, 0, -0.12, torn ? 0x4a3e30 : 0x8a6a40, { s: [1, 1, 0.5] });
  }, 0x3a2a18, false, 'rubber'));
  if (torn) g.add(decalMesh(0.5, 0.5, 300, (x, w, h) => {
    x.strokeStyle = 'rgba(30,20,10,.9)'; x.lineWidth = 5; x.lineCap = 'round';
    x.beginPath(); x.moveTo(w * 0.22, h * 0.3); x.lineTo(w * 0.4, h * 0.42); x.lineTo(w * 0.36, h * 0.55); x.lineTo(w * 0.52, h * 0.66); x.stroke();
    x.beginPath(); x.moveTo(w * 0.66, h * 0.22); x.lineTo(w * 0.6, h * 0.38); x.stroke();
  }).rotateX(L).translateY(0.0).translateZ(0.0));
  g.userData.kind = torn ? 'oldSpeaker' : 'speaker';
  return g;
}

// a speaker lead's spade clip (insulated sleeve), red or black
function clip(E, col, kind) {
  const c = E.mesh(k => { k.rbox(0.05, 0.08, 0.05, 0, 0, 0, col, { r: 0.015 }); k.box(0.03, 0.03, 0.01, 0, 0.08, 0, 0xd9a80f); }, 0x222222, true, 'plastic');
  c.userData.kind = kind; c.userData.liftExtra = -0.25;
  return c;
}

function knob(E, kind) {
  const k = E.mesh(g => {
    g.cyl(0.13, 0.14, 0.1, 0, 0, 0, C.knob, { rx: L, seg: 24 });
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; g.box(0.02, 0.012, 0.09, Math.cos(a) * 0.14, Math.sin(a) * 0.14 - 0.006, 0.005, 0x4a2a14, { rz: a - L }); }
    g.cyl(0.09, 0.09, 0.015, 0, 0, 0.1, C.trim, { rx: L, seg: 24 });
    g.box(0.018, 0.07, 0.01, 0, 0.02, 0.112, 0xf3e6c4);       // pointer line
  }, 0x2a1408, true, 'gloss');
  k.userData.kind = kind;
  return k;
}

function radio(E, fixed) {
  const grp = new THREE.Group();
  // the cabinet is a shell (front, top, bottom and sides), open at the back under its cover
  grp.add(E.mesh(g => {
    g.rbox(W, 0.1, D, 0, 0, 0, C.case, { r: 0.05 });
    g.rbox(W, 0.12, D, 0, H - 0.12, 0, C.case, { r: 0.06 });
    for (const s of [-1, 1]) g.rbox(0.1, H, D, s * (W / 2 - 0.05), 0, 0, C.case, { r: 0.05 });
    g.rbox(W, H, 0.08, 0, 0, D / 2 - 0.04, C.case, { r: 0.06 });
  }, 0x6a5a3a, true, 'gloss'));
  grp.add(E.mesh(g => {
    g.rbox(W + 0.02, 0.04, D + 0.02, 0, 0.05, 0, C.trim, { r: 0.02 });           // gold band
    g.cyl(0.03, 0.03, 0.05, KNOB.tune.x, KNOB.tune.y, KNOB.tune.z, 0xc9ced6, { rx: L, seg: 12 });   // bare tuning shaft
    for (const s of [-1, 1]) g.cyl(0.07, 0.08, 0.05, s * 0.85, -0.05, s * 0.0, 0x2a1a10, { seg: 16 });   // feet
    g.cyl(0.035, 0.035, 0.14, ANT.x, H - 0.02, ANT.z, 0xc9ced6, { seg: 12 });                // antenna socket
  }, 0x5a4010, false, 'metal'));
  const cloth = decalMesh(0.98, 0.94, 300, grille, 0); cloth.rotation.x = L; cloth.position.set(-0.48, 0.66, D / 2 + 0.002); grp.add(cloth);
  // the dial window (it lights up warm when the set is on) and its needle
  const face = decalMesh(0.78, 0.36, 400, dialFace, 0);
  face.material.emissive = new THREE.Color(0xffa040); face.material.emissiveIntensity = 0;
  face.rotateX(L); face.position.set(0.58, 0.8, D / 2 + 0.014);
  grp.add(face);
  grp.add(E.mesh(g => { g.rbox(0.86, 0.44, 0.03, 0.58, 0.58, D / 2 - 0.005, C.trim, { r: 0.03 }); }, 0x5a4010, false, 'metal'));
  const needle = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.28, 0.01), new THREE.MeshStandardMaterial({ color: 0xd8352a, roughness: 0.4 }));
  needle.position.set(NEEDLE[0] + (fixed ? 0.15 : 0), 0.8, D / 2 + 0.022); needle.userData.fx = true;
  grp.add(needle);
  // inside: the chassis with its valves and a transformer
  const valveMat = new THREE.MeshStandardMaterial({ color: 0x8a5a3a, emissive: 0xff7a2a, emissiveIntensity: 0, roughness: 0.5 });
  grp.add(E.mesh(g => {
    g.rbox(1.0, 0.04, 0.55, 0.45, 0.1, -0.05, C.chassis, { r: 0.01 });
    g.rbox(0.26, 0.24, 0.22, 0.2, 0.14, -0.15, 0x5a5e66, { r: 0.02 });                       // transformer
  }, 0x333333, false, 'metal'));
  const glass = new THREE.MeshStandardMaterial({ color: 0xdfe8ec, transparent: true, opacity: 0.35, roughness: 0.05, depthWrite: false });
  for (const [x, z] of [[0.5, -0.15], [0.7, -0.05], [0.85, -0.2]]) {
    const v = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.32, 18).translate(0, 0.16, 0), glass); v.position.set(x, 0.14, z); v.userData.fx = true; grp.add(v);
    const f = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.2, 10).translate(0, 0.12, 0), valveMat); f.position.set(x, 0.14, z); f.userData.fx = true; grp.add(f);
  }
  // the knobs: volume / power is there, the tuning knob is missing when broken
  const vol = knob(E, 'vol'); vol.position.copy(KNOB.vol); vol.name = 'volKnob'; grp.add(vol);
  let tune = null;
  if (fixed) { tune = knob(E, 'tune'); tune.position.copy(KNOB.tune); tune.name = 'tuneKnob'; grp.add(tune); }
  // the speaker behind the grille, its two leads clipped onto the terminals
  const spk = speaker(E, !fixed); spk.position.copy(SPK); spk.name = fixed ? 'speakerIn' : 'oldSpeaker'; grp.add(spk);
  const clips = { clipR: clip(E, 0xd8352a, 'clipR'), clipK: clip(E, 0x1d1f24, 'clipK') };
  for (const [k, c] of Object.entries(clips)) { c.name = k; c.position.copy(TERM[k === 'clipR' ? 'R' : 'K']); c.rotation.x = -L; grp.add(c); }
  const wires = Object.entries(clips).map(([k, c], i) => E.wire(k === 'clipR' ? 0xd8352a : 0x1d1f24, () => grp.localToWorld(V(0.12 + i * 0.1, 0.34, -0.2)), () => c.localToWorld(V(0, -0.02, 0)), { r: 0.014, lift: 0.1 }));
  // the antenna, folded down into its socket
  const ant = new THREE.Group();
  ant.add(E.mesh(g => { g.cyl(0.018, 0.018, 0.9, 0, -0.84, 0, 0xd5dae2, { seg: 10 }); g.cyl(0.012, 0.012, 0.5, 0, -0.44, 0, 0xe9edf2, { seg: 10 }); g.sph(0.03, 0, 0.06, 0, 0xe9edf2); }, 0x444444, false, 'metal'));
  ant.position.set(ANT.x, H + 0.02, ANT.z); ant.name = 'antenna';
  grp.add(ant);
  // the back cover: hardboard with vent slots; its four corner screws stand on a mount that faces out of the back
  const cover = new THREE.Group();
  cover.add(E.mesh(g => {
    g.rbox(W - 0.24, H - 0.26, 0.03, 0, -(H - 0.26) / 2, -0.015, C.cover, { r: 0.015 });
    for (let i = 0; i < 6; i++) g.rbox(0.9, 0.035, 0.012, 0.2, 0.25 - i * 0.09, -0.03, 0x4a3220, { r: 0.01 });
  }, 0x3a2414, true, 'plastic'));
  const mount = new THREE.Group(); mount.rotation.x = -L; mount.position.z = -0.03; cover.add(mount);
  cover.position.copy(COVER); cover.name = 'cover'; cover.userData.kind = 'cover';
  grp.add(cover);
  const screws = {                                      // one in each corner
    screwA: screw(E, mount, -0.85, 0, 0.45, { name: 'screwA' }), screwB: screw(E, mount, 0.85, 0, 0.45, { name: 'screwB' }),
    screwC: screw(E, mount, 0.85, 0, -0.45, { name: 'screwC' }), screwD: screw(E, mount, -0.85, 0, -0.45, { name: 'screwD' }),
  };
  grp.userData = { valveMat, face, needle, vol, tune, ant, cover, wires, screws, clips, spk };
  return grp;
}

const coverDown = (ctx, E) => ({ parent: ctx.root, pos: E.portrait ? V(0, 0.02, 1.5) : V(0, 0.02, 1.38), quat: Q(L, 0, 0) });

const speakerView = { persp: true, margin: 1.12 };
function speakerFrame(ctx, E) {
  const corners = E.portrait ? [[-1.2, 0, -0.49], [1.2, 0, 4.18]] : [[-3.11, 0, -1.10], [1.20, 0, 1.48]];
  return [...corners, [-1.2, 1.42, -0.45], [1.2, 1.42, 0.45]].map(at => ctx.root.localToWorld(V(...at)));
}

function wireFrame(ctx, E) {
  if (!E.portrait && !E.mobile) return speakerFrame(ctx, E);
  // Keep both terminals, the pull path and the parked clips in the same shot.
  const radio = ctx.nodes.radio;
  return [-0.91, 0.36].flatMap(x => [0.07, 0.98].flatMap(y =>
    [-0.46, 0.29].map(z => radio.localToWorld(V(x, y, z)))));
}

const tuningCamera = view => ({ ...view, pol: view.pol + 0.12, speed: 3.2 });
const tuningZoom = { persp: true, margin: 1.25 };

export default {
  id: 'radio',
  name: 'Retro Radio',
  memory: { name: 'Retro Radio', note: 'Finding your favourite station was part of the fun.' },   // the workshop journal's page for it
  view: { az: 0, pol: 0.82, polPortrait: 0.72 },
  celebrationView: tuningCamera,

  build(E, fixed) {
    const root = new THREE.Group(), obj = new THREE.Group();
    root.add(obj);
    const r = radio(E, fixed);
    r.name = 'radio';
    obj.add(r);
    const u = r.userData;
    const nodes = { main: obj, radio: r, ...u.screws, ...u.clips, cover: u.cover, antenna: u.ant, volKnob: u.vol };
    if (u.tune) nodes.tuneKnob = u.tune;
    nodes[u.spk.name] = u.spk;
    const ctx = {
      root, nodes, loose: new Set(), home: {},
      focus: ['main'],
      shadows: ['radio'],
      slots: {
        knobSlot: { parent: r, pos: KNOB.tune, quat: Q(), kind: 'tune' },
        speakerSlot: { parent: r, pos: SPK, quat: Q(), kind: 'speaker' },
        termR: { parent: r, pos: TERM.R, quat: Q(-L, 0, 0), kind: 'clipR' },
        termK: { parent: r, pos: TERM.K, quat: Q(-L, 0, 0), kind: 'clipK' },
        coverOn: { parent: r, pos: COVER, quat: Q() },
      },
      update() {},
      dispose() { for (const w of u.wires) w.remove(); ctx.sound?.stop(); },
    };
    return ctx;
  },

  tools(E, ctx) {
    const parts = { driver: screwdriver(E), dish: dish(E), tray: tray(E, 1.0, 0.85), tuneKnob: knob(E, 'tune'), newSpeaker: speaker(E, false) };
    return addTools(ctx, parts, ['driver', 'tuneKnob', 'newSpeaker']);
  },

  // the spare knob and speaker lie face up on the mat
  layout(portrait) {
    return portrait ? {
      // kept within the radio's own width either side, so the radio stays in the middle of a narrow screen
      driver: [-0.15, 0.085, 2.75, 0, 0, L], dish: [0.3, 0, 2.75], tuneKnob: [0.95, 0, 2.7, 0, -L],
      newSpeaker: [-0.55, 0.33, 3.75, 0, -L], tray: [0.55, 0, 3.75],
    } : {
      driver: [2.55, 0.085, -0.9, 0, 0, L], dish: [2.45, 0, 0.2], tuneKnob: [2.3, 0, 1.2, 0, -L],
      newSpeaker: [-2.55, 0.33, -0.55, 0, -L], tray: [-2.6, 0, 0.85],
    };
  },

  steps: [
    { t: 'place', items: ['tuneKnob'], slots: ['knobSlot'], focus: ['radio', 'tuneKnob'], onSnap: () => sfx.click() },
    { t: 'flip', item: 'radio', axis: 'y', angle: Math.PI, lift: 0.4, focus: ['radio'] },
    { t: 'tool', tool: 'driver', at: ['screwA', 'screwB', 'screwC', 'screwD'], mode: 'out', dish: 'dish', along: true, focus: ['radio', 'driver', 'dish'] },
    { t: 'move', item: 'cover', open: true, to: coverDown, focus: (ctx, E) => ['radio', ctx.root.localToWorld(coverDown(ctx, E).pos.clone().add(V(0, 0, 0.6)))] },
    { t: 'pull', item: 'clipR', dir: [0, 0, -1], dist: 0.22, rest: [-0.28, 0.16, -0.22], restRot: [0, 0, 0.4], focus: wireFrame, zoom: speakerView, dim: false, after: (ctx) => loosen(ctx, 'clipR') },
    { t: 'pull', item: 'clipK', dir: [0, 0, -1], dist: 0.22, rest: [-0.12, 0.16, -0.26], restRot: [0, 0, -0.3], focus: wireFrame, zoom: speakerView, dim: false, after: (ctx) => loosen(ctx, 'clipK') },
    { t: 'remove', item: 'oldSpeaker', to: 'tray', at: [0, 0.33, 0], atRot: [-L, 0, 0.3], focus: speakerFrame, zoom: speakerView, dim: false },
    { t: 'place', items: ['newSpeaker'], slots: ['speakerSlot'], focus: speakerFrame, zoom: speakerView, dim: false },
    { t: 'place', items: ['clipR'], slots: ['termR'], focus: wireFrame, zoom: speakerView, dim: false, onSnap: () => sfx.plug() },
    { t: 'place', items: ['clipK'], slots: ['termK'], focus: wireFrame, zoom: speakerView, dim: false, onSnap: () => sfx.plug() },
    { t: 'move', item: 'cover', to: 'coverOn', focus: (ctx, E) => ['radio', ctx.root.localToWorld(coverDown(ctx, E).pos.clone())] },
    { t: 'tool', tool: 'driver', at: ['screwA', 'screwB', 'screwC', 'screwD'], mode: 'in', along: true, focus: ['radio', 'driver'] },
    { t: 'pull', item: 'antenna', dir: [0, 1, 0], dist: 0.45, sound: 'antennaExtend', rest: [ANT.x, H + 0.84, ANT.z], focus: (ctx) => ['radio', ctx.nodes.radio.localToWorld(V(ANT.x, H + 0.95, ANT.z))] },
    { t: 'flip', item: 'radio', axis: 'y', angle: Math.PI, lift: 0.4, focus: (ctx) => ['radio', ctx.nodes.radio.localToWorld(V(ANT.x, H + 0.95, ANT.z))] },
    {
      t: 'tap', item: 'volKnob', press: false, focus: ['radio'], zoom: tuningZoom, cameraView: tuningCamera, dim: false,
      async run(ctx, E) {
        const { radio: r, volKnob: k } = ctx.nodes, u = r.userData;
        sfx.click();
        await E.tween(0.25, t => { k.rotation.z = -1.2 * t; });
        ctx.sound = sfx.radio();
        await E.tween(0.6, t => { u.valveMat.emissiveIntensity = 1.6 * t; u.face.material.emissiveIntensity = 0.45 * t; });
      },
    },
    {
      // tune across the band: the needle follows the knob and the station comes in out of the static. A soft yellow
      // zone on the dial shows where it is; once the needle reaches it, it glides to the middle, the zone turns
      // green and the station plays
      t: 'turn', item: 'tuneKnob', axis: 'z', dir: 1, sign: -1, turns: 1.25,
      focus: ['radio'], zoom: tuningZoom, cameraView: tuningCamera, dim: false,
      before: (ctx, E, r) => {
        const at = (E.portrait || E.mobile) ? TUNE_AT.phone : TUNE_AT.desk;
        r.step.snapAt = at;
        const nx = k => NEEDLE[0] + (NEEDLE[1] - NEEDLE[0]) * k, half = nx(1) - nx(at) + 0.012;
        const zone = ctx.tuneZone = tuneZone(nx(1) - half, Math.min(nx(1) + half, 0.965));
        ctx.nodes.radio.add(zone);
        E.tween(0.5, t => { zone.material.opacity = 0.5 * t; });
      },
      onProgress: (k, ctx) => {
        const n = ctx.nodes.radio.userData.needle;
        n.position.x = NEEDLE[0] + (NEEDLE[1] - NEEDLE[0]) * k;
        ctx.sound?.set(k);
      },
      onSnap: (ctx, E) => {
        const m = ctx.tuneZone?.material; if (!m) return;
        sfx.click();
        const c0 = m.color.clone(), c1 = new THREE.Color(0x45d66b);
        E.tween(0.3, t => { m.color.copy(c0).lerp(c1, t); m.opacity = 0.5 + 0.2 * t; }, ease.out);
      },
      after: async (ctx, E) => {
        ctx.sound?.set(1);
        const r = ctx.nodes.radio;
        notes(E, r.localToWorld(V(-0.5, 1.0, 0.5)), 5, [0xffd36a, 0xf5dfa4, 0xe8603c]);
        await E.wait(0.28);
        ctx.sound?.stop(0.8);
        ctx.sound = null;
        // the zone fades away with the music
        const z = ctx.tuneZone; ctx.tuneZone = null;
        if (z) { const o = z.material.opacity; await E.tween(0.24, t => { z.material.opacity = o * (1 - t); }); z.removeFromParent(); z.geometry.dispose(); z.material.dispose(); }
      },
    },
  ],

  tapHome(ctx, E, fixed) {
    const u = ctx.nodes.radio.userData;
    return hop(ctx, E, fixed, () => {
      const s = sfx.radio(); s.set(1);
      E.tween(0.3, t => { u.valveMat.emissiveIntensity = 1.4 * t; u.face.material.emissiveIntensity = 0.4 * t; });
      E.wait(1.6).then(() => { s.stop(0.6); E.tween(0.5, t => { u.valveMat.emissiveIntensity = 1.4 * (1 - t); u.face.material.emissiveIntensity = 0.4 * (1 - t); }); });
    });
  },
};
