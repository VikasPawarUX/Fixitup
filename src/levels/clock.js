// Level 7 — twin-bell mechanical alarm clock. Its three gears are worn out, it is missing a bell, and its hands are bent.
// It starts facing away: lift the back off, take the three worn gears out into the tray (in any order), fit the three
// new gears one at a time, set the missing bell on its post
// and put the back on. Turn it round, pull the glass off, lift the bent hands out, fit the hour hand and the
// minute hand, put the glass back and wind the key. The gears turn, it ticks, and the alarm rings.
import { THREE } from '../kit.js';
import { V, ease } from '../engine.js';
import { sfx } from '../sfx.js';
import { decalMesh, decalTexture } from '../materials.js';
import { Q, L, FONT, tray, loosen, hop, gearPts } from './parts.js';

const C = { case: 0xd8433a, chrome: 0xd5dae2, brass: 0xd9a84a, dial: 0xfbf4e2, hand: 0x22242a };
const CY = 0.95, R = 0.76, DEPTH = 0.5;           // the case's centre height, radius and depth
const GEARS = { gearA: { at: [0, -0.2], r: 0.26, n: 26 }, gearB: { at: [0.31, 0.1], r: 0.17, n: 18 }, gearC: { at: [-0.3, 0.06], r: 0.12, n: 14 } };
const GEAR_Z = 0.05, HUB_Z = 0.205;
const BELL = { L: V(-0.4, CY + 0.78, 0), R: V(0.4, CY + 0.78, 0) };
const KEY = V(0, CY + R - 0.02, -0.14);
const WINDOW = { x: 0, y: -0.32, r: 0.13 };       // the little window low in the dial that shows the gears

function gear(E, kind) {
  const { r, n } = GEARS[kind];
  const g = E.mesh(k => {
    k.prism(gearPts(r, n), 0.035, 0, 0, 0, C.brass, { bevel: 0.006 });
    k.cyl(r * 0.28, r * 0.28, 0.05, 0, 0, -0.025, 0xc08f34, { rx: L, seg: 20 });
    if (r > 0.15) for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + 0.4; k.cyl(r * 0.18, r * 0.18, 0.04, Math.cos(a) * r * 0.58, Math.sin(a) * r * 0.58, -0.02, 0x9a7428, { rx: L, seg: 14 }); }
  }, 0x6a4a10, true, 'metal');
  g.userData.kind = kind;
  g.userData.liftExtra = -0.2;
  return g;
}

