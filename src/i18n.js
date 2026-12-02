// The game's words in the player's language. Each language is one JSON file in assets/locales (same keys as
// en.json); only English and the chosen language are ever fetched. A missing string falls back to English.
// The handwriting font has every letter these languages use: the extra Latin letters (Turkish, Polish) come from a
// second Kalam face that the browser only downloads when such a letter is actually drawn.

// the languages on offer, each named in its own language
export const LANGS = [
  ['en', 'English'], ['fr', 'Français'], ['de', 'Deutsch'], ['es', 'Español'], ['pt-BR', 'Português (Brasil)'],
  ['it', 'Italiano'], ['nl', 'Nederlands'], ['tr', 'Türkçe'], ['id', 'Bahasa Indonesia'], ['pl', 'Polski'],
];
export const supported = c => LANGS.some(([k]) => k === c);

const dir = new URL('../assets/locales/', import.meta.url);
const load = c => fetch(new URL(`${c}.json`, dir)).then(r => (r.ok ? r.json() : null)).catch(() => null);
let en = null, cur = null, code = 'en', ask = 0;

// the browser's preferred language, if we have it (any Portuguese gets Brazilian Portuguese), else English
export function detect() {
  for (const l of navigator.languages?.length ? navigator.languages : [navigator.language || '']) {
    const s = l.toLowerCase();
    if (s.startsWith('pt')) return 'pt-BR';
    const b = s.split('-')[0];
    if (supported(b)) return b;
  }
  return 'en';
}

const get = (o, path) => path.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
// a string (or list of strings) by its key: this language, else English, else the fallback given
export function t(path, fallback) { return get(cur, path) ?? get(en, path) ?? fallback ?? path; }
export const lang = () => code;

const text = o => (typeof o === 'string' ? o : o && typeof o === 'object' ? Object.values(o).map(text).join(' ') : '');

// switch language: fetch its words (and English once, for anything missing), make sure the handwriting has all
// its letters, then rewrite the page's labels. Resolves with the language actually in use.
export async function setLang(c) {
  if (!supported(c)) c = 'en';
  const mine = ++ask;
  const [e, d] = await Promise.all([en ?? load('en'), c === 'en' ? null : load(c)]);
  if (mine !== ask) return code;                     // a newer choice came in meanwhile
  en = e ?? {};
  if (c !== 'en' && !d) c = 'en';                    // its file did not load: stay readable in English
  cur = c === 'en' ? en : d;
  code = c;
  document.documentElement.lang = c;
  await document.fonts?.load('700 40px Kalam', text(cur)).catch(() => {});
  localiseDom();
  return c;
}

// every element marked data-i18n gets its text, data-i18n-aria its accessible name
export function localiseDom(root = document) {
  for (const el of root.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n, el.textContent);
  for (const el of root.querySelectorAll('[data-i18n-aria]')) el.setAttribute('aria-label', t(el.dataset.i18nAria, el.getAttribute('aria-label')));
}
