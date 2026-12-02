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
import { spinGuide } from './spin.js';

const LIFT = 0.42;
const Q = (x = 0, y = 0, z = 0) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z));
const actions = s => s.t === 'tool' ? s.at.length : s.t === 'place' ? s.slots.length : s.t === 'auto' ? 0 : 1;

export class Repair {
  constructor(E, level, ctx, hooks = {}) {
    this.E = E; this.level = level; this.ctx = ctx; this.hooks = hooks;
    this.dead = false; this.snaps = 0; this.idle = 0; this.hintSpec = null; this.hintShown = false; this.firstRun = !!hooks.firstRun;
    this.done = 0; this.total = level.steps.reduce((n, s) => n + actions(s), 0);
    this._idle = dt => {
      if (this.E.pointerId !== null || !this.hintSpec || this.dead || this.drag) { this.idle = 0; return; }
      this.idle += dt;
      const wait = this.firstRun && this.done < 2 ? 1.4 : 5.5;
      if (this.idle > wait && !this.hintShown) { this.hintShown = true; this.hooks.hint?.(this.hintSpec); }
    };
    E.updaters.add(this._idle);
  }

  n(name) { const o = typeof name === 'string' ? this.ctx.nodes[name] : name; if (!o && name) console.warn('missing node', name); return o; }

  stop() {
    this.dead = true;
    this.E.updaters.delete(this._idle);
    if (this.drag?.up) this.E.updaters.delete(this.drag.up);
    this._clearGuides();
    this.spinEnd?.();
    this.wipeEnd?.();
    this.sliceEnd?.();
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
    for (const s of this.level.steps) {
      if (this.dead) return;
      this.step = s;
      this._focus(s);
      if (s.before) await s.before(this.ctx, this.E, this);
      if (this.dead) return;
      await this[s.t](s);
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
  refocus() { if (this.step && !this.drag && !this.dead) this._focus(this.step); }

  _tick() { this.done++; this.hooks.progress?.(this.done, this.total); }

  _focus(s, extra = {}) {
    const names = s.focus ?? this.ctx.focus ?? ['main'];
    const list = (typeof names === 'function' ? names(this.ctx, this.E) : names).map(x => (typeof x === 'string' ? this.n(x) : x)).filter(Boolean);
    // overview steps frame the object and every tool at its resting spot, so the camera holds still;
    // close-up steps (zoom) move in on the detail and dim everything else a little
    if (!s.zoom) for (const k of Object.keys(this.ctx.home)) { const o = this.n(k); if (o?.userData.frameBox && !list.includes(o)) list.push(o); }
    const view = this.ctx.viewNow ?? {};
    this.E.setFocus(list, { ...view, ...(s.zoom ? {} : { sym: (this.ctx.symAt?.() ?? this.ctx.root.getWorldPosition(V())) }), ...(s.zoom ?? {}), ...extra });
    this.E.setDim(s.dim ?? !!s.zoom);
  }

  _setHint(spec) {
    this.hintSpec = spec; this.idle = 0;
    if (this.hintShown) { this.hintShown = false; this.hooks.hint?.(null); }
  }
  _acted() { this.idle = 0; if (this.hintShown) { this.hintShown = false; this.hooks.hint?.(null); } }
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

  _lift(o, p) {
    const E = this.E;
    const origin = { parent: o.parent, pos: o.position.clone(), quat: o.quaternion.clone() };
    const wp = o.getWorldPosition(V());
    E.scene.attach(o);
    E.raise(o);
    o.userData.busy = true;
    const y = Math.max(wp.y, 0) + LIFT + (o.userData.liftExtra ?? 0);
    const g = E.groundAt(p.x, p.y, y);
    const d = { o, y, origin, touch: p.touch, want: V(wp.x, y, wp.z), off: V(wp.x - g.x, 0, wp.z - g.z), offK: 1, hot: null, p };
    const q0 = o.quaternion.clone(), q1 = o.userData.held ? o.userData.held.clone() : q0;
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
  _dragStep({ items, targets, extra = [], hint }) {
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
      E.handler = {
        down: p => {
          if (this.dead || this.drag) return;
          this._acted();
          const cands = [...this._atHome(), ...extra.map(k => this.n(k)).filter(o => o && !o.userData.busy)];
          const o = E.pick(p.x, p.y, cands);
          if (!o) return;
          const d = this.drag = this._lift(o, p);
          E.frozen = true;
          d.ok = correct(o);
          d.targets = d.ok ? targets(o) : [];
          E.glow(o, false);
          this.ghosts = [];
          if (d.ok) {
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
              for (const t of d.targets) t.gh?.setHot(t === d.hot || t.beacon);   // a socket tucked into the body shows ready from pickup
              if (d.hot) want.lerp(d.hot.pos().add(V(0, 0.15 + (o.userData.liftExtra ?? 0) * 0.3, 0)), 0.3);
            }
            o.position.lerp(want, k);
          };
          E.updaters.add(d.up);
        },
        move: p => { if (this.drag) this._follow(this.drag, p); },
        up: async () => {
          const d = this.drag; if (!d) return;
          E.updaters.delete(d.up);
          this.drag = null;
          this._clearGuides();
          E.frozen = false;
          if (d.ok && d.hot) {
            E.raise(d.o, false);
            E.handler = null;
            E.unglowAll();
            d.o.userData.busy = false;
            resolve({ obj: d.o, target: d.hot, origin: d.origin });
            return;
          }
          sfx.back();
          await this.back(d.o, d.origin);
          reglow();
        },
      };
    });
  }