// the worn-out gears the broken clock still has in it: the same wheels, but dull grey steel, dusty and scratched,
// with some teeth snapped off (`gone`: worn down to the root) and some chipped short
const WORN = { gearA: { gone: [3, 4, 15], chipped: [9, 21] }, gearB: { gone: [5], chipped: [12, 13] }, gearC: { gone: [2, 3], chipped: [9] } };
function wornGearPts(r, n, gone, chipped) {
  const pts = [], d = Math.min(0.035, r * 0.16), s = Math.PI * 2 / n;
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2;
    const tip = gone.includes(i) ? [[0, r - d], [0.68, r - d]]                                                   // nothing left but the root
      : chipped.includes(i) ? [[0, r - d], [0.18, r - d * 0.35], [0.42, r - d * 0.6], [0.68, r - d]]            // a jagged stub
      : [[0, r - d], [0.18, r], [0.5, r], [0.68, r - d]];
    for (const [k, rr] of tip) pts.push([Math.cos(a + k * s) * rr, Math.sin(a + k * s) * rr]);
  }
  return pts;
}
// dust and scratches over a worn gear's face (inside its root circle, so nothing shows where teeth are missing)
const grimeTex = {};
function grime(kind) {
  if (grimeTex[kind]) return grimeTex[kind];
  const { r, n } = GEARS[kind], d = Math.min(0.035, r * 0.16);
  let k = kind.charCodeAt(4) * 977;
  const rnd = () => ((k = (k * 16807) % 2147483647) / 2147483647);
  return (grimeTex[kind] = decalTexture(256, 256, (x, w) => {
    const c = w / 2, R = c * (r - d) / r * 0.97;
    x.save(); x.beginPath(); x.arc(c, c, R, 0, Math.PI * 2); x.clip();
    for (let i = 0; i < 22; i++) {                                            // a mottled film of grey-brown dust
      const X = c + (rnd() - 0.5) * R * 1.6, Y = c + (rnd() - 0.5) * R * 1.6, rr = R * (0.15 + rnd() * 0.35);
      const g = x.createRadialGradient(X, Y, 0, X, Y, rr);
      g.addColorStop(0, `rgba(${118 + rnd() * 30},${108 + rnd() * 22},${92 + rnd() * 18},.55)`); g.addColorStop(1, 'rgba(120,108,92,0)');
      x.fillStyle = g; x.fillRect(0, 0, w, w);
    }
    for (let i = 0; i < 140; i++) { x.fillStyle = `rgba(70,62,52,${0.25 + rnd() * 0.3})`; x.beginPath(); x.arc(c + (rnd() - 0.5) * R * 1.9, c + (rnd() - 0.5) * R * 1.9, 0.6 + rnd() * 1.3, 0, Math.PI * 2); x.fill(); }
    x.lineCap = 'round';
    for (let i = 0; i < 16; i++) {                                            // scratches: bright gouges with a dark edge
      const a = rnd() * Math.PI * 2, rr = R * (0.2 + rnd() * 0.75), len = 0.25 + rnd() * 0.6, X = c + Math.cos(a) * rr, Y = c + Math.sin(a) * rr, b = a + Math.PI / 2 + (rnd() - 0.5) * 0.9;
      const ex = X + Math.cos(b) * R * len * 0.5, ey = Y + Math.sin(b) * R * len * 0.5;
      x.strokeStyle = 'rgba(40,38,36,.35)'; x.lineWidth = 2.2; x.beginPath(); x.moveTo(X + 1, Y + 1); x.lineTo(ex + 1, ey + 1); x.stroke();
      x.strokeStyle = 'rgba(236,234,228,.55)'; x.lineWidth = 1.2; x.beginPath(); x.moveTo(X, Y); x.lineTo(ex, ey); x.stroke();
    }
    x.restore();
  }));
}
function wornGear(E, kind) {
  const { r, n } = GEARS[kind], { gone, chipped } = WORN[kind];
  const g = new THREE.Group();
  g.add(E.mesh(k => {
    k.prism(wornGearPts(r, n, gone, chipped), 0.035, 0, 0, 0, 0xc4c7cb, { bevel: 0.006 });
    k.cyl(r * 0.28, r * 0.28, 0.05, 0, 0, -0.025, 0xaeb1b6, { rx: L, seg: 20 });
    if (r > 0.15) for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + 0.4; k.cyl(r * 0.18, r * 0.18, 0.04, Math.cos(a) * r * 0.58, Math.sin(a) * r * 0.58, -0.02, 0x8d9095, { rx: L, seg: 14 }); }
  }, 0x3a3a3c, true, 'worn'));
  // the grime on both faces: the back one shows in the clock, the front one once it lies in the tray
  const mat = new THREE.MeshStandardMaterial({ map: grime(kind), transparent: true, depthWrite: false, roughness: 1, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  for (const side of [1, -1]) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(2 * r, 2 * r), mat);
    p.position.z = side * 0.0185; if (side < 0) p.rotation.y = Math.PI;
    p.userData.fx = true; p.raycast = () => {};
    g.add(p);
  }
  g.userData.kind = 'old' + kind;
  g.userData.liftExtra = -0.2;
  return g;
}

// a chrome bell dome (mouth down) on a little stem
function bell(E) {
  const b = E.mesh(k => {
    k.lathe([[0, 0.3], [0.08, 0.29], [0.18, 0.22], [0.25, 0.08], [0.28, 0.0], [0.26, 0.0], [0.23, 0.07], [0.16, 0.2], [0.07, 0.26], [0, 0.27]], 0, 0, 0, C.chrome, { seg: 36 });
    k.cyl(0.025, 0.025, 0.08, 0, 0.29, 0, C.chrome, { seg: 10 });
  }, 0x444444, true, 'metal');
  b.userData.kind = 'bell';
  return b;
}

