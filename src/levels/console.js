// Level 1 — Pocket Console, a nostalgic 8-bit handheld. Missing action buttons and a cracked, flickering screen.
// Undo each screw, lift the shell off, pop the buttons in from the inside, swap the screen, set the shell back,
// drive each screw home, power on. Every one of those is the player's own drag or tap.
import { THREE } from '../kit.js';
import { V, ease } from '../engine.js';
import { sfx } from '../sfx.js';
import { pixelScreen } from '../pixelscreen.js';
import { pcbTexture, decalMesh, crackTexture } from '../materials.js';

// once a lead is unplugged the old screen loses power and goes dark (and stays dark from then on)
const screenOff = ctx => ctx.nodes.oldScreen?.userData.screen.set('off', false);

// a sunny ABS shell with charcoal keys and magenta action buttons: it reads clearly on the blue mat
const C = {
  shell: 0xf2b636, shellBack: 0xe2a12a, shellIn: 0xc98d22, charcoal: 0x2b2e36, magenta: 0xd8336a, magentaDark: 0xa82352,
  rubber: 0x6b6f7c, steel: 0xc3c8d0, dark: 0x1d1f24, bezel: 0x30333c, red: 0xe04848, green: 0x3fd16f, white: 0xefeae0, gold: 0xd9b04c,
};
const Q = (x = 0, y = 0, z = 0) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z));
const FACE_Y = 0.3, SCREEN_AT = V(0, 0.23, -0.55);
const BTN = { A: V(0.45, -0.03, 0.42), B: V(0.17, -0.03, 0.6) };
const JACK = { R: V(-0.18, 0.23, -0.035), G: V(0.18, 0.23, -0.035) };
const SCREWS = { L: [-0.6, 1.07], R: [0.6, 1.07] };
const DPAD = [-0.4, 0.5];

function rrect(p, x0, y0, x1, y1, r) {
  p.moveTo(x0 + r, y0); p.lineTo(x1 - r, y0); p.quadraticCurveTo(x1, y0, x1, y0 + r); p.lineTo(x1, y1 - r);
  p.quadraticCurveTo(x1, y1, x1 - r, y1); p.lineTo(x0 + r, y1); p.quadraticCurveTo(x0, y1, x0, y1 - r); p.lineTo(x0, y0 + r); p.quadraticCurveTo(x0, y0, x0 + r, y0);
  return p;
}

const decal = (w, d, ppu, draw, y) => decalMesh(w, d, ppu, draw, y);

