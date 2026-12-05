// Fix It Up! — the workshop: the bench is the home screen and the collection. Broken objects wait on the table;
// tap one and it moves onto the repair mat, the tools arrive and the repair begins. Fixed, it goes back to its
// spot working, so over time the bench turns from broken things into a row of repaired ones.
import { THREE } from './kit.js';
import { Engine, V, ease } from './engine.js';
import { Repair } from './repair.js';
import { audio } from './audio.js';
import { sfx } from './sfx.js';
import { haptics } from './haptics.js';
import { poki } from './poki.js';
import { LEVELS } from './levels/index.js';
import { buildWorkshop, layoutDecor, writeTitle, CARD_W } from './workshop.js';
import { decalTexture } from './materials.js';
import { makeJournal } from './journal.js';
import { LANGS, detect, setLang, prepare, lang } from './i18n.js';
import { relang as relangLetter } from './levels/letter.js';
import { perf } from './perf.js';

performance.mark('fx:main');
const $ = id => document.getElementById(id);
const qs = new URLSearchParams(document.documentElement.hasAttribute('data-poki-build') ? '' : location.search);
// A Poki build carries a build stamp (see build.sh): each build keeps its own save, so a new upload always starts
// fresh at the first object, and older builds' saves are cleared away
const BUILD = document.documentElement.dataset.saveBuild;
const KEY = 'fixitup.v1' + (BUILD ? '.' + BUILD : '');
try { if (BUILD) for (const k of Object.keys(localStorage)) if (k.startsWith('fixitup.v1') && k !== KEY) localStorage.removeItem(k); } catch (_) {}
const save = Object.assign({ fixed: {}, music: true, sfx: true }, JSON.parse(localStorage.getItem(KEY) || '{}'));
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (_) {} };
if (qs.has('reset')) { save.fixed = {}; delete save.arrived; delete save.order; store(); }

// ---------- workshop progression ----------
// Only the first object is ready at first; the rest wait locked. Each first-time repair brings the next one in the queue, set down at
// the right-hand end of the bench, which simply grows: nothing is locked away, nothing moves to a shelf.
// Everything is keyed by each level's stable id, so later content updates never reset anyone's workshop.
const ORDER = LEVELS.filter(level => !level.ending).map(level => level.id);   // left to right along the bench
const [firstRepair, ...QUEUE] = ORDER;
const START = [firstRepair];
const ENDING = LEVELS.find(level => level.ending)?.id;
const allFixed = () => ORDER.every(id => save.fixed[id]);
const byId = id => LEVELS.findIndex(l => l.id === id);
const known = id => byId(id) >= 0;
const rank = id => { const k = ORDER.indexOf(id); return k < 0 ? ORDER.length + save.arrived.indexOf(id) : k; };
(function migrate() {
  // The envelope could already be in a ten-level save. Keep the player's letter state
  // while taking the envelope off the bench until the expanded journey is finished.
  if (!Array.isArray(save.arrived)) save.arrived = [];
  if (!allFixed()) save.arrived = save.arrived.filter(id => id !== ENDING);
  save.order ??= {};
  let n = Object.keys(save.order).length;
  for (const id of Object.keys(save.fixed)) if (save.order[id] == null) save.order[id] = n++;
  // every first-time repair owes one arrival; objects not built in this version wait until they are
  const owed = [...START, ...QUEUE.slice(0, ORDER.filter(id => save.fixed[id]).length)];
  for (const id of owed) admit(id);
  // the old display shelf and numbered bench spots are gone: everything now sits along the one long bench
  delete save.shelf; delete save.spot;
  store();
})();
function admit(id) { if (!save.arrived.includes(id)) save.arrived.push(id); }
// the ending: once every object on the journey is repaired, an envelope comes to the end of the bench
if (known(ENDING) && allFixed() && !save.arrived.includes(ENDING)) { admit(ENDING); store(); }
// testing: ?debug&level=N brings that object onto the bench first if it has not arrived yet
if (qs.has('debug') && qs.has('level')) { const id = LEVELS[(+qs.get('level') || 1) - 1]?.id; if (id && !save.arrived.includes(id)) { admit(id); store(); } }
// every object has its place on the bench from the start: the ones that have not arrived yet wait there faded
// (recognisable, but plainly not ready), and come to life when the journey reaches them
const benchIds = () => [...new Set([...ORDER, ...save.arrived])].filter(known).sort((a, b) => rank(a) - rank(b));
const arrivedLevels = () => benchIds().filter(id => save.arrived.includes(id)).map(byId);
const lockedLevels = () => benchIds().filter(id => !save.arrived.includes(id)).map(byId);

const E = new Engine($('c'));
perf.mark('engine');
if (qs.has('debug')) window.E = E;
audio.musicOn = save.music; audio.sfxOn = save.sfx;
poki.onAd = on => { audio.setAd(on); E.holdQuality(on); };
const workshop = buildWorkshop(E);
perf.mark('workshop');

const isFixed = l => !!save.fixed[l.id];
let mode = 'boot';
let runner = null;
let active = -1;                 // the level on the mat
const stations = [];             // one per level, resting at its spot on the table
const station = () => stations[active];
if (qs.has('debug')) window.dbg = { E, get BENCH() { return BENCH; }, navFocus: s => navFocus(s), get nav() { return nav; }, get trail() { return trail; }, get station() { return station(); }, get runner() { return runner; }, stations, select: i => select(i), async arriveEnding() { for (const id of ORDER) save.fixed[id] = true; store(); showHome(); await arriveEnding(); showHome({ guide: true }); }, sp(name) { const o = station().ctx.nodes[name]; const p = E.toScreen(E.bounds([o]).getCenter(V())); return [Math.round(p.x), Math.round(p.y)]; } };

// ---------- the bench: one long table, the objects set down along it in journey order ----------
const Y = V(0, 1, 0);
// The same zigzag of two rows, with the same spacing, on every screen: a narrow phone simply shows less of the
// bench at once and scrolls further. dx is the step along the bench between neighbours; the first four are
// centred on the mat. `half` and z0/z1 are the strip of bench the home camera frames (from just behind the back
// row to the name on the mat; top/zt the highest point to keep in view). At home the mat slides forward by matZ so
// the front row never stands on it. A phone shows about one object and its neighbours, and the bench scrolls.
const ROWS = { dx: 3.5, rows: [-5.5, -6.7] };      // a gentle zigzag, so the row takes little height
const BENCH = {
  land: { ...ROWS, half: 2.6, z0: -7.95, top: 0.9, zt: -7.6, z1: -1.25, matZ: 0.2, pol: 0.62 },
  tall: { ...ROWS, half: 1.7, z0: -7.95, top: 0.6, zt: -7.95, z1: -0.3, matZ: 0.4, pol: 0.55 },
};
const TURNS = [0.07, -0.05, -0.04, 0.06, -0.06, 0.05, -0.03, 0.04, -0.07, 0.03];   // never quite square to the table
const benchOf = (portrait = E.portrait) => (portrait ? BENCH.tall : BENCH.land);
function spotOf(id, portrait = E.portrait) {
  const B = benchOf(portrait), ids = benchIds();
  let k = ids.indexOf(id); if (k < 0) k = ids.length;
  const dz = LEVELS[byId(id)]?.benchDz ?? 0;
  return { k, x: (k - 1.5) * B.dx, z: B.rows[k % B.rows.length] + dz, ry: TURNS[k % TURNS.length] };
}
function placeOf(i) {
  const s = spotOf(LEVELS[i].id);
  return { pos: V(s.x, 0, s.z), quat: new THREE.Quaternion().setFromAxisAngle(Y, s.ry), scale: LEVELS[i].benchScale ?? 1, k: s.k };   // big objects sit a little smaller on the bench
}
function benchSpan() {
  const xs = benchIds().map(id => spotOf(id).x);
  return xs.length ? { x0: Math.min(...xs), x1: Math.max(...xs) } : { x0: 0, x1: 0 };
}
// the next recommended repair: the first unfinished object along the journey
const nextUp = () => arrivedLevels().find(i => !save.fixed[LEVELS[i].id]);

