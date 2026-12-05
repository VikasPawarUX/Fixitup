// The ending — a cream envelope marked "For You" that comes to the bench once all repair objects are repaired. On the
// mat a brass letter opener lies beside it: slide it along the sealed edge and the letter inside slides out and
// unfolds, a short handwritten thank-you from the maker. Opened, the envelope stays on the bench (the letter
// peeking from its slit) and tapping it brings the letter out again, with nothing to cut.
import { THREE } from '../kit.js';
import { V, ease } from '../engine.js';
import { sfx } from '../sfx.js';
import { decalTexture } from '../materials.js';
import { drawTools } from '../logo.js';
import { Q } from './parts.js';
import { t, hand, handLine, wrapLines } from '../i18n.js';

const EW = 2.2, ED = 1.3, ET = 0.04, EY = 0.016;      // the envelope, lying on the mat (EY: just above its surface)
const TOP = EY + ET;                                   // its top face
const CUT_Z = -ED / 2 + 0.08;                          // the sealed edge, along the far side
const LW = 2.0, LH = 2.83, LT = LH / 3;                // the letter, folded in three
const INK = '#1f4a58', BROWN = '#4a3324';
const PAPER = 0xefe2c4, PAPER_EDGE = 0xb9a682;
// where things lie while the letter is read: the letter in the middle, the envelope set aside, the opener out of the way
const READ = V(0, 0.02, 0.12);
const asideEnv = portrait => (portrait ? { pos: V(-0.35, 0, -3.25), quat: Q(0, 0.12, 0) } : { pos: V(-2.5, 0, -0.55), quat: Q(0, 0.28, 0) });
const asideOpener = portrait => (portrait ? V(0.75, 0, 2.35) : V(2.05, 0, 1.0));