  // snap a part into a slot: glide in, click, a small bounce and ring
  async snapInto(o, slot, { dur = 0.2, sound = true, arc = 0 } = {}) {
    const E = this.E;
    slot.parent.attach(o);
    o.userData.busy = true;
    await E.move(o, { pos: slot.pos, quat: slot.quat, dur, arc, ez: ease.out });
    o.userData.busy = false;
    if (sound) sfx.snap(this.snaps++);
    const b = E.bounds([o]);
    E.ripple(b.getCenter(V()), Math.max(0.16, Math.min(0.6, b.getSize(V()).length() * 0.3)));
    E.squash(o);
  }

  // ---------- step types ----------
  async place(s) {
    const slots = s.slots.map(k => ({ key: k, ...this.ctx.slots[k] }));
    while (slots.some(sl => !sl.filled)) {
      const { obj, target } = await this._dragStep({
        items: s.items,
        targets: o => slots.filter(sl => !sl.filled && (!sl.kind || sl.kind === o.userData.kind)).map(sl => ({
          pos: () => sl.parent.localToWorld(sl.pos.clone()), sl, px: sl.px, beacon: sl.beacon,
          ghost: { src: sl.src ?? o, parent: sl.parent, pos: sl.pos, quat: sl.quat },
        })),
      });
      if (this.dead) return;
      target.sl.filled = true;
      obj.userData.done = true;
      obj.userData.frameBox = null;
      this.ctx.loose.delete(obj.name);
      await this.snapInto(obj, target.sl);
      this._tick();
      if (s.onSnap) await s.onSnap(obj, target.sl, this.ctx, this.E);
    }
  }

  // grab a part of the object itself and set it down at its ghost (open or close a casing / cover)
  async move(s) {
    const o = this.n(s.item), slot = typeof s.to === 'function' ? s.to(this.ctx, this.E) : this.ctx.slots[s.to];
    const { obj } = await this._dragStep({
      items: [s.item], extra: [s.item],
      targets: () => [{ pos: () => slot.parent.localToWorld(slot.pos.clone()), ghost: { src: o, parent: slot.parent, pos: slot.pos, quat: slot.quat }, px: 90 }],
    });
    if (this.dead) return;
    s.open ? sfx.open() : sfx.close();
    await this.snapInto(obj, slot, { dur: 0.32, arc: 0.35, sound: false });
    sfx.click();
    this._tick();
  }