function buildStation(i, fixed, locked = false, delivery) {
  const level = LEVELS[i], t0 = performance.now();
  const ctx = level.build(E, fixed, delivery);
  for (const [k, o] of Object.entries(ctx.nodes)) if (o?.isObject3D && !o.name) o.name = k;
  // strong soft contact shadows under each resting object, sized from its footprint
  const blobs = [];
  for (const k of ctx.shadows ?? ['main']) {
    const o = ctx.nodes[k]; if (!o) continue;
    o.updateWorldMatrix(true, true);
    const b = E.bounds([o]).clone(), sz = b.getSize(V()), c = o.worldToLocal(b.getCenter(V()));
    const m = E.contactShadow(o, sz.x * 1.25 + 0.25, sz.z * 1.18 + 0.25, 0.5);
    m.position.x = c.x; m.position.z = c.z; m.position.y = 0.024 - o.getWorldPosition(V()).y;
    blobs.push(m);
  }
  ctx.blobs = blobs;
  ctx.az = 0;
  ctx.lay = (x = 0, y = 0, z = 0) => V(x, y, z).applyAxisAngle(Y, ctx.az);
  const group = new THREE.Group();
  group.add(ctx.root);
  const pl = placeOf(i);
  group.position.copy(pl.pos); group.quaternion.copy(pl.quat); group.scale.setScalar(pl.scale);
  E.scene.add(group);
  // objects outside the view skip their idle animation (the renderer already culls what is off screen): far along
  // the shelf, or off the edge of the frame (the benches beside the mat during a repair). The test uses the object's
  // bounding sphere, padded so a shadow reaching into the frame from just outside still moves with it
  const lb = E.bounds([group]), sph = { c: group.worldToLocal(lb.getCenter(V())), r: lb.getSize(V()).length() * 0.5 / group.scale.x };
  const seen = () => {
    const f = (E._upFrustum ??= { f: new THREE.Frustum(), m: new THREE.Matrix4(), t: -1 });
    if (f.t !== E.time) { f.t = E.time; E.cam.updateMatrixWorld(); f.f.setFromProjectionMatrix(f.m.multiplyMatrices(E.cam.projectionMatrix, E.cam.matrixWorldInverse)); }
    return f.f.intersectsSphere((sph.s ??= new THREE.Sphere()).set(group.localToWorld((sph.w ??= V()).copy(sph.c)), sph.r * group.scale.x * 1.3 + 0.3));
  };
  const up = dt => { if (locked || (nav.on && Math.abs(group.position.x - nav.x) > nav.reach + 3) || !seen()) return; ctx.update?.(dt); };
  E.updaters.add(up);
  const st = (stations[i] = { i, level, ctx, group, fixed, up, locked });
  if ((fixed || locked) && !level.ending) addTick(st);   // a tick once repaired, a padlock while it waits
  if (locked) fade(st, 1);
  perf.span('build ' + level.id, performance.now() - t0);
  return st;
}
// a waiting object stands solid but dusty and faded, like something long in storage: its own copies of the
// materials wash every colour (printed labels and screens too) out towards a warm dusty grey. `fade(st, d)` sets
// how dusty: 1 waiting, 0 its own colours again (it is animated from 1 to 0 as the object arrives)
const DUSTY = `
uniform float uDust;
vec3 dusty(vec3 c) {
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  vec3 g = vec3(l) * vec3(1.03, 0.98, 0.9);                 // a warm grey, not a cold one
  g = mix(g, vec3(0.66, 0.6, 0.52), 0.22);                   // a film of dust: lifted shadows, less contrast
  return mix(c, g, uDust * 0.88);
}
`;
function fade(st, d) {
  st.fadeMats ??= new Map();
  st.group.traverse(o => {
    if (!o.isMesh || o.userData.tick || Array.isArray(o.material)) return;
    o.userData.base ??= o.material;
    const src = o.userData.base;
    let m = st.fadeMats.get(src);
    if (!m) {
      m = src.clone();
      const u = m.userData.dust = { value: 1 }, prev = src.onBeforeCompile;
      m.onBeforeCompile = (sh, r) => {
        prev?.call(m, sh, r);
        sh.uniforms.uDust = u;
        sh.fragmentShader = DUSTY + sh.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n  gl_FragColor.rgb = dusty(gl_FragColor.rgb);');
      };
      m.customProgramCacheKey = () => `${src.customProgramCacheKey?.() ?? ''}|dusty`;
      st.fadeMats.set(src, m);
    }
    m.userData.dust.value = d;
    o.material = d > 0 ? m : src;
  });
}

// ---------- the repaired mark: a little taped paper note with a green tick, lying on the table ----------
// the sticky notes beside objects on the bench: a green tick on a repaired one, a padlock on one still waiting
const noteTex = {};
function tickTexture(kind = 'tick') {
  if (noteTex[kind]) return noteTex[kind];
  return (noteTex[kind] = decalTexture(256, 256, (x, w, h) => {
    const paper = [[34, 52], [118, 44], [204, 50], [212, 128], [206, 214], [126, 220], [40, 212], [44, 132]];
    const path = (dx = 0, dy = 0) => { x.beginPath(); paper.forEach(([a, b], k) => (k ? x.lineTo : x.moveTo).call(x, a + dx, b + dy)); x.closePath(); };
    // a soft shadow on the wood, then the paper
    x.save(); x.filter = 'blur(7px)'; x.fillStyle = 'rgba(60,28,8,.42)'; path(5, 9); x.fill(); x.restore();
    const g = x.createLinearGradient(0, 40, 0, 220); g.addColorStop(0, '#fbf4e4'); g.addColorStop(1, '#efe2c4');
    x.fillStyle = g; path(); x.fill();
    x.lineCap = 'round'; x.lineJoin = 'round';
    if (kind === 'lock') {
      // a hand-drawn padlock in warm brown ink: the shackle, the body with a slight wobble, and the keyhole
      const INK = '#7a4b26';
      x.strokeStyle = INK; x.lineWidth = 15;
      x.beginPath(); x.moveTo(94, 124); x.lineTo(94, 102); x.bezierCurveTo(94, 64, 160, 62, 161, 101); x.lineTo(162, 124); x.stroke();
      x.fillStyle = INK;
      x.beginPath(); x.moveTo(72, 126); x.quadraticCurveTo(128, 120, 184, 125); x.quadraticCurveTo(188, 160, 183, 196); x.quadraticCurveTo(128, 202, 73, 195); x.quadraticCurveTo(68, 160, 72, 126); x.fill();
      x.fillStyle = '#f6edd8';
      x.beginPath(); x.arc(128, 152, 11, 0, Math.PI * 2); x.fill();
      x.beginPath(); x.moveTo(122, 156); x.lineTo(134, 156); x.lineTo(131, 178); x.lineTo(125, 178); x.closePath(); x.fill();
    } else {
      // the green hand-drawn tick
      x.strokeStyle = '#3f9a45'; x.lineWidth = 19;
      x.beginPath(); x.moveTo(74, 132); x.quadraticCurveTo(92, 150, 106, 172); x.quadraticCurveTo(140, 108, 186, 70); x.stroke();
    }
    // a strip of masking tape across the top
    x.save(); x.translate(122, 50); x.rotate(-0.06);
    x.fillStyle = 'rgba(222,200,148,.92)'; x.beginPath();
    x.moveTo(-58, -15); for (let k = 0; k <= 6; k++) x.lineTo(58 + (k % 2 ? -5 : 0), -15 + k * 5); x.lineTo(-58, 15); for (let k = 6; k >= 0; k--) x.lineTo(-58 + (k % 2 ? 5 : 0), -15 + k * 5);
    x.fill(); x.restore();
  }));
}
function addTick(st, pop = false) {
  const { ctx, group } = st, kind = st.locked ? 'lock' : 'tick';
  // beside the object's right side, on the side away from the path that leaves it for the next object
  group.updateWorldMatrix(true, true);
  const b = E.bounds([ctx.root]);
  const B = benchOf(), here = spotOf(st.level.id), nextZ = B.rows[(here.k + 1) % B.rows.length];
  const toFront = nextZ > here.z;
  const at = V(b.max.x + 0.5, 0, toFront ? b.min.z + 0.45 : b.max.z - 0.45);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.95).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: tickTexture(kind), transparent: true, roughness: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  m.position.copy(group.worldToLocal(at)).setY(0.02);
  m.rotation.y = (toFront ? 0.18 : -0.12) - 0.04 + (kind === 'lock' ? 0.1 : 0);
  m.userData.fx = true; m.userData.noBounds = true; m.userData.tick = true; m.raycast = () => {};
  m.renderOrder = 1;
  group.add(m);
  st.tick = m;
  if (pop) { m.scale.setScalar(0.01); E.wait(0.25).then(() => E.tween(0.4, t => m.scale.setScalar(Math.max(0.01, ease.back(t))))); }
}
function dropStation(s) {
  if (!s) return;
  E.updaters.delete(s.up);
  s.ctx.dispose?.();
  for (const group of s.ctx.borrowed ?? []) group.visible = true;
  // a part carried in hand (or the screwdriver standing in a screw) hangs off the scene, not the station:
  // gather it back so it leaves with the station instead of lingering when the level is left and built again
  const inside = o => { for (let p = o; p; p = p.parent) if (p === s.group) return true; return false; };
  for (const o of Object.values(s.ctx.nodes ?? {})) if (o?.isObject3D && o.parent && !inside(o)) s.group.add(o);
  E.scene.remove(s.group);
  s.group.traverse(o => { if (o.isMesh) { o.geometry?.dispose(); if (o.userData.fx && o.material?.map) { if (!Object.values(noteTex).includes(o.material.map)) o.material.map.dispose(); o.material.dispose(); } } });
  s.fadeMats?.forEach(m => m.dispose());
}
function rebuild(i, fixed) { dropStation(stations[i]); return buildStation(i, fixed); }

// ---------- camera framing ----------
// the notch / home indicator on phones, read from CSS env() through a hidden probe
function safe() { const c = getComputedStyle($('safe')); return { t: parseFloat(c.paddingTop) || 0, r: parseFloat(c.paddingRight) || 0, b: parseFloat(c.paddingBottom) || 0, l: parseFloat(c.paddingLeft) || 0 }; }
function homePad() { const s = safe(); return E.portrait ? { top: 74 + s.t, bottom: 12 + s.b, left: 10 + s.l, right: 10 + s.r } : { top: 40 + s.t, bottom: 8 + s.b, left: 12 + s.l, right: 12 + s.r }; }
function playPad() { const s = safe(); return { top: (E.portrait ? 72 : 64) + s.t, bottom: 16 + s.b, left: 12 + s.l, right: 12 + s.r }; }
// ---------- the home camera: a view that slides along the bench ----------
// nav.x is the point of the bench at the centre of the view. The player drags it (mouse or finger, with a little
// inertia), swipes a trackpad or turns the mouse wheel; after a repair it glides by itself to the next object,
// and any touch takes over at once. The mat, with the name printed on it, rides along below the view.
// free: during the move between the bench and the mat the view may stand beyond the usual scroll range, so an object
// at either end of the bench is still centred over its spot on the mat. hold: back home, the view stays just where
// that move left it (no drift back into range) until the player scrolls or the view glides somewhere by itself.
// after a repair: how fast the view climbs back to the bench (speed) and glides along it to the next object (rate)
const QUICK = { speed: 3.6, rate: 3.4 };
const nav = { on: false, x: 0, v: 0, target: null, rate: 2.2, speed: 2.6, drag: false, reach: 6, portrait: null, free: false, hold: false };
const navPts = [V(), V(), V(), V()];
function navRange() {
  const { x0, x1 } = benchSpan();
  const pad = E.pad, vis = Math.max(E.w - pad.left - pad.right, 100) / 2 / Math.max(E.goal.ppu, 1);   // half the view's width on the bench
  nav.reach = vis;
  const m = E.portrait ? 1.15 : 1.7;            // the end objects never sit right at the screen's edge
  let lo = x0 - m + vis, hi = x1 + m - vis;
  if (lo > hi) lo = hi = (x0 + x1) / 2;
  return [lo, hi];
}
const clampNav = x => { const [lo, hi] = navRange(); return Math.min(hi, Math.max(lo, x)); };
function navFocus(snap = false) {
  const B = benchOf(), x = nav.x;
  navPts[0].set(x - B.half, 0, B.z0); navPts[1].set(x + B.half, 0, B.z0); navPts[2].set(x, 0, B.z1); navPts[3].set(x, B.top ?? 1.3, B.zt ?? B.z0 + 1.2);
  E.setFocus(navPts, { az: 0, pol: B.pol, margin: 1.0, persp: true, speed: nav.speed, snap });
}
E.updaters.add(dt => {
  if (!nav.on) return;
  const [lo, hi] = navRange();
  if (nav.target != null) {
    nav.hold = false;
    const t = nav.free ? nav.target : Math.min(hi, Math.max(lo, nav.target));
    nav.x += (t - nav.x) * (1 - Math.exp(-dt * nav.rate));
    if (Math.abs(t - nav.x) < 0.01) { nav.x = t; nav.target = null; nav.rate = 2.2; }
  } else if (!nav.drag) {
    if (nav.v) { nav.x += nav.v * dt; nav.v *= Math.exp(-dt * 3.4); if (Math.abs(nav.v) < 0.03) nav.v = 0; }
    // past either end it eases back, like a soft stop
    if (nav.free || nav.hold) { /* held where the move between bench and mat put it */ }
    else if (nav.x < lo) { nav.x += (lo - nav.x) * (1 - Math.exp(-dt * 9)); if (nav.v < 0) nav.v *= 0.6; }
    else if (nav.x > hi) { nav.x += (hi - nav.x) * (1 - Math.exp(-dt * 9)); if (nav.v > 0) nav.v *= 0.6; }
  }
  navFocus();
});
// the mat follows the view along the bench at home and sits back at the origin for a repair
let matBlend = 1;
// a repair happens on the mat straight in front of the object's spot on the bench (playX along the bench)
let playX = 0;
E.afterCamera = () => { const m = workshop.userData.mat; if (m) { m.position.x = playX + (E.view.aim.x - playX) * matBlend; m.position.z = (benchOf().matZ ?? 0) * matBlend; } layoutJournal(); positionAccent(); };

