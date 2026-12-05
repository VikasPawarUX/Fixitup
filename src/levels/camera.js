// Level 4 — instant camera. Its lens is cracked, its flash has burnt out and it has no film. Unscrew the lens's
// retaining ring, lift the cracked lens out, fit the new one and screw the ring back down; pull the flash hatch off
// the top, swap the burnt flash for a new one and put the hatch back; flip the film door open, slide a film pack in
// and close it. Press the shutter: the flash fires, and a print rises out of the top and develops into a picture
// of the workbench.
import { THREE } from '../kit.js';
import { V, ease } from '../engine.js';
import { sfx } from '../sfx.js';
import { decalMesh, decalTexture } from '../materials.js';
import { Q, L, FONT, tray, loosen, hop } from './parts.js';

const C = {
  cream: 0xf3ecda, teal: 0x2f8f9d, tealDark: 0x23707b, black: 0x24262b, silver: 0xc9ced6,
  shutter: 0xe8452f, flashBox: 0x8d939e, film: 0x2a2c31,
};
const LENS = V(0.12, 0.62, 0.5);          // the lens barrel's centre on the front face
const RING_Z = 0.735, RING_OUT = 0.08;
const FLASH = V(-0.5, 0.955, 0.2);        // the flash module's seat in its compartment
const HATCH = V(-0.5, 1.29, 0.2);
const FILM = V(0, 0.07, 0.03);
const SHUTTER = V(0.55, 1.33, 0.12);

// the cracked glass: a few radiating fracture lines and a chip (painted once, shared)
let crackTex = null;
function cracks() {
  return crackTex ??= decalTexture(256, 256, (x, W) => {
    x.strokeStyle = 'rgba(255,255,255,.85)'; x.lineWidth = 2.2; x.lineCap = 'round';
    const c = [W * 0.58, W * 0.42];
    for (const [a, l] of [[0.2, 0.42], [1.4, 0.36], [2.5, 0.4], [3.6, 0.3], [4.7, 0.44], [5.6, 0.28]]) {
      x.beginPath(); x.moveTo(...c);
      let px = c[0], py = c[1];
      for (let k = 1; k <= 4; k++) { const j = (Math.sin(a * 7 + k * 3) * 0.25); px += Math.cos(a + j) * W * l / 4; py += Math.sin(a + j) * W * l / 4; x.lineTo(px, py); }
      x.stroke();
    }
    x.lineWidth = 1.4;
    for (const r of [0.07, 0.15]) { x.beginPath(); for (let i = 0; i <= 12; i++) { const a = i / 12 * Math.PI * 2, rr = W * r * (1 + Math.sin(i * 5) * 0.25); x[i ? 'lineTo' : 'moveTo'](c[0] + Math.cos(a) * rr, c[1] + Math.sin(a) * rr); } x.stroke(); }
  });
}

// a printed label standing on a front face (decalMesh lies flat; this stands it up facing +z)
function front(w, h, ppu, draw) { const m = decalMesh(w, h, ppu, draw); m.rotation.x = L; return m; }

// the lens element: a glass disc in a thin black cell (axis along z, centred). Cracked: fractures painted on.
function lens(E, cracked) {
  const g = new THREE.Group();
  g.add(E.mesh(k => { k.cyl(0.255, 0.255, 0.035, 0, 0, -0.0175, C.black, { rx: L, seg: 40 }); }, 0x111111, true, 'rubber'));
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.215, 0.04, 40).rotateX(L), new THREE.MeshStandardMaterial({ color: cracked ? 0x5f7f90 : 0x6fa6c4, roughness: 0.05, metalness: 0.3, envMapIntensity: 1.6 }));
  glass.userData.solid = true;
  g.add(glass);
  g.add(E.mesh(k => { k.torus(0.13, 0.012, 0.03, 0.03, 0.021, 0xffffff, { arc: 1.6, from: 0.5 }); }, 0xffffff, false, 'gloss'));   // a glint
  if (cracked) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.43, 0.43), new THREE.MeshBasicMaterial({ map: cracks(), transparent: true, depthWrite: false }));
    m.position.z = 0.022; m.userData.fx = true; m.raycast = () => {};
    g.add(m);
  }
  g.userData.kind = cracked ? 'oldLens' : 'lens';
  g.userData.liftExtra = -0.1;
  return g;
}

