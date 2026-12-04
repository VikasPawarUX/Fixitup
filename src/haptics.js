// Short buzzes under the finger on phones that can (Android browsers; iPhones offer no vibration to web pages, so
// there it is simply silent). They follow the Sounds switch, and stay off during ads and while the game is paused.
import { audio } from './audio.js';

const can = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function' && matchMedia('(pointer: coarse)').matches;
let last = 0;
function buzz(pattern, gap = 35) {
  if (!can || !audio.sfxOn || audio.ad || audio.paused || document.hidden) return;
  const t = performance.now();
  if (t - last < gap) return;                 // never a blur of buzzes
  last = t;
  try { navigator.vibrate(pattern); } catch (e) {}
}

export const haptics = {
  pick: () => buzz(8),                        // a part comes up off the mat
  tick: () => buzz(6, 25),                    // one click of the screwdriver's ratchet
  step: () => buzz(18),                       // a part home, a screw out, a smudge gone: one action done
  fixed: () => buzz([28, 70, 36, 70, 70], 0), // the whole repair done
};
