// Fix It Up! engine: the workshop scene (warm side daylight, soft fill, a small reflection environment,
// soft shadows), the shared material set, an elevated workbench camera that frames what each step needs,
// tweens, picking, and the repair feedback: a crisp white outline on the part to use, translucent placement
// silhouettes, snap ripples and wires. Geometry comes from the Build It Up! kit.
import { THREE, G, softDot } from './kit.js';
import { makeMaterials } from './materials.js';
import { Outline } from './outline.js';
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
      this._frame(Math.min(0.1, raw));
      this._watch(raw);                                  // judged on the real frame time, before the cap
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
    const box = this.bounds(this.focus);
    if (box.isEmpty()) return;
    const o = this.focusOpts;
    if (o.minSize) { const s = box.getSize(V()); box.expandByVector(V(Math.max(0, o.minSize - s.x) / 2, 0, Math.max(0, o.minSize - s.z) / 2)); }
    let i = 0; for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) this._pts[i++].set(x, y, z);
    const as = this.outline.assist, { r, u } = this._axes(this.goal.az + as.az, Math.max(0.05, this.goal.pol + as.pol));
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
  }

  // the fit above is flat; through the lens, things far away look smaller than things close by. Refine the zoom and
  // aim so the points' real on-screen extent fills the free area (a few steps settle it)
  _fitPersp(freeW, freeH, margin) {
    const g = this.goal, c = (this._fitCam ??= new THREE.PerspectiveCamera(this.cam.fov, 1, 0.01, 1000));
    const { r, u, back } = this._axes(g.az, g.pol), { top, bottom, left, right } = this.pad, p = V();
    for (let it = 0; it < 4; it++) {
      const hh = this.h / 2 / g.ppu, D = hh / Math.tan(THREE.MathUtils.degToRad(this.cam.fov / 2));
      c.fov = this.cam.fov; c.aspect = this.w / this.h; c.position.copy(g.aim).addScaledVector(back, D); c.up.set(0, 1, 0); c.lookAt(g.aim);
      c.near = D * 0.2; c.far = D * 4; c.updateProjectionMatrix(); c.updateMatrixWorld();
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const q of this._pts) { p.copy(q).project(c); const sx = (p.x + 1) / 2 * this.w, sy = (1 - p.y) / 2 * this.h; x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy); }
      const k = Math.min(freeW / Math.max(x1 - x0, 1), freeH / Math.max(y1 - y0, 1)) / margin;
      // move the aim so the extent's centre lands on the free area's centre, then zoom about it
      const dx = (left + freeW / 2) - (x0 + x1) / 2, dy = (top + freeH / 2) - (y0 + y1) / 2;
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
      if (this.pointerId !== null) return;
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

  // a flexible wire between two moving world points (functions), rebuilt only when an end moves
  wire(color, getA, getB, { r = 0.022, lift = 0.16, sag = 0 } = {}) {
    const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.42, metalness: 0 });   // PVC-sheathed wire
    const mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat);
    mesh.castShadow = true; mesh.userData.noBounds = true;
    this.scene.add(mesh);
    const la = V(1e9), lb = V(), a = V(), b = V();
    const build = () => {
      a.copy(getA()); b.copy(getB());
      if (a.distanceToSquared(la) < 1e-8 && b.distanceToSquared(lb) < 1e-8) return;
      la.copy(a); lb.copy(b);
      const L = a.distanceTo(b);
      const m = a.clone().lerp(b, 0.5); m.y += lift * Math.min(1, L * 1.6) - sag;
      const curve = new THREE.CatmullRomCurve3([a, a.clone().lerp(m, 0.45).setY(m.y * 0.6 + a.y * 0.4), m, b.clone().lerp(m, 0.45).setY(m.y * 0.6 + b.y * 0.4), b]);
      mesh.geometry.dispose();
      mesh.geometry = new THREE.TubeGeometry(curve, 24, r, 7, false);
    };
    build();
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
    this.r.setSize(this.w, this.h, false);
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
    this.scene.traverseVisible(o => {
      if (!o.isMesh || !o.castShadow) return;
      const e = o.matrixWorld.elements, g = o.geometry, k = ++n * 0.618;
      h += (e[0] * 1.1 + e[1] * 1.3 + e[2] * 1.7 + e[4] * 1.9 + e[5] * 2.3 + e[6] * 2.9 + e[8] * 3.1 + e[9] * 3.7 + e[10] * 4.1 + e[12] * 4.3 + e[13] * 4.7 + e[14] * 5.3) * (1 + k % 1)
        + g.id * 0.013 + (g.attributes.position?.version ?? 0) * 0.17;
    });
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

