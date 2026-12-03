// The game's words in the player's language. Each language is one JSON file in assets/locales (same keys as
// en.json); only English and the chosen language are ever fetched. A missing string falls back to English.
// The handwriting font has every letter these languages use: the extra Latin letters (Turkish, Polish) come from a
// second Kalam face that the browser only downloads when such a letter is actually drawn. Japanese, Chinese,
// Russian, Korean and Vietnamese write in their own hand (Yomogi, Ma Shan Zheng, Caveat, Nanum Pen Script, Patrick
// Hand), cut down by tools/fonts/subset.py to just the characters their translations use; each is fetched only once
// its language is chosen (or detected).

// the languages on offer, each named in its own language
export const LANGS = [
  ['en', 'English'], ['fr', 'Français'], ['de', 'Deutsch'], ['es', 'Español'], ['pt-BR', 'Português (Brasil)'],
  ['it', 'Italiano'], ['nl', 'Nederlands'], ['tr', 'Türkçe'], ['id', 'Bahasa Indonesia'], ['pl', 'Polski'],
  ['ja', '日本語'], ['zh-CN', '简体中文'], ['ru', 'Русский'], ['ko', '한국어'], ['vi', 'Tiếng Việt'],
];
// each language's handwriting: its own font ahead of Kalam (which writes any Latin left over), how big it is drawn
// next to Kalam at the same size, how tall its lines are, and whether its lines break between any two characters
const HANDS = {
  ja: { family: '"Hand JA"', scale: 0.92, line: 1.12, cjk: true },
  'zh-CN': { family: '"Hand ZH"', scale: 0.95, line: 1.12, cjk: true },
  ru: { family: '"Hand RU"', scale: 1.12, line: 0.95 },
  ko: { family: '"Hand KO"', scale: 1, line: 1 },     // drawn 20% larger by its font face's size-adjust, never faux-bold (its overlapping strokes go hollow); spaced, so wraps between words
  vi: { family: '"Hand VI"', scale: 1.05, line: 1.08 },      // room above for the stacked accents (ấ, ổ, ự)
};
const handOf = () => HANDS[code] ?? {};
const KALAM = 'Kalam, "Bradley Hand", cursive';
// the canvas font for the language's handwriting: `px` is the size Kalam would be written at
export function hand(px, w = 700) { const h = handOf(); return `${w} ${Math.round(px * (h.scale ?? 1))}px ${h.family ? h.family + ', ' : ''}${KALAM}`; }
// how much taller (or shorter) a line of this hand is than a line of Kalam
export const handLine = () => handOf().line ?? 1;
// break text into lines no wider than `width` with the context's current font. Spaced languages break between
// words; Japanese and Chinese between any two characters, except that closing punctuation never starts a line and
// opening brackets never end one
const NO_START = new Set('、。，．,.!！?？:：;；)）」』》〉…ー〜・”’%％'), NO_END = new Set('(（「『《〈“‘');
export function wrapLines(x, text, width) {
  const out = []; let line = '';
  if (!handOf().cjk) {
    for (const w of text.split(/\s+/)) { const t = line ? line + ' ' + w : w; if (line && x.measureText(t).width > width) { out.push(line); line = w; } else line = t; }
  } else {
    const ch = [...text];
    for (let i = 0; i < ch.length; i++) {
      const t = line + ch[i];
      if (line && x.measureText(t).width > width && !NO_START.has(ch[i])) {
        // an opening bracket left at the end goes down with the next character
        let carry = '';
        while (line && NO_END.has(line.at(-1))) { carry = line.at(-1) + carry; line = line.slice(0, -1); }
        out.push(line); line = carry + ch[i];
      } else line = t;
    }
  }
  if (line) out.push(line);
  return out;
}
export const supported = c => LANGS.some(([k]) => k === c);

const dir = new URL('../assets/locales/', import.meta.url);
const load = c => fetch(new URL(`${c}.json`, dir)).then(r => (r.ok ? r.json() : null)).catch(() => null);
let en = null, cur = null, code = 'en', ask = 0;

// the browser's preferred language, if we have it (any Portuguese gets Brazilian Portuguese), else English
export function detect() {
  for (const l of navigator.languages?.length ? navigator.languages : [navigator.language || '']) {
    const s = l.toLowerCase();
    if (s.startsWith('pt')) return 'pt-BR';
    if (s.startsWith('zh')) return 'zh-CN';          // any Chinese gets Simplified Chinese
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
  // the handwriting with every letter this language needs (its own font is only ever fetched here, once chosen)
  await Promise.all([document.fonts?.load('700 40px Kalam', text(cur)), HANDS[c] && document.fonts?.load(hand(40), text(cur))]).catch(() => {});
  if (mine !== ask) return code;
  localiseDom();
  return c;
}

// every element marked data-i18n gets its text, data-i18n-aria its accessible name
export function localiseDom(root = document) {
  for (const el of root.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n, el.textContent);
  for (const el of root.querySelectorAll('[data-i18n-aria]')) el.setAttribute('aria-label', t(el.dataset.i18nAria, el.getAttribute('aria-label')));
}