// the retaining ring: a knurled steel ring that screws over the lens (axis along z)
function ring(E) {
  const r = E.mesh(k => {
    k.ring(0.27, 0.042, 0, 0, 0, C.silver);
    for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; k.box(0.02, 0.03, 0.06, Math.cos(a) * 0.31, Math.sin(a) * 0.31 - 0.015, -0.03, 0xaeb4bd, { rz: a - L, rx: 0 }); }
  }, 0x444444, true, 'metal');
  r.userData.kind = 'ring';
  return r;
}

// the flash module: a reflector block with its xenon tube (burnt: scorched and cracked)
function flash(E, burnt) {
  const g = new THREE.Group();
  g.add(E.mesh(k => {
    k.rbox(0.44, 0.22, 0.42, 0, 0, 0, burnt ? 0x4a4038 : 0xc4cad3, { r: 0.03 });
    k.rbox(0.16, 0.05, 0.12, 0.08, 0.22, -0.1, burnt ? 0x3a3631 : 0x2a6d43, { r: 0.01 });   // capacitor board
  }, 0x333333, true, 'metal'));
  g.add(E.mesh(k => {
    k.rbox(0.38, 0.16, 0.02, 0, 0.03, 0.2, burnt ? 0x2b2622 : 0xe9edf2, { r: 0.01 });        // reflector face
    k.cyl(0.022, 0.022, 0.34, -0.17, 0.11, 0.215, burnt ? 0x6a5040 : 0xf6fbff, { rz: -L, seg: 12 });   // tube
  }, 0x222222, false, burnt ? 'rubber' : 'gloss'));
  if (burnt) g.add(E.mesh(k => { for (const [x, z, r] of [[-0.08, 0.05, 0.07], [0.1, -0.05, 0.05]]) k.sph(r, x, 0.21, z, 0x1d1b18, { s: [1, 0.25, 1] }); }, 0x000000, false, 'rubber'));
  g.userData.kind = burnt ? 'oldFlash' : 'flash';
  return g;
}

// a flat instant-film pack (it slides into the bay under the lens)
function filmPack(E) {
  const g = new THREE.Group();
  g.add(E.mesh(k => {
    k.rbox(1.0, 0.13, 0.84, 0, 0, 0, C.film, { r: 0.02 });
    k.rbox(0.86, 0.01, 0.7, 0, 0.13, 0.02, 0x3a3d44, { r: 0.01 });
    k.rbox(0.3, 0.03, 0.05, 0, 0.04, 0.43, 0xe8452f, { r: 0.01 });     // pull tab
  }, 0x111111, true, 'plastic'));
  g.add(decalMesh(0.6, 0.3, 300, (x, w, h) => {
    x.fillStyle = '#f3ecda'; x.font = FONT(40); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('SNAP FILM', w / 2, h * 0.42);
    x.fillStyle = '#ffb12e'; x.fillRect(w * 0.2, h * 0.78, w * 0.6, h * 0.08);
  }, 0.142));
  g.userData.kind = 'film';
  return g;
}

