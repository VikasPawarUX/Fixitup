import { THREE } from '../kit.js';
import { V, ease } from '../engine.js';
import { decalMesh, decalTexture } from '../materials.js';
import { sfx } from '../sfx.js';
import { Q, L, hop, loosen } from './parts.js';
import { circuit, circuitIndicator, solder, solderingIron, solderPoints } from './circuits.js';
import { screen } from './retro-screen.js';
import { assembly, part, socket, screws, repairTools, panelSteps, discard, fit } from './workbench-parts.js';

const beige = 0xd7c49f, cream = 0xeee1c2, shadow = 0xa38d70, black = 0x343638, board = 0x577e6c;
const top = V(0, 0.49, 0), diskAt = V(0.6, 0.286, 0.62);
const ramAt = [V(-0.43, 0.24, -0.17), V(-0.43, 0.24, 0.01)];
const panel = panelSteps(['screw0', 'screw1', 'screw2', 'screw3'], { x: 0, z: -2.13, portraitX: 0, portraitZ: -2.13 });
const missing = [[2, 1], [4, 2], [7, 1]];
const keyColors = [0x95b5ad, 0xe1b66d, 0xc78c82];
const keyboardRepairAt = V(0, 0, 0.28);
const keyAt = (c, r) => V(-0.94 + c * 0.194 + r * 0.027, 0.123 - r * 0.014, -0.29 + r * 0.177);
const cableNames = ['monitorPlug', 'keyboardPlug', 'mousePlug'];
const joints = [[-0.63, 0.164, 0.37], [-0.12, 0.164, 0.38], [0.44, 0.164, 0.41]];
const repairKit = { cleaning: false };
const cableColors = [0x759097, 0xa78e6e, 0x9a7f80];

const devices = ['monitor', 'keyboard', 'mouse'];
const rearView = { az: Math.PI, pol: 0.63, persp: true, margin: 1.18 };
const portAt = i => V(-0.62 + i * 0.62, 0.24, -0.78);
const exitAt = [V(0.43, 0.33, -0.43), V(0.79, 0.054, -0.41), V(0.08, 0.085, -0.31)];
const plugTail = V(0, 0.058, -0.152);

function cableRoute(a, b, i, project) {
  const side = i === 1 ? -1.56 : 1.59;
  const z = i === 1 ? 0.83 : 0.77;
  const corners = i === 0
    ? [V(0.38, 0.55, -0.94), V(-0.39, 0.08, -1.10)]
    : [V(side, 0.061, z), V(side, 0.061, -0.79), V(i === 1 ? -0.53 : 0.91, 0.07, -1.18)];
  // Centripetal interpolation eases the bends while preserving both physical endpoints.
  return new THREE.CatmullRomCurve3([a, ...corners.map(project), b]);
}

async function revealConnections(ctx, E) {
  const opacity = { value: 0 };
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, alphaHash: true });
  // Dither shadow-map coverage using the same opacity as the connectors and cables.
  depth.onBeforeCompile = shader => {
    shader.uniforms.cableOpacity = opacity;
    shader.fragmentShader = 'uniform float cableOpacity;\n' + shader.fragmentShader.replace(
      '#include <alphahash_fragment>',
      'diffuseColor.a = cableOpacity;\n#include <alphahash_fragment>',
    );
  };
  const meshes = [...cableNames.map(name => ctx.nodes[name]), ...ctx.cables.map(cable => cable.mesh)];
  const originals = meshes.map(mesh => {
    const material = mesh.material;
    mesh.material = material.clone();
    mesh.material.transparent = true;
    mesh.material.opacity = 0;
    mesh.material.depthWrite = false;
    mesh.customDepthMaterial = depth;
    return material;
  });
  ctx.endConnectionReveal = () => {
    meshes.forEach((mesh, i) => {
      mesh.material.dispose();
      mesh.material = originals[i];
      mesh.customDepthMaterial = undefined;
    });
    depth.dispose();
    ctx.endConnectionReveal = null;
    E.r.shadowMap.needsUpdate = true;
  };

  await E.tween(0.5, t => {
    opacity.value = t;
    for (const mesh of meshes) mesh.material.opacity = t;
    E.r.shadowMap.needsUpdate = true;
  }, ease.inOut);
  ctx.endConnectionReveal?.();
}

