// One dial for how vivid the whole game looks.
//   POP = 0  -> the original soft pastel look
//   POP = 1  -> previous vibrant look
//   POP = 1.5 -> brighter toy colours (default)
// Use ?pop=1 to compare the previous look.
import * as THREE from '../lib/three.min.js';

const DEFAULT_POP = 1.5;

// the Poki build ignores URL flags, like main.js does
const q = new URLSearchParams(typeof location !== 'undefined' && !document.documentElement.hasAttribute('data-poki-build') ? location.search : '');
export const POP = q.has('pop') ? Math.max(0, Math.min(2, +q.get('pop') || 0)) : DEFAULT_POP;

const hsl = { h: 0, s: 0, l: 0 };
const contrast = Math.min(POP, 1);
const brightness = Math.max(0, POP - 1);

function tuneColor(c, saturation, lightness) {
  if (!saturation && !lightness) return c;
  c.getHSL(hsl, THREE.SRGBColorSpace);
  const s = Math.min(1, hsl.s * (1 + saturation));
  const l = Math.max(0, Math.min(1, hsl.l + lightness * Math.sin(Math.PI * hsl.l)));
  return c.setHSL(hsl.h, s, l, THREE.SRGBColorSpace);
}

// Keep very dark and very light details while lifting the models’ midtones.
export function popColor(c, amount = 1) {
  return tuneColor(c, 0.75 * POP * amount, (-0.1 * contrast + 0.24 * brightness) * amount);
}

// Keep the existing UI background palette.
const tmp = new THREE.Color();
export function popCss(css, amount = 1) {
  return '#' + tuneColor(tmp.set(css), 0.75 * contrast * amount, -0.1 * contrast * amount).getHexString();
}

// Add fill to lift shadows and ease off direct light to keep rounded details readable.
export const light = {
  hemi: 1.9 - 0.25 * contrast + 0.5 * brightness,
  sun: 2.3 + 0.55 * contrast - 0.3 * brightness,
};