function body(E, fixed) {
  const grp = new THREE.Group();
  // the case is built round two open compartments: the film bay under the lens and the flash well on top
  grp.add(E.mesh(g => {
    g.rbox(1.7, 0.07, 1.0, 0, 0, 0, C.cream, { r: 0.03 });                                   // base
    for (const s of [-1, 1]) g.rbox(0.3, 0.2, 1.0, s * 0.7, 0.05, 0, C.cream, { r: 0.03 });  // bay cheeks
    g.rbox(1.7, 0.2, 0.08, 0, 0.05, -0.46, C.cream, { r: 0.03 });                             // bay back
    g.rbox(1.7, 0.72, 1.0, 0, 0.24, 0, C.cream, { r: 0.06 });                                 // main body
  }, 0x6a5a40, true, 'plastic'));
  grp.add(E.mesh(g => {
    g.rbox(1.1, 0.38, 1.0, 0.3, 0.95, 0, C.teal, { r: 0.07 });                                // top band, right of the flash well
    g.rbox(0.13, 0.38, 1.0, -0.785, 0.95, 0, C.teal, { r: 0.04 });
    g.rbox(0.52, 0.38, 0.5, -0.5, 0.95, -0.25, C.teal, { r: 0.04 });
    g.rbox(0.52, 0.38, 0.06, -0.5, 0.95, 0.47, C.teal, { r: 0.02 });
    g.rbox(0.18, 0.12, 0.05, 0.6, 1.06, 0.49, C.tealDark, { r: 0.02 });                       // viewfinder hood
  }, 0x0f3a40, true, 'gloss'));
  grp.add(E.mesh(g => {
    g.rbox(1.08, 0.01, 0.86, 0, 0.066, -0.02, 0x1a1b1f, { r: 0.004 });                        // bay floor
    g.rbox(1.08, 0.17, 0.02, 0, 0.066, -0.41, 0x1a1b1f, { r: 0.004 });                        // bay back
    g.rbox(0.48, 0.02, 0.46, FLASH.x, 0.935, FLASH.z, 0x1a1b1f, { r: 0.01 });                  // flash well floor
    g.rbox(0.8, 0.02, 0.05, 0, 1.322, -0.2, 0x111111, { r: 0.01 });                            // print slot
    g.cyl(0.36, 0.36, 0.2, LENS.x, LENS.y, LENS.z, C.black, { rx: L, seg: 40 });              // lens barrel
    g.rbox(0.12, 0.08, 0.03, 0.6, 1.08, 0.505, 0x1d2330, { r: 0.01 });                        // viewfinder glass
  }, 0x000000, false, 'rubber'));
  grp.add(E.mesh(g => {
    g.ring(0.36, 0.018, LENS.x, LENS.y, 0.7, C.silver);
    g.rbox(0.42, 0.06, 0.04, -0.5, 1.37 - 0.33, 0.5, C.silver, { r: 0.01 });                  // flash bezel
  }, 0x444444, false, 'metal'));
  // the flash window glows when it fires
  const flashMat = new THREE.MeshStandardMaterial({ color: 0xeef3f7, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.15 });
  const win = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.16, 0.02), flashMat);
  win.position.set(-0.5, 1.13, 0.505); win.userData.solid = true;
  grp.add(win);
  // brand plate and stripe
  grp.add(front(0.56, 0.16, 400, (x, w, h) => { x.fillStyle = '#f3ecda'; x.font = FONT(44); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('SNAPPY 60', w / 2, h / 2 + 2); }));
  grp.children.at(-1).position.set(0.12, 1.2, 0.503);
  grp.add(front(0.34, 0.5, 300, (x, w, h) => { for (const [i, c] of ['#ff7a2e', '#ffb12e', '#2f8f9d'].entries()) { x.fillStyle = c; x.fillRect(w * (0.1 + i * 0.28), 0, w * 0.22, h); } }));
  grp.children.at(-1).position.set(-0.56, 0.58, 0.503);
  // shutter button on top
  const shutter = E.mesh(g => { g.rcyl(0.09, 0.05, 0, 0, 0, C.shutter, { b: 0.02 }); }, 0x7a2010, true, 'gloss');
  shutter.position.copy(SHUTTER); shutter.name = 'shutter';
  grp.add(shutter);
  // the lens, its retaining ring, the flash module and its hatch
  const glass = lens(E, !fixed); glass.position.set(LENS.x, LENS.y, 0.71); glass.name = fixed ? 'lensIn' : 'oldLens'; grp.add(glass);
  const rng = ring(E); rng.position.set(LENS.x, LENS.y, RING_Z); rng.name = 'ring'; grp.add(rng);
  const fl = flash(E, !fixed); fl.position.copy(FLASH); fl.name = fixed ? 'flashIn' : 'oldFlash'; grp.add(fl);
  const hatch = E.mesh(g => {
    g.rbox(0.54, 0.045, 0.52, 0, 0, 0, C.teal, { r: 0.02 });
    for (let i = 0; i < 4; i++) g.rbox(0.36, 0.012, 0.03, 0, 0.045, -0.12 + i * 0.08, C.tealDark, { r: 0.005 });
  }, 0x0f3a40, true, 'gloss');
  hatch.position.copy(HATCH); hatch.name = 'hatch'; hatch.userData.kind = 'hatch';
  grp.add(hatch);
  // the film door: a flap under the lens, hinged along its bottom edge
  const door = new THREE.Group();
  door.add(E.mesh(g => {
    g.rbox(1.14, 0.2, 0.04, 0, 0, 0, C.cream, { r: 0.015 });
    g.rbox(0.3, 0.03, 0.03, 0, 0.15, 0.03, 0xd9d0b8, { r: 0.01 });                            // finger lip
  }, 0x6a5a40, true, 'plastic'));
  door.position.set(0, 0.045, 0.5); door.name = 'door';
  grp.add(door);
  if (fixed) { const f = filmPack(E); f.position.copy(FILM); grp.add(f); }
  grp.userData = { flashMat, shutter, door, ring: rng };
  return grp;
}

