// The reusable repair system. Guide the player, never do the repair for them: every step is one
// player action, and automatic animation only finishes that single action.
//   { t: 'tool',   tool, at: [screws], mode: 'out'|'in', dish, along }   one drag of the screwdriver per screw
//   { t: 'place',  items: [...], slots: [...] }                    drag each spare part into its ghost (matching kinds are interchangeable)
//   { t: 'move',   item, to: slot }                                grab a fixed part (a cover, a casing) and set it down at its ghost
//   { t: 'pull',   item, dir: [x,y,z], dist, sound }               grab and pull (unplug a connector, slide off a cover)
//   { t: 'remove', item, to }                                      lift a damaged part out; it drops into the tray
//   { t: 'tap',    item, run }                                     press a button or switch
//   { t: 'rub',    item, dirt: [meshes], tool }                    clean by rubbing back and forth
//   { t: 'hold',   item, secs, onProgress }                        press and hold (rewind a tape)
//   { t: 'auto',   run }                                           a transition between objects (no repair work)
//   { t: 'turn',   item, turns, dir, spring, keep, onProgress }    turn by dragging round it (key, knob, rotary dial)
//   { t: 'flip',   item, axis, angle }                             swipe across an object to turn it over
// Steps may name `focus` (nodes to frame), `zoom` (close-up camera options; dims the rest to 90%) and `dim`.
import { THREE } from './kit.js';
import { V, ease } from './engine.js';
import { sfx } from './sfx.js';
import { haptics } from './haptics.js';
import { spinGuide } from './spin.js';
import { ripple } from './ripple.js';
import { slotRings } from './slotring.js';

const LIFT = 0.42;
const Q = (x = 0, y = 0, z = 0) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z));
const actions = s => s.t === 'solder' ? s.points.length : s.t === 'circuit' ? s.items.length : s.t === 'tool' ? s.at.length : s.t === 'place' ? s.slots.length : s.t === 'remove' && s.items ? s.items.length : s.t === 'auto' ? 0 : 1;

// a soft round glow (white in the middle, fading to nothing at the edge), made once and shared
let glowTex = null;
function glowTexture() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.45, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  return (glowTex = new THREE.CanvasTexture(c));
}

export class Repair {
  constructor(E, level, ctx, hooks = {}) {
    this.E = E; this.level = level; this.ctx = ctx; this.hooks = hooks;
    this.dead = false; this.snaps = 0; this.idle = 0; this.hintSpec = null; this.hintShown = false; this.firstRun = !!hooks.firstRun;
    this.done = 0; this.total = level.steps.reduce((n, s) => n + actions(s), 0);
    this._idle = dt => {
      const trying = this.struggle && this.drag && this.drag.ok && !this.drag.hot;   // carrying the right part, not there yet
      if (!trying && (this.E.pointerId !== null || !this.hintSpec || this.dead || this.drag)) { this.idle = 0; return; }
      this.idle += dt;
      const wait = this.hintWait ?? (this.firstRun && this.done < 2 ? 1.4 : 5.5);
      if (this.idle > wait && !this.hintShown) { this.hintShown = true; this.hooks.hint?.(this.hintSpec); }
    };
    E.updaters.add(this._idle);
    // the idle nudge: after 3 s with nothing happening (while the step is waiting on the player, nothing is held,
    // turning or animating), every glowing part sends out a soft ring, again every 3 s; during a turn the arrow
    // pulses instead. Any touch stops it at once and starts the wait again.
    this.quiet = 0; this.ripT = 0; this.rings = [];
    this._rip = dt => {
      if (this.dead || E.pointerId !== null || this.drag || !E.handler) { this._calm(); return; }
      this.quiet += dt;
      if (this.quiet < 3 || (this.ripT -= dt) > 0) return;
      this.ripT = 3;
      if (this.spin) this.spin.shown ? this.spin.pulse() : this.spin.show();   // a stopped turn gets its arrow back
      else { this.rings = this.rings.filter(Boolean).slice(-8); for (const o of E.highlights) this.rings.push(ripple(E, o)); }
    };
    E.updaters.add(this._rip);
  }
  _calm() { this.quiet = 0; this.ripT = 0; if (this.rings.length) { for (const c of this.rings) c?.(); this.rings = []; } }

  n(name) { const o = typeof name === 'string' ? this.ctx.nodes[name] : name; if (!o && name) console.warn('missing node', name); return o; }

  stop() {
    this.dead = true;
    this.E.updaters.delete(this._idle);
    this.E.updaters.delete(this._rip); this._calm();
    if (this.drag?.up) this.E.updaters.delete(this.drag.up);
    this._clearGuides();
    this.spinEnd?.();
    this.wipeEnd?.();
    this.sliceEnd?.();
    this.solderEnd?.();
    this._spotsEnd();
    this.E.handler = null; this.E.frozen = false;
    this.E.unglowAll(); this.E.setDim(false);
    this.E.outline.assistOn = false;
    this.hooks.hint?.(null);
  }

  async run() {
    this.hooks.progress?.(0, this.total);
    this.E.outline.assistOn = true;                  // the view may turn a little to show a hidden part
    // let the tools finish sliding onto the mat before the first one lights up
    while ([...this.ctx.loose].some(k => this.n(k)?.userData.busy)) { await this.E.wait(0.05); if (this.dead) return; }
    const steps = this.level.steps;
    for (let i = 0; i < steps.length; i++) {
      const s = steps[i];
      if (this.dead) return;
      this.step = s; this.nextStep = steps[i + 1];
      this._focus(s);
      if (s.before) await s.before(this.ctx, this.E, this);
      if (this.dead) return;
      // `teach` (an early level's first go at a gesture): the hand shows the moment the part lights up, and if the
      // player lets go without doing it, it comes straight back instead of after the usual idle wait
      this.hintWait = s.lesson ? 5 : s.teach ? 0.6 : s.struggle ?? null;
      // struggle (seconds): the hand also comes once the player has been carrying the part about that long without
      // getting it in, and shows over the drag (as well as after that long idle)
      this.struggle = !!s.struggle;
      await this[s.t](s);
      this.hintWait = null; this.struggle = false;
      this._spotsEnd();
      if (this.dead) return;
      this._setHint(null);
      this.E.setDim(false);
      if (s.after) await s.after(this.ctx, this.E, this);
    }
    if (this.dead) return;
    this.E.updaters.delete(this._idle);
    this.E.outline.assistOn = false;
    this.hooks.done?.();
  }

  // the screen turned: frame the current step again (never while a part is held)
  refocus() { if (this.step && !this.drag && !this.dead) this._focus(this.seatedToolStep ?? this.step); }

  _tick() { haptics.step(); this.done++; this.hooks.progress?.(this.done, this.total); }

  _focus(s, extra = {}) {
    const names = s.focus ?? this.ctx.focus ?? ['main'];
    const list = (typeof names === 'function' ? names(this.ctx, this.E) : names).map(x => (typeof x === 'string' ? this.n(x) : x)).filter(Boolean);
    // overview steps frame the object and every tool at its resting spot, so the camera holds still;
    // close-up steps (zoom) move in on the detail and dim everything else a little
    // phoneZoom: a close-up only on a phone, where the overview (the object and the tools left on the mat, stacked up
    // the narrow screen) would leave a small detail far away; desktop keeps the step's own framing
    const zoom = s.zoom ?? ((this.E.portrait || this.E.mobile) ? s.phoneZoom : undefined);
    if (!zoom) for (const k of Object.keys(this.ctx.home)) { const o = this.n(k); if (o?.userData.frameBox && !list.includes(o)) list.push(o); }
    const baseView = this.ctx.viewNow ?? {};
    const view = s.cameraView?.(baseView) ?? baseView;
    // on a phone the parts nearest the lens (lowest on screen) look a good deal bigger than a flat fit allows for,
    // and there is no spare room round the edges: fit what the lens really shows, so nothing hangs off the screen
    // (desktop keeps the framing it has always had)
    const persp = (this.E.portrait || this.E.mobile) && !zoom ? { persp: true } : {};
    this.E.setFocus(list, { ...view, ...persp, ...(zoom ? {} : { sym: (this.ctx.symAt?.() ?? this.ctx.root.getWorldPosition(V())) }), ...(zoom ?? {}), ...extra });
    this.E.setDim(s.dim ?? !!zoom);
  }

