// The game's name as printed on the cutting mat. It has no dependencies, so the splash screen can paint the very
// same logo before the 3D engine has loaded.
// The mat's logo, printed in warm ivory ink: chunky marker lettering with a bigger "Fix", a crossed wrench and screwdriver, three
// spark ticks and a brushed underline, all worn the way print on a well-used cutting mat wears.
const IVORY = '#f1e7cf', AMBER = '#e9b13a';
// a flat screwdriver crossed under an open-ended wrench, drawn as one stamp (coordinates in a 860-unit square)
export function drawTools(x, cx, cy, size, INK) {
  const k = size / 860;
  x.save();
  x.translate(cx, cy); x.scale(k, k); x.translate(-430, -440);
  x.fillStyle = INK;
  const along = (ax, ay, bx, by, draw) => { x.save(); x.translate((ax + bx) / 2, (ay + by) / 2); x.rotate(Math.atan2(by - ay, bx - ax)); draw(Math.hypot(bx - ax, by - ay) / 2); x.restore(); };
  const rrect = (x0, y0, w, h, r) => { x.beginPath(); x.roundRect(x0, y0, w, h, r); x.fill(); };
  // screwdriver: flat tip top-left, ribbed handle bottom-right
  along(150, 215, 650, 700, L => {
    x.beginPath();                                                    // blade: flat tip tapering to the shaft
    x.moveTo(-L, -40); x.lineTo(-L + 70, -42); x.lineTo(-L + 135, -21); x.lineTo(-L + 135, 21); x.lineTo(-L + 70, 42); x.lineTo(-L, 40);
    x.closePath(); x.fill();
    rrect(-L + 120, -21, L + 30, 42, 6);                               // shaft
    rrect(L - 300, -36, 46, 72, 10);                                   // ferrule
    rrect(L - 262, -66, 262, 132, 30);                                 // handle
    x.save(); x.globalCompositeOperation = 'destination-out';
    rrect(L - 266, -70, 16, 140, 4);                                    // the groove behind the collar
    rrect(L - 205, -40, 160, 18, 9); rrect(L - 205, 22, 160, 18, 9);    // grip slots
    x.restore();
  });
  // the wrench lies on top: clear a gap round its handle first
  const wrench = (grow) => along(120, 625, 600, 230, L => {
    rrect(-L + 60, -33 - grow, 2 * L - 120, 66 + 2 * grow, 33 + grow);
    for (const end of [-1, 1]) {
      x.save();
      x.translate(end * (L - 70), 0);
      x.beginPath(); x.arc(0, 0, 88 + grow, 0, Math.PI * 2); x.fill();
      if (!grow) {                                                     // the open jaw, turned a little off the axis
        x.globalCompositeOperation = 'destination-out';
        x.rotate(end > 0 ? -0.35 : Math.PI - 0.35);
        x.beginPath(); x.moveTo(140, -34); x.lineTo(14, -34); x.arc(14, 0, 34, -Math.PI / 2, Math.PI / 2, true); x.lineTo(140, 34); x.closePath(); x.fill();
      }
      x.restore();
    }
  });
  x.save(); x.globalCompositeOperation = 'destination-out'; wrench(26); x.restore();
  wrench(0);
  x.restore();
}

