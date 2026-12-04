// The workshop journal: a blueprint sketch of the object in view, with its name and one nostalgic line, written on
// the cutting mat beside the game's name. Nothing here is drawn by hand: the sketch is traced from the object's own
// 3D model (its outline edges, with the hidden ones removed), then inked in warm ivory with a slightly unsteady pen.
// Each level supplies its words as `memory: { name, note }`; anything new on the bench gets a page for free.
import { THREE } from './kit.js';
import { t, lang, hand, handLine, wrapLines } from './i18n.js';

const INK = '#f1e7cf';
const FONT = (w, px) => hand(px, w);           // the language's own handwriting (Kalam for the Latin ones)

// ---------- tracing a model ----------
// The model is rendered from a three-quarter view into an offscreen target three times: its surface normals, its
// depth, and its sharp edges (with the solid parts in the depth buffer only, so edges behind it stay hidden). The
// outline comes from where the normals turn sharply or the depth jumps (that finds the silhouette and the folds of
// smooth, rounded shells, which have no sharp edges); the sharp edges add the crisp detail. Returns a canvas
// holding the lines (white on clear).
// It never holds the game up: the three pictures are read back from the GPU without waiting for it (a plain read
// stalls until the GPU has caught up, worst on phones), and the pixel work is done a few milliseconds at a time
// between frames. On a phone one sketch done at once froze the game for a good half second the first time each
// object was picked. So it is a promise; the journal prepares the sketches in the background (prepare).
const TW = 720, TH = 540;
let target = null;
const nextFrame = () => new Promise(r => requestAnimationFrame(() => r()));
// a budget for each slice of pixel work: give the frame back once it is used up
const slicer = (ms = 5) => { let t = performance.now(); return async () => { if (performance.now() - t > ms) { await nextFrame(); t = performance.now(); } }; };
export async function trace(E, root) {
  root.updateWorldMatrix(true, true);
  const inv = root.matrixWorld.clone().invert();
  const parts = [], box = new THREE.Box3(), tmp = new THREE.Box3();
  root.traverse(c => {
    if (!c.isMesh || c.userData.fx || c.userData.tick || !c.userData.solid) return;
    for (let p = c; p; p = p.parent) if (p.visible === false) return;
    const m = inv.clone().multiply(c.matrixWorld);
    c.geometry.boundingBox || c.geometry.computeBoundingBox();
    tmp.copy(c.geometry.boundingBox).applyMatrix4(m);
    box.union(tmp);
    parts.push({ c, m, size: tmp.getSize(new THREE.Vector3()).length() });
  });
  if (box.isEmpty()) return null;
  const diag = box.getSize(new THREE.Vector3()).length();
  const scene = new THREE.Scene(), made = [];
  const add = (o, m, order) => { o.matrixAutoUpdate = false; o.matrix.copy(m); o.renderOrder = order; scene.add(o); return o; };
  const solids = parts.map(({ c, m }) => add(new THREE.Mesh(c.geometry), m, 0));
  const edges = [];
  for (const { c, m, size } of parts) {
    if (size < diag * 0.05) continue;                  // screws, pins and specks would only be noise in a sketch
    const eg = c.userData.lines ?? new THREE.EdgesGeometry(c.geometry, 40);
    if (eg !== c.userData.lines) made.push(eg);
    edges.push(add(new THREE.LineSegments(eg), m, 1));
  }
  // a draughtsman's three-quarter view, from the front left and a little above
  const az = -0.62, el = 0.5, dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
  const ctr = box.getCenter(new THREE.Vector3());
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, diag * 1.4, diag * 2.6);    // a tight depth range: fine depth steps
  cam.position.copy(ctr).addScaledVector(dir, diag * 2); cam.up.set(0, 1, 0); cam.lookAt(ctr); cam.updateMatrixWorld();
  const r = new THREE.Vector3(), u = new THREE.Vector3();
  cam.matrixWorld.extractBasis(r, u, new THREE.Vector3());
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < 8; i++) {
    const p = new THREE.Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).sub(ctr);
    const x = p.dot(r), y = p.dot(u); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  let hw = (x1 - x0) / 2 * 1.04, hh = (y1 - y0) / 2 * 1.04;
  if (hw / hh > TW / TH) hh = hw * TH / TW; else hw = hh * TW / TH;
  Object.assign(cam, { left: cx - hw, right: cx + hw, top: cy + hh, bottom: cy - hh });
  cam.updateProjectionMatrix();

  target ??= new THREE.WebGLRenderTarget(TW, TH);
  const R = E.r, prev = R.getRenderTarget(), col = R.getClearColor(new THREE.Color()), alpha = R.getClearAlpha();
  // each pass is drawn and its read-back queued at once (the read is ordered after the draw on the GPU, so the next
  // pass can reuse the target); the pixels arrive later, without the CPU waiting for the GPU
  const pass = (solidMat, showEdges) => {
    solids.forEach(o => { o.material = solidMat; });
    edges.forEach(o => { o.visible = showEdges; });
    R.setRenderTarget(target); R.setClearColor(0x000000, 0); R.clear(); R.render(scene, cam);
    const px = new Uint8Array(TW * TH * 4);
    if (R.readRenderTargetPixelsAsync) return R.readRenderTargetPixelsAsync(target, 0, 0, TW, TH, px).then(() => px);
    R.readRenderTargetPixels(target, 0, 0, TW, TH, px);
    return Promise.resolve(px);
  };
  const normalMat = new THREE.MeshNormalMaterial({ side: THREE.DoubleSide });
  const depthMat = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
  const hideMat = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 2 });
  const inkMat = new THREE.LineBasicMaterial({ color: 0xffffff });
  edges.forEach(o => { o.material = inkMat; });
  const reads = [pass(normalMat, false), pass(depthMat, false), pass(hideMat, true)];
  R.setRenderTarget(prev); R.setClearColor(col, alpha);
  const [N, D, L] = await Promise.all(reads);
  made.forEach(g => g.dispose()); [normalMat, depthMat, hideMat, inkMat].forEach(m => m.dispose());
  const slice = slicer();

  // find the outline: compare each pixel with its right and lower neighbours
  const out = new Uint8ClampedArray(TW * TH * 4);
  const ink = (i, a) => { const k = i * 4; out[k] = out[k + 1] = out[k + 2] = 255; out[k + 3] = Math.max(out[k + 3], a); };
  const edgeAt = (i, j) => {
    const a = N[i * 4 + 3] > 0, b = N[j * 4 + 3] > 0;
    if (a !== b) return 255;                                         // the silhouette
    if (!a) return 0;
    if (Math.abs(D[i * 4] - D[j * 4]) > 6) return 230;              // one part in front of another
    const nd = Math.abs(N[i * 4] - N[j * 4]) + Math.abs(N[i * 4 + 1] - N[j * 4 + 1]) + Math.abs(N[i * 4 + 2] - N[j * 4 + 2]);
    return nd > 150 ? 210 : 0;                                       // a sharp fold
  };
  for (let y = 0; y < TH - 1; y++) {
    if (y % 16 === 0) await slice();
    for (let x = 0; x < TW - 1; x++) {
      const i = y * TW + x;
      const e = Math.max(edgeAt(i, i + 1), edgeAt(i, i + TW));
      if (e) { ink(i, e); ink(i + 1, e * 0.6); ink(i + TW, e * 0.6); }
    }
  }
  await slice();
  for (let i = 0; i < TW * TH; i++) if (L[i * 4 + 3]) ink(i, L[i * 4 + 3] * 0.8);   // the crisp sharp edges
  // the drawing's own extent (in canvas rows, top down), so the page can crop to it
  let bx0 = TW, bx1 = 0, by0 = TH, by1 = 0;
  for (let y = 0; y < TH; y++) {
    if (y % 32 === 0) await slice();
    for (let x = 0; x < TW; x++) if (out[(y * TW + x) * 4 + 3]) { if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; const yy = TH - 1 - y; if (yy < by0) by0 = yy; if (yy > by1) by1 = yy; }
  }
  await slice();

  const cv = document.createElement('canvas'); cv.width = TW; cv.height = TH;
  const x = cv.getContext('2d'), img = x.createImageData(TW, TH);
  for (let y = 0; y < TH; y++) img.data.set(out.subarray((TH - 1 - y) * TW * 4, (TH - y) * TW * 4), y * TW * 4);   // GL rows run bottom-up
  x.putImageData(img, 0, 0);
  cv.crop = bx1 > bx0 ? { x: Math.max(0, bx0 - 2), y: Math.max(0, by0 - 2), w: Math.min(TW, bx1 + 3) - Math.max(0, bx0 - 2), h: Math.min(TH, by1 + 3) - Math.max(0, by0 - 2) } : { x: 0, y: 0, w: TW, h: TH };
  return cv;
}

