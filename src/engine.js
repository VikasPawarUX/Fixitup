// Fix It Up! engine: the workshop scene (warm side daylight, soft fill, a small reflection environment,
// soft shadows), the shared material set, an elevated workbench camera that frames what each step needs,
// tweens, picking, and the repair feedback: a crisp white outline on the part to use, translucent placement
// silhouettes, snap ripples and wires. Geometry comes from the Build It Up! kit.
import { THREE, G, softDot } from './kit.js';
import { makeMaterials } from './materials.js';
import { Outline } from './outline.js';
import { perf } from './perf.js';
const TOP_LAYER = 4;    // the part in hand, drawn again on top of everything

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const ease = {
  lin: t => t,
  out: t => 1 - (1 - t) ** 3,
  in: t => t * t * t,
  inOut: t => t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2,
  back: t => { const c = 1.7; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; },
};
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const UP = V(0, 1, 0);
const WIRE_SEGMENTS = 24, WIRE_SIDES = 7;
const WIRE_RING = Array.from({ length: WIRE_SIDES + 1 }, (_, i) => {
  const angle = i / WIRE_SIDES * Math.PI * 2;
  return [-Math.cos(angle), Math.sin(angle)];
});

function updateWireTube(geometry, curve, radius) {
  const { position, normal } = geometry.attributes;
  const frames = curve.computeFrenetFrames(WIRE_SEGMENTS, false);
  const center = V(), radial = V();
  let vertex = 0;
  for (let i = 0; i <= WIRE_SEGMENTS; i++) {
    curve.getPointAt(i / WIRE_SEGMENTS, center);
    const n = frames.normals[i], b = frames.binormals[i];
    for (const [cos, sin] of WIRE_RING) {
      radial.set(cos * n.x + sin * b.x, cos * n.y + sin * b.y, cos * n.z + sin * b.z).normalize();
      normal.setXYZ(vertex, radial.x, radial.y, radial.z);
      position.setXYZ(vertex++, center.x + radius * radial.x, center.y + radius * radial.y, center.z + radius * radial.z);
    }
  }
  position.needsUpdate = normal.needsUpdate = true;
  if (geometry.boundingBox) geometry.computeBoundingBox();
  if (geometry.boundingSphere) geometry.computeBoundingSphere();
}

// Build It Up!'s placeholder: a faint fill that brightens toward the silhouette, like frosted glass
function ghostMaterial(color, base, rim) {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, uBase: { value: base }, uRim: { value: rim }, uFade: { value: 1 } },
    vertexShader: `varying vec3 vN; varying vec3 vV;
      void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 uColor; uniform float uBase; uniform float uRim; uniform float uFade; varying vec3 vN; varying vec3 vV;
      void main() { float f = 1.0 - abs(dot(normalize(vN), normalize(vV))); gl_FragColor = vec4(uColor, (uBase + uRim * f * f) * uFade); }`,
    transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8,
  });
}
// a shape's outermost points along 13 directions (both ways): a light stand-in for its outline, kept per geometry
const DIRS = [[1,0,0],[0,1,0],[0,0,1],[1,1,0],[1,-1,0],[1,0,1],[1,0,-1],[0,1,1],[0,1,-1],[1,1,1],[1,1,-1],[1,-1,1],[1,-1,-1]];
const hulls = new WeakMap();
function hull(g) {
  const pos = g.attributes.position, had = hulls.get(g);
  if (had && had.v === pos.version) return had.pts;
  const lo = DIRS.map(() => [Infinity, 0]), hi = DIRS.map(() => [-Infinity, 0]);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    for (let d = 0; d < DIRS.length; d++) { const [a, b, c] = DIRS[d], t = a * x + b * y + c * z; if (t < lo[d][0]) lo[d] = [t, i]; if (t > hi[d][0]) hi[d] = [t, i]; }
  }
  const ids = [...new Set([...lo, ...hi].map(e => e[1]))];
  const pts = ids.map(i => new THREE.Vector3(pos.getX(i), pos.getY(i), pos.getZ(i)));
  hulls.set(g, { v: pos.version, pts });
  return pts;
}