// ---------- the workshop journal on the mat ----------
// Wide screens: the name of the game on the left of the mat, the journal page (a blueprint of the selected object,
// its name and a nostalgic line) on the right. Tall screens: the name centred as before, the page under it. Both
// ride along with the mat, so they stay put while the bench scrolls. The selected object is the last one the player
// tapped (repaired or not; it is remembered between visits), or the recommended next one before any tap. Only a tap
// changes it: scrolling, finishing a repair or a new object arriving never do.
let homeward = false;           // on the way back to the bench from a repair
let journal = null, selectedId = known(save.sel) && save.arrived.includes(save.sel) ? save.sel : null;
const selectedStation = () => stations.find(s => s && s.level.id === selectedId) ?? null;
function pick(st) {
  if (!st || st.locked) return;
  if (st.level.id !== save.sel) { save.sel = st.level.id; store(); }
  if (st.level.id !== selectedId) { selectedId = st.level.id; journal?.show(st); }
  if (mode === 'home') highlightNext();
}
function layoutJournal() {
  const t = workshop.userData.title;
  if (!journal || !t) return;
  if ((mode === 'home' || homeward) && !E.portrait) {      // (on the way home too: the card fades in as the object flies back)
    const hw = Math.max(E.w / 2 - 16, 100) / Math.max(E.view.ppu, 1);       // half the view's width on the mat
    const tw = Math.min(CARD_W, hw * 0.8), jw = Math.min(4.6, hw * 0.92);
    t.scale.setScalar(tw / CARD_W); t.position.set(-hw * 0.5, 0.0195, -2.45);
    journal.mesh.scale.setScalar(jw / 4.6); journal.mesh.position.set(hw * 0.5, 0.0195, -2.35);
  } else if (E.portrait) journal.mesh.scale.setScalar(1), journal.mesh.position.set(0, 0.0195, -1.36);
  journal.sync(t.material.opacity, t.visible);
}
E.updaters.add(() => { journal?.setForm(E.portrait ? 'tall' : 'wide', selectedStation()); });
// if the selected object is not on screen (a narrow window, a turned phone), glide the bench to it
function keepSelectedInView() {
  const st = selectedStation();
  if (!st || mode !== 'home') return;
  const r = screenBox(st.ctx.root), p = E.pad;
  if (r.x0 < p.left || r.x1 > E.w - p.right) nav.target = st.group.position.x;
}
function blendMat(to, dur) { const from = matBlend; return E.tween(dur, t => { matBlend = from + (to - from) * t; }, ease.inOut); }
const stationX = i => placeOf(i).pos.x;
// frame the bench (snap: at once). `at` is a point along the bench to glide to (or to start at, with snap);
// `speed`: how quickly the view climbs back from the mat
function homeFocus(snap = false, at = null, speed = 2.6) {
  E.setPad(homePad());
  layoutDecor(workshop, E.portrait, benchSpan());
  const fromPlay = !nav.on;
  nav.on = true; nav.portrait = E.portrait;
  if (snap) {
    navFocus(true);                                  // settles the zoom first, which sets how far the view can go
    nav.x = clampNav(at ?? nav.x); nav.target = null; nav.v = 0;
    navFocus(true);
    matBlend = 1;
    return;
  }
  if (at != null) nav.target = at;
  if (fromPlay) { nav.speed = speed; blendMat(1, 0.9 * 2.6 / speed); }
  navFocus();
}
function viewFor(v = {}) {
  const p = E.portrait;
  return {
    az: (p ? v.azPortrait : undefined) ?? v.az ?? 0,
    pol: (p ? v.polPortrait : undefined) ?? v.pol ?? 0.42,
    ...(v.persp ? { persp: true } : {}),
  };
}

// ---------- home: the bench ----------
// the name on the mat belongs to the bench view: it fades away while an object is being repaired
let titleFade = 0;
function showTitle(on, snap = false) {
  const t = workshop.userData.title; if (!t) return;
  const m = t.material, from = m.opacity, to = on ? 1 : 0, id = ++titleFade;
  if (snap) { m.opacity = to; t.visible = on; return; }
  t.visible = true;
  E.tween(0.45, k => { if (id === titleFade) m.opacity = from + (to - from) * k; }).then(() => { if (id === titleFade) t.visible = on; });
}

function showHome({ snap = false, guide = false } = {}) {
  mode = 'home'; homeward = false;
  setTimeout(prepareJournal, 1500);         // any sketch not traced yet (a station rebuilt, a new one arrived)
  showTitle(true, snap);
  active = -1;
  poki.stop();
  document.body.dataset.mode = 'home';
  $('hud').classList.add('hidden');
  $('home').classList.remove('hidden');
  hideRefix();
  for (const i of arrivedLevels()) { const l = LEVELS[i]; if (later?.has(i)) continue; if (!stations[i] || stations[i].locked || stations[i].fixed !== isFixed(l)) rebuild(i, isFixed(l)); }
  for (const i of lockedLevels()) if (!stations[i] && !later?.has(i)) buildStation(i, false, true);
  for (const st of stations) if (st) st.group.visible = true;
  // until the player has tapped something, the recommended next object is the selected one
  const n = nextUp(), ids = arrivedLevels();
  if (!selectedStation() || selectedStation().locked) selectedId = LEVELS[n ?? ids.at(-1) ?? 0]?.id ?? null;
  if (guide && n != null && stations[n]) pick(stations[n]);     // after a repair the view glides on to the next one: it is the selected one now
  const sel = selectedStation();
  // opening the game the view starts at the selected object; after a repair it glides on to the next unfinished one
  const goal = snap ? (sel ? sel.group.position.x : 0) : n != null ? stationX(n) : sel?.group.position.x ?? 0;
  homeFocus(snap, snap || guide ? goal : null);
  buildTrail(); showTrail(true);
  journal?.show(sel, snap);
  if (snap) E.wait(0.15).then(keepSelectedInView);
  E.onResize = () => {
    if (mode !== 'home') return;
    // keep the same stretch of the bench in view when the layout changes between wide and tall
    const k = nav.x / benchOf(nav.portrait ?? E.portrait).dx + 1.5;
    stations.forEach((s, i) => { if (!s) return; const pl = placeOf(i); s.group.position.copy(pl.pos); s.group.quaternion.copy(pl.quat); s.group.scale.setScalar(pl.scale); if (s.tick) { s.group.remove(s.tick); s.tick.material.dispose(); s.tick = null; addTick(s); } });
    homeFocus(true, (k - 1.5) * benchOf().dx);
    buildTrail(); showTrail(true);
    highlightNext(true);
    keepSelectedInView();
  };
  E.handler = homeHandler();
  highlightNext();
  scheduleHomeHint();
}