// ---------- the paper ----------
let k = 3;
const rnd = () => ((k = (k * 16807) % 2147483647) / 2147483647);
// a sheet's outline: nearly straight edges with the small waver of real paper
function edgePath(x, W, H, m, seed) {
  k = seed;
  const pts = [], n = 26;
  const side = (ax, ay, bx, by) => { for (let i = 0; i < n; i++) { const t = i / n; pts.push([ax + (bx - ax) * t + (rnd() - 0.5) * 3, ay + (by - ay) * t + (rnd() - 0.5) * 3]); } };
  side(m, m + 2, W - m, m); side(W - m - 1, m, W - m + 1, H - m); side(W - m, H - m - 1, m, H - m + 2); side(m + 1, H - m, m - 1, m);
  x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.closePath();
}
function paper(x, W, H, { creases = false, seed = 5 } = {}) {
  const m = W * 0.012;
  x.save();
  edgePath(x, W, H, m, seed); x.clip();
  const g = x.createLinearGradient(0, 0, W * 0.3, H); g.addColorStop(0, '#fbf4e2'); g.addColorStop(1, '#f1e4c6');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  // fibres and specks, and a warm age tint at the edges
  k = seed * 7 + 1;
  for (let i = 0; i < W * H / 900; i++) { x.fillStyle = `rgba(120,90,50,${0.02 + rnd() * 0.05})`; x.fillRect(rnd() * W, rnd() * H, 1 + rnd() * 2, 1 + rnd() * 1.5); }
  x.strokeStyle = 'rgba(130,100,60,0.05)'; x.lineWidth = 1;
  for (let i = 0; i < W * H / 6000; i++) { const a = rnd() * W, b = rnd() * H, r = rnd() * 3; x.beginPath(); x.moveTo(a, b); x.lineTo(a + 8 + rnd() * 14, b + r - 1.5); x.stroke(); }
  const v = x.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.75);
  v.addColorStop(0, 'rgba(200,160,100,0)'); v.addColorStop(1, 'rgba(190,150,90,0.18)');
  x.fillStyle = v; x.fillRect(0, 0, W, H);
  if (creases) {
    // the two folds: a light ridge with a soft shadow under it
    for (const f of [1 / 3, 2 / 3]) {
      const y = H * f;
      x.fillStyle = 'rgba(255,255,255,0.45)'; x.fillRect(0, y - 4, W, 3);
      x.fillStyle = 'rgba(120,90,50,0.16)'; x.fillRect(0, y - 1, W, 4);
    }
  }
  x.restore();
}
// the letter's words, written in the workshop's handwriting (in the player's language; English if it has none)
const LETTER = {
  greet: 'Dear Fixer,',
  paras: [
    'I’m a UX designer based in Singapore who loves fixing things.',
    'I created this little game to celebrate the joy of repairing old treasures and bringing forgotten memories back to life.',
    'Thank you for spending a little of your time in my workshop.',
  ],
  close: 'Keep fixing things!',
  sign: '— Vikas',
};
const words = () => {
  const paras = t('letter.paras', LETTER.paras);
  return { greet: t('letter.greet', LETTER.greet), paras: Array.isArray(paras) ? paras : LETTER.paras, close: t('letter.close', LETTER.close), sign: t('letter.sign', LETTER.sign) };
};
// the papers painted with words, so a change of language can write them again in place
const written = new Set();
function writtenTexture(W, H, draw) {
  const tx = decalTexture(W, H, draw);
  written.add({ tx, draw });
  tx.addEventListener('dispose', () => { for (const w of written) if (w.tx === tx) written.delete(w); });
  return tx;
}
export function relang() {
  for (const { tx, draw } of written) {
    const c = tx.image, x = c.getContext('2d');
    c.width = c.width;                                  // a clean sheet (and a fresh pen)
    draw(x, c.width, c.height); tx.needsUpdate = true;
  }
}
function heart(x, cx, cy, s) {
  x.beginPath();
  x.moveTo(cx, cy + s * 0.9);
  x.bezierCurveTo(cx - s * 1.3, cy + s * 0.05, cx - s * 0.75, cy - s * 0.95, cx, cy - s * 0.3);
  x.bezierCurveTo(cx + s * 0.75, cy - s * 0.95, cx + s * 1.3, cy + s * 0.05, cx, cy + s * 0.9);
  x.closePath();
  x.lineWidth = s * 0.24; x.stroke();
}
function paintLetter(x, W, H) {
  paper(x, W, H, { creases: true, seed: 5 });
  const L = words(), left = W * 0.095, width = W * 0.81;
  x.fillStyle = INK; x.strokeStyle = INK; x.textBaseline = 'alphabetic'; x.lineCap = 'round'; x.lineJoin = 'round';
  k = 41;
  const write = (t, px, y, at = left) => { x.save(); x.translate(at, y + (rnd() - 0.5) * 3); x.rotate((rnd() - 0.5) * 0.006); x.font = hand(px); x.fillText(t, 0, 0); x.restore(); };
  const wrap = (t, px) => { x.font = hand(px); return wrapLines(x, t, width); };
  // the largest hand (up to the usual one) whose words all end above the stamp's place at the foot. The closing
  // line keeps room for its little heart, and wraps (rather than shrinking the whole letter) if it is long
  const closing = px => { x.font = hand(px); return wrapLines(x, L.close, width - px * 1.2); };
  let size = Math.round(W * 0.054), lh;
  for (; size > W * 0.03; size = Math.round(size * 0.95)) {
    lh = size * 1.38 * handLine();
    let h = H * 0.1 + lh * 1.45;
    for (const p of L.paras) h += wrap(p, size).length * lh + lh * 0.45;
    h += lh * 0.15 + (closing(size).length - 1) * lh + lh * 1.25;
    x.font = hand(size * 1.12);
    if (h + lh + W * 0.075 <= H * 0.97 && x.measureText(L.greet).width <= width) break;
  }
  lh = size * 1.38 * handLine();
  let y = H * 0.1;
  write(L.greet, size * 1.12, y);
  y += lh * 1.45;
  for (const p of L.paras) { for (const l of wrap(p, size)) { write(l, size, y); y += lh; } y += lh * 0.45; }
  y += lh * 0.15;
  const close = closing(size);
  close.forEach((l, i) => { if (i) y += lh; write(l, size, y); });
  x.font = hand(size);
  heart(x, left + x.measureText(close.at(-1)).width + size * 0.7, y - size * 0.33, size * 0.34);
  y += lh * 1.25;
  write(L.sign, size * 1.05, y, left + width * 0.06);
  // a small crossed-tools stamp at the foot, in the same ink (drawn on its own sheet: the stamp cuts its own gaps)
  const s = Math.round(W * 0.15), c = document.createElement('canvas'); c.width = c.height = s;
  drawTools(c.getContext('2d'), s / 2, s / 2, s * 0.92, INK);
  x.save(); x.globalAlpha = 0.85; x.translate(W / 2, Math.min(H * 0.9, Math.max(y + lh * 1.0, H * 0.86))); x.rotate(-0.06); x.drawImage(c, -s / 2, -s / 2); x.restore();
}