// clock hands (lying in the XY plane, pivot at the origin, pointing up +y). bent: crooked and dull
function hand(E, kind) {
  const long = kind === 'minute', len = long ? 0.52 : 0.34, w = long ? 0.035 : 0.05;
  const h = E.mesh(k => {
    k.prism([[-w / 2, -0.07], [w / 2, -0.07], [w / 2, len - 0.06], [0, len], [-w / 2, len - 0.06]], 0.012, 0, 0, 0, C.hand);
    k.cyl(0.035, 0.035, 0.014, 0, 0, -0.007, C.hand, { rx: L, seg: 16 });
  }, 0x000000, false, 'gloss');
  h.userData.kind = kind;
  h.userData.liftExtra = -0.25;
  return h;
}
function bentHands(E) {
  const h = E.mesh(k => {
    k.prism([[-0.02, -0.06], [0.02, -0.06], [0.02, 0.22], [0.16, 0.34], [0.13, 0.37], [-0.02, 0.25]], 0.012, 0, 0, 0, 0x5a5650);
    k.prism([[-0.025, -0.05], [0.025, -0.05], [0.025, 0.12], [-0.12, 0.2], [-0.14, 0.17], [-0.025, 0.09]], 0.012, 0, 0, 0.014, 0x5a5650);
    k.cyl(0.035, 0.035, 0.03, 0, 0, -0.007, 0x5a5650, { rx: L, seg: 16 });
  }, 0x000000, false, 'rubber');
  h.rotation.z = -0.6;
  h.userData.kind = 'oldHands';
  return h;
}

// the front glass in its chrome bezel (a loose part: it pulls off forwards)
function glass(E) {
  const g = new THREE.Group();
  g.add(E.mesh(k => { k.ring(R - 0.02, 0.04, 0, 0, 0, C.chrome); }, 0x444444, true, 'metal'));
  const m = new THREE.Mesh(new THREE.CircleGeometry(R - 0.04, 48), new THREE.MeshStandardMaterial({ color: 0xe6f0f4, transparent: true, opacity: 0.18, roughness: 0.02, metalness: 0.2, depthWrite: false }));
  m.userData.noGlow = true; m.renderOrder = 4; m.raycast = () => {};
  g.add(m);
  g.add(E.mesh(k => { k.torus(R * 0.55, 0.008, -0.18, 0.2, 0.002, 0xffffff, { arc: 0.9, from: 1.9 }); }, 0xffffff, false, 'gloss'));   // a glint
  g.userData.kind = 'glass';
  return g;
}

