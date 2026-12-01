// Geometry kit (from Tiny Wonders): builds soft-shaded, gradient-tinted toy models from primitives.
// Every primitive is baked into one merged BufferGeometry with per-vertex colours, so a whole
// assembly part is a single mesh sharing one material. Parts also collect clean outline edges
// (from un-rounded proxies) for their wireframe placeholder.
import * as THREE from '../lib/three.min.js';
import { popColor } from './style.js';
export { THREE };

const WHITE = new THREE.Color(0xffffff);
const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// box with rounded edges and smooth normals, centred on the origin
export function roundedBox(w, h, d, r, seg = 4) {
  r = Math.max(0, Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3));
  const S = seg * 2 + 1;
  const g = new THREE.BoxGeometry(1, 1, 1, S, S, S);
  const p = g.attributes.position, n = g.attributes.normal;
  const half = [w / 2, h / 2, d / 2];
  const map = (c, hf) => {
    const i = Math.round((c + 0.5) * S);
    return i <= seg ? -hf + r * (i / seg) : hf - r * ((S - i) / seg);
  };
  const v = new THREE.Vector3(), inner = new THREE.Vector3(), off = new THREE.Vector3();
  for (let k = 0; k < p.count; k++) {
    v.set(map(p.getX(k), half[0]), map(p.getY(k), half[1]), map(p.getZ(k), half[2]));
    if (r > 0) {
      inner.set(clamp(v.x, -half[0] + r, half[0] - r), clamp(v.y, -half[1] + r, half[1] - r), clamp(v.z, -half[2] + r, half[2] - r));
      off.subVectors(v, inner);
      const L = off.length();
      if (L > 1e-6) { off.multiplyScalar(1 / L); v.copy(inner).addScaledVector(off, r); n.setXYZ(k, off.x, off.y, off.z); }
    }
    p.setXYZ(k, v.x, v.y, v.z);
  }
  return g;
}

// lathe profile of a cylinder with bevelled (rounded) top and bottom edges, base at y = 0
function roundedCylProfile(rb, rt, h, b, seg = 4) {
  b = Math.min(b, rb * 0.95, rt * 0.95, h / 2 - 1e-3);
  const pts = [[0, 0]];
  for (let i = 0; i <= seg; i++) { const a = -Math.PI / 2 + (i / seg) * Math.PI / 2; pts.push([rb - b + Math.cos(a) * b, b + Math.sin(a) * b]); }
  for (let i = 0; i <= seg; i++) { const a = (i / seg) * Math.PI / 2; pts.push([rt - b + Math.cos(a) * b, h - b + Math.sin(a) * b]); }
  pts.push([0, h]);
  return pts.map(([x, y]) => new THREE.Vector2(Math.max(x, 0), y));
}

export class G {
  constructor(tint = 0x7a6aa8) {
    this.parts = [];
    this.tint = new THREE.Color(tint); // colour the undersides drift toward
    this.xf = null;                    // optional global transform
    this.lines = null;                 // array when outline edges are wanted
    this.grad = 0.14;                  // default top-lift / base-tint gradient (Fix It Up!'s workshop look uses less)
    this.pop = 0.5;                    // how much the colour dial boosts each colour
  }

