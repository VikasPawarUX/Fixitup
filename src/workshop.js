// The repair workshop, shared by every level: a warm wooden table, a large blue-teal cutting mat (the repair
// area, centred on the origin) and a few workshop accessories around the edges. The accessories are decor
// only: they never glow, are never picked, and stay outside the work area.
import { paintLogo } from './logo.js';
import { THREE } from './kit.js';
import { woodTexture, matTexture, decalTexture } from './materials.js';

export const MAT = { w: 15, d: 7.2 };          // the cutting mat (world units)
export const TABLE = { w: 150, d: 48, z: -8 };  // long enough for the whole bench, deep enough that tall screens never see past the back edge

function rrectShape(w, d, r) {
  const s = new THREE.Shape(), x0 = -w / 2, y0 = -d / 2, x1 = w / 2, y1 = d / 2;
  s.moveTo(x0 + r, y0); s.lineTo(x1 - r, y0); s.quadraticCurveTo(x1, y0, x1, y0 + r); s.lineTo(x1, y1 - r);
  s.quadraticCurveTo(x1, y1, x1 - r, y1); s.lineTo(x0 + r, y1); s.quadraticCurveTo(x0, y1, x0, y1 - r); s.lineTo(x0, y0 + r); s.quadraticCurveTo(x0, y0, x0 + r, y0);
  return s;
}

function decor(o) {
  o.traverse(c => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; c.userData.decor = true; c.raycast = () => {}; } });
  o.userData.noBounds = true;
  return o;
}

// accessories (each built from the kit with the shared materials)
function pencilCup(E) {
  const g = new THREE.Group();
  g.add(E.mesh(k => {
    k.lathe([[0, 0], [0.42, 0], [0.44, 0.04], [0.44, 0.95], [0.4, 0.97], [0.38, 0.12], [0, 0.12]], 0, 0, 0, 0xf2b630, { seg: 40, g: 0 });
    k.ring(0.42, 0.025, 0, 0.95, 0, 0xf7c64a, { rx: Math.PI / 2, g: 0 });
  }, 0x8a5a10, false, 'gloss'));
  const cols = [0x2e7de0, 0xe24b4b, 0x35b06a];
  [[-0.12, 0.08, 0.18, -0.12], [0.14, -0.06, -0.1, 0.16], [0.02, 0.15, 0.06, 0.02]].forEach(([x, z, rx, rz], i) => {
    const p = E.mesh(k => {
      k.cyl(0.055, 0.055, 1.25, 0, 0, 0, cols[i], { seg: 6, g: 0 });
      k.cyl(0.058, 0.058, 0.08, 0, 1.25, 0, 0xc9ccd4, { g: 0 });
      k.cyl(0.05, 0.05, 0.12, 0, 1.33, 0, 0xf08aa0, { g: 0 });
    }, 0x333333);
    p.position.set(x, 0.12, z); p.rotation.set(rx, 0, rz);
    g.add(p);
  });
  // a steel ruler standing with them
  const r = E.mesh(k => k.box(0.12, 1.5, 0.015, 0, 0, 0, 0xd8dde4, { g: 0 }), 0x666666, false, 'metal');
  r.position.set(-0.05, 0.12, -0.16); r.rotation.set(-0.1, 0.4, 0.2);
  g.add(r);
  return g;
}

function toolbox(E) {
  const g = new THREE.Group();
  g.add(E.mesh(k => {
    k.rbox(2.3, 0.75, 1.15, 0, 0, 0, 0xd8453a, { r: 0.05, g: 0 });
    k.rbox(2.34, 0.34, 1.19, 0, 0.75, 0, 0xe25446, { r: 0.06, g: 0 });   // lid
    k.box(2.32, 0.03, 1.17, 0, 0.74, 0, 0x8e2a22, { g: 0 });             // lid seam
  }, 0x6a1a14, false, 'gloss'));
  g.add(E.mesh(k => {
    for (const x of [-0.7, 0.7]) { k.rbox(0.22, 0.2, 0.06, x, 0.62, 0.58, 0xcfd4dc, { r: 0.02, g: 0 }); }
    k.beam([-0.55, 1.09, 0], [-0.55, 1.32, 0], 0.05, 0xb9c0ca); k.beam([0.55, 1.09, 0], [0.55, 1.32, 0], 0.05, 0xb9c0ca);
    k.beam([-0.55, 1.32, 0], [0.55, 1.32, 0], 0.07, 0x2b2f38);
  }, 0x555555, false, 'metal'));
  return g;
}