function faceplate(E) {
  const face = new THREE.Group();
  // the front shell: a crisp bevelled moulding with real openings for the window and the action buttons
  face.add(E.mesh(g => {
    const s = rrect(new THREE.Shape(), -0.73, -1.18, 0.73, 1.18, 0.16);
    s.holes.push(rrect(new THREE.Path(), -0.46, 0.15, 0.46, 0.95, 0.05));
    for (const b of [BTN.A, BTN.B]) { const h = new THREE.Path(); h.absarc(b.x, -b.z, 0.142, 0, Math.PI * 2, true); s.holes.push(h); }
    const geo = new THREE.ExtrudeGeometry(s, { depth: 0.1, bevelEnabled: true, bevelThickness: 0.018, bevelSize: 0.014, bevelSegments: 3, curveSegments: 28 }).rotateX(-Math.PI / 2).translate(0, 0.02, 0);
    g.add(geo, C.shell, new THREE.Matrix4(), {});
    // shallow recess around the d-pad and the two small rubber key wells
    g.cyl(0.25, 0.25, 0.006, DPAD[0], 0.136, DPAD[1], 0xdfa52e, { seg: 40 });
    for (const x of [-0.13, 0.13]) g.rbox(0.25, 0.006, 0.1, x, 0.136, 0.96, 0xdfa52e, { ry: 0.45, r: 0.045 });
    // speaker grille: drilled holes in a diagonal pattern
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) g.cyl(0.021, 0.021, 0.006, 0.36 + c * 0.075 - r * 0.03, 0.136, 0.82 + r * 0.075 + c * 0.03, 0x4a3410, { seg: 12 });
    // countersunk screw seats
    for (const [x, z] of Object.values(SCREWS)) g.cyl(0.075, 0.062, 0.006, x, 0.136, z, 0xc28a20, { seg: 28 });
    // underside: screw bosses and stiffening ribs, seen when the shell is open
    for (const [x, z] of Object.values(SCREWS)) g.cyl(0.07, 0.07, 0.12, x, -0.1, z, C.shellIn, { seg: 20 });
    g.box(1.3, 0.05, 0.03, 0, -0.03, 0.05, C.shellIn); g.box(0.03, 0.05, 2.0, -0.62, -0.03, 0, C.shellIn); g.box(0.03, 0.05, 2.0, 0.62, -0.03, 0, C.shellIn);
  }, 0x7a5410, true, 'plastic'));
  // d-pad: hard glossy cross with embossed arrows and a centre dimple
  face.add(E.mesh(g => {
    g.rbox(0.38, 0.06, 0.125, DPAD[0], 0.135, DPAD[1], C.charcoal, { r: 0.018 });
    g.rbox(0.125, 0.06, 0.38, DPAD[0], 0.135, DPAD[1], C.charcoal, { r: 0.018 });
    g.cyl(0.032, 0.028, 0.004, DPAD[0], 0.195, DPAD[1], 0x1c1e24, { seg: 20 });
    for (const [dx, dz, ry] of [[0, -0.13, 0], [0, 0.13, Math.PI], [-0.13, 0, Math.PI / 2], [0.13, 0, -Math.PI / 2]])
      g.cone(0.025, 0.006, DPAD[0] + dx, 0.195, DPAD[1] + dz, 0x4a4e5a, { seg: 3, ry, rx: 0 });
  }, 0x111111, true, 'gloss'));
  // start / select: soft rubber pills
  face.add(E.mesh(g => { for (const x of [-0.13, 0.13]) g.rbox(0.2, 0.04, 0.062, x, 0.136, 0.96, C.rubber, { ry: 0.45, r: 0.028 }); }, 0x333333, true, 'rubber'));
  const power = E.mesh(g => { g.rcyl(0.075, 0.06, 0, 0, 0, C.red, { b: 0.022 }); }, 0x7a1a1a, true, 'gloss');
  power.position.set(-0.5, 0.11, -1.06);
  power.name = 'power';
  // the on/off symbol printed on the button's flat top, so it reads clearly as the power switch (it presses with it)
  power.add(decal(0.095, 0.095, 1400, (x, w, h) => {
    const cx = w / 2, cy = h / 2, r = w * 0.27, lw = w * 0.1;
    x.lineCap = 'round'; x.lineWidth = lw; x.strokeStyle = '#fff6e6';
    x.shadowColor = 'rgba(60,8,8,.45)'; x.shadowBlur = w * 0.04;
    x.beginPath(); x.arc(cx, cy + w * 0.03, r, -Math.PI / 2 + 0.7, -Math.PI / 2 - 0.7 + Math.PI * 2); x.stroke();
    x.beginPath(); x.moveTo(cx, cy - r - w * 0.05); x.lineTo(cx, cy + w * 0.02); x.stroke();
  }, 0.0605));
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.03, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x8a2a32 }));
  led.position.set(-0.6, 0.138, -0.55);
  // printed labels: brand under the window, key names, power
  const W = 1.46, D = 2.36, ppu = 420;
  face.add(decal(W, D, ppu, (x, w, h) => {
    const X = v => (v / W + 0.5) * w, Y = v => (v / D + 0.5) * h;
    x.fillStyle = '#3a2a10'; x.textBaseline = 'middle';
    x.font = `italic ${Math.round(ppu * 0.13)}px "Lilita One", system-ui, sans-serif`; x.textAlign = 'left';
    x.fillText('Pixel Pocket', X(-0.62), Y(0.06));
    x.font = `${Math.round(ppu * 0.045)}px "Lilita One", system-ui, sans-serif`; x.fillStyle = 'rgba(58,42,16,.75)';
    x.fillText('8-BIT  COLOUR  SYSTEM', X(-0.6), Y(0.17));
    x.textAlign = 'center'; x.font = `${Math.round(ppu * 0.06)}px "Lilita One", system-ui, sans-serif`; x.fillStyle = '#3a2a10';
    x.fillText('A', X(BTN.A.x + 0.02), Y(BTN.A.z + 0.2)); x.fillText('B', X(BTN.B.x + 0.02), Y(BTN.B.z + 0.2));
    x.save(); x.font = `${Math.round(ppu * 0.04)}px "Lilita One", system-ui, sans-serif`;
    for (const [t, cx] of [['SELECT', -0.13], ['START', 0.13]]) { x.save(); x.translate(X(cx - 0.03), Y(1.05)); x.rotate(-0.45); x.fillText(t, 0, 0); x.restore(); }
    x.fillText('POWER', X(-0.6), Y(-0.47)); x.restore();
    // the coloured stripes framing the window, a classic touch
    x.lineWidth = ppu * 0.012;
    for (const [col, k] of [['#d8336a', 0], ['#2a7fd0', 1]]) { x.strokeStyle = col; x.beginPath(); x.moveTo(X(-0.66), Y(-1.08 + k * 0.035)); x.lineTo(X(0.66), Y(-1.08 + k * 0.035)); x.stroke(); }
  }, 0.1415));
  face.add(power, led);
  return { face, power, led };
}

