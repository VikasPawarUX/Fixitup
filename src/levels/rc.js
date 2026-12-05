// Level 3 — RC buggy + remote. The buggy has lost a wheel and its motor lead has come unplugged; the remote has
// no batteries. Undo the two body screws, lift the shell off, plug the motor back in, fit the wheel, set the shell
// back and screw it down; then the buggy rolls aside, the remote comes in: slide the battery cover off, fit both
// cells, close it and switch on. The buggy's lights come on and it does a lap of the mat.
import { THREE } from '../kit.js';
import { V, ease } from '../engine.js';
import { sfx } from '../sfx.js';
import { decalMesh } from '../materials.js';
import { Q, L, FONT, screwdriver, dish, screw, battery, addTools, clearTools, loosen, hop } from './parts.js';
import { screwSeat } from './workbench-parts.js';

const C = {
  shell: 0x1f9fd8, shellDark: 0x167fb0, stripe: 0xff7a2e, tub: 0x33363d, arm: 0x8a9099, spring: 0xf5c518,
  tyre: 0x26272b, hub: 0xf5c518, motor: 0xc9ced6, bell: 0xc98a3a, board: 0x2a6d43, pack: 0xf2c230,
  remote: 0xd9dde3, remoteDark: 0x9aa1ab, stick: 0x22242a, power: 0xff6a2a,
};
const WHEELS = { FL: V(0.68, 0.27, -0.62), FR: V(0.68, 0.27, 0.62), RL: V(-0.66, 0.27, -0.62), RR: V(-0.66, 0.27, 0.62) };
const SOCKET = V(0.12, 0.43, 0.1);
const COVER = V(0, 0.24, 0.22);
const BAT = { a: V(0, 0.1, 0.13), b: V(0, 0.1, 0.31) };
const PROFILE = [[-0.9, 0.34], [1.0, 0.34], [1.02, 0.46], [0.56, 0.5], [0.2, 0.7], [-0.3, 0.72], [-0.68, 0.57], [-0.92, 0.54]];

// a chunky off-road wheel: blocky treaded tyre, yellow six-spoke rim (axle along z, centred on the hub)
function wheel(E) {
  const w = new THREE.Group();
  w.add(E.mesh(g => {
    g.lathe([[0.17, -0.11], [0.25, -0.11], [0.27, -0.08], [0.27, 0.08], [0.25, 0.11], [0.17, 0.11]], 0, 0, 0, C.tyre, { rx: L, seg: 36 });
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * Math.PI * 2, r = 0.262;
      for (const s of [-1, 1]) g.box(0.07, 0.03, 0.09, Math.cos(a) * r, Math.sin(a) * r, s * 0.05, C.tyre, { rz: a - L + (s * 0.15) });
    }
  }, 0x111111, true, 'rubber'));
  w.add(E.mesh(g => {
    g.cyl(0.17, 0.17, 0.18, 0, 0, -0.09, C.hub, { rx: L, seg: 28 });
    g.cyl(0.13, 0.13, 0.02, 0, 0, 0.09, 0xd9a80f, { rx: L, seg: 28 });
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; g.box(0.045, 0.12, 0.03, Math.cos(a) * 0.02, Math.sin(a) * 0.02, 0.095, C.hub, { rz: a - L }); }
  }, 0x6a5010, false, 'gloss'));
  w.add(E.mesh(g => { g.cyl(0.045, 0.045, 0.03, 0, 0, 0.1, 0xb8bec8, { rx: L, seg: 6 }); }, 0x333333, false, 'metal'));
  w.userData.kind = 'wheel';
  return w;
}

// the motor lead's plug: a small white two-pin connector
function plug(E) {
  const p = new THREE.Group();
  p.add(E.mesh(g => { g.rbox(0.12, 0.07, 0.09, 0, 0, 0, 0xf4f1ea, { r: 0.012 }); g.box(0.06, 0.01, 0.06, 0, 0.07, 0, 0xd8d4ca); }, 0x666666, true, 'plastic'));
  p.userData.kind = 'motorPlug';
  p.userData.liftExtra = -0.2;
  return p;
}