// ---------- inking the sketch ----------
// The traced lines, inked twice with a tiny offset (a hand going over its own lines), plus a few drafting marks:
// a dimension line under the object, a height mark beside it and a centre cross.
function sketch(x, lines, bx, by, bw, bh, rnd) {
  const c = lines.crop, s = Math.min(bw / c.w, bh / c.h), w = c.w * s, h = c.h * s, ox = bx + (bw - w) / 2, oy = by + (bh - h) / 2;
  const ink = document.createElement('canvas'); ink.width = x.canvas.width; ink.height = x.canvas.height;
  const k = ink.getContext('2d');
  k.save(); k.translate(ox + w / 2, oy + h / 2); k.rotate(-0.025); k.translate(-w / 2, -h / 2);
  const draw = (dx, dy, a) => { k.globalAlpha = a; k.drawImage(lines, c.x, c.y, c.w, c.h, dx, dy, w, h); };
  draw(0, 0, 1); draw(1.3, 0, 0.8); draw(0, 1.3, 0.8);           // a firm pen
  draw(2.6, 1.8, 0.35); draw(-1.6, 2.2, 0.25);                     // and a hand going over its own lines
  k.restore();
  // drafting marks, in a finer pen
  k.globalAlpha = 0.7; k.strokeStyle = '#fff'; k.lineWidth = 2; k.lineCap = 'round';
  const wob = (x0, y0, x1, y1) => { k.beginPath(); k.moveTo(x0, y0); k.quadraticCurveTo((x0 + x1) / 2 + (rnd() - 0.5) * 3, (y0 + y1) / 2 + (rnd() - 0.5) * 3, x1, y1); k.stroke(); };
  const dy = oy + h + 22, l = ox + w * 0.1, r = ox + w * 0.9;
  wob(l, dy, r, dy); wob(l, dy - 9, l, dy + 9); wob(r, dy - 9, r, dy + 9);
  for (const [a, b] of [[l, 1], [r, -1]]) { wob(a, dy, a + b * 14, dy - 6); wob(a, dy, a + b * 14, dy + 6); }
  const hx = ox + w + 22, t = oy + h * 0.15, bt = oy + h * 0.85;
  wob(hx, t, hx, bt); wob(hx - 8, t, hx + 8, t); wob(hx - 8, bt, hx + 8, bt);
  const cx = ox - 18, cy = oy + 10;
  wob(cx - 12, cy, cx + 12, cy); wob(cx, cy - 12, cx, cy + 12);
  k.beginPath(); k.arc(cx, cy, 6, 0, Math.PI * 2); k.stroke();
  // tint it all ivory
  k.globalAlpha = 1; k.globalCompositeOperation = 'source-in'; k.fillStyle = INK; k.fillRect(0, 0, ink.width, ink.height);
  x.drawImage(ink, 0, 0);
}