// ---------- the dotted route along the bench, with the journey's numbers ----------
// Built from where the objects actually stand: each stretch leaves an object towards the next row and comes in to
// the next object from its left, in small evenly spaced ivory dashes with a little arrowhead, printed flat on the
// wood (lit like the wood, no shadow of its own, no glow).
const trail = { group: new THREE.Group(), geos: [], nums: [] };
trail.group.userData.noBounds = true;
E.scene.add(trail.group);
const trailMat = new THREE.MeshStandardMaterial({ color: 0xf3e6c8, roughness: 0.95, metalness: 0, transparent: true, opacity: 0.78, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
const trailFaint = trailMat.clone(); trailFaint.opacity = 0.3;
function numberTexture(n) {
  return decalTexture(128, 128, (x, w, h) => {
    // a small cream paper disc with a hand-drawn rim and the number in the UI's handwriting
    x.save(); x.filter = 'blur(4px)'; x.fillStyle = 'rgba(60,28,8,.35)'; x.beginPath(); x.ellipse(w / 2 + 3, h / 2 + 5, 46, 44, 0, 0, Math.PI * 2); x.fill(); x.restore();
    x.fillStyle = '#f7eedb'; x.beginPath();
    for (let k = 0; k <= 24; k++) { const a = k / 24 * Math.PI * 2, r = 45 + Math.sin(a * 3 + n) * 1.6; x[k ? 'lineTo' : 'moveTo'](w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r); }
    x.fill();
    x.strokeStyle = 'rgba(74,51,36,.7)'; x.lineWidth = 3.5; x.beginPath(); x.arc(w / 2, h / 2, 39, 0.3, Math.PI * 2 - 0.2); x.stroke();
    x.fillStyle = '#4a3324'; x.font = `700 ${n > 9 ? 50 : 62}px Kalam, cursive`; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(String(n), w / 2 + 1, h / 2 + 5);
  });
}
function clearTrail() {
  trail.geos?.forEach(g => g.dispose()); trail.geos = [];
  for (const m of trail.nums) { m.geometry.dispose(); m.material.map.dispose(); m.material.dispose(); }
  trail.nums = [];
  trail.group.clear();
}
function buildTrail() {
  clearTrail();
  const list = benchIds().map(byId).map(i => stations[i]).filter(Boolean);
  const fp = list.map(st => { st.group.updateWorldMatrix(true, true); const b = E.bounds([st.ctx.root]).clone(); return { b, c: b.getCenter(V()).setY(0), z: placeOf(st.i).pos.z }; });
  // two batches: the route so far, and a fainter one on to the objects still waiting
  const sets = [{ pos: [], idx: [], mat: trailMat }, { pos: [], idx: [], mat: trailFaint }];
  let pos, idx;
  const Yd = 0.006;
  // one dash: a short flat strip centred on p, along dir
  const dash = (p, dir, len, wid) => {
    const d = V(dir.x, 0, dir.z).normalize(), sx = -d.z * wid / 2, sz = d.x * wid / 2, ax = d.x * len / 2, az = d.z * len / 2, q = pos.length / 3;
    pos.push(p.x - ax - sx, Yd, p.z - az - sz, p.x + ax - sx, Yd, p.z + az - sz, p.x + ax + sx, Yd, p.z + az + sz, p.x - ax + sx, Yd, p.z - az + sz);
    idx.push(q, q + 2, q + 1, q, q + 3, q + 2);
  };
  // a chevron: two arms of equal length and width meeting in a mitred point at `tip`, opening back along -dir
  const chevron = (tip, dir, arm = 0.24, wid = 0.05, half = 0.62) => {
    const t = V(dir.x, 0, dir.z).normalize(), nrm = V(-t.z, 0, t.x);
    const inner = tip.clone().addScaledVector(t, -wid / Math.sin(half));        // where the inside edges meet
    for (const sgn of [-1, 1]) {
      const d = t.clone().multiplyScalar(-Math.cos(half)).addScaledVector(nrm, sgn * Math.sin(half));
      const m = V(-d.z, 0, d.x); if (m.dot(nrm) * sgn > 0) m.negate();       // across the arm, towards the axis
      const o1 = tip.clone().addScaledVector(d, arm), i1 = o1.clone().addScaledVector(m, wid);
      const q = pos.length / 3;
      for (const p of [tip, o1, i1, inner]) pos.push(p.x, Yd, p.z);
      idx.push(q, q + 1, q + 2, q, q + 2, q + 3, q, q + 2, q + 1, q, q + 3, q + 2);   // both windings: never culled
    }
  };
  for (let k = 0; k + 1 < fp.length; k++) {
    ({ pos, idx } = sets[list[k + 1].locked ? 1 : 0]);
    const a = fp[k], b = fp[k + 1], up = rank(list[k].level.id) % 2 ? 1 : -1;
    // A tall cabinet can sit forward of its row. Stagger the arrow anchors
    // there so the route still alternates between its original two curves.
    const levelDepth = Math.abs(b.z - a.z) < 0.2;
    // out of the object's back (or front) edge, a little right of centre; into the next one's left side
    const p0 = levelDepth
      ? V(a.b.max.x + 0.16, 0, a.c.z - up * 0.4)
      : V(a.c.x + (a.b.max.x - a.c.x) * 0.35, 0, (up < 0 ? a.b.min.z : a.b.max.z) + up * 0.3);
    const p3 = V(b.b.min.x - (levelDepth ? 0.51 : 0.38), 0, b.c.z + (levelDepth ? up * 0.22 : 0));
    const dx = p3.x - p0.x, dz = p3.z - p0.z;
    const curve = new THREE.CubicBezierCurve3(p0, p0.clone().add(V(0, 0, dz * 0.62)), p3.clone().add(V(-dx * 0.6, 0, 0)), p3);
    // dashes stop a clear gap short of the arrowhead
    const len = curve.getLength(), end = len - 0.36, step = 0.2, n = Math.max(2, Math.round((end - 0.08) / step) + 1);
    for (let j = 0; j < n; j++) { const u = (0.08 + j * (end - 0.08) / (n - 1)) / len; dash(curve.getPointAt(u), curve.getTangentAt(u), 0.11, 0.05); }
    // the arrowhead: one symmetric chevron with a sharp tip, its arms as thick as the dashes, pointing at the next object
    chevron(p3.clone().addScaledVector(curve.getTangentAt(1).setY(0).normalize(), 0.06), curve.getTangentAt(1));
  }
  trail.geos = [];
  for (const { pos, idx, mat } of sets) {
    if (!idx.length) continue;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, k) => (k % 3 === 1 ? 1 : 0)), 3));
    g.setIndex(idx);
    const m = new THREE.Mesh(g, mat);
    m.receiveShadow = true; m.renderOrder = 1; m.userData.fx = true; m.raycast = () => {};
    trail.group.add(m); trail.geos.push(g);
  }
  // the numbers: by each object's front-left corner, where the object never hides them and the route coming in
  // (which arrives level with the object's middle) passes above
  fp.forEach((f, k) => {
    if (list[k].level.ending) return;          // the envelope is not a repair: no number
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.56).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: numberTexture(rank(list[k].level.id) + 1), transparent: true, opacity: list[k].locked ? 0.45 : 1, roughness: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    m.position.set(f.b.min.x - 0.28, 0.012, Math.min(f.b.max.z - 0.1, -4.05));   // never on the mat
    m.rotation.y = (k % 2 ? 0.08 : -0.1);
    m.renderOrder = 1; m.userData.fx = true; m.raycast = () => {};
    trail.group.add(m); trail.nums.push(m);
  });
}
function showTrail(on) { trail.group.visible = on; }
// ---------- the selected object: white outline, soft glow, gentle pulse, a few yellow marker strokes ----------
// Only this one object is lit, repaired or not (the recommended next one until the player taps another); locked
// objects can't be selected.
let lit = null;
const haloTex = decalTexture(128, 128, (x, w, h) => { const g = x.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); g.addColorStop(0, 'rgba(255,246,214,1)'); g.addColorStop(0.55, 'rgba(255,240,200,.45)'); g.addColorStop(1, 'rgba(255,236,190,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); });
function unlight() {
  if (lit) {
    E.glow(lit.ctx.root, false);
    if (lit.halo) { lit.halo.removeFromParent(); lit.halo.geometry.dispose(); lit.halo.material.dispose(); lit.halo = null; }
    lit = null;
  }
  $('accent').classList.add('hidden');
}
function highlightNext(force = false) {
  const i = nextUp(), sel = selectedStation(), st = sel && !sel.locked ? sel : i != null ? stations[i] : null;
  if (lit === st && !force) return;
  unlight();
  if (!st || mode !== 'home') return;
  lit = st;
  E.glow(st.ctx.root, true);
  // a soft warm glow on the wood around it
  st.group.updateWorldMatrix(true, true);
  const b = E.bounds([st.ctx.root]), sz = b.getSize(V()), c = st.group.worldToLocal(b.getCenter(V()));
  const s = st.group.scale.x;
  const m = new THREE.Mesh(new THREE.PlaneGeometry((sz.x + 1.4) / s, (sz.z + 1.4) / s).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: haloTex, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false }));
  m.position.set(c.x, 0.008 / s, c.z); m.renderOrder = 0;
  m.userData.fx = true; m.userData.noBounds = true; m.raycast = () => {};
  st.group.add(m); st.halo = m;
  $('accent').classList.remove('hidden');
}
E.updaters.add(() => {
  if (!lit || mode !== 'home') return;
  if (lit.halo) lit.halo.material.opacity = 0.22 + 0.1 * Math.sin(E.time * 3.2);
});

function positionAccent() {
  if (!lit || mode !== 'home') return;
  const el = $('accent');
  el.classList.toggle('short-strokes', !!lit.level.shortAccent);
  const portraitPart = E.portrait && lit.ctx.nodes[lit.level.portraitAccentPart];
  if (portraitPart) {
    const monitor = screenBox(portraitPart);
    const settings = $('hSet').getBoundingClientRect();
    const x = Math.max(0, Math.min(monitor.x1 + 2, E.w - 42));
    let y = Math.max(4, monitor.y0 - 10);
    if (x < settings.right + 6 && x + 42 > settings.left - 6
      && y < settings.bottom + 6 && y + 42 > settings.top - 6) {
      y = settings.bottom + 6;
    }
    el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    return;
  }
  const at = lit.level.accentAt;
  const anchor = at ? E.toScreen(lit.group.localToWorld(V(...at))) : null;
  const bounds = anchor ? null : screenBox(lit.ctx.root);
  const x = anchor ? anchor.x + 5 : bounds.x1 - 8;
  const y = anchor ? anchor.y - 35 : bounds.y0 - 30;
  el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
}