  _setHint(spec) {
    this.hintSpec = spec; this.idle = 0; this._calm();
    if (this.hintShown) { this.hintShown = false; this.hooks.hint?.(null); }
  }
  _acted() { this._calm(); this.idle = 0; if (this.hintShown) { this.hintShown = false; this.hooks.hint?.(null); } }
  // A press that was not the step's action: a part grabbed out of turn, or a press on the object away from the part
  // that glows. The hand shows the step's real action at once (the same demonstration the idle wait brings), and
  // goes as soon as the next press starts. A press on the empty mat around the object is no mistake and shows nothing.
  _miss(p, grabbed = false) {
    if (this.dead || !this.hintSpec || this.step?.lesson) return;
    if (!grabbed) {
      const E = this.E;
      E.ray.setFromCamera(E._ndc(p.x, p.y), E.cam);
      if (!E.ray.intersectObject(this.ctx.root, true).some(h => h.object.isMesh && h.object.visible && !h.object.userData.fx)) return;
    }
    this.idle = 0; this.hintShown = true; this.hooks.hint?.(this.hintSpec);
  }
  // levels that ask for it (the first one) ring every empty spot a part has to go from the start of the step;
  // r is taken from the part that goes there, so the ring sits just round its outline (a big cover gets a modest
  // ring at its centre)
  _spots(list) {
    if (!this.level.slotRings || this.dead) return;
    const box = new THREE.Box3(), size = V();
    this.spotRings = slotRings(this.E, list.map(({ pos, part }) => {
      box.setFromObject(part); box.getSize(size);
      return { pos, r: Math.min(Math.max(size.x, size.z) * 0.55, 0.42) };
    }));
  }
  _spotsEnd() { this.spotRings?.remove(); this.spotRings = null; }
  _clearGuides() { this.guideH?.remove(); this.guideH = null; for (const g of this.ghosts ?? []) g.remove(); this.ghosts = []; }

  // ---------- grab helpers ----------
  _atHome() { return [...this.ctx.loose].map(k => this.n(k)).filter(o => o && !o.userData.busy); }

  // send a part back to where it was picked up (its bench spot, or its place on the object)
  async back(o, origin, dur = 0.38) {
    o.userData.busy = true;
    const h = this.ctx.home[o.name];
    if (h && (!origin || origin.parent === this.ctx.root)) { this.ctx.root.attach(o); await this.E.move(o, { pos: h.pos, quat: h.quat, dur, arc: 0.22 }); }
    else if (origin) { origin.parent.attach(o); await this.E.move(o, { pos: origin.pos, quat: origin.quat, dur, arc: 0.18 }); }
    this.E.raise(o, false);
    o.userData.busy = false;
  }
  home(o, dur) { return this.back(o, null, dur); }

  _lift(o, p, heldQuat) {
    const E = this.E;
    const origin = { parent: o.parent, pos: o.position.clone(), quat: o.quaternion.clone() };
    const wp = o.getWorldPosition(V());
    E.scene.attach(o);
    E.raise(o);
    o.userData.busy = true;
    const y = Math.max(wp.y, 0) + LIFT + (o.userData.liftExtra ?? 0);
    const g = E.groundAt(p.x, p.y, y);
    const d = { o, y, origin, touch: p.touch, want: V(wp.x, y, wp.z), off: V(wp.x - g.x, 0, wp.z - g.z), offK: 1, hot: null, p };
    const q0 = o.quaternion.clone(), q1 = heldQuat ?? o.userData.held?.clone() ?? q0;
    E.tween(0.16, t => o.quaternion.slerpQuaternions(q0, q1, t), ease.out);
    sfx.pick();
    return d;
  }
  _follow(d, p) {
    d.p = p;
    const up = d.touch ? Math.min(70, this.E.h * 0.08) : 0;
    this.E.groundAt(p.x, p.y - up, d.y, d.want);
  }

  // A drag step: resolves with { obj, target } once a correct part is dropped on its ghost.
  // `extra` lists parts that may be grabbed although they are not loose on the bench (a casing, a cover).
  // seat: the part settles onto its target as soon as it is carried over it, while the pointer is still down
  // (resolves with held: true, and the next handler gets the release)
  _dragStep({ items, targets, extra = [], hint, seat = false, blocked = [] }) {
    const E = this.E;
    const glowing = () => items.map(i => this.n(i)).filter(o => o && !o.userData.done);
    const correct = o => glowing().includes(o);
    const reglow = () => { for (const o of glowing()) if (!o.userData.busy) E.glow(o, true); };
    reglow();
    this._setHint(hint ?? (() => {
      const o = glowing()[0]; const ts = o && targets(o); if (!o || !ts?.length) return null;
      return { kind: 'drag', from: () => E.toScreen(E.bounds([o]).getCenter(V())), to: () => E.toScreen(ts[0].pos()) };
    })());
    return new Promise(resolve => {
      // the part has reached its target: dropped there, or (seat) carried onto it
      const land = (d, held) => {
        this.spotRings?.show(false);
        E.updaters.delete(d.up);
        this.drag = null;
        this._clearGuides();
        E.frozen = false;
        E.raise(d.o, false);
        E.handler = null;
        E.unglowAll();
        d.o.userData.busy = false;
        resolve({ obj: d.o, target: d.hot, origin: d.origin, held });
      };
      E.handler = {
        down: p => {
          if (this.dead || this.drag) return;
          this._acted();
          const cands = [...this._atHome(), ...extra.map(k => this.n(k)).filter(o => o && !o.userData.busy)];
          const o = E.pick(p.x, p.y, cands);
          if (!o) { this._miss(p); return; }
          const d = this.drag = this._lift(o, p);
          E.frozen = true;
          d.ok = correct(o);
          d.targets = d.ok ? targets(o) : [];
          E.glow(o, false);
          this.ghosts = [];
          if (!d.ok) this._miss(p, true);              // the wrong part: it can be carried about, but the hand shows the right one
          if (d.ok) {
            this.spotRings?.show(true);
            for (const t of d.targets) if (t.ghost) { t.gh = E.ghost(t.ghost.src ?? o, t.ghost.parent, t.ghost); this.ghosts.push(t.gh); }
            const near = () => d.targets.reduce((b, t) => (!b || t.pos().distanceToSquared(o.position) < b.pos().distanceToSquared(o.position) ? t : b), null);
            if (d.targets.length) this.guideH = E.guide(() => near().pos(), () => o.position);
          }
          d.up = dt => {
            const k = 1 - Math.exp(-dt * 22);
            d.offK *= Math.exp(-dt * 9);
            const want = d.want.clone().addScaledVector(d.off, d.offK);
            d.hot = null;
            if (d.ok) {
              const s = E.toScreen(want);
              let best = Infinity;
              for (const t of d.targets) {
                const ts = E.toScreen(t.pos());
                const dist = Math.hypot(ts.x - s.x, ts.y - s.y);
                const lim = Math.max(E.mobile ? 62 : 52, t.px ?? 0);
                if (dist < lim && dist < best) { best = dist; d.hot = t; }
              }
              if (d.hot && blocked.length && blocked.some(pos => {
                const ts = E.toScreen(pos());
                return Math.hypot(ts.x - s.x, ts.y - s.y) < best;
              })) d.hot = null;
              for (const t of d.targets) t.gh?.setHot(t === d.hot || t.beacon);   // a socket tucked into the body shows ready from pickup
              if (d.hot) want.lerp(d.hot.pos().add(V(0, 0.15 + (o.userData.liftExtra ?? 0) * 0.3, 0)), 0.3);
            }
            o.position.lerp(want, k);
            if (seat && d.ok && d.hot) land(d, true);
          };
          E.updaters.add(d.up);
        },
        move: p => { if (this.drag) this._follow(this.drag, p); },
        up: async () => {
          const d = this.drag; if (!d) return;
          if (d.ok && d.hot) { land(d, false); return; }
          this.spotRings?.show(false);
          E.updaters.delete(d.up);
          this.drag = null;
          this._clearGuides();
          E.frozen = false;
          sfx.back();
          await this.back(d.o, d.origin);
          reglow();
        },
      };
    });
  }

  // snap a part into a slot: glide in, click, a small bounce and ring
  // via: a point (in the slot's parent) to line up at first, then slide on in from there (a pack into its bay)
  async snapInto(o, slot, { dur = 0.2, sound = true, arc = 0, via = null } = {}) {
    const E = this.E;
    slot.parent.attach(o);
    o.userData.busy = true;
    if (via) {
      await E.move(o, { pos: via, quat: slot.quat, dur: 0.18, arc: 0.06, ez: ease.out });
      await E.move(o, { pos: slot.pos, quat: slot.quat, dur: 0.34, ez: ease.inOut });
    } else await E.move(o, { pos: slot.pos, quat: slot.quat, dur, arc, ez: ease.out });
    o.userData.busy = false;
    if (sound) sfx.snap(this.snaps++);
    const b = E.bounds([o]);
    E.ripple(b.getCenter(V()), Math.max(0.16, Math.min(0.6, b.getSize(V()).length() * 0.3)));
    E.squash(o);
  }