function mug(E) {
  return E.mesh(k => {
    k.lathe([[0, 0], [0.38, 0], [0.4, 0.04], [0.4, 0.78], [0.36, 0.8], [0.35, 0.1], [0, 0.1]], 0, 0, 0, 0x2a9d8f, { seg: 40, g: 0 });
    k.torus(0.2, 0.055, 0.38, 0.42, 0, 0x2a9d8f, { from: -Math.PI / 2, g: 0 });
    k.cyl(0.355, 0.355, 0.02, 0, 0.62, 0, 0x5a3520, { g: 0 });
  }, 0x154d46, false, 'gloss');
}

function tapeRoll(E) {
  return E.mesh(k => {
    k.lathe([[0.3, 0], [0.55, 0], [0.55, 0.32], [0.3, 0.32]], 0, 0, 0, 0xf1dfb0, { seg: 40, g: 0 });
    k.lathe([[0.26, 0], [0.3, 0], [0.3, 0.33], [0.26, 0.33]], 0, 0, 0, 0xb38a5c, { seg: 40, g: 0 });
  }, 0x8a6a3a, false, 'rubber');
}

function partsBox(E) {
  const g = new THREE.Group();
  g.add(E.mesh(k => {
    k.box(1.6, 0.06, 1.2, 0, 0, 0, 0xc49a62, { g: 0 });
    for (const s of [-1, 1]) { k.box(1.6, 0.5, 0.05, 0, 0, s * 0.58, 0xcfa56b, { g: 0 }); k.box(0.05, 0.5, 1.2, s * 0.78, 0, 0, 0xc79f66, { g: 0 }); }
    k.box(1.6, 0.04, 0.5, 0, 0.5, -0.82, 0xd6ae74, { g: 0, rx: -0.5 });   // open flap
  }, 0x7a5a30, false, 'rubber'));
  // odds and ends inside
  g.add(E.mesh(k => {
    k.rbox(0.42, 0.05, 0.3, -0.35, 0.06, -0.15, 0x2f7a4c, { r: 0.01, g: 0, ry: 0.4 });
    k.rbox(0.2, 0.06, 0.14, -0.32, 0.11, -0.13, 0x22252c, { r: 0.01, g: 0, ry: 0.4 });
    k.cyl(0.07, 0.07, 0.3, 0.35, 0.06, 0.2, 0x3a3f4a, { rz: Math.PI / 2, g: 0 });
    k.tube([[-0.5, 0.08, 0.3], [-0.1, 0.2, 0.1], [0.3, 0.1, -0.2], [0.55, 0.15, 0.25]], 0.025, 0xe24b4b, { g: 0 });
    k.tube([[-0.55, 0.1, 0.0], [-0.2, 0.18, 0.35], [0.2, 0.12, 0.38]], 0.025, 0x2e7de0, { g: 0 });
    k.cyl(0.09, 0.09, 0.38, 0.1, 0.07, 0.35, 0xf2c34c, { rz: Math.PI / 2, ry: 0.3, g: 0 });
  }, 0x333333, false, 'plastic'));
  return g;
}