function stageLayout(portrait, stage) {
  if (stage === 'keys') return { key0: [-0.54, 0, 1.12], key1: [0, 0, 1.12], key2: [0.54, 0, 1.12] };
  if (stage === 'cables') return Object.fromEntries(cableNames.map((name, i) => [name, [-0.92 + i * 0.92, 0, -1.36, Math.PI]]));
  if (stage === 'boot') return { disk: portrait ? [0.04, 0, 2.42] : [-2.08, 0, 0.45] };

  const layout = portrait
    ? { driver: [-0.22, 0.085, 2.53, 0, 0, L], dish: [0.76, 0, 2.53], iron: [-0.18, 0.022, 2.09] }
    : { driver: [2.64, 0.085, -0.65, 0, 0, L], dish: [2.33, 0, 0.18], iron: [2.64, 0.022, -1.19] };
  if (stage === 'ram') Object.assign(layout, portrait
    ? { tray: [0.64, 0, 1.52], ram0: [-0.72, 0.03, 1.32, 0, -L], ram1: [-0.72, 0.03, 1.67, 0, -L] }
    : { tray: [2.32, 0, 1.19], ram0: [-2.08, 0.03, -0.3, 0, -L], ram1: [-2.08, 0.03, 0.22, 0, -L] });
  return layout;
}

// The regular CPU frame leaves room for the raised driver.
function cpuFrame(ctx, E, entryX) {
  const corners = E.portrait ? [[-1.46, 0, -2.89], [1.46, 0, 2.91]] : [[-2.6, 0, -2.89], [2.93, 0, 1.7]];
  return [...corners, [-1.55, 1.85, -0.58], [1.55, 1.85, -0.58]]
    .map(at => entryX == null ? ctx.root.localToWorld(V(...at)) : V(...at).add(V(entryX, 0, 0)));
}

function ramFrame(ctx, E) {
  if (!E.portrait && !E.mobile) return cpuFrame(ctx, E);
  const layout = stageLayout(E.portrait, 'ram');
  const corners = (x, y, z, halfWidth, halfDepth) =>
    [-halfWidth, halfWidth].flatMap(dx =>
      [-halfDepth, halfDepth].map(dz => V(x + dx, y, z + dz)));
  const [trayX, , trayZ] = layout.tray;
  // Reserve both replacement modules and the discard tray for the entire swap.
  return [
    ...corners(0, 0.57, 0, 1.31, 0.78),
    ...corners(trayX, 0.18, trayZ, 0.6, 0.47),
    ...['ram0', 'ram1'].flatMap(name => {
      const [x, , z] = layout[name];
      return corners(x, 0.1, z, 0.51, 0.15);
    }),
  ].map(point => ctx.root.localToWorld(point));
}

function keyboardFrame(ctx) {
  return [[-1.43, 0.61, -2.42], [1.43, 0, 1.29]].map(at => ctx.root.localToWorld(V(...at)));
}

function hookupFrame(ctx) {
  return [[-1.67, 0, -1.62], [1.67, 2.05, 1.86]].map(at => ctx.root.localToWorld(V(...at)));
}

function connectorFrame(ctx, E) {
  if (!E.portrait && !E.mobile) return hookupFrame(ctx);
  return [-1.16, 1.16].flatMap(x => [
    V(x, 0.07, -1.62), V(x, 0.27, -1.62), V(x, 0.52, -0.72), V(x, 0.05, -0.72),
  ]).map(point => ctx.root.localToWorld(point));
}