function screenModule(E, broken) {
  const grp = new THREE.Group();
  // a metal-framed LCD with a charcoal bezel and an amber flex tail
  const frame = E.mesh(g => {
    g.rbox(0.96, 0.06, 0.84, 0, 0, 0, C.bezel, { r: 0.012 });
    g.rbox(0.86, 0.012, 0.72, 0, 0.06, -0.01, 0x1b1d22, { r: 0.008 });
  }, 0x111111, true, 'gloss');
  const metal = E.mesh(g => {
    for (const x of [-0.5, 0.5]) g.box(0.03, 0.05, 0.7, x * 0.98, 0, 0, C.steel);
    for (const x of [-0.18, 0.18]) g.rbox(0.12, 0.03, 0.05, x, 0.01, 0.435, C.gold, { r: 0.008 });
  }, 0x444444, false, 'metal');
  const flex = E.mesh(g => { g.box(0.5, 0.008, 0.09, 0, 0.002, 0.43, 0xd28a24); }, 0x6a3a10, false, 'rubber');
  const scr = pixelScreen();
  const lcd = new THREE.Mesh(new THREE.PlaneGeometry(0.74, 0.62).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: scr.tex }));
  lcd.position.set(0, 0.073, -0.01); lcd.userData.fx = true;
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.72).rotateX(-Math.PI / 2), E.M.glass);
  glass.position.set(0, 0.077, -0.01); glass.userData.fx = true; glass.raycast = () => {};
  grp.add(frame, metal, flex, lcd, glass);
  grp.add(decal(0.96, 0.84, 400, (x, w, h) => {
    x.fillStyle = 'rgba(220,224,232,.7)'; x.font = '15px "Lilita One", system-ui, sans-serif'; x.textAlign = 'center';
    x.fillText('PP-8 COLOUR DISPLAY', w / 2, h - 7);
    x.fillStyle = '#e04848'; x.beginPath(); x.arc(22, h / 2, 5, 0, Math.PI * 2); x.fill();
  }, 0.0615));
  if (broken) {
    const cracks = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.72).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: crackTexture(), transparent: true, depthWrite: false }));
    cracks.position.set(0, 0.079, -0.01); cracks.userData.fx = true; cracks.raycast = () => {};
    grp.add(cracks);
    scr.set('flicker');
  } else scr.set('off');
  grp.userData.screen = scr;
  grp.userData.frame = frame;
  return grp;
}

// a white two-pin connector housing on a coloured lead
function plug(E) {
  const p = new THREE.Group();
  p.add(E.mesh(g => {
    g.rbox(0.11, 0.07, 0.13, 0, 0, 0, C.white, { r: 0.012 });
    g.box(0.07, 0.012, 0.02, 0, 0.07, 0.02, 0xd8d2c4);               // locking latch
  }, 0x777064, true, 'plastic'));
  p.add(E.mesh(g => { for (const x of [-0.022, 0.022]) g.box(0.014, 0.014, 0.05, x, 0.025, -0.085, C.gold); }, 0x555555, false, 'metal'));
  return p;
}