// A tapping hand points at that object, saying "tap to start", and keeps tapping for as long as the player stays
// on the bench without starting: at once on a first visit, otherwise after a short pause. Any touch clears the hand
// (never the highlight) and it comes back once the bench has settled again, whatever the touch did.
let hintTimer = 0;
const screenBox = o => {
  const b = E.bounds([o]), r = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }, p = { x: 0, y: 0 };
  for (let k = 0; k < 8; k++) { E.toScreen(V(k & 1 ? b.max.x : b.min.x, k & 2 ? b.max.y : b.min.y, k & 4 ? b.max.z : b.min.z), p); r.x0 = Math.min(r.x0, p.x); r.x1 = Math.max(r.x1, p.x); r.y0 = Math.min(r.y0, p.y); r.y1 = Math.max(r.y1, p.y); }
  return r;
};
function clearHomeHint() {
  clearTimeout(hintTimer); hintTimer = 0;
  hand.show(null);
}
// the object the hand taps: the selected one, unless it is locked or already repaired (a tap there would not start
// a repair), in which case the next one waiting
const homeTarget = () => {
  const sel = selectedStation();
  if (sel && !sel.locked && !sel.fixed) return sel;
  return stations[nextUp()] ?? (sel && !sel.locked ? sel : null);
};
const settingsOpen = () => !$('settings').classList.contains('hidden');
function scheduleHomeHint(delay = null, glide = false) {
  clearHomeHint();
  const first = !Object.keys(save.fixed).length;
  hintTimer = setTimeout(() => {
    hintTimer = 0;
    if (mode !== 'home') return;
    if (nav.drag || nav.v || nav.target != null || E.pointerId !== null || settingsOpen()) { scheduleHomeHint(400); return; }   // wait for the bench to settle
    const st = homeTarget(); if (!st) return;
    const r = screenBox(st.ctx.nodes.main);
    // out of view: after a little longer the bench glides over to it (unless the player scrolls meanwhile), then the hand
    const cx = (r.x0 + r.x1) / 2;
    if (cx < E.pad.left + 30 || cx > E.w - E.pad.right - 30) {
      if (!glide) { scheduleHomeHint(2500, true); return; }
      nav.target = st.group.position.x; nav.speed = 16;
      scheduleHomeHint(400); return;
    }
    hand.show({ kind: 'tap', from: () => { const r = screenBox(st.ctx.nodes.main); return { x: (r.x0 + r.x1) / 2 + (r.x1 - r.x0) * 0.12, y: r.y0 + (r.y1 - r.y0) * 0.68 }; } });
  }, delay ?? (first ? 900 : 1600));
}
// the safety net: on the bench, with nothing held and no hand showing or on its way, one is put on its way
E.updaters.add(() => {
  if (mode === 'home' && !hintTimer && !hand.on && E.pointerId === null && !settingsOpen() && !document.body.classList.contains('booting')) scheduleHomeHint();
});

function stationAt(p) {
  const list = stations.filter(s => s && !s.locked), roots = list.map(s => s.ctx.root);
  const hit = E.pick(p.x, p.y, roots, 40);
  return hit ? list[roots.indexOf(hit)] : null;
}

// a press that travels sideways scrolls the bench (it never selects); a short press that stays put is a tap
function homeHandler() {
  let d = null;
  const samples = [];
  return {
    down: p => {
      d = { p0: p, x0: nav.x, t0: performance.now(), drag: false, coasting: Math.abs(nav.v) > 0.8 };   // only a swipe's glide eats a tap; the automatic glide never does
      samples.length = 0; nav.v = 0; nav.target = null; nav.rate = 2.2; nav.speed = 16;
      clearHomeHint();
    },
    move: p => {
      if (!d) return;
      if (!d.drag) {
        if (Math.hypot(p.x - d.p0.x, p.y - d.p0.y) < (p.touch ? 12 : 7)) return;
        d.drag = true; nav.drag = true; nav.hold = false; d.p0 = p; d.x0 = nav.x; hideRefix();
      }
      let [lo, hi] = navRange();
      lo = Math.min(lo, d.x0); hi = Math.max(hi, d.x0);      // from a view held past an end: no jump, it eases back on release
      let x = d.x0 - (p.x - d.p0.x) / E.view.ppu;
      if (x < lo) x = lo - (lo - x) * 0.35; else if (x > hi) x = hi + (x - hi) * 0.35;    // a little give past the ends
      nav.x = x;
      const now = performance.now();
      samples.push([now, x]); while (samples.length > 2 && now - samples[0][0] > 90) samples.shift();
    },
    up: async p => {
      if (!d) return;
      const was = d; d = null; nav.drag = false;
      if (was.drag) {
        // let go mid-swipe: it carries on a little and slows down
        const a = samples[0], b = samples.at(-1);
        if (a && b && b[0] - a[0] > 8 && performance.now() - b[0] < 90) nav.v = Math.max(-45, Math.min(45, (b[1] - a[1]) / ((b[0] - a[0]) / 1000)));
        scheduleHomeHint();
        return;
      }
      if (was.coasting || performance.now() - was.t0 > 700) { scheduleHomeHint(); return; }   // a tap that stops the bench only stops it
      const s = stationAt(p);
      if (!s) { hideRefix(); scheduleHomeHint(); return; }
      if (s.level.ending) { audio.selectObject?.(); select(s.i); return; }     // the envelope always opens to its letter
      if (!s.fixed) { audio.enterBuild?.(); select(s.i); return; }
      // a repaired object shows off what it does, and offers a refix
      audio.selectObject?.();
      pick(s);
      showRefix(s);
      await s.level.tapHome(s.ctx, E, true);
    },
  };
}
// mouse wheels and trackpads scroll the bench sideways too
$('c').addEventListener('wheel', e => {
  if (mode !== 'home' || nav.drag) return;
  e.preventDefault();
  const dd = (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * (e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? 400 : 1);
  nav.target = null; nav.rate = 2.2; nav.v = 0; nav.speed = 16; nav.hold = false;
  const [lo, hi] = navRange(), x = nav.x + dd / E.view.ppu;
  nav.x = Math.min(Math.max(hi, nav.x), Math.max(Math.min(lo, nav.x), x));   // from a view held past an end it may only come back in
  hideRefix(); clearHomeHint(); scheduleHomeHint();
}, { passive: false });

let refixFor = null, refixTimer = 0;
function showRefix(s) {
  refixFor = s;
  $('accent').classList.add('steady');
  const el = $('refix');
  const b = E.bounds([s.ctx.nodes.main]), top = E.toScreen(V((b.min.x + b.max.x) / 2, b.max.y, b.min.z));
  el.classList.remove('hidden');
  // it sits just above the object's top, but always fully on screen: a tall object near the top edge (the arcade
  // cabinet) gets it overlapping its top instead of pushed off the screen
  const w = el.offsetWidth, h = el.offsetHeight, pad = 10;
  const sat = safe().t;
  const x = Math.min(Math.max(top.x, w / 2 + pad), innerWidth - w / 2 - pad);
  const y = Math.min(Math.max(top.y - 14, sat + h + pad), innerHeight - pad);
  el.style.left = `${Math.round(x)}px`; el.style.top = `${Math.round(y)}px`;
  clearTimeout(refixTimer); refixTimer = setTimeout(hideRefix, 3500);
}
function hideRefix() {
  refixFor = null;
  $('refix').classList.add('hidden');
  $('accent').classList.remove('steady');
}

// ---------- select: the object moves onto the mat and the repair begins ----------
// Two moves, one after the other, never together: first the bench scrolls sideways until the object stands in the
// middle of the view, then (only once that has fully stopped) it comes straight down onto the mat in front of it.
// Scrolling and tapping are off from the first moment until the repair begins.
async function select(i) {
  if (mode !== 'home' || !save.arrived.includes(LEVELS[i]?.id)) return;
  const t0 = performance.now();
  if (!stations[i]) { later?.delete(i); buildStation(i, isFixed(LEVELS[i])); }
  const selected = stations[i];
  selected.level.stopPreview?.(selected.ctx);
  if (selected.fixed && selected.level.deliversLetter) {
    const previousLetter = stations[byId(ENDING)];
    if (previousLetter) previousLetter.group.visible = false;
  }
  pick(stations[i]);
  mode = 'moving';
  E.handler = null;
  hideRefix(); clearHomeHint(); unlight();
  $('home').classList.add('hidden');
  showTitle(false);
  showTrail(false);
  // any swipe's glide stops at once; the view centres the object (beyond the scroll range if it stands at an end)
  nav.v = 0; nav.target = null; nav.drag = false; nav.free = true; nav.hold = false;
  const cx = stations[i].group.position.x, x0 = nav.x, dist = Math.abs(cx - x0);
  if (dist > 0.01) {
    nav.speed = 30;                          // the camera keeps right with the scroll, so it ends when the scroll does
    await E.tween(Math.min(0.9, 0.3 + dist * 0.07), t => { nav.x = x0 + (cx - x0) * t; }, ease.inOut);
    nav.x = cx;
  }
  for (let t = 0; t < 0.6 && !E.camSettled(0.5); t += 1 / 60) await E.wait(1 / 60);
  // the view leaves the bench for the mat, and the mat settles back at the middle of the table
  nav.on = false; nav.v = 0; nav.target = null; nav.drag = false;
  blendMat(0, 0.75);
  const level = LEVELS[i];
  playX = cx;                                // it comes straight down: no sideways trip along the bench
  const s = stations[i].fixed && !level.ending ? rebuild(i, false) : stations[i];
  active = i;
  const { ctx } = s;
  ctx.viewNow = viewFor(level.view);
  // glide to the middle of the mat while the camera comes down to the repair view
  E.setPad(playPad());
  const entryFrame = level.entryFrame?.(E, playX);
  E.setFocus(entryFrame ?? [V(playX - 1.8, 0, -1.5), V(playX + 1.8, 0.4, 1.5)],
    { ...ctx.viewNow, ...(entryFrame ? { persp: true } : {}), margin: entryFrame ? 1.1 : 1.15, speed: 2.4 });
  sfx.whoosh();
  if (s.tick) s.tick.visible = false;
  await E.move(s.group, { pos: V(playX, 0, 0), quat: new THREE.Quaternion(), scale: 1, dur: 0.75, arc: 0.6, ez: ease.inOut });
  sfx.drop(); E.squash(ctx.nodes.main, 0.05);
  const t1 = performance.now();
  startRepair();
  perf.span('select ' + level.id + ' (trip ' + Math.round(t1 - t0) + ' ms), start repair', performance.now() - t1);
}

function startRepair() {
  const s = station(), { level, ctx } = s;
  mode = 'play';
  ctx.shelfPose = id => {
    const other = stations[byId(id)];
    if (other?.fixed) return placeOf(other.i);
  };
  ctx.borrowStation = id => {
    const other = stations[byId(id)];
    if (!other?.fixed) return;
    other.group.visible = false;
    (ctx.borrowed ??= new Set()).add(other.group);
  };
  document.body.dataset.mode = 'play';
  $('hud').classList.remove('hidden');
  ctx.root.rotation.set(0, 0, 0);
  const setView = () => { ctx.viewNow = viewFor(level.view); };
  setView();
  // the level lays the mat out for the repair; anything it sets aside (a player or remote that comes back later)
  // slides off the side of the mat rather than vanishing on the spot
  const was = new Map();
  for (const o of Object.values(ctx.nodes)) if (o?.isObject3D && o.visible) was.set(o, { pos: o.position.clone(), quat: o.quaternion.clone() });
  level.arrangePlay?.(ctx, E);
  let leaving = 0;
  for (const [o, b] of was) {
    if (o.visible) continue;
    leaving++;
    const to = { pos: o.position.clone(), quat: o.quaternion.clone() };
    o.visible = true; o.position.copy(b.pos); o.quaternion.copy(b.quat);
    E.move(o, { pos: to.pos, quat: to.quat, dur: 0.7, arc: 0.15, ez: ease.in }).then(() => {
      if (o.position.distanceToSquared(to.pos) < 1e-4) o.visible = false;      // unless the level has brought it back meanwhile
    });
  }
  if (leaving) sfx.slide();
  // tools and spare parts slide in from the edges of the mat
  const names = level.tools(E, ctx);
  const lay = portrait => level.layout(portrait, ctx);
  for (const [k, o] of Object.entries(ctx.nodes)) if (o?.isObject3D && !o.name) o.name = k;
  ctx.root.traverse(o => { if (o.isMesh && o.userData.solid) { o.castShadow = true; o.receiveShadow = true; } });
  const place = snap => {
    for (const [k, v] of Object.entries(lay(E.portrait))) {
      const [x, y, z, ry = 0, rx = 0, rz = 0] = v;
      ctx.home[k] = { pos: V(x, y, z), quat: new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)) };
      const o = ctx.nodes[k];
      if (!o || o.userData.done) continue;
      // frame tools by their resting spot, so a tool being carried or sliding in never pulls the camera
      o.userData.frameBox = null;
      const q0 = o.parent === ctx.root ? o.quaternion.clone() : null;   // measured lying as it rests at home
      if (q0) { o.quaternion.copy(ctx.home[k].quat); o.updateMatrixWorld(true); }
      const b = E.bounds([o]).clone();
      if (q0) { o.quaternion.copy(q0); o.updateMatrixWorld(true); }
      const at = ctx.root.localToWorld(ctx.home[k].pos.clone()), now = o.getWorldPosition(V());
      o.userData.frameBox = b.translate(at.sub(now));
      if (o.userData.busy || o.parent !== ctx.root) continue;
      if (snap) { o.position.copy(ctx.home[k].pos); o.quaternion.copy(ctx.home[k].quat); }
      else E.move(o, { pos: ctx.home[k].pos, quat: ctx.home[k].quat, dur: 0.35 });
    }
  };
  place(true);
  names.forEach((k, i) => {
    const o = ctx.nodes[k], to = o.position.clone();
    const sx = lay(E.portrait)[k]?.[0] ?? to.x;
    o.position.add(V((sx < 0 ? -1 : 1) * (E.portrait ? 4 : 5), 0, E.portrait ? 2 : 0));
    o.userData.busy = true;
    E.wait(0.05 * i).then(() => E.move(o, { pos: to, dur: 0.5, ez: ease.out })).then(() => { o.userData.busy = false; });
  });
  E.onResize = () => {
    if (mode !== 'play') return;
    layoutDecor(workshop, E.portrait, { x0: playX, x1: playX }); setView(); E.setPad(playPad());
    if (ctx.reading) { ctx.reframe?.(E); return; }      // the letter is out: lay it out for the new shape
    place(false); runner?.refocus();
  };
  E.setPad(playPad());
  runner?.stop();
  // an envelope opened before simply brings its letter out again
  const play = level.ending && isFixed(level) && level.reread ? { ...level, steps: level.reread } : level;
  runner = new Repair(E, play, ctx, {
    firstRun: !Object.keys(save.fixed).length,
    learn(name) {
      const lessons = save.lessons ??= {};
      if (lessons[name]) return false;
      lessons[name] = true;
      store();
      return true;
    },
    hint: spec => hand.show(spec),
    done: () => finish(),
  });
  E.celebrateTarget = null;
  poki.start();
  if (!level.ending) sfx.step();
  runner.run();
}