  // Show the step's hand right away instead of after the idle wait (steps marked hintNow, a cover just loosened).
  // It waits for the camera to finish reframing the step (at most 1.5 s), so it is not drawn over a view still
  // moving, and for a finger still down from the last action to lift; it goes as soon as the player touches the screen.
  _hintSoon() {
    const E = this.E, spec = this.hintSpec, t0 = E.time;
    const show = () => {
      if (this.dead || this.drag || this.hintSpec !== spec || this.hintShown) return true;
      if (E.pointerId !== null || (!E.camSettled() && E.time - t0 < 1.5)) return false;
      this.idle = 0; this.hintShown = true; this.hooks.hint?.(spec); return true;
    };
    if (!show()) { const w = () => { if (show()) E.updaters.delete(w); }; E.updaters.add(w); }
  }

  // ---------- step types ----------
  async place(s) {
    const slots = s.slots.map(k => ({ key: k, ...this.ctx.slots[k] }));
    this._spots(slots.map((sl, i) => ({ pos: () => sl.parent.localToWorld(sl.pos.clone()), part: sl.src ?? this.n(s.items[i] ?? s.items[0]) })));
    let first = true;
    while (slots.some(sl => !sl.filled)) {
      const drag = this._dragStep({
        items: s.items,
        targets: o => slots.filter(sl => !sl.filled && (!sl.kind || sl.kind === o.userData.kind)).map(sl => ({
          // a slot deep inside the object (entry: where its opening is) is aimed at, shown and hinted at its
          // opening, with the part's ghost half way in; once dropped there the part slides on in by itself
          pos: () => sl.parent.localToWorld((sl.entry ?? sl.pos).clone()), sl, px: sl.px, beacon: sl.beacon,
          ghost: { src: sl.src ?? o, parent: sl.parent, pos: sl.entry ?? sl.pos, quat: sl.quat },
        })),
      });
      if ((first && s.hintNow) || s.teach) this._hintSoon();       // teach: every part, not just the first
      first = false;
      const { obj, target } = await drag;
      if (this.dead) return;
      target.sl.filled = true;
      this.spotRings?.drop(slots.indexOf(target.sl));
      obj.userData.done = true;
      obj.userData.frameBox = null;
      this.ctx.loose.delete(obj.name);
      await this.snapInto(obj, target.sl, { via: target.sl.entry });
      this._tick();
      if (s.onSnap) await s.onSnap(obj, target.sl, this.ctx, this.E);
    }
  }

  _teachLesson(name) {
    if (this.hooks.learn?.(name)) this._hintSoon();
  }

  // Sockets open in order. Other leads can still be picked up and put back.
  async circuit(s) {
    const E = this.E, ctx = this.ctx;
    const pairs = s.items.map(name => ({ name, slot: ctx.slots[name + 'Slot'], lamp: this.n(name + 'Lamp') }));
    for (const [index, { name, slot, lamp }] of pairs.entries()) {
      const pos = () => slot.parent.localToWorld(slot.pos.clone());
      const drag = this._dragStep({
        items: [name], extra: s.items.slice(index),
        targets: o => [{ pos, ghost: { src: o, parent: slot.parent, pos: slot.pos, quat: slot.quat } }],
        blocked: pairs.filter(pair => pair.name !== name).map(pair => () => pair.slot.parent.localToWorld(pair.slot.pos.clone())),
      });
      if (index === 0) this._teachLesson(s.lesson);
      const { obj } = await drag;
      if (this.dead) return;
      obj.userData.done = true;
      obj.userData.frameBox = null;
      ctx.loose.delete(name);
      await this.snapInto(obj, slot, { sound: false });
      const next = pairs[index + 1];
      if (s.lightsTogether) {
        if (!next) for (const pair of pairs) pair.lamp.userData.signal('on');
      } else {
        lamp.userData.signal('on');
        next?.lamp.userData.signal('ready');
      }
      sfx.plug();
      E.ripple(pos(), 0.16);
      this._tick();
      await s.onConnect?.(obj, slot, ctx, E, index);
      if (this.dead) return;
      if (!next) {
        sfx.sparkle();
        E.sparks(pos(), 0.3, 7, [0xffffff, 0xc6f9c8]);
      }
    }
  }

  // The iron stays in hand as the player moves between joints.
  solder(s) {
    const E = this.E, iron = this.n(s.tool), points = s.points.map(name => this.n(name));
    const deck = s.deckTilt ? this.n('main') : null;
    const rest = deck && { pos: deck.position.clone(), quat: deck.quaternion.clone(), angle: deck.rotation.x };
    let tilt = 0;
    const poseDeck = amount => {
      tilt = amount;
      deck.rotation.x = rest.angle + s.deckTilt * amount;
      deck.position.y = rest.pos.y + (s.deckLift ?? 0.28) * deck.scale.y * amount;
    };
    let held = null, hovered = null, dwell = 0, between = 0;
    const pending = new Set(points);
    const seconds = s.seconds ?? 0.77;
    const ring = document.createElement('div');
    ring.className = 'solder-progress';
    ring.setAttribute('aria-hidden', 'true');
    ring.hidden = true;
    document.body.appendChild(ring);
    let completeUntil = 0;
    const showProgress = (tip, progress) => {
      const p = E.toScreen(tip);
      ring.style.left = p.x + 'px';
      ring.style.top = p.y + 'px';
      ring.style.setProperty('--solder-fill', (progress * 360) + 'deg');
      ring.hidden = false;
    };
    const at = point => point.localToWorld(V(0, 0.035, 0));
    const hint = () => ({
      kind: 'drag', holdAtTarget: true, from: () => E.toScreen(E.bounds([iron]).getCenter(V())),
      to: () => E.toScreen(at(pending.values().next().value)),
    });
    E.glow(iron, true);
    this._setHint(hint());
    this._teachLesson(s.lesson);
    return new Promise(resolve => {
      const release = () => {
        if (!held) return;
        const { origin } = held;
        held = hovered = null;
        dwell = 0;
        ring.hidden = true;
        completeUntil = 0;
        for (const point of pending) E.glow(point, false);
        E.frozen = false;
        E.updaters.delete(update);
        return Promise.all([
          this.back(iron, origin, 0.35),
          deck && E.move(deck, { pos: rest.pos, quat: rest.quat, dur: 0.3 }).then(() => { tilt = 0; }),
        ]);
      };
      this.solderEnd = () => {
        E.updaters.delete(update);
        if (deck && this.dead) {
          deck.position.copy(rest.pos);
          deck.quaternion.copy(rest.quat);
        }
        ring.remove();
        this.solderEnd = null;
      };
      const update = dt => {
        if (!held) return;
        let nearest = null, distance = Infinity;
        if (deck) poseDeck(Math.min(1, tilt + dt / 0.28));
        const p = held.p;
        for (const point of pending) {
          const q = E.toScreen(at(point));
          const d = Math.hypot(q.x - p.x, q.y - p.y);
          if (d < distance) { distance = d; nearest = point; }
        }
        const hot = distance < (p.touch || E.mobile ? 42 : 32) ? nearest : null;
        if (hovered !== hot) { hovered = hot; dwell = 0; }
        const k = 1 - Math.exp(-dt * 30);
        const tip = hot ? at(hot) : E.groundAt(p.x, p.y, Math.max(0.3, held.y * 0.7));
        iron.position.lerp(tip, k);
        if (!hot) {
          if (E.time >= completeUntil) ring.hidden = true;
          between += dt;
          if (between >= 5 && !this.hintShown) {
            const next = pending.values().next().value;
            this.hintShown = true;
            this.hooks.hint?.({ ...hint(), to: () => E.toScreen(at(next)) });
          }
          return;
        }
        if (this.hintShown) this._acted();
        between = 0;
        const seated = (!deck || tilt >= 1) && iron.position.distanceToSquared(tip) <= 0.01;
        if (seated) {
          const before = dwell;
          dwell += dt;
          if (before === 0 || Math.floor(before * 3 / seconds) < Math.floor(dwell * 3 / seconds)) {
            if (dwell < seconds) sfx.solderHeat(dwell / seconds);
          }
        }
        showProgress(tip, Math.min(1, dwell / seconds));
        if (dwell < seconds) return;
        completeUntil = E.time + 0.12;
        pending.delete(hot);
        hot.userData.join();
        E.glow(hot, false);
        s.onJoin?.(E, tip);
        E.squash(hot, 0.11);
        this._tick();
        if (pending.size) return;
        this._setHint(null);
        E.handler = null;
        E.updaters.delete(update);
        E.wait(0.12).then(() => {
          if (this.dead) return;
          this.solderEnd();
          release().then(resolve);
        });
      };
      E.handler = {
        down: p => {
          if (held || iron.userData.busy) return;
          this._acted();
          if (!E.pick(p.x, p.y, [iron])) return;
          held = this._lift(iron, p, s.heldRotation ? Q(...s.heldRotation) : undefined);
          E.frozen = true;
          E.glow(iron, false);
          for (const point of pending) E.glow(point, true);
          E.updaters.add(update);
        },
        move: p => {
          if (!held) return;
          if (Math.hypot(p.x - held.p.x, p.y - held.p.y) > 3) { between = 0; this._acted(); }
          held.p = p;
        },
        up: async () => {
          await release();
          if (!this.dead && pending.size) E.glow(iron, true);
        },
      };
    });
  }

