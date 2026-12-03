// The idle nudge: a thin warm-ivory ring that swells out from a part and fades, drawn flat on the screen (so it
// reads the same from any camera angle) round the part's outline as the camera sees it. It never touches the part
// itself. One call, one ring; the caller repeats it while the player stays idle.
import { THREE } from './kit.js';

let css = false;
function addStyle() {
  if (css) return; css = true;
  const st = document.createElement('style');
  st.textContent = `
.ripple { position: fixed; left: 0; top: 0; border-radius: 50%; pointer-events: none; z-index: 23; box-sizing: border-box;
  border: 2.5px solid rgba(246, 236, 212, .95); box-shadow: 0 0 0 1px rgba(58, 38, 24, .18), inset 0 0 0 1px rgba(58, 38, 24, .12); }
`;
  document.head.appendChild(st);
}

const corner = new THREE.Vector3(), box = new THREE.Box3(), mid = new THREE.Vector3();
export function ripple(E, o) {
  if (!o) return;
  addStyle();
  // the part's real shape (not a resting-spot frameBox), projected: centre and a radius just outside its outline
  box.setFromObject(o);
  if (box.isEmpty()) return;
  const c = E.toScreen(box.getCenter(mid));
  let r = 0;
  for (let i = 0; i < 8; i++) {
    corner.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z);
    const p = E.toScreen(corner); r = Math.max(r, Math.hypot(p.x - c.x, p.y - c.y));
  }
  r = Math.min(Math.max(r * 0.75 + 6, 18), Math.min(innerWidth, innerHeight) * 0.3);
  if (c.x < -r || c.y < -r || c.x > innerWidth + r || c.y > innerHeight + r) return;   // off screen
  const el = document.createElement('div');
  el.className = 'ripple';
  el.style.width = el.style.height = `${r * 2}px`;
  const at = s => `translate(${(c.x - r).toFixed(1)}px, ${(c.y - r).toFixed(1)}px) scale(${s})`;
  document.body.appendChild(el);
  const a = el.animate([
    { transform: at(0.9), opacity: 0 },
    { transform: at(1.0), opacity: 0.9, offset: 0.15 },
    { transform: at(1.7), opacity: 0 },
  ], { duration: 1500, easing: 'cubic-bezier(.2,.6,.35,1)' });
  a.onfinish = a.oncancel = () => el.remove();
  return () => a.cancel();
}