const bootView = { az: 0, persp: true, margin: 1.12 };
const bootCameraAngle = view => ({ ...view, pol: view.pol + 0.14, speed: 3.2 });
function bootFrame(ctx, E) {
  const [diskX, , diskZ] = stageLayout(E.portrait, 'boot').disk;
  // Reserve the floppy's resting space before it slides in.
  return [
    V(-1.42, 0, -0.84), V(1.56, 0, -0.84),
    V(-1.04, 2.06, -0.52), V(1.04, 2.06, 0.08),
    V(-1.41, 0.19, 1.9), V(1.55, 0.24, 1.9),
    V(diskX - 0.35, 0.06, diskZ + 0.34), V(diskX + 0.35, 0.06, diskZ + 0.34),
  ].map(point => ctx.root.localToWorld(point));
}

async function changeStage(ctx, E, runner, stage, outgoing = []) {
  ctx.stage = stage;
  const layout = stageLayout(E.portrait, stage);
  const leaving = outgoing.filter(name => ctx.nodes[name].visible).map(name => {
    const o = ctx.nodes[name];
    ctx.loose.delete(name);
    delete ctx.home[name];
    o.userData.frameBox = null;
    return E.move(o, { pos: o.position.clone().add(V(o.position.x < 0 ? -5 : 5, 0, 0)), dur: 0.32, ez: ease.in })
      .then(() => { o.visible = false; });
  });
  await Promise.all(leaving);
  if (runner.dead) return;
  await Promise.all(Object.entries(layout).map(([name, [x, y, z, ry = 0, rx = 0, rz = 0]]) => {
    const o = ctx.nodes[name];
    if (o.visible) return;
    const pos = V(x, y, z), quat = Q(rx, ry, rz);
    o.position.copy(pos);
    o.quaternion.copy(quat);
    o.visible = true;
    loosen(ctx, name);
    o.userData.frameBox = E.bounds([o]).clone();
    if (stage === 'cables') return; // Cables and parked plugs share their own entrance.
    o.position.x += x < 0 ? -5 : 5;
    return E.move(o, { pos, dur: 0.38, ez: ease.out });
  }));
}

function memory(E, old = false) {
  return E.mesh(k => {
    k.rbox(0.96, 0.205, 0.044, 0, 0, 0, old ? 0x807451 : board, { r: 0.008 });
    for (let i = 0; i < 7; i++) k.box(0.103, 0.082, 0.029, -0.356 + i * 0.118, 0.089, 0.025, old ? (i === 4 ? 0x9a5340 : 0x625447) : black);
    for (let i = 0; i < 18; i++) k.box(0.022, 0.043, 0.006, -0.434 + i * 0.051, 0.006, 0.023, old && i % 5 < 2 ? 0x726149 : 0xc9a769);
    if (old) {
      k.beam([-0.31, 0.20, 0.024], [-0.22, 0.11, 0.024], 0.018, 0x483832);
      k.beam([-0.22, 0.11, 0.024], [-0.11, 0.055, 0.024], 0.018, 0x483832);
      k.beam([0.12, 0.18, 0.043], [0.25, 0.085, 0.041], 0.019, 0x393235);
    }
  }, 0x31544a, true, 'pcb');
}

function key(E, i) {
  const cap = E.mesh(k => {
    k.rbox(0.175, 0.069, 0.153, 0, 0, 0, keyColors[i], { r: 0.016 });
    k.box(0.048, 0.003, 0.01, 0, 0.069, 0, shadow);
  }, 0x877661);
  cap.userData.kind = 'key' + i;
  return cap;
}

function floppy(E) {
  return E.mesh(k => {
    k.rbox(0.66, 0.051, 0.65, 0, 0, 0, 0x4b5d72, { r: 0.015 });
    k.rbox(0.44, 0.01, 0.245, 0, 0.05, -0.176, 0xb4b9b5, { r: 0.004 });
    k.box(0.11, 0.017, 0.16, 0.064, 0.049, -0.168, black);
    k.rbox(0.55, 0.007, 0.24, 0, 0.051, 0.146, cream, { r: 0.004 });
    for (let i = 0; i < 2; i++) k.box(0.36, 0.003, 0.008, 0, 0.058, 0.096 + i * 0.057, 0x967a6f);
  }, 0x2a405e, true);
}