  // grab a part of the object itself and set it down at its ghost (open or close a casing / cover)
  async move(s) {
    const o = this.n(s.item), slot = typeof s.to === 'function' ? s.to(this.ctx, this.E) : this.ctx.slots[s.to];
    const drag = this._dragStep({
      items: [s.item], extra: [s.item],
      targets: () => [{ pos: () => slot.parent.localToWorld(slot.pos.clone()), ghost: { src: o, parent: slot.parent, pos: slot.pos, quat: slot.quat }, px: 90 }],
    });
    // a cover whose last screw just came out (and has lifted free), or a step marked hintNow: no idle wait for the hand
    if (this.loosened === o || s.hintNow || s.teach) { this.loosened = null; this._hintSoon(); }
    const { obj } = await drag;
    if (this.dead) return;
    s.open ? sfx.open() : sfx.close();
    await this.snapInto(obj, slot, { dur: 0.32, arc: 0.35, sound: false });
    sfx.click();
    this._tick();
  }

  // The screwdriver: carried to the first screw, it seats there; then the player turns it with a circular drag
  // round the screw (anywhere on the screen, any size of circle). The screw and the driver follow the hand exactly:
  // about half a turn backs a screw out (anticlockwise on screen) or drives it home (clockwise). Each screw done,
  // the driver glides on to the next by itself, and the same circling carries on there. Only after the last screw
  // does it go back to its place. Unscrewing drops each screw in the dish; screwing in hops each one from the dish
  // into its hole first. A curved arrow round the screw shows the way to turn.
  async tool(s) {
    const E = this.E, driver = this.n(s.tool), out = s.mode !== 'in';
    const head = sc => sc.localToWorld(V(0, sc.userData.head ?? 0.06, 0));
    const hole = sc => sc.userData.parent0.localToWorld(sc.userData.inPos.clone().setY(sc.userData.inPos.y + (sc.userData.head ?? 0.06)));
    // `along`: the driver lines up with the screw's own axis (screws in a wall or a back panel); otherwise it stands upright
    const axis = sc => (s.along ? sc.userData.parent0.getWorldQuaternion(new THREE.Quaternion()) : Q());
    const at = sc => (out ? head(sc) : hole(sc));
    const first = this.n(s.at[0]);
    // the ghost shows the screwdriver standing on the first screw, ready to turn
    const start = this._dragStep({
      items: [s.tool], seat: true,
      targets: o => (o === driver ? [{ pos: () => at(first), ghost: { src: driver, parent: E.scene, pos: at(first), quat: axis(first) } }] : []),
    });
    if (s.hintNow) this._hintSoon();
    const { held } = await start;
    if (this.dead) return;
    driver.userData.busy = true;
    E.scene.attach(driver);
    const zoomSeated = s.seatedFocus && (!s.portraitSeated || E.portrait);
    E.frozen = !zoomSeated;
    if (zoomSeated) {
      if (s.portraitSeated) E.outline.assistOn = false;
      this.seatedToolStep = { ...s, focus: s.seatedFocus, zoom: s.seatedZoom };
      this._focus(this.seatedToolStep);
    }
    const dir = out ? -1 : 1, NEED = Math.PI, CLICKS = 8;
    // the circling: angle swept round the current screw's centre on screen. Only the right way counts, the wrong
    // way is simply ignored (never undone), and a wobbly or small circle works as well as a neat one
    let g = held ? { a: null } : null, cur = null;
    const turnBy = da => { if (cur) cur(da); };
    E.handler = {
      down: p => { this._acted(); g = { a: null }; this._move(p); },
      move: p => {
        if (!g || !cur) { if (g) g.last = p; return; }
        const c = this._spinC();
        if (Math.hypot(p.x - c.x, p.y - c.y) < 8) return;          // too close to the centre to read a direction
        const a = Math.atan2(p.y - c.y, p.x - c.x);
        if (g.a != null) { let da = a - g.a; if (da > Math.PI) da -= Math.PI * 2; else if (da < -Math.PI) da += Math.PI * 2; if (da * dir > 0) turnBy(Math.abs(da)); }
        g.a = a;
      },
      up: () => { g = null; },
    };
    this._move = p => this.E.handler?.move?.(p);
    for (let k = 0; k < s.at.length; k++) {
      const key = s.at[k], sc = this.n(key);
      // screwing in: the screw hops from the dish into its hole while the driver goes there too, so the driver
      // snaps onto the hole the moment it is carried over it (it used to wait where it was let go until the screw
      // had landed)
      let hop = null;
      if (!out) {
        sc.userData.parent0.attach(sc);
        hop = E.move(sc, { pos: sc.userData.outPos, quat: Q(), dur: 0.28, arc: 0.35 }).then(() => sfx.click());
      }
      // on to the next screw by itself
      if (k > 0) await E.move(driver, { pos: at(sc).add(V(0, 0.06, 0)), quat: axis(sc), dur: 0.3, arc: 0.22, ez: ease.inOut });
      if (this.dead) return;
      // where the screw's head will be once it has landed (screwing out: where it is)
      const top = out ? head(sc) : sc.userData.parent0.localToWorld(sc.userData.outPos.clone().setY(sc.userData.outPos.y + (sc.userData.head ?? 0.06)));
      await E.move(driver, { pos: top, quat: axis(sc), dur: 0.16, ez: ease.out });
      await hop;
      if (this.dead) return;
      // this screw's arrow and hint: a ring round the whole screwdriver standing in it (centred on the tool as the
      // camera sees it), and the circling is measured round the same point. It fades once the player is really turning
      // (the driver's own frameBox is its resting spot for the camera, so measure its real shape here)
      const box = new THREE.Box3(), live = () => box.setFromObject(driver);
      this._spinC = () => E.toScreen(live().getCenter(V()));
      const spin = spinGuide(E, { center: this._spinC, parts: [], box: live, dir, span: Math.PI * 1.3 });
      if (k === 0 || !g) spin.show();                                           // mid-circle it stays away
      this._setHint({ kind: 'turn', from: this._spinC, dir });
      this.spin = spin;
      const end = this.spinEnd = () => { spin.remove(); if (this.spin === spin) this.spin = null; if (this.spinEnd === end) this.spinEnd = null; };
      if (g) g.a = null;                                               // a circle already going carries straight on
      const a0 = driver.rotation.y, q0 = driver.quaternion.clone(), from = sc.position.clone(), to = out ? sc.userData.outPos : sc.userData.inPos;
      await new Promise(res => {
        let acc = 0, clicks = 0;
        cur = da => {
          if (this.dead) { cur = null; res(); return; }
          this._acted();
          acc = Math.min(NEED, acc + da);
          spin.rotate(acc);
          if (acc > 0.12) spin.hide();                                 // really turning: the arrow has done its job
          const p = acc / NEED, turn = -dir * acc;                    // anticlockwise on screen is +y seen from above
          while (clicks < CLICKS && (clicks + 1) / CLICKS <= p) sfx.ratchetTick(clicks++ / CLICKS, out);
          sc.position.lerpVectors(from, to, p);
          sc.rotation.set(0, turn, 0);
          driver.position.copy(head(sc));
          if (s.along) driver.quaternion.copy(q0).multiply(Q(0, turn, 0)); else driver.rotation.set(0, a0 + turn, 0);
          if (acc >= NEED) { cur = null; res(); }
        };
        if (g?.last) { this._move(g.last); g.last = null; }
      });
      end();
      if (this.dead) return;
      sfx.ratchetEnd(out);
      sfx.click();
      E.ripple(head(sc), 0.14, 3);
      if (out) {
        const dish = this.n(s.dish);
        dish.attach(sc);
        E.move(sc, { pos: V((k - (s.at.length - 1) / 2) * 0.13, 0.06, (k % 2) * 0.05), quat: Q(Math.PI / 2, 0, k * 0.8), dur: 0.36, arc: 0.45 }).then(() => sfx.drop());
      } else E.squash(sc, 0.2);
      this._tick();
    }
    this._setHint(null);
    E.handler = null;
    E.frozen = false;
    if (this.seatedToolStep) {
      this.seatedToolStep = null;
      if (s.portraitSeated) E.outline.assistOn = true;
      if (!s.holdSeatedOnPortrait || !E.portrait) this._focus(s);
    }
    // the last screw out: the panel they held comes loose and rises a little while the driver goes home
    const lastOut = out && this.n(s.at.at(-1));
    await Promise.all([this.home(driver, 0.32), lastOut && this._loosen(this.nextStep, lastOut)]);
  }