function clock(E, fixed) {
  const grp = new THREE.Group();
  // the drum-shaped case (a hollow ring, so the works show when the back is off) on two splayed feet
  grp.add(E.mesh(g => {
    g.lathe([[R - 0.05, -DEPTH / 2], [R, -DEPTH / 2], [R + 0.02, -DEPTH / 2 + 0.05], [R + 0.02, DEPTH / 2 - 0.05], [R, DEPTH / 2], [R - 0.05, DEPTH / 2], [R - 0.05, -DEPTH / 2]], 0, CY, 0, C.case, { rx: L, seg: 56 });
  }, 0x6a1a10, true, 'gloss'));
  grp.add(E.mesh(g => {
    for (const s of [-1, 1]) { g.beam([s * 0.42, CY - 0.6, 0], [s * 0.58, 0.04, 0], 0.07, C.chrome); g.sph(0.06, s * 0.58, 0.05, 0, C.chrome); }
    for (const b of Object.values(BELL)) { const s = Math.sign(b.x); g.beam([b.x * 0.85, CY + Math.sqrt(R * R - (b.x * 0.85) ** 2) - 0.03, 0], [b.x - s * 0.1, b.y + 0.27, 0], 0.035, C.chrome); }   // bell posts (they run up inside each bell)
    g.beam([0, CY + R - 0.02, 0.12], [0, CY + R + 0.24, 0.12], 0.03, C.chrome);    // hammer stem
    g.cyl(0.03, 0.03, 0.12, KEY.x, KEY.y, KEY.z, C.chrome, { seg: 12 });          // key arbor
    g.ring(R - 0.02, 0.035, 0, CY, DEPTH / 2 - 0.02, C.chrome);                  // front rim
  }, 0x444444, false, 'metal'));
  // the hammer (it buzzes between the bells when the alarm rings)
  const hammer = E.mesh(g => { g.sph(0.05, 0, 0, 0, C.chrome); }, 0x444444, false, 'metal');
  hammer.position.set(0, CY + R + 0.26, 0.12);
  grp.add(hammer);
  // the dial: a printed face with a little window low down, backed by a brass plate the gear pins stand on
  const dial = decalMesh(2 * R - 0.1, 2 * R - 0.1, 300, (x, w, h) => {
    const c = w / 2;
    x.fillStyle = '#fbf4e2'; x.beginPath(); x.arc(c, c, c, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#22242a';
    for (let i = 0; i < 60; i++) { const a = i / 60 * Math.PI * 2; x.save(); x.translate(c, c); x.rotate(a); x.fillRect(-1.5, -c * 0.93, 3, i % 5 ? c * 0.04 : c * 0.09); x.restore(); }
    x.font = FONT(c * 0.2); x.textAlign = 'center'; x.textBaseline = 'middle';
    for (let i = 1; i <= 12; i++) { const a = i / 12 * Math.PI * 2; x.fillText(i, c + Math.sin(a) * c * 0.7, c - Math.cos(a) * c * 0.7 + 3); }
    x.font = FONT(c * 0.1); x.fillStyle = '#d8433a'; x.fillText('WAKEWELL', c, c * 0.62);
    // the window: cut clean through, with a thin brass ring
    x.globalCompositeOperation = 'destination-out';
    const wx = c + WINDOW.x / (R - 0.05) * c, wy = c - WINDOW.y / (R - 0.05) * c, wr = WINDOW.r / (R - 0.05) * c;
    x.beginPath(); x.arc(wx, wy, wr, 0, Math.PI * 2); x.fill();
    x.globalCompositeOperation = 'source-over'; x.strokeStyle = '#c08f34'; x.lineWidth = 5; x.beginPath(); x.arc(wx, wy, wr, 0, Math.PI * 2); x.stroke();
  });
  dial.rotation.x = L; dial.position.set(0, CY, HUB_Z - 0.01);
  grp.add(dial);
  const plate = new THREE.Shape(); plate.absarc(0, 0, R - 0.05, 0, Math.PI * 2);
  const hole = new THREE.Path(); hole.absarc(WINDOW.x, WINDOW.y, WINDOW.r, 0, Math.PI * 2, true); plate.holes.push(hole);
  const back = new THREE.Mesh(new THREE.ShapeGeometry(plate, 32), new THREE.MeshStandardMaterial({ color: 0xc9a050, roughness: 0.45, metalness: 0.6, side: THREE.DoubleSide }));
  back.position.set(0, CY, HUB_Z - 0.02); back.userData.fx = true;
  grp.add(back);
  grp.add(E.mesh(g => {
    for (const { at } of Object.values(GEARS)) g.cyl(0.018, 0.018, HUB_Z - 0.02, at[0], CY + at[1], 0, 0xc9ced6, { rx: L, seg: 10 });    // gear pins
    g.cyl(0.03, 0.03, 0.03, 0, CY, HUB_Z - 0.01, C.chrome, { rx: L, seg: 12 });                                                          // hand arbor
  }, 0x333333, false, 'metal'));
  // the gears (missing when broken), the bells, the hands and the winding key
  const gears = {};
  if (fixed) for (const k of Object.keys(GEARS)) { const g = gear(E, k); g.position.set(GEARS[k].at[0], CY + GEARS[k].at[1], GEAR_Z); grp.add(g); gears[k] = g; }
  // broken, it still has its three worn-out gears on their pins: they come out before the new ones go in
  else for (const k of Object.keys(GEARS)) { const g = wornGear(E, k); g.position.set(GEARS[k].at[0], CY + GEARS[k].at[1], GEAR_Z); g.name = 'old' + k[0].toUpperCase() + k.slice(1); grp.add(g); }
  const bl = bell(E); bl.position.copy(BELL.L); bl.rotation.z = -0.35; grp.add(bl);
  let br = null; if (fixed) { br = bell(E); br.position.copy(BELL.R); br.rotation.z = 0.35; grp.add(br); }
  const hands = {};
  if (fixed) for (const [k, rz] of [['hour', -2.1], ['minute', -0.5]]) { const h = hand(E, k); h.position.set(0, CY, HUB_Z + (k === 'minute' ? 0.015 : 0)); h.rotation.z = rz; grp.add(h); hands[k] = h; }
  else { const h = bentHands(E); h.position.set(0, CY, HUB_Z); h.name = 'oldHands'; grp.add(h); }
  const key = E.mesh(g => {
    g.cyl(0.025, 0.025, 0.1, 0, 0, 0, C.chrome, { seg: 10 });
    g.prism([[-0.16, 0.06], [-0.05, 0.02], [0.05, 0.02], [0.16, 0.06], [0.16, 0.16], [0.05, 0.12], [-0.05, 0.12], [-0.16, 0.16]], 0.03, 0, 0.04, 0, C.chrome, { bevel: 0.008 });
  }, 0x444444, true, 'metal');
  key.position.copy(KEY); key.name = 'key';
  grp.add(key);
  // glass and back cover
  const gl = glass(E); gl.position.set(0, CY, DEPTH / 2 + 0.005); gl.name = 'glass'; grp.add(gl);
  const cover = new THREE.Group();
  cover.add(E.mesh(g => {
    g.cyl(R - 0.02, R - 0.02, 0.04, 0, 0, -0.04, C.case, { rx: L, seg: 48 });
    g.cyl(0.24, 0.24, 0.012, 0, 0, -0.052, 0xb8352c, { rx: L, seg: 32 });
  }, 0x6a1a10, true, 'gloss'));
  cover.position.set(0, CY, -DEPTH / 2 + 0.02); cover.name = 'cover'; cover.userData.kind = 'cover';
  grp.add(cover);
  // a warm glow on the brass plate behind the gears, lit only while the back is off, so the works read clearly
  // in the shadow of the case (an unlit additive disc: no light in the scene, nothing new to compile)
  let lamp = null;
  if (!fixed) {
    lampTex ??= decalTexture(128, 128, (x, w, h) => { const g = x.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); g.addColorStop(0, 'rgba(255,226,170,1)'); g.addColorStop(0.5, 'rgba(255,214,150,.55)'); g.addColorStop(1, 'rgba(255,205,140,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); });
    lamp = new THREE.Mesh(new THREE.PlaneGeometry(2 * R, 2 * R), new THREE.MeshBasicMaterial({ map: lampTex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    lamp.position.set(0, CY - 0.05, HUB_Z - 0.03); lamp.rotation.y = Math.PI;      // facing the open back
    lamp.userData.fx = true; lamp.userData.noBounds = true; lamp.raycast = () => {}; lamp.visible = false;
    grp.add(lamp);
  }
  grp.userData = { gears, hands, hammer, key, cover, glass: gl, lamp };
  return grp;
}
let lampTex = null;

const coverDown = (ctx, E) => ({ parent: ctx.root, pos: E.portrait ? V(0, 0.06, 1.25) : V(-1.75, 0.06, 0.95), quat: Q(L, 0, 0) });

const alarmCamera = view => ({ ...view, pol: view.pol + 0.12, speed: 3.2, persp: true });

function handsFrame(ctx, E) {
  if (!E.portrait && !E.mobile) return ['clock', 'hour', 'minute'];
  const clock = ctx.nodes.clock;
  const face = [-0.68, 0.68].flatMap(x => [-0.67, 0.67].map(y =>
    clock.localToWorld(V(x, CY + y, HUB_Z + 0.06))));
  const parked = E.portrait
    ? [V(-0.32, 0.06, 2.51), V(0.77, 0.06, 3.34)]
    : [V(-3.08, 0.06, -0.18), V(-1.97, 0.06, 0.58)];
  return [...face, ...parked.map(point => ctx.root.localToWorld(point))];
}

export default {
  id: 'clock',
  name: 'Alarm Clock',
  memory: { name: 'Alarm Clock', note: 'Before smartphones, mornings began with a mechanical ring.' },   // the workshop journal's page for it
  view: { az: 0, pol: 0.78, polPortrait: 0.7 },
  celebrationView: alarmCamera,

  build(E, fixed) {
    const root = new THREE.Group(), obj = new THREE.Group();
    root.add(obj);
    const c = clock(E, fixed);
    c.name = 'clock';
    obj.add(c);
    const nodes = { main: obj, clock: c, cover: c.userData.cover, glass: c.userData.glass, key: c.userData.key, hammer: c.userData.hammer };
    c.traverse(o => { if (o.name && !nodes[o.name]) nodes[o.name] = o; });
    const slots = {
      bellSlot: { parent: c, pos: BELL.R, quat: Q(0, 0, 0.35), kind: 'bell' },
      hourSlot: { parent: c, pos: V(0, CY, HUB_Z), quat: Q(0, 0, -2.1), kind: 'hour' },
      minuteSlot: { parent: c, pos: V(0, CY, HUB_Z + 0.015), quat: Q(0, 0, -0.5), kind: 'minute' },
      glassSlot: { parent: c, pos: V(0, CY, DEPTH / 2 + 0.005), quat: Q(), kind: 'glass' },
      coverOn: { parent: c, pos: V(0, CY, -DEPTH / 2 + 0.02), quat: Q() },
    };
    for (const [k, g] of Object.entries(GEARS)) slots[k + 'Slot'] = { parent: c, pos: V(g.at[0], CY + g.at[1], GEAR_Z), quat: Q(), kind: k };
    let spin = 0;
    for (const g of Object.values(c.userData.gears)) g.userData.spinner = true;   // turning on its own axis: its shadow does not change, so it never asks for the shadows to be redrawn (engine _shadows)
    const ctx = {
      root, nodes, loose: new Set(), home: {}, slots,
      focus: ['main'],
      shadows: ['clock'],
      run: 0,
      update(dt) {
        // the inside lights up while the back is off (faded, so it comes on as the cover lifts away)
        const lamp = c.userData.lamp, cv = c.userData.cover;
        if (lamp) {
          const open = cv.parent !== c || cv.position.distanceTo(slots.coverOn.pos) > 0.05;
          const o = lamp.material.opacity + ((open ? 0.42 : 0) - lamp.material.opacity) * (1 - Math.exp(-dt * 4));
          lamp.material.opacity = o; lamp.visible = o > 0.01;
        }
        if (!ctx.run) return;
        spin += dt * ctx.run;
        for (const [k, g] of Object.entries(c.userData.gears)) { g.userData.spinner = true; g.rotation.z = spin * (k === 'gearA' ? 1 : -GEARS.gearA.r / GEARS[k].r); }   // (a gear fitted in the repair too)
      },
      dispose() {},
    };
    return ctx;
  },

  tools(E, ctx) {
    const parts = { gearA: gear(E, 'gearA'), gearB: gear(E, 'gearB'), gearC: gear(E, 'gearC'), bell: bell(E), hour: hand(E, 'hour'), minute: hand(E, 'minute'), tray: tray(E, 0.9, 0.7) };
    for (const [k, o] of Object.entries(parts)) { o.name = k; ctx.nodes[k] = o; ctx.root.add(o); }
    for (const k of ['gearA', 'gearB', 'gearC', 'bell', 'hour', 'minute']) ctx.loose.add(k);
    return Object.keys(parts);
  },

  // gears and hands lie flat on the mat
  layout(portrait) {
    return portrait ? {
      gearA: [-0.95, 0.03, 2.2, 0, -L], gearB: [0.0, 0.03, 2.2, 0, -L], gearC: [0.85, 0.03, 2.2, 0, -L],
      bell: [-0.9, 0, 3.05], hour: [0.05, 0.04, 3.05, 0.4, -L], minute: [0.35, 0.04, 3.1, 0.4, -L], tray: [1.05, 0, 3.15],
    } : {
      gearA: [2.35, 0.03, -0.95, 0, -L], gearB: [2.45, 0.03, -0.15, 0, -L], gearC: [2.3, 0.03, 0.5, 0, -L],
      bell: [-2.35, 0, -0.55], hour: [-2.7, 0.04, 0.3, 0.5, -L], minute: [-2.4, 0.04, 0.35, 0.5, -L], tray: [2.45, 0, 1.35],
    };
  },

  steps: [
    { t: 'flip', item: 'clock', axis: 'y', angle: Math.PI, lift: 0.4, focus: ['clock'] },
    { t: 'move', item: 'cover', open: true, to: coverDown, focus: (ctx, E) => ['clock', ctx.root.localToWorld(coverDown(ctx, E).pos.clone())] },
    {
      // the worn gears come out first, any order, each to its own spot in the tray (they pile up a little, as parts do)
      t: 'remove', items: ['oldGearA', 'oldGearB', 'oldGearC'], to: 'tray', hintNow: true, focus: ['clock', 'tray'],
      at: { oldGearA: [-0.13, 0.045, 0.0], oldGearB: [0.23, 0.08, -0.17], oldGearC: [0.25, 0.045, 0.17] },
      atRot: { oldGearA: [L, 0, 0.3], oldGearB: [L, 0, 1.1], oldGearC: [L, 0, 2.0] },     // grimy face up
    },
    { t: 'place', items: ['gearA', 'gearB', 'gearC'], slots: ['gearASlot', 'gearBSlot', 'gearCSlot'], focus: ['clock', 'gearA', 'gearB', 'gearC'], onSnap: (o, sl, ctx) => { ctx.nodes.clock.userData.gears[o.userData.kind] = o; sfx.click(); } },
    { t: 'place', items: ['bell'], slots: ['bellSlot'], focus: ['clock', 'bell'], onSnap: () => sfx.ding() },
    { t: 'move', item: 'cover', to: 'coverOn', focus: (ctx, E) => ['clock', ctx.root.localToWorld(coverDown(ctx, E).pos.clone())] },
    { t: 'flip', item: 'clock', axis: 'y', angle: Math.PI, lift: 0.4, focus: ['clock'] },
    {
      t: 'pull', item: 'glass', dir: [0, 0, 1], dist: 0.3, sound: 'open', focus: ['clock'],
      before: (ctx, E, r) => { r.step.rest = E.portrait ? [0, 0.04, 1.25] : [-1.75, 0.04, 0.95]; r.step.restRot = [-L, 0, 0]; },
      after: (ctx) => loosen(ctx, 'glass'),
    },
    { t: 'remove', item: 'oldHands', to: 'tray', at: [0.1, 0.13, 0.06], atRot: [-L, 0, 0.6], focus: ['clock', 'tray'] },   // on top of the old gears
    { t: 'place', items: ['hour', 'minute'], slots: ['hourSlot', 'minuteSlot'], focus: handsFrame,
      zoom: { margin: 1.4 }, onSnap: (o, sl, ctx) => { ctx.nodes.clock.userData.hands[o.userData.kind] = o; sfx.click(); } },
    { t: 'place', items: ['glass'], slots: ['glassSlot'], focus: ['clock', 'glass'], onSnap: () => sfx.close() },
    {
      // wind it: turn the key on top round and round
      t: 'turn', item: 'key', axis: 'y', dir: 1, sign: -1, turns: 2, tickEvery: 0.35, focus: ['clock'],
      after: async (ctx, E) => {
        const { clock: c, hammer } = ctx.nodes, u = c.userData;
        E.setFocus([c], { ...alarmCamera(ctx.viewNow), margin: 1.2 });
        // it runs: the gears turn, it ticks, and the hands sweep round to the alarm time
        ctx.run = 2.2;
        const h0 = u.hands.hour.rotation.z, m0 = u.hands.minute.rotation.z;
        let tick = 0;
        await E.tween(2.2, t => {
          u.hands.minute.rotation.z = m0 - t * Math.PI * 2 * 1.2;
          u.hands.hour.rotation.z = h0 - t * Math.PI * 2 * 0.1;
          if (t * 9 > tick) { tick++; sfx.tick(tick % 2); }
        }, ease.inOut);
        // the alarm: the hammer buzzes between the bells and the clock jitters on its feet
        sfx.alarm(1.6);
        const y0 = c.position.y;
        await E.tween(1.6, t => {
          hammer.position.x = Math.sin(t * 140) * 0.16;
          c.position.y = y0 + Math.abs(Math.sin(t * 70)) * 0.03; c.rotation.z = Math.sin(t * 90) * 0.02;
        });
        hammer.position.x = 0; c.position.y = y0; c.rotation.z = 0;
        ctx.run = 0.4;
        E.squash(c, 0.05);
        await E.wait(0.5);
      },
    },
  ],

  tapHome(ctx, E, fixed) {
    const { hammer, clock: c } = ctx.nodes;
    return hop(ctx, E, fixed, () => {
      sfx.alarm(0.6);
      E.tween(0.6, t => { hammer.position.x = Math.sin(t * 140) * 0.16; c.rotation.z = Math.sin(t * 90) * 0.02; }).then(() => { hammer.position.x = 0; c.rotation.z = 0; });
    });
  },
};