// the envelope's flap side: the flap's edges, a wax seal's halo, and "For You" across the lower half
function paintEnvelope(x, W, H, labelled = true) {
  paper(x, W, H, { seed: 9 });
  x.strokeStyle = 'rgba(120,92,52,0.32)'; x.lineWidth = W * 0.004; x.lineCap = 'round'; x.lineJoin = 'round';
  const tipY = H * 0.56;
  x.beginPath(); x.moveTo(W * 0.02, H * 0.05); x.quadraticCurveTo(W * 0.3, tipY * 0.8, W * 0.5, tipY); x.quadraticCurveTo(W * 0.7, tipY * 0.8, W * 0.98, H * 0.05); x.stroke();
  x.strokeStyle = 'rgba(120,92,52,0.18)';
  x.beginPath(); x.moveTo(W * 0.02, H * 0.96); x.lineTo(W * 0.38, H * 0.52); x.moveTo(W * 0.98, H * 0.96); x.lineTo(W * 0.62, H * 0.52); x.stroke();
  // a faint shadow under the flap's edge
  x.strokeStyle = 'rgba(90,60,30,0.08)'; x.lineWidth = W * 0.012;
  x.beginPath(); x.moveTo(W * 0.04, H * 0.07); x.quadraticCurveTo(W * 0.3, tipY * 0.82, W * 0.5, tipY + 6); x.quadraticCurveTo(W * 0.7, tipY * 0.82, W * 0.96, H * 0.07); x.stroke();
  if (labelled) {
    // "For You", with a little underline
    const label = t('letter.envelope', 'For You');
    let fs = Math.round(H * 0.2);
    x.font = hand(fs);
    const lw = x.measureText(label).width;
    if (lw > W * 0.62) fs = Math.floor(fs * W * 0.62 / lw);          // a longer phrase, written a little smaller
    x.fillStyle = BROWN; x.font = hand(fs); x.textAlign = 'center'; x.textBaseline = 'alphabetic';
    x.save(); x.translate(W * 0.5, H * 0.86); x.rotate(-0.04); x.fillText(label, 0, 0);
    x.strokeStyle = 'rgba(233,177,58,0.9)'; x.lineWidth = H * 0.018; x.lineCap = 'round';
    x.beginPath(); x.moveTo(-W * 0.17, H * 0.045); x.quadraticCurveTo(0, H * 0.025, W * 0.17, H * 0.04); x.stroke();
    x.restore();
  }
  // a soft coffee ring by one corner, from a life on the workbench
  x.strokeStyle = 'rgba(150,100,50,0.08)'; x.lineWidth = W * 0.01;
  x.beginPath(); x.arc(W * 0.86, H * 0.75, H * 0.12, 0.4, Math.PI * 1.7); x.stroke();
}