function button(E) {
  const m = E.mesh(g => {
    g.rcyl(0.165, 0.028, 0, 0, 0, C.magentaDark, { b: 0.008 });
    g.rcyl(0.118, 0.2, 0, 0.028, 0, C.magenta, { b: 0.045 });
  }, 0x5a1030, true, 'gloss');
  m.userData.kind = 'button';
  return m;
}

const screenView = { persp: true, margin: 1.12 };
function screenFrame(ctx, E) {
  const corners = E.portrait ? [[-1.12, 0, -1.24], [1.12, 0, 3.41]] : [[-0.86, 0, -1.26], [3.76, 0, 1.26]];
  return [...corners, [-0.86, 0.5, -1.24], [0.86, 0.5, 1.24]].map(at => ctx.root.localToWorld(V(...at)));
}

// the leads: on wide screens the board as a whole, centred where it already lies, so the view closes in on the
// display and its leads without the board sliding aside (the tools to its right are not needed until the old
// display comes out); on phones just the connector corner
function connectorFrame(ctx, E) {
  if (!E.portrait && !E.mobile) return [[-0.86, 0, -1.26], [0.86, 0, 1.26], [-0.86, 0.5, -1.24], [0.86, 0.5, 1.24]].map(at => ctx.nodes.body.localToWorld(V(...at)));
  return [-0.47, 0.47].flatMap(x => [0.11, 0.39].flatMap(y =>
    [-0.24, 0.47].map(z => ctx.nodes.body.localToWorld(V(x, y, z)))));
}