  // A panel freed by its screws lifts a touch off the body (along the way the screws came out), leaving a clear gap,
  // and waits there, outlined, for the player to take it away. Only for a next step that moves or pulls it.
  async _loosen(next, screw) {
    if (!next || (next.t !== 'move' && next.t !== 'pull')) return;
    const E = this.E, o = this.n(next.item);
    if (!o?.parent) return;
    this.loosened = o;                               // the next step shows its hand at once (see move)
    const sp = screw.userData.parent0, a = screw.userData.inPos, b = screw.userData.outPos;
    const up = sp && a && b ? sp.localToWorld(b.clone()).sub(sp.localToWorld(a.clone())).normalize() : V(0, 1, 0);
    if (!(up.lengthSq() > 0.5)) up.set(0, 1, 0);
    const size = E.bounds([o]).getSize(V()).length();
    const gap = Math.min(0.12, Math.max(0.05, size * 0.036));
    const w0 = o.getWorldPosition(V()), to = o.parent.worldToLocal(w0.clone().addScaledVector(up, gap));
    // and tips a touch, its edge nearest the camera up the most, so the gap under it shows from where the player looks
    const toCam = E.cam.position.clone().sub(w0); toCam.addScaledVector(up, -toCam.dot(up));
    let quat;
    if (toCam.lengthSq() > 1e-6) {
      const axis = toCam.normalize().cross(up).normalize();
      const pq = o.parent.getWorldQuaternion(new THREE.Quaternion());
      const wq = new THREE.Quaternion().setFromAxisAngle(axis, 0.09).multiply(o.getWorldQuaternion(new THREE.Quaternion()));
      quat = pq.invert().multiply(wq);
    }
    sfx.pick();
    await E.move(o, { pos: to, quat, dur: 0.45, ez: ease.out });
  }

  pull(s) {
    const E = this.E, o = this.n(s.item);
    const dirL = V(...s.dir).normalize(), dist = s.dist ?? 0.3;
    const start = o.position.clone();
    const endL = start.clone().addScaledVector(dirL, dist);
    const worldEnd = () => o.parent.localToWorld(endL.clone());
    // a straight lift (a lid, a hatch, a platform out of its box) has no direction on a top-down screen:
    // any drag away from where it sits lifts it, and the hint points to where it will be set down
    const free = Math.abs(dirL.y) > 0.9 && !s.strict;
    const hintTo = () => (free && s.rest && !s.keepHintUntilDone ? o.parent.localToWorld(V(...s.rest)) : worldEnd());
    E.glow(o, true);
    this._setHint({ kind: 'drag', from: () => E.toScreen(o.getWorldPosition(V())), to: () => E.toScreen(hintTo()) });
    if (s.keepHintUntilDone) {
      this.hintShown = true;
      this.hooks.hint?.(this.hintSpec);
    } else if (this.loosened === o || s.hintNow || s.teach) {
      this.loosened = null;
      this._hintSoon();
    }
    return new Promise(resolve => {
      let d = null;
      E.handler = {
        down: p => {
          if (!s.keepHintUntilDone) this._acted();
          if (!E.pick(p.x, p.y, [o])) {
            if (!s.keepHintUntilDone) this._miss(p);
            return;
          }
          E.frozen = true;
          E.glow(o, false);
          sfx.pick();
          const s0 = E.toScreen(o.parent.localToWorld(start.clone())), s1 = E.toScreen(worldEnd());
          const dx = s1.x - s0.x, dy = s1.y - s0.y, L = Math.max(Math.hypot(dx, dy), 1);
          d = { p0: p, ux: dx / L, uy: dy / L, L };
          this.guideH = E.guide(hintTo, () => o.getWorldPosition(V()), { n: 3, mode: 'path' });
        },
        move: p => {
          if (!d) return;
          const amt = free ? Math.hypot(p.x - d.p0.x, p.y - d.p0.y) : (p.x - d.p0.x) * d.ux + (p.y - d.p0.y) * d.uy;
          const need = free ? (E.mobile ? 60 : 50) : Math.min(d.L * 0.7, 48);
          const k = Math.max(0, Math.min(1, amt / Math.max(d.L, need / 0.7)));
          o.position.lerpVectors(start, endL, k * 0.7);
          if (amt >= need) {
            if (s.keepHintUntilDone) this._setHint(null);
            E.handler = null; E.frozen = false;
            this._clearGuides();
            d = null;
            (async () => {
              (s.sound ? sfx[s.sound] : sfx.unplug).call(sfx);
              await E.move(o, { pos: s.rest ? V(...s.rest) : endL, quat: s.restRot ? Q(...s.restRot) : undefined, dur: 0.22, arc: s.arc ?? 0.12, ez: ease.out });
              E.ripple(o.getWorldPosition(V()), 0.14, 3);
              if (s.squash !== false) E.squash(o, 0.12);
              this._tick();
              resolve();
            })();
          }
        },
        up: async () => {
          if (!d) return;
          d = null; E.frozen = false;
          this._clearGuides();
          await E.move(o, { pos: start, dur: 0.18, ez: ease.out });
          E.glow(o, true);
        },
      };
    });
  }

  // Lift a part out and drop it in a tray. `item` is one part; `items` several, taken out in any order (each one
  // glowing until it is out, the hand showing the first still in), with `at`/`atRot` then keyed by part name so each
  // has its own spot in the tray. Once in the tray a part stays in view but is no longer handled. Teach once: the
  // hand (hintNow) shows only for the first part; the rest just glow, and the hand comes back after 3 s idle.
  async remove(s) {
    if (!s.items) return this._removeOne(s, [s.item]);
    const left = [...s.items];
    try {
      while (left.length && !this.dead) {
        const o = await this._removeOne(s, left, left.length === s.items.length || s.teach);
        left.splice(left.indexOf(o.name), 1);
        this.hintWait = s.teach ? 0.6 : 3;
      }
    } finally { this.hintWait = s.teach ? 0.6 : null; }
  }
  _removeOne(s, names, teach = true) {
    const E = this.E, tray = this.n(s.to), objs = names.map(k => this.n(k)), many = !!s.items;
    const atOf = o => (many ? s.at?.[o.name] : s.at) ?? [0, 0.12, 0], rotOf = o => (many ? s.atRot?.[o.name] : s.atRot);
    const first = objs[0];
    const trayPos = (o = first) => tray.localToWorld(V(...atOf(o)));
    const glowAll = on => { for (const x of objs) E.glow(x, on); };
    glowAll(true);
    this._setHint({ kind: 'drag', from: () => E.toScreen(first.getWorldPosition(V())), to: () => E.toScreen(trayPos()) });
    this._spots([{ pos: trayPos, part: first }]);
    if ((s.hintNow || s.teach) && teach) this._hintSoon();
    return new Promise(resolve => {
      let d = null, o = null;
      E.handler = {
        down: p => {
          this._acted();
          o = E.pick(p.x, p.y, objs);
          if (!o) { this._miss(p); return; }
          glowAll(false);
          E.frozen = true;
          d = this._lift(o, p);
          d.start = o.getWorldPosition(V());
          this.spotRings?.show(true);
          d.up = dt => { o.position.lerp(d.want.clone().addScaledVector(d.off, d.offK *= Math.exp(-dt * 9)), 1 - Math.exp(-dt * 20)); };
          E.updaters.add(d.up);
          const dest = () => trayPos(o);
          this.guideH = E.guide(dest, () => o.getWorldPosition(V()));
        },
        move: p => {
          if (!d) return;
          this._follow(d, p);
          const s0 = E.toScreen(d.start), s1 = E.toScreen(o.position);
          if (Math.hypot(s1.x - s0.x, s1.y - s0.y) > (E.mobile ? 70 : 60)) {
            E.updaters.delete(d.up); d = null;
            E.handler = null; E.frozen = false;
            this._clearGuides(); this._spotsEnd();
            (async () => {
              sfx.whoosh();
              E.raise(o, false);
              tray.attach(o);
              const at = atOf(o), rot = rotOf(o);
              await E.move(o, { pos: V(...at), quat: rot ? Q(...rot) : o.quaternion, dur: 0.45, arc: 0.6 });
              o.userData.done = true;
              sfx.drop();
              E.squash(o, 0.08);
              this._tick();
              resolve(o);
            })();
          }
        },
        up: async () => {
          if (!d) return;
          E.updaters.delete(d.up); E.frozen = false;
          this.spotRings?.show(false);
          const origin = d.origin; d = null;
          this._clearGuides();
          sfx.back();
          await this.back(o, origin, 0.25);
          glowAll(true);
        },
      };
    });
  }