// the name in dark ink on a brushed amber highlight (the amber of the title's underline), with three little spark
// ticks off its corner; then the note in ivory, wrapped to the width, with a loose hand-drawn swoosh under it
const AMBER = '#e9b13a', NAVY = '#163a4e';
function words(x, memory, at, y, width, align, size, rnd) {
  x.textAlign = 'left'; x.textBaseline = 'alphabetic';
  let ns = size * 1.45;
  x.font = FONT(700, ns);
  // a title too wide with its number in front ("7/10 · ") is written a little smaller, its note left as it was
  const over = (x.measureText(memory.name).width + ns * 0.38 * 2.1 + size * 0.9) / width;
  if (over > 1) { ns /= over; x.font = FONT(700, ns); }
  const nw = x.measureText(memory.name).width, padX = ns * 0.38;
  const left = align === 'center' ? at - nw / 2 : at + padX;
  // the highlight: a slightly tilted brush stroke, ragged at both ends
  const hx0 = left - padX, hx1 = left + nw + padX * 1.1, hy0 = y - ns * 0.86, hy1 = y + ns * 0.26;
  x.save();
  x.fillStyle = AMBER;
  x.beginPath();
  x.moveTo(hx0 + 6, hy0 + 8);
  for (let i = 1; i <= 8; i++) x.lineTo(hx0 + (hx1 - hx0) * i / 8, hy0 + 4 - i * 1.6 + (rnd() - 0.5) * 5);
  for (let i = 0; i <= 5; i++) x.lineTo(hx1 + (rnd() - 0.3) * 14, hy0 + (hy1 - hy0) * i / 5);
  for (let i = 8; i >= 0; i--) x.lineTo(hx0 + (hx1 - hx0) * i / 8, hy1 + 2 - i * 1.6 + (rnd() - 0.5) * 5);
  for (let i = 5; i >= 0; i--) x.lineTo(hx0 + (rnd() - 0.7) * 14, hy0 + (hy1 - hy0) * i / 5);
  x.closePath(); x.fill();
  x.globalAlpha = 0.14; x.fillStyle = '#fff';                                     // dry-brush streaks
  for (let i = 0; i < 7; i++) x.fillRect(hx0 + rnd() * (hx1 - hx0) * 0.8, hy0 + 6 + rnd() * (hy1 - hy0 - 12), 40 + rnd() * 110, 2 + rnd() * 2);
  x.restore();
  x.fillStyle = NAVY; x.font = FONT(700, ns);
  x.fillText(memory.name, left, y);
  // three spark ticks off the top right corner
  x.save(); x.strokeStyle = AMBER; x.lineWidth = size * 0.13; x.lineCap = 'round';
  const sx = hx1 + size * 0.1, sy = hy0 + size * 0.05;
  for (const [a, l] of [[-1.15, 0.55], [-0.6, 0.62], [-0.08, 0.5]]) { x.beginPath(); x.moveTo(sx + Math.cos(a) * size * 0.2, sy + Math.sin(a) * size * 0.2); x.lineTo(sx + Math.cos(a) * size * (0.2 + l), sy + Math.sin(a) * size * (0.2 + l)); x.stroke(); }
  x.restore();
  // the note
  const fs = size * 1.08;
  x.fillStyle = INK; x.font = FONT(700, fs);
  x.textAlign = align;
  const lines = wrapLines(x, memory.note, width), gap = fs * 1.2 * handLine();
  const ty = y + ns * 0.4 + fs * 1.15, tx = align === 'center' ? at : at;
  lines.forEach((t, i) => x.fillText(t, tx, ty + i * gap));
  // a loose swoosh under the last line
  const lw = x.measureText(lines.at(-1)).width, ly = ty + (lines.length - 1) * gap + fs * 0.32;
  const lx0 = align === 'center' ? at - lw / 2 : at, lx1 = lx0 + Math.max(lw * 1.15, fs * 3);
  x.save(); x.strokeStyle = INK; x.lineWidth = fs * 0.06; x.lineCap = 'round'; x.globalAlpha = 0.85;
  x.beginPath(); x.moveTo(lx0 + fs * 0.6, ly + fs * 0.1); x.quadraticCurveTo((lx0 + lx1) / 2, ly - fs * 0.02, lx1, ly - fs * 0.18); x.stroke();
  x.restore();
}

