import { THREE } from '../kit.js';
import { V, ease } from '../engine.js';
import { decalTexture } from '../materials.js';
import { sfx } from '../sfx.js';
import { Q, L, hop, clearTools } from './parts.js';
import { envelope } from './letter.js';
import { assembly, part, socket, repairTools, workLayout, panelSteps, dusty, wipe, discard, fit, frameCover } from './workbench-parts.js';

const mint = 0x70afa7, dark = 0x416f6a, cream = 0xece0be, steel = 0xb7bfc3, rubber = 0x393840;
const kit = { fasteners: false, traySize: [2.42, 1.12] };
const panel = panelSteps([], { portraitX: 0, portraitZ: -2.04, x: -2.65, z: 1.12 });
const ribbonAt = V(0, 0.62, -0.12), coverAt = V(0, 0.665, -0.16);
const feed = V(0, 0.84, -0.56);
const missing = [[2, 1], [5, 2], [8, 1]];
const keyAt = (col, row) => V((col - 4.5) * 0.221 + (row - 1.5) * 0.06, 0.44 - row * 0.067, 0.12 + row * 0.177);

const ribbonView = { persp: true, margin: 1.12 };
function ribbonFrame(ctx, E) {
  const corners = E.portrait
    ? [[-1.44, 0, -2.43], [1.44, 0.26, 3.37]]
    : [[-3.91, 0, -1.95], [4.17, 0.26, 2.08]];
  return [...corners, [-1.53, 1.11, -0.59], [1.38, 1.11, -0.59]]
    .map(at => ctx.root.localToWorld(V(...at)));
}

function key(E) {
  const cap = E.mesh(k => {
    k.rcyl(0.079, 0.045, 0, 0.026, 0, cream, { seg: 14 });
    k.rcyl(0.057, 0.006, 0, 0.068, 0, 0xf4e9cf, { seg: 14 });
    k.box(0.029, 0.005, 0.013, 0.007, 0.073, 0.002, 0x625344);
    k.rcyl(0.022, 0.033, 0, 0, 0, steel, { seg: 8 });
  }, 0x7a6f53);
  cap.userData.kind = 'typeKey';
  return cap;
}

function ribbon(E, old) {
  return E.mesh(k => {
    for (const x of [-0.78, 0.78]) {
      k.rcyl(0.205, 0.037, x, 0.011, 0, rubber, { seg: 24 });
      k.rcyl(0.175, 0.093, x, 0.041, 0, old ? 0x613e44 : 0x8e333d, { seg: 24 });
      k.rcyl(0.207, 0.027, x, 0.134, 0, old ? 0x675c53 : rubber, { seg: 24 });
      if (old) {
        for (const [dx, z, radius] of [[-0.09, -0.065, 0.045], [-0.126, -0.016, 0.031], [0.068, 0.09, 0.048]]) {
          k.cyl(radius, radius * 0.85, 0.004, x + dx, 0.161, z, 0xa17c61, { seg: 7 });
        }
        k.beam([x + 0.19, 0.164, -0.06], [x + 0.113, 0.164, -0.039], 0.020, 0x392e2c);
        k.beam([x + 0.113, 0.164, -0.039], [x + 0.076, 0.164, -0.098], 0.014, 0x392e2c);
      }
      k.rcyl(0.046, 0.018, x, 0.16, 0, steel, { seg: 12 });
    }
    for (const [c, h] of [[old ? 0x734b4b : 0xad3b48, 0.057], [rubber, 0.094]]) {
      k.box(1.4, 0.038, 0.019, 0, h, 0.147, c);
    }
    if (old) {
      // The right reel has a scuffed rim and frayed ribbon at its edge.
      for (const [i, angle] of [0.28, 0.47, 0.68, 0.89, 1.13].entries()) {
        const x = Math.cos(angle), z = Math.sin(angle);
        k.beam([0.78 + x * (0.142 + i * 0.008), 0.164, z * 0.155],
          [0.78 + x * 0.208, 0.158, z * 0.208], 0.016, 0x95786a);
        k.beam([0.78 + x * 0.163, 0.107, z * 0.16],
          [0.78 + x * 0.211, 0.088 - i * 0.008, z * 0.203], 0.009, 0x9b5654);
      }
    }
  }, 0x412d38, true, 'rubber');
}

