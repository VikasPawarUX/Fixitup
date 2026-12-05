// Level 10 — upright arcade cabinet. Its joystick and buttons are gone and its screen is cracked. Open the control
// panel, fit the joystick and the two buttons one at a time and close it. Turn the cabinet round, take the back
// off, unplug the screen and lift it out, fit the new screen, plug it in, plug the power lead in and put the back
// on. Turn it to face you and switch it on: a little pixel game boots, and the joystick and button play it.
import { THREE } from '../kit.js';
import { V, ease } from '../engine.js';
import { sfx } from '../sfx.js';
import { decalMesh, decalTexture } from '../materials.js';
import { Q, L, FONT, tray, loosen, hop, homeOf } from './parts.js';

const C = { body: 0x3f74e0, side: 0x8b45d6, trim: 0xffc23a, orange: 0xff8a2a, dark: 0x3b3f4a, panel: 0x4a4f5c, vent: 0x2c3f8a, edge: 0x1a2c66 };
// the side silhouette as (z, y), front at +z
const SIDE = [[-0.45, 0], [0.45, 0], [0.45, 0.82], [0.68, 0.84], [0.68, 0.97], [0.32, 1.0], [0.22, 1.62], [0.44, 1.68], [0.44, 1.92], [-0.45, 1.92]];
const TILT = -0.16;                                   // the screen leans back
const BEZEL = V(0, 1.31, 0.27);
const N = V(0, 0, 1).applyEuler(new THREE.Euler(TILT, 0, 0));
const DISP = BEZEL.clone().addScaledVector(N, -0.025);
const SCREEN = { w: 0.64, h: 0.48 };
const HINGE = V(0, 0.95, 0.3);
const MOUNT_Y = 0.85;
const JOY = V(-0.24, MOUNT_Y, 0.47), BTN_A = V(0.12, MOUNT_Y, 0.5), BTN_B = V(0.3, MOUNT_Y, 0.45);
const SOCK_V = DISP.clone().add(V(0.2, -0.1, -0.34).applyEuler(new THREE.Euler(TILT, 0, 0)));
const SOCK_P = V(0.22, 0.17, -0.345);
const WIRE_V = V(-0.25, 0.42, -0.3), WIRE_P = V(0.34, 0.06, -0.41);
const BACK = V(0, 0.97, -0.47);
const LID_OPEN = -1.75;
const QV = Q(TILT - L, 0, 0), QP = Q(-L, 0, 0);
// where the lid lies while the panel is open: in front of the cabinet, beside the spare controls, so it stays in the
// same shot as the panel and the parts being fitted
const lidRest = E => (E.portrait ? V(-0.05, 0.02, 1.3) : V(1.15, 0.02, 0.8));
// the open control panel, for framing the steps that fit its parts
// one shot for all three: the panel, the lid and every spare control where they lie when the fitting starts. It is
// measured once (per orientation), so carrying a part in and fitting it never moves the camera
const fitShot = (ctx, E) => {
  if (ctx.fitShot?.portrait !== E.portrait) {
    const box = E.bounds(['lid', 'joystick', 'btnA', 'btnB'].map(k => ctx.nodes[k]));
    // on a phone every corner of the parts counts (the joystick lies at the near left, a corner the two
    // opposite ones leave out, so it sat against the screen's edge); wide screens keep their framing
    if (E.portrait || E.mobile) box.expandByVector(V(0.12, 0, 0.08));    // and a little room round them for a finger
    const corners = (E.portrait || E.mobile)
      ? [box.min.x, box.max.x].flatMap(x => [box.min.y, box.max.y].flatMap(y => [box.min.z, box.max.z].map(z => V(x, y, z))))
      : [box.min.clone(), box.max.clone()];
    ctx.fitShot = { portrait: E.portrait, pts: [...panelArea(ctx), ...corners] };
  }
  return ctx.fitShot.pts;
};
// the open back's work light fades up when the back comes off and out when it goes on again
const workLight = (ctx, E, on) => { const l = ctx.nodes.cab.userData.work, from = l.intensity, to = on ? 1.8 : 0; return E.tween(0.4, t => { l.intensity = from + (to - from) * t; }); };
const panelArea = ctx => [V(-0.5, 0.82, 0.3), V(0.5, 0.95, 0.68)].map(p => ctx.nodes.cab.localToWorld(p));