function car(E, fixed) {
  const grp = new THREE.Group();
  // chassis tub with bumpers, suspension arms and coil-over shocks to each wheel
  grp.add(E.mesh(g => {
    g.rbox(1.55, 0.12, 0.62, 0, 0.16, 0, C.tub, { r: 0.03 });
    g.rbox(0.14, 0.12, 0.78, 0.95, 0.18, 0, C.tub, { r: 0.04 });
    g.rbox(0.14, 0.12, 0.7, -0.95, 0.2, 0, C.tub, { r: 0.04 });
    g.rbox(0.3, 0.22, 0.4, -0.62, 0.26, 0, 0x2a2c31, { r: 0.03 });                        // gearbox
    for (const x of [-0.5, 0.42]) g.rbox(0.05, 0.22, 0.05, x, 0.28, 0, C.tub, { r: 0.012 });   // body posts
  }, 0x111111, false, 'plastic'));
  grp.add(E.mesh(g => {
    for (const w of Object.values(WHEELS)) {
      const sx = Math.sign(w.z);
      g.beam([w.x * 0.7, 0.22, sx * 0.26], [w.x, 0.27, w.z - sx * 0.12], 0.05, C.arm, { caps: true });
      g.beam([w.x * 0.55, 0.52, sx * 0.22], [w.x, 0.3, w.z - sx * 0.13], 0.035, 0xb8bec8);
    }
    g.cyl(0.13, 0.13, 0.32, -0.36, 0.33, -0.16, C.motor, { rx: L, seg: 24 });               // motor can
    for (let i = 0; i < 6; i++) g.box(0.012, 0.27, 0.3, -0.36, 0.2 + 0.0, -0.31 + i * 0.06, 0xaeb4bd, { rx: L });
  }, 0x444444, false, 'metal'));
  grp.add(E.mesh(g => {
    for (const w of Object.values(WHEELS)) {
      const sx = Math.sign(w.z);
      const a = V(w.x * 0.55, 0.52, sx * 0.22), b = V(w.x, 0.3, w.z - sx * 0.13);
      for (let k = 0; k < 7; k++) { const p = a.clone().lerp(b, 0.15 + k * 0.1); g.sph(0.03, p.x, p.y, p.z, C.spring, { seg: 10 }); }
    }
    g.cyl(0.13, 0.13, 0.04, -0.36, 0.33, 0.16, C.bell, { rx: L, seg: 24 });                // brass end bell
  }, 0x6a5010, false, 'gloss'));
  // receiver board with its plug socket, and the yellow battery pack
  grp.add(E.mesh(g => {
    g.rbox(0.34, 0.1, 0.36, SOCKET.x, 0.22, 0, C.board, { r: 0.01 });
    g.rbox(0.16, 0.04, 0.1, SOCKET.x, 0.32, SOCKET.z, 0xf4f1ea, { r: 0.008 });               // header socket
    g.rbox(0.5, 0.15, 0.3, 0.6, 0.22, 0, C.pack, { r: 0.04 });
  }, 0x222222, false, 'pcb'));
  // the wheels (one missing when broken)
  const wheels = {};
  for (const [k, p] of Object.entries(WHEELS)) {
    if (!fixed && k === 'FR') continue;
    const w = wheel(E); w.position.copy(p); if (p.z < 0) w.rotation.y = Math.PI; grp.add(w); wheels[k] = w;
  }
  // the body shell: a cab-forward buggy shell with a roof scoop, windscreen, rear wing and headlights
  const shell = new THREE.Group();
  shell.add(E.mesh(g => {
    g.prism(PROFILE, 0.88, 0, 0, 0, C.shell, { bevel: 0.035 });
    for (const s of [-1, 1]) g.rbox(0.05, 0.24, 0.05, -0.9, 0.56, s * 0.3, C.shellDark, { r: 0.015 });
    g.rbox(0.3, 0.035, 0.95, -0.92, 0.79, 0, C.stripe, { r: 0.015 });                        // wing
  }, 0x0a3a60, true, 'gloss'));
  shell.add(E.mesh(g => {
    g.rbox(0.4, 0.02, 0.8, 0.38, 0.628, 0, 0x27384f, { r: 0.01, rz: -0.51 });                 // windscreen
    for (const s of [-1, 1]) g.rbox(0.34, 0.14, 0.02, 0.05, 0.5, s * 0.452, 0x1d2330, { r: 0.01 });   // side windows
  }, 0x000000, false, 'gloss'));
  // headlights: their glass gets its own material so it can light up
  const lampMat = new THREE.MeshStandardMaterial({ color: 0xfff6d8, emissive: 0xffe9a0, emissiveIntensity: 0, roughness: 0.2 });
  const lamps = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.03, 20).rotateZ(L), lampMat);
  const lamp2 = lamps.clone();
  lamps.position.set(1.035, 0.42, -0.24); lamp2.position.set(1.035, 0.42, 0.24);
  shell.add(lamps, lamp2);
  shell.add(E.mesh(g => { for (const s of [-1, 1]) g.cyl(0.085, 0.085, 0.03, 1.02, 0.42, s * 0.24, 0xc9ced6, { rz: L, seg: 20 }); }, 0x333333, false, 'metal'));
  // number roundel and stripes on the roof and hood
  shell.add(decalMesh(0.42, 0.86, 300, (x, w, h) => {
    x.fillStyle = '#ff7a2e'; x.fillRect(w * 0.38, 0, w * 0.24, h);
    x.fillStyle = '#fff7ea'; x.beginPath(); x.arc(w / 2, h / 2, w * 0.36, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#1d2330'; x.font = FONT(64); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('07', w / 2, h / 2 + 3);
  }, 0.758).translateX(-0.05));
  shell.add(decalMesh(0.44, 0.86, 300, (x, w, h) => {
    x.fillStyle = '#ff7a2e'; x.fillRect(w * 0.38, 0, w * 0.24, h);
    x.save(); x.translate(w * 0.2, h / 2); x.rotate(-Math.PI / 2); x.fillStyle = '#fff7ea'; x.font = FONT(30); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('DUNE RACER', 0, 0); x.restore();
  }, 0.0).translateX(0.79).translateY(0.517).rotateZ(-0.087));
  shell.name = 'shell';
  grp.add(shell);
  // two screws hold the shell down (one on the hood, one on the rear deck)
  const screws = { screwF: screw(E, shell, 0.64, 0.525, 0, { name: 'screwF' }), screwR: screw(E, shell, -0.74, 0.59, 0, { name: 'screwR' }) };
  shell.add(E.mesh(g => {
    screwSeat(g, V(screws.screwF.position.x, 0.534, 0), C.shellDark, { rz: -0.09 });
    screwSeat(g, V(screws.screwR.position.x, 0.60, 0), C.shellDark, { rz: 0.124 });
  }, C.shellDark));
  // the motor lead: its plug sits in the socket when fixed, lies loose beside the motor when broken
  const lead = plug(E);
  lead.name = 'motorPlug';
  if (fixed) lead.position.copy(SOCKET); else { lead.position.set(-0.12, 0.3, 0.42); lead.rotation.y = 0.6; }
  grp.add(lead);
  const wires = [
    E.wire(0xd8352a, () => grp.localToWorld(V(-0.36, 0.42, 0.18)), () => lead.localToWorld(V(-0.03, 0.03, 0)), { r: 0.014, lift: 0.08 }),
    E.wire(0x1d1f24, () => grp.localToWorld(V(-0.3, 0.42, 0.18)), () => lead.localToWorld(V(0.03, 0.03, 0)), { r: 0.014, lift: 0.08 }),
  ];
  grp.userData = { wheels, shell, lamps: lampMat, lead, screws, wires, kind: 'car' };
  return grp;
}