  static mat(x, y, z, o = {}) {
    const m = new THREE.Matrix4();
    m.makeRotationFromEuler(new THREE.Euler(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ'));
    m.setPosition(x, y, z);
    return m;
  }

  add(geo, col, m, o = {}) {
    let g = geo.index ? geo.toNonIndexed() : geo;
    if (o.s) g.scale(o.s[0], o.s[1], o.s[2]);
    const n = g.attributes.position.count;

    // optional stripes, decided per triangle in local space (around the Y axis)
    let stripe = null;
    if (o.stripe) {
      const { cols, n: reps = 4, axis = 'a' } = o.stripe;
      const p = g.attributes.position;
      stripe = new Array(n);
      for (let i = 0; i < n; i += 3) {
        const cx = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3;
        const cy = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3;
        const cz = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3;
        let u = axis === 'a' ? (Math.atan2(cz, cx) / TAU) * reps : (axis === 'x' ? cx : axis === 'y' ? cy : cz) * reps;
        u = ((u % 1) + 1) % 1;
        const c = cols[Math.floor(u * cols.length) % cols.length];
        stripe[i] = stripe[i + 1] = stripe[i + 2] = c;
      }
    }

    g.applyMatrix4(m);
    if (this.xf) g.applyMatrix4(this.xf);
    if (o.flat) g.computeVertexNormals();

    // outline edges for the wireframe placeholder
    if (this.lines && o.edge !== false) {
      let eg;
      if (o.edge) {
        eg = new THREE.EdgesGeometry(o.edge, 40);
        o.edge.dispose();
        if (o.s) eg.scale(o.s[0], o.s[1], o.s[2]);
        eg.applyMatrix4(m);
        if (this.xf) eg.applyMatrix4(this.xf);
      } else eg = new THREE.EdgesGeometry(g, 40);
      if (eg.attributes.position.count) this.lines.push(eg); else eg.dispose();
    }

    // vertical gradient: slightly lifted top, tinted base
    const p = g.attributes.position;
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < n; i++) { const y = p.getY(i); if (y < lo) lo = y; if (y > hi) hi = y; }
    const span = Math.max(hi - lo, 1e-4);
    const gs = o.g ?? this.grad;
    const colors = new Float32Array(n * 3);
    const base = new THREE.Color(), top = new THREE.Color(), bot = new THREE.Color(), c = new THREE.Color();
    let last = null;
    for (let i = 0; i < n; i++) {
      const hex = stripe ? stripe[i] : col;
      if (hex !== last) {
        popColor(base.set(hex), this.pop);
        top.copy(base).lerp(WHITE, gs * 0.45);
        bot.copy(base).lerp(this.tint, gs);
        last = hex;
      }
      c.copy(bot).lerp(top, (p.getY(i) - lo) / span);
      colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.parts.push(g);
    return this;
  }

  // ---- primitives (x,y,z is the centre of the BASE unless noted) ----
  box(w, h, d, x, y, z, col, o = {}) {
    return this.add(new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0), col, G.mat(x, y, z, o), o);
  }
  // rounded box — the workhorse for toy-like parts (o.r = corner radius)
  rbox(w, h, d, x, y, z, col, o = {}) {
    const r = o.r ?? Math.min(w, h, d) * 0.22;
    const k = r * 0.58;
    const edge = new THREE.BoxGeometry(Math.max(w - k, 1e-3), Math.max(h - k, 1e-3), Math.max(d - k, 1e-3)).translate(0, h / 2, 0);
    return this.add(roundedBox(w, h, d, r).translate(0, h / 2, 0), col, G.mat(x, y, z, o), { edge, ...o });
  }
  cyl(rt, rb, h, x, y, z, col, o = {}) {
    const seg = o.seg || 32;
    const g = new THREE.CylinderGeometry(rt, rb, h, seg, 1, !!o.open).translate(0, h / 2, 0);
    if (seg <= 8) { g.rotateY(Math.PI / seg); o = { flat: true, ...o }; }
    return this.add(g, col, G.mat(x, y, z, o), o);
  }
  // cylinder with soft bevelled rims (o.top = top radius, o.b = bevel)
  rcyl(r, h, x, y, z, col, o = {}) {
    const rt = o.top ?? r, b = o.b ?? Math.min(r, rt, h) * 0.3, seg = o.seg || 32;
    const g = new THREE.LatheGeometry(roundedCylProfile(r, rt, h, b), seg);
    const k = b * 0.29;
    const edge = new THREE.CylinderGeometry(rt - k, r - k, Math.max(h - 2 * k, 1e-3), seg).translate(0, h / 2, 0);
    return this.add(g, col, G.mat(x, y, z, o), { edge, ...o });
  }
  cone(r, h, x, y, z, col, o = {}) { return this.cyl(0, r, h, x, y, z, col, o); }
  // sphere: y is the CENTRE
  sph(r, x, y, z, col, o = {}) {
    return this.add(new THREE.SphereGeometry(r, o.seg || 28, 18), col, G.mat(x, y, z, o), o);
  }
  dome(r, x, y, z, col, o = {}) {
    return this.add(new THREE.SphereGeometry(r, o.seg || 28, 12, 0, TAU, 0, Math.PI / 2), col, G.mat(x, y, z, o), o);
  }
  lathe(pts, x, y, z, col, o = {}) {
    const g = new THREE.LatheGeometry(pts.map(([r, yy]) => new THREE.Vector2(r, yy)), o.seg || 36);
    return this.add(g, col, G.mat(x, y, z, o), o);
  }
  // torus arc standing in the XY plane, centred on x,y,z (arc = PI gives an arch); o.from rotates the start
  torus(R, r, x, y, z, col, o = {}) {
    const g = new THREE.TorusGeometry(R, r, 12, 40, o.arc ?? Math.PI);
    if (o.from) g.rotateZ(o.from);
    return this.add(g, col, G.mat(x, y, z, o), o);
  }
  ring(R, r, x, y, z, col, o = {}) { return this.torus(R, r, x, y, z, col, { ...o, arc: TAU }); }
  // flat polygon in XZ extruded upward by h
  slab(pts, h, x, y, z, col, o = {}) {
    const s = new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(a, b)));
    const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false }).rotateX(-Math.PI / 2);
    return this.add(g, col, G.mat(x, y, z, o), { flat: true, ...o });
  }
  // polygon in XY extruded along Z (centred on z); o.bevel softens it
  prism(pts, depth, x, y, z, col, o = {}) {
    const s = new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(a, b)));
    const bv = o.bevel || 0;
    const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(depth - bv * 2, 1e-3), bevelEnabled: bv > 0, bevelSize: bv, bevelThickness: bv, bevelSegments: 3, curveSegments: 16 }).translate(0, 0, -depth / 2 + bv);
    return this.add(g, col, G.mat(x, y, z, o), { flat: !bv, ...o });
  }
  // rod running from point a to point b (round by default; o.box for square, o.d for depth)
  beam(a, b, w, col, o = {}) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
    const dir = B.clone().sub(A), len = dir.length();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    const m = new THREE.Matrix4().compose(A, q, new THREE.Vector3(1, 1, 1));
    if (o.box) return this.add(roundedBox(w, len, o.d || w, Math.min(w, o.d || w) * 0.3).translate(0, len / 2, 0), col, m, { edge: new THREE.BoxGeometry(w, len, o.d || w).translate(0, len / 2, 0), ...o });
    const g = new THREE.CylinderGeometry(w / 2, w / 2, len, o.seg || 14).translate(0, len / 2, 0);
    if (o.caps !== false) {
      this.add(new THREE.SphereGeometry(w / 2, 14, 10), col, new THREE.Matrix4().makeTranslation(A.x, A.y, A.z), { ...o, edge: false });
      this.add(new THREE.SphereGeometry(w / 2, 14, 10), col, new THREE.Matrix4().makeTranslation(B.x, B.y, B.z), { ...o, edge: false });
    }
    return this.add(g, col, m, { ...o, edge: false });
  }
  // smooth tube through points
  tube(pts, r, col, o = {}) {
    const curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), !!o.closed);
    const g = new THREE.TubeGeometry(curve, o.seg || 48, r, o.radial || 12, !!o.closed);
    this.add(g, col, new THREE.Matrix4(), { ...o, edge: false });
    if (o.caps !== false && !o.closed) for (const p of [pts[0], pts[pts.length - 1]]) this.add(new THREE.SphereGeometry(r, 12, 8), col, new THREE.Matrix4().makeTranslation(...p), { ...o, edge: false });
    return this;
  }
  // a toy wheel: soft tyre plus hub, centred on x,y,z with its axle along X (o.ry = PI/2 for Z)
  wheel(r, w, x, y, z, tyre, hub, o = {}) {
    const tg = new THREE.LatheGeometry(roundedCylProfile(r, r, w, w * 0.42), 36).translate(0, -w / 2, 0).rotateZ(Math.PI / 2);
    const eg = new THREE.CylinderGeometry(r * 0.9, r * 0.9, w * 0.8, 36).rotateZ(Math.PI / 2);
    this.add(tg, tyre, G.mat(x, y, z, o), { edge: eg, ...o, g: 0.08 });
    const hg = new THREE.LatheGeometry(roundedCylProfile(r * 0.52, r * 0.52, w * 1.08, w * 0.2), 28).translate(0, -w * 0.54, 0).rotateZ(Math.PI / 2);
    this.add(hg, hub, G.mat(x, y, z, o), { ...o, edge: false, g: 0.08 });
    if (o.cap !== false) {
      const cg = new THREE.SphereGeometry(r * 0.2, 16, 10).scale(0.6, 1, 1);
      for (const sx of [1, -1]) this.add(cg.clone().translate(sx * w * 0.56, 0, 0), o.capCol ?? tyre, G.mat(x, y, z, o), { ...o, edge: false, g: 0 });
    }
    return this;
  }

  done() {
    let total = 0;
    for (const g of this.parts) total += g.attributes.position.count;
    const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), col = new Float32Array(total * 3);
    let off = 0;
    for (const g of this.parts) {
      pos.set(g.attributes.position.array, off);
      nor.set(g.attributes.normal.array, off);
      col.set(g.attributes.color.array, off);
      off += g.attributes.position.count * 3;
      g.dispose();
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    out.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.parts = [];
    return out;
  }

  doneLines() {
    if (!this.lines || !this.lines.length) return null;
    let total = 0;
    for (const g of this.lines) total += g.attributes.position.count;
    const pos = new Float32Array(total * 3);
    let off = 0;
    for (const g of this.lines) { pos.set(g.attributes.position.array, off); off += g.attributes.position.count * 3; g.dispose(); }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.lines = [];
    return out;
  }
}