// ---------- the pixel game on the screen ----------
const SW = 128, SH = 96;
const CADET = ['...XX...', '..XXXX..', '.XXXXXX.', 'XX.XX.XX', 'XXXXXXXX', '.XXXXXX.', '..X..X..', '.XX..XX.'];
const STAR = ['...X...', '..XXX..', 'XXXXXXX', '.XXXXX.', '..XXX..', '.XX.XX.', '.X...X.'];
function sprite(x, rows, px, py, s, col) { x.fillStyle = col; rows.forEach((r, j) => [...r].forEach((ch, i) => { if (ch === 'X') x.fillRect(Math.round(px + i * s), Math.round(py + j * s), s, s); })); }
function drawGame(x, g) {
  x.imageSmoothingEnabled = false;
  if (!g.on) { x.fillStyle = '#0b0f14'; x.fillRect(0, 0, SW, SH); x.fillStyle = 'rgba(255,255,255,0.05)'; x.fillRect(10, 8, 40, 3); return; }
  x.fillStyle = '#0d1440'; x.fillRect(0, 0, SW, SH);
  for (let i = 0; i < 26; i++) { const sx = (i * 47) % SW, sy = (i * 29) % 70; if ((Math.floor(g.t * 3) + i) % 4) { x.fillStyle = i % 3 ? '#6a7ad8' : '#ffffff'; x.fillRect(sx, sy, 1, 1); } }
  x.font = 'bold 10px monospace'; x.textAlign = 'center'; x.textBaseline = 'top';
  if (g.t < 1.6) {
    x.fillStyle = '#ffd23a'; x.fillText('COMET', SW / 2, 26); x.fillStyle = '#5ee0ff'; x.fillText('CADET', SW / 2, 40);
    if (Math.floor(g.t * 4) % 2) { x.fillStyle = '#ffffff'; x.font = '8px monospace'; x.fillText('READY!', SW / 2, 62); }
    return;
  }
  // ground tiles
  for (let i = 0; i < SW; i += 8) { x.fillStyle = (i / 8) % 2 ? '#2a9a6a' : '#33b37a'; x.fillRect(i, 80, 8, 4); x.fillStyle = '#6a4a2a'; x.fillRect(i, 84, 8, 12); }
  // the star to catch (it bobs) and the cadet
  if (!g.caught) sprite(x, STAR, g.sx - 7, 34 + Math.sin(g.t * 4) * 2, 2, '#ffd23a');
  const walking = Math.abs(g.tx - g.x) > 1 && g.y >= 0;
  const rows = walking && Math.floor(g.t * 10) % 2 ? [...CADET.slice(0, 6), '.X....X.', 'XX....XX'] : CADET;
  sprite(x, rows, g.x - 8, 64 + g.y, 2, '#ffd23a');
  x.fillStyle = '#1a1a2a'; if (g.y < -2) { x.fillRect(g.x - 4, 70 + g.y, 2, 2); x.fillRect(g.x + 2, 70 + g.y, 2, 2); }
  x.fillStyle = '#ff6a5a'; x.fillRect(g.x - 1, 60 + g.y, 2, 4);   // antenna
  // score and the cheer
  x.font = '8px monospace'; x.textAlign = 'left'; x.fillStyle = '#ffffff'; x.fillText('SCORE ' + String(g.score).padStart(4, '0'), 4, 3);
  if (g.caught) { x.textAlign = 'center'; x.font = 'bold 12px monospace'; x.fillStyle = '#ff6ad5'; x.fillText('NICE!', SW / 2, 30); }
  for (const p of g.fx) { x.fillStyle = p.c; x.fillRect(Math.round(p.x), Math.round(p.y), 2, 2); }
}
function stepGame(g, dt) {
  g.t += dt;
  g.x += Math.sign(g.tx - g.x) * Math.min(Math.abs(g.tx - g.x), dt * 60);
  if (g.y < 0 || g.vy < 0) { g.vy += 420 * dt; g.y = Math.min(0, g.y + g.vy * dt); if (g.y === 0) g.vy = 0; }
  if (!g.caught && Math.abs(g.x - g.sx) < 12 && 64 + g.y < 48) {
    g.caught = true; g.score += 100;
    for (let i = 0; i < 18; i++) g.fx.push({ x: g.sx, y: 40, vx: (Math.random() - 0.5) * 90, vy: -Math.random() * 80, c: ['#ffd23a', '#ff6ad5', '#5ee0ff'][i % 3], life: 1 });
    g.onCatch?.();
  }
  for (const p of g.fx) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 120 * dt; p.life -= dt; }
  g.fx = g.fx.filter(p => p.life > 0);
}

