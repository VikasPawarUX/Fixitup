// The rotation arrow: a hand-drawn ivory arc round a part that has to be turned, pointing the way it turns.
// It sits on the screen (so it reads the same from any camera angle), just outside the part's own outline,
// and breathes a little along its direction. One at a time; every turn step uses it.
import { THREE } from './kit.js';

const NS = 'http://www.w3.org/2000/svg';
const V = () => new THREE.Vector3();
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

let css = false;
function addStyle() {
  if (css) return; css = true;
  const st = document.createElement('style');
  st.textContent = `
#spin { position: fixed; left: 0; top: 0; width: 100%; height: 100%; pointer-events: none; z-index: 24; overflow: visible; opacity: 0; transition: opacity .3s ease; }
#spin.on { opacity: 1; }
#spin .under { stroke: rgba(58, 38, 24, .55); stroke-width: 11; fill: none; stroke-linecap: round; stroke-linejoin: round; }
#spin .over { stroke: #f1e7cf; stroke-width: 6; fill: none; stroke-linecap: round; stroke-linejoin: round; }
#spin .head { fill: #f1e7cf; stroke: rgba(58, 38, 24, .55); stroke-width: 2.6; stroke-linejoin: round; }
#spin g.sway { transform-box: view-box; }
`;
  document.head.appendChild(st);
}

const arcPath = (cx, cy, r, a0, a1, wob) => {
  // a slightly wobbly arc, like a marker line: a few points with a small, fixed radius jitter
  const n = Math.max(8, Math.round(Math.abs(a1 - a0) / 0.2));
  let d = '';
  for (let i = 0; i <= n; i++) {
    const t = i / n, a = a0 + (a1 - a0) * t, rr = r * (1 + wob * Math.sin(t * 9.1 + 1.3) * (1 - t * 0.4));
    d += `${i ? 'L' : 'M'}${(cx + Math.cos(a) * rr).toFixed(1)} ${(cy + Math.sin(a) * rr).toFixed(1)}`;
  }
  return d;
};

// opts: { center(): screen point to turn about, parts: [objects whose outline it rings], dir: 1 clockwise on screen,
// -1 anticlockwise, span: radians of arc }
export function spinGuide(E, { center, parts, box: boxOf = null, dir = 1, span = Math.PI * 1.4, startAt = null }) {
  addStyle();
  dir = dir < 0 ? -1 : 1;
  const svg = document.createElementNS(NS, 'svg');
  svg.id = 'spin';
  const g = document.createElementNS(NS, 'g'); g.setAttribute('class', 'sway');
  const under = document.createElementNS(NS, 'path'); under.setAttribute('class', 'under');
  const over = document.createElementNS(NS, 'path'); over.setAttribute('class', 'over');
  const head = document.createElementNS(NS, 'path'); head.setAttribute('class', 'head');
  g.append(under, over, head);
  const pg = document.createElementNS(NS, 'g'); pg.setAttribute('class', 'sway'); pg.append(g); svg.append(pg);   // pg: the idle pulse
  document.body.appendChild(svg);

  const corner = V(), box = new THREE.Box3();
  let on = false, dead = false, anim = null, off = 0;   // off: how far it has turned along with the part
  const layout = () => {
    const c = center();
    box.copy(boxOf ? boxOf() : E.bounds(parts));   // `box`: a function giving the box to ring, in place of the parts' bounds
    let r = 0;
    for (let i = 0; i < 8; i++) {
      corner.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z);
      const p = E.toScreen(corner); r = Math.max(r, Math.hypot(p.x - c.x, p.y - c.y));
    }
    // a box's corners overshoot a round part: ring just outside its real outline, never tiny and never huge
    r = Math.min(Math.max(r * 0.82 + (E.mobile ? 20 : 16), 38), Math.min(innerWidth, innerHeight) * 0.36);
    const a0 = (startAt ? startAt(c) - dir * 0.35 : -Math.PI / 2 - dir * span / 2) + dir * off;   // centred on the top by default
    const a1 = a0 + dir * span;
    const wob = 0.025;
    const d = arcPath(c.x, c.y, r, a0, a1, wob);
    under.setAttribute('d', d); over.setAttribute('d', d);
    // the arrowhead at the arc's end, along its tangent
    const ex = c.x + Math.cos(a1) * r, ey = c.y + Math.sin(a1) * r;
    const tx = -Math.sin(a1) * dir, ty = Math.cos(a1) * dir, nx = -ty, ny = tx, s = E.mobile ? 21 : 19;
    head.setAttribute('d', `M${(ex + tx * s).toFixed(1)} ${(ey + ty * s).toFixed(1)}L${(ex - tx * s * 0.35 + nx * s * 0.75).toFixed(1)} ${(ey - ty * s * 0.35 + ny * s * 0.75).toFixed(1)}L${(ex - tx * s * 0.35 - nx * s * 0.75).toFixed(1)} ${(ey - ty * s * 0.35 - ny * s * 0.75).toFixed(1)}Z`);
    g.style.transformOrigin = pg.style.transformOrigin = `${c.x.toFixed(1)}px ${c.y.toFixed(1)}px`;
  };
  const tick = () => { if (on) layout(); };
  E.updaters.add(tick);

  return {
    show() {
      if (dead || on) return;
      on = true; layout();
      svg.classList.add('on');
      if (!reduced.matches && !anim) {
        anim = g.animate([{ rotate: '0deg', opacity: 0.75 }, { rotate: `${dir * 14}deg`, opacity: 1, offset: 0.55 }, { rotate: '0deg', opacity: 0.75 }], { duration: 1500, iterations: Infinity, easing: 'ease-in-out' });
      }
    },
    hide() { if (!on) return; on = false; svg.classList.remove('on'); },
    // a gentle swell and brighten, to nudge an idle player (it never moves the part)
    pulse() { if (!on || dead) return; pg.animate([{ scale: '1', opacity: 1 }, { scale: '1.12', opacity: 1, filter: 'brightness(1.15)', offset: 0.4 }, { scale: '1', opacity: 1 }], { duration: 900, easing: 'ease-in-out' }); },
    // turn the arrow along with the part, by the angle (radians) turned so far, the way it points
    rotate(a) { off = a; if (on) layout(); },
    get shown() { return on; },
    remove() {
      if (dead) return; dead = true; on = false;
      E.updaters.delete(tick);
      svg.classList.remove('on');
      anim?.cancel();
      setTimeout(() => svg.remove(), 350);
    },
  };
}
