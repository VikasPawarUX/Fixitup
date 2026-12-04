// The highlight on the part to use next: a clean white outline with a soft glow, drawn in screen space.
//
// Why not shells: an inflated back-face copy of a part is depth-tested like any other geometry, so around a screw
// in its hole, a gear inside a housing or a wire lying on a board the neighbouring surfaces cover most of it, and
// on thin or curved parts the inflation leaves gaps. Here, instead, each frame:
//   1. the highlighted parts are drawn white into a small offscreen mask, depth-tested against the rest of the
//      (opaque) scene, so only the parts' visible pixels are marked and anything truly hidden stays hidden;
//   2. a full-screen pass draws a constant-width outline and a soft glow around those pixels, over everything
//      (so neighbours can never clip it) but never on the part itself, whose colours stay untouched.
// It breathes gently; when the player has not touched anything for a few seconds it slowly grows bolder.
// During a repair it also checks, from time to time, that the part can actually be seen from where the camera
// is; if most of it is covered it eases the view round a little to where it shows (never during a drag).
import { THREE } from './kit.js';

const MASK_LAYER = 1;
const QUAD_VS = `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const QUAD_FS = `
  uniform sampler2D tMask; uniform vec2 uTexel; uniform float uPx, uGlow, uAlpha, uGlowA, uFill, uSheen, uEdge; uniform vec4 uBox;
  varying vec2 vUv;
  // mask: 1 where the part shows, 0.5 where it is covered (only drawn for a part that is in reach but hidden)
  float on(vec2 p) { return smoothstep(0.2, 0.4, texture2D(tMask, p).r); }
  void main() {
    float m = texture2D(tMask, vUv).r;
    if (m > 0.98) {
      // on the part itself: leave its colours alone, except while a shine sweeps across it (a repair just done):
      // a soft warm band running corner to corner over its box on screen
      if (uSheen < -0.5) discard;
      vec2 q = (vUv - uBox.xy) / max(uBox.zw - uBox.xy, vec2(1e-4));
      float b = 1.0 - smoothstep(0.0, 0.1, abs(q.x * 0.62 + q.y * 0.38 - uSheen));
      if (b < 0.01) discard;
      gl_FragColor = vec4(1.0, 0.97, 0.88, b * (0.35 + 0.4 * b));
      return;
    }
    if (m > 0.3) { gl_FragColor = vec4(1.0, 1.0, 1.0, uFill); return; }   // a faint ghost of the covered part
    float o = 0.0, g = 0.0;
    for (int i = 0; i < TAPS; i++) {
      float a = float(i) * (6.28318531 / float(TAPS));
      vec2 d = vec2(cos(a), sin(a)) * uTexel;
      o = max(o, on(vUv + d * uPx));
      o = max(o, on(vUv + d * uPx * 0.55));
      g += on(vUv + d * (uPx + uGlow * 0.45)) + on(vUv + d * (uPx + uGlow));
    }
    g /= float(TAPS * 2);
    float edge = smoothstep(0.08, 0.6, o);
    float a = max(edge * uAlpha, g * uGlowA) * uEdge;
    if (a < 0.004) discard;
    gl_FragColor = vec4(1.0, 1.0, 1.0, a);
  }`;

export class Outline {
  constructor(E) {
    this.E = E;
    this.mask = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: true });
    this.maskMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, depthFunc: THREE.LessEqualDepth, depthWrite: false });
    this.depthMat = new THREE.MeshBasicMaterial({ colorWrite: false });
    this.ghostMat = new THREE.MeshBasicMaterial({ color: 0x808080, toneMapped: false, depthTest: false, depthWrite: false });
    this.ghostMat.color.setScalar(0.5);                       // linear 0.5 in the mask: 'covered'
    this.quadMat = new THREE.ShaderMaterial({
      uniforms: { tMask: { value: this.mask.texture }, uTexel: { value: new THREE.Vector2() }, uPx: { value: 3.5 }, uGlow: { value: 8 }, uAlpha: { value: 1 }, uGlowA: { value: 0.35 }, uFill: { value: 0 }, uSheen: { value: -1 }, uEdge: { value: 1 }, uBox: { value: new THREE.Vector4(0, 0, 1, 1) } },
      vertexShader: QUAD_VS, fragmentShader: QUAD_FS, transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
      defines: { TAPS: 16 },
    });
    this.maskScale = 1;
    this.setQuality(E.q ?? 0);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.quadMat);
    this.quad.frustumCulled = false;
    this.quadScene = new THREE.Scene(); this.quadScene.add(this.quad);
    this.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.lastPoke = 0;                 // when the player last touched the screen
    this.strength = 0;                 // 0 calm .. 1 insistent (after a while without a touch)
    // camera assist (repairs only): an extra turn of the view, eased in and out
    this.assistOn = false; this.assist = { az: 0, pol: 0 }; this.assistGoal = { az: 0, pol: 0 };
    this._check = 0; this._key = '';
    this.xray = false;                 // the part is in reach but covered: show its outline through what covers it
    this._hide = [];
  }

  // a highlighted part gets a white twin on the mask layer for every solid mesh in it
  add(c) {
    const s = new THREE.Mesh(c.geometry, this.maskMat);
    s.layers.set(MASK_LAYER); s.userData.fx = true; s.raycast = () => {}; s.frustumCulled = c.frustumCulled;
    c.add(s);
    return s;
  }
  poke() { this.lastPoke = this.E.time; }

  update(dt) {
    const E = this.E, born = Math.max(0, ...[...E.highlights].map(o => o.userData.hi?.born ?? 0));
    const idle = E.time - Math.max(this.lastPoke, born);
    const want = E.pointerId !== null ? 0 : Math.min(1, Math.max(0, (idle - 3) / 2.5));
    this.strength += (want - this.strength) * (1 - Math.exp(-dt * (want > this.strength ? 1.5 : 8)));
    // the camera assist eases toward its goal (and back to nothing when it is switched off)
    if (!this.assistOn) this.xray = false;
    const g = this.assistOn ? this.assistGoal : { az: 0, pol: 0 };
    if (!E.frozen && E.pointerId === null) {
      const k = 1 - Math.exp(-dt * 2.2);
      this.assist.az += (g.az - this.assist.az) * k; this.assist.pol += (g.pol - this.assist.pol) * k;
    }
    if (this.assistOn && E.highlights.size && !E.frozen && E.pointerId === null) {
      const key = [...E.highlights].map(o => o.uuid).join();
      this._check -= dt;
      if (key !== this._key) { this._key = key; this.xray = false; this._check = 0.25; }   // a moment to settle first
      else if (this._check <= 0) { this._check = 1.2; this._reconsider(); }
    }
  }

  // ---------- can the part be seen? ----------
  // Measured on the GPU, on a small probe target: the part's visible pixels (depth-tested against the opaque
  // scene) against its whole silhouette. A part counts as obstructed only when most of it is covered AND what
  // shows is small on screen (so a screw sunk in its hole, whose shank is meant to be hidden, is fine).
  _probe(cam) {
    const E = this.E, R = E.r, w = Math.max(16, Math.round(E.w / 3)), h = Math.max(16, Math.round(E.h / 3));
    this.probe ??= new THREE.WebGLRenderTarget(w, h, { depthBuffer: true });
    if (this.probe.width !== w || this.probe.height !== h) this.probe.setSize(w, h);
    this.noDepth ??= new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, depthTest: false, depthWrite: false });
    const px = new Uint8Array(w * h * 4), count = () => { R.readRenderTargetPixels(this.probe, 0, 0, w, h, px); let n = 0; for (let i = 0; i < px.length; i += 4) if (px[i] > 128) n++; return n * 9; };   // in screen pixels
    this._drawMask(this.probe, cam);
    const seen = count();
    const prev = R.getRenderTarget(); R.setRenderTarget(this.probe); R.setClearColor(0x000000, 0); R.clear();
    const scene = E.scene, bg = scene.background; scene.background = null;
    scene.overrideMaterial = this.noDepth; cam.layers.set(MASK_LAYER); R.render(scene, cam); cam.layers.set(0); scene.overrideMaterial = null;
    scene.background = bg; R.setRenderTarget(prev);
    const all = count();
    return { seen, all, ok: seen >= all * 0.3 || seen >= 400 };
  }
  _camAt(daz, dpol) {
    const E = this.E, v = E.view, az = v.az + daz, pol = Math.min(1.35, Math.max(0.05, v.pol + dpol));
    const sp = Math.sin(pol), back = new THREE.Vector3(sp * Math.sin(az), Math.cos(pol), sp * Math.cos(az));
    const D = (E.h / 2 / v.ppu) / Math.tan(THREE.MathUtils.degToRad(E.cam.fov / 2));
    const c = (this._pc ??= E.cam.clone());
    c.copy(E.cam); c.position.copy(v.aim).addScaledVector(back, D); c.up.set(0, 1, 0); c.lookAt(v.aim); c.updateMatrixWorld();
    return c;
  }
  _reconsider() {
    // `extra` is the assist relative to where the view will be once the current assist has settled
    const tryAt = (az, pol) => this._probe(this._camAt(az - this.assist.az, pol - this.assist.pol));
    const cur = this.assistGoal, now = tryAt(cur.az, cur.pol);
    this.xray = false;
    if (now.ok) {
      // the part shows; drop the assist again if the plain view shows it just as well
      if ((cur.az || cur.pol) && tryAt(0, 0).ok) this.assistGoal = { az: 0, pol: 0 };
      return;
    }
    // enough of it shows to see and grab (a thin part, a little sunk or crossed): hold still rather than hunt
    if (now.seen >= Math.min(200, now.all * 0.2)) return;
    // try a few gentle turns and tilts; take the smallest that shows the part, else the one that shows most
    let best = { ...cur, r: now };
    for (const [az, pol] of [[0, -0.22], [0.35, 0], [-0.35, 0], [0.3, -0.2], [-0.3, -0.2], [0, -0.4], [0.6, -0.1], [-0.6, -0.1], [0, 0.18]]) {
      const r = tryAt(az, pol);
      if (r.ok) { best = { az, pol, r }; break; }
      if (r.seen > best.r.seen * 1.5 + 50) best = { az, pol, r };
    }
    this.assistGoal = { az: best.az, pol: best.pol };
    // nothing brings it out (a record in its sleeve, a part inside a closed case): it is the part to use
    // now, so let its outline and a faint ghost show through
    if (best.r.seen < best.r.all * 0.15 && best.r.seen < 400) this.xray = true;
  }

  // for testing: how much of the highlighted parts shows on screen now
  report() {
    const E = this.E, parts = [...E.highlights];
    if (!parts.length) return null;
    const r = this._probe(E.cam);
    return { parts: parts.map(o => o.name || o.uuid.slice(0, 4)), seen: r.seen, all: r.all, ok: r.ok, xray: this.xray, assist: [+this.assist.az.toFixed(2), +this.assist.pol.toFixed(2)] };
  }

  // ---------- drawing ----------
  // the mask: the highlighted parts in white wherever they are visible from `cam`
  _drawMask(target, cam, xray = false) {
    const E = this.E, R = E.r, scene = E.scene, bg = scene.background, fog = scene.fog, auto = R.shadowMap.autoUpdate;
    const col = R.getClearColor(new THREE.Color()), ca = R.getClearAlpha(), prev = R.getRenderTarget();
    // 1a. the opaque scene's depth only: glass, ghosts, decals and effects step aside
    const hide = this._hide; hide.length = 0;
    scene.traverse(o => {
      if (!o.visible) return;
      if (o.isLine || o.isPoints || o.isSprite || (o.isMesh && (o.userData.fx || o.material?.transparent || o.material?.depthWrite === false))) { if (o.layers.isEnabled(0)) { o.visible = false; hide.push(o); } }
    });
    scene.background = null; scene.fog = null; R.shadowMap.autoUpdate = false;
    R.setRenderTarget(target); R.setClearColor(0x000000, 0); R.clear();
    scene.overrideMaterial = this.depthMat;
    R.render(scene, cam);
    scene.overrideMaterial = null;
    for (const o of hide) o.visible = true;
    // 1b. the highlighted parts in white where they are visible
    const ac = R.autoClear; R.autoClear = false;              // keep the depth just drawn
    cam.layers.set(MASK_LAYER);
    if (xray) { scene.overrideMaterial = this.ghostMat; R.render(scene, cam); scene.overrideMaterial = null; }
    R.render(scene, cam);
    cam.layers.set(0); R.autoClear = ac;
    R.setRenderTarget(prev); R.setClearColor(col, ca);
    scene.background = bg; scene.fog = fog; R.shadowMap.autoUpdate = auto;
  }

  // lighter on slower devices: fewer samples round each pixel, and a smaller mask (read in screen pixels all the same)
  setQuality(q) {
    const taps = [16, 12, 8, 8][q] ?? 16;
    this.maskScale = [1, 0.75, 0.5, 0.5][q] ?? 1;
    if (this.quadMat.defines.TAPS !== taps) { this.quadMat.defines.TAPS = taps; this.quadMat.needsUpdate = true; }
  }

  // the highlighted parts' box on screen, in canvas pixels from the bottom left, padded by pad: true for the whole
  // frame (a part reaching behind the camera), null when nothing of it is on screen
  _screenBox(w, h, pad) {
    // every mesh of the parts (the scene's own bounds leave out effects and frame by a part's framing box instead)
    const b = (this._sb ??= new THREE.Box3()).makeEmpty(), t = (this._tb ??= new THREE.Box3());
    for (const o of this.E.highlights) {
      o.updateWorldMatrix(true, true);
      o.traverseVisible(m => { if (!m.geometry) return; m.geometry.boundingBox || m.geometry.computeBoundingBox(); b.union(t.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld)); });
    }
    if (b.isEmpty()) return true;
    const c = (this._sc ??= new THREE.Vector3()), cam = this.E.cam; let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < 8; i++) {
      c.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).applyMatrix4(cam.matrixWorldInverse);
      if (c.z > -cam.near) return true;
      c.applyMatrix4(cam.projectionMatrix);
      const x = (c.x * 0.5 + 0.5) * w, y = (c.y * 0.5 + 0.5) * h;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    x0 = Math.max(0, Math.floor(x0 - pad)); y0 = Math.max(0, Math.floor(y0 - pad));
    x1 = Math.min(w, Math.ceil(x1 + pad)); y1 = Math.min(h, Math.ceil(y1 + pad));
    return x1 > x0 && y1 > y0 ? [x0, y0, x1 - x0, y1 - y0] : null;
  }

  render() {
    const E = this.E, R = E.r;
    if (!E.highlights.size) return;
    const w = Math.max(1, Math.round(E.w)), h = Math.max(1, Math.round(E.h));
    const mw = Math.max(1, Math.round(w * this.maskScale)), mh = Math.max(1, Math.round(h * this.maskScale));
    if (this.mask.width !== mw || this.mask.height !== mh) this.mask.setSize(mw, mh);
    this._drawMask(this.mask, E.cam, this.xray);
    // 2. outline and glow, on top of the frame
    const k = this.strength, beat = 0.5 + 0.5 * Math.sin(E.time * (3.2 + k * 1.4));
    const u = this.quadMat.uniforms;
    u.uTexel.value.set(1 / w, 1 / h);
    u.uPx.value = 3.4 + k * 1.3;
    u.uGlow.value = 7 + k * 5;
    u.uAlpha.value = 0.86 + 0.14 * beat - (1 - k) * 0.04 * (1 - beat);
    u.uGlowA.value = (0.26 + 0.12 * beat) * (1 + k * 0.9);
    u.uFill.value = this.xray ? 0.14 + 0.08 * beat + k * 0.06 : 0;
    const sh = this.sheen;
    u.uSheen.value = sh ? sh.at : -1; u.uEdge.value = sh ? 0 : 1;        // a shine shows no outline
    if (sh) {
      // the object's box on screen, as 0..1 across the frame (y up, as the mask is read)
      const b = E.bounds([sh.o]), c = new THREE.Vector3(); let x0 = 1, y0 = 1, x1 = 0, y1 = 0;
      for (let i = 0; i < 8; i++) {
        c.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).project(E.cam);
        const x = c.x * 0.5 + 0.5, y = c.y * 0.5 + 0.5;
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      }
      u.uBox.value.set(x0, y0, x1, y1);
    }
    // the full-screen pass only needs the highlighted parts' area on screen, plus the outline and glow around them:
    // drawing just that box (a scissor) leaves most of the frame's pixels unsampled
    const box = this._screenBox(w, h, u.uPx.value + u.uGlow.value + 6);
    if (!box) return;
    const ac = R.autoClear; R.autoClear = false;
    if (box !== true) { R.setScissor(box[0], box[1], box[2], box[3]); R.setScissorTest(true); }
    R.render(this.quadScene, this.quadCam);
    if (box !== true) { R.setScissorTest(false); R.setScissor(0, 0, w, h); }
    R.autoClear = ac;
  }
}