  tap(s) {
    const E = this.E, o = this.n(s.item);
    E.glow(o, true);
    this._setHint({ kind: 'tap', from: () => E.toScreen(o.getWorldPosition(V())) });
    // `reach` (px, phones only): a wider invisible touch area round a small button, the button itself unchanged
    const reach = E.mobile ? Math.max(54, s.reach ?? 0) : 40;
    let pressed = false;
    return new Promise(resolve => {
      const down = async p => {
        if (pressed) return;                     // one press only: a second tap can never start it again
        this._acted();
        if (!E.pick(p.x, p.y, [o], reach)) { this._miss(p); return; }
        pressed = true;
        E.handler = null;
        E.glow(o, false);
        // the press answers at once: the click, the ring round the button and the buzz all come with the touch,
        // then the button goes down and back up
        sfx.press();
        E.ripple(o.getWorldPosition(V()), 0.18, 3);
        this._tick();
        if (s.press !== false) {
          const axis = s.pressAxis ?? 'y';
          const origin = o.position[axis], depth = s.depth ?? 0.03;
          await E.tween(0.07, t => { o.position[axis] = origin - depth * t; });
          await E.tween(0.16, t => { o.position[axis] = origin - depth * (1 - t); }, ease.out);
        }
        // done with the press: no hint is waiting any more, so the idle hand cannot turn up in the middle of what the
        // tap plays out (the music box's long finale outlasted the idle wait and the hand pointed at the open lid)
        this._setHint(null);
        if (s.run) await s.run(this.ctx, this.E, this);
        resolve();
      };
      // `extra`: a tap from a second finger while another one is already on the screen counts just the same
      E.handler = { down, extra: down };
    });
  }