function plug(E, i) {
  return E.mesh(k => {
    k.rbox(0.23, 0.118, 0.138, 0, 0, 0, cableColors[i], { r: 0.024 });
    k.rbox(0.135, 0.085, 0.08, 0, 0.016, 0.09, 0xa5a5a0, { r: 0.012 });
    k.rcyl(0.037, 0.083, 0, 0.058, -0.069, black, { rx: -L, seg: 12 });
  }, 0x655750);
}

const bootSeconds = 5.8;
const biosLines = [
  [0.62, 'PEAR CLASSIC BIOS v1.0'],
  [1.28, 'MEMORY CHECK… OK'],
  [1.84, 'KEYBOARD… OK'],
  [2.46, 'FLOPY DRIVE… OK'],
  [3.07, 'LOADING SYSTEM…'],
];
const startupSplash = 4.35;
const smile = [
  '00111100', '01000010', '10100101', '10000001',
  '10100101', '10011001', '01000010', '00111100',
];

function terminal(ink, time) {
  ink.fillStyle = '#090e0b';
  ink.fillRect(0, 0, 160, 120);
  if (time >= startupSplash) {
    ink.imageSmoothingEnabled = false;
    ink.drawImage(pearBootLogo.image, 60, 12, 40, 40);
    ink.fillStyle = '#cde9ba';
    ink.textAlign = 'center';
    ink.font = 'bold 14px monospace';
    ink.fillText('Pear Classic', 80, 69);
    ink.textAlign = 'left';
    ink.fillStyle = '#e0bb71';
    smile.forEach((row, y) => [...row].forEach((pixel, x) => {
      if (pixel === '1') ink.fillRect(68 + x * 3, 81 + y * 3, 3, 3);
    }));
    return;
  }
  ink.font = '10px monospace';
  ink.fillStyle = '#98db8e';
  let cursorX = 11, cursorY = 22;
  for (const [i, [at, line]] of biosLines.entries()) {
    if (time < at) break;
    const text = line.slice(0, Math.floor((time - at) * 40) + 1);
    const y = 22 + i * 16;
    ink.fillText(text, 11, y);
    if (text.length < line.length) {
      cursorX = 11 + text.length * 6;
      cursorY = y;
      break;
    }
    cursorY = y + 16;
  }
  if (Math.floor(time * 4) % 2 === 0) ink.fillRect(cursorX, cursorY - 7, 5, 8);
}

let pearBootLogo;
function drawPear(ink, x, y, h) {
  ink.save();
  ink.translate(x, y);
  ink.scale(h, h);
  ink.beginPath();
  ink.moveTo(0, -0.25);
  ink.bezierCurveTo(0.15, -0.26, 0.12, -0.09, 0.21, 0.02);
  ink.bezierCurveTo(0.39, 0.26, 0.21, 0.43, 0, 0.41);
  ink.bezierCurveTo(-0.26, 0.43, -0.36, 0.22, -0.21, 0.03);
  ink.bezierCurveTo(-0.11, -0.09, -0.13, -0.25, 0, -0.25);
  ink.closePath();
  ink.clip();
  ['#77966b', '#c7ad65', '#c2895e', '#ad6b65', '#8a7390', '#638995'].forEach((color, band) => {
    ink.fillStyle = color;
    ink.fillRect(-0.4, -0.26 + band * 0.115, 0.8, 0.118);
  });
  ink.restore();
  ink.fillStyle = '#647e58';
  ink.beginPath();
  ink.ellipse(x + h * 0.07, y - h * 0.33, h * 0.11, h * 0.047, -0.55, 0, Math.PI * 2);
  ink.fill();
}

function manufacturerBadge() {
  const badge = decalMesh(0.84, 0.158, 640, (ink, w, h) => {
    drawPear(ink, h * 0.36, h * 0.53, h);
    ink.fillStyle = '#4e4a45';
    ink.font = `${Math.round(h * 0.52)}px Georgia, serif`;
    ink.textBaseline = 'middle';
    ink.fillText('Pear Classic', h * 0.77, h * 0.59);
  }, 0.09);
  badge.position.x = -0.61;
  badge.position.z = 0.57;
  return badge;
}