export default {
  id: 'console',
  name: 'Pocket Console',
  memory: { name: 'Pocket Console', note: 'Remember when two AA batteries meant hours of adventure?' },   // the workshop journal's page for it
  // an elevated, almost top-down workbench view (a little lower on tall screens)
  view: { az: 0, pol: 0.42, polPortrait: 0.36 },
  slotRings: true,   // the first level rings every empty spot a part goes, from the start of each step

  build(E, fixed) {
    const root = new THREE.Group();
    const obj = new THREE.Group();     // the console itself (tools join `root` beside it)
    root.add(obj);
    const nodes = {}, wires = [], screens = [];
    // back shell: a thicker moulding with side details, holding the circuit board
    const body = new THREE.Group();
    body.add(E.mesh(g => {
      g.rbox(1.5, 0.2, 2.4, 0, 0, 0, C.shellBack, { r: 0.04 });
      for (const s of [-1, 1]) g.rbox(0.06, 0.12, 2.36, s * 0.72, 0.18, 0, C.shellBack, { r: 0.012 });
      for (const s of [-1, 1]) g.rbox(1.46, 0.12, 0.06, 0, 0.18, s * 1.17, C.shellBack, { r: 0.012 });
      g.box(1.38, 0.02, 2.28, 0, 0.16, 0, 0x8a6418);                      // dark floor between the walls
      // corner screw posts the front screws bite into
      for (const [x, z] of Object.values(SCREWS)) g.cyl(0.07, 0.07, 0.12, x, 0.18, z, C.shellBack, { seg: 20 });
    }, 0x6a4810, false, 'plastic'));
    body.add(E.mesh(g => {
      g.rbox(0.9, 0.07, 0.05, 0, 0.07, -1.205, 0x1a1b20, { r: 0.01 });     // cartridge slot on the top edge
      g.cyl(0.05, 0.05, 0.07, 0.35, 0.08, 1.17, 0x15161a, { rx: Math.PI / 2 });   // headphone socket
      g.cyl(0.1, 0.1, 0.06, 0.725, 0.12, 0.05, C.charcoal, { rz: Math.PI / 2, seg: 24 });   // volume wheel
      for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; g.box(0.06, 0.012, 0.012, 0.755, 0.12 + Math.sin(a) * 0.1, 0.05 + Math.cos(a) * 0.1, 0x3a3d46, { rx: -a }); }
    }, 0x111111, false, 'rubber'));
    // the circuit board, printed with traces and the gold contacts the keys press on
    const pads = [{ x: BTN.A.x, z: BTN.A.z, r: 0.1 }, { x: BTN.B.x, z: BTN.B.z, r: 0.1 }, { x: DPAD[0], z: DPAD[1], r: 0.15 }];
    body.add(E.mesh(g => { g.box(1.3, 0.04, 2.2, 0, 0.17, 0, 0x2a6d43); }, 0x10301c, false, 'pcb'));
    const top = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 2.2).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: pcbTexture(1.3, 2.2, 300, pads, { text: '© VIKAS 1987', x: 0.44, y: 0.925, align: 'center', size: 0.05 }), roughness: 0.5, metalness: 0.05 }));
    top.position.y = 0.2105; top.receiveShadow = true; top.userData.fx = true; top.raycast = () => {};
    body.add(top);
    // components: chips with metal legs, capacitors, a coin cell, the screen and lead sockets
    body.add(E.mesh(g => {
      g.rbox(0.34, 0.05, 0.24, 0.28, 0.21, 0.98, 0x1d1f24, { r: 0.008 });
      g.rbox(0.24, 0.05, 0.24, DPAD[0], 0.21, 0.95, 0x1d1f24, { r: 0.008 });
      for (const [x, z] of [[0.6, 0.02], [-0.62, 0.08], [0.02, 0.32]]) g.cyl(0.05, 0.05, 0.13, x, 0.21, z, 0x24305a, { seg: 20 });
      for (const x of [-0.18, 0.18]) g.rbox(0.13, 0.06, 0.07, x, 0.21, -0.12, 0x1d1f24, { r: 0.008 });
      for (const x of [-0.52, 0.52]) g.rbox(0.1, 0.05, 0.08, x, 0.21, 0.22, C.white, { r: 0.008 });
    }, 0x0a0a0a, false, 'gloss'));
    body.add(E.mesh(g => {
      for (const [cx, cz, w, d] of [[0.28, 0.98, 0.34, 0.24], [DPAD[0], 0.95, 0.24, 0.24]]) {
        const n = Math.round(w / 0.045);
        for (let i = 0; i < n; i++) for (const s of [-1, 1]) g.box(0.016, 0.012, 0.04, cx - w / 2 + 0.03 + i * (w - 0.06) / (n - 1), 0.212, cz + s * (d / 2 + 0.012), C.steel);
      }
      for (const [x, z] of [[0.6, 0.02], [-0.62, 0.08], [0.02, 0.32]]) g.cyl(0.048, 0.048, 0.008, x, 0.34, z, C.steel, { seg: 20 });
      g.cyl(0.12, 0.12, 0.03, -0.22, 0.21, 0.25, 0xb9bfc8, { seg: 32 });                  // coin cell
      g.cyl(0.03, 0.03, 0.02, 0.36, 0.21, 0.32, C.steel, { seg: 16 });                    // crystal
    }, 0x444444, false, 'metal'));
    obj.add(body);
    // front shell
    const { face, power, led } = faceplate(E);
    face.position.set(0, FACE_Y, 0);
    obj.add(face);
    // Phillips screws: steel heads with a cross recess and a threaded shank
    for (const [k, [x, z]] of Object.entries(SCREWS)) {
      const s = E.mesh(g => {
        g.rcyl(0.062, 0.032, 0, 0, 0, C.steel, { b: 0.016 });
        g.box(0.085, 0.012, 0.018, 0, 0.026, 0, 0x50555e);
        g.box(0.018, 0.012, 0.085, 0, 0.026, 0, 0x50555e);
        g.cyl(0.022, 0.022, 0.2, 0, -0.2, 0, 0xa9afb9, { seg: 12 });
        for (let i = 0; i < 6; i++) g.cyl(0.028, 0.028, 0.008, 0, -0.18 + i * 0.03, 0, 0x9aa0aa, { seg: 12 });
      }, 0x444444, false, 'metal');
      s.position.set(x, 0.14, z);
      s.userData = { ...s.userData, head: 0.04, inPos: V(x, 0.14, z), outPos: V(x, 0.36, z), parent0: face };
      s.name = 'screw' + k;
      face.add(s);
      nodes[s.name] = s;
    }
    // screen and leads
    const screen = screenModule(E, !fixed);
    screen.position.copy(SCREEN_AT);
    screen.name = fixed ? 'newScreen' : 'oldScreen';
    body.add(screen);
    screens.push(screen.userData.screen);
    if (fixed) screen.userData.screen.set('game', false);
    const plugs = {};
    for (const [k, col] of [['R', C.red], ['G', C.green]]) {
      const p = plug(E);
      p.position.copy(JACK[k]);
      p.name = 'plug' + k;
      body.add(p);
      plugs[k] = p;
      nodes[p.name] = p;
      const anchor = V(k === 'R' ? -0.52 : 0.52, 0.25, 0.22);
      wires.push(E.wire(col, () => body.localToWorld(anchor.clone()), () => p.localToWorld(V(0, 0.035, 0.07)), { r: 0.018, lift: 0.04 }));
    }
    if (fixed) {
      for (const k of ['A', 'B']) { const b = button(E); b.position.copy(BTN[k]); face.add(b); }
      led.material.color.set(C.green);
    }
    Object.assign(nodes, { body, face, power, led, [screen.name]: screen, main: obj });
    const slots = {
      slotA: { parent: face, pos: BTN.A, quat: Q(), kind: 'button' },
      slotB: { parent: face, pos: BTN.B, quat: Q(), kind: 'button' },
      jackR: { parent: body, pos: JACK.R, quat: Q(), kind: 'plugR' },
      jackG: { parent: body, pos: JACK.G, quat: Q(), kind: 'plugG' },
      screenSlot: { parent: body, pos: SCREEN_AT, quat: Q(), kind: 'screen' },
      faceShut: { parent: obj, pos: V(0, FACE_Y, 0), quat: Q() },
    };
    plugs.R.userData.kind = 'plugR'; plugs.G.userData.kind = 'plugG';
    return {
      root, nodes, slots, loose: new Set(), home: {}, wires, screens,
      focus: ['face', 'body'],
      shadows: ['body'],
      update(dt) { for (const s of screens) s.update(dt); },
      dispose() { for (const w of wires) w.remove(); },
    };
  },

  // the spare parts and tools laid out on the mat for a repair
  tools(E, ctx) {
    const { nodes } = ctx;
    // screwdriver: red fluted handle with a black rubber grip, chrome shaft (its tip is the origin)
    const driver = nodes.driver = new THREE.Group();
    driver.add(E.mesh(g => {
      g.cyl(0.024, 0.024, 0.42, 0, 0.05, 0, 0xd5dae2, { seg: 16 });
      g.cyl(0.012, 0.024, 0.06, 0, 0, 0, 0x8d939e, { seg: 16 });
      g.cyl(0.04, 0.03, 0.05, 0, 0.44, 0, 0xc0c6cf, { seg: 20 });
    }, 0x444444, true, 'metal'));
    driver.add(E.mesh(g => {
      g.rcyl(0.085, 0.42, 0, 0.47, 0, 0xd8352a, { b: 0.04 });
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; g.rbox(0.03, 0.26, 0.03, Math.cos(a) * 0.084, 0.6, Math.sin(a) * 0.084, 0xb92a21, { r: 0.012 }); }
    }, 0x6a1410, true, 'gloss'));
    driver.add(E.mesh(g => {
      g.rcyl(0.09, 0.12, 0, 0.49, 0, 0x22242a, { b: 0.03 });
      g.rcyl(0.07, 0.04, 0, 0.88, 0, 0x22242a, { b: 0.018 });
    }, 0x111111, false, 'rubber'));
    driver.userData.held = Q(-0.35, 0, 0.3);
    driver.userData.liftExtra = 0.1;
    // a magnetic steel parts bowl for the screws, on a rubber foot
    nodes.dish = new THREE.Group();
    nodes.dish.add(E.mesh(g => { g.lathe([[0, 0.01], [0.27, 0.01], [0.33, 0.05], [0.35, 0.12], [0.33, 0.125], [0.31, 0.06], [0.26, 0.035], [0, 0.035]], 0, 0, 0, 0x9aa1ab, { seg: 40 }); }, 0x333333, false, 'metal'));
    nodes.dish.add(E.mesh(g => { g.cyl(0.25, 0.27, 0.012, 0, 0, 0, 0x22242a, { seg: 32 }); }, 0x111111, false, 'rubber'));
    // an orange parts bin for the damaged screen
    nodes.tray = E.mesh(g => {
      g.rbox(1.14, 0.05, 1.0, 0, 0, 0, 0xe2702c, { r: 0.02 });
      for (const s of [-1, 1]) g.rbox(1.14, 0.16, 0.05, 0, 0, s * 0.475, 0xec7b33, { r: 0.018 });
      for (const s of [-1, 1]) g.rbox(0.05, 0.16, 1.0, s * 0.545, 0, 0, 0xec7b33, { r: 0.018 });
    }, 0x6a2a08, false, 'plastic');
    nodes.btnA = button(E); nodes.btnB = button(E);
    nodes.newScreen = screenModule(E, false);
    nodes.newScreen.userData.kind = 'screen';
    ctx.screens.push(nodes.newScreen.userData.screen);
    ctx.slots.screenSlot.src = nodes.newScreen.userData.frame;
    for (const k of ['driver', 'dish', 'tray', 'btnA', 'btnB', 'newScreen']) {
      nodes[k].name = k;
      ctx.root.add(nodes[k]);
    }
    for (const k of ['driver', 'btnA', 'btnB', 'newScreen']) ctx.loose.add(k);
    return ['driver', 'dish', 'tray', 'btnA', 'btnB', 'newScreen'];
  },

  // where the tools sit (root space): around the object on wide screens, in rows below it on tall ones
  layout(portrait) {
    // a neat grid, square to the object: two columns on the right on wide screens (the shell opens to the
    // left), two rows below on tall ones (the shell opens above). The driver's tip is its origin.
    const L = Math.PI / 2;
    return portrait ? {
      dish: [-0.95, 0, 1.95], driver: [0.37, 0.085, 1.95, 0, 0, L], btnA: [0.65, 0, 1.95], btnB: [1.02, 0, 1.95],
      newScreen: [-0.62, 0, 2.95], tray: [0.62, 0, 2.95],
    } : {
      driver: [2.42, 0.085, -0.8, 0, 0, L], btnA: [1.75, 0, 0.05], btnB: [2.15, 0, 0.05], dish: [1.95, 0, 0.85],
      newScreen: [3.2, 0, -0.55], tray: [3.2, 0, 0.65],
    };
  },

  steps: [
    { t: 'tool', tool: 'driver', at: ['screwL', 'screwR'], mode: 'out', dish: 'dish', focus: ['face', 'body', 'driver', 'dish'] },
    // the player lifts the shell off and lays it face down beside the board (above it on tall screens)
    // then the two trade places, so the shell (where the buttons go) takes the middle of the mat while the board
    // waits at the side; once both buttons are in they trade back for the work on the board
    { t: 'move', item: 'face', open: true, to: shellOpen, focus: (ctx, E) => ['face', 'body', ...openArea(ctx, E)], after: (ctx, E) => swap(ctx, E, true) },
    { t: 'place', items: ['btnA', 'btnB'], slots: ['slotA', 'slotB'], focus: ['face', 'btnA', 'btnB', 'body'], after: (ctx, E) => swap(ctx, E, false) },
    // the first lead out and the first back in show the hand at once; the second of each is left to the player
    {
      t: 'pull', item: 'plugR', dir: [0, 0, 1], dist: 0.26, rest: [-0.2, 0.23, 0.26], restRot: [0, 0.3, 0], hintNow: true, focus: connectorFrame, zoom: screenView, dim: false,
      after: (ctx, E) => { ctx.loose.add('plugR'); ctx.home.plugR = homeOf(ctx, ctx.nodes.plugR); screenOff(ctx); },
    },
    {
      t: 'pull', item: 'plugG', dir: [0, 0, 1], dist: 0.26, rest: [0.22, 0.23, 0.28], restRot: [0, -0.35, 0], focus: connectorFrame, zoom: screenView, dim: false,
      after: (ctx, E) => { ctx.loose.add('plugG'); ctx.home.plugG = homeOf(ctx, ctx.nodes.plugG); screenOff(ctx); },
    },
    { t: 'remove', item: 'oldScreen', to: 'tray', hintNow: true, at: [0, 0.07, 0.02], atRot: [0, 0.25, 0.04], focus: screenFrame, zoom: screenView, dim: false },
    { t: 'place', items: ['newScreen'], slots: ['screenSlot'], hintNow: true, focus: screenFrame, zoom: screenView, dim: false },
    { t: 'place', items: ['plugR'], slots: ['jackR'], hintNow: true, focus: connectorFrame, zoom: screenView, dim: false, onSnap: () => sfx.plug() },
    { t: 'place', items: ['plugG'], slots: ['jackG'], focus: connectorFrame, zoom: screenView, dim: false, onSnap: () => sfx.plug() },
    // and sets it back on, right way up
    { t: 'move', item: 'face', to: 'faceShut', hintNow: true, focus: (ctx, E) => ['face', 'body', 'driver', ...openArea(ctx, E)] },
    { t: 'tool', tool: 'driver', at: ['screwL', 'screwR'], mode: 'in', focus: ['face', 'body', 'driver'] },
    {
      t: 'tap', item: 'power', depth: 0.03, focus: ['face', 'body'], zoom: { margin: 1.15 },
      async run(ctx, E) {
        const scr = ctx.nodes.newScreen.userData.screen;
        ctx.nodes.led.material.color.set(C.green);
        sfx.boot();
        scr.set('boot', true);
        E.ripple(ctx.nodes.newScreen.getWorldPosition(V()).add(V(0, 0.2, 0)), 0.6);
        await E.wait(2.1);
      },
    },
  ],

  // home: tapping the console shows it off
  tapHome(ctx, E, fixed) {
    const { root } = ctx;
    const scr = ctx.screens[0];
    if (fixed) { sfx.chip(); if (scr.mode !== 'game') scr.set('game', false); }
    else { sfx.back(); scr.set('flicker'); }
    const y0 = root.position.y;
    return E.tween(0.6, t => { root.position.y = y0 + Math.sin(Math.PI * t) * (fixed ? 0.35 : 0.12); root.rotation.z = fixed ? 0 : Math.sin(t * Math.PI * 4) * 0.04 * (1 - t); }, ease.lin);
  },
};