  // Cleaning. Once the cloth is in hand (or the finger is on the object, with no cloth), a faint hand rubs to and
  // fro over the dirt still left; it goes as soon as the rubbing counts and
  // comes back if the rubbing stops for 3 s before it is clean. Each smudge thins where the cloth actually passes
  // over it, so what is left is really what has not been wiped yet. Two seconds without rubbing, the smudges still
  // there breathe a soft ivory glow (the clean ones never do); it fades as soon as the rubbing carries on. Once about
  // nine tenths of the dust is gone the last of it lifts away by itself and the step is done.
  rub(s) {
    const E = this.E, o = this.n(s.item), tool = s.tool && this.n(s.tool);
    const dirt = s.dirt.map(k => this.n(k));
    const need = s.px ?? 900;
    const surface = s.surface?.(this.ctx);
    const cleanArea = surface?.highlight ?? o;
    let done = 0, last = null, d = null, lastSound = 0, wipe = null, still = 0, on = false, over = false;
    // each smudge's own share of the work, by its size; a stroke counts towards those it passes over
    const area = dirt.map(m => { const b = new THREE.Box3().setFromObject(m), z = b.getSize(V()); return Math.max(z.x * z.z, 1e-4); });
    const total = area.reduce((a, b) => a + b, 0), clean = dirt.map(() => 0);
    const needEach = area.map(a => need * 1.6 * a / total);
    const left = () => dirt.filter((m, i) => clean[i] < 0.9);
    const hint = { kind: 'rub', soft: true, from: () => E.toScreen(E.bounds(left().length ? left() : dirt).getCenter(V())) };
    // the glow: a soft round ivory aura under each smudge, a little wider than it, lit additively; and the smudge
    // itself breathes very slightly with it, so the cue reads on a pale case as well as on a black record
    const aura = glowTexture();
    const halos = dirt.map(m => {
      const h = new THREE.Mesh(m.geometry, new THREE.MeshBasicMaterial({ map: aura, color: 0xfff1d6, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
      h.scale.setScalar(1.45); h.position.y = -0.0004; h.renderOrder = 0; h.userData.fx = true; h.raycast = () => {};
      m.userData.s0 ??= m.scale.x;
      m.add(h); return h;
    });
    let rubbedAt = -1, glow = 0;
    const pulse = dt => {
      const want = rubbedAt >= 0 && !over && E.time - rubbedAt > 2 ? 1 : 0;
      glow += (want - glow) * (1 - Math.exp(-dt * (want ? 3 : 10)));
      const a = 0.5 + 0.5 * Math.sin(E.time * 3.2);
      halos.forEach((h, i) => {
        const k = glow * Math.max(0, 1 - clean[i] / 0.9);
        h.material.opacity = k * (0.22 + 0.38 * a); h.visible = h.material.opacity > 0.003;
        dirt[i].scale.setScalar(dirt[i].userData.s0 * (1 + 0.06 * k * a));
      });
    };
    E.updaters.add(pulse);
    const dropHalos = () => { E.updaters.delete(pulse); dirt.forEach(m => m.scale.setScalar(m.userData.s0)); for (const h of halos) { h.parent?.remove(h); h.material.dispose(); } };
    const showHand = () => { this.idle = 0; this.hintShown = true; this.hooks.hint?.(hint); };
    const hideHand = () => { if (this.hintShown) { this.hintShown = false; this.hooks.hint?.(null); } };
    const watch = dt => {                                   // holding on without rubbing: the hand shows how again
      if (!d) return;
      still += dt;
      if (still > 3 && !this.hintShown) showHand();
    };
    const ready = () => { still = 0; showHand(); E.updaters.add(watch); };
    const unready = () => E.updaters.delete(watch);
    this.wipeEnd = () => { wipe?.stop(); wipe = null; unready(); dropHalos(); if (d?.up) E.updaters.delete(d.up); };     // leaving mid-rub silences the cloth and lets it go
    E.glow(tool ?? o, true);
    this._setHint(hint);
    return new Promise(resolve => {
      const finish = async () => {
        over = true;
        E.handler = null; E.frozen = false;
        wipe?.stop(); wipe = null;
        unready(); hideHand();
        if (d?.up) E.updaters.delete(d.up);
        d = null;
        if (tool) E.glow(cleanArea, false);
        dropHalos();
        sfx.sparkle();
        E.sparks(E.bounds([cleanArea]).getCenter(V()), 0.4, 6);
        // the last wisps of dust lift away
        const from = dirt.map(m => m.material.opacity);
        await E.tween(0.3, t => dirt.forEach((m, i) => { m.material.opacity = from[i] * (1 - t); }), ease.out);
        for (const m of dirt) m.visible = false;
        this._tick();
        if (tool) await this.home(tool);
        resolve();
      };
      E.handler = {
        down: p => {
          this._acted();
          if (tool) {
            if (d || tool.userData.busy) return;          // still on its way back to the bench from the last go
            if (!E.pick(p.x, p.y, [tool, cleanArea, ...dirt])) { this._miss(p); return; }
            E.glow(tool, false); E.glow(cleanArea, true);        // tool in hand: now the thing to clean lights up
            const g = d = this._lift(tool, p, surface?.quat);
            g.up = dt => tool.position.lerp(g.want, 1 - Math.exp(-dt * 24));
            E.updaters.add(d.up);
          } else if (!E.pick(p.x, p.y, [cleanArea, ...dirt])) { this._miss(p); return; }
          else d = {};
          E.frozen = true;
          last = p; on = !!E.pick(p.x, p.y, [cleanArea, ...dirt], 60);
          ready();
        },
        move: p => {
          if (!d) return;
          if (tool) {
            this._follow(d, s.directTouch && p.touch ? { ...p, touch: false } : p);
            if (surface) {
              E.ray.setFromCamera(E._ndc(p.x, p.y), E.cam);
              const hit = E.ray.ray.intersectPlane(surface.plane, V());
              if (hit && hit.distanceToSquared(surface.center) < 0.8) d.want.copy(hit).addScaledVector(surface.plane.normal, 0.06);
            }
          }
          const step = Math.hypot(p.x - last.x, p.y - last.y);
          last = p;
          // only strokes made over the dirt count: the way there (carrying the cloth across) cleans nothing
          const was = on; on = !!E.pick(p.x, p.y, [cleanArea, ...dirt], 60);
          if (!on || !was) return;
          done += step;
          if (step > 0.5) { still = 0; rubbedAt = E.time; if (this.hintShown && done > 40) hideHand(); }   // really rubbing now
          // the cloth's pad (or the finger) wipes the smudges it is over, fully at its middle and less towards its edge
          const useCloth = tool && !surface && !(s.directTouch && p.touch);
          const at = useCloth ? E.toScreen(tool.getWorldPosition(V())) : p;
          const reach = E.mobile || (s.directTouch && p.touch) ? 46 : 34;
          dirt.forEach((m, i) => {
            if (clean[i] >= 1) return;
            const b = E.bounds([m]), c = E.toScreen(b.getCenter(V())), sz = b.getSize(V());
            const r = Math.max(sz.x, sz.z) * 0.5 * E.view.ppu + reach;
            const w = Math.min(1, 1.5 * Math.max(0, 1 - Math.hypot(at.x - c.x, at.y - c.y) / r));
            if (!w) return;
            clean[i] = Math.min(1, clean[i] + step * w / needEach[i]);
            m.material.opacity = (m.userData.op0 ??= m.material.opacity) * (1 - clean[i]);
          });
          const k = clean.reduce((a, c, i) => a + c * area[i], 0) / total;
          s.onProgress?.(k, this.ctx);
          // the cloth's sound follows the hand: faster strokes are louder and a little brighter
          const dt = Math.max(1 / 120, this.E.time - lastSound); lastSound = this.E.time;
          wipe ??= sfx.wipe();
          wipe?.set(step / dt / (E.mobile ? 1100 : 1500));
          if (k >= 0.9) finish();
        },
        up: async () => {
          if (!d) return;
          E.frozen = false;
          wipe?.stop(); wipe = null;
          unready(); hideHand();
          const g = d; d = null;                          // let go at once: a new grab may come before the cloth is home
          if (tool) { E.updaters.delete(g.up); E.glow(cleanArea, false); await this.home(tool); if (!d && !this.dead) E.glow(tool, true); }
        },
      };
    });
  }

  // Cut along a line with a tool: a letter opener along an envelope's sealed edge. `from`/`to` are the line's ends in
  // the item's own space (its +y is up). Picked up, the tool shows a dotted guide along the line; brought to the cut,
  // it locks onto the line and slides along it with the hand, so the cut only ever grows from where it has reached.
  // Letting go keeps the cut so far. `onProgress(k)` follows it; `cutRot` is the blade's pose on the line (item space).
  slice(s) {
    const E = this.E, tool = this.n(s.tool), it = this.n(s.item);
    const A = () => it.localToWorld(V(...s.from)), B = () => it.localToWorld(V(...s.to));
    const at = k => A().lerp(B(), k);
    const cutQ = () => it.getWorldQuaternion(new THREE.Quaternion()).multiply(Q(...(s.cutRot ?? [0, 0, 0])));
    let prog = 0, d = null, cutting = false, slit = null, lastT = 0, done = false, picked = false;
    // the guide: bold bright-white dots printed along the line (each on a dark rim, so it reads on pale paper),
    // gently pulsing from the start, brighter while the tool is in hand; each dash fades as the cut passes it
    const N = s.dashes ?? 24;
    const guide = new THREE.Group(); guide.userData.noBounds = true;
    const a0 = V(...s.from), a1 = V(...s.to), len = a0.distanceTo(a1), dir = a1.clone().sub(a0).normalize();
    const r = Math.min(0.021, len / N * 0.27);                      // round dots, each on a slightly larger darker one
    const dashGeo = new THREE.CircleGeometry(r, 20).rotateX(-Math.PI / 2);
    const edgeGeo = new THREE.CircleGeometry(r * 1.38, 20).rotateX(-Math.PI / 2);
    const dashes = [];
    for (let i = 0; i < N; i++) {
      const g = new THREE.Group();
      g.position.copy(a0).lerp(a1, (i + 0.5) / N).add(V(0, 0.004, 0));
      g.rotation.y = -Math.atan2(dir.z, dir.x);
      const edge = new THREE.Mesh(edgeGeo, new THREE.MeshBasicMaterial({ color: 0x3a2c20, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
      const dash = new THREE.Mesh(dashGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
      dash.position.y = 0.0008;
      for (const m of [edge, dash]) { m.userData.fx = true; m.raycast = () => {}; m.renderOrder = 3; g.add(m); }
      g.userData.cut = 0;
      guide.add(g); dashes.push(g);
    }
    it.add(guide);
    let show = 0, want = 0.8;
    const fade = dt => {
      show += (want - show) * (1 - Math.exp(-dt * 8));
      const beat = 0.5 + 0.5 * Math.sin(E.time * 4.2);
      dashes.forEach((g, i) => {
        const gone = (i + 0.5) / N <= prog ? 1 : 0;                  // cut past: it fades away over a moment
        g.userData.cut += (gone - g.userData.cut) * (1 - Math.exp(-dt * 7));
        const a = show * (0.72 + 0.28 * beat) * (1 - g.userData.cut);
        g.children[0].material.opacity = a * 0.6; g.children[1].material.opacity = Math.min(1, a * 1.15);
        g.scale.setScalar(1 + 0.08 * beat * show);
        g.visible = a > 0.01;
      });
    };
    E.updaters.add(fade);
    const end = this.sliceEnd = () => {
      E.updaters.delete(fade); E.updaters.delete(watch); slit?.stop(); slit = null;
      if (d?.up) E.updaters.delete(d.up);
      guide.removeFromParent(); dashGeo.dispose(); edgeGeo.dispose();
      for (const g of dashes) for (const m of g.children) m.material.dispose();
      if (this.sliceEnd === end) this.sliceEnd = null;
    };
    // the hand: once the tool is in hand it shows the cut along the line from where it has reached, goes as soon as
    // the cut really moves on, and comes back if the cutting stalls for 3 s
    let still = 0, from = 0;
    const showHand = () => { from = prog; this.idle = 0; this.hintShown = true; this.hooks.hint?.(hint()); };
    const hideHand = () => { if (this.hintShown) { this.hintShown = false; this.hooks.hint?.(null); } };
    const watch = dt => { if (!d || done) return; still += dt; if (still > 3 && !this.hintShown) showHand(); };
    E.glow(tool, true);
    const hint = () => (picked ? { kind: 'drag', from: () => E.toScreen(at(prog)), to: () => E.toScreen(B()) } : { kind: 'drag', from: () => E.toScreen(E.bounds([tool]).getCenter(V())), to: () => E.toScreen(A()) });
    this._setHint(hint());
    return new Promise(resolve => {
      E.handler = {
        down: p => {
          this._acted();
          if (d) return;
          if (!E.pick(p.x, p.y, [tool], E.mobile ? 50 : 36)) { this._miss(p); return; }
          d = this._lift(tool, p);
          E.frozen = true; E.glow(tool, false);
          want = 1; picked = true; this._setHint(hint());
          still = 0; showHand(); E.updaters.add(watch);
          const held = tool.userData.held ? tool.userData.held.clone() : tool.quaternion.clone();
          d.up = dt => {
            const k = 1 - Math.exp(-dt * 22);
            if (cutting) { tool.position.lerp(at(prog).add(V(0, s.lift ?? 0.02, 0)), k); tool.quaternion.slerp(cutQ(), k); }
            else { tool.position.lerp(d.want, k); tool.quaternion.slerp(held, k * 0.6); }
          };
          E.updaters.add(d.up);
        },
        move: p => {
          if (!d || done) return;
          this._follow(d, p);
          // where the hand is along the line, and how far from it on screen
          const up = d.touch ? Math.min(70, E.h * 0.08) : 0, hy = p.y - up;    // a finger holds the tool a little above itself
          const a = A(), b = B(), ab = b.clone().sub(a), g = E.groundAt(p.x, hy, a.y);
          const t = Math.max(0, Math.min(1, V(g.x - a.x, 0, g.z - a.z).dot(V(ab.x, 0, ab.z)) / Math.max(1e-6, ab.x * ab.x + ab.z * ab.z)));
          const ps = E.toScreen(at(t));
          // forgiving: a wide band round the line (wider still once cutting, so a wobble does not lose it), and the
          // hand may run a good way ahead of the cut; it takes the cut up from where it has reached, never skipping
          const reach = (E.mobile ? 110 : 85) * (cutting ? 1.4 : 1);
          const near = Math.hypot(ps.x - p.x, ps.y - hy) < reach;
          cutting = near && t > prog - 0.2 && t < prog + 0.45;
          if (!cutting) { slit?.set(0); return; }
          if (t > prog) {
            const step = t - prog; prog = t;
            const dt = Math.max(1 / 120, E.time - lastT); lastT = E.time;
            slit ??= sfx.slit();
            slit?.set(step * len * E.view.ppu / dt / (E.mobile ? 900 : 1200));
            s.onProgress?.(prog, this.ctx);
            still = 0;
            if (this.hintShown && prog - from > 0.06) hideHand();    // really cutting now
          }
          if (prog >= 0.97) {
            done = true; prog = 1; s.onProgress?.(1, this.ctx); hideHand();
            E.handler = null; E.frozen = false;
            sfx.slitDone();
            E.updaters.delete(d.up); d = null;
            end();
            this._tick();
            this.home(tool).then(resolve);
          }
        },
        up: async () => {
          if (!d) return;
          E.updaters.delete(d.up); d = null; cutting = false;
          E.frozen = false; want = 0.8;
          E.updaters.delete(watch); hideHand();
          slit?.stop(); slit = null;
          await this.home(tool);
          if (!done) E.glow(tool, true);
        },
      };
    });
  }

  hold(s) {
    const E = this.E, o = this.n(s.item);
    let held = false, t = 0, tick = 0;
    E.glow(o, true);
    this._setHint({ kind: 'hold', from: () => E.toScreen(o.getWorldPosition(V())) });
    return new Promise(resolve => {
      const up = dt => {
        if (!held) return;
        t += dt; tick += dt;
        if (tick > 0.09) { tick = 0; sfx.rewind(); }
        s.onProgress?.(Math.min(1, t / s.secs), dt, this.ctx);
        if (t >= s.secs) { E.updaters.delete(up); E.handler = null; held = false; E.glow(o, false); this._tick(); resolve(); }
      };
      E.updaters.add(up);
      E.handler = {
        down: p => { this._acted(); if (E.pick(p.x, p.y, [o], 60)) { held = true; E.glow(o, false); s.onHold?.(true, this.ctx); } else this._miss(p); },
        up: () => { if (held) { held = false; s.onHold?.(false, this.ctx); E.glow(o, true); } },
      };
    });
  }

  // Turn a part by dragging around it (a winding key, a tuning knob, a rotary dial). The angle the finger sweeps
  // round the part's centre on screen turns it; `turns` full turns complete the step. `dir` (1 clockwise on
  // screen, -1 anticlockwise, 0 either) limits the useful direction, `spring` returns the part to its start once
  // done (a rotary dial), `keep: false` loses progress when the finger lifts early (also a rotary dial), and
  // `anywhere` lets the circling start anywhere on the screen rather than on the part.
  turn(s) {
    const E = this.E, o = this.n(s.item), grab = s.grab ? this.n(s.grab) : o;
    const axis = s.axis ?? 'y', need = (s.turns ?? 1) * Math.PI * 2, dir = s.dir ?? 0, sign = s.sign ?? -1, ratio = s.ratio ?? 1;
    const r0 = o.rotation[axis];
    let acc = 0, d = null, lastTick = 0;
    const center = () => E.toScreen(s.at ? o.localToWorld(V(...s.at)) : E.bounds([o]).getCenter(V()));
    const apply = () => { o.rotation[axis] = r0 + sign * acc * ratio; spin?.rotate(acc); if (acc > 0.12) spin?.hide(); s.onProgress?.(Math.min(1, acc / need), this.ctx, acc); };
    E.glow(grab, true);
    this._setHint({ kind: 'turn', from: center, dir: dir || 1 });   // the hand circles the way the part turns
    // the rotation arrow: shown from the start; a tap never hides it, only really turning the right way does (it
    // fades out then), and it comes back if the turn stops for 3 s
    const partC = () => E.toScreen(E.bounds([o]).getCenter(V()));
    const spin = spinGuide(E, {
      center, parts: [grab, o], dir: dir || 1,
      span: s.at ? Math.min(Math.PI * 1.4, Math.max(1.1, need * ratio + 0.7)) : Math.PI * 1.4,
      startAt: s.at ? c => { const p = partC(); return Math.atan2(p.y - c.y, p.x - c.x); } : null,
    });
    spin.show();
    if (s.hintNow) this._hintSoon();
    this.spin = spin;
    const finish = this.spinEnd = () => { spin.remove(); if (this.spin === spin) this.spin = null; if (this.spinEnd === finish) this.spinEnd = null; };
    return new Promise(resolve => {
      E.handler = {
        down: p => {
          this._acted();
          if (!s.anywhere && !E.pick(p.x, p.y, [grab, o], E.mobile ? 60 : 46)) { this._miss(p); return; }
          const c = center();
          d = { c, a: Math.atan2(p.y - c.y, p.x - c.x) };
          E.frozen = true; E.glow(grab, false); sfx.pick();
        },
        move: p => {
          if (!d) return;
          const a = Math.atan2(p.y - d.c.y, p.x - d.c.x);
          let da = a - d.a; d.a = a;
          if (da > Math.PI) da -= Math.PI * 2; else if (da < -Math.PI) da += Math.PI * 2;
          if (Math.hypot(p.x - d.c.x, p.y - d.c.y) < 10) return;     // too close to the centre to read a direction
          acc = Math.max(0, acc + (dir ? da * dir : Math.abs(da)));
          apply();
          if (acc - lastTick > (s.tickEvery ?? 0.45)) { lastTick = acc; (sfx[s.sound ?? 'tick'] ?? sfx.click).call(sfx, acc / need); }
          // `snapAt` (a share of the turn): reaching that far is enough; the part then glides the rest of the way
          // by itself (`onSnap` runs as it starts), so a target zone can be forgiving
          if (acc >= need * (s.snapAt ?? 1)) {
            E.handler = null; E.frozen = false; d = null;
            finish();
            (async () => {
              if (s.snapAt != null && acc < need) {
                s.onSnap?.(this.ctx, E);
                const a1 = acc;
                await E.tween(s.snapSecs ?? 0.35, t => { acc = a1 + (need - a1) * t; apply(); }, ease.out);
              }
              acc = need; apply();
              if (s.spring) { await E.tween(s.springSecs ?? 0.9, t => { o.rotation[axis] = r0 + sign * need * ratio * (1 - t); }, ease.out); }
              E.ripple(E.bounds([o]).getCenter(V()), 0.2, 3);
              this._tick();
              resolve();
            })();
          }
        },
        up: async () => {
          if (!d) return;
          d = null; E.frozen = false;
          if (s.keep === false && acc < need) { const a1 = acc; await E.tween(0.35, t => { acc = a1 * (1 - t); apply(); }, ease.out); lastTick = 0; }
          E.glow(grab, true);
        },
      };
    });
  }

  // Turn a whole object over by swiping across it (to reach its back, or its front again). The swipe only starts
  // the turn; the object finishes that one turn by itself.
  // The hand shows the swipe as soon as the step begins (once the camera has settled), with no idle wait.
  flip(s) {
    const E = this.E, o = this.n(s.item), axis = s.axis ?? 'y', angle = s.angle ?? Math.PI;
    const r0 = o.rotation[axis];
    let d = null;
    const c = () => E.toScreen(E.bounds([o]).getCenter(V()));
    E.glow(o, true);
    this._setHint({ kind: 'drag', from: () => { const p = c(); return { x: p.x - 60, y: p.y }; }, to: () => { const p = c(); return { x: p.x + 60, y: p.y }; } });
    this._hintSoon();
    return new Promise(resolve => {
      E.handler = {
        down: p => { this._acted(); if (!E.pick(p.x, p.y, [o])) { this._miss(p); return; } d = { p0: p }; E.frozen = true; E.glow(o, false); sfx.pick(); },
        move: p => {
          if (!d) return;
          const dx = p.x - d.p0.x, k = Math.max(-1, Math.min(1, dx / 160));
          o.rotation[axis] = r0 + angle * 0.18 * Math.abs(k);
          if (Math.abs(dx) > (E.mobile ? 70 : 60)) {
            E.handler = null; E.frozen = false; d = null;
            (async () => {
              sfx.whoosh();
              const r1 = o.rotation[axis];
              const y0 = o.position.y;
              await E.tween(0.55, t => { o.rotation[axis] = r1 + (r0 + angle - r1) * ease.inOut(t); o.position.y = y0 + Math.sin(Math.PI * t) * (s.lift ?? 0.5); });
              o.position.y = y0;
              sfx.drop(); E.squash(o, 0.06);
              this._tick();
              resolve();
            })();
          }
        },
        up: async () => { if (!d) return; d = null; E.frozen = false; await E.tween(0.2, t => { o.rotation[axis] += (r0 - o.rotation[axis]) * t; }); E.glow(o, true); },
      };
    });
  }

  async auto(s) { await s.run(this.ctx, this.E, this); }
}