async function finish() {
  const s = station(), { level, ctx } = s;
  if (level.ending) return letterRead(level);
  mode = 'celebrate';
  poki.stop();
  E.handler = null;
  const first = !save.fixed[level.id];
  save.fixed[level.id] = true;
  if (first) save.order[level.id] = Object.keys(save.order).length;
  store();
  const main = (ctx.focus ?? []).map(k => ctx.nodes[k]);
  E.celebrateTarget = ctx.nodes.main;
  // the tools clear away, the repaired object hops and turns once
  const tools = Object.keys(level.layout(E.portrait, ctx)).map(k => ctx.nodes[k]).filter(Boolean);
  for (const o of tools) {
    if (o.parent !== ctx.root || o.userData.done || !o.visible) continue;
    E.move(o, { pos: o.position.clone().add(V(o.position.x < 0 ? -6 : 6, 0, E.portrait ? 3 : 0)), dur: 0.5, ez: ease.in }).then(() => { o.visible = false; });
  }
  E.setPad(playPad());
  const celebrationView = level.celebrationView?.(ctx.viewNow) ?? ctx.viewNow;
  E.setFocus(main, { margin: 1.5, ...celebrationView });
  sfx.win(); haptics.fixed();
  E.ripple(E.bounds(main).getCenter(V()), 1.2);
  const r = ctx.nodes.main, y0 = r.position.y;
  const blobs = ctx.blobs ?? [], by = blobs.map(b => b.position.y), bo = blobs.map(b => b.material.opacity);
  await E.tween(0.7, t => {
    const h = Math.sin(Math.PI * t) * 0.5;
    r.position.y = y0 + h; r.rotation.y = Math.PI * 2 * ease.inOut(t);
    // the shadow stays on the mat and softens while the object is in the air
    blobs.forEach((b, i) => { b.position.y = by[i] - h; b.material.opacity = bo[i] * (1 - h * 0.9); });
  });
  blobs.forEach((b, i) => { b.position.y = by[i]; b.material.opacity = bo[i]; });
  E.squash(r, 0.06);
  E.sparks(E.bounds(main).getCenter(V()).add(V(0, 0.5, 0)), 0.6, 10);
  E.shine(r);                  // and a gleam runs across it, good as new
  E.twinkle(r, { onGlint: (k, last) => sfx.glint(k, last) });   // with a few stars glinting round it, each a soft chime
  if (!ctx.postEnvelope) showFixed();
  await E.wait(1.6);
  runner = null;
  // back to its spot on the bench, now working
  $('hud').classList.add('hidden');
  mode = 'moving';
  const i = s.i;
  // after a repair the trip back and on to the next object is brisker than the player's own way home
  nav.rate = QUICK.rate;
  homeward = true;
  homeFocus(false, null, QUICK.speed);
  // the view sets off gently and picks up speed over a moment, rather than leaving the mat at full pace
  nav.speed = QUICK.speed * 0.25; navFocus();
  E.tween(0.3, t => { if (nav.speed <= QUICK.speed) nav.speed = QUICK.speed * (0.25 + 0.75 * ease.inOut(t)); });
  sfx.whoosh();
  cardBack();
  const back = placeOf(i);
  const delivered = allFixed() && ctx.postEnvelope;
  if (delivered) E.scene.attach(delivered);
  await Promise.all([
    E.move(s.group, { pos: back.pos, quat: back.quat, scale: back.scale, dur: 0.6, arc: 0.6, ez: ease.inOut }),
    level.returnToShelf?.(ctx, E),
  ]);
  nav.free = false;
  sfx.drop();
  const fresh = rebuild(i, true);
  if (fresh.tick) { fresh.group.remove(fresh.tick); fresh.tick.material.dispose(); addTick(fresh, true); }   // the tick note pops on
  E.squash(fresh.ctx.nodes.main, 0.05);
  E.sparks(E.bounds([fresh.ctx.nodes.main]).getCenter(V()).add(V(0, 0.4, 0)), 0.5, 8);
  buildTrail(); showTrail(true);
  // a first repair brings the next broken object to the end of the bench (refixing never does), and the last
  // one brings the envelope
  if (first) await arriveNext();
  if (first || delivered) await arriveEnding(delivered);
  // a language that was still loading when the game opened takes over now, as the next object's page is shown
  await switchLater();
  // then the highlight moves on and the view glides to the next unfinished object (it waits to be tapped)
  showHome({ guide: true });
}

// the next object in the queue arrives: the view slides along the bench to its place, where it has been waiting
// faded, and it comes to life (solid again, a little hop) as its stretch of route brightens
async function arriveNext() {
  const next = QUEUE.find(id => !save.arrived.includes(id) && known(id));
  if (!next) return;
  admit(next);
  store();
  const i = byId(next), to = placeOf(i);
  await E.wait(0.1);
  nav.rate = QUICK.rate; nav.target = to.pos.x;
  await E.wait(0.6);
  let st = stations[i];
  // the colour comes back into it as the padlock note shrinks away
  if (st?.locked) await Promise.all([E.tween(0.6, t => fade(st, 1 - t), ease.inOut), st.tick && E.tween(0.3, t => st.tick.scale.setScalar(Math.max(0.01, 1 - t * t)))]);
  st = rebuild(i, false);
  pick(st);                                   // the journal page turns over to it, the card stays where it is
  sfx.drop(); E.squash(st.ctx.nodes.main, 0.08);
  E.ripple(to.pos.clone().add(V(0, 0.05, 0)), 1.1);
  E.sparks(E.bounds([st.ctx.nodes.main]).getCenter(V()).add(V(0, 0.4, 0)), 0.5, 6);
  buildTrail(); showTrail(true);
  await E.wait(0.15);
}