export function paintLogo(out, W, H, { ink: INK = IVORY, accent: ACC = AMBER, wear = 1 } = {}) {
  const ink = document.createElement('canvas'); ink.width = W; ink.height = H;
  const x = ink.getContext('2d');
  let k = 11; const rnd = () => ((k = (k * 16807) % 2147483647) / 2147483647);
  const font = px => `700 ${px}px Kalam, "Bradley Hand", cursive`;
  x.lineJoin = 'round'; x.lineCap = 'round';
  const word = (t, px, at, y) => {
    x.font = font(px);
    x.fillStyle = INK; x.strokeStyle = INK; x.lineWidth = px * 0.075;    // thicken the pen into a marker
    x.strokeText(t, at, y); x.fillText(t, at, y);
  };
  // lettering slanted forward and rising a touch; returns the words' left and right ends in canvas space
  const letter = (cx, cy, lines) => {
    x.save();
    x.translate(cx, cy); x.rotate(-0.05); x.transform(1, 0, -0.18, 1, 0, 0);
    x.textBaseline = 'alphabetic';
    const ends = lines.map(({ parts, y }) => {
      const ws = parts.map(([t, px]) => { x.font = font(px); return x.measureText(t).width; });
      const gap = 78, total = ws.reduce((a, b) => a + b, 0) + gap * (parts.length - 1);
      let at = -total / 2;
      parts.forEach(([t, px, dy], i) => { word(t, px, at, y + dy); at += ws[i] + gap; });
      return [cx - total / 2, cx + total / 2];
    });
    x.restore();
    return ends;
  };
  // a brushed underline, thick in the middle and thinning out at both ends
  const underline = (ux0, ux1, uy) => {
    x.save();
    x.fillStyle = ACC; x.globalAlpha = 0.9;
    x.beginPath();
    for (let i = 0; i <= 40; i++) { const t = i / 40, px = ux0 + (ux1 - ux0) * t, py = uy - Math.sin(t * Math.PI) * 26 - t * 18; x[i ? 'lineTo' : 'moveTo'](px, py - Math.sin(t * Math.PI) * 11 - 2); }
    for (let i = 40; i >= 0; i--) { const t = i / 40, px = ux0 + (ux1 - ux0) * t, py = uy - Math.sin(t * Math.PI) * 26 - t * 18; x.lineTo(px, py + Math.sin(t * Math.PI) * 9 + 1); }
    x.fill();
    x.globalCompositeOperation = 'destination-out';      // dry-brush streaks along the stroke
    for (let i = 0; i < 9; i++) { x.globalAlpha = 0.25 + rnd() * 0.3; x.fillRect(ux0 + (ux1 - ux0) * (0.45 + rnd() * 0.55), uy - 70 + rnd() * 60, 60 + rnd() * 120, 1.5 + rnd() * 2); }
    x.restore();
  };
  // three little spark ticks off the "F"
  const sparks = (sx, sy) => {
    x.save();
    x.strokeStyle = ACC; x.lineWidth = 11;
    for (const [a, l] of [[0.55, 44], [0.05, 54], [-0.45, 40]]) { const d = Math.PI + a; x.beginPath(); x.moveTo(sx + Math.cos(d) * 30, sy + Math.sin(d) * 30); x.lineTo(sx + Math.cos(d) * (30 + l), sy + Math.sin(d) * (30 + l)); x.stroke(); }
    x.restore();
  };
  const cx = W * 0.46;
  const [[l, r]] = letter(cx, H * 0.5, [{ parts: [['Fix', 250, 6], ['It Up!', 205, -4]], y: 70 }]);
  underline(l + 10, r - 40, H * 0.86);
  sparks(l + 10, H * 0.3);
  drawTools(x, Math.min(W - 175, r + 200), H * 0.45, 360, INK);
  // worn print: flecks and fine scuffs where the ink has rubbed thin, so the mat shows through
  x.save();
  x.globalCompositeOperation = 'destination-out';
  const n = W * H / 73000 * wear;
  for (let i = 0; i < 9000 * n / 9; i++) { x.fillStyle = `rgba(0,0,0,${0.15 + rnd() * 0.45})`; const r = 0.6 + rnd() * 2.2; x.fillRect(rnd() * W, rnd() * H, r, r); }
  x.lineWidth = 1.4;
  for (let i = 0; i < 70 * wear; i++) { x.strokeStyle = `rgba(0,0,0,${0.2 + rnd() * 0.35})`; const px = rnd() * W, py = rnd() * H, a = -0.3 + rnd() * 0.6, l = 30 + rnd() * 120; x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l); x.stroke(); }
  for (let i = 0; i < 14 * wear; i++) { x.fillStyle = `rgba(0,0,0,${0.3 + rnd() * 0.3})`; x.beginPath(); x.ellipse(rnd() * W, rnd() * H, 4 + rnd() * 10, 2 + rnd() * 5, rnd() * 3, 0, Math.PI * 2); x.fill(); }
  x.restore();
  out.drawImage(ink, 0, 0);
}