function roller(E, old) {
  return E.mesh(k => {
    k.rcyl(0.102, 1.89, -0.94, 0, 0, old ? 0x68605a : rubber, { rz: -L, seg: 24 });
    k.rcyl(0.043, 2.1, -1.05, 0, 0, steel, { rz: -L, seg: 12 });
    for (const s of [-1, 1]) k.rcyl(0.117, 0.1, s * 1.03, 0, 0, dark, { rz: -L, seg: 20 });
    if (old) k.beam([-0.28, 0.1, 0], [0.11, 0.07, 0.077], 0.028, 0x9d7a61);
  }, 0x45454c, true, 'rubber');
}

const sheetWidth = 1.81, foldHeight = 0.53, sheetHeight = foldHeight * 3;

// A single continuous surface leaves no seams before the two folds are made.
function paper() {
  const texture = decalTexture(256, 264, ink => {
    ink.fillStyle = '#f2e5c7';
    ink.fillRect(0, 0, 256, 264);
  });
  const ink = texture.image.getContext('2d');
  const geometry = new THREE.BufferGeometry();
  const pos = new THREE.BufferAttribute(new Float32Array(36), 3);
  const uv = new THREE.BufferAttribute(new Float32Array(24), 2);
  geometry.setAttribute('position', pos);
  geometry.setAttribute('uv', uv);
  geometry.setIndex([0, 2, 1, 2, 3, 1, 4, 6, 5, 6, 7, 5, 8, 10, 9, 10, 11, 9]);
  const sheet = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ map: texture, roughness: 0.92 }));
  const back = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
    color: 0xf2e5c7, roughness: 0.92, side: THREE.BackSide,
  }));
  sheet.add(back);
  sheet.castShadow = true;
  sheet.userData.solid = true;

  const edge = (i, y, z) => {
    pos.setXYZ(i, -sheetWidth / 2, y, z);
    pos.setXYZ(i + 1, sheetWidth / 2, y, z);
  };
  const refresh = () => {
    pos.needsUpdate = true;
    geometry.computeVertexNormals();
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
  };
  sheet.userData.expose = length => {
    for (let band = 0; band < 3; band++) {
      const i = band * 4;
      edge(i, length * (band + 1) / 3, 0);
      edge(i + 2, length * band / 3, 0);
      const crop = 1 - length / sheetHeight;
      const high = crop + (1 - crop) * (band + 1) / 3;
      const low = crop + (1 - crop) * band / 3;
      uv.setXY(i, 0, high); uv.setXY(i + 1, 1, high);
      uv.setXY(i + 2, 0, low); uv.setXY(i + 3, 1, low);
    }
    uv.needsUpdate = true;
    refresh();
  };
  sheet.userData.expose(sheetHeight);
  sheet.userData.fold = t => {
    const top = ease.inOut(Math.min(1, t * 2.1));
    const bottom = ease.inOut(Math.max(0, (t - 0.48) / 0.52));
    const upper = Math.PI * top, lower = Math.PI * bottom;
    // Close both folds toward the ink. Offset the layers slightly as they stack.
    edge(8, 2 * foldHeight + foldHeight * Math.cos(upper), 0.009 * top + foldHeight * Math.sin(upper));
    edge(10, 2 * foldHeight, 0.009 * top);
    edge(0, foldHeight, 0.022 * bottom);
    edge(2, foldHeight - foldHeight * Math.cos(lower), 0.022 * bottom + foldHeight * Math.sin(lower));
    refresh();
  };
  sheet.userData.dispose = () => {
    texture.dispose();
    sheet.material.dispose();
    back.material.dispose();
  };
  sheet.userData.type = (row, column) => {
    const x = 24 + column * 12, y = 35 + row * 25;
    const loop = (row * 5 + column * 3) % 7;
    ink.strokeStyle = '#695347';
    ink.lineWidth = 1.6;
    ink.lineCap = 'round';
    if ((column + row * 2) % 6 !== 4) {
      ink.beginPath();
      ink.moveTo(x, y + 1);
      ink.bezierCurveTo(x + 4, y, x + 6, y - 6 - loop, x + 7, y - 5);
      ink.bezierCurveTo(x + 8, y - 3, x + 3, y + 3, x + 6, y + 3);
      ink.quadraticCurveTo(x + 9, y + 3, x + 12, y + 1);
      ink.stroke();
    }
    texture.needsUpdate = true;
  };
  return sheet;
}