// ---------- parts ----------
function joystick(E) {
  const j = E.mesh(g => {
    g.rbox(0.14, 0.02, 0.14, 0, 0, 0, 0x3a3e46, { r: 0.008 });
    g.cyl(0.03, 0.04, 0.04, 0, 0.02, 0, 0x111111, { seg: 16 });
    g.cyl(0.014, 0.014, 0.24, 0, 0.04, 0, 0xc9ced6, { seg: 10 });
    g.sph(0.05, 0, 0.29, 0, 0xe8433a);
  }, 0x3a0a0a, true, 'gloss');
  j.userData.kind = 'joystick';
  return j;
}
function button(E, col, kind) {
  const b = E.mesh(g => {
    g.cyl(0.032, 0.032, 0.11, 0, 0, 0, 0x2a2c31, { seg: 16 });
    g.rcyl(0.045, 0.04, 0, 0.11, 0, col, { b: 0.012, seg: 24 });
  }, 0x111111, true, 'gloss');
  b.userData.kind = kind;
  return b;
}
function plug(E, kind, col) {
  const p = E.mesh(g => {
    g.rbox(0.09, 0.03, 0.05, 0, -0.03, 0, 0xc9ced6, { r: 0.006 });
    g.rbox(0.11, 0.09, 0.07, 0, 0, 0, col, { r: 0.02 });
  }, 0x111111, true, 'rubber');
  p.userData.kind = kind;
  p.userData.tail = V(0, 0.09, 0);
  return p;
}
// the display: a deep box with its screen face at the origin, facing +z
function display(E, old = false) {
  const d = new THREE.Group();
  d.add(E.mesh(g => {
    g.rbox(0.7, 0.54, 0.3, 0, -0.27, -0.32, old ? 0x4a4440 : 0x3a3e46, { r: 0.03 });
    g.rbox(0.36, 0.3, 0.06, 0, -0.15, -0.36, 0x2a2c31, { r: 0.02 });
    g.rbox(0.68, 0.52, 0.02, 0, -0.26, -0.02, 0x15171c, { r: 0.01 });
    g.rbox(0.06, 0.04, 0.04, 0.2, -0.12, -0.36, 0x111111, { r: 0.006 });     // its video socket
  }, 0x111111, true, 'rubber'));
  const tex = old ? decalTexture(256, 192, (x, w, h) => {
    x.fillStyle = '#14181e'; x.fillRect(0, 0, w, h);
    x.strokeStyle = 'rgba(220,230,240,0.55)'; x.lineWidth = 2; x.beginPath();
    for (const [a, b] of [[[150, 70], [40, 20]], [[150, 70], [230, 10]], [[150, 70], [200, 180]], [[150, 70], [60, 160]], [[150, 70], [20, 100]], [[95, 45], [110, 5]]]) { x.moveTo(...a); x.lineTo(...b); }
    x.stroke();
  }) : new THREE.CanvasTexture(Object.assign(document.createElement('canvas'), { width: SW, height: SH }));
  if (!old) { tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter; tex.colorSpace = THREE.SRGBColorSpace; }
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(SCREEN.w, SCREEN.h), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  screen.position.z = 0.004; screen.userData.fx = true; screen.raycast = () => {};
  d.add(screen);
  d.userData = { kind: old ? 'oldDisplay' : 'display', screen, tex };
  return d;
}
function rearPanel(E) {
  const r = E.mesh(g => {
    g.rbox(0.92, 1.8, 0.04, 0, -0.9, 0, C.side, { r: 0.015 });
    for (let i = 0; i < 6; i++) g.rbox(0.4, 0.025, 0.01, 0, 0.45 - i * 0.06, -0.022, C.vent, { r: 0.006 });   // vents
    g.rbox(0.12, 0.05, 0.02, 0, -0.75, -0.025, C.vent, { r: 0.01 });                                         // a finger pull
  }, C.edge, true, 'gloss');
  r.userData.kind = 'rear';
  return r;
}