// ---------- the parts ----------
export function envelope(E, open, { labelled = true } = {}) {
  const grp = new THREE.Group();
  const body = E.mesh(g => { g.rbox(EW, ET, ED, 0, EY, 0, PAPER, { r: 0.012 }); }, PAPER_EDGE, true, 'rubber');
  grp.add(body);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(EW - 0.02, ED - 0.02).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: writtenTexture(1100, 650, (x, w, h) => paintEnvelope(x, w, h, labelled)), roughness: 0.92, transparent: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, depthWrite: false }));
  face.position.y = TOP + 0.001; face.userData.fx = true; face.raycast = () => {};
  grp.add(face);
  // the wax seal at the flap's tip
  grp.add(E.mesh(g => {
    g.rcyl(0.13, 0.025, 0, TOP, -ED / 2 + ED * 0.56, 0x9a2f2c, { b: 0.012, seg: 28 });
    g.rcyl(0.085, 0.012, 0, TOP + 0.022, -ED / 2 + ED * 0.56, 0xb33a35, { b: 0.006, seg: 24 });
  }, 0x4a1010, false, 'gloss'));
  // the slit along the sealed edge: grows as the opener runs along it
  const slit = new THREE.Mesh(new THREE.PlaneGeometry(EW - 0.28, 0.022).translate((EW - 0.28) / 2, 0, 0).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x3a2818, transparent: true, opacity: 0.85, depthWrite: false }));
  slit.position.set(-EW / 2 + 0.14, TOP + 0.003, CUT_Z); slit.scale.x = open ? 1 : 0.001;
  slit.userData.fx = true; slit.raycast = () => {}; slit.renderOrder = 2;
  grp.add(slit);
  grp.userData = { slit };
  if (!labelled) grp.userData.labelEnvelope = () => {
    face.material.map.dispose();
    face.material.map = writtenTexture(1100, 650, paintEnvelope);
    delete grp.userData.labelEnvelope;
  };
  return grp;
}

// a brass letter opener: a long, slim blade with its tip towards +x and a turned wooden handle. The origin sits
// on the blade, a little behind the tip: that is the point that runs along the cut
function opener(E) {
  const o = new THREE.Group(), X = -0.22;       // shifts the parts so the blade's working part is at the origin
  o.add(E.mesh(g => {
    g.prism([[X - 0.05, -0.028], [X + 0.22, -0.022], [X + 0.44, -0.004], [X + 0.46, 0], [X + 0.44, 0.004], [X + 0.22, 0.022], [X - 0.05, 0.028]], 0.012, 0, 0.006, 0, 0xd6b25a, { bevel: 0.004, rx: -Math.PI / 2 });
    // a cylinder stands on its base and, turned onto its side, reaches towards -x from it
    g.rcyl(0.045, 0.045, X + 0.0, 0.0, 0, 0xc49a3e, { rz: Math.PI / 2, b: 0.01, seg: 20 });
  }, 0x6a4a10, true, 'metal'));
  o.add(E.mesh(g => {
    g.rcyl(0.036, 0.3, X - 0.04, 0.0, 0, 0x7a4426, { rz: Math.PI / 2, top: 0.03, b: 0.02, seg: 20 });
    g.sph(0.038, X - 0.35, 0.0, 0, 0xc49a3e);
  }, 0x3a1a0a, true, 'gloss'));
  for (const c of o.children) c.position.y = 0.04;      // it lies on the mat on the handle's curve
  o.scale.setScalar(1.3);
  o.userData.kind = 'opener';
  o.userData.held = Q(0, 0.35, 0);
  return o;
}