function remote(E, fixed) {
  const grp = new THREE.Group();
  // the case: a base with a recessed battery bay at the front, sticks and the power key on the raised back
  grp.add(E.mesh(g => {
    g.rbox(1.5, 0.11, 1.0, 0, 0, 0, C.remote, { r: 0.05 });
    g.rbox(1.5, 0.14, 0.5, 0, 0.1, -0.25, C.remote, { r: 0.05 });
    g.rbox(1.5, 0.14, 0.08, 0, 0.1, 0.46, C.remote, { r: 0.03 });
    for (const s of [-1, 1]) g.rbox(0.44, 0.14, 0.44, s * 0.53, 0.1, 0.22, C.remote, { r: 0.03 });   // the battery bay: exactly one AA long
    g.rbox(1.46, 0.012, 0.96, 0, 0.1, 0, C.remoteDark, { r: 0.04 });                       // seam
  }, 0x555b66, true, 'plastic'));
  grp.add(E.mesh(g => {
    g.rbox(0.66, 0.01, 0.38, 0, 0.1, 0.22, 0x2a2c31, { r: 0.02 });                       // bay floor
    for (const [x, z] of [[-0.42, -0.2], [0.42, -0.2]]) { g.cyl(0.17, 0.17, 0.03, x, 0.24, z, C.stick, { seg: 28 }); g.cyl(0.09, 0.11, 0.05, x, 0.26, z, 0x30333a, { seg: 20 }); }
    for (const [x, z] of [[-0.42, -0.2], [0.42, -0.2]]) g.sph(0.055, x + 0.02, 0.5, z - 0.03, C.stick);
  }, 0x111111, false, 'rubber'));
  grp.add(E.mesh(g => {
    for (const [x, z] of [[-0.42, -0.2], [0.42, -0.2]]) g.beam([x, 0.28, z], [x + 0.02, 0.48, z - 0.03], 0.035, 0xc9ced6, { caps: false });
    g.beam([0.6, 0.25, -0.46], [0.98, 0.3, -1.3], 0.03, 0xc9ced6);                        // antenna, folded back
    g.sph(0.035, 0.98, 0.3, -1.3, 0xc9ced6);
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) g.ring(0.04, 0.008, s * 0.3, 0.17, 0.13 + k * 0.06, 0xc9ced6, { ry: L });   // contact springs, touching the batteries' ends
  }, 0x444444, false, 'metal'));
  grp.add(decalMesh(0.9, 0.12, 400, (x, w, h) => { x.fillStyle = '#4a4f58'; x.font = FONT(36); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('RACE-LINK 27', w / 2, h / 2 + 2); }, 0.2415).translateZ(-0.43));
  // the power key and its LED
  const power = E.mesh(g => { g.rcyl(0.075, 0.05, 0, 0, 0, C.power, { b: 0.02 }); }, 0x7a2a08, true, 'gloss');
  power.position.set(0, 0.24, -0.27);
  power.name = 'power';
  // the on/off symbol printed on the key's flat top, so it reads clearly as the power switch (it presses with it)
  power.add(decalMesh(0.095, 0.095, 1400, (x, w, h) => {
    const cx = w / 2, cy = h / 2, r = w * 0.27, lw = w * 0.1;
    x.lineCap = 'round'; x.lineWidth = lw; x.strokeStyle = '#fff6e6';
    x.shadowColor = 'rgba(80,24,4,.45)'; x.shadowBlur = w * 0.04;
    x.beginPath(); x.arc(cx, cy + w * 0.03, r, -Math.PI / 2 + 0.7, -Math.PI / 2 - 0.7 + Math.PI * 2); x.stroke();
    x.beginPath(); x.moveTo(cx, cy - r - w * 0.05); x.lineTo(cx, cy + w * 0.02); x.stroke();
  }, 0.0505));
  grp.add(power);
  const ledMat = new THREE.MeshStandardMaterial({ color: 0x5a1a14, emissive: 0xff3a2a, emissiveIntensity: 0, roughness: 0.3 });
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 8), ledMat);
  led.position.set(0, 0.245, -0.07); led.userData.fx = true;
  grp.add(led);
  // the sliding battery cover over the bay
  const cover = E.mesh(g => {
    g.rbox(0.72, 0.03, 0.42, 0, 0, 0, C.remoteDark, { r: 0.015 });
    for (let i = 0; i < 4; i++) g.rbox(0.36, 0.01, 0.025, 0, 0.03, 0.1 + i * 0.04 - 0.06, 0x80878f, { r: 0.004 });
  }, 0x333a44, true, 'plastic');
  cover.position.copy(COVER);
  cover.name = 'rcover';
  cover.userData.kind = 'rcover';
  grp.add(cover);
  if (fixed) for (const k of ['a', 'b']) { const b = battery(E); b.position.copy(BAT[k]); grp.add(b); }
  grp.userData = { power, led: ledMat, cover, kind: 'remote' };
  return grp;
}