  async tool(s) {
    const E = this.E, driver = this.n(s.tool);
    const head = sc => sc.localToWorld(V(0, sc.userData.head ?? 0.06, 0));
    const hole = sc => sc.userData.parent0.localToWorld(sc.userData.inPos.clone().setY(sc.userData.inPos.y + (sc.userData.head ?? 0.06)));
    // `along`: the driver lines up with the screw's own axis (screws in a wall or a back panel); otherwise it stands upright
    const axis = sc => (s.along ? sc.userData.parent0.getWorldQuaternion(new THREE.Quaternion()) : Q());
    for (const key of s.at) {
      const sc = this.n(key);
      const at = () => (s.mode === 'in' ? hole(sc) : head(sc));
      // the ghost shows the screwdriver standing on this screw, ready to turn
      await this._dragStep({
        items: [s.tool],
        targets: o => (o === driver ? [{ pos: at, ghost: { src: driver, parent: E.scene, pos: at(), quat: axis(sc) } }] : []),
      });
      if (this.dead) return;
      driver.userData.busy = true;
      E.scene.attach(driver);
      E.frozen = true;
      if (s.mode === 'in') {
        // the screw hops from the dish into its hole, then the driver turns it home
        sc.userData.parent0.attach(sc);
        await E.move(sc, { pos: sc.userData.outPos, quat: Q(), dur: 0.28, arc: 0.35 });
        sfx.click();
      }
      await E.move(driver, { pos: head(sc), quat: axis(sc), dur: 0.16, ez: ease.out });
      sfx.ratchet(0.55, s.mode !== 'in');
      const a0 = driver.rotation.y, from = sc.position.clone();
      const to = s.mode === 'in' ? sc.userData.inPos : sc.userData.outPos;
      await E.tween(0.55, t => {
        const turn = (s.mode === 'in' ? 1 : -1) * t * Math.PI * 4;
        sc.position.lerpVectors(from, to, t);
        sc.rotation.set(0, turn, 0);
        driver.position.copy(head(sc));
        if (s.along) driver.quaternion.copy(axis(sc)).multiply(Q(0, turn, 0)); else driver.rotation.set(0, a0 + turn, 0);
      }, ease.inOut);
      sfx.click();
      E.ripple(head(sc), 0.14, 3);
      if (s.mode !== 'in') {
        const dish = this.n(s.dish), k = s.at.indexOf(key);
        dish.attach(sc);
        E.move(sc, { pos: V((k - (s.at.length - 1) / 2) * 0.13, 0.06, (k % 2) * 0.05), quat: Q(Math.PI / 2, 0, k * 0.8), dur: 0.36, arc: 0.45 }).then(() => sfx.drop());
      } else E.squash(sc, 0.2);
      this._tick();
      E.frozen = false;
      await this.home(driver, 0.32);
    }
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
    const hintTo = () => (free && s.rest ? o.parent.localToWorld(V(...s.rest)) : worldEnd());
    E.glow(o, true);
    this._setHint({ kind: 'drag', from: () => E.toScreen(o.getWorldPosition(V())), to: () => E.toScreen(hintTo()) });
    return new Promise(resolve => {
      let d = null;
      E.handler = {
        down: p => {
          this._acted();
          if (!E.pick(p.x, p.y, [o])) return;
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
            E.handler = null; E.frozen = false;
            this._clearGuides();
            d = null;
            (async () => {
              (s.sound ? sfx[s.sound] : sfx.unplug).call(sfx);
              await E.move(o, { pos: s.rest ? V(...s.rest) : endL, quat: s.restRot ? Q(...s.restRot) : undefined, dur: 0.22, arc: 0.12, ez: ease.out });
              E.ripple(o.getWorldPosition(V()), 0.14, 3);
              E.squash(o, 0.12);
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

  remove(s) {
    const E = this.E, o = this.n(s.item), tray = this.n(s.to);
    E.glow(o, true);
    const trayPos = () => tray.localToWorld(V(...(s.at ?? [0, 0.12, 0])));
    this._setHint({ kind: 'drag', from: () => E.toScreen(o.getWorldPosition(V())), to: () => E.toScreen(trayPos()) });
    return new Promise(resolve => {
      let d = null;
      E.handler = {
        down: p => {
          this._acted();
          if (!E.pick(p.x, p.y, [o])) return;
          E.glow(o, false);
          E.frozen = true;
          d = this._lift(o, p);
          d.start = o.getWorldPosition(V());
          d.up = dt => { o.position.lerp(d.want.clone().addScaledVector(d.off, d.offK *= Math.exp(-dt * 9)), 1 - Math.exp(-dt * 20)); };
          E.updaters.add(d.up);
          this.guideH = E.guide(trayPos, () => o.getWorldPosition(V()));
        },
        move: p => {
          if (!d) return;
          this._follow(d, p);
          const s0 = E.toScreen(d.start), s1 = E.toScreen(o.position);
          if (Math.hypot(s1.x - s0.x, s1.y - s0.y) > (E.mobile ? 70 : 60)) {
            E.updaters.delete(d.up); d = null;
            E.handler = null; E.frozen = false;
            this._clearGuides();
            (async () => {
              sfx.whoosh();
              E.raise(o, false);
              tray.attach(o);
              await E.move(o, { pos: V(...(s.at ?? [0, 0.12, 0])), quat: s.atRot ? Q(...s.atRot) : o.quaternion, dur: 0.45, arc: 0.6 });
              sfx.drop();
              E.squash(o, 0.08);
              this._tick();
              resolve();
            })();
          }
        },
        up: async () => {
          if (!d) return;
          E.updaters.delete(d.up); E.frozen = false;
          const origin = d.origin; d = null;
          this._clearGuides();
          sfx.back();
          await this.back(o, origin, 0.25);
          E.glow(o, true);
        },
      };
    });
  }

  tap(s) {
    const E = this.E, o = this.n(s.item);
    E.glow(o, true);
    this._setHint({ kind: 'tap', from: () => E.toScreen(o.getWorldPosition(V())) });
    return new Promise(resolve => {
      E.handler = {
        down: async p => {
          this._acted();
          if (!E.pick(p.x, p.y, [o], E.mobile ? 54 : 40)) return;
          E.handler = null;
          E.glow(o, false);
          sfx.press();
          if (s.press !== false) {
            const y0 = o.position.y, depth = s.depth ?? 0.03;
            await E.tween(0.07, t => { o.position.y = y0 - depth * t; });
            await E.tween(0.16, t => { o.position.y = y0 - depth * (1 - t); }, ease.out);
          }
          E.ripple(o.getWorldPosition(V()), 0.18, 3);
          this._tick();
          if (s.run) await s.run(this.ctx, this.E, this);
          resolve();
        },
      };
    });
  }

  rub(s) {
    const E = this.E, o = this.n(s.item), tool = s.tool && this.n(s.tool);
    const dirt = s.dirt.map(k => this.n(k));
    const need = s.px ?? 900;
    let done = 0, last = null, d = null, lastSound = 0, wipe = null;
    this.wipeEnd = () => { wipe?.stop(); wipe = null; };     // leaving mid-rub silences the cloth
    E.glow(tool ?? o, true);
    this._setHint({ kind: 'rub', from: () => E.toScreen(E.bounds(dirt).getCenter(V())) });
    return new Promise(resolve => {
      const finish = async () => {
        E.handler = null; E.frozen = false;
        wipe?.stop(); wipe = null;
        if (d?.up) E.updaters.delete(d.up);
        d = null;
        if (tool) E.glow(o, false);
        for (const m of dirt) m.visible = false;
        sfx.sparkle();
        E.sparks(E.bounds([o]).getCenter(V()), 0.4, 6);
        this._tick();
        if (tool) await this.home(tool);
        resolve();
      };
      E.handler = {
        down: p => {
          this._acted();
          if (tool) {
            if (!E.pick(p.x, p.y, [tool, o, ...dirt])) return;
            E.glow(tool, false); E.glow(o, true);        // tool in hand: now the thing to clean lights up
            d = this._lift(tool, p);
            d.up = dt => tool.position.lerp(d.want, 1 - Math.exp(-dt * 24));
            E.updaters.add(d.up);
          } else if (!E.pick(p.x, p.y, [o, ...dirt])) return;
          else d = {};
          E.frozen = true;
          last = p;
        },
        move: p => {
          if (!d) return;
          if (tool) this._follow(d, p);
          const step = Math.hypot(p.x - last.x, p.y - last.y);
          last = p;
          if (!E.pick(p.x, p.y, [o, ...dirt], 60)) return;
          done += step;
          const k = Math.min(1, done / need);
          for (const m of dirt) { m.material.opacity = (m.userData.op0 ??= m.material.opacity) * (1 - k); }
          s.onProgress?.(k, this.ctx);
          // the cloth's sound follows the hand: faster strokes are louder and a little brighter
          const dt = Math.max(1 / 120, this.E.time - lastSound); lastSound = this.E.time;
          wipe ??= sfx.wipe();
          wipe?.set(step / dt / (E.mobile ? 1100 : 1500));
          if (k >= 1) finish();
        },
        up: async () => {
          if (!d) return;
          E.frozen = false;
          wipe?.stop(); wipe = null;
          if (tool) { E.updaters.delete(d.up); E.glow(o, false); await this.home(tool); E.glow(tool, true); }
          d = null;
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
    // the guide: small flat ivory dashes printed along the line, shown while the tool is in hand; cut ones go
    const N = s.dashes ?? 18, gmat = new THREE.MeshBasicMaterial({ color: 0xfff4da, transparent: true, opacity: 0, depthWrite: false });
    const guide = new THREE.Group(); guide.userData.noBounds = true;
    const a0 = V(...s.from), a1 = V(...s.to), len = a0.distanceTo(a1), dir = a1.clone().sub(a0).normalize();
    const dashes = [];
    for (let i = 0; i < N; i++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(len / N * 0.5, 0.028).rotateX(-Math.PI / 2), gmat);
      m.position.copy(a0).lerp(a1, (i + 0.5) / N).add(V(0, 0.004, 0));
      m.rotation.y = -Math.atan2(dir.z, dir.x);
      m.userData.fx = true; m.raycast = () => {}; m.renderOrder = 3;
      guide.add(m); dashes.push(m);
    }
    it.add(guide);
    let show = 0, want = 0;
    const fade = dt => { show += (want - show) * (1 - Math.exp(-dt * 10)); gmat.opacity = show * (0.7 + 0.25 * Math.sin(E.time * 4)); };
    E.updaters.add(fade);
    const end = this.sliceEnd = () => {
      E.updaters.delete(fade); slit?.stop(); slit = null;
      if (d?.up) E.updaters.delete(d.up);
      guide.removeFromParent(); for (const m of dashes) m.geometry.dispose(); gmat.dispose();
      if (this.sliceEnd === end) this.sliceEnd = null;
    };
    E.glow(tool, true);
    const hint = () => (picked ? { kind: 'drag', from: () => E.toScreen(at(prog)), to: () => E.toScreen(B()) } : { kind: 'drag', from: () => E.toScreen(E.bounds([tool]).getCenter(V())), to: () => E.toScreen(A()) });
    this._setHint(hint());
    return new Promise(resolve => {
      E.handler = {
        down: p => {
          this._acted();
          if (d || !E.pick(p.x, p.y, [tool], E.mobile ? 50 : 36)) return;
          d = this._lift(tool, p);
          E.frozen = true; E.glow(tool, false);
          want = 1; picked = true; this._setHint(hint());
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
          const near = Math.hypot(ps.x - p.x, ps.y - hy) < (E.mobile ? 80 : 62);
          // it takes up the cut where it has reached (never skipping ahead), and loses it if the hand wanders off
          cutting = near && t > prog - 0.12 && t < prog + 0.28;
          if (!cutting) { slit?.set(0); return; }
          if (t > prog) {
            const step = t - prog; prog = t;
            const dt = Math.max(1 / 120, E.time - lastT); lastT = E.time;
            slit ??= sfx.slit();
            slit?.set(step * len * E.view.ppu / dt / (E.mobile ? 900 : 1200));
            dashes.forEach((m, i) => { m.visible = (i + 0.5) / N > prog; });
            s.onProgress?.(prog, this.ctx);
          }
          if (prog >= 0.97) {
            done = true; prog = 1; s.onProgress?.(1, this.ctx);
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
          E.frozen = false; want = 0;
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
        down: p => { this._acted(); if (E.pick(p.x, p.y, [o], 60)) { held = true; E.glow(o, false); s.onHold?.(true, this.ctx); } },
        up: () => { if (held) { held = false; s.onHold?.(false, this.ctx); E.glow(o, true); } },
      };
    });
  }

  // Turn a part by dragging around it (a winding key, a tuning knob, a rotary dial). The angle the finger sweeps
  // round the part's centre on screen turns it; `turns` full turns complete the step. `dir` (1 clockwise on
  // screen, -1 anticlockwise, 0 either) limits the useful direction, `spring` returns the part to its start once
  // done (a rotary dial), `keep: false` loses progress when the finger lifts early (also a rotary dial).
  turn(s) {
    const E = this.E, o = this.n(s.item), grab = s.grab ? this.n(s.grab) : o;
    const axis = s.axis ?? 'y', need = (s.turns ?? 1) * Math.PI * 2, dir = s.dir ?? 0, sign = s.sign ?? -1, ratio = s.ratio ?? 1;
    const r0 = o.rotation[axis];
    let acc = 0, d = null, lastTick = 0;
    const center = () => E.toScreen(s.at ? o.localToWorld(V(...s.at)) : E.bounds([o]).getCenter(V()));
    const apply = () => { o.rotation[axis] = r0 + sign * acc * ratio; s.onProgress?.(Math.min(1, acc / need), this.ctx, acc); };
    E.glow(grab, true);
    this._setHint({ kind: 'turn', from: center, dir: dir || 1 });   // the hand circles the way the part turns
    // the rotation arrow: shown from the start, gone once the part turns the right way, back after 3 s without
    // progress, removed when the turn is done
    const partC = () => E.toScreen(E.bounds([o]).getCenter(V()));
    const spin = spinGuide(E, {
      center, parts: [grab, o], dir: dir || 1,
      span: s.at ? Math.min(Math.PI * 1.4, Math.max(1.1, need * ratio + 0.7)) : Math.PI * 1.4,
      startAt: s.at ? c => { const p = partC(); return Math.atan2(p.y - c.y, p.x - c.x); } : null,
    });
    spin.show();
    let still = 0;
    const watch = dt => { still += dt; if (still > 3 && !spin.shown) spin.show(); };
    E.updaters.add(watch);
    const finish = this.spinEnd = () => { E.updaters.delete(watch); spin.remove(); if (this.spinEnd === finish) this.spinEnd = null; };
    return new Promise(resolve => {
      E.handler = {
        down: p => {
          this._acted();
          if (!E.pick(p.x, p.y, [grab, o], E.mobile ? 60 : 46)) return;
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
          const before = acc;
          acc = Math.max(0, acc + (dir ? da * dir : Math.abs(da)));
          if (acc > before) { still = 0; spin.hide(); }
          apply();
          if (acc - lastTick > (s.tickEvery ?? 0.45)) { lastTick = acc; (sfx[s.sound ?? 'tick'] ?? sfx.click).call(sfx, acc / need); }
          if (acc >= need) {
            E.handler = null; E.frozen = false; d = null;
            finish();
            (async () => {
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
  flip(s) {
    const E = this.E, o = this.n(s.item), axis = s.axis ?? 'y', angle = s.angle ?? Math.PI;
    const r0 = o.rotation[axis];
    let d = null;
    const c = () => E.toScreen(E.bounds([o]).getCenter(V()));
    E.glow(o, true);
    this._setHint({ kind: 'drag', from: () => { const p = c(); return { x: p.x - 60, y: p.y }; }, to: () => { const p = c(); return { x: p.x + 60, y: p.y }; } });
    return new Promise(resolve => {
      E.handler = {
        down: p => { this._acted(); if (!E.pick(p.x, p.y, [o])) return; d = { p0: p }; E.frozen = true; E.glow(o, false); sfx.pick(); },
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