// the letter lies open on the mat: nothing more to do, no score and no celebration. It stays as long as the player
// likes; the home button takes them back to the bench, where the envelope stays to be opened again
function letterRead(level) {
  runner = null;
  poki.stop();
  if (!save.fixed[level.id]) { save.fixed[level.id] = true; store(); }
  E.handler = null;
}

// every object repaired: the envelope drifts down onto the end of the bench, the route reaches it and the view
// glides over to it (the highlight then rests on it, waiting to be tapped)
async function arriveEnding(delivered) {
  if (!known(ENDING) || !allFixed()) return;
  const newStation = !save.arrived.includes(ENDING);
  if (!newStation && !delivered) return;
  if (newStation) admit(ENDING);
  if (delivered) delete save.fixed[ENDING]; // A newly sealed envelope can be opened again.
  store();
  const i = byId(ENDING), to = placeOf(i);
  later?.delete(i);
  await E.wait(0.2);
  nav.rate = QUICK.rate; nav.target = to.pos.x;
  if (newStation) {
    // Make room only when the envelope first joins the shelf.
    const items = Object.values(workshop.userData.items ?? {}), from = items.map(o => o.position.clone());
    layoutDecor(workshop, E.portrait, benchSpan());
    const dest = items.map(o => o.position.clone());
    items.forEach((o, k) => o.position.copy(from[k]));
    await E.tween(0.7, t => items.forEach((o, k) => o.position.lerpVectors(from[k], dest[k], t)), ease.inOut);
  } else {
    await E.wait(0.45);
  }
  if (delivered) {
    delivered.userData.labelEnvelope?.();
    const flutter = new THREE.Quaternion();
    const tilt = new THREE.Euler();
    const startHeight = Math.max(3.2, E.h / E.view.ppu * 0.95);
    delivered.scale.setScalar(to.scale);
    await E.tween(1.76, t => {
      const lift = (1 - t) ** 1.7;
      const sway = Math.sin(t * Math.PI * 2.6 + 0.32) * lift;
      const fluttering = Math.sin(t * Math.PI * 7.4) * lift;
      delivered.position.copy(to.pos).add(V(0.78 * sway, startHeight * lift, 0.21 * fluttering));
      tilt.set(0.17 * fluttering, 0.16 * sway, -0.19 * sway + 0.07 * fluttering);
      delivered.quaternion.copy(to.quat).multiply(flutter.setFromEuler(tilt));
      delivered.visible = true;
    }, ease.lin);
    dropStation(stations[i]);
    const st = buildStation(i, false, false, delivered);
    pick(st);
    sfx.rustle();
    buildTrail(); showTrail(true);
    return;
  }
  const st = rebuild(i, isFixed(LEVELS[i])), g = st.group, p0 = g.position.clone(), r0 = g.rotation.clone();
  await E.tween(1.3, t => {
    const k = ease.out(t), sway = Math.sin(t * Math.PI * 2.2) * (1 - t);
    g.position.set(p0.x + sway * 0.35, p0.y + 2.4 * (1 - k), p0.z);
    g.rotation.set(r0.x + sway * 0.12, r0.y, r0.z + sway * 0.18);
  });
  g.position.copy(p0); g.rotation.copy(r0);
  sfx.rustle(); E.squash(st.ctx.nodes.main, 0.05);
  buildTrail(); showTrail(true);
  await E.wait(0.25);
}

// back to the bench: the object rises straight up to its spot while the view climbs back to the bench, its sideways
// position unchanged; scrolling and tapping come back only once both have arrived
// the card and the object's journal page come back while it is still on its way to the shelf (the reverse of
// choosing it), not once it has landed (showHome then finds them already up). Used by the home button and after a
// repair, where the page then simply changes to the next object's as that one comes to life
function cardBack() {
  E.wait(0.12).then(() => { if (mode !== 'moving') return; showTitle(true); journal?.show(selectedStation()); });
}

async function goHome() {
  if (mode !== 'play') return;
  runner?.stop(); runner = null;
  hand.show(null);
  E.killTweens();
  E.frozen = false;
  mode = 'moving';
  E.handler = null;
  poki.stop();
  $('hud').classList.add('hidden');
  const i = active, back = placeOf(i);
  const st = rebuild(i, isFixed(LEVELS[i]));
  st.group.position.set(playX, 0, 0); st.group.quaternion.identity(); st.group.scale.setScalar(1);
  if (st.tick) st.tick.visible = false;
  nav.x = playX; nav.v = 0; nav.target = null; nav.drag = false; nav.free = true;
  homeward = true;
  homeFocus();
  nav.speed = 3.4;
  sfx.whoosh();
  cardBack();
  await E.move(st.group, { pos: back.pos, quat: back.quat, scale: back.scale, dur: 0.8, arc: 0.6, ez: ease.inOut });
  sfx.drop(); E.squash(st.ctx.nodes.main, 0.05);
  if (st.tick) st.tick.visible = true;
  for (let t = 0; t < 0.8 && !E.camSettled(3); t += 1 / 60) await E.wait(1 / 60);
  nav.free = false; nav.hold = true;
  showHome();
}

// ---------- hint hand: one white hand that drags, taps, holds or rubs to show the next action ----------
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const hand = (() => {
  const el = $('hand');
  let run = 0;
  const at = (x, y, s = 1) => `translate(${x}px, ${y}px) scale(${s})`;
  const stop = () => { run++; el.getAnimations().forEach(a => a.cancel()); el.classList.add('off'); };
  async function loop(spec, r) {
    while (r === run) {
      const a = spec.from();
      el.style.opacity = spec.soft ? '.7' : '';      // a lighter hand where it plays over the work (cleaning)
      el.classList.remove('off');
      let anim;
      if (spec.kind === 'drag') {
        const b = spec.to();
        const hold = !!spec.holdAtTarget;
        const frames = [
          { transform: at(a.x, a.y + 30), opacity: 0 },
          { transform: at(a.x, a.y), opacity: 1, offset: .12 },
          { transform: at(a.x, a.y, .86), offset: .22 },
          { transform: at(b.x, b.y, .86), offset: hold ? .54 : .7, easing: 'ease-out' },
        ];
        if (hold) frames.push({ transform: at(b.x, b.y, .86), offset: .85 });
        frames.push(
          { transform: at(b.x, b.y), opacity: 1, offset: hold ? .91 : .8 },
          { transform: at(b.x, b.y), opacity: 0 },
        );
        anim = el.animate(frames, { duration: hold ? 3000 : 2200, easing: 'cubic-bezier(.45,0,.3,1)' });
      } else if (spec.kind === 'tap' || spec.kind === 'hold') {
        const hold = spec.kind === 'hold';
        anim = el.animate([
          { transform: at(a.x + 40, a.y + 60), opacity: 0 },
          { transform: at(a.x, a.y), opacity: 1, offset: .35 },
          { transform: at(a.x, a.y, .84), offset: hold ? .45 : .5 },
          { transform: at(a.x, a.y, .84), offset: hold ? .8 : .5 },
          { transform: at(a.x, a.y), offset: hold ? .88 : .62 },
          { transform: at(a.x, a.y), opacity: 1, offset: .9 },
          { transform: at(a.x, a.y), opacity: 0 },
        ], { duration: hold ? 2400 : 1500, easing: 'ease-out' });
      } else if (spec.kind === 'turn') {
        // turn: the finger circles the part twice, the way it has to turn (dir 1 clockwise on screen, -1 anticlockwise)
        const R = 38, dir = spec.dir < 0 ? -1 : 1, frames = [{ transform: at(a.x + R, a.y), opacity: 0 }];
        for (let k = 0; k <= 16; k++) { const ang = dir * k / 16 * Math.PI * 4; frames.push({ transform: at(a.x + Math.cos(ang) * R, a.y + Math.sin(ang) * R, .86), opacity: 1 }); }
        frames.push({ transform: at(a.x + R, a.y), opacity: 0 });
        anim = el.animate(frames, { duration: 2600, easing: 'ease-in-out' });
      } else {
        // rub: a few short strokes to and fro over the dirt, as a cloth is really used
        const dx = 34, f = [{ transform: at(a.x, a.y, 1), opacity: 0 }, { transform: at(a.x, a.y, .88), opacity: 1, offset: .1 }];
        for (let k = 0; k < 6; k++) f.push({ transform: at(a.x + (k % 2 ? dx : -dx), a.y + (k % 2 ? -6 : 6), .88), offset: .16 + k * .12, easing: 'ease-in-out' });
        f.push({ transform: at(a.x, a.y, .88), opacity: 1, offset: .9 }, { transform: at(a.x, a.y, 1), opacity: 0 });
        anim = el.animate(f, { duration: 2200 });
      }
      try { await anim.finished; } catch (e) { return; }
      if (r !== run) return;
      el.classList.add('off');      // out of sight between rounds (still on the page: see #hand in index.html)
      await new Promise(res => setTimeout(res, 500));
    }
  }
  let on = false;
  return {
    get on() { return on || reduced.matches; },
    show(spec) {
      stop();
      on = !!spec;
      if (!spec || reduced.matches) return;
      loop(spec, run);
    },
  };
})();

// ---------- Fixed! ----------
let fixedTimer = 0;
function showFixed() {
  const el = $('fixed');
  clearTimeout(fixedTimer);
  el.classList.remove('hidden', 'out');
  void el.offsetWidth;
  fixedTimer = setTimeout(() => { el.classList.add('out'); fixedTimer = setTimeout(() => el.classList.add('hidden'), 380); }, 1500);
}