function powerButton(E) {
  const button = E.mesh(k => k.rbox(0.128, 0.103, 0.041, 0, 0, 0, 0x262729, { r: 0.015 }), 0x262729);
  const mark = decalMesh(0.071, 0.071, 650, (ink, w, h) => {
    ink.strokeStyle = '#eee2c6';
    ink.lineWidth = w * 0.09;
    ink.lineCap = 'round';
    ink.beginPath();
    ink.arc(w / 2, h * 0.55, w * 0.28, -Math.PI * 0.29, Math.PI * 1.29);
    ink.moveTo(w / 2, h * 0.13);
    ink.lineTo(w / 2, h * 0.53);
    ink.stroke();
  });
  mark.rotation.x = L;
  mark.position.set(0, 0.052, 0.023);
  button.add(mark);
  return button;
}

function stopBoot(ctx) {
  ctx.bootRun?.audio?.stop();
  ctx.bootRun = null;
}

async function boot(ctx, E) {
  stopBoot(ctx);
  const run = { audio: sfx.computerBootAudio() };
  ctx.bootRun = run;
  ctx.powerLed.material.color.setHex(0xa8ffb5);
  pearBootLogo ??= decalTexture(24, 24, (ink, w, h) => drawPear(ink, w / 2, h / 2, h));
  run.audio?.startup();
  let frame = -1, previous = 0;
  await E.tween(bootSeconds, t => {
    if (ctx.bootRun !== run) return;
    const time = t * bootSeconds;
    if (previous < 2.48 && time >= 2.48) run.audio?.floppy();
    if (previous < 3.96 && time >= 3.96) run.audio?.beep();
    if (previous < startupSplash && time >= startupSplash) run.audio?.jingle();
    previous = time;
    const next = Math.floor(time * 18);
    if (frame === next) return;
    frame = next;
    ctx.screen.paint(ink => terminal(ink, time));
  }, ease.lin);
  if (ctx.bootRun === run) stopBoot(ctx);
}