// A level's build script talks to a Plan: the pre-assembled core, then the missing parts.
//   P.core(g => ...)                       what is already built when the level opens
//   P.part('kind', g => ..., { tol, name }) one missing part; parts sharing a kind are interchangeable
//   P.step()                               optional: later parts only appear once earlier ones are in
// Each part's target position and rotation are baked into its geometry, so it snaps exactly
// where it was modelled. `tol` scales the snap radius (bigger for small parts).
export class Plan {
  constructor(tint, lines = false) { this.tint = tint; this.lines = lines; this.coreG = this._g(); this.steps = [[]]; }
  _g() { const g = new G(this.tint); if (this.lines) g.lines = []; return g; }
  core(fn) { fn(this.coreG); }
  step() { if (this.steps[this.steps.length - 1].length) this.steps.push([]); }
  part(a, b, c) {
    const kind = typeof a === 'string' ? a : null;
    const fn = kind ? b : a;
    const opts = (kind ? c : b) || {};
    const g = this._g();
    fn(g);
    this.steps[this.steps.length - 1].push({ kind, name: opts.name || kind || 'part', tol: opts.tol ?? 1, warmHighlight: opts.warmHighlight, geo: g.done(), lines: g.doneLines() });
  }
}

export { TAU };

// a soft round spot computed pixel by pixel. (Canvas gradients are dithered with coloured noise in
// Safari, which shows up as rainbow speckles once the texture is stretched over a glow or shadow.)
export function softDot(rgb = [255, 255, 255], falloff = d => (1 - d) * (1 - d), size = 64) {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const d = Math.min(1, Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2) / (size / 2)), i = (y * size + x) * 4;
    data[i] = rgb[0]; data[i + 1] = rgb[1]; data[i + 2] = rgb[2]; data[i + 3] = Math.round(255 * Math.max(0, Math.min(1, falloff(d))));
  }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}