// the letter: three panels hinged at the folds, each with the written face up and plain paper beneath.
// fold(k): 1 folded in three, 0 lying flat
function letter(E) {
  const W = 1400, H = Math.round(W * LH / LW);
  const front = writtenTexture(W, H, paintLetter), back = decalTexture(512, Math.round(512 * LH / LW), (x, w, h) => paper(x, w, h, { seed: 5 }));
  const mat = t => new THREE.MeshStandardMaterial({ map: t, roughness: 0.9, alphaTest: 0.5, side: THREE.FrontSide });
  const fm = mat(front), bm = mat(back);
  const panel = i => {
    const g = new THREE.Group();
    for (const [m, up] of [[fm, true], [bm, false]]) {
      const geo = new THREE.PlaneGeometry(LW, LT).rotateX(up ? -Math.PI / 2 : Math.PI / 2);
      const uv = geo.attributes.uv;
      for (let j = 0; j < uv.count; j++) uv.setY(j, (2 - i + (up ? uv.getY(j) : 1 - uv.getY(j))) / 3);
      const mesh = new THREE.Mesh(geo, m);
      mesh.position.y = up ? 0.0012 : 0; mesh.castShadow = true; mesh.receiveShadow = true;
      mesh.raycast = () => {};
      g.add(mesh);
    }
    return g;
  };
  const L = new THREE.Group(), mid = panel(1), top = panel(0), bot = panel(2);
  const topHinge = new THREE.Group(), botHinge = new THREE.Group();
  topHinge.position.z = -LT / 2; top.position.z = -LT / 2; topHinge.add(top);
  botHinge.position.z = LT / 2; bot.position.z = LT / 2; botHinge.add(bot);
  L.add(mid, topHinge, botHinge);
  L.userData.dispose = () => { front.dispose(); back.dispose(); fm.dispose(); bm.dispose(); };
  fold2(L, 1, 1);
  return L;
}

// the letter comes out of the envelope, the envelope goes aside, and the letter opens out flat in front of you
async function readLetter(ctx, E) {
  const { env, letter: lt, opener: op } = ctx.nodes;
  ctx.reading = true;
  // out of the slit, away from you
  lt.visible = true;
  lt.position.set(env.position.x, EY + 0.012, env.position.z + (ctx.opened0 ? -0.3 : 0.05));
  lt.quaternion.copy(env.quaternion);
  sfx.rustle();
  const out = env.localToWorld(V(0, EY + 0.03, -ED / 2 - LT * 0.56));
  const outL = ctx.root.worldToLocal(out);
  await E.move(lt, { pos: outL, dur: 0.75, ez: ease.inOut });
  await E.wait(0.15);
  // the envelope slides aside while the letter comes to the middle of the mat
  const p = E.portrait, ae = asideEnv(p);
  E.move(env, { pos: ae.pos, quat: ae.quat, dur: 0.7, arc: 0.15, ez: ease.inOut });
  if (op?.visible) E.move(op, { pos: asideOpener(p), dur: 0.6, ez: ease.inOut });
  // frame the letter as it will lie, opened
  lt.userData.frameBox = new THREE.Box3().setFromCenterAndSize(ctx.root.localToWorld(READ.clone()), V(LW, 0.02, LH));
  E.setDim(false);
  E.setFocus([lt], { az: 0, pol: 0.12, margin: 1.04, speed: 1.4 });
  await E.move(lt, { pos: READ.clone().add(V(0, 0.25, 0)), quat: Q(), dur: 0.7, arc: 0.2, ez: ease.inOut });
  // unfold: the top third, then the bottom one, then it settles onto the mat
  sfx.rustle();
  await E.tween(0.6, t => fold2(lt, 1 - t, 1), ease.inOut);
  sfx.rustle();
  await E.tween(0.6, t => fold2(lt, 0, 1 - t), ease.inOut);
  await E.move(lt, { pos: READ.clone(), dur: 0.35, ez: ease.out });
  sfx.drop();
}
// fold the top and bottom thirds separately (1 folded, 0 flat); the lower third lies under the top one
function fold2(lt, top, bot) {
  const [, th, bh] = lt.children;
  th.rotation.x = Math.PI * top; th.position.y = 0.006 * top;
  bh.rotation.x = -Math.PI * bot; bh.position.y = 0.003 * bot;
}

