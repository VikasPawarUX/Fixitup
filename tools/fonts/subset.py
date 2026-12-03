#!/usr/bin/env python3
"""Make the small handwriting fonts for the languages Kalam cannot write (Japanese, Chinese, Russian).

Each master font in tools/fonts/src is cut down to only the characters its language's translation actually uses
(plus basic Latin, digits and common punctuation, so a name or number in the text never falls back), and saved as
WOFF2 in assets/font. A second, tiny "label" font per language holds just the language's own name, for the
language picker, so opening the picker never downloads a whole font.

Run it again whenever a translation changes:
    python3 -m venv .fontenv && .fontenv/bin/pip install fonttools brotli
    .fontenv/bin/python tools/fonts/subset.py

All three fonts are under the SIL Open Font License 1.1 with no Reserved Font Name, which allows subsetting and
bundling them with the game; each licence is copied next to the fonts it covers.
"""
import json, shutil, sys
from pathlib import Path
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

ROOT = Path(__file__).resolve().parents[2]
SRC, OUT, LOC = ROOT / 'tools/fonts/src', ROOT / 'assets/font', ROOT / 'assets/locales'

# language: (master file, variable-font weight to fix, output name, the language's own name in the picker, licence)
FONTS = {
    'ja': ('Yomogi-Regular.ttf', None, 'Yomogi-ja', '日本語', 'OFL-yomogi.txt'),
    'zh-CN': ('MaShanZheng-Regular.ttf', None, 'MaShanZheng-zh', '简体中文', 'OFL-mashanzheng.txt'),
    'ru': ('Caveat-wght.ttf', 700, 'Caveat-ru', 'Русский', 'OFL-caveat.txt'),
}
# always kept: printable ASCII, and the punctuation a translation might use
EXTRA = ''.join(chr(c) for c in range(0x20, 0x7F)) + '—–‘’“”…«»·•！？、。，：；（）「」『』《》〜ー・　'


def strings(o):
    if isinstance(o, str):
        yield o
    elif isinstance(o, dict):
        for v in o.values():
            yield from strings(v)
    elif isinstance(o, list):
        for v in o:
            yield from strings(v)


def cut(src, weight, chars, out):
    font = TTFont(src)
    if weight and 'fvar' in font:
        font = instancer.instantiateVariableFont(font, {'wght': weight})
    opts = subset.Options()
    opts.flavor = 'woff2'
    opts.layout_features = ['*']        # keep kerning, ligatures and contextual forms
    opts.name_IDs = ['*']
    opts.name_languages = ['*']
    opts.notdef_outline = True
    opts.desubroutinize = True
    sub = subset.Subsetter(opts)
    sub.populate(text=chars)
    sub.subset(font)
    have = set(font.getBestCmap())
    missing = sorted({c for c in chars if not c.isspace() and ord(c) not in have})
    font.flavor = 'woff2'
    font.save(out)
    return missing


def main():
    ok = True
    for lang, (src, weight, name, label, lic) in FONTS.items():
        data = json.loads((LOC / f'{lang}.json').read_text('utf-8'))
        text = ''.join(strings(data)) + label      # the settings row shows the language's own name too
        chars = ''.join(sorted(set(text + EXTRA)))
        miss = cut(SRC / src, weight, chars, OUT / f'{name}.woff2')
        miss_label = cut(SRC / src, weight, label, OUT / f'{name}-label.woff2')
        shutil.copyfile(SRC / lic, OUT / lic)
        size = (OUT / f'{name}.woff2').stat().st_size, (OUT / f'{name}-label.woff2').stat().st_size
        used = sorted(set(c for c in text if not c.isspace()))
        lost = [c for c in used if c in miss]
        print(f'{lang:6} {name}.woff2 {size[0] / 1024:6.1f} KB ({len(set(text))} chars used), label {size[1] / 1024:.1f} KB'
              + (f'  MISSING in translation: {"".join(lost)}' if lost else '') + (f'  MISSING in label: {"".join(miss_label)}' if miss_label else ''))
        ok = ok and not lost and not miss_label
    sys.exit(0 if ok else 1)


if __name__ == '__main__':
    main()