function cabinet(E, fixed) {
  const grp = new THREE.Group();
  // the sides, the body panels and the trim
  grp.add(E.mesh(g => {
    for (const s of [-1, 1]) g.prism(SIDE.map(([z, y]) => [-z, y]), 0.05, s * 0.5, 0, 0, C.side, { bevel: 0.012, ry: L });
    g.rbox(0.95, 0.06, 0.9, 0, 0, 0, C.dark, { r: 0.02 });
    g.rbox(0.95, 0.82, 0.04, 0, 0, 0.43, C.body, { r: 0.012 });
    g.rbox(0.95, 0.04, 0.89, 0, 1.88, 0, C.body, { r: 0.012 });
    g.rbox(0.95, 0.24, 0.06, 0, 1.68, 0.39, C.dark, { r: 0.012 });
    g.rbox(0.95, 0.04, 0.3, 0, 0.94, 0.15, C.dark, { r: 0.01 });        // the shelf behind the panel
    // the control panel's tray (open on top until the lid closes)
    g.rbox(0.94, 0.02, 0.36, 0, 0.83, 0.48, C.panel, { r: 0.006 });
    g.rbox(0.94, 0.12, 0.03, 0, 0.83, 0.665, C.body, { r: 0.01 });
    // the screen bezel: a frame round the screen opening
    const fr = (w, h, x, yb) => g.rbox(w, h, 0.03, x, BEZEL.y + yb, BEZEL.z + yb * Math.tan(TILT), C.dark, { r: 0.008, rx: TILT });
    fr(0.95, 0.09, 0, 0.24); fr(0.95, 0.09, 0, -0.33); fr(0.16, 0.5, -0.4, -0.25); fr(0.16, 0.5, 0.4, -0.25);
    // the works inside: a board, the power supply with its socket
    g.rbox(0.36, 0.26, 0.02, -0.22, 0.3, -0.33, 0x2f7a4a, { r: 0.008 });
    g.rbox(0.3, 0.2, 0.18, 0.22, 0.06, -0.25, 0x6a7078, { r: 0.02 });
    g.rbox(0.07, 0.05, 0.02, SOCK_P.x, SOCK_P.y - 0.025, -0.34, 0x111111, { r: 0.006 });
  }, C.edge, true, 'gloss'));
  grp.add(E.mesh(g => {
    for (const s of [-1, 1]) g.beam([s * 0.53, 0.04, 0.45], [s * 0.53, 0.82, 0.45], 0.02, C.orange);   // trim on the front edges
    g.rbox(0.18, 0.26, 0.01, -0.22, 0.24, 0.452, 0x5a5f6b, { r: 0.01 });                               // coin door
    g.rbox(0.95, 0.025, 0.01, 0, 0.78, 0.452, C.trim, { r: 0.006 });                                      // a yellow stripe under the panel
    for (const dx of [-0.04, 0.04]) g.rbox(0.025, 0.06, 0.01, -0.22 + dx, 0.4, 0.458, 0xe8433a, { r: 0.006 });
  }, 0x222222, false, 'metal'));
  // the marquee (it lights up when the cabinet is on)
  const marqueeMat = new THREE.MeshStandardMaterial({ map: decalTexture(512, 120, (x, w, h) => {
    const gr = x.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#2a3fb0'); gr.addColorStop(1, '#7a2fc0'); x.fillStyle = gr; x.fillRect(0, 0, w, h);
    x.font = FONT(74); x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
    x.strokeStyle = '#c2410c'; x.lineWidth = 10; x.strokeText('COMET CADET', w / 2, h / 2 + 4);
    x.fillStyle = '#ffd23a'; x.fillText('COMET CADET', w / 2, h / 2 + 4);
    x.fillStyle = '#5ee0ff'; for (let i = 0; i < 12; i++) x.fillRect(20 + i * 42, 10, 6, 6);
  }), emissive: 0xffffff, emissiveIntensity: 0.22, roughness: 0.4 });
  marqueeMat.emissiveMap = marqueeMat.map;
  const marquee = new THREE.Mesh(new THREE.PlaneGeometry(0.88, 0.2), marqueeMat);
  marquee.position.set(0, 1.8, 0.422); marquee.userData.fx = true; marquee.raycast = () => {};
  grp.add(marquee);
  // the control panel's hinged lid, with holes for the joystick and buttons
  const shape = new THREE.Shape([V(-0.47, 0), V(0.47, 0), V(0.47, -0.37), V(-0.47, -0.37)].map(v => new THREE.Vector2(v.x, v.y)));
  for (const [p, r] of [[JOY, 0.035], [BTN_A, 0.05], [BTN_B, 0.05]]) { const h = new THREE.Path(); h.absarc(p.x, -(p.z - HINGE.z), r, 0, Math.PI * 2, true); shape.holes.push(h); }
  const lid = new THREE.Group();
  const lidMesh = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.03, bevelEnabled: false, curveSegments: 20 }).rotateX(-L), new THREE.MeshStandardMaterial({ color: 0x555b68, roughness: 0.5, metalness: 0.2 }));
  lidMesh.userData.solid = true; lidMesh.castShadow = true;
  lid.add(lidMesh);
  const art = decalMesh(0.9, 0.34, 300, (x, w, h) => {
    x.fillStyle = '#ffd23a'; x.font = FONT(30); x.textAlign = 'center'; x.fillText('1P', w * 0.22, h * 0.9);
    x.fillStyle = '#e8433a'; x.fillText('A', w * 0.63, h * 0.92); x.fillStyle = '#4a8af0'; x.fillText('B', w * 0.82, h * 0.82);
    x.strokeStyle = 'rgba(255,210,58,0.5)'; x.lineWidth = 4; x.strokeRect(6, 6, w - 12, h - 12);
  }, 0.032);
  art.position.z = 0.18;
  lid.add(art);
  lid.position.copy(HINGE); lid.name = 'lid';
  grp.add(lid);
  // the power switch on the front
  const power = E.mesh(g => { g.rbox(0.09, 0.05, 0.03, 0, -0.025, 0, 0x111111, { r: 0.008 }); g.rbox(0.05, 0.035, 0.03, 0, -0.018, 0.02, 0xe8433a, { r: 0.008 }); }, 0x111111, true, 'gloss');
  power.position.set(0.3, 0.62, 0.45); power.name = 'power';
  grp.add(power);
  // the screen, the controls and the leads
  const disp = display(E, !fixed); disp.position.copy(DISP); disp.rotation.x = TILT; disp.name = fixed ? 'display' : 'oldDisplay';
  grp.add(disp);
  const vplug = plug(E, 'vplug', 0x3a3e46); vplug.position.copy(SOCK_V); vplug.quaternion.copy(QV); vplug.name = 'vplug';
  grp.add(vplug);
  const pplug = plug(E, 'pplug', 0x1a1a1a); pplug.name = 'pplug';
  if (fixed) { pplug.position.copy(SOCK_P); pplug.quaternion.copy(QP); }
  else { pplug.position.set(0.05, 0.1, -0.3); pplug.rotation.set(0, 0.4, L); }
  grp.add(pplug);
  if (fixed) {
    const j = joystick(E); j.position.copy(JOY); j.name = 'joystick'; grp.add(j);
    const a = button(E, 0xe8433a, 'btnA'); a.position.copy(BTN_A); a.name = 'btnA'; grp.add(a);
    const b = button(E, 0x4a8af0, 'btnB'); b.position.copy(BTN_B); b.name = 'btnB'; grp.add(b);
  }
  const rear = rearPanel(E); rear.position.copy(BACK); rear.name = 'rear';
  grp.add(rear);
  // a work light for the open back: off while the back is on, it brightens the board, the supply and the sockets
  const work = new THREE.PointLight(0xfff0dc, 0, 1.6, 2);
  work.position.set(0, 0.75, -0.62);
  grp.add(work);
  grp.userData = { lid, marqueeMat, power, work };
  return grp;
}