export default {
  id: 'letter',
  name: 'For You',
  ending: true,          // not a repair: no number on the bench, no tick, no celebration; it waits for the last repair
  memory: { name: 'For You', note: 'A little envelope left on the bench, for whoever fixed everything.' },
  view: { az: 0, pol: 0.5, polPortrait: 0.42 },

  build(E, fixed, delivered) {
    const root = new THREE.Group(), obj = new THREE.Group();
    root.add(obj);
    const env = delivered ?? envelope(E, fixed);
    if (delivered) {
      env.position.set(0, 0, 0);
      env.quaternion.identity();
      env.scale.setScalar(1);
    }
    env.name = 'env';
    obj.add(env);
    const lt = letter(E);
    lt.name = 'letter';
    // opened: the letter's top edge peeks out of the slit; sealed: it is tucked away inside
    lt.position.set(0, EY + 0.012, fixed ? -0.3 : 0.05);
    lt.visible = fixed;
    lt.userData.noBounds = !fixed;
    obj.add(lt);
    const nodes = { main: obj, env, letter: lt };
    const ctx = {
      root, nodes, loose: new Set(), home: {}, slots: {},
      focus: ['main'],
      shadows: ['env'],
      opened0: fixed,
      // a turned screen while the letter is out: lay things out for the new shape and frame the letter again
      reframe(E) {
        const p = E.portrait, ae = asideEnv(p);
        env.position.copy(ae.pos); env.quaternion.copy(ae.quat);
        if (nodes.opener) nodes.opener.position.copy(asideOpener(p));
        lt.userData.frameBox = new THREE.Box3().setFromCenterAndSize(root.localToWorld(READ.clone()), V(LW, 0.02, LH));
        E.setFocus([lt], { az: 0, pol: 0.12, margin: 1.04 });
      },
      dispose() { lt.userData.dispose(); },
    };
    return ctx;
  },

  arrangePlay(ctx) {
    // on the mat the envelope's own parts move independently of the group (the letter leaves it)
    const { env, letter: lt } = ctx.nodes;
    ctx.root.attach(env); ctx.root.attach(lt);
    lt.userData.noBounds = false;
  },

  tools(E, ctx) {
    if (ctx.opened0) return [];
    const o = opener(E);
    o.name = 'opener'; ctx.nodes.opener = o; ctx.root.add(o); ctx.loose.add('opener');
    return ['opener'];
  },

  layout(portrait, ctx) {
    if (ctx?.opened0) return {};
    return portrait ? { opener: [0.15, 0, 1.2, 0.12] } : { opener: [1.95, 0, 0.45, 0.35] };
  },

  steps: [
    {
      // slide the opener along the sealed edge
      t: 'slice', tool: 'opener', item: 'env', from: [-EW / 2 + 0.16, TOP + 0.002, CUT_Z], to: [EW / 2 - 0.16, TOP + 0.002, CUT_Z],
      cutRot: [0, 0, -0.08], lift: 0.012, focus: ['env', 'opener'],
      onProgress: (k, ctx) => { ctx.nodes.env.userData.slit.scale.x = Math.max(0.001, k); },
    },
    { t: 'auto', focus: ['env'], run: (ctx, E) => readLetter(ctx, E) },
  ],
  // opened before: the letter simply comes out again
  reread: [{ t: 'auto', focus: ['env'], run: (ctx, E) => readLetter(ctx, E) }],

  tapHome(ctx, E) {
    sfx.rustle();
    const r = ctx.root, y0 = r.position.y;
    return E.tween(0.5, t => { r.position.y = y0 + Math.sin(Math.PI * t) * 0.15; });
  },
};