const printCamera = view => ({ ...view, pol: view.pol + 0.1, speed: 3.2, persp: true });

export default {
  id: 'camera',
  name: 'Instant Camera',
  memory: { name: 'Instant Camera', note: 'Back when every photograph was a little surprise.' },   // the workshop journal's page for it
  view: { az: 0, pol: 0.88, polPortrait: 0.8 },
  celebrationView: printCamera,

  build(E, fixed) {
    const root = new THREE.Group(), obj = new THREE.Group();
    root.add(obj);
    const cam = body(E, fixed);
    cam.name = 'cam';
    obj.add(cam);
    const nodes = { main: obj, cam, shutter: cam.userData.shutter, door: cam.userData.door, ring: cam.userData.ring };
    cam.traverse(o => { if (o.name && !nodes[o.name]) nodes[o.name] = o; });
    const ctx = {
      root, nodes, loose: new Set(), home: {},
      focus: ['main'],
      shadows: ['cam'],
      slots: {
        lensSlot: { parent: cam, pos: V(LENS.x, LENS.y, 0.71), quat: Q(), kind: 'lens' },
        ringSlot: { parent: cam, pos: V(LENS.x, LENS.y, RING_Z + RING_OUT), quat: Q(), kind: 'ring' },
        flashSlot: { parent: cam, pos: FLASH, quat: Q(), kind: 'flash' },
        hatchSlot: { parent: cam, pos: HATCH, quat: Q(), kind: 'hatch' },
        // the pack is aimed at the bay's opening (its ghost sits half way in there, lit from the moment it's picked
        // up, with a generous catch round it) rather than at its seat deep under the lens; from there it slides home
        filmSlot: { parent: cam, pos: FILM, entry: V(0, 0.1, 0.47), quat: Q(), kind: 'film', px: 120, beacon: true },
      },
      update() {},
      dispose() { ctx.photo?.dispose(); },
    };
    return ctx;
  },

  tools(E, ctx) {
    const parts = { tray: tray(E, 1.0, 0.8), newLens: lens(E, false), newFlash: flash(E, false), film: filmPack(E) };
    for (const [k, o] of Object.entries(parts)) { o.name = k; ctx.nodes[k] = o; ctx.root.add(o); }
    for (const k of ['newLens', 'newFlash', 'film']) ctx.loose.add(k);
    return Object.keys(parts);
  },

  // the new lens lies flat on the mat until it is picked up
  layout(portrait) {
    return portrait ? {
      tray: [0.85, 0, 2.5], newLens: [-0.95, 0.02, 1.55, 0, -L], newFlash: [1.0, 0, 1.5, 0.2], film: [-0.7, 0, 2.5, -0.08],
    } : {
      tray: [2.75, 0, 1.0], newLens: [2.25, 0.02, -0.55, 0, -L], newFlash: [3.25, 0, -0.45, -0.2], film: [-2.75, 0, 0.55, 0.1],
    };
  },

  steps: [
    {
      // unscrew the ring (anticlockwise); it comes off and is set down on the mat
      t: 'turn', item: 'ring', axis: 'z', dir: -1, sign: 1, turns: 1, focus: ['cam'], zoom: { margin: 1.5 },
      onProgress: (k, ctx) => { ctx.nodes.ring.position.z = RING_Z + RING_OUT * k; },
      after: async (ctx, E) => {
        const r = ctx.nodes.ring;
        ctx.root.attach(r);
        sfx.whoosh();
        await E.move(r, { pos: V(-1.25, 0.04, 0.95), quat: Q(-L, 0, 0.4), dur: 0.5, arc: 0.5 });
        sfx.drop(); E.squash(r, 0.1);
        loosen(ctx, 'ring');
      },
    },
    { t: 'remove', item: 'oldLens', to: 'tray', at: [0, 0.07, 0], atRot: [-L, 0, 0.5], focus: ['cam', 'tray'] },
    { t: 'place', items: ['newLens'], slots: ['lensSlot'], focus: ['cam', 'newLens'] },
    { t: 'place', items: ['ring'], slots: ['ringSlot'], focus: ['cam', 'ring'] },
    {
      t: 'turn', item: 'ring', axis: 'z', dir: 1, sign: -1, turns: 1, focus: ['cam'], zoom: { margin: 1.5 },
      onProgress: (k, ctx) => { ctx.nodes.ring.position.z = RING_Z + RING_OUT * (1 - k); },
    },
    {
      t: 'pull', item: 'hatch', dir: [0, 1, 0], dist: 0.35, sound: 'open', rest: [-1.35, 0, -0.35], restRot: [0, 0.3, 0], focus: ['cam'],
      after: (ctx) => loosen(ctx, 'hatch'),
    },
    { t: 'remove', item: 'oldFlash', to: 'tray', at: [0.1, 0.06, 0], atRot: [0, 0.4, 0], focus: ['cam', 'tray'] },
    { t: 'place', items: ['newFlash'], slots: ['flashSlot'], focus: ['cam', 'newFlash'], onSnap: () => sfx.plug() },
    { t: 'place', items: ['hatch'], slots: ['hatchSlot'], focus: ['cam', 'hatch'], onSnap: () => sfx.close() },
    {
      // the film door: a hand shows straight away how to open it (closing it again needs no such prompt)
      t: 'tap', item: 'door', press: false, teach: true, focus: ['cam', 'film'],
      async run(ctx, E) { sfx.open(); await E.tween(0.4, t => { ctx.nodes.door.rotation.x = 1.5 * t; }, ease.out); },
    },
    { t: 'place', items: ['film'], slots: ['filmSlot'], struggle: 3, focus: ['cam', 'film'], onSnap: () => sfx.whirr(0.4) },
    {
      t: 'tap', item: 'door', press: false, focus: ['cam'],
      async run(ctx, E) {
        await E.tween(0.3, t => { ctx.nodes.door.rotation.x = 1.5 * (1 - t); }, ease.in); sfx.close(); E.squash(ctx.nodes.cam, 0.04);
        ctx.photo ??= print(E);          // loaded and ready: the print's shaders compile while the player finds the shutter
      },
    },
    {
      t: 'tap', item: 'shutter', depth: 0.03, reach: 66, cameraView: printCamera,
      zoom: { margin: 1.15 }, dim: false, focus: (ctx) => ['cam', ctx.nodes.cam.localToWorld(V(0, 2.15, -0.2))],
      async run(ctx, E) {
        const cam = ctx.nodes.cam;
        sfx.charge();
        await E.wait(0.5);
        // the flash fires: the window blazes and the room goes white for a moment
        sfx.shutter();
        flashScreen();
        await E.tween(0.35, t => { cam.userData.flashMat.emissiveIntensity = 6 * (1 - t); });
        await E.wait(0.2);
        // a print rises out of the top and develops into a picture of the workbench
        const photo = ctx.photo ??= print(E);
        photo.snap();
        cam.add(photo.group);
        sfx.whirr(0.9);
        await E.tween(0.9, t => { photo.group.position.y = 1.3 + 0.72 * t; }, ease.out);
        await E.tween(2.2, t => photo.develop(t), ease.inOut);
        sfx.sparkle();
        await E.wait(0.3);
      },
    },
  ],

  tapHome(ctx, E, fixed) {
    const m = ctx.nodes.cam.userData.flashMat;
    return hop(ctx, E, fixed, () => { sfx.shutter(); E.tween(0.3, t => { m.emissiveIntensity = 5 * (1 - t); }); });
  },
};