async function type(ctx, E, cycles, sheet, cancelled) {
  const { carriage, roller } = ctx.nodes;
  const x = carriage.position.x;
  const keys = ctx.workingKeys;
  for (let row = 0; row < cycles; row++) {
    for (let column = 0; column < 13; column++) {
      if (cancelled?.()) return;
      const k = keys[(column * 7 + row * 11) % keys.length], y = k.position.y;
      const from = carriage.position.x, to = x - column * 0.036;
      sfx.typing();
      await E.tween(0.105, t => {
        const strike = Math.sin(t * Math.PI);
        k.position.y = y - 0.042 * strike;
        carriage.position.x = from + (to - from) * t;

      }, ease.lin);
      if (cancelled?.()) return;
      sheet?.userData.type(row, column);
    }
    sfx.carriageReturn();
    const from = carriage.position.x, roll = roller.rotation.x;
    await E.tween(0.33, t => {
      carriage.position.x = from + (x - from) * t;
      roller.rotation.x = roll + t * 0.6;
      sheet?.userData.expose(0.46 + (row + t) * 0.125);
    }, ease.out);
  }
}

const finaleView = { persp: true, margin: 1.13 };
const envelopeSpot = (ctx, E) => ctx.lay(E.portrait ? 0 : 2.42, 0, E.portrait ? 2.22 : 1.24);
function finaleFrame(ctx, E) {
  const at = envelopeSpot(ctx, E);
  const back = E.portrait ? -0.92 : -0.67;
  return [
    V(-1.48, 0, back - 0.91), V(1.4, 0, 0.98),
    V(-1.49, 1.88, back - 0.66), V(1.42, 1.88, -0.65),
    at.clone().add(V(-1.12, 0.62, -1.37)), at.clone().add(V(1.12, 0, 0.69)),
  ].map(at => ctx.root.localToWorld(at));
}

async function finishLetter(ctx, E, runner) {
  const { paper: sheet, carriage } = ctx.nodes;
  clearTools(ctx, E, ['tray', 'cloth']);
  await type(ctx, E, 3, sheet, () => runner.dead);
  if (runner.dead) return;

  const env = envelope(E, false, { labelled: false });
  const at = envelopeSpot(ctx, E);
  env.position.copy(at);
  env.scale.setScalar(0.02);
  const [body, face, seal] = env.children;
  body.visible = face.visible = seal.visible = false;
  const hingeZ = -0.635, hingeY = 0.03;
  const flapOpen = -Math.PI, flapClosed = -0.066;
  const insertionY = 0.047;
  const pocket = E.mesh(k => {
    k.rbox(2.18, 0.015, 1.29, 0, 0.016, 0, 0xe4d2ac, { r: 0.007 });
    k.rbox(2.18, 0.019, 1.10, 0, 0.079, 0.096, 0xefe2c4, { r: 0.008 });
  }, 0xb9a682, false, 'rubber');
  const flap = new THREE.Group();
  flap.add(E.mesh(k => k.prism([[-1.09, 0], [1.09, 0], [0, 0.73]], 0.011, 0, 0, 0, 0xeadab7, { rx: L }),
    0xa8926e, false, 'rubber'));
  flap.position.set(0, hingeY, hingeZ);
  flap.rotation.x = flapOpen;
  env.add(pocket, flap);
  ctx.root.add(env);
  ctx.postEnvelope = env;

  // Park the machine behind the packing area while the sheet is still on its roller.
  const machine = ctx.nodes.main;
  const machinePark = machine.position.clone().add(ctx.lay(0, 0, E.portrait ? -0.92 : -0.67));
  await E.move(machine, { pos: machinePark, dur: 0.42, ez: ease.inOut });
  if (runner.dead) return;
  ctx.root.attach(sheet);
  const start = sheet.position.clone();
  const staging = at.clone().add(V(0, 0.48, -0.24));
  sfx.rustle();
  const rotation = sheet.quaternion.clone();
  await E.tween(0.65, t => {
    env.scale.setScalar(0.02 + 0.98 * t);
    sheet.position.lerpVectors(start, staging, t).y += Math.sin(t * Math.PI) * 0.30;
    sheet.quaternion.slerpQuaternions(rotation, Q(-L), t);
    sheet.userData.expose(0.835 + t * (sheetHeight - 0.835));
  }, ease.inOut);
  if (runner.dead) return;
  await E.tween(0.58, t => sheet.userData.fold(t), ease.lin);
  if (runner.dead) return;
  sfx.rustle();
  // The folded sheet extends from -1.06 to -0.53 along Z at this rotation.
  // Lower it with the leading edge just outside the hinge, then slide it under the pocket face.
  const mouth = at.clone().add(V(0, insertionY, -0.16));
  await E.move(sheet, { pos: mouth, dur: 0.35 });
  if (runner.dead) return;
  sfx.paperSlide();
  await E.move(sheet, { pos: at.clone().add(V(0, insertionY, 0.82)), dur: 0.62, ez: ease.inOut });
  if (runner.dead) return;
  sheet.visible = false; // Both edges are now fully under the pocket face.
  await E.tween(0.43, t => { flap.rotation.x = flapOpen + (flapClosed - flapOpen) * t; }, ease.inOut);
  if (runner.dead) return;
  env.remove(flap, pocket);
  flap.children[0].geometry.dispose();
  pocket.geometry.dispose();
  body.visible = face.visible = true;
  seal.visible = true;
  sfx.press();
  await E.tween(0.25, t => { seal.scale.setScalar(Math.max(0.01, ease.back(t))); }, ease.lin);
  carriage.userData.spinner = false;
}