export class Engine {
  constructor(canvas) {
    this.canvas = canvas;
    this.mobile = matchMedia('(pointer: coarse)').matches;
    this.r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, stencil: true, powerPreference: 'high-performance' });
    this._quality();
    this.r.setPixelRatio(this._dpr());
    this.r.setClearColor(0x000000, 0);
    this.r.shadowMap.enabled = true;
    this.r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.r.shadowMap.autoUpdate = false;       // the shadows are only worked out again when something has moved (_shadows)
    // gentle filmic curve that keeps colours rich; a touch over 1 for a bright, inviting room
    this.r.toneMapping = THREE.NeutralToneMapping;
    this.r.toneMappingExposure = 1.08;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x2a1a12);   // the dim room beyond the table
    this.cam = new THREE.PerspectiveCamera(30, 1, 1, 500);
    // warm daylight from the upper left, a cool soft fill from the right, and sky/wood bounce
    this.hemi = new THREE.HemisphereLight(0xfff1de, 0x6b4128, 0.55);
    this.sun = new THREE.DirectionalLight(0xffe2b8, 2.7);
    this.fill = new THREE.DirectionalLight(0xcfe2ff, 0.35);
    this.fill.position.set(8, 6, 4);
    this.sun.castShadow = true;
    const sm = this._shadowSize();
    this.sun.shadow.mapSize.set(sm, sm);
    this.sun.shadow.bias = -0.0003; this.sun.shadow.normalBias = 0.025;
    this.scene.add(this.hemi, this.sun, this.sun.target, this.fill);
    this._environment();

    // the shared materials (plastic, gloss, rubber, metal, pcb, glass); `mat` is the default plastic
    this.M = makeMaterials();
    this.mat = this.M.plastic;
    this._litMats = new Map();             // highlighted parts keep full brightness while the rest dims
    // placement silhouettes: clean translucent white, brighter and swelling once the part will snap
    this.ghostMatch = ghostMaterial(0xffffff, 0.2, 0.55);
    this.ghostReady = ghostMaterial(0xffffff, 0.46, 0.5);
    this.ghostReady.depthTest = false;
    this.lineDim = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, depthWrite: false });
    this.lineReady = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 1, depthWrite: false, depthTest: false });
    this.highlights = new Set();
    this.outline = new Outline(this);      // the screen-space outline around highlighted parts
    this.updaters = new Set();
    this.tweens = [];
    this.time = 0;

    // soft contact shadow texture (strong under the object, fading out)
    this._blobTex = softDot([0, 0, 0], d => Math.pow(1 - d, 1.8));

    // camera: looks at `aim` from az/pol; `ppu` = screen pixels per world unit at the aim point
    this.view = { aim: V(), ppu: 120, az: 0.45, pol: 0.85 };
    this.goal = { aim: V(), ppu: 120, az: 0.45, pol: 0.85 };
    this.focus = null; this.focusOpts = {};
    this.pad = { top: 0, bottom: 0, left: 0, right: 0 };
    this.frozen = false;          // while the player drags, the camera holds still
    this._pts = Array.from({ length: 8 }, () => V());
    this._box = new THREE.Box3(); this._tmpBox = new THREE.Box3();
    this.celebrateTarget = null;

    this.ray = new THREE.Raycaster();
    this.handler = null;
    this.pointerId = null;
    this._bind();
    this.resize();
    addEventListener('resize', () => this.resize());
    this._last = performance.now();
    document.addEventListener('visibilitychange', () => { this._last = performance.now(); });
    const loop = now => {
      requestAnimationFrame(loop);
      const raw = Math.max(0, (now - this._last) / 1000);
      this._last = now;
      // judged on the real frame time, before the cap; and before drawing, since a step in quality resizes the
      // canvas, which wipes it: done after the frame was drawn, a blank frame (the page behind) would show
      this._watch(raw);
      const t0 = performance.now();
      this._frame(Math.min(0.1, raw));
      perf.frame(performance.now() - t0, t0);         // a long one (a shader compiling, a texture uploading) is noted
      this._drawn = true;
    };
    requestAnimationFrame(loop);
  }

  // a tiny warm room baked into a reflection map: gives metal and glass something to reflect
  _environment() {
    const room = new THREE.Scene();
    const box = new THREE.Mesh(new THREE.BoxGeometry(20, 10, 20), new THREE.MeshBasicMaterial({ color: 0x6e5340, side: THREE.BackSide }));
    room.add(box);
    const panel = (w, h, col, x, y, z, ry, rx = 0) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide })); m.position.set(x, y, z); m.rotation.set(rx, ry, 0); room.add(m); };
    panel(8, 4, 0xfff0d8, -9.8, 2, 0, Math.PI / 2);          // the window the daylight comes through
    panel(10, 6, 0xd8c8b4, 0, 4.9, 0, 0, Math.PI / 2);        // pale ceiling
    panel(4, 2, 0xcfe2ff, 9.8, 1.5, 2, -Math.PI / 2);          // cool bounce on the right
    const pm = new THREE.PMREMGenerator(this.r);
    this.scene.environment = pm.fromScene(room, 0.04).texture;
    this.scene.environmentIntensity = 0.55;
    pm.dispose();
  }


  // a soft round contact shadow under an object (a child of it, resting on the surface)
  contactShadow(o, w, d, opacity = 0.42) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: this._blobTex, color: 0x1f2d5a, transparent: true, opacity, depthWrite: false }));
    m.position.y = 0.003; m.renderOrder = -1;
    m.userData.noBounds = true; m.userData.fx = true; m.raycast = () => {};
    o.add(m);
    return m;
  }

  // one part made of kit primitives in one material ('plastic', 'gloss', 'rubber', 'metal', 'pcb')
  mesh(fn, tint = 0x6a7ab8, lines = false, kind = 'plastic') {
    const g = new G(tint);
    g.grad = 0.03; g.pop = 0.22;          // manufactured, not toy-like: almost no gradient, gentle colour lift
    if (lines) g.lines = [];
    fn(g);
    const m = new THREE.Mesh(g.done(), this.M[kind] ?? this.mat);
    m.userData.solid = true;
    m.castShadow = true; m.receiveShadow = true;
    if (lines) m.userData.lines = g.doneLines();
    return m;
  }

  // ---------- sizing / camera ----------
  resize() {
    const w = innerWidth, h = innerHeight;
    this.w = w; this.h = h;
    this.portrait = h > w * 1.05;
    this.r.setPixelRatio(this._dpr());
    this.r.setSize(w, h, false);
    this.onResize?.();
    this._goalFromFocus();
    this.snapCamera();
    // resizing wiped the canvas: draw again at once rather than show the page behind it until the next frame
    // (a host page such as Poki's sizes the game's frame a few times while it loads)
    if (this._drawn) this._frame(0);
  }

  setPad(p) { Object.assign(this.pad, p); }

  // frame these objects (or a Box3) from az/pol; eases there. opts: az, pol, margin, maxPpu, minSize, sym (point kept centred), snap
  setFocus(targets, opts = {}) {
    this.focus = targets; this.focusOpts = opts;
    if (opts.az !== undefined) this.goal.az = opts.az;
    if (opts.pol !== undefined) this.goal.pol = opts.pol;
    this._goalFromFocus();
    if (opts.snap) this.snapCamera();
  }
  // the camera has (all but) reached its framing: within a few pixels and a hair of a turn of where it is heading
  camSettled(px = 4) {
    const v = this.view, g = this.goal;
    return Math.abs(Math.log(v.ppu / g.ppu)) < 0.015 && v.aim.distanceTo(g.aim) * v.ppu < px && Math.abs(v.az - g.az) < 0.01 && Math.abs(v.pol - g.pol) < 0.01;
  }
  snapCamera() { const v = this.view, g = this.goal; v.aim.copy(g.aim); v.ppu = g.ppu; v.az = g.az; v.pol = g.pol; this._placeCam(); }

  bounds(targets, box = this._box) {
    box.makeEmpty();
    if (!targets) return box;
    if (targets.isBox3) return box.copy(targets);
    for (const o of targets) {
      if (!o) continue;
      if (o.isVector3) { box.expandByPoint(o); continue; }
      if (o.userData.frameBox) { box.union(o.userData.frameBox); continue; }
      o.updateWorldMatrix(true, true);
      o.traverse(c => {
        if (!c.isMesh || c.userData.fx || !c.visible) return;
        let p = c; while (p) { if (p.userData.noBounds || p.visible === false) return; p = p.parent; }
        c.geometry.boundingBox || c.geometry.computeBoundingBox();
        box.union(this._tmpBox.copy(c.geometry.boundingBox).applyMatrix4(c.matrixWorld));
      });
    }
    return box;
  }

  _axes(az, pol) {
    const sp = Math.sin(pol);
    const back = V(sp * Math.sin(az), Math.cos(pol), sp * Math.cos(az));
    const r = V().crossVectors(UP, back).normalize(), u = V().crossVectors(back, r);
    return { back, r, u };
  }

  _goalFromFocus() {
    if (!this.focus || !this.w) return;
    const o = this.focusOpts, as = this.outline.assist;
    if (Array.isArray(this.focus) && this.focus.length && this.focus.every(p => p?.isVector3)) {
      // World-space points can be edited in place by shelf navigation. Check their coordinates along with the lens and padding.
      const { top, bottom, left, right } = this.pad;
      const inputs = [this.w, this.h, top, bottom, left, right, this.cam.fov, this.goal.az, this.goal.pol,
        as.az, as.pol, o.margin, o.maxPpu, o.minSize, o.persp, o.sym?.x, o.sym?.y, o.sym?.z];
      const cached = this._fixedFit;
      if (cached && inputs.every((value, i) => value === cached.inputs[i]) &&
        cached.points.length === this.focus.length && this.focus.every((point, i) => point.equals(cached.points[i]))) return;
      this._fixedFit = { inputs, points: this.focus.map(point => point.clone()) };
    } else {
      this._fixedFit = null;
    }
    const box = this.bounds(this.focus);
    if (box.isEmpty()) return;
    if (o.minSize) { const s = box.getSize(V()); box.expandByVector(V(Math.max(0, o.minSize - s.x) / 2, 0, Math.max(0, o.minSize - s.z) / 2)); }
    let i = 0; for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) this._pts[i++].set(x, y, z);
    const { r, u } = this._axes(this.goal.az + as.az, Math.max(0.05, this.goal.pol + as.pol));
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const p of this._pts) { const x = p.dot(r), y = p.dot(u); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    // keep a point (the object) at the horizontal centre of the screen
    if (o.sym) { const sx = o.sym.dot(r), m = Math.max(sx - x0, x1 - sx); x0 = sx - m; x1 = sx + m; }
    const { top, bottom, left, right } = this.pad;
    const freeW = Math.max(this.w - left - right, 120), freeH = Math.max(this.h - top - bottom, 120);
    const margin = o.margin ?? 1.1;
    const ppu = Math.min(o.maxPpu ?? 1e9, Math.min(freeW / Math.max(x1 - x0, 0.3), freeH / Math.max(y1 - y0, 0.3)) / margin);
    const cx = (x0 + x1) / 2 + (right - left) / 2 / ppu, cy = (y0 + y1) / 2 + (top - bottom) / 2 / ppu;
    this.goal.aim.set(0, 0, 0).addScaledVector(r, cx).addScaledVector(u, cy);
    this.goal.ppu = ppu;
    if (o.persp) this._fitPersp(freeW, freeH, margin);
    else this._fitGuard();
  }

  // Desktop keeps its flat fit (the framing it has always had), but through the lens the parts nearest it (the
  // bottom of the screen) look a little bigger than the flat fit allows for, and on some window shapes they spilled
  // past the edge. Check what the lens really shows and, only if something reaches past the edge less a little
  // breathing room, ease the zoom out just enough, about the same aim: nothing moves when everything already fits.
  _fitGuard() {
    const g = this.goal, c = (this._fitCam ??= new THREE.PerspectiveCamera(this.cam.fov, 1, 0.01, 1000));
    const { back } = this._axes(g.az, g.pol), { top, bottom, left, right } = this.pad, p = V();
    const room = Math.max(6, Math.min(this.w, this.h) * 0.012);   // on top of the screen's own padding (pad)
    // the parts' real outline: each mesh's outermost points (worked out once per shape), not boxes, whose corners
    // stand well clear of anything round. A tool keeps its resting spot (frameBox), so carrying it moves nothing
    const X0 = left + room, X1 = this.w - right - room, Y0 = top + room, Y1 = this.h - bottom - room;
    const pts = this._guardPts ??= [], n = this._outline(pts);
    for (let it = 0; it < 4; it++) {
      const hh = this.h / 2 / g.ppu, D = hh / Math.tan(THREE.MathUtils.degToRad(this.cam.fov / 2));
      c.fov = this.cam.fov; c.aspect = this.w / this.h; c.position.copy(g.aim).addScaledVector(back, D); c.up.set(0, 1, 0); c.lookAt(g.aim);
      c.near = D * 0.2; c.far = D * 4; c.updateProjectionMatrix(); c.updateMatrixWorld();
      // how far past each edge the points reach, as a share of the way out from the screen's centre
      const cx = this.w / 2, cy = this.h / 2; let k = 1;
      for (let i = 0; i < n; i++) {
        p.copy(pts[i]).project(c); const sx = (p.x + 1) / 2 * this.w, sy = (1 - p.y) / 2 * this.h;
        if (sx > X1) k = Math.min(k, (X1 - cx) / (sx - cx)); if (sx < X0) k = Math.min(k, (cx - X0) / (cx - sx));
        if (sy > Y1) k = Math.min(k, (Y1 - cy) / (sy - cy)); if (sy < Y0) k = Math.min(k, (cy - Y0) / (cy - sy));
      }
      if (k >= 0.999) return;
      g.ppu *= Math.max(0.8, k);
    }
  }

  // the focused parts' real outline: each mesh's outermost points (worked out once per shape), not boxes, whose
  // corners stand well clear of anything round or anything low beside something tall. A tool keeps its resting spot
  // (frameBox), so carrying it moves nothing. Fills `pts` and returns how many it wrote
  _outline(pts) {
    const bx = (this._guardBox ??= new THREE.Box3()), off = (this._guardOff ??= V()), p = (this._guardP ??= V()); let n = 0;
    const add = v => (pts[n++] ??= V()).copy(v);
    for (const o of this.focus) {
      if (!o) continue;
      if (o.isVector3) { add(o); continue; }
      off.set(0, 0, 0);
      if (o.userData.frameBox) { const fb = o.userData.frameBox; o.userData.frameBox = null; this.bounds([o], bx); o.userData.frameBox = fb; if (bx.isEmpty()) continue; fb.getCenter(off).sub(bx.getCenter(p)); }
      o.updateWorldMatrix(true, true);
      o.traverse(m => {
        if (!m.isMesh || m.userData.fx || !m.visible || !m.geometry?.attributes.position) return;
        for (let q = m; q; q = q.parent) if (q.userData.noBounds || q.visible === false) return;
        for (const h of hull(m.geometry)) { add(h); pts[n - 1].applyMatrix4(m.matrixWorld).add(off); }
      });
    }
    return n;
  }

  // the fit above is flat; through the lens, things far away look smaller than things close by. Refine the zoom and
  // aim so the points' real on-screen extent fills the free area (a few steps settle it)
  _fitPersp(freeW, freeH, margin) {
    const g = this.goal, c = (this._fitCam ??= new THREE.PerspectiveCamera(this.cam.fov, 1, 0.01, 1000));
    const { r, u, back } = this._axes(g.az, g.pol), { top, bottom, left, right } = this.pad, p = V();
    // what the lens really has to show: the parts' outline (box corners left empty space on a phone's narrow screen
    // wherever something tall stood beside tools lying flat), or the box when there is no outline to go by
    let pts = (this._perspPts ??= []), n = this._outline(pts);
    if (!n) { pts = this._pts; n = pts.length; }
    for (let it = 0; it < 4; it++) {
      const hh = this.h / 2 / g.ppu, D = hh / Math.tan(THREE.MathUtils.degToRad(this.cam.fov / 2));
      c.fov = this.cam.fov; c.aspect = this.w / this.h; c.position.copy(g.aim).addScaledVector(back, D); c.up.set(0, 1, 0); c.lookAt(g.aim);
      c.near = D * 0.2; c.far = D * 4; c.updateProjectionMatrix(); c.updateMatrixWorld();
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (let i = 0; i < n; i++) { p.copy(pts[i]).project(c); const sx = (p.x + 1) / 2 * this.w, sy = (1 - p.y) / 2 * this.h; x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy); }
      // with a point to keep centred (`sym`, the object on the mat), the extent is measured either side of it, so the
      // object stays in the middle of the screen even when the tools beside it reach further out on one side
      let mx = (x0 + x1) / 2;
      if (this.focusOpts.sym) { p.copy(this.focusOpts.sym).project(c); mx = (p.x + 1) / 2 * this.w; const hw = Math.max(mx - x0, x1 - mx); x0 = mx - hw; x1 = mx + hw; }
      const k = Math.min(freeW / Math.max(x1 - x0, 1), freeH / Math.max(y1 - y0, 1)) / margin;
      // move the aim so the extent's centre lands on the free area's centre, then zoom about it
      const dx = (left + freeW / 2) - mx, dy = (top + freeH / 2) - (y0 + y1) / 2;
      g.aim.addScaledVector(r, -dx / g.ppu).addScaledVector(u, dy / g.ppu);
      g.ppu *= k;
      if (Math.abs(k - 1) < 0.002 && Math.abs(dx) + Math.abs(dy) < 1) break;
    }
  }

  _placeCam() {
    const { aim, ppu, az, pol } = this.view, as = this.outline?.assist ?? { az: 0, pol: 0 };
    const { back } = this._axes(az + as.az, Math.max(0.05, pol + as.pol));
    const hw = this.w / 2 / ppu, hh = this.h / 2 / ppu;
    // distance at which the 24° lens shows `hh` above and below the aim point
    const D = hh / Math.tan(THREE.MathUtils.degToRad(this.cam.fov / 2));
    this.cam.position.copy(aim).addScaledVector(back, D);
    this.cam.up.set(0, 1, 0);
    this.cam.lookAt(aim);
    this.cam.aspect = this.w / this.h; this.cam.near = D * 0.2; this.cam.far = D * 4;
    this.cam.updateProjectionMatrix();
    this.cam.updateMatrixWorld();
    // Build It Up!'s key light direction; the shadow camera covers what is on screen
    const ground = aim.clone().addScaledVector(back, -aim.dot(UP) / Math.max(back.y, 0.2));
    this.sun.position.copy(ground).add(V(-0.62, 1.0, -0.42).normalize().multiplyScalar(30));
    this.sun.target.position.copy(ground);
    const s = clamp(Math.max(hw, hh) * 1.2, 3, 26), sc = this.sun.shadow.camera;
    if (Math.abs(sc.right - s) > 0.05) { sc.left = -s; sc.right = s; sc.top = s; sc.bottom = -s; sc.near = 5; sc.far = 60; sc.updateProjectionMatrix(); }
  }

  // ---------- picking ----------
  toScreen(v, out = { x: 0, y: 0 }) {
    const p = this._sp ??= V();
    p.copy(v).project(this.cam);
    out.x = (p.x + 1) / 2 * this.w; out.y = (1 - p.y) / 2 * this.h;
    return out;
  }
  screenPoint(v, out) { return this.toScreen(v, out); }
  objectBounds(box) { return this.bounds(this.celebrateTarget ? [this.celebrateTarget] : null, box); }
  _ndc(px, py) { return new THREE.Vector2(px / this.w * 2 - 1, -(py / this.h) * 2 + 1); }
  groundAt(px, py, y = 0, out = V()) {
    this.ray.setFromCamera(this._ndc(px, py), this.cam);
    return this.ray.ray.intersectPlane(new THREE.Plane(UP, -y), out) || out.copy(this.view.aim);
  }

  // the object under the pointer: a direct ray hit first, then the nearest within a finger's reach
  pick(px, py, objs, reach = this.mobile ? 46 : 32) {
    if (!objs.length) return null;
    this.ray.setFromCamera(this._ndc(px, py), this.cam);
    let best = null, bestD = Infinity;
    for (const o of objs) {
      const hits = this.ray.intersectObject(o, true).filter(h => !h.object.userData.fx && h.object.isMesh);
      if (hits.length && hits[0].distance < bestD) { bestD = hits[0].distance; best = o; }
    }
    if (best) return best;
    let bestS = Infinity;
    const box = new THREE.Box3(), c = V(), s = { x: 0, y: 0 }, e = { x: 0, y: 0 };
    for (const o of objs) {
      this.bounds([o], box); if (box.isEmpty()) continue;
      box.getCenter(c); this.toScreen(c, s);
      this.toScreen(V(box.max.x, c.y, c.z), e);
      const rad = Math.max(reach, Math.hypot(e.x - s.x, e.y - s.y) * 1.1);
      const d = Math.hypot(px - s.x, py - s.y) / rad;
      if (d < 1 && d < bestS) { bestS = d; best = o; }
    }
    return best;
  }

  _bind() {
    const cv = this.canvas;
    const pos = e => ({ x: e.clientX, y: e.clientY, touch: e.pointerType !== 'mouse' });
    cv.addEventListener('pointerdown', e => {
      // one finger drives the game at a time; another finger landing meanwhile (often a thumb resting on the screen's
      // edge while holding the phone) is offered to the step as an extra tap, so a button still answers to it
      if (this.pointerId !== null) { if (e.pointerType !== 'mouse') this.handler?.extra?.(pos(e)); return; }
      this.pointerId = e.pointerId;
      this.outline.poke();
      try { cv.setPointerCapture(e.pointerId); } catch (_) {}
      this.handler?.down?.(pos(e));
    });
    cv.addEventListener('pointermove', e => { if (e.pointerId === this.pointerId) this.handler?.move?.(pos(e)); });
    const end = e => { if (e.pointerId !== this.pointerId) return; this.pointerId = null; this.handler?.up?.(pos(e)); };
    // listen on the window too, so a release outside the canvas (or a lost capture) always ends the drag
    addEventListener('pointerup', end);
    addEventListener('pointercancel', end);
    cv.addEventListener('lostpointercapture', end);
    addEventListener('pointermove', e => { if (e.pointerId === this.pointerId && e.target !== cv) this.handler?.move?.(pos(e)); });
    cv.addEventListener('contextmenu', e => e.preventDefault());
  }

  // ---------- tweens ----------
  tween(dur, fn, ez = ease.lin) {
    return new Promise(res => {
      if (dur <= 0) { fn(1); res(); return; }
      this.tweens.push({ t: 0, dur, fn, ez, res });
    });
  }
  wait(s) { return this.tween(s, () => {}); }
  killTweens() { this.tweens.length = 0; }

  move(o, { pos, quat, rot, scale, dur = 0.45, arc = 0, ez = ease.inOut } = {}) {
    const p0 = o.position.clone(), q0 = o.quaternion.clone(), s0 = o.scale.x;
    const p1 = pos ? (pos.isVector3 ? pos.clone() : V(...pos)) : p0.clone();
    const q1 = quat ? quat.clone() : rot ? new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)) : q0.clone();
    const s1 = scale ?? s0;
    return this.tween(dur, t => {
      const k = ez(t);
      o.position.lerpVectors(p0, p1, k);
      if (arc) o.position.y += Math.sin(Math.PI * k) * arc;
      o.quaternion.slerpQuaternions(q0, q1, k);
      o.scale.setScalar(s0 + (s1 - s0) * k);
    });
  }

  squash(o, amt = 0.1) {
    const s = o.scale.x;
    return this.tween(0.3, t => { const k = Math.sin(t * Math.PI) * (1 - t); o.scale.set(s * (1 + amt * 0.8 * k), s * (1 - amt * k), s * (1 + amt * 0.8 * k)); }).then(() => o.scale.setScalar(s));
  }

  // ---------- focus dimming: everything not highlighted drops to 90% ----------
  // close-up steps quietly step back everything but the highlighted part: a slight fade towards the
  // background tone (kept opaque, so nothing turns see-through)
  setDim(on) {
    if (!!this.dimmed === !!on) return;
    this.dimmed = !!on;
    const from = this.mat.color.r, to = on ? 0.9 : 1;
    this.tween(0.25, t => { const v = from + (to - from) * t; for (const m of this.M.solid) m.color.setRGB(v, v, v); });
  }

  // ---------- highlight: a crisp bright white outline, colours untouched ----------
  glow(o, on = true) {
    if (!o) return;
    if (on && o.userData.hi) return;
    if (!on) {
      const hi = o.userData.hi; if (!hi) return;
      o.userData.hi = null; this.highlights.delete(o);
      const shells = hi.shells;
      for (const [m, mat] of hi.mats) m.material = mat;
      for (const s of shells) s.parent?.remove(s);
      return;
    }
    const shells = [], mats = [];       // shells: each solid mesh's white twin on the outline's mask layer
    o.traverse(c => {
      if (!c.isMesh || c.userData.fx || c.userData.noGlow || !c.userData.solid) return;
      shells.push(this.outline.add(c));
      mats.push([c, c.material]); c.material = this._lit(c.material);
    });
    o.userData.hi = { shells, mats, born: this.time };
    this.highlights.add(o);
  }
  _lit(m) {
    let l = this._litMats.get(m);
    if (!l) { l = m.clone(); l.onBeforeCompile = m.onBeforeCompile; l.customProgramCacheKey = m.customProgramCacheKey; if (this.M.solid.has(m)) l.color.setRGB(1, 1, 1); this._litMats.set(m, l); }
    return l;
  }
  unglowAll() { for (const o of [...this.highlights]) this.glow(o, false); }
  // a shine: one soft warm band of light sweeping across the object (a repair just finished). It rides the
  // outline's mask, so it falls only on the object's own visible pixels and needs no new shader
  async shine(o, dur = 0.75) {
    if (!o || this.outline.sheen) return;
    const lit = !o.userData.hi;
    if (lit) this.glow(o, true);
    const sh = this.outline.sheen = { o, at: -0.3 };
    await this.tween(dur, t => { sh.at = -0.3 + 1.6 * t; });
    if (this.outline.sheen === sh) this.outline.sheen = null;
    if (lit) this.glow(o, false);
  }

  // ---------- ghost: a clean translucent silhouette of the part (with its edges), only while it is held ----------
  ghost(src, parent, { pos, quat } = {}) {
    const grp = new THREE.Group();
    grp.userData.fx = true; grp.userData.noBounds = true;
    const parts = [];
    if (src.isObject3D) {
      src.updateMatrixWorld(true);
      const inv = src.matrixWorld.clone().invert();
      src.traverse(c => { if (c.isMesh && !c.userData.fx && c.userData.solid && c.visible) parts.push([c.geometry, inv.clone().multiply(c.matrixWorld), c.userData.lines]); });
    } else parts.push([src, new THREE.Matrix4()]);
    // its own copies of the shared looks, so it can fade in and out on its own
    const match = this.ghostMatch.clone(), ready = this.ghostReady.clone(), line = this.lineDim.clone(), lineR = this.lineReady.clone();
    const meshes = [], lines = [];
    for (const [geo, mx, edges] of parts) {
      const m = new THREE.Mesh(geo, match);
      m.matrixAutoUpdate = false; m.matrix.copy(mx); m.renderOrder = 2; m.userData.fx = true; m.raycast = () => {};
      grp.add(m); meshes.push(m);
      if (edges) {
        const l = new THREE.LineSegments(edges, line);
        l.matrixAutoUpdate = false; l.matrix.copy(mx); l.renderOrder = 3; l.userData.fx = true; l.raycast = () => {};
        grp.add(l); lines.push(l);
      }
    }
    if (pos) grp.position.copy(pos);
    if (quat) grp.quaternion.copy(quat);
    parent.add(grp);
    let k = 0, hot = false, alive = true, sc = 1;
    const up = dt => {
      k = clamp(k + (alive ? dt : -dt) / 0.18, 0, 1);
      const pulse = 0.5 + 0.5 * Math.sin(this.time * 5);
      match.uniforms.uBase.value = 0.28 + 0.1 * pulse; ready.uniforms.uBase.value = 0.62 + 0.14 * pulse;
      match.uniforms.uFade.value = ready.uniforms.uFade.value = k;
      line.opacity = 0.72 * k; lineR.opacity = k;
      for (const m of meshes) m.material = hot ? ready : match;
      for (const l of lines) l.material = hot ? lineR : line;
      // the spot the part will snap into swells gently so it can't be missed
      sc += ((hot ? 1.13 + 0.04 * pulse : 1) - sc) * Math.min(1, dt * 14);
      grp.scale.setScalar(sc);
      if (!alive && k <= 0) { this.updaters.delete(up); grp.parent?.remove(grp); for (const m of [match, ready, line, lineR]) m.dispose(); }
    };
    this.updaters.add(up);
    grp.setHot = h => { hot = h; };
    grp.remove = () => { alive = false; };
    return grp;
  }

  // movement guides were retired: the silhouette alone shows where a part goes (kept as a no-op for callers)
  guide() { return { remove() {} }; }

  // a small white ring expanding from a join, plus a soft flash and a few sparkles
  ripple(pos, r = 0.3, sparks = 4) {
    this._ringGeo ??= new THREE.RingGeometry(0.9, 1, 48);
    this._flashTex ??= softDot([255, 252, 238], d => (1 - d) ** 2.5, 32);
    const ring = new THREE.Mesh(this._ringGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, depthTest: false }));
    const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: this._flashTex, transparent: true, depthWrite: false, depthTest: false }));
    ring.renderOrder = flash.renderOrder = 24;
    ring.position.copy(pos); flash.position.copy(pos);
    this.scene.add(ring, flash);
    this.tween(0.42, t => {
      ring.quaternion.copy(this.cam.quaternion);
      ring.scale.setScalar(r * (0.6 + 1.2 * Math.sin(Math.PI * t * 0.5)));
      ring.material.opacity = 0.75 * (0.5 + 0.5 * Math.cos(Math.PI * t));
      const f = Math.min(1, t * 4); flash.material.opacity = 0.7 * (1 - f * f); flash.scale.setScalar(r * 1.3);
    }).then(() => { this.scene.remove(ring, flash); ring.material.dispose(); flash.material.dispose(); });
    if (sparks) this.sparks(pos, r, sparks);
  }

  sparks(pos, r = 0.3, n = 4, colors = [0xffffff, 0xffe9a0, 0xc8ecff]) {
    this._sparkGeo ??= new THREE.OctahedronGeometry(1, 0);
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(this._sparkGeo, new THREE.MeshBasicMaterial({ color: colors[i % colors.length], transparent: true, depthWrite: false }));
      m.userData.fx = true;
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.6;
      const v = V(Math.cos(a), 0.9 + Math.random() * 0.6, Math.sin(a)).multiplyScalar(r * 3);
      const s = r * (0.08 + Math.random() * 0.05);
      m.position.copy(pos); m.scale.setScalar(s);
      this.scene.add(m);
      this.tween(0.55, t => {
        m.position.addScaledVector(v, 0.016 * (1 - t));
        m.material.opacity = 1 - t; m.scale.setScalar(s * (1 - 0.6 * t)); m.rotation.y += 0.2;
      }).then(() => { this.scene.remove(m); m.material.dispose(); });
    }
  }

  // a few soft four-pointed stars glinting round an object (a repair just finished), as if light caught its polished
  // edges: they sit just outside its outline as the camera sees it, at its corners and along its sides, and each
  // lights up as the shine's diagonal gleam passes that spot; then one brighter glint at the far corner as the gleam
  // leaves. Each grows, twinkles, shrinks and fades, ivory and pale gold, about 1.4 s in all, always facing the camera
  // and drawn over everything, so they show from any angle. (Unlit, like the halo under the selected object, so
  // nothing new has to be compiled.) onGlint(k, last) is told as each one lights, in order, for a soft chime.
  // Skipped for players who ask their device for reduced motion (the shine still runs).
  twinkle(o, { onGlint } = {}) {
    if (!o || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    this._starTex ??= (() => {
      const c = document.createElement('canvas'); c.width = c.height = 128;
      const x = c.getContext('2d'), m = 64;
      const star = (R, r, rot) => {                                         // pointed, with curved sides
        x.beginPath();
        for (let i = 0; i < 4; i++) {
          const a = rot + i * Math.PI / 2, b = a + Math.PI / 4;
          if (!i) x.moveTo(m + Math.cos(a) * R, m + Math.sin(a) * R);
          x.quadraticCurveTo(m + Math.cos(b) * r, m + Math.sin(b) * r, m + Math.cos(a + Math.PI / 2) * R, m + Math.sin(a + Math.PI / 2) * R);
        }
        x.fill();
      };
      const g = x.createRadialGradient(m, m, 0, m, m, 30); g.addColorStop(0, 'rgba(255,255,255,.5)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.fillRect(0, 0, 128, 128);                          // a faint soft halo
      x.fillStyle = '#fff';
      x.globalAlpha = 0.4; star(30, 2.5, Math.PI / 4);                      // two faint thin diagonal rays
      x.globalAlpha = 1; star(60, 7, 0);                                    // the four slim main points
      const k = x.createRadialGradient(m, m, 0, m, m, 11); k.addColorStop(0, '#fff'); k.addColorStop(0.5, 'rgba(255,255,255,.9)'); k.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = k; x.fillRect(m - 12, m - 12, 24, 24);                  // and a bright little centre
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
    })();
    this._starGeo ??= new THREE.PlaneGeometry(1, 1);
    this._starMats ??= [];                                                  // kept and reused from one finish to the next
    const cam = this.cam, box = this.bounds([o]), c = box.getCenter(V()), size = box.getSize(V());
    const asp = this.w / Math.max(1, this.h);
    // the object's outline on screen: a sample of its own vertices, projected (x scaled by the aspect so a step
    // across is the same length as a step up), skipping what the framing skips (effects, hidden or loose bits)
    const xs = [], ys = [], q = V();
    const meshes = [];
    o.updateWorldMatrix(true, true);
    o.traverse(m => {
      if (!m.isMesh || m.userData.fx || !m.visible || !m.geometry.attributes.position) return;
      let p = m; while (p) { if (p.userData.noBounds || p.visible === false) return; p = p.parent; }
      meshes.push(m);
    });
    const total = meshes.reduce((n, m) => n + m.geometry.attributes.position.count, 0), step = Math.max(1, Math.ceil(total / 4000));
    for (const m of meshes) {
      const pa = m.geometry.attributes.position;
      for (let i = 0; i < pa.count; i += step) { q.fromBufferAttribute(pa, i).applyMatrix4(m.matrixWorld).project(cam); xs.push(q.x * asp); ys.push(q.y); }
    }
    // the shine's own box (it measures the bounding box), so each star can light as the gleam reaches it
    let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
    for (let i = 0; i < 8; i++) {
      q.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).project(cam);
      bx0 = Math.min(bx0, q.x * asp); bx1 = Math.max(bx1, q.x * asp); by0 = Math.min(by0, q.y); by1 = Math.max(by1, q.y);
    }
    if (!xs.length) { xs.push(bx0, bx1); ys.push(by0, by1); }
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < xs.length; i++) { x0 = Math.min(x0, xs[i]); x1 = Math.max(x1, xs[i]); y0 = Math.min(y0, ys[i]); y1 = Math.max(y1, ys[i]); }
    const w = Math.max(1e-4, x1 - x0), h = Math.max(1e-4, y1 - y0), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const zc = q.copy(c).project(cam).z;
    // how far a world unit reaches on screen at the object's depth (to keep each star just clear of the edge)
    const per = (q.copy(V(1, 0, 0).applyQuaternion(cam.quaternion)).add(c).project(cam).x - V().copy(c).project(cam).x) * asp;
    // the point of the outline furthest towards a corner (dx, dy: -1 or 1 each) ...
    const corner = (dx, dy) => {
      let best = -Infinity, bi = 0;
      for (let i = 0; i < xs.length; i++) { const d = dx * (xs[i] - cx) / w + dy * (ys[i] - cy) / h; if (d > best) { best = d; bi = i; } }
      const l = Math.hypot(dx / w, dy / h);
      return { x: xs[bi], y: ys[bi], nx: dx / w / l, ny: dy / h / l };
    };
    // ... or the outermost point of a side at a spot along it (side: 'b', 't', 'l', 'r'; f 0..1 along it)
    const side = (sd, f) => {
      const across = sd === 'b' || sd === 't', at = across ? x0 + f * w : y0 + f * h, band = (across ? w : h) * 0.06;
      let best = -Infinity, hit = null;
      for (let i = 0; i < xs.length; i++) {
        if (Math.abs((across ? xs[i] : ys[i]) - at) > band) continue;
        const d = sd === 'b' ? -ys[i] : sd === 't' ? ys[i] : sd === 'l' ? -xs[i] : xs[i];
        if (d > best) { best = d; hit = i; }
      }
      const x = hit === null ? (across ? at : sd === 'l' ? x0 : x1) : xs[hit], y = hit === null ? (across ? (sd === 'b' ? y0 : y1) : at) : ys[hit];
      return { x, y, nx: sd === 'l' ? -1 : sd === 'r' ? 1 : 0, ny: sd === 'b' ? -1 : sd === 't' ? 1 : 0 };
    };
    const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
    // three corners (the top-right one is kept for the last glint, where the gleam leaves), then a few sides
    const spots = [
      ...[[-1, -1], [1, -1], [-1, 1]].map(([dx, dy]) => corner(dx, dy)),
      ...shuffle(['b', 't', 'l', 'r']).map(sd => side(sd, 0.3 + Math.random() * 0.4)),
    ].slice(0, 3 + (Math.random() * 3 | 0));                                // 3 to 5, plus the last glint: 4 to 6
    const base = Math.min(0.3, Math.max(0.12, size.length() * 0.07));
    const shineAt = (x, y) => {                                             // when the gleam crosses this spot
      const u = Math.min(1, Math.max(0, (x - bx0) / Math.max(1e-4, bx1 - bx0))), v = Math.min(1, Math.max(0, (y - by0) / Math.max(1e-4, by1 - by0)));
      return Math.max(0, ((u * 0.62 + v * 0.38) + 0.3) / 1.6 * 0.75 - 0.05);
    };
    const stars = spots.map((sp, i) => ({ sp, s: base * (0.6 + Math.random() * 0.55), color: i % 2 ? 0xf6d27a : 0xfff4dc, dur: 0.7 + Math.random() * 0.2, peak: 0.9 }));
    stars.forEach(st => { st.at = shineAt(st.sp.x, st.sp.y); });
    const end = corner(1, 1);                                               // the last glint, brighter and quicker
    stars.push({ sp: end, s: base * 1.45, color: 0xfff4dc, dur: 0.6, peak: 1, at: Math.max(0.62, shineAt(end.x, end.y) + 0.06), last: true });
    stars.sort((a, b) => a.at - b.at);
    stars.forEach((st, k) => {
      const { sp, s } = st, spin = (Math.random() - 0.5) * 0.8;
      // pushed out past the outline by a little more than the star's own reach, so it never sits on the object
      const gap = (0.3 * s + 0.04 * base) * per * (1 + Math.random() * 0.3);
      const pos = V((sp.x + sp.nx * gap) / asp, sp.y + sp.ny * gap, zc).unproject(cam);
      const mat = this._starMats.pop() ?? new THREE.MeshBasicMaterial({ map: this._starTex, transparent: true, depthTest: false, depthWrite: false, toneMapped: false });
      mat.color.setHex(st.color); mat.opacity = 0;
      const m = new THREE.Mesh(this._starGeo, mat);
      m.userData.fx = true; m.userData.noBounds = true; m.raycast = () => {}; m.renderOrder = 10; m.position.copy(pos);
      m.scale.setScalar(0.001);
      this.scene.add(m);
      this.wait(st.at).then(() => {
        onGlint?.(k, !!st.last);
        return this.tween(st.dur, t => {
          // grow quickly, twinkle (a gentle flicker in size and brightness), then shrink and fade
          const grow = Math.min(1, t / (st.last ? 0.2 : 0.28)), fade = t < 0.62 ? 1 : 1 - (t - 0.62) / 0.38;
          const tw = 1 + 0.16 * Math.sin(t * 26 + k);
          m.scale.setScalar(Math.max(0.001, s * ease.out(grow) * (0.35 + 0.65 * fade) * tw));
          m.material.opacity = st.peak * Math.min(grow * 1.4, 1) * fade * (0.85 + 0.15 * Math.sin(t * 31 + k * 2));
          m.quaternion.copy(this.cam.quaternion); m.rotateZ(spin * t);
        });
      }).then(() => { this.scene.remove(m); this._starMats.push(mat); });
    });
  }

  // A flexible wire between two moving world points. Only positions and normals change during a drag.
  wire(color, getA, getB, { r = 0.022, lift = 0.16, sag = 0, route } = {}) {
    const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.42, metalness: 0 });   // PVC-sheathed wire
    const a = V().copy(getA()), b = V().copy(getB()), la = a.clone(), lb = b.clone();
    const path = () => {
      if (route) return route(a, b);
      const length = a.distanceTo(b);
      const mid = a.clone().lerp(b, 0.5);
      mid.y += lift * Math.min(1, length * 1.6) - sag;
      return new THREE.CatmullRomCurve3([a, a.clone().lerp(mid, 0.45).setY(mid.y * 0.6 + a.y * 0.4),
        mid, b.clone().lerp(mid, 0.45).setY(mid.y * 0.6 + b.y * 0.4), b]);
    };
    const geometry = new THREE.TubeGeometry(path(), WIRE_SEGMENTS, r, WIRE_SIDES, false);
    geometry.attributes.position.setUsage(THREE.DynamicDrawUsage);
    geometry.attributes.normal.setUsage(THREE.DynamicDrawUsage);
    const mesh = new THREE.Mesh(geometry, mat);
    mesh.castShadow = true; mesh.userData.noBounds = true;
    this.scene.add(mesh);
    const build = () => {
      a.copy(getA()); b.copy(getB());
      if (a.distanceToSquared(la) < 1e-8 && b.distanceToSquared(lb) < 1e-8) return;
      la.copy(a); lb.copy(b);
      updateWireTube(geometry, path(), r);
    };
    this.updaters.add(build);
    return { mesh, remove: () => { this.updaters.delete(build); this.scene.remove(mesh); mesh.geometry.dispose(); mat.dispose(); } };
  }

  // ---------- frame ----------
  _frame(dt) {
    this.time += dt;
    for (let i = 0; i < this.tweens.length; i++) {
      const tw = this.tweens[i];
      tw.t += dt / tw.dur;
      const t = Math.min(tw.t, 1);
      tw.fn(tw.ez(t));
      if (t >= 1) { this.tweens.splice(i--, 1); tw.res(); }
    }
    for (const u of this.updaters) u(dt);
    this.outline.update(dt);
    if (!this.frozen) {
      this._goalFromFocus();
      const k = 1 - Math.exp(-dt * (this.focusOpts.speed ?? 4));
      const v = this.view, g = this.goal;
      v.aim.lerp(g.aim, k); v.ppu = Math.exp(Math.log(v.ppu) + (Math.log(g.ppu) - Math.log(v.ppu)) * k); v.az += (g.az - v.az) * k; v.pol += (g.pol - v.pol) * k;
    }
    this._placeCam();
    this.afterCamera?.();
    this._shadows();
    // the outline keeps a constant on-screen width and breathes very slightly
    this.r.render(this.scene, this.cam);
    this._renderRaised();
    this.outline.render();
  }

  // ---------- quality ----------
  // Four steps, from full quality (0) down to what an older phone draws smoothly (3). A slower device steps down by
  // itself (_watch) and is remembered for next time, but each visit starts one step better than the last one ended
  // (so one bad moment, an ad playing over the game, a busy page, never sticks); ?q=0..3 sets a step by hand.
  // A step down that does not make the game any smoother is taken back: the browser was holding the frame rate
  // down (an embedded game page, a laptop saving battery), not the drawing, so the picture stays sharp. Each step draws fewer pixels
  // (sharpness), samples the white outline more lightly and, at the last, uses a smaller shadow map.
  _quality() {
    const forced = new URLSearchParams(location.search).get('q');
    let q = 0;
    try { localStorage.removeItem('fixitup.q'); q = +(localStorage.getItem('fixitup.q2') || 0) - 1; } catch (_) {}
    if (forced != null && forced !== '') { q = +forced; this.qForced = true; }
    this.q = Math.max(0, Math.min(3, q | 0));
    this.qWin = { n: 0, sum: 0, slow: 0, bad: 0, wait: Infinity, trial: null };   // armed by the game once loading and building are over (watchQuality)
    this.qHold = false;                                // set while something else has the screen (an ad): not judged then
  }
  watchQuality(after = 1.5) { if (this.qWin.done) return; Object.assign(this.qWin, { n: 0, sum: 0, slow: 0, bad: 0, wait: after, trial: null }); }
  holdQuality(on) { this.qHold = on; if (!on && this.qWin.wait !== Infinity) this.watchQuality(2); }
  _dpr() { return Math.min(devicePixelRatio || 1, [2, 1.5, 1.25, 1][this.q]); }
  _shadowSize() { return this.q >= 3 ? 512 : this.mobile ? 1024 : 2048; }
  setQuality(q) {
    q = Math.max(0, Math.min(3, q));
    if (q === this.q) return;
    this.q = q;
    try { if (!this.qForced) localStorage.setItem('fixitup.q2', String(q)); } catch (_) {}
    this.r.setPixelRatio(this._dpr());
    this.r.setSize(this.w, this.h, false);                // (wipes the canvas: it is called before the frame is drawn)
    const sm = this._shadowSize();
    if (this.sun.shadow.mapSize.x !== sm) { this.sun.shadow.mapSize.set(sm, sm); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; }
    this.outline.setQuality(q);
    this._shadowSig = NaN;
  }
  // the frame rate, judged over two-second windows of drawing while the page is in view and nothing else has the
  // screen. A one-off hitch (a new part's first draw, the browser busy for a moment) is left out; a window counts as
  // slow only when most of its frames are, and it takes two slow windows in a row to step the quality down one step
  _watch(dt) {
    const w = this.qWin;
    if (this.qForced || this.q >= 3 || this.qHold || document.hidden || dt <= 0) return;
    if (dt >= 0.2) { w.wait = Math.max(w.wait, 0.5); return; }   // a stall (or the tab coming back): start afresh
    if (w.wait > 0) { w.wait -= dt; w.sum = 0; w.n = 0; w.slow = 0; return; }
    w.sum += dt; w.n++; if (dt > 1 / 40) w.slow++;
    if (w.sum < 2) return;
    const fps = w.n / w.sum, slow = fps < 45 && w.slow > w.n * 0.5;
    w.sum = 0; w.n = 0; w.slow = 0;
    if (w.trial) {                                       // just stepped down: did it help?
      if (++w.trial.n < 2) { w.trial.best = Math.max(w.trial.best, fps); return; }
      const gain = Math.max(w.trial.best, fps) / w.trial.fps;
      if (gain < 1.15) { this.setQuality(w.trial.q); w.wait = Infinity; w.done = true; }   // no smoother: back, and stop judging
      w.trial = null; w.bad = 0;
      return;
    }
    w.bad = slow ? w.bad + 1 : 0;
    if (w.bad >= 2) { w.trial = { q: this.q, fps, best: 0, n: 0 }; this.setQuality(this.q + 1); w.bad = 0; w.wait = 1; }
  }
  // the shadows are drawn again only when something that casts one has moved, turned, changed shape or appeared,
  // or the light has moved with the view: a still scene costs nothing for its shadows
  _shadows() {
    this.scene.updateMatrixWorld();
    let h = 0, n = 0;
    const sp = this.sun.position, sc = this.sun.shadow.camera;
    h += sp.x * 1.7 + sp.y * 2.9 + sp.z * 3.3 + sc.right * 5.1;
    // A part that only turns on its own axis (userData.spinner: a tape hub, a gear, a wheel, a platter) counts by
    // where it is, not how far round it has turned, so an idle spin never redraws the shadows every frame
    const walk = o => {
      if (!o.visible) return;
      if (o.userData.spinner) {
        const e = o.matrixWorld.elements, k = ++n * 0.618;
        h += (e[12] * 4.3 + e[13] * 4.7 + e[14] * 5.3 + Math.hypot(e[0], e[1], e[2]) * 1.1) * (1 + k % 1);
        return;
      }
      if (o.isMesh && o.castShadow) {
        const e = o.matrixWorld.elements, g = o.geometry, k = ++n * 0.618;
        h += (e[0] * 1.1 + e[1] * 1.3 + e[2] * 1.7 + e[4] * 1.9 + e[5] * 2.3 + e[6] * 2.9 + e[8] * 3.1 + e[9] * 3.7 + e[10] * 4.1 + e[12] * 4.3 + e[13] * 4.7 + e[14] * 5.3) * (1 + k % 1)
          + g.id * 0.013 + (g.attributes.position?.version ?? 0) * 0.17;
      }
      for (const c of o.children) walk(c);
    };
    walk(this.scene);
    h += n * 7.77;
    if (h !== this._shadowSig) { this._shadowSig = h; this.r.shadowMap.needsUpdate = true; }
  }

  // ---------- the part in hand stays in front ----------
  // A held part is drawn a second time over the finished frame (depth cleared), so nothing it passes behind, such
  // as a lid, a casing or glass, can cover it. It keeps its own shadow and lighting from the first pass.
  raise(o, on = true) {
    this.raised ??= new Set();
    if (on) this.raised.add(o); else this.raised.delete(o);
    o.traverse(m => { if (m.isMesh) m.layers[on ? 'enable' : 'disable'](TOP_LAYER); });
    if (on) this.scene.traverse(l => { if (l.isLight) l.layers.enable(TOP_LAYER); });
  }
  _renderRaised() {
    if (!this.raised?.size) return;
    const R = this.r, sc = this.scene, bg = sc.background, auto = R.autoClear, sh = R.shadowMap.autoUpdate;
    sc.background = null; R.autoClear = false; R.shadowMap.autoUpdate = false;
    R.clearDepth();
    this.cam.layers.set(TOP_LAYER);
    R.render(sc, this.cam);
    this.cam.layers.set(0);
    sc.background = bg; R.autoClear = auto; R.shadowMap.autoUpdate = sh;
  }
}

