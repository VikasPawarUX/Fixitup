// Celebration rays: a soft sunburst behind a finished object on its completion screen.
// The rays are a page layer under the 3D canvas, so they always sit behind the object and every piece
// of UI. Each frame they are centred on the object's bounding box as projected on screen (not the
// screen centre) and sized from its on-screen extent, so they suit any object, proportion or layout.
// The look (soft white and gold, feathered, hollow centre, slow turn) lives in index.html under #rays.
import { THREE } from './kit.js';

const BASE = 1000;          // the layer's CSS size; it is scaled to fit each object
const REACH = 2.3;          // ray span as a multiple of the object's larger on-screen side
const corners = Array.from({ length: 8 }, () => new THREE.Vector3());

export function celebrationRays(engine, el) {
  const box = new THREE.Box3(), centre = new THREE.Vector3(), at = { x: 0, y: 0 };
  let keep = null, frame = 0, x = 0, y = 0, scale = 0;

  // the box's centre and its 8 corners, projected: centre gives the position, the corners the size
  function measure() {
    engine.screenPoint(box.getCenter(centre), at);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const { min, max } = box;
    corners.forEach((c, i) => {
      const p = engine.screenPoint(c.set(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z));
      x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y);
    });
    const span = Math.max(x1 - x0, y1 - y0) * REACH;
    // never smaller than a modest halo, never so large the rays wash over the whole screen
    const fit = Math.min(Math.max(span, Math.min(innerWidth, innerHeight) * .55), Math.hypot(innerWidth, innerHeight) * .9);
    return fit / BASE;
  }

  function tick() {
    frame = 0;
    if (!keep || !keep()) return hide();
    const s = measure();
    // ease toward the target so the showcase turn and layout reframes glide rather than jitter
    const k = scale ? .18 : 1;
    x += (at.x - x) * k; y += (at.y - y) * k; scale += (s - scale) * k;
    el.style.transform = `translate(${x - BASE / 2}px, ${y - BASE / 2}px) scale(${scale})`;
    frame = requestAnimationFrame(tick);
  }

  // show behind the object that is on screen now; `stillShowing` says when its completion screen is over
  function show(stillShowing) {
    engine.objectBounds(box);
    if (box.isEmpty()) return;
    keep = stillShowing; scale = 0;
    cancelAnimationFrame(frame);
    tick();
    if (!keep) return;
    el.classList.remove('on');
    void el.offsetWidth;          // restart the fade even if the last rays had not finished leaving
    el.classList.add('on');
  }

  function hide() {
    keep = null;
    cancelAnimationFrame(frame); frame = 0;
    el.classList.remove('on');
  }

  return { show, hide };
}