// where the shell lies once opened: flipped over its left edge on wide screens, over its top edge on tall ones
function shellOpen(ctx, E) {
  const tall = ctx.openTall = E.portrait;
  return tall ? { parent: ctx.nodes.main, pos: V(0, 0.22, -2.6), quat: Q(-Math.PI, 0, 0) }
    : { parent: ctx.nodes.main, pos: V(-1.62, 0.22, 0), quat: Q(0, 0, Math.PI) };
}
// the board and the opened shell trade places (on: the shell to the middle, the board to the open spot; off: back
// again). The shell arcs over the board, which slides along the mat, so the two never pass through each other.
async function swap(ctx, E, on) {
  const { body, face } = ctx.nodes;
  const spot = (ctx.openTall ?? E.portrait) ? V(0, 0, -2.6) : V(-1.62, 0, 0);
  if (on) ctx.faceOpenAt = face.position.clone();
  const faceTo = on ? V(0, face.position.y, 0) : ctx.faceOpenAt, bodyTo = on ? spot : V(0, 0, 0);
  sfx.slide();
  await Promise.all([
    E.move(body, { pos: bodyTo, dur: 0.5, ez: ease.inOut }),
    E.move(face, { pos: faceTo, dur: 0.55, arc: 0.55, ez: ease.inOut }),
  ]);
  sfx.drop();
}
// the open spot's corners, so the camera frames it before the shell gets there
function openArea(ctx, E) {
  const c = (ctx.openTall ?? E.portrait) ? V(0, 0, -2.6) : V(-1.62, 0, 0), m = ctx.nodes.main;
  return [V(-0.75, 0, -1.2), V(0.75, 0.3, 1.2)].map(d => m.localToWorld(c.clone().add(d)));
}

function homeOf(ctx, o) {
  return { pos: ctx.root.worldToLocal(o.getWorldPosition(V())), quat: ctx.root.quaternion.clone().invert().multiply(o.getWorldQuaternion(new THREE.Quaternion())) };
}
