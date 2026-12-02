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
    t.scale.setScalar(portrait ? 0.8 : 1);   // on a phone the card steps back to give the journal room
    t.position.set(-0.05, 0.0195, portrait ? -2.98 : -2.5);   // on a phone it tucks up to the mat's top edge
  }
}

// ---------- the game's name, printed on a visiting card lying on the mat ----------
// The workshop's business card, in a real card's proportions: warm white stock with a visible edge, a blue and amber
// band down one side, the logo and tagline, a ruled line, a signature and the trade, and the services in the corner. It lies just below the number row and stays clear of the repair area.
export const CARD_W = 2.9;
const CARD_PX = [1750, 1000];      // a real card's 3.5 : 2
// a signature that spells nothing: a tall looped first stroke, a run of joined loops and humps that shrink as the
// pen speeds up, then one long underline flourish swept back under it all. Drawn as one pen line, a little heavier
// where the pen pressed down
function signature(x, X0, by, ink) {
  const P = [];
  const SX = 1.55, SY = 1.05, add = (px, py) => P.push([X0 + px * SX, by + py * SY]);
  // the capital: up into a tall loop and back down through itself
  add(0, -4); add(34, -60); add(70, -112); add(78, -128); add(60, -118); add(40, -70); add(30, -18); add(44, 6); add(70, -14);
  // joined small letters: loops and humps, each a little lower and quicker
  let cx = 76;
  const shapes = [[46, 70, 1], [40, 52, 0], [36, 92, 1], [34, 46, 0], [32, 40, 0], [30, 74, 1], [26, 34, 0]];
  for (const [w, h, loop] of shapes) {
    if (loop) { add(cx + w * 0.55, -h); add(cx + w * 0.25, -h * 0.85); add(cx + w * 0.35, -h * 0.2); add(cx + w, -4); }
    else { add(cx + w * 0.3, -h); add(cx + w * 0.6, -h * 0.3); add(cx + w * 0.8, -h * 0.9); add(cx + w, -2); }
    cx += w;
  }
  // a dip below the line, then the flourish sweeping back left underneath
  add(cx + 26, 20); add(cx + 18, 38); add(cx - 60, 44); add(cx - 220, 34); add(cx - 380, 28); add(-10, 32);
  x.save();
  x.strokeStyle = ink; x.lineCap = 'round'; x.lineJoin = 'round';
  // smooth it: curves through the midpoints, each section's weight following how steep the stroke runs
  for (let i = 1; i < P.length - 1; i++) {
    const a = i === 1 ? P[0] : [(P[i - 1][0] + P[i][0]) / 2, (P[i - 1][1] + P[i][1]) / 2];
    const b = [(P[i][0] + P[i + 1][0]) / 2, (P[i][1] + P[i + 1][1]) / 2];
    const steep = Math.abs(b[1] - a[1]) / (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1);
    x.lineWidth = 5.5 + steep * 4.5;
    x.beginPath(); x.moveTo(a[0], a[1]); x.quadraticCurveTo(P[i][0], P[i][1], b[0], b[1]); x.stroke();
  }
  // a dot over one of the letters
  x.fillStyle = ink; x.beginPath(); x.ellipse(X0 + 232 * SX, by - 96, 8, 6, 0.4, 0, Math.PI * 2); x.fill();
  x.restore();
}
function paintCard(x, W, H) {
  const m = 40, cw = W - m * 2, ch = H - m * 2, r = 16, L = m, T = m, R = m + cw, B = m + ch;
  const INK = '#1f5670', AMB = '#d9952a';
  let k = 7; const rnd = () => ((k = (k * 16807) % 2147483647) / 2147483647);
  // a well-used card's outline: edges worn uneven with the odd nick, softened corners, and the bottom right corner
  // folded over (a dog-ear), so that corner is cut off here and its flap is drawn on top at the end
  const D = 110, pts = [];
  { let q = 3; const wr = () => ((q = (q * 48271) % 2147483647) / 2147483647);
    const edge = (x0, y0, x1, y1, nx, ny) => {
      const n = Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0) / 16));
      for (let i = 0; i < n; i++) {
        const t = i / n, dent = wr() * 4 + (wr() < 0.06 ? 7 + wr() * 7 : 0);
        pts.push([x0 + (x1 - x0) * t + nx * dent, y0 + (y1 - y0) * t + ny * dent]);
      }
    };
    edge(L + 10, T, R - 10, T, 0, 1); edge(R, T + 10, R, B - D, -1, 0); edge(R, B - D, R - D, B, 0, 0); edge(R - D, B, L + 10, B, 0, -1); edge(L, B - 10, L, T + 10, 1, 0); }
  const outline = (dx = 0, dy = 0) => { x.beginPath(); pts.forEach(([px, py], i) => x[i ? 'lineTo' : 'moveTo'](px + dx, py + dy)); x.closePath(); };
  // soft contact shadow, then the card stock's thin edge showing along the bottom and right
  x.save(); x.shadowColor = 'rgba(8,24,34,.5)'; x.shadowBlur = 26; x.shadowOffsetY = 10; x.shadowOffsetX = 5;
  x.fillStyle = '#d9cba8'; outline(); x.fill(); x.restore();
  // the face: crisp warm white board, a touch of paper grain
  x.save(); outline(-3, -5); x.clip();
  const g = x.createLinearGradient(L, T, R, B);
  g.addColorStop(0, '#fcf7ea'); g.addColorStop(1, '#f1e7cf'); x.fillStyle = g; x.fillRect(L, T, cw, ch);
  for (let i = 0; i < 4200; i++) { x.fillStyle = rnd() < 0.5 ? 'rgba(120,90,50,.06)' : 'rgba(255,255,255,.14)'; const s = 1 + rnd() * 2; x.fillRect(L + rnd() * cw, T + rnd() * ch, s, s); }
  // a printed band of the mat's blue down the left edge, with an amber hairline beside it
  x.fillStyle = INK; x.fillRect(L, T, 64, ch); x.fillStyle = AMB; x.fillRect(L + 78, T, 12, ch);
  const X0 = L + 150;
  // the logo, top left
  const LW = 1600, LH = 520, lw = 980, lh = lw * LH / LW;
  const logo = document.createElement('canvas'); logo.width = LW; logo.height = LH;
  paintLogo(logo.getContext('2d'), LW, LH, { ink: INK, accent: AMB, wear: 0.2 });
  x.drawImage(logo, X0 - 70, T + 40, lw, lh);
  x.fillStyle = INK; x.textBaseline = 'alphabetic'; x.textAlign = 'left';
  x.font = '700 64px Kalam, "Bradley Hand", cursive';
  x.fillText('Repairing things. Restoring memories.', X0, T + lh + 70);
  // a ruled line across, like any printed card
  x.fillStyle = 'rgba(31,86,112,.35)'; x.fillRect(X0, T + lh + 118, cw - 230, 4);
  // the name block, bottom left: printed caps, then the trade
  const by = B - 190;
  signature(x, X0 + 10, by - 40, '#1d3f5c');
  x.font = '700 64px Kalam, "Bradley Hand", cursive'; x.fillStyle = 'rgba(31,86,112,.85)';
  x.fillText('Repairs & Restorations', X0, by + 100);
  // the details, bottom right, each behind a small amber dot
  x.textAlign = 'right'; x.font = '700 54px Kalam, "Bradley Hand", cursive';
  const lines = ['Radios · Cameras · Clocks', 'Consoles · Cassettes · Records', 'No job too small'];
  lines.forEach((t, i) => {
    const y = by - 58 + i * 72, w = x.measureText(t).width;
    x.fillStyle = 'rgba(31,86,112,.9)'; x.fillText(t, R - 70, y);
    x.fillStyle = AMB; x.beginPath(); x.arc(R - 70 - w - 28, y - 17, 10, 0, Math.PI * 2); x.fill();
  });
  // a round rubber stamp in the top right corner: SINCE 1980, a little askew and unevenly inked
  {
    const sx = R - 250, sy = T + 190, rr = 118;
    x.save(); x.translate(sx, sy); x.rotate(-0.16);
    x.strokeStyle = AMB; x.fillStyle = AMB;
    x.lineWidth = 9; x.beginPath(); x.arc(0, 0, rr, 0, Math.PI * 2); x.stroke();
    x.lineWidth = 3.5; x.beginPath(); x.arc(0, 0, rr - 20, 0, Math.PI * 2); x.stroke();
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = '40px "Lilita One", sans-serif'; x.fillText('SINCE', 0, -46);
    x.font = '74px "Lilita One", sans-serif'; x.fillText('1980', 0, 16);
    for (const d of [-1, 1]) { x.beginPath(); x.arc(d * 58, 66, 6, 0, Math.PI * 2); x.fill(); }   // two dots under the year
    x.beginPath(); x.arc(0, 70, 6, 0, Math.PI * 2); x.fill();
    // worn ink: specks of bare card showing through the print
    for (let i = 0; i < 260; i++) { const a = rnd() * Math.PI * 2, d = Math.sqrt(rnd()) * (rr + 6), s = 1.5 + rnd() * 4; x.fillStyle = `rgba(247,239,220,${0.35 + rnd() * 0.5})`; x.fillRect(Math.cos(a) * d, Math.sin(a) * d, s, s); }
    x.restore();
  }
  // a well-handled card: a faint coffee ring over the top right corner, a couple of oil smudges, a thumbprint
  x.globalCompositeOperation = 'multiply';
  for (let i = 0; i < 3; i++) {
    x.strokeStyle = `rgba(150,96,40,${0.32 * (i ? 0.45 : 1)})`; x.lineWidth = i ? 5 : 9;
    x.beginPath(); x.ellipse(R - 20 + i * 4, T + 30 - i * 3, 130 - i * 7, (130 - i * 7) * 0.94, 0.3, 0.4 + i * 0.6, Math.PI * (1.4 + i * 0.1)); x.stroke();
  }
  const blot = (cx, cy, rr, col) => {
    x.fillStyle = col; x.beginPath();
    for (let i = 0; i <= 18; i++) { const t = i / 18 * Math.PI * 2, q = rr * (0.75 + rnd() * 0.4); x[i ? 'lineTo' : 'moveTo'](cx + Math.cos(t) * q, cy + Math.sin(t) * q * 0.8); }
    x.closePath(); x.fill();
  };
  blot(R - 520, B - 40, 30, 'rgba(70,55,40,.16)'); blot(R - 480, B - 26, 14, 'rgba(70,55,40,.14)');
  x.strokeStyle = 'rgba(80,60,45,.09)'; x.lineWidth = 4;
  for (let i = 1; i < 7; i++) { x.beginPath(); x.ellipse(R - 700, B - 70, i * 9, i * 12, 0.5, 0.3, Math.PI * 1.8); x.stroke(); }
  x.globalCompositeOperation = 'source-over';
  // creases from being kept in a pocket: a shadowed groove with a lit ridge beside it, fading out towards the ends
  const crease = (pts2, a) => {
    const [p0, p1, p2] = pts2;
    for (const [col, off, lw] of [[`rgba(95,70,40,${0.16 * a})`, 0, 4], [`rgba(255,255,255,${0.5 * a})`, 4, 3]]) {
      x.strokeStyle = col; x.lineWidth = lw; x.beginPath();
      x.moveTo(p0[0] + off, p0[1] + off); x.quadraticCurveTo(p1[0] + off, p1[1] + off, p2[0] + off, p2[1] + off); x.stroke();
    }
    // a faint shade along one side of the fold
    const gx = x.createLinearGradient(p1[0], p1[1], p1[0] + 60, p1[1] + 60);
    gx.addColorStop(0, `rgba(120,90,50,${0.07 * a})`); gx.addColorStop(1, 'rgba(120,90,50,0)');
    x.strokeStyle = gx; x.lineWidth = 40; x.beginPath(); x.moveTo(p0[0] + 22, p0[1] + 22); x.quadraticCurveTo(p1[0] + 22, p1[1] + 22, p2[0] + 22, p2[1] + 22); x.stroke();
  };
  crease([[L, T + ch * 0.66], [L + cw * 0.5, T + ch * 0.58], [R, T + ch * 0.6]], 1);
  crease([[L + cw * 0.62, T], [L + cw * 0.58, T + ch * 0.4], [L + cw * 0.66, T + ch * 0.66]], 0.8);
  // scuffed, slightly grubby edges: a darker rim just inside the outline
  x.strokeStyle = 'rgba(120,90,50,.18)'; x.lineWidth = 10; outline(-3, -5); x.stroke();
  x.restore();
  // the dog-eared corner: its back folded up over the face, with a small shadow under the flap
  const fx = R - 3, fy = B - 5;
  x.save();
  x.shadowColor = 'rgba(40,30,15,.35)'; x.shadowBlur = 14; x.shadowOffsetX = -4; x.shadowOffsetY = -4;
  const fg = x.createLinearGradient(fx - D, fy, fx - D / 2, fy - D / 2);
  fg.addColorStop(0, '#e2d3ad'); fg.addColorStop(1, '#efe3c4');
  x.fillStyle = fg; x.beginPath(); x.moveTo(fx - D, fy); x.lineTo(fx, fy - D); x.lineTo(fx - D + 6, fy - D + 6); x.closePath(); x.fill();
  x.restore();
  x.strokeStyle = 'rgba(150,120,80,.45)'; x.lineWidth = 2.5; x.beginPath(); x.moveTo(fx - D, fy); x.lineTo(fx, fy - D); x.stroke();
}
export function writeTitle(E, root) {
  if (root.userData.title) return root.userData.title;
  const [W, H] = CARD_PX, w = CARD_W;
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