export default {
  id: 'typewriter',
  deliversLetter: true,
  name: 'Mechanical Typewriter',
  memory: { name: 'Mechanical Typewriter', note: 'You could hear a letter being written from the next room.' },
  view: { az: 0, pol: 0.74, polPortrait: 0.64 },
  benchScale: 0.8,
  build(E, fixed) {
    const ctx = assembly(), { main } = ctx.nodes;
    main.add(E.mesh(k => {
      k.rbox(2.68, 0.16, 1.77, 0, 0.03, 0.04, dark, { r: 0.065 });
      k.rbox(2.64, 0.095, 1.78, 0, 0.14, 0.04, mint, { r: 0.047 });
      k.prism([[-0.015, 0.221], [-0.015, 0.463], [0.76, 0.224], [0.76, 0.207]],
        2.44, 0, 0, 0, dark, { ry: -L, bevel: 0.01 });
      k.rbox(2.39, 0.125, 0.17, 0, 0.225, 0.749, mint, { r: 0.042 });
      k.rbox(1.12, 0.043, 0.112, 0, 0.349, 0.754, cream, { r: 0.02 });
      for (const x of [-1.17, 1.17]) k.rbox(0.2, 0.2, 0.99, x, 0.34, -0.22, mint, { r: 0.054 });
      k.rbox(2.46, 0.18, 0.29, 0, 0.39, -0.66, dark, { r: 0.039 });
      for (let i = 0; i < 13; i++) k.beam([(i - 6) * 0.12, 0.44, 0.17], [(i - 6) * 0.055, 0.58, -0.29], 0.021, steel);
      for (const x of [-1.02, 1.02]) k.rbox(0.26, 0.042, 1.25, x, 0, 0.06, rubber, { r: 0.02 });
    }, 0x3c6961));
    part(ctx, 'cover', E.mesh(k => {
      k.rbox(2.45, 0.135, 0.64, 0, 0, 0, mint, { r: 0.055 });
      k.rbox(2.35, 0.105, 0.075, 0, -0.068, 0.279, mint, { r: 0.025 });
      k.rbox(0.37, 0.012, 0.21, 0, 0.134, 0.122, 0xbdd3bf, { r: 0.005 });
      k.rbox(0.48, 0.037, 0.11, 0, 0.012, 0.29, dark, { r: 0.017 });
    }, 0x487c6e, true), coverAt);
    socket(ctx, 'coverSlot', coverAt, 'cover');
    part(ctx, fixed ? 'ribbon' : 'oldRibbon', ribbon(E, !fixed), ribbonAt);
    socket(ctx, 'ribbonSlot', ribbonAt, 'ribbon');
    const carriage = part(ctx, 'carriage', E.mesh(k => {
      k.rbox(2.28, 0.073, 0.26, 0, -0.17, 0, steel, { r: 0.024 });
      for (const x of [-1.035, 1.035]) k.rbox(0.11, 0.22, 0.22, x, -0.153, 0, dark, { r: 0.024 });
      k.beam([-0.98, 0.03, -0.077], [-1.43, 0.22, -0.04], 0.045, steel);
      k.rbox(0.15, 0.05, 0.09, -1.43, 0.19, -0.04, 0xc9cbd0, { r: 0.02 });
      k.beam([-0.85, 0.112, 0.054], [0.85, 0.112, 0.054], 0.022, steel);
    }, 0x5a6871, true, 'metal'), feed);
    part(ctx, fixed ? 'roller' : 'oldRoller', roller(E, !fixed), V(), carriage);
    socket(ctx, 'rollerSlot', V(), 'roller', Q(), carriage);
    socket(ctx, 'paperSlot', V(0, 0.052, 0.082), 'paper', Q(-0.12), carriage);
    ctx.slots.paperSlot.entry = V(0, 0.29, 0.10);
    ctx.workingKeys = [];
    const cap = key(E);
    for (let r = 0; r < 4; r++) for (let c = 0; c < 10; c++) {
      if (!fixed && missing.some(([x, y]) => x === c && y === r)) continue;
      const name = r === 2 && c === 3 ? 'strike' : `key_${r}_${c}`;
      ctx.workingKeys.push(part(ctx, name, cap.clone(false), keyAt(c, r)));
    }
    missing.forEach(([c, r], i) => socket(ctx, 'keySlot' + i, keyAt(c, r), 'typeKey'));
    if (!fixed) dusty(ctx, [[-0.54, 0.448, 0.32, 0.61], [0.16, 0.39, 0.46, 0.57], [0.66, 0.331, 0.59, 0.47]]);
    return ctx;
  },
  tools(E, ctx) {
    const sheet = paper();
    const disposeDust = ctx.dispose;
    ctx.dispose = () => {
      disposeDust?.();
      sheet.userData.dispose();
    };
    const names = repairTools(ctx, E, { ribbon: ribbon(E, false), key0: key(E), key1: key(E), key2: key(E), roller: roller(E, false), paper: sheet }, kit);
    ctx.nodes.cloth.userData.liftExtra = 0.55;
    return names;
  },
  layout(portrait) {
    const layout = workLayout(portrait, [['ribbon'], ['key0'], ['key1'], ['key2'], ['roller', 0.12], ['paper', 0.026, -L]], kit);
    if (portrait) Object.assign(layout, { ribbon: [0, 0, 3.08], key0: [-0.92, 0, 3.62], key1: [-0.61, 0, 3.69], key2: [-0.30, 0, 3.75], roller: [0, 0.124, 2.63], tray: [0, 0, 1.95], cloth: [1.24, 0, 3.65], paper: [0.12, 0.026, 5.53, 0, -L] });
    else Object.assign(layout, { ribbon: [-2.61, 0, -1.68], key0: [1.98, 0, -0.9], key1: [2.35, 0, -0.83], key2: [2.72, 0, -0.76], roller: [2.76, 0.13, 0.26], tray: [2.92, 0, 1.48], cloth: [1.12, 0, 1.62], paper: [-2.55, 0.026, -0.17, 0, -L] });
    return layout;
  },
  steps: frameCover([
    ...panel.open,
    { ...discard('oldRibbon', [0, 0.13, -0.14], [0, 0.24, 0]),
      focus: ribbonFrame, zoom: ribbonView, dim: false },
    fit('ribbon', 'ribbonSlot', { focus: ribbonFrame, zoom: ribbonView, dim: false }),
    { ...wipe(3), surface(ctx) {
      const center = ctx.nodes.main.localToWorld(V(0, 0.92, 0.45));
      return { center, plane: new THREE.Plane().setFromNormalAndCoplanarPoint(V(0, 1, 0), center), quat: Q() };
    } },
    { ...fit('key0'), items: ['key0', 'key1', 'key2'], slots: ['keySlot0', 'keySlot1', 'keySlot2'],
      onSnap: (obj, slot, ctx) => { ctx.workingKeys.push(obj); } },
    discard('oldRoller', [0, 0.16, 0.26], [0, 0, 0]),
    fit('roller'),
    ...panel.close,
    fit('paper', 'paperSlot', { onSnap: obj => { obj.userData.expose(0.28); sfx.rustle(); } }),
    { t: 'turn', item: 'roller', axis: 'x', turns: 0.28, focus: ['main'],
      onProgress(t, ctx) { ctx.nodes.paper.userData.expose(0.28 + t * 0.18); },
    },
    { t: 'tap', item: 'strike', focus: ['main'], run: finishLetter },
  ]).map(step => step.item === 'strike'
    ? { ...step, focus: finaleFrame, zoom: finaleView, dim: false }
    : step),
  returnToShelf(ctx, E) {
    return E.move(ctx.nodes.main, { pos: V(), dur: 0.6, ez: ease.inOut });
  },
  tapHome(ctx, E, fixed) { return hop(ctx, E, fixed, () => { type(ctx, E, 1); }); },
};
