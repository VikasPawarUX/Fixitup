// Fix It Up! material system: one shared set of physically based materials (plastic, glossy plastic, rubber,
// metal, glass, circuit board, wood, cutting mat, printed decals) plus small procedural textures drawn once on
// canvases. Solid parts keep the kit's vertex colours; a faint triplanar grain breaks up flat colour so every
// surface reads as a manufactured material, without UVs and without extra draw calls.
import { THREE } from './kit.js';

const rnd = (() => { let s = 1234567; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function tex(c, { repeat = false, srgb = true, aniso = 4 } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = aniso;
  return t;
}

// soft value noise (several octaves), tileable: the grain behind plastics and metals
function grainTexture(size = 256) {
  const [c, x] = canvas(size, size);
  const img = x.createImageData(size, size), d = img.data;
  const oct = [[8, 0.5], [16, 0.25], [32, 0.15], [64, 0.1]].map(([n, a]) => {
    const g = Array.from({ length: n * n }, () => rnd());
    return { n, a, g };
  });
  const sm = t => t * t * (3 - 2 * t);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    let v = 0;
    for (const { n, a, g } of oct) {
      const fx = i / size * n, fy = j / size * n, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = sm(fx - x0), ty = sm(fy - y0);
      const at = (a2, b2) => g[((b2 % n) * n) + (a2 % n)];
      const top = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * tx, bot = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * tx;
      v += (top + (bot - top) * ty) * a;
    }
    const k = (j * size + i) * 4;
    d[k] = d[k + 1] = d[k + 2] = Math.max(0, Math.min(255, v * 255)); d[k + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  return tex(c, { repeat: true, srgb: false });
}

// warm wooden planks with grain, a few knots and darker seams
export function woodTexture() {
  const W = 1024, H = 1024, [c, x] = canvas(W, H);
  const planks = 5, ph = H / planks;
  const tones = ['#b9783f', '#c4844a', '#ad6e39', '#bf7d44', '#b47340'];
  for (let p = 0; p < planks; p++) {
    const y0 = p * ph;
    x.fillStyle = tones[p % tones.length]; x.fillRect(0, y0, W, ph);
    // long grain lines
    for (let i = 0; i < 70; i++) {
      const y = y0 + rnd() * ph, amp = 2 + rnd() * 6, f = 0.004 + rnd() * 0.01, ph0 = rnd() * 10;
      x.strokeStyle = rnd() < 0.5 ? `rgba(90,45,18,${0.08 + rnd() * 0.14})` : `rgba(255,214,160,${0.05 + rnd() * 0.08})`;
      x.lineWidth = 0.8 + rnd() * 2.2;
      x.beginPath();
      for (let X = 0; X <= W; X += 16) { const Y = y + Math.sin(X * f + ph0) * amp + Math.sin(X * f * 3.1 + ph0) * amp * 0.3; X ? x.lineTo(X, Y) : x.moveTo(X, Y); }
      x.stroke();
    }
    // a knot or two with grain bending around it
    for (let k = 0; k < (rnd() < 0.6 ? 1 : 0); k++) {
      const kx = rnd() * W, ky = y0 + ph * (0.3 + rnd() * 0.4);
      for (let r = 26; r > 2; r -= 4) { x.strokeStyle = `rgba(80,38,14,${0.12 + (26 - r) / 130})`; x.lineWidth = 2; x.beginPath(); x.ellipse(kx, ky, r * 2.2, r * 0.8, 0, 0, Math.PI * 2); x.stroke(); }
    }
    // plank seam and a soft bevel shadow
    x.fillStyle = 'rgba(55,25,10,.55)'; x.fillRect(0, y0, W, 3);
    x.fillStyle = 'rgba(255,220,170,.12)'; x.fillRect(0, y0 + 3, W, 3);
    // end joints, offset per plank
    const jx = (p * 0.37 % 1) * W;
    x.fillStyle = 'rgba(55,25,10,.45)'; x.fillRect(jx, y0, 3, ph);
  }
  // gentle wear: lighter patches where hands rest
  for (let i = 0; i < 40; i++) { const g = x.createRadialGradient(rnd() * W, rnd() * H, 0, rnd() * W, rnd() * H, 120); g.addColorStop(0, 'rgba(255,225,180,.05)'); g.addColorStop(1, 'rgba(255,225,180,0)'); x.fillStyle = g; x.fillRect(0, 0, W, H); }
  return tex(c, { repeat: true, aniso: 8 });
}

// the self-healing cutting mat: deep blue-teal, fine grid, ruler ticks and numbers, angle guides, light wear
export function matTexture(wu, du, ppu = 180) {
  const W = Math.round(wu * ppu), H = Math.round(du * ppu), [c, x] = canvas(W, H);
  const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#1f7ea6'); g.addColorStop(1, '#1a6f97');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  // fine mottling
  for (let i = 0; i < 9000; i++) { x.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,.035)' : 'rgba(0,20,40,.05)'; x.fillRect(rnd() * W, rnd() * H, 2 + rnd() * 3, 2 + rnd() * 3); }
  const m = 0.42 * ppu; // border band
  const line = (x0, y0, x1, y1, a, w = 1) => { x.strokeStyle = `rgba(225,245,255,${a})`; x.lineWidth = w; x.beginPath(); x.moveTo(x0, y0); x.lineTo(x1, y1); x.stroke(); };
  // grid: quarter units faint, whole units brighter
  for (let u = 0; u * ppu / 4 <= W - 2 * m + 1; u++) { const X = m + u * ppu / 4; line(X, m, X, H - m, u % 4 ? 0.1 : 0.26, u % 4 ? 1 : 1.6); }
  for (let u = 0; u * ppu / 4 <= H - 2 * m + 1; u++) { const Y = m + u * ppu / 4; line(m, Y, W - m, Y, u % 4 ? 0.1 : 0.26, u % 4 ? 1 : 1.6); }
  // 45° angle guides from two corners and a protractor arc
  line(m, H - m, m + (H - 2 * m), m, 0.12, 1.2);
  line(W - m, H - m, W - m - (H - 2 * m), m, 0.12, 1.2);
  for (const r of [1.5, 2.5]) { x.strokeStyle = 'rgba(225,245,255,.12)'; x.lineWidth = 1.2; x.beginPath(); x.arc(m, H - m, r * ppu, -Math.PI / 2, 0); x.stroke(); }
  // border ruler: ticks every quarter unit, numbers every unit
  x.fillStyle = 'rgba(225,245,255,.55)'; x.font = `${Math.round(ppu * 0.14)}px "Lilita One", system-ui, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
  for (let u = 0, X = m; X <= W - m + 1; u++, X = m + u * ppu / 4) {
    const L = u % 4 ? ppu * 0.07 : ppu * 0.15;
    line(X, m - L, X, m, 0.5, 1.2); line(X, H - m, X, H - m + L, 0.5, 1.2);
    if (!(u % 4) && u) x.fillText(String(u / 4), X, m - ppu * 0.26);
  }
  for (let u = 0, Y = m; Y <= H - m + 1; u++, Y = m + u * ppu / 4) {
    const L = u % 4 ? ppu * 0.07 : ppu * 0.15;
    line(m - L, Y, m, Y, 0.5, 1.2); line(W - m, Y, W - m + L, Y, 0.5, 1.2);
    if (!(u % 4) && u) x.fillText(String(u / 4), m - ppu * 0.26, Y);
  }
  // a frame line around the work area
  x.strokeStyle = 'rgba(225,245,255,.4)'; x.lineWidth = 2; x.strokeRect(m, m, W - 2 * m, H - 2 * m);
  // faint old cut marks
  for (let i = 0; i < 14; i++) { const X = m + rnd() * (W - 2 * m), Y = m + rnd() * (H - 2 * m), a = rnd() * Math.PI, L = ppu * (0.3 + rnd() * 0.9); line(X, Y, X + Math.cos(a) * L, Y + Math.sin(a) * L, 0.06, 1); }
  return tex(c, { aniso: 8 });
}

// a printed circuit board: muted green, copper traces, gold pads, vias and white silkscreen
export function pcbTexture(wu, du, ppu = 320, pads = [], mark = null) {
  const W = Math.round(wu * ppu), H = Math.round(du * ppu), [c, x] = canvas(W, H);
  x.fillStyle = '#2f7a4c'; x.fillRect(0, 0, W, H);
  for (let i = 0; i < 2500; i++) { x.fillStyle = 'rgba(0,30,10,.06)'; x.fillRect(rnd() * W, rnd() * H, 2, 2); }
  // traces: right-angled runs with 45° corners
  x.lineCap = 'round'; x.lineJoin = 'round';
  for (let i = 0; i < 70; i++) {
    let X = rnd() * W, Y = rnd() * H;
    x.strokeStyle = rnd() < 0.7 ? 'rgba(120,200,140,.55)' : 'rgba(200,170,90,.5)'; x.lineWidth = 2 + rnd() * 3;
    x.beginPath(); x.moveTo(X, Y);
    for (let s = 0; s < 3; s++) {
      const L = 30 + rnd() * 160, dir = Math.floor(rnd() * 4);
      if (dir === 0) X += L; else if (dir === 1) X -= L; else if (dir === 2) Y += L; else Y -= L;
      const d = 12; x.lineTo(X + (rnd() < 0.5 ? d : -d), Y + (rnd() < 0.5 ? d : -d)); x.lineTo(X, Y);
    }
    x.stroke();
    x.fillStyle = '#d9b45a'; x.beginPath(); x.arc(X, Y, 4, 0, Math.PI * 2); x.fill();
  }
  // vias
  for (let i = 0; i < 160; i++) { const X = rnd() * W, Y = rnd() * H; x.fillStyle = '#caa24e'; x.beginPath(); x.arc(X, Y, 3.2, 0, Math.PI * 2); x.fill(); x.fillStyle = '#1d4a2e'; x.beginPath(); x.arc(X, Y, 1.4, 0, Math.PI * 2); x.fill(); }
  // gold contact pads (button and d-pad contacts) with interleaved fingers
  for (const p of pads) {
    const X = (p.x / wu + 0.5) * W, Y = (p.z / du + 0.5) * H, R = p.r * ppu;
    x.fillStyle = '#e2bb55'; x.beginPath(); x.arc(X, Y, R, 0, Math.PI * 2); x.fill();
    x.strokeStyle = '#2f7a4c'; x.lineWidth = Math.max(2, R * 0.1);
    for (let k = -3; k <= 3; k++) { x.beginPath(); x.moveTo(X - R * 0.8, Y + k * R * 0.22); x.lineTo(X + R * 0.8, Y + k * R * 0.22); x.stroke(); }
    x.strokeStyle = 'rgba(255,255,255,.7)'; x.lineWidth = 2; x.beginPath(); x.arc(X, Y, R + 6, 0, Math.PI * 2); x.stroke();
  }
  // silkscreen
  x.fillStyle = 'rgba(245,250,245,.8)'; x.font = `${Math.round(ppu * 0.07)}px monospace`;
  x.fillText('PP-8  REV.B', W * 0.06, H * 0.97);
  for (const [t, X, Y] of [['U1', 0.62, 0.86], ['U2', 0.16, 0.84], ['C4', 0.4, 0.62], ['J1', 0.38, 0.44], ['J2', 0.6, 0.44], ['BT1', 0.12, 0.47]]) x.fillText(t, X * W, Y * H);
  // the maker's mark, printed small in the silkscreen like a real board's credit: only seen with the case open
  if (mark) { x.save(); x.font = `${Math.round(ppu * (mark.size ?? 0.055))}px monospace`; x.textAlign = mark.align ?? 'left'; x.fillText(mark.text, mark.x * W, mark.y * H); x.restore(); }
  x.strokeStyle = 'rgba(245,250,245,.55)'; x.lineWidth = 2; x.strokeRect(4, 4, W - 8, H - 8);
  return tex(c, { aniso: 8 });
}

// a transparent printed decal: `draw(ctx, W, H)` paints it
export function decalTexture(W, H, draw) {
  const [c, x] = canvas(W, H);
  draw(x, W, H);
  return tex(c, { aniso: 8 });
}

// a printed decal lying flat on a surface at height y (never picked, never framed): `draw(ctx, W, H)` paints it
export function decalMesh(w, d, ppu, draw, y = 0) {
  const t = decalTexture(Math.round(w * ppu), Math.round(d * ppu), draw);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, depthWrite: false }));
  m.position.y = y; m.userData.fx = true; m.raycast = () => {};
  return m;
}

// a soft smudge of dust: mottled grey-brown, feathered edges
export function dustTexture(size = 128) {
  const [c, x] = canvas(size, size);
  for (let i = 0; i < 26; i++) {
    const X = size * (0.25 + rnd() * 0.5), Y = size * (0.25 + rnd() * 0.5), R = size * (0.12 + rnd() * 0.22);
    const g = x.createRadialGradient(X, Y, 0, X, Y, R);
    g.addColorStop(0, `rgba(${150 + rnd() * 30},${135 + rnd() * 25},${110 + rnd() * 20},.5)`); g.addColorStop(1, 'rgba(150,135,110,0)');
    x.fillStyle = g; x.fillRect(0, 0, size, size);
  }
  for (let i = 0; i < 160; i++) { x.fillStyle = `rgba(90,75,60,${0.2 + rnd() * 0.3})`; const r = 0.6 + rnd() * 1.4; x.beginPath(); x.arc(size * (0.2 + rnd() * 0.6), size * (0.2 + rnd() * 0.6), r, 0, Math.PI * 2); x.fill(); }
  return tex(c);
}

// cracked glass: white fracture lines radiating from an impact point
export function crackTexture(size = 512) {
  const [c, x] = canvas(size, size);
  const cx = size * 0.62, cy = size * 0.38;
  x.lineCap = 'round';
  for (let i = 0; i < 9; i++) {
    let a = (i / 9) * Math.PI * 2 + rnd() * 0.4, X = cx, Y = cy;
    x.beginPath(); x.moveTo(X, Y);
    for (let s = 0; s < 6; s++) { a += (rnd() - 0.5) * 0.5; X += Math.cos(a) * size * 0.09; Y += Math.sin(a) * size * 0.09; x.lineTo(X, Y); }
    x.strokeStyle = 'rgba(255,255,255,.85)'; x.lineWidth = 2.2; x.stroke();
  }
  for (const r of [0.05, 0.11]) { x.beginPath(); for (let k = 0; k <= 12; k++) { const a = k / 12 * Math.PI * 2, R = size * r * (0.8 + rnd() * 0.4); k ? x.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R) : x.moveTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); } x.strokeStyle = 'rgba(255,255,255,.6)'; x.lineWidth = 1.6; x.stroke(); }
  const g = x.createRadialGradient(cx, cy, 0, cx, cy, size * 0.08); g.addColorStop(0, 'rgba(255,255,255,.5)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, size, size);
  return tex(c);
}

// add the faint triplanar grain (object space) to a standard material
function addGrain(m, grain, amt, roughVar, scale) {
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { uGrain: { value: grain }, uGrainAmt: { value: amt }, uRoughVar: { value: roughVar }, uGrainScale: { value: scale } });
    sh.vertexShader = 'varying vec3 vGrainP; varying vec3 vGrainN;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vGrainP = position; vGrainN = normal;');
    sh.fragmentShader = `uniform sampler2D uGrain; uniform float uGrainAmt; uniform float uRoughVar; uniform float uGrainScale; varying vec3 vGrainP; varying vec3 vGrainN;
      float grainAt() { vec3 w = abs(normalize(vGrainN)) + 0.001; w /= (w.x + w.y + w.z); vec3 p = vGrainP * uGrainScale;
        return texture2D(uGrain, p.yz).r * w.x + texture2D(uGrain, p.xz).r * w.y + texture2D(uGrain, p.xy).r * w.z; }\n` + sh.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>\n float gN = grainAt(); diffuseColor.rgb *= 1.0 + (gN - 0.5) * uGrainAmt;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = clamp(roughnessFactor + (gN - 0.5) * uRoughVar, 0.03, 1.0);');
  };
  m.customProgramCacheKey = () => 'grain';
  return m;
}

export function makeMaterials() {
  const grain = grainTexture();
  const std = (o, g) => addGrain(new THREE.MeshStandardMaterial({ vertexColors: true, ...o }), grain, ...g);
  const M = {
    plastic: std({ roughness: 0.46, metalness: 0 }, [0.05, 0.14, 7]),        // satin ABS shells
    gloss: std({ roughness: 0.24, metalness: 0 }, [0.03, 0.08, 7]),          // hard glossy keys, bezels
    rubber: std({ roughness: 0.88, metalness: 0 }, [0.08, 0.08, 10]),        // soft pads, grips
    metal: std({ roughness: 0.3, metalness: 0.9 }, [0.06, 0.2, 14]),         // screws, shafts, pins
    pcb: std({ roughness: 0.55, metalness: 0 }, [0.04, 0.1, 9]),             // board edges, components
    worn: std({ roughness: 0.66, metalness: 0.3 }, [0.1, 0.18, 12]),         // old, dull, tarnished metal (worn-out gears)
  };
  M.glass = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.16, depthWrite: false, envMapIntensity: 1.6 });
  M.solid = new Set(['plastic', 'gloss', 'rubber', 'metal', 'pcb', 'worn'].map(k => M[k]));
  return M;
}
