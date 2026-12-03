// The first level's extra nudge: a soft warm-ivory ring that breathes round each empty spot a part has to go
// (a button hole, a socket, the parts tray), shown while the player holds a part that goes there. Drawn flat on
// the screen like the idle ripple, it follows its spot as the camera moves, and sends out a faint echo now and then. Each ring goes as its spot is filled.
import { THREE } from './kit.js';

let css = false;
function addStyle() {
  if (css) return; css = true;
  const st = document.createElement('style');
  st.textContent = `
.slotring { position: fixed; left: 0; top: 0; pointer-events: none; z-index: 22; transition: opacity .35s ease; }
.slotring i { position: absolute; inset: 0; border-radius: 50%; box-sizing: border-box;
  border: 2.5px solid rgba(246, 236, 212, .95); box-shadow: 0 0 0 1px rgba(58, 38, 24, .2), inset 0 0 0 1px rgba(58, 38, 24, .14); }
.slotring i:first-child { animation: slotBreath 1.6s ease-in-out infinite; }
.slotring i + i { animation: slotEcho 1.6s cubic-bezier(.2,.6,.35,1) infinite; }
@keyframes slotBreath { 0%, 100% { transform: scale(1); opacity: .75; } 50% { transform: scale(1.08); opacity: 1; } }
@keyframes slotEcho { 0% { transform: scale(1); opacity: .7; } 100% { transform: scale(1.55); opacity: 0; } }
@media (prefers-reduced-motion: reduce) { .slotring i { animation: none !important; } .slotring i + i { display: none; } }
`;
  document.head.appendChild(st);
}

const right = new THREE.Vector3(), edge = new THREE.Vector3();
// spots: [{ pos: () => world Vector3, r: world radius }]. Returns { show(on), drop(i), remove() }; hidden at first.
export function slotRings(E, spots) {
  addStyle();
  const rings = spots.map(s => {
    const el = document.createElement('div');
    el.className = 'slotring';
    el.innerHTML = '<i></i><i></i>';
    el.style.opacity = '0';
    document.body.appendChild(el);
    return { ...s, el };
  });
  const up = () => {
    right.setFromMatrixColumn(E.cam.matrixWorld, 0);
    const min = E.mobile ? 24 : 20, max = Math.min(innerWidth, innerHeight) * 0.28;
    for (const g of rings) {
      if (!g.el) continue;
      const p = g.pos(), c = E.toScreen(p), cx = c.x, cy = c.y;
      const e = E.toScreen(edge.copy(p).addScaledVector(right, g.r));
      const r = Math.min(Math.max(Math.hypot(e.x - cx, e.y - cy), min), max);
      const off = cx < -r || cy < -r || cx > innerWidth + r || cy > innerHeight + r;
      g.el.style.visibility = off ? 'hidden' : '';
      g.el.style.width = g.el.style.height = `${(r * 2).toFixed(1)}px`;
      g.el.style.transform = `translate(${(cx - r).toFixed(1)}px, ${(cy - r).toFixed(1)}px)`;
    }
  };
  up();
  E.updaters.add(up);
  const fade = g => { if (!g?.el) return; const el = g.el; g.el = null; el.style.opacity = '0'; setTimeout(() => el.remove(), 380); };
  return {
    show(on) { for (const g of rings) if (g.el) g.el.style.opacity = on ? '1' : '0'; },
    drop(i) { fade(rings[i]); },
    remove() { E.updaters.delete(up); rings.forEach(fade); },
  };
}