// ---------- UI wiring ----------
// browsers only let sound start from a real gesture, and phones count the finger lifting (touchend, pointerup,
// click), not the press itself; so every one of these tries, and the music starts on the very first tap anywhere
function unlockAudio() { if (audio.ctx?.state !== 'running') audio.init(); }
for (const e of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(e, unlockAudio, { capture: true, passive: true });
// a phone can suspend the sound when the page goes to the background: pick it up again on return
document.addEventListener('visibilitychange', () => { if (!document.hidden && audio.ctx?.state === 'suspended') audio.ctx.resume().catch(() => {}); });
$('refix').onclick = () => { const s = refixFor; if (!s) return; audio.selectObject?.(); select(s.i); };
$('bHome').onclick = () => { audio.tap(); goHome(); };
const settings = () => { $('settings').classList.remove('hidden'); if (mode === 'home') clearHomeHint(); audio.tap(); };
$('hSet').onclick = settings;
$('setDone').onclick = () => { $('settings').classList.add('hidden'); $('langPick').classList.add('hidden'); audio.tap(); };
const tog = (id, key, fn) => {
  const el = $(id);
  const sync = () => el.setAttribute('aria-checked', String(save[key]));
  sync();
  el.onclick = () => { save[key] = !save[key]; fn(save[key]); store(); sync(); audio.tap(); };
};
tog('sMusic', 'music', on => audio.setMusic(on));
tog('sSfx', 'sfx', on => audio.setSfx(on));
// the language: the row shows the language in use, in its own name; tapping it lays a second little note over the
// settings with every language (each in its own name, the one in use ticked). A choice rewrites the labels, the
// journal page and the letter at once, with no restart.
const langPick = $('langPick'), langList = $('langList'), langRow = $('sLang');
const langName = c => LANGS.find(([k]) => k === c)?.[1] ?? 'English';
function showLang(c) {
  $('sLangName').textContent = langName(c);
  for (const b of langList.querySelectorAll('button')) b.setAttribute('aria-selected', String(b.dataset.lang === c));
}
for (const [c, n] of LANGS) {
  const li = document.createElement('li'), b = document.createElement('button');
  b.dataset.lang = c; b.lang = c; b.setAttribute('role', 'option'); b.setAttribute('aria-selected', 'false');
  b.innerHTML = '<svg viewBox="0 0 30 30" aria-hidden="true"><path d="M5 16 L11.5 22.5 L26 6" fill="none" stroke="#3f9a45" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  b.append(n);
  b.onclick = () => chooseLang(c);
  li.appendChild(b); langList.appendChild(li);
}
const openLang = () => {
  langPick.classList.remove('hidden'); langRow.setAttribute('aria-expanded', 'true'); audio.tap();
  const cur = langList.querySelector('[aria-selected="true"]') ?? langList.querySelector('button');
  cur.scrollIntoView({ block: 'nearest' }); cur.focus({ preventScroll: true });
};
const closeLang = (back = true) => { langPick.classList.add('hidden'); langRow.setAttribute('aria-expanded', 'false'); if (back) langRow.focus({ preventScroll: true }); };
// a language that was not ready when the game opened (see the boot): it is got ready in the background (tried
// again a little later if its file could not be had), and switched to after the next finished repair
let langLater = null, langLaterReady = false;
function laterLang(c, ready) {
  langLater = c;
  const retry = (n) => prepare(c).then(ok => { if (ok) langLaterReady = true; else if (n) setTimeout(() => retry(n - 1), 8000); });
  ready.then(ok => { if (ok) langLaterReady = true; else setTimeout(() => retry(3), 8000); });
}
async function switchLater() {
  if (!langLater || !langLaterReady) return;
  const c = langLater; langLater = null;
  save.lang = await setLang(c); store();
  showLang(save.lang);
  relangLetter();
  journal?.relang(stations.find(s => s && s.level.id === journal.id));
}
async function chooseLang(c) {
  langLater = null;              // the player's own choice stands
  closeLang(); audio.tap();
  if (c === lang()) return;      // (the language in use: while a late one waits, that is English, whatever was saved)
  showLang(c);
  save.lang = await setLang(c); store();
  showLang(save.lang);
  relangLetter();
  journal?.relang(stations.find(s => s && s.level.id === journal.id));
}
langRow.onclick = openLang;
langPick.onclick = e => { if (e.target === langPick) { closeLang(); audio.tap(); } };   // a tap beside the note
langPick.onkeydown = e => {
  const bs = [...langList.querySelectorAll('button')], i = bs.indexOf(document.activeElement);
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeLang(); }
  else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); bs[(i + (e.key === 'ArrowDown' ? 1 : bs.length - 1)) % bs.length].focus(); }
  else if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); bs.at(e.key === 'Home' ? 0 : -1).focus(); }
  else if (e.key === 'Tab') e.preventDefault();
};
document.addEventListener('visibilitychange', () => audio.setPaused(document.hidden));

// ---------- boot ----------
// Opening the game only the objects in and near the first view are built; the rest of the bench follows one per
// frame once the first picture is up (or all at once on the next showHome, if the player has already left home).
let later = null;
// the journal's sketches are traced in the background while the bench sits idle, so no page has to be made at the
// moment its object is picked (that froze phones for a moment); only stations on the bench, and only at home
const prepareJournal = () => journal?.prepare(() => (mode === 'home' && !later ? stations.filter(s => s && !s.locked) : []));
function buildLater() {
  if (!later) return;
  if (mode !== 'home') { later = null; return; }
  // never while a finger is on the screen (a swipe along the bench, a tap starting): the build waits a frame
  if (E.pointerId !== null || nav.drag) { requestAnimationFrame(buildLater); return; }
  const i = later.values().next().value;
  if (i == null) { later = null; perf.mark('bench'); perf.report('bench'); buildTrail(); showTrail(true); highlightNext(); E.watchQuality(1.5); prepareJournal(); return; }
  later.delete(i);
  if (stations[i]) { requestAnimationFrame(buildLater); return; }
  // its shaders are readied before it is first drawn (in parallel where the browser can), so its arrival never
  // stalls a frame while the player looks at the bench; it is hidden meanwhile (it stands off to the side anyway)
  const st = buildStation(i, isFixed(LEVELS[i]), !arrivedLevels().includes(i));
  st.group.visible = false;
  const show = () => { st.group.visible = true; requestAnimationFrame(buildLater); };
  Promise.resolve().then(() => E.r.compileAsync(st.group, E.cam, E.scene)).then(show, show);
}
(async () => {
  performance.mark('fx:boot');
  // the SDK starts up alongside the fonts and the first build, and only has to be done by the time we say "loaded"
  const sdkReady = poki.init();
  // the model labels are painted with Lilita One, so it must be ready before the bench is built
  // and the player's language (as chosen before, else the browser's) is fetched alongside them
  // none of it may hold the loading screen for long: the fonts and the player's language get 2.5 s together (they
  // are all asked for by the page itself as it opens, so normally they are long in by then). A language whose words
  // or handwriting are still on their way opens in English instead, and switches over once the player has finished
  // the object in hand and is back at the bench, where the next object's name and story are shown (never mid-repair)
  const within = (p, ms) => Promise.race([Promise.resolve(p).catch(() => {}), new Promise(r => setTimeout(r, ms))]);
  const want = save.lang ?? detect();
  let wantOk = false;
  const wantReady = prepare(want).then(ok => (wantOk = ok));
  await within(Promise.all([document.fonts?.load('40px "Lilita One"'), document.fonts?.load('700 40px Kalam'), wantReady]), 2500);
  const first = wantOk ? want : 'en';
  if (first !== want) laterLang(want, wantReady);
  await within(setLang(first).then(c => { if (c === want) save.lang = c; showLang(c); perf.mark('lang'); }), 1500);
  if (first === want) await within(document.fonts?.ready, 1000);   // (all fonts in: but not when one is known to be stalled)
  performance.mark('fx:fonts');
  writeTitle(E, workshop);   // the name written on the cutting mat (it needs the handwriting font)
  journal = makeJournal(E, workshop.userData.mat);
  perf.mark('journal');
  {
    const g = known(selectedId) ? byId(selectedId) : nextUp() ?? arrivedLevels().at(-1) ?? 0, gx = stationX(g);
    // only what the first view of the bench shows is built before the loading screen goes (the selected object and
    // its neighbours, one each side upright, two on a wide screen): the rest follows one a frame once the bench is
    // up, nearest first, so the far end of the bench never holds up the start (the build that each object's first
    // time costs, its code warming up, ran to several hundred ms on a phone for a whole bench's worth)
    const reach = benchOf().dx * (E.portrait ? 1.2 : 2.2);
    later = new Set([...arrivedLevels(), ...lockedLevels()].filter(i => i !== g && Math.abs(stationX(i) - gx) > reach).sort((a, b) => Math.abs(stationX(a) - gx) - Math.abs(stationX(b) - gx)));
  }
  // the Poki SDK starts up alongside but never holds the workshop shut: it can take seconds on a slow connection
  // (it was waited for here, up to 7 s, which made some starts much slower than others). The game says "loaded"
  // now, and poki.js passes that (and a repair already started) on to the SDK the moment it is ready
  sdkReady.then(() => perf.mark('sdk'));
  // the bench's shaders are readied before its first picture, in parallel where the browser can (on a phone a
  // first draw that compiled them all at once was the longest frame of the start); never waited on for long
  await within(E.r.compileAsync(E.scene, E.cam), 1500);
  perf.mark('shaders');
  document.body.classList.remove('booting');
  $('loading').classList.add('hidden');
  try { sessionStorage.removeItem('fixitup.retry'); } catch (e) {}
  poki.loaded();
  showHome({ snap: true });
  requestAnimationFrame(() => requestAnimationFrame(buildLater));
  E.watchQuality(4);           // the frame rate is judged once the first picture is up (again once the bench is built)
  performance.mark('fx:home');
  // the home screen is drawn and answers a tap: the loading summary is kept (window.__fxPerf; printed with ?perf)
  requestAnimationFrame(() => requestAnimationFrame(() => { perf.mark('interactive'); perf.report('interactive'); }));
  // a quick suggestion to put headphones on, which fades away by itself
  // (the settings note steps aside meanwhile and comes back once it has gone)
  const ph = $('phones');
  if (ph) ph.classList.remove('hidden'), document.body.classList.add('phonesNote');
  if (ph) setTimeout(() => { ph.classList.add('out'); setTimeout(() => { ph.classList.add('hidden'); document.body.classList.remove('phonesNote'); }, 450); }, 2800);
  // ?play / ?level=N go straight onto the mat (for testing)
  if (qs.has('play') || qs.has('level')) {
    const i = Math.min(LEVELS.length - 1, Math.max(0, (+qs.get('level') || 1) - 1));
    select(i);
  }
})();