export default {
  id: 'computer',
  name: 'Retro Desktop Computer',
  memory: { name: 'Retro Desktop Computer', note: 'The floppy drive whirred before our very first game.' },
  view: { az: 0, pol: 0.88, polPortrait: 0.8 },
  celebrationView: bootCameraAngle,
  benchScale: 0.76,
  shortAccent: true,
  portraitAccentPart: 'monitor',
  stopPreview: stopBoot,
  entryFrame: (E, x) => cpuFrame(null, E, x),
  build(E, fixed) {
    const ctx = assembly(), { main } = ctx.nodes;
    main.add(E.mesh(k => {
      k.rbox(2.57, 0.072, 1.41, 0, 0.038, 0, shadow, { r: 0.034 });
      for (const x of [-1.24, 1.24]) k.rbox(0.084, 0.39, 1.39, x, 0.1, 0, beige, { r: 0.028 });
      k.rbox(2.52, 0.38, 0.074, 0, 0.1, -0.679, beige, { r: 0.024 });
      k.rbox(2.59, 0.16, 0.12, 0, 0.1, 0.67, beige, { r: 0.026 });
      k.rbox(2.59, 0.145, 0.12, 0, 0.34, 0.67, beige, { r: 0.025 });
      k.rbox(1.45, 0.082, 0.12, -0.54, 0.259, 0.67, beige, { r: 0.01 });
      k.rbox(0.72, 0.052, 0.055, 0.6, 0.256, 0.726, black, { r: 0.01 });
      for (let i = 0; i < 8; i++) k.rbox(0.071, 0.026, 0.011, -0.98 + i * 0.125, 0.37, 0.73, shadow, { r: 0.006 });
      for (const x of [-1.0, 1.0]) k.rbox(0.23, 0.038, 1.0, x, 0, 0, black, { r: 0.014 });
      k.rbox(2.28, 0.04, 1.14, 0, 0.12, -0.06, board, { r: 0.014 });
      for (let i = 0; i < 8; i++) k.rbox(0.145, 0.05 + i % 3 * 0.025, 0.17, 0.24 + i % 4 * 0.186, 0.169, -0.42 + Math.floor(i / 4) * 0.29, [black, 0x829097, 0xb89152, 0x884c55][i % 4], { r: 0.011 });
      for (const p of ramAt) k.rbox(1.05, 0.088, 0.095, p.x, 0.161, p.z, 0x665756, { r: 0.018 });
      for (let i = 0; i < 3; i++) k.rbox(0.16, 0.076, 0.022, -0.96 + 0.31 * i, 0.15, 0.738, cableColors[i], { r: 0.009 });
    }, 0x706450));
    const cover = part(ctx, 'cover', E.mesh(k => {
      k.rbox(2.59, 0.088, 1.45, 0, 0, 0, beige, { r: 0.036 });
      for (let i = 0; i < 10; i++) k.rbox(0.056, 0.006, 0.37, 0.37 + i * 0.074, 0.087, -0.43, shadow, { r: 0.002 });
    }, 0x81735c, true), top);
    cover.add(manufacturerBadge());
    part(ctx, 'power', powerButton(E), V(1.11, 0.19, 0.751));
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.023, 12, 8), new THREE.MeshBasicMaterial({ color: 0x334638 }));
    led.position.set(0.96, 0.246, 0.754);
    main.add(led);
    ctx.powerLed = led;
    screws(E, ctx, [[-1.16, 0.57, -0.58], [1.16, 0.57, -0.58], [-1.16, 0.57, 0.59], [1.16, 0.57, 0.59]], { seatColor: shadow, surfaceOffset: 0.009 });
    socket(ctx, 'coverSlot', top, 'cover');
    ramAt.forEach((p, i) => {
      part(ctx, (fixed ? 'ram' : 'oldRam') + i, memory(E, !fixed), p);
      socket(ctx, 'ramSlot' + i, p, 'ram');
    });
    const monitor = part(ctx, 'monitor', E.mesh(k => {
      k.rbox(0.81, 0.109, 0.62, 0, 0, -0.09, shadow, { r: 0.047 });
      k.rbox(1.98, 1.37, 0.67, 0, 0.09, -0.1, beige, { r: 0.118 });
      k.rbox(1.79, 1.18, 0.116, 0, 0.185, 0.218, shadow, { r: 0.055 });
      k.rbox(1.66, 1.05, 0.080, 0, 0.25, 0.262, black, { r: 0.039 });
      k.rbox(0.11, 0.091, 0.04, exitAt[0].x, exitAt[0].y - 0.045, exitAt[0].z, shadow, { r: 0.014 });
      k.sph(0.018, 0.76, 0.19, 0.285, 0x84a475, { seg: 10 });
    }, 0x88745b), V(0, 0.578, -0.29));
    ctx.screen = screen(1.53, 0.93);
    ctx.screen.mesh.position.set(0, 0.78, 0.305);
    monitor.add(ctx.screen.mesh);
    const keyboard = part(ctx, 'keyboard', E.mesh(k => {
      k.rbox(2.28, 0.11, 0.82, 0, 0, 0, beige, { r: 0.046 });
      for (let r = 0; r < 4; r++) for (let c = 0; c < 10; c++) {
        if ((r === 3 && c >= 3 && c <= 6) || (r === 2 && c >= 8)) continue;
        const p = keyAt(c, r);
        const replacement = missing.findIndex(([x, y]) => x === c && y === r);
        if (!fixed && replacement >= 0) {
          k.rbox(0.169, 0.009, 0.151, p.x, 0.111, p.z, 0x36322b, { r: 0.004 });
          k.box(0.042, 0.006, 0.038, p.x, 0.12, p.z, 0x807768);
          continue;
        }
        const color = replacement >= 0 ? keyColors[replacement] : r === 0 ? shadow : cream;
        k.rbox(0.17, 0.064, 0.153, p.x, p.y, p.z, color, { r: 0.015 });
      }
      const space = keyAt(3, 3).lerp(keyAt(6, 3), 0.5);
      k.rbox(0.75, 0.064, 0.153, space.x, space.y, space.z, cream, { r: 0.015 });
      const enter = keyAt(8, 2).lerp(keyAt(9, 2), 0.5);
      k.rbox(0.364, 0.064, 0.153, enter.x, enter.y, enter.z, cream, { r: 0.015 });
    }, 0x8c785c), V(-0.26, 0, 1.45));
    const mouse = part(ctx, 'mouse', E.mesh(k => {
      k.rbox(0.43, 0.17, 0.62, 0, 0, 0, shadow, { r: 0.08 });
      k.rbox(0.10, 0.073, 0.043, exitAt[2].x, 0.049, exitAt[2].z, black, { r: 0.012 });
      for (const x of [-0.102, 0.102]) k.rbox(0.198, 0.055, 0.23, x, 0.157, -0.125, cream, { r: 0.023 });
    }, 0x7c6b52), V(1.23, 0, 1.5));
    missing.forEach(([c, r], i) => socket(ctx, 'keySlot' + i, keyAt(c, r), 'key' + i, Q(), keyboard));
    solderPoints(ctx, E, joints, fixed);
    for (const [i, name] of cableNames.entries()) {
      const at = portAt(i);
      socket(ctx, name + 'Slot', at.clone().add(V(0, 0, -0.09)), name);
      circuitIndicator(ctx, E, name, [at.x + 0.21, 0.19, -0.78], fixed, i === 0);
    }
    socket(ctx, 'diskSlot', V(diskAt.x, diskAt.y, 0.47), 'disk');
    ctx.slots.diskSlot.entry = V(diskAt.x, diskAt.y, 0.95);
    const peripherals = [monitor, keyboard, mouse];
    if (fixed) {
      cableNames.forEach((name, i) => {
        const at = ctx.slots[name + 'Slot'].pos;
        part(ctx, name, plug(E, i), at);
        const curve = cableRoute(peripherals[i].position.clone().add(exitAt[i]), at.clone().add(plugTail), i, p => p);
        main.add(E.mesh(k => k.tube(curve.getPoints(20), 0.024, cableColors[i], { n: 28, rad: 7 }), 0x59554d, false, 'rubber'));
      });
    }
    ctx.dispose = () => {
      stopBoot(ctx);
      led.material.dispose();
      ctx.endConnectionReveal?.();
      ctx.cables?.forEach(cable => cable.remove());
    };
    return ctx;
  },
  arrangePlay(ctx) {
    ctx.stage = 'open';
    devices.forEach((name, i) => {
      const o = ctx.nodes[name];
      // The peripherals need mat coordinates while the CPU slides independently.
      ctx.root.attach(o);
      o.userData.deskPosition = o.position.clone();
      o.position.x = (i === 2 ? 1 : -1) * (5 + i);
      o.visible = false;
    });
  },
  tools(E, ctx) {
    const a = memory(E), b = memory(E);
    a.userData.kind = b.userData.kind = 'ram';
    const parts = { iron: solderingIron(E), ram0: a, ram1: b, key0: key(E, 0), key1: key(E, 1), key2: key(E, 2), disk: floppy(E) };
    cableNames.forEach((name, i) => { parts[name] = plug(E, i); });
    repairTools(ctx, E, parts, repairKit);
    for (const name of [...Object.keys(parts).filter(name => name !== 'iron'), 'tray']) {
      ctx.loose.delete(name);
      ctx.nodes[name].visible = false;
    }
    return ['driver', 'dish', 'iron'];
  },
  layout(portrait, ctx) { return stageLayout(portrait, ctx?.stage); },
  steps: [
    ...[
      ...panel.open,
      { ...discard('oldRam0', [-0.025, 0.07, -0.19], [-L, 0, 0]), items: ['oldRam0', 'oldRam1'],
        at: { oldRam0: [-0.025, 0.07, -0.19], oldRam1: [0.025, 0.07, 0.21] }, atRot: { oldRam0: [-L, 0, 0], oldRam1: [-L, 0, 0] },
        focus: ramFrame, async before(ctx, E, runner) {
          await changeStage(ctx, E, runner, 'ram');
        } },
      { ...fit('ram0'), items: ['ram0', 'ram1'], slots: ['ramSlot0', 'ramSlot1'], focus: ramFrame },
      { ...solder(3), deckTilt: 0.43, deckLift: 0.39, heldRotation: [0, 0, -0.24], focus: ['main', 'cover', 'iron'],
        async before(ctx, E, runner) {
          await changeStage(ctx, E, runner, 'solder', ['tray']);
          if (!runner.dead) runner.refocus();
        } },
      ...panel.close,
    ].map(step => ({ ...step, focus: step.focus === ramFrame ? ramFrame : cpuFrame, zoom: { persp: true, margin: 1.1 }, dim: false })),
    { t: 'auto', focus: keyboardFrame, zoom: { persp: true }, dim: false, async run(ctx, E, runner) {
      sfx.slide();
      const cpuPark = V(0, 0, -1.65);
      const { keyboard } = ctx.nodes;
      keyboard.position.set(5.2, 0, 0);
      keyboard.visible = true;
      await Promise.all([
        E.move(ctx.nodes.main, { pos: cpuPark, dur: 0.42, ez: ease.inOut }),
        E.move(keyboard, { pos: keyboardRepairAt, dur: 0.45, ez: ease.out }),
      ]);
      if (runner.dead) return;
      await changeStage(ctx, E, runner, 'keys');
    } },
    { ...fit('key0'), items: ['key0', 'key1', 'key2'], slots: ['keySlot0', 'keySlot1', 'keySlot2'], focus: keyboardFrame, zoom: { persp: true }, dim: false, hintNow: true },
    { t: 'auto', focus: hookupFrame, zoom: rearView, dim: false, async run(ctx, E, runner) {
      sfx.slide();
      ctx.nodes.main.visible = true;
      const { monitor, keyboard, mouse } = ctx.nodes;
      mouse.position.set(5.2, 0, 1.5);
      monitor.position.set(-5.2, 0.578, -0.29);
      monitor.visible = mouse.visible = true;
      await Promise.all([
        E.move(ctx.nodes.main, { pos: V(), dur: 0.48, ez: ease.out }),
        E.move(monitor, { pos: monitor.userData.deskPosition, dur: 0.48, arc: 0.08, ez: ease.out }),
        E.move(keyboard, { pos: keyboard.userData.deskPosition, dur: 0.42, ez: ease.inOut }),
        E.move(mouse, { pos: mouse.userData.deskPosition, dur: 0.43, ez: ease.out }),
      ]);
      if (runner.dead) return;
      await changeStage(ctx, E, runner, 'cables', ['driver', 'dish', 'iron']);
      if (runner.dead) return;
      ctx.cables = cableNames.map((name, i) => E.wire(cableColors[i],
        () => ctx.nodes[devices[i]].localToWorld(exitAt[i].clone()),
        () => ctx.nodes[name].localToWorld(plugTail.clone()), {
          r: 0.024,
          route: (a, b) => cableRoute(a, b, i, p => ctx.nodes.main.localToWorld(p)),
        }));
      await revealConnections(ctx, E);
    } },
    { ...circuit(cableNames), focus: connectorFrame, zoom: rearView, dim: false },
    { ...fit('disk', 'diskSlot', { onSnap: () => sfx.cassetteLoad() }), focus: bootFrame, zoom: bootView, dim: false,
      before: (ctx, E, runner) => changeStage(ctx, E, runner, 'boot') },
    { t: 'tap', item: 'power', pressAxis: 'z', depth: 0.012, focus: bootFrame, zoom: bootView, cameraView: bootCameraAngle, dim: false, async run(ctx, E) {
      await boot(ctx, E);
      for (const name of devices) ctx.nodes.main.attach(ctx.nodes[name]);
    } },
  ],
  tapHome(ctx, E, fixed) { return hop(ctx, E, fixed, () => { boot(ctx, E); }); },
};