// a warm pool of light thrown on the mat ahead of the buggy
let beamTex = null;
function beam() {
  if (!beamTex) {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 4, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,236,170,0.9)'); g.addColorStop(1, 'rgba(255,236,170,0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    beamTex = new THREE.CanvasTexture(c); beamTex.colorSpace = THREE.SRGBColorSpace;
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.9).rotateX(-L), new THREE.MeshBasicMaterial({ map: beamTex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  m.position.set(1.6, 0.03, 0); m.userData.fx = true; m.raycast = () => {};
  return m;
}

// the buggy's lap of the mat: an ellipse round the remote, wheels turning, nose following the curve
// where the buggy and its remote stand on the shelf (and where the finale parks them)
const SHELF = { car: { pos: V(0, 0, -0.45), yaw: -0.08 }, remote: { pos: V(0.25, 0, 1.25), yaw: 0.12 } };

// the end of the finale, the same for every screen: from wherever the lap left it, the buggy pulls away the way it
// was heading and drives a smooth curve to its shelf spot, wheels slowing as it rolls in; the remote slides to its
// own spot meanwhile, and the lamps, their beam and the remote's light fade out. It arrives facing the way it faces
// on the shelf whenever a gentle curve allows that (a wide screen, where the lap ends off to the side); where the
// lap ends straight above the spot (a tall screen) no gentle curve can, so it arrives a little across and swings
// its nose round the last of the way as it settles, a small drift into the parking space
const fwd = y => V(Math.cos(y), 0, -Math.sin(y));                     // the buggy's nose (yaw as onLap gives it)
function bez(P, t, out) { const u = 1 - t; return out.set(0, 0, 0).addScaledVector(P[0], u * u * u).addScaledVector(P[1], 3 * u * u * t).addScaledVector(P[2], 3 * u * t * t).addScaledVector(P[3], t * t * t); }
function parkPath(p0, y0, p3, y3) {
  const a = V(), b = V(), c = V(), N = 80;
  // the tightest turn on a curve (its smallest radius), from three nearby points at a time; 0 for a curve that
  // doubles back on itself anywhere (it would overshoot the spot and the nose would flip round)
  const tightest = P => {
    let r = Infinity;
    for (let i = 1; i < N; i++) {
      bez(P, (i - 1) / N, a); bez(P, i / N, b); bez(P, (i + 1) / N, c);
      if ((b.x - a.x) * (c.x - b.x) + (b.z - a.z) * (c.z - b.z) <= 0) return 0;
      const ab = a.distanceTo(b), bc = b.distanceTo(c), ca = c.distanceTo(a);
      const area = Math.abs((b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x)) / 2;
      if (area > 1e-12) r = Math.min(r, ab * bc * ca / (4 * area));
    }
    return r;
  };
  let best = null;
  for (const deg of [0, 15, -15, 30, -30, 45, -45, 60, -60, 75, -75, 90, -90]) {
    const ya = y3 + deg * Math.PI / 180;
    let top = null;
    for (let k0 = 0.4; k0 <= 2.01; k0 += 0.2) for (let k3 = 0.4; k3 <= 2.01; k3 += 0.2) {
      const P = [p0, p0.clone().addScaledVector(fwd(y0), k0), p3.clone().addScaledVector(fwd(ya), -k3), p3];
      const r = tightest(P);
      if (!top || r > top.r) top = { P, r, drift: deg };
    }
    if (top.r >= 0.28) return top;                                      // the least drift that drives gently
    if (!best || top.r > best.r) best = top;
  }
  return best;
}

// worked out while the buggy waits at the start of its lap (where the lap also ends), so the search never costs a
// frame in the middle of the motion
function planPark(ctx) {
  const { p, yaw } = onLap(ctx, lapPath(ctx.portraitPlay).th0);
  return parkPath(p, yaw, SHELF.car.pos.clone(), SHELF.car.yaw);
}

async function parkOnShelf(ctx, E, glow, path) {
  const { car: c, remote: r } = ctx.nodes;
  const y3 = SHELF.car.yaw, P = path.P;
  const q = V(), d = V();
  E.move(r, { pos: SHELF.remote.pos.clone(), rot: [0, SHELF.remote.yaw, 0], dur: 0.8, ez: ease.inOut });
  const led = r.userData.led, lamps = c.userData.lamps, e0 = led.emissiveIntensity, l0 = lamps.emissiveIntensity, g0 = glow.material.opacity;
  let along = c.rotation.y;
  const settleFrom = path.drift ? 0.4 : 0.85;                         // where the nose starts turning to its shelf heading
  await E.tween(1.6, t => {
    const s = ease.inOut(t);                                         // (the lap slows to a stop: pull away gently)
    c.position.copy(bez(P, s, q));
    // nose along the curve, then round to the shelf heading (the short way) as it settles
    if (s < 0.995) { bez(P, Math.min(1, s + 0.01), d).sub(q); if (d.lengthSq() > 1e-10) { let y = Math.atan2(-d.z, d.x); while (y - along > Math.PI) y -= Math.PI * 2; while (y - along < -Math.PI) y += Math.PI * 2; along = y; } }
    const yEnd = y3 + Math.PI * 2 * Math.round((along - y3) / (Math.PI * 2)), w = Math.max(0, Math.min(1, (s - settleFrom) / (1 - settleFrom)));
    c.rotation.set(0, along + (yEnd - along) * w * w * (3 - 2 * w), 0);
    ctx.rolling = 14 * Math.sin(Math.PI * s);
    const f = Math.max(0, 1 - t * 1.4);
    lamps.emissiveIntensity = l0 * f; glow.material.opacity = g0 * f; led.emissiveIntensity = e0 * f;
  }, ease.lin);
  c.position.copy(SHELF.car.pos); c.rotation.set(0, y3, 0);
  ctx.rolling = 0;
  glow.removeFromParent(); glow.geometry.dispose(); glow.material.dispose();
}

function lapPath(portrait) { return portrait ? { rx: 1.75, rz: 2.35, th0: -L } : { rx: 2.75, rz: 1.85, th0: Math.PI }; }
function onLap(ctx, th) {
  const { rx, rz } = lapPath(ctx.portraitPlay);
  const p = V(rx * Math.cos(th), 0, rz * Math.sin(th)), t = V(-rx * Math.sin(th), 0, rz * Math.cos(th));
  return { p, yaw: Math.atan2(-t.z, t.x) };
}

// the motor lead going back in: on wide screens the view closes in on the chassis alone (the car's bounds still
// take in the shell lying off to its left, which left the lead small at the side), so the loose lead and its
// socket sit in the middle; phones keep the whole car
const plugFocus = (ctx, E) => (E.portrait || E.mobile ? ['car']
  : [-1.05, 1.05].flatMap(x => [0, 0.6].flatMap(y => [-0.8, 0.8].map(z => ctx.nodes.car.localToWorld(V(x, y, z))))));

export default {
  id: 'rc',
  name: 'RC Buggy',
  memory: { name: 'RC Car', note: 'Every driveway was a racetrack.' },   // the workshop journal's page for it
  view: { az: 0, pol: 0.58, polPortrait: 0.48 },

  build(E, fixed) {
    const root = new THREE.Group(), obj = new THREE.Group();
    root.add(obj);
    const c = car(E, fixed), r = remote(E, fixed);
    c.name = 'car'; r.name = 'remote';
    obj.add(c, r);
    c.position.copy(SHELF.car.pos); c.rotation.y = SHELF.car.yaw;
    r.position.copy(SHELF.remote.pos); r.rotation.y = SHELF.remote.yaw;
    const nodes = { main: obj, car: c, remote: r, ...c.userData.screws, shell: c.userData.shell, motorPlug: c.userData.lead, power: r.userData.power, rcover: r.userData.cover };
    let spin = 0;
    for (const w of Object.values(c.userData.wheels)) w.userData.spinner = true;   // turning on its own axis: its shadow does not change, so it never asks for the shadows to be redrawn (engine _shadows)
    const ctx = {
      root, nodes, loose: new Set(), home: {}, wires: c.userData.wires,
      focus: ['main'],
      shadows: ['car', 'remote'],
      slots: {
        wheelSlot: { parent: c, pos: WHEELS.FR, quat: Q(), kind: 'wheel' },
        plugSlot: { parent: c, pos: SOCKET, quat: Q(), kind: 'motorPlug' },
        shellOn: { parent: c, pos: V(0, 0, 0), quat: Q() },
        batA: { parent: r, pos: BAT.a, quat: Q(), kind: 'battery' },
        batB: { parent: r, pos: BAT.b, quat: Q(), kind: 'battery' },
        coverSlot: { parent: r, pos: COVER, quat: Q(), kind: 'rcover' },
      },
      rolling: 0,
      update(dt) {
        spin += dt * ctx.rolling;
        for (const w of Object.values(c.userData.wheels)) { w.userData.spinner = true; w.rotation.z = -spin * (w.rotation.y ? -1 : 1); }   // (a wheel fitted in the repair too)
      },
      dispose() { for (const w of c.userData.wires) w.remove(); },
    };
    return ctx;
  },

  arrangePlay(ctx, E) {
    const { car: c, remote: r } = ctx.nodes;
    c.position.set(0, 0, 0); c.rotation.set(0, 0, 0);
    r.position.set(9, 0, 0); r.rotation.set(0, 0, 0); r.visible = false;
  },

  tools(E, ctx) {
    const spare = { driver: screwdriver(E), dish: dish(E), wheel: wheel(E), bat1: battery(E), bat2: battery(E) };
    spare.wheel.userData.liftExtra = 0.05;
    return addTools(ctx, spare, ['driver', 'wheel', 'bat1', 'bat2']);
  },

  layout(portrait) {
    return portrait ? {
      driver: [0.45, 0.085, 1.65, 0, 0, L], dish: [-0.95, 0, 1.65], wheel: [1.15, 0.27, 1.75, 0.2],
      bat1: [-0.95, 0, 2.3], bat2: [-0.95, 0, 2.65],
    } : {
      driver: [2.35, 0.085, -0.75, 0, 0, L], dish: [1.95, 0, 0.55], wheel: [2.95, 0.27, 0.45, 0.3],
      bat1: [2.4, 0, -1.6], bat2: [2.4, 0, -1.25],
    };
  },

  steps: [
    { t: 'tool', tool: 'driver', at: ['screwF', 'screwR'], mode: 'out', dish: 'dish', focus: ['car', 'driver', 'dish'] },
    {
      // lift the shell off and set it down beside the chassis
      t: 'move', item: 'shell', open: true, focus: (ctx, E) => ['car', ...shellArea(ctx, E)],
      to: (ctx, E) => (ctx.shellTall = E.portrait) ? { parent: ctx.nodes.car, pos: V(0, -0.3, -1.95), quat: Q(0, 0.1, 0) } : { parent: ctx.nodes.car, pos: V(-2.45, -0.3, 0.1), quat: Q(0, 0.12, 0) },
      after: (ctx) => loosen(ctx, 'motorPlug'),
    },
    { t: 'place', items: ['motorPlug'], slots: ['plugSlot'], focus: plugFocus, zoom: { margin: 1.35 }, onSnap: () => sfx.plug() },
    { t: 'place', items: ['wheel'], slots: ['wheelSlot'], focus: ['car', 'wheel'], onSnap: (o, sl, ctx) => { ctx.nodes.car.userData.wheels.FR = o; sfx.click(); } },
    { t: 'move', item: 'shell', to: 'shellOn', focus: (ctx, E) => ['car', ...shellArea(ctx, E)] },
    { t: 'tool', tool: 'driver', at: ['screwF', 'screwR'], mode: 'in', focus: ['car', 'driver'] },
    {
      // the buggy rolls aside to wait, and the remote comes in
      t: 'auto', focus: ['car'],
      async run(ctx, E) {
        const { car: c, remote: r } = ctx.nodes;
        clearTools(ctx, E, ['driver', 'dish']);
        ctx.portraitPlay = E.portrait;
        const { p, yaw } = onLap(ctx, lapPath(E.portrait).th0);
        ctx.rolling = 6;
        sfx.slide();
        await E.move(c, { pos: p, rot: [0, yaw, 0], dur: 0.7, ez: ease.inOut });
        ctx.rolling = 0;
        r.visible = true;
        sfx.whoosh();
        await E.move(r, { pos: V(0, 0, 0), dur: 0.6, ez: ease.out });
        E.squash(r, 0.05);
      },
    },
    {
      t: 'pull', item: 'rcover', dir: [0, 0, 1], dist: 0.45, sound: 'slide', rest: [0, 0.0, 1.05], focus: ['remote', 'car'],
      after: (ctx) => loosen(ctx, 'rcover'),
    },
    { t: 'place', items: ['bat1', 'bat2'], slots: ['batA', 'batB'], focus: ['remote', 'bat1', 'bat2'] },
    { t: 'place', items: ['rcover'], slots: ['coverSlot'], focus: ['remote', 'rcover'], onSnap: () => sfx.close() },
    {
      t: 'tap', item: 'power', depth: 0.025, focus: ['remote', 'car'],
      async run(ctx, E) {
        const { car: c, remote: r } = ctx.nodes;
        r.userData.led.emissiveIntensity = 2.2;
        sfx.beep();
        const park = planPark(ctx);
        await E.wait(0.25);
        // lights on, motor up, one lap of the mat
        const glow = beam(); c.add(glow);
        await E.tween(0.25, t => { c.userData.lamps.emissiveIntensity = 2.4 * t; glow.material.opacity = 0.55 * t; });
        sfx.motor(2.6);
        const { th0 } = lapPath(ctx.portraitPlay);
        ctx.rolling = 14;
        await E.tween(2.4, t => {
          const { p, yaw } = onLap(ctx, th0 + Math.PI * 2 * ease.inOut(t));
          c.position.copy(p); c.rotation.set(0, yaw, Math.sin(t * Math.PI * 6) * 0.015);
        }, ease.lin);
        c.rotation.z = 0;
        // then home: the buggy drives on round a smooth curve and parks exactly where it stands on the shelf, the
        // remote glides to its own shelf spot and the lights go down, so going back to the shelf changes nothing
        // (the same ending whichever way round the screen is; only the lap is sized to the screen)
        await parkOnShelf(ctx, E, glow, park);
        E.squash(c, 0.05);
        await E.wait(0.4);
      },
    },
  ],

  tapHome(ctx, E, fixed) {
    const { car: c } = ctx.nodes;
    return hop(ctx, E, fixed, () => {
      sfx.motor(0.9);
      ctx.rolling = 12;
      E.tween(0.3, t => { c.userData.lamps.emissiveIntensity = 2.4 * Math.sin(Math.PI * t); });
      E.wait(0.9).then(() => { ctx.rolling = 0; });
    });
  },
};

// where the shell is set down, so the camera frames that space before it gets there
function shellArea(ctx, E) {
  const c = ctx.nodes.car;
  const at = (ctx.shellTall ?? E.portrait) ? V(0, 0, -1.95) : V(-2.45, 0, 0.1);
  return [V(-1.0, 0, -0.5), V(1.05, 0.7, 0.5)].map(d => c.localToWorld(at.clone().add(d)));
}
