// Loading timings. The boot leaves marks as it goes (fx:*), the engine notes any frame that took long to draw
// (a shader compiling, a texture uploading), and once the home screen is up and drawn a summary is kept on
// window.__fxPerf: when each stage finished (ms since the page was asked for), what was downloaded (and what came
// from the browser's cache) and the slow frames. With ?perf in the page's address it is printed to the console too
// (also in a Poki build, where the game's other test switches are off).
const show = /[?&]perf\b/.test(location.search);
const slow = [], spans = [];

export const perf = {
  mark(name) { try { performance.mark('fx:' + name); } catch (e) {} },
  // how long a piece of work took (building an object's model, getting a repair onto the mat)
  span(label, ms) { if (spans.length < 60) spans.push({ label, ms: Math.round(ms), at: Math.round(performance.now()) }); },
  // a frame that took long to draw (engine.js): the last 40 are kept
  frame(ms, at = performance.now()) { if (ms > 34) { slow.push({ at: Math.round(at), ms: Math.round(ms) }); if (slow.length > 40) slow.shift(); } },

  report(stage = 'interactive') {
    const r = (x) => Math.round(x);
    const marks = {};
    for (const m of performance.getEntriesByType('mark')) if (m.name.startsWith('fx:')) marks[m.name.slice(3)] = r(m.startTime);
    const nav = performance.getEntriesByType('navigation')[0];
    const kinds = {};
    for (const e of performance.getEntriesByType('resource')) {
      const k = /\.woff2?($|\?)/.test(e.name) ? 'font' : /\.json($|\?)/.test(e.name) ? 'locale' : /poki-sdk|poki\.com/.test(e.name) ? 'sdk' : /\.m?js($|\?)/.test(e.name) ? 'script' : 'other';
      const g = (kinds[k] ??= { files: 0, kB: 0, fromCache: 0, doneBy: 0, slowest: 0, names: [] });
      g.files++;
      g.kB += (e.transferSize || e.encodedBodySize || 0) / 1024;
      if (e.transferSize === 0 && e.decodedBodySize > 0) g.fromCache++;
      g.doneBy = Math.max(g.doneBy, r(e.responseEnd));
      g.slowest = Math.max(g.slowest, r(e.duration));
      if (k === 'font' || k === 'locale') g.names.push(e.name.split('/').pop());
    }
    for (const g of Object.values(kinds)) g.kB = r(g.kB);
    const out = {
      stage,
      page: nav ? { firstByte: r(nav.responseStart), htmlDone: r(nav.responseEnd), domReady: r(nav.domContentLoadedEventEnd) } : null,
      marks, downloads: kinds, work: spans.slice(), slowFrames: slow.slice(),
    };
    window.__fxPerf = out;
    if (show) {
      console.log(`[perf] ${stage} at ${marks[stage] ?? '?'} ms`);
      console.table(marks);
      console.table(kinds);
      if (spans.length) console.table(spans);
      if (slow.length) console.table(slow);
    }
    return out;
  },
};