export function buildWorkshop(E) {
  const root = new THREE.Group();
  root.userData.noBounds = true;
  // table top (wood) with a darker edge band
  const wood = woodTexture();
  wood.repeat.set(TABLE.w / 5, TABLE.d / 5);
  const top = new THREE.Mesh(new THREE.PlaneGeometry(TABLE.w, TABLE.d).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: wood, roughness: 0.66, metalness: 0 }));
  top.receiveShadow = true;
  const edge = new THREE.Mesh(new THREE.BoxGeometry(TABLE.w, 1.2, TABLE.d).translate(0, -0.601, 0), new THREE.MeshStandardMaterial({ color: 0x6b3d1e, roughness: 0.7 }));
  top.position.z = edge.position.z = TABLE.z;
  root.add(top, edge);
  // the cutting mat: a thin rubbery slab with a printed top
  const shape = rrectShape(MAT.w, MAT.d, 0.22);
  const slab = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.014, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.01, bevelSegments: 2 }).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0x14506d, roughness: 0.85 }));
  slab.position.y = 0.0;
  slab.receiveShadow = true;
  const mt = matTexture(MAT.w, MAT.d);
  mt.repeat.set(1 / MAT.w, 1 / MAT.d); mt.offset.set(0.5, 0.5);
  const print = new THREE.Mesh(new THREE.ShapeGeometry(shape, 12).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: mt, roughness: 0.82, metalness: 0 }));
  print.position.y = 0.0185;
  print.receiveShadow = true;
  // the mat (and the name printed on it) travels with the view along the bench, so it is always there below
  const mat = new THREE.Group();
  mat.add(slab, print);
  root.add(mat);
  root.userData.mat = mat;
  for (const m of [top, edge, slab, print]) { m.userData.decor = true; m.raycast = () => {}; }
  // accessories around the edges, never on the work area
  const items = { toolbox: toolbox(E), pencilCup: pencilCup(E), mug: mug(E), tapeRoll: tapeRoll(E), partsBox: partsBox(E) };
  for (const o of Object.values(items)) root.add(decor(o));
  root.userData.items = items;
  layoutDecor(root, false);
  E.scene.add(root);
  return root;
}

// where the accessories sit: around the two ends of the bench (x0..x1 are the first and last objects), never
// between the objects or on the path that joins them. Wide screens: two rows; tall screens: three.
const DECOR = {
  land: { toolbox: [-3.4, -7.7, 0.07], partsBox: [-3.2, -4.6, -0.06], pencilCup: [2.9, -7.8, 0], mug: [3.1, -4.9, -0.5], tapeRoll: [4.9, -6.3, 0] },
  tall: { toolbox: [-2.7, -9.9, -0.08], partsBox: [-2.3, -5.4, 0.1], pencilCup: [2.1, -10.6, 0], mug: [2.2, -6.2, -0.5], tapeRoll: [2.4, -8.4, 0] },
};
export function layoutDecor(root, portrait, span = { x0: 0, x1: 0 }) {
  const L = DECOR.land;            // the bench is laid out the same on every screen
  for (const [k, o] of Object.entries(root.userData.items)) { const [x, z, ry] = L[k]; o.position.set(x + (x < 0 ? span.x0 : span.x1), 0, z); o.rotation.y = ry; }
  const t = root.userData.title;
  if (t) {
    // one line on every screen, as wide as a phone's view of the mat allows
    t.scale.setScalar(portrait ? 0.86 : 1);   // on a phone the card steps back to give the journal room
    t.position.set(-0.05, 0.0195, portrait ? -2.98 : -2.5);   // on a phone it tucks up to the mat's top edge
  }
}