// a brief white flash over the whole screen
function flashScreen() {
  const d = document.createElement('div');
  d.style.cssText = 'position:fixed;inset:0;background:#fff;pointer-events:none;z-index:50;opacity:.85;transition:opacity .45s ease-out';
  document.body.appendChild(d);
  requestAnimationFrame(() => requestAnimationFrame(() => { d.style.opacity = '0'; }));
  setTimeout(() => d.remove(), 600);
}

// the instant print: a white card whose picture is a real snapshot of the workbench, developing from dark.
// It is made (and its shaders readied) as soon as the film door closes, and takes the snapshot when the shutter
// fires. Drawing the scene into a picture needs its own versions of every material's shader; compiled at the moment
// of the shot they froze the game for a moment (seconds on some phones), so the print came out long after the
// flash. Here they compile in the background while the player reaches for the shutter.
function print(E) {
  const rt = new THREE.WebGLRenderTarget(384, 384, { samples: 4 });
  const shot = new THREE.PerspectiveCamera(46, 1, 0.1, 80);
  shot.position.set(0.3, 3.4, -1.6); shot.lookAt(0, 0.3, -7.2);
  const group = new THREE.Group();
  const card = E.mesh(g => { g.rbox(0.66, 0.8, 0.014, 0, 0, 0, 0xfbfaf5, { r: 0.006 }); }, 0x999999, false, 'plastic');
  card.position.y = -0.8;
  const img = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.56), new THREE.MeshBasicMaterial({ map: rt.texture, color: 0x1e1a16 }));
  img.position.set(0, -0.8 + 0.5, 0.0085); img.userData.fx = true; img.raycast = () => {};
  group.add(card, img);
  group.position.set(0, 1.3, -0.2);
  const dark = new THREE.Color(0x1e1a16), mid = new THREE.Color(0x6f8a86), white = new THREE.Color(0xffffff);
  // ready the shaders without blocking: the workbench as the picture sees it (drawn into `rt`), and the card itself
  // as the screen sees it. Where the browser cannot compile in the background, the shot compiles them as before.
  const was = E.r.getRenderTarget();
  E.r.setRenderTarget(rt);
  const ready = E.r.compileAsync(E.scene, shot).catch(() => {});
  E.r.setRenderTarget(was);
  E.r.compileAsync(group, E.cam, E.scene).catch(() => {});
  return {
    group,
    ready,
    // take the picture, with the camera itself out of shot
    snap() { const w = E.r.getRenderTarget(); E.r.setRenderTarget(rt); E.r.render(E.scene, shot); E.r.setRenderTarget(w); },
    develop(t) { const c = img.material.color; if (t < 0.5) c.copy(dark).lerp(mid, t * 2); else c.copy(mid).lerp(white, (t - 0.5) * 2); },
    dispose() { rt.dispose(); img.geometry.dispose(); img.material.dispose(); },
  };
}