const displayView = { persp: true, margin: 1.12 };
function displayFrame(ctx, E) {
  const corners = E.portrait ? [[-0.96, 0, -1.98], [1.15, 0, 4.01]] : [[-2.9, 0, -0.64], [2.88, 0, 1.77]];
  return [...corners, [-0.59, 2.04, -0.53], [0.59, 2.04, 0.53], [0.93, 0.67, 2.65]].map(at => ctx.root.localToWorld(V(...at)));
}

const gameCamera = view => ({ ...view, pol: view.pol + 0.14, speed: 3.2 });
const gameZoom = { persp: true, margin: 1.15 };

function connectorFrame(ctx, E) {
  if (!E.portrait && !E.mobile) return displayFrame(ctx, E);
  return [-0.42, 0.48].flatMap(x => [0.04, SOCK_V.y + 0.22].flatMap(y =>
    [-0.69, 0.02].map(z => ctx.nodes.cab.localToWorld(V(x, y, z)))));
}

export default {
  id: 'arcade',
  name: 'Arcade Cabinet',
  memory: { name: 'Arcade Machine', note: 'One more coin. One more chance to beat the high score.' },   // the workshop journal's page for it
  view: { az: 0, pol: 0.95, polPortrait: 0.86 },
  celebrationView: gameCamera,
  benchScale: 1.3,
  benchDz: 1.2,          // a tall cabinet: it stands a little forward of the back row so its top stays in view

  build(E, fixed) {
    const root = new THREE.Group(), obj = new THREE.Group();
    root.add(obj);
    const cab = cabinet(E, fixed);
    cab.name = 'cab';
    obj.add(cab);
    const nodes = { main: obj, cab };
    cab.traverse(o => { if (o.name && !nodes[o.name]) nodes[o.name] = o; });
    const slots = {
      joySlot: { parent: cab, pos: JOY, quat: Q(), kind: 'joystick' },
      btnASlot: { parent: cab, pos: BTN_A, quat: Q(), kind: 'btnA' },
      btnBSlot: { parent: cab, pos: BTN_B, quat: Q(), kind: 'btnB' },
      dispSlot: { parent: cab, pos: DISP, quat: Q(TILT, 0, 0), kind: 'display' },
      sockV: { parent: cab, pos: SOCK_V, quat: QV, kind: 'vplug', beacon: true },
      sockP: { parent: cab, pos: SOCK_P, quat: QP, kind: 'pplug', beacon: true },
      backSlot: { parent: cab, pos: BACK, quat: Q(), kind: 'rear' },
      lidSlot: { parent: cab, pos: HINGE, quat: Q() },
    };
    const end = (k, at) => () => (at ? cab.localToWorld(at.clone()) : ctx.nodes[k].localToWorld(ctx.nodes[k].userData.tail.clone()));
    const game = { on: false, live: false, t: 0, x: 24, tx: 24, y: 0, vy: 0, sx: 92, caught: false, score: 0, fx: [] };
    const draw = () => { const d = ctx.nodes.display; if (!d) return; const t = d.userData.tex; drawGame(t.image.getContext('2d'), game); t.needsUpdate = true; };
    const ctx = {
      root, nodes, loose: new Set(), home: {}, slots, game,
      focus: ['main'],
      shadows: ['cab'],
      update(dt) { if (game.live) { stepGame(game, dt); draw(); } },
      power(on) { game.on = on; cab.userData.marqueeMat.emissiveIntensity = on ? 0.9 : 0.22; draw(); },
      draw,
      dispose() { for (const w of wires) w.remove(); for (const k of ['display', 'oldDisplay']) ctx.nodes[k]?.userData.tex?.dispose(); cab.userData.marqueeMat.map?.dispose(); },   // (the marquee's lettering is drawn for each visit)
    };
    const wires = [E.wire(0x3a3e46, end(null, WIRE_V), end('vplug'), { r: 0.014, lift: 0.08 }), E.wire(0x1a1a1a, end(null, WIRE_P), end('pplug'), { r: 0.016, lift: 0.06 })];
    if (fixed) { game.t = 3; game.x = 50; ctx.power(true); }
    return ctx;
  },

  tools(E, ctx) {
    const parts = { joystick: joystick(E), btnA: button(E, 0xe8433a, 'btnA'), btnB: button(E, 0x4a8af0, 'btnB'), display: display(E), tray: tray(E, 0.95, 0.75) };
    for (const [k, o] of Object.entries(parts)) { o.name = k; ctx.nodes[k] = o; ctx.root.add(o); }
    for (const k of ['joystick', 'btnA', 'btnB', 'display']) ctx.loose.add(k);
    ctx.draw();
    return Object.keys(parts);
  },

  layout(portrait) {
    return portrait ? {
      joystick: [-0.78, 0, 2.6], btnA: [-0.4, 0, 2.65], btnB: [-0.12, 0, 2.5], display: [0.55, 0.36, 2.65, 0, -L],
      tray: [0.0, 0, 3.5],
    } : {
      joystick: [2.15, 0, -0.95], btnA: [2.05, 0, -0.25], btnB: [2.45, 0, -0.3], display: [2.35, 0.36, 0.65, 0, -L],
      tray: [-2.35, 0, 1.25],
    };
  },

  steps: [
    {
      // the control panel's lid lifts off and is set down on the mat beside the cabinet, where it stays in view
      t: 'tap', item: 'lid', press: false, focus: ['cab'],
      async run(ctx, E) {
        const lid = ctx.nodes.lid;
        sfx.open();
        await E.tween(0.25, t => { lid.rotation.x = LID_OPEN * 0.3 * t; }, ease.out);
        ctx.root.attach(lid);
        await E.move(lid, { pos: lidRest(E), quat: Q(0, E.portrait ? 0 : 0.12, 0), dur: 0.55, arc: 0.45, ez: ease.inOut });
        sfx.drop(); E.squash(lid, 0.06);
        ctx.home.lid = homeOf(ctx, lid);
        lid.userData.frameBox = E.bounds([lid]).clone();
      },
    },
    { t: 'place', items: ['joystick'], slots: ['joySlot'], focus: fitShot, zoom: { margin: 1.15, persp: true }, onSnap: () => sfx.click() },
    { t: 'place', items: ['btnA'], slots: ['btnASlot'], focus: fitShot, zoom: { margin: 1.15, persp: true }, onSnap: () => sfx.click() },
    { t: 'place', items: ['btnB'], slots: ['btnBSlot'], focus: fitShot, zoom: { margin: 1.15, persp: true }, onSnap: () => sfx.click() },
    {
      // put the lid back on: drag it from the mat onto the panel (it glows, and its ghost shows where it goes)
      t: 'move', item: 'lid', to: 'lidSlot', focus: ['cab', 'lid'],
      after: (ctx) => { const lid = ctx.nodes.lid; delete ctx.home.lid; lid.userData.frameBox = null; },
    },
    { t: 'flip', item: 'cab', axis: 'y', angle: Math.PI, lift: 0.3, focus: ['cab'] },
    {
      // the back lifts off and lies on the mat (the cabinet is turned round, so its own -z faces you)
      t: 'pull', item: 'rear', dir: [0, 0, -1], dist: 0.35, sound: 'open', focus: ['cab'],
      before: (ctx, E, r) => { r.step.rest = E.portrait ? [0, 0.02, -1.65] : [2.2, 0.02, 0.15]; r.step.restRot = E.portrait ? [L, 0, L] : [L, 0, 0]; },
      // the back lies on the mat on its own (not as part of the cabinet), so framing the cabinet stays centred on it
      after: (ctx, E) => { ctx.root.attach(ctx.nodes.rear); loosen(ctx, 'rear'); loosen(ctx, 'pplug'); workLight(ctx, E, true); },
    },
    {
      t: 'pull', item: 'vplug', dir: [0, -0.16, -1], dist: 0.2, focus: connectorFrame, zoom: displayView, dim: false,
      rest: [-0.12, 0.1, -0.3], restRot: [0, -0.3, L],
      after: (ctx) => loosen(ctx, 'vplug'),
    },
    { t: 'remove', item: 'oldDisplay', to: 'tray', at: [0, 0.36, 0], atRot: [-L, 0, 0.2], focus: displayFrame, zoom: displayView, dim: false },
    { t: 'place', items: ['display'], slots: ['dispSlot'], focus: displayFrame, zoom: displayView, dim: false, onSnap: () => sfx.drop() },
    { t: 'place', items: ['vplug'], slots: ['sockV'], focus: connectorFrame, zoom: displayView, dim: false, onSnap: () => sfx.plug() },
    { t: 'place', items: ['pplug'], slots: ['sockP'], focus: connectorFrame, zoom: displayView, dim: false, onSnap: () => sfx.plug() },
    { t: 'place', items: ['rear'], slots: ['backSlot'], focus: ['cab', 'rear'], onSnap: () => sfx.close(), after: (ctx, E) => workLight(ctx, E, false) },
    { t: 'flip', item: 'cab', axis: 'y', angle: Math.PI, lift: 0.3, focus: ['cab'] },
    {
      // switch on: the marquee lights and the game boots
      t: 'tap', item: 'power', press: false, focus: ['cab'], zoom: gameZoom, cameraView: gameCamera, dim: false,
      async run(ctx, E) {
        const p = ctx.nodes.power;
        await E.tween(0.12, t => { p.rotation.x = -0.4 * t; });
        sfx.boot();
        ctx.power(true); ctx.game.live = true; ctx.game.t = 0;
        await E.wait(1.8);
      },
    },
    {
      // push the stick right: the cadet runs under the star
      t: 'pull', item: 'joystick', dir: [1, 0, 0], dist: 0.08, sound: 'click', focus: ['cab'], zoom: gameZoom, cameraView: gameCamera, dim: false,
      before: (ctx, E, r) => { r.step.rest = JOY.toArray(); },
      after: async (ctx, E) => { ctx.game.tx = ctx.game.sx; for (let i = 0; i < 6; i++) { sfx.tick(i % 2); await E.wait(0.18); } },
    },
    {
      // press A: the cadet jumps and catches the star
      t: 'tap', item: 'btnA', depth: 0.025, focus: ['cab'], zoom: gameZoom, cameraView: gameCamera, dim: false,
      async run(ctx, E, runner) {
        const g = ctx.game;
        sfx.blip();
        const caught = new Promise(resolve => {
          g.onCatch = () => {
            sfx.coin();
            E.sparks(ctx.nodes.display.localToWorld(V(0, 0, 0.05)), 0.4, 6);
            resolve(true);
          };
        });
        g.vy = -170; g.y = -0.01;
        const success = await Promise.race([caught, E.wait(0.95).then(() => false)]);
        g.onCatch = null;
        if (success && !runner.dead) await E.wait(0.28);
      },
    },
  ],

  tapHome(ctx, E, fixed) {
    const g = ctx.game;
    return hop(ctx, E, fixed, () => {
      sfx.blip();
      Object.assign(g, { live: true, caught: false, x: g.sx, tx: g.sx, vy: -170, y: -0.01 });
      E.wait(1.6).then(() => { g.live = false; });
    });
  },
};