// ---------- the game's name, printed on a visiting card lying on the mat ----------
// The workshop's business card: cream board with rounded corners, the logo printed in the mat's blue ink with amber
// accents, a ruled line and a small tagline. It lies just below the number row and stays clear of the repair area.
export const CARD_W = 3.6;
function paintCard(x, W, H) {
  const m = 46, cw = W - m * 2, ch = H - m * 2, r = 34;
  // soft contact shadow under the card
  x.save(); x.shadowColor = 'rgba(8,24,34,.55)'; x.shadowBlur = 34; x.shadowOffsetY = 12; x.shadowOffsetX = 6;
  x.fillStyle = '#efe3c6'; x.beginPath(); x.roundRect(m, m, cw, ch, r); x.fill(); x.restore();
  // the board: warm cream, a touch lighter in the middle, with paper grain
  x.save(); x.beginPath(); x.roundRect(m, m, cw, ch, r); x.clip();
  const g = x.createRadialGradient(W * 0.45, H * 0.4, 40, W / 2, H / 2, W * 0.62);
  g.addColorStop(0, '#fbf3e0'); g.addColorStop(1, '#ecdfbf'); x.fillStyle = g; x.fillRect(m, m, cw, ch);
  let k = 7; const rnd = () => ((k = (k * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 5200; i++) { x.fillStyle = rnd() < 0.5 ? 'rgba(120,90,50,.07)' : 'rgba(255,255,255,.12)'; const s = 1 + rnd() * 2.2; x.fillRect(m + rnd() * cw, m + rnd() * ch, s, s); }
  // a thin printed border inset from the edge
  x.strokeStyle = 'rgba(31,86,112,.55)'; x.lineWidth = 4; x.beginPath(); x.roundRect(m + 26, m + 26, cw - 52, ch - 52, r - 14); x.stroke();
  // the logo across the top, centred on the card
  const LW = 1600, LH = 520, lw = cw - 200, lh = lw * LH / LW;
  const logo = document.createElement('canvas'); logo.width = LW; logo.height = LH;
  paintLogo(logo.getContext('2d'), LW, LH, { ink: '#1f5670', accent: '#e0a12a', wear: 0.25 });
  x.drawImage(logo, (W - lw) / 2 + 20, m + 6, lw, lh);
  // the tagline straight under the logo
  const ly = m + lh - 6;
  x.fillStyle = '#1f5670'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = '700 76px Kalam, "Bradley Hand", cursive';
  x.fillText('Repairing things. Restoring memories.', W / 2, ly + 40);
  // a well-handled card: a coffee ring in one corner, a couple of oil smudges and a faint thumbprint
  x.save(); x.globalCompositeOperation = 'multiply';
  const ring = (cx, cy, r, a) => {
    for (let i = 0; i < 3; i++) {
      x.strokeStyle = `rgba(150,96,40,${a * (i ? 0.45 : 1)})`; x.lineWidth = i ? 5 : 10;
      x.beginPath(); x.ellipse(cx + i * 4, cy - i * 3, r - i * 7, (r - i * 7) * 0.94, 0.3, 0.2 + i * 0.6, Math.PI * (1.75 + i * 0.1)); x.stroke();
    }
    const g = x.createRadialGradient(cx, cy, r * 0.2, cx, cy, r);
    g.addColorStop(0, `rgba(170,120,60,${a * 0.08})`); g.addColorStop(1, `rgba(150,96,40,${a * 0.22})`);
    x.fillStyle = g; x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.fill();
  };
  ring(W - m - 40, H - m - 20, 140, 0.4);     // partly off the corner, clear of the words
  const blot = (cx, cy, r, col) => {
    x.fillStyle = col; x.beginPath();
    for (let i = 0; i <= 18; i++) { const t = i / 18 * Math.PI * 2, rr = r * (0.75 + rnd() * 0.4); x[i ? 'lineTo' : 'moveTo'](cx + Math.cos(t) * rr, cy + Math.sin(t) * rr * 0.8); }
    x.closePath(); x.fill();
  };
  blot(m + 120, H - m - 90, 46, 'rgba(70,55,40,.2)'); blot(m + 170, H - m - 60, 20, 'rgba(70,55,40,.17)');
  blot(m + 90, m + 110, 26, 'rgba(120,80,40,.17)');
  x.strokeStyle = 'rgba(80,60,45,.10)'; x.lineWidth = 4;                      // thumbprint whorl
  for (let i = 1; i < 7; i++) { x.beginPath(); x.ellipse(W * 0.5 + 330, m + 70, i * 9, i * 12, 0.5, 0.3, Math.PI * 1.8); x.stroke(); }
  x.restore();
  x.restore();
}
export function writeTitle(E, root) {
  if (root.userData.title) return root.userData.title;
  const W = 1600, H = 660, w = CARD_W;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w * H / W).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({
    map: decalTexture(W, H, paintCard), transparent: true, roughness: 0.9, metalness: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  }));
  m.rotation.y = 0.05;    // dropped slightly askew on the mat
  m.receiveShadow = true;
  m.userData.decor = true; m.userData.fx = true; m.userData.noBounds = true; m.raycast = () => {};
  root.userData.title = m;
  root.userData.mat.add(m);
  layoutDecor(root, E.portrait);
  return m;
}

