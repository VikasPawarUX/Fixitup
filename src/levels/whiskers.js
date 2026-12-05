// Original 4:3 title sequence, painted directly into the CRT's low-resolution texture.
export const openingSeconds = 6;
const palette = ['#c36760', '#dfa263', '#efcf91', '#6d9e92', '#547787'];

function oval(ink, x, y, rx, ry, color) {
  ink.fillStyle = color;
  ink.beginPath();
  ink.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ink.fill();
}

function rings(ink, time) {
  ink.fillStyle = palette[4];
  ink.fillRect(0, 0, 160, 120);
  for (let i = 7; i >= 0; i--) {
    const radius = i * 15 + time * 42 % 15;
    oval(ink, 80, 60, radius, radius, palette[i % palette.length]);
  }
}

export function runner(ink, x, y, phase, mouse) {
  const fur = mouse ? '#9a888e' : '#d19051';
  const dark = '#493d46';
  const stride = Math.sin(phase) * 7;
  ink.save();
  ink.translate(x, y - Math.abs(Math.sin(phase)) * 3);
  ink.strokeStyle = fur;
  ink.lineWidth = mouse ? 2 : 4;
  ink.lineCap = 'round';
  ink.beginPath();
  ink.moveTo(-10, 0);
  ink.quadraticCurveTo(-24, 5, -24, -8 + stride * 0.4);
  ink.stroke();
  oval(ink, -3, 0, 13, 8, fur);
  oval(ink, -8 + stride, 7, 5, 2.4, dark);
  oval(ink, 5 - stride, 7, 5, 2.4, dark);
  oval(ink, 10, -7, 10, 9, fur);
  if (mouse) {
    oval(ink, 6, -15, 5.8, 6.2, fur);
    oval(ink, 6, -15, 3.3, 3.7, '#d69b98');
  } else {
    ink.fillStyle = fur;
    ink.beginPath();
    ink.moveTo(1, -11);
    ink.lineTo(2, -24);
    ink.lineTo(10, -16);
    ink.lineTo(17, -23);
    ink.lineTo(19, -10);
    ink.fill();
  }
  oval(ink, 16, -5, 5, 3.5, '#f2d5a4');
  oval(ink, 15, -10, 1.6, 2.3, dark);
  oval(ink, 20, -6, 1.8, 1.6, dark);
  ink.restore();
}

function chase(ink, t, loop) {
  ink.fillStyle = '#e4b989';
  ink.fillRect(0, 0, 160, 120);
  ink.fillStyle = '#ca8f6f';
  ink.fillRect(0, 83, 160, 37);
  ink.fillStyle = '#efcf9b';
  ink.fillRect(0, 81, 160, 3);
  for (let x = -24; x <= 160; x += 32) {
    ink.fillStyle = '#ae755b';
    ink.fillRect(x - (t * 37 % 32), 101, 16, 1);
  }
  const mouseX = -22 + t * 96;
  const catX = -62 + t * 100;
  if (loop) {
    runner(ink, mouseX, 90, t * 28, true);
    runner(ink, catX, 91, t * 24, false);
    return;
  }
  oval(ink, 148, 82, 9, 11, '#654f50');
  if (mouseX < 149) runner(ink, mouseX, 88, t * 28, true);
  const hit = Math.max(0, t - 1.85);
  if (hit) {
    ink.fillStyle = '#c36760';
    ink.fillRect(127, 37, 29, 37);
    ink.fillStyle = '#f0cb8c';
    ink.fillRect(130, 40, 23, 31);
    runner(ink, 124 - hit * 47, 91 + Math.min(8, hit * 40), 0, false);
    for (let i = 0; i < 5; i++) {
      const angle = -i * Math.PI / 4;
      oval(ink, 126 + Math.cos(angle) * (8 + hit * 35), 71 + Math.sin(angle) * (8 + hit * 35), 2.4, 2.4, '#f8e4a9');
    }
  } else runner(ink, catX, 91, t * 24, false);
}

export function whiskers(ink, t) {
  if (t < 0.43) {
    for (let i = 0; i < 170; i++) {
      const gray = Math.floor(Math.random() * 185 + 35);
      ink.fillStyle = `rgba(${gray},${gray},${gray},${1 - 0.68 * t / 0.43})`;
      ink.fillRect(Math.random() * 160, Math.random() * 120, 4 + Math.random() * 22, 1 + Math.random() * 3);
    }
  } else if (t < 1.48) {
    rings(ink, t);
  } else if (t < 3.78) {
    chase(ink, t - 1.48, false);
  } else if (t < openingSeconds) {
    rings(ink, 1.43);
    oval(ink, 80, 60, 68, 41, '#edcb96');
    oval(ink, 80, 60, 64, 37, '#f3dbab');
    ink.textAlign = 'center';
    ink.fillStyle = '#613e49';
    ink.font = 'bold italic 22px Georgia, serif';
    ink.fillText('Whiskers', 80, 56);
    ink.font = 'bold italic 19px Georgia, serif';
    ink.fillText('& Trouble', 80, 77);
    ink.textAlign = 'left';
  } else {
    chase(ink, (t - openingSeconds) % 2.45, true);
  }
}
