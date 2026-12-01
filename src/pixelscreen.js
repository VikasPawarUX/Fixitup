// A tiny pixel-art display drawn into a canvas texture: off, broken flicker, start-up logo and a
// little endless-runner game. Everything is drawn at low resolution and shown with nearest filtering.
import { THREE } from './kit.js';
import { sfx } from './sfx.js';

const PAL = ['#e9f7cf', '#a8dc8c', '#5f9f6f', '#29483f'];
// 3×5 glyphs
const FONT = {
  F: '111100110100100', I: '111010010010111', X: '101101010101101', T: '111010010010010', U: '101101101101111', P: '110101110100100', '!': '010010010000010',
  0: '111101101101111', 1: '010110010010111', 2: '111001111100111', 3: '111001111001111', 4: '101101111001001', 5: '111100111001111', 6: '111100111101111', 7: '111001010010010', 8: '111101111101111', 9: '111101111001111',
};
const HERO = ['00111100', '01111110', '11011011', '11111111', '11111111', '01111110', '00100100', '01100110'];
const HERO2 = ['00111100', '01111110', '11011011', '11111111', '11111111', '01111110', '00100100', '00110110'];

export function pixelScreen(W = 64, H = 54) {
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false; tex.colorSpace = THREE.SRGBColorSpace;
  let mode = 'off', t = 0, acc = 0, sound = false;
  const game = { x: 0, y: 0, vy: 0, blocks: [], score: 0, coins: [] };

  const text = (s, x, y, col, k = 1) => {
    g.fillStyle = col;
    for (const ch of s) { const f = FONT[ch]; if (f) for (let i = 0; i < 15; i++) if (f[i] === '1') g.fillRect(x + (i % 3) * k, y + Math.floor(i / 3) * k, k, k); x += 4 * k; }
  };
  const sprite = (rows, x, y, col) => { g.fillStyle = col; rows.forEach((r, j) => { for (let i = 0; i < 8; i++) if (r[i] === '1') g.fillRect(x + i, y + j, 1, 1); }); };

  function drawOff() {
    g.fillStyle = '#2f3d3a'; g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgba(255,255,255,.07)'; g.beginPath(); g.moveTo(W * 0.55, 0); g.lineTo(W * 0.8, 0); g.lineTo(W * 0.35, H); g.lineTo(W * 0.1, H); g.fill();
  }
  function drawFlicker() {
    const on = Math.random() < 0.55;
    if (!on) { drawOff(); return; }
    g.fillStyle = PAL[Math.random() < 0.5 ? 1 : 2]; g.fillRect(0, 0, W, H);
    for (let k = 0; k < 7; k++) { g.fillStyle = PAL[(Math.random() * 4) | 0]; g.fillRect(0, (Math.random() * H) | 0, W, 1 + ((Math.random() * 4) | 0)); }
    for (let k = 0; k < 18; k++) { g.fillStyle = PAL[(Math.random() * 4) | 0]; g.fillRect((Math.random() * W) | 0, (Math.random() * H) | 0, 2 + ((Math.random() * 6) | 0), 1); }
    if (Math.random() < 0.5) text('FIX', 20 + ((Math.random() * 4) | 0), 22, PAL[3], 2);
  }
  function drawBoot() {
    g.fillStyle = PAL[0]; g.fillRect(0, 0, W, H);
    const y = Math.min(20, -10 + t * 34);
    text('FIX', 9, y, PAL[3], 3);
    text('IT', 10, y + 18, PAL[2], 2); text('UP!', 30, y + 18, PAL[2], 2);
    if (t > 1.0) { g.fillStyle = PAL[1]; g.fillRect(0, H - 4, Math.min(W, (t - 1) * W * 1.6), 2); }
  }
  function resetGame() { Object.assign(game, { x: 0, y: 0, vy: 0, blocks: [70, 120], coins: [95], score: 0 }); }
  function stepGame(dt) {
    const speed = 30;
    game.x += speed * dt;
    game.blocks = game.blocks.map(b => b - speed * dt);
    game.coins = game.coins.map(b => b - speed * dt);
    if (game.blocks[0] < -8) { game.blocks.shift(); game.blocks.push(game.blocks[game.blocks.length - 1] + 40 + Math.random() * 30); }
    if (game.coins[0] < -6) { game.coins.shift(); game.coins.push(game.blocks[game.blocks.length - 1] - 18); }
    // auto jump over the next block
    const hx = 12;
    if (game.y === 0 && game.blocks.some(b => b - hx > 5 && b - hx < 12)) { game.vy = 62; if (sound) sfx.blip(); }
    game.vy -= 190 * dt; game.y = Math.max(0, game.y + game.vy * dt);
    if (game.y === 0) game.vy = 0;
    for (let i = 0; i < game.coins.length; i++) if (Math.abs(game.coins[i] - hx - 3) < 4 && game.y > 8) { game.coins[i] = -99; game.score += 1; if (sound) sfx.coin(); }
  }
  function drawGame() {
    const gy = H - 10;
    g.fillStyle = PAL[0]; g.fillRect(0, 0, W, H);
    // clouds and hills
    g.fillStyle = PAL[1];
    for (let k = 0; k < 3; k++) { const x = ((k * 30 - game.x * 0.3) % 90 + 90) % 90 - 10; g.fillRect(x, 8 + k * 5, 10, 2); g.fillRect(x + 2, 6 + k * 5, 6, 2); }
    for (let k = 0; k < 3; k++) { const x = ((k * 34 - game.x * 0.5) % 100 + 100) % 100 - 16; g.beginPath(); g.arc(x, gy, 10, Math.PI, 0); g.fill(); }
    g.fillStyle = PAL[2]; g.fillRect(0, gy, W, 1);
    g.fillStyle = PAL[3]; g.fillRect(0, gy + 1, W, H - gy);
    g.fillStyle = PAL[2];
    for (let x = -(game.x % 6); x < W; x += 6) g.fillRect(x, gy + 3, 2, 1);
    for (const b of game.blocks) { g.fillStyle = PAL[3]; g.fillRect(Math.round(b), gy - 6, 6, 6); g.fillStyle = PAL[2]; g.fillRect(Math.round(b) + 1, gy - 5, 4, 1); }
    g.fillStyle = '#e8c65a';
    for (const cx of game.coins) if (cx > -10) g.fillRect(Math.round(cx), gy - 22, 3, 3);
    sprite((t * 8 | 0) % 2 && game.y === 0 ? HERO2 : HERO, 12, Math.round(gy - 8 - game.y), PAL[3]);
    text(String(game.score), W - 4 - String(game.score).length * 4, 3, PAL[3]);
  }

  function update(dt) {
    t += dt; acc += dt;
    const fps = mode === 'flicker' ? 14 : mode === 'off' ? 0 : 24;
    if (!fps) return;
    if (acc < 1 / fps) return;
    const step = acc; acc = 0;
    if (mode === 'flicker') drawFlicker();
    else if (mode === 'boot') { drawBoot(); if (t > 1.7) set('game'); }
    else if (mode === 'game') { stepGame(step); drawGame(); }
    tex.needsUpdate = true;
  }
  function set(m, withSound = sound) {
    mode = m; t = 0; acc = 1; sound = withSound;
    if (m === 'off') { drawOff(); tex.needsUpdate = true; }
    if (m === 'game') resetGame();
  }
  set('off');
  return { tex, update, set, get mode() { return mode; } };
}