// the largest size (up to the one asked for) at which the name fits the width and the note the page below it:
// some languages say the same thing in a good many more letters
function fit(x, memory, y, width, size, bottom) {
  for (let s = size; s > size * 0.55; s *= 0.94) {
    const ns = s * 1.45, fs = s * 1.08;
    x.font = FONT(700, ns);
    if (x.measureText(memory.seed ?? memory.name).width + ns * 0.38 * 2.1 + s * 0.9 > width) continue;   // the name alone: its number may squeeze it (see words)
    x.font = FONT(700, fs);
    const n = wrapLines(x, memory.note, width).length;
    if (y + ns * 0.4 + fs * 1.15 + (n - 1) * fs * 1.2 * handLine() + fs * 0.45 <= bottom) return s;
  }
  return size * 0.55;
}

// one page of the journal, the sketch left of the words: 'wide' for the right half of a wide screen's mat, 'tall'
// a compact one for the strip of mat under the name on a phone
export const PAGE = { wide: { W: 1500, H: 540, w: 4.6 }, tall: { W: 1300, H: 720, w: 3.45 } };
function page(lines, memory, form) {
  const { W, H } = PAGE[form];
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const x = cv.getContext('2d');
  let k = 7; for (const ch of memory.seed ?? memory.name) k = (k * 31 + ch.charCodeAt(0)) % 2147483647;
  const rnd = () => ((k = (k * 16807) % 2147483647) / 2147483647);
  if (form === 'wide') {
    if (lines) sketch(x, lines, 40, 30, 720, H - 100, rnd);
    words(x, memory, 800, 175, W - 830, 'left', fit(x, memory, 175, W - 830, 52, H - 16), rnd);
  } else {
    if (lines) sketch(x, lines, 0, 40, 400, H - 200, rnd);         // a smaller sketch tucked to the left
    words(x, memory, 430, 150, W - 450, 'left', fit(x, memory, 150, W - 450, 60, H - 16), rnd);           // so the note runs wider, in fewer lines
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

// ---------- the journal on the mat ----------
export function makeJournal(E, mat, numberOf = () => '') {
  const traces = new Map(), pages = new Map();
  const geo = f => new THREE.PlaneGeometry(PAGE[f].w, PAGE[f].w * PAGE[f].H / PAGE[f].W).rotateX(-Math.PI / 2);
  const geos = { wide: geo('wide'), tall: geo('tall') };
  const m = new THREE.Mesh(geos.wide, new THREE.MeshStandardMaterial({
    transparent: true, opacity: 0, roughness: 0.85, metalness: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  }));
  m.rotation.y = -0.02;
  m.receiveShadow = true; m.visible = false;
  m.userData.decor = true; m.userData.fx = true; m.userData.noBounds = true; m.raycast = () => {};
  mat.add(m);
  let shown = null, form = 'wide', fade = 0, busy = false;

  // traces: level id -> the sketch's canvas once traced (or null: nothing to draw), or the promise of it meanwhile
  const sketchOf = (level, root) => {
    if (!traces.has(level.id)) {
      const p = trace(E, root).catch(() => null).then(cv => { traces.set(level.id, cv); return cv; });
      traces.set(level.id, p);
      // the words were shown without it: write the page again, sketch and all, and put it up if it is in view
      p.then(() => {
        for (const [key, pg] of pages) if (pg.userData.bare && key.startsWith(level.id + ':')) { pg.dispose(); pages.delete(key); }
        if (shown === level.id && current) apply(current);
      });
    }
    const v = traces.get(level.id);
    return v instanceof Promise ? undefined : v;          // undefined: still being traced
  };
  const pageFor = (level, root, f) => {
    const no = numberOf(level), key = level.id + ':' + f + ':' + lang() + ':' + no;
    if (!pages.has(key)) {
      const lines = sketchOf(level, root);
      const k = `objects.${level.id}.`, name = t(k + 'name', level.memory.name);
      const memory = { name: no ? `${no} · ${name}` : name, seed: name, note: t(k + 'note', level.memory.note) };   // "7/10 · Alarm Clock"
      const pg = page(lines ?? null, memory, f);
      if (lines === undefined) pg.userData.bare = true;    // only the words for now: replaced once the sketch is ready
      pages.set(key, pg);
    }
    return pages.get(key);
  };
  let current = null;
  const apply = (st) => { current = st; m.material.map = st ? pageFor(st.level, st.ctx.root, form) : null; m.material.needsUpdate = true; shown = st?.level.id ?? null; };
  const tween = (to, dur) => { const from = fade; return E.tween(dur, k => { fade = from + (to - from) * k; }); };

  let preparing = false;
  return {
    mesh: m,
    get id() { return shown; },
    // trace every station's sketch in the background, one at a time while the browser is otherwise idle, so a page
    // is ready by the time its object is picked. `list()` gives the stations still worth tracing, fresh each time
    async prepare(list) {
      if (preparing) return;
      preparing = true;
      const idle = () => new Promise(r => (window.requestIdleCallback ? requestIdleCallback(() => r(), { timeout: 600 }) : setTimeout(r, 120)));
      for (;;) {
        await idle();
        const st = list().find(s => s?.level.memory && !traces.has(s.level.id));
        if (!st) break;
        sketchOf(st.level, st.ctx.root);
        await traces.get(st.level.id);
      }
      preparing = false;
    },
    // show this station's page; a gentle fade when it changes, at once with snap
    async show(st, snap = false) {
      const id = st?.level.memory ? st.level.id : null;
      if (id === shown && !snap) return;
      if (snap || !shown) { apply(id ? st : null); if (snap) { fade = id ? 1 : 0; return; } }
      if (busy) return;
      busy = true;
      if (shown && shown !== id) { await tween(0, 0.22); apply(id ? st : null); }
      if (id) await tween(1, 0.35);
      busy = false;
    },
    // the language changed: the pages are written afresh (the sketches stay) and the one in view is swapped at once
    relang(st) { for (const p of pages.values()) p.dispose(); pages.clear(); if (shown && st?.level.id === shown) apply(st); },
    setForm(f, st) { if (f === form) return; form = f; m.geometry = geos[f]; if (shown && st?.level.id === shown) apply(st); },
    // opacity follows the title (so it leaves with it for a repair) times its own fade
    sync(titleOpacity, titleVisible) {
      m.material.opacity = titleOpacity * fade * 0.92; m.visible = titleVisible && m.material.opacity > 0.003 && !!m.material.map; },
  };
}
