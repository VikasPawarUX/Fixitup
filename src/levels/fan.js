import { THREE } from '../kit.js';
import { V, ease } from '../engine.js';
import { decalMesh } from '../materials.js';
import { sfx } from '../sfx.js';
import { Q, L, FONT, hop, loosen } from './parts.js';
import { assembly, part, socket, screws, repairTools, workLayout, panelSteps, dusty, wipe, discard, fit } from './workbench-parts.js';

const mint = 0x80b6a0, trim = 0x477c70, cream = 0xf1d8a3, steel = 0xaab5bc;
const capAt = V(0, 1.63, 0.357);
const hub = V(0, 1.63, 0.28), cage = V(0, 1.63, 0.51);
const fasteners = ['screw0', 'screw1', 'screw2'];
const panel = panelSteps(fasteners, { rx: -L, y: 0.048, x: -2.3, z: 0.9, portraitZ: 1.6 });
const capRest = (ctx, E) => ctx.lay(E.portrait ? -0.96 : -2.12, 0.022, E.portrait ? 2.62 : 2.0);

// Full workspace framing for the arrival shot and desktop repair.
function fanFrame(ctx, E, entryX) {
  // Fit both sides at every depth. A diagonal alone misses the near-side tools in perspective.
  const corners = E.portrait
    ? [-1.92, 1.92].flatMap(x => [
      [x, -0.02, -0.65], [x, -0.02, 4.95], [x, 2.65, 0.72], [x, 0.29, 4.95],
    ])
    : [-1, 1].flatMap(side => [
      [side * 3.6, -0.02, -1.86], [side * 3.6, 0, 2.15],
      [side * 3.6, 0.22, 2.15], [side * 1.08, 2.65, 0.72],
    ]);
  return corners.map(at => entryX == null
    ? ctx.root.localToWorld(V(...at))
    : V(...at).add(V(entryX, 0, 0)));
}

const repairView = { persp: true, margin: 1.1 };
function fanDetail(ctx, E, step) {
  if (!E.portrait && !E.mobile) return fanFrame(ctx, E);
  const world = (...p) => ctx.root.localToWorld(V(...p));
  if (step.item === 'speed') return [
    world(-0.93, 0, -0.24), world(0.93, 0, 0.87),
    world(-0.87, 1.48, 0.44), world(0.87, 1.48, 0.44),
  ];
  if (step.t === 'turn' && step.item === 'cap') return [
    world(-0.83, 1.02, 0.22), world(0.83, 2.39, 0.62),
    world(-0.83, 2.39, 0.22), world(0.83, 1.02, 0.62),
  ];
  if (step.t === 'move' && step.open) {
    const { parent, pos } = step.to(ctx, E);
    // Include the full grille at its landing spot, not just its current position.
    const landing = [-0.92, 0.92].flatMap(x => [-0.92, 0.92].map(z =>
      parent.localToWorld(pos.clone().add(V(x, 0.16, z)))));
    return ['main', ...landing];
  }
  if (step.t === 'auto') return ['main', 'paper',
    world(1.75, 0.32, 2.25), world(0.4, 0.32, 1.52)];
  // The perspective fit uses the active parts' outlines and the viewport's usable width and height.
  return typeof step.focus === 'function' ? step.focus(ctx, E) : step.focus ?? ['main'];
}

function fanScrewShot(ctx) {
  // Fixed bounds cover every screw and the dish without tracking screws as they land.
  return [-1.48, 1.48].flatMap(x => [
    V(x, 0, -0.64), V(x, 0.21, 4.65), V(x, 2.78, 1.65),
    V(x, 0.36, 1.76),
  ]).map(point => ctx.root.localToWorld(point));
}

function rotor(E, broken) {
  return E.mesh(k => {
    for (let i = 0; i < (broken ? 3 : 4); i++) {
      const a = i * L;
      const tip = broken && !i ? 0.48 : 0.737;
      const points = [[0.1, -0.09], [0.28, -0.163], [0.49, -0.175], [tip - 0.05, -0.102],
        [tip, -0.024], [tip - 0.006, 0.066], [tip - 0.095, 0.15],
        [0.45, 0.194], [0.28, 0.16], [0.12, 0.07]];
      k.prism(points.map(([x, y]) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]),
        0.045, 0, 0, 0, broken ? 0xb98150 : 0xe5ad6e, { bevel: 0.022 });
    }
    k.rcyl(0.16, 0.13, 0, 0, -0.06, cream, { rx: L, seg: 24 });
    // The cap covers this spindle when fitted. Its thread travels with the blades.
    k.rcyl(0.071, 0.014, 0, 0, 0.067, 0x899497, { rx: L, seg: 18 });
    k.rcyl(0.046, 0.079, 0, 0, 0.076, 0x7d878a, { rx: L, seg: 16 });
    const thread = new THREE.CatmullRomCurve3(Array.from({ length: 25 }, (_, i) => {
      const t = i / 24, angle = t * 6 * Math.PI;
      return V(Math.cos(angle) * 0.048, Math.sin(angle) * 0.048, 0.083 + t * 0.061);
    }));
    k.add(new THREE.TubeGeometry(thread, 32, 0.008, 5, false), 0xcbd0c9, new THREE.Matrix4());
  }, 0x895d3c);
}

function grille(E) {
  return E.mesh(k => {
    for (const r of [0.17, 0.34, 0.52, 0.7, 0.86]) k.ring(r, r === 0.86 ? 0.026 : 0.009, 0, 0, (0.86 - r) * 0.14, steel, { seg: 40 });
    for (let i = 0; i < 24; i++) {
      const a = i * Math.PI / 12, x = Math.cos(a), y = Math.sin(a);
      k.beam([x * 0.09, y * 0.09, 0.11], [x * 0.86, y * 0.86, 0], 0.013, steel);
    }
    for (const [x, y] of [[-0.83, 0], [0, 0.82], [0.83, 0]]) {
      k.rcyl(0.077, 0.05, x, y, -0.02, steel, { rx: L, seg: 18 });
    }
    k.ring(0.835, 0.009, 0, 0, -0.013, 0xc0c4bd);
    k.rcyl(0.124, 0.042, 0, 0, 0.11, trim, { rx: L, seg: 22 });
    k.ring(0.087, 0.008, 0, 0, 0.151, 0xc5c2a9);
  }, 0x4f5d5d, true, 'metal');
}

export default {
  id: 'fan',
  name: 'Retro Electric Fan',
  memory: { name: 'Retro Electric Fan', note: 'We talked into the fan to hear our voices wobble.' },
  view: { az: 0, pol: 0.94, polPortrait: 0.87, persp: true },
  benchScale: 0.69,
  entryFrame: (E, x) => fanFrame(null, E, x),
  accentAt: [0.85, 2.22, 0.42],
  build(E, fixed) {
    const ctx = assembly(), { nodes } = ctx;
    nodes.main.add(E.mesh(k => {
      k.rbox(1.62, 0.07, 1.14, 0, 0, 0, trim, { r: 0.035 });
      k.rbox(1.68, 0.16, 1.19, 0, 0.06, 0, mint, { r: 0.077 });
      k.rcyl(0.145, 0.052, 0, 0.205, -0.17, 0xa5ad9e, { seg: 22 });
      k.cyl(0.11, 0.19, 0.94, 0, 0.18, -0.17, mint);
      k.lathe([[0, 0], [0.21, 0], [0.31, 0.06], [0.362, 0.16], [0.37, 0.34], [0.35, 0.46], [0.30, 0.54], [0, 0.54]],
        0, 1.63, -0.505, mint, { rx: L, seg: 30 });
      k.ring(0.361, 0.013, 0, 1.63, -0.32, 0x92a693);
      k.ring(0.336, 0.01, 0, 1.63, -0.065, 0xc3c5aa);
      for (const x of [-0.61, 0.61]) k.rbox(0.22, 0.04, 0.75, x, -0.012, 0, 0x393e39, { r: 0.015 });
      k.rbox(0.59, 0.014, 0.21, -0.44, 0.221, 0.19, 0x2e5c53, { r: 0.006 });
      k.cyl(0.084, 0.084, 0.21, 0, 1.63, 0.08, steel, { rx: L });
      for (let i = -3; i <= 3; i++) k.rbox(0.026, 0.16, 0.025, i * 0.064, 1.57, -0.52, trim, { r: 0.009 });
      for (let i = 0; i < 4; i++) k.sph(0.023, (i - 1.5) * 0.09, 0.232, 0.14, cream);
      k.ring(0.87, 0.02, 0, 1.63, 0.15, steel);
      for (const [x, y] of [[-0.83, 1.63], [0.83, 1.63], [0, 2.45]]) k.rbox(0.16, 0.11, 0.38, x, y - 0.055, 0.16, trim, { r: 0.025 });
    }, 0x365c50));
    part(ctx, 'motorFace', E.mesh(k => {
      k.rcyl(0.29, 0.05, 0, 0, 0, trim, { rx: L, seg: 32 });
    }, 0x365c50), V(0, 1.63, 0.035));
    const brand = decalMesh(0.57, 0.19, 215, (x, w, h) => {
      x.fillStyle = '#e3ceaa'; x.font = FONT(h * 0.56); x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText('AIRWA', w / 2, h * 0.34);
      x.font = FONT(h * 0.28);
      x.fillText('Since 1987.', w / 2, h * 0.77);
    }, 0.237);
    brand.position.x = -0.44; brand.position.z = 0.19;
    nodes.main.add(brand);
    const cap = part(ctx, 'cap', E.mesh(k => {
      k.rcyl(0.097, 0.079, 0, 0, 0, cream, { rx: L, seg: 16, top: 0.078 });
      k.ring(0.066, 0.008, 0, 0, 0.077, steel);
    }, 0x927553, true), capAt);
    cap.userData.spinner = true;
    socket(ctx, 'capSlot', capAt.clone().add(V(0, 0, 0.035)), 'cap');
    const blade = part(ctx, fixed ? 'blades' : 'oldBlades', rotor(E, !fixed), hub);
    blade.userData.spinner = true;
    part(ctx, 'cover', grille(E), cage);
    part(ctx, 'speed', E.mesh(k => {
      k.rcyl(0.18, 0.105, 0, 0, 0, cream);
      k.rbox(0.045, 0.012, 0.13, 0, 0.105, 0.035, trim, { r: 0.005 });
    }, 0x7e6746), V(0, 0.22, 0.35));
    screws(E, ctx, [[-0.83, 1.63, 0.54], [0, 2.45, 0.54], [0.83, 1.63, 0.54]], { upright: 1, seatColor: 0x748283 });
    socket(ctx, 'coverSlot', cage, 'cover');
    socket(ctx, 'bladesSlot', hub, 'blades');
    if (!fixed) dusty(ctx, [[-0.145, 1.56, 0.093, 0.34], [0.13, 1.71, 0.094, 0.35]], 0);
    ctx.speed = 0;
    ctx.update = dt => {
      if (ctx.speed && nodes.blades) {
        nodes.blades.rotation.z -= dt * ctx.speed;
        cap.rotation.z -= dt * ctx.speed;
      }
    };
    return ctx;
  },
  tools(E, ctx) {
    const names = repairTools(ctx, E, { blades: rotor(E, false) }, { traySize: [1.68, 1.2] });
    ctx.nodes.blades.userData.spinner = true;
    part(ctx, 'paper', E.mesh(k => k.rbox(0.28, 0.012, 0.23, 0, 0, 0, 0xffffde, { r: 0.004 }), 0xb39768), V(0.55, 0.025, 1.29), ctx.root, Q(0, 0.3));
    return names;
  },
  layout(portrait) {
    const layout = workLayout(portrait, [['blades', 0.09, -L]]);
    if (portrait) {
      layout.blades = [-0.63, 0.09, 4.12, 0, -L];
      layout.cloth = [1.27, 0, 1.94];
      layout.tray = [0.93, 0, 3.04];
      layout.driver = [-0.45, 0.085, 3.13, 0, 0, L];
      layout.dish = [0.94, 0, 4.24];
    } else {
      layout.cloth = [1.44, 0, 1.14];
      layout.tray = [2.68, 0, 1.18];
      layout.dish = [2.68, 0, 0.16];
    }
    return layout;
  },
  steps: [
    ...panel.open,
    { t: 'turn', item: 'cap', axis: 'z', dir: -1, sign: 1, turns: 0.26,
      async after(ctx, E) {
        const cap = ctx.nodes.cap;
        ctx.root.attach(cap);
        await E.move(cap, { pos: capRest(ctx, E), quat: Q(-L), dur: 0.36, arc: 0.22, ez: ease.out });
        loosen(ctx, 'cap');
      },
    },
    { ...discard('oldBlades', [0, 0.113, 0.24], [-L, 0, 0]) },
    { ...wipe(2), surface(ctx) {
      const object = ctx.nodes.main, center = object.localToWorld(V(0, 1.63, 0.11));
      const normal = V(0, 0, 1).transformDirection(object.matrixWorld);
      const quat = object.getWorldQuaternion(new THREE.Quaternion()).multiply(Q(L));
      return { center, plane: new THREE.Plane().setFromNormalAndCoplanarPoint(normal, center), quat, highlight: ctx.nodes.motorFace };
    } },
    fit('blades', 'bladesSlot'),
    fit('cap'),
    { t: 'turn', item: 'cap', axis: 'z', dir: 1, turns: 0.26,
      onProgress(t, ctx) { ctx.nodes.cap.position.z = capAt.z + (1 - t) * 0.035; },
      after() { sfx.click(); },
    },
    ...panel.close,
    { t: 'turn', item: 'speed', turns: 0.47, onProgress(t, ctx) { ctx.speed = 2 + t * 17; } },
    { t: 'auto', async run(ctx, E) {
      sfx.fanWind(2.2);
      const paper = ctx.nodes.paper, p = paper.position.clone();
      await E.tween(1.65, t => {
        ctx.speed = 19 + t * 23;
        paper.position.set(p.x + t * 1.05, p.y + Math.sin(t * Math.PI) * 0.27, p.z + t * 0.72);
        paper.rotation.set(Math.sin(t * 15) * t * 0.6, 0.3 + t * 1.6, t * 0.48);
      }, ease.inOut);
    } },
  ].map(step => ({
    ...step,
    focus: (ctx, E) => fanDetail(ctx, E, step),
    zoom: repairView,
    dim: false,
    ...(step.t === 'tool' && {
      seatedFocus: fanScrewShot, seatedZoom: repairView, portraitSeated: true, holdSeatedOnPortrait: true,
    }),
  })),
  tapHome(ctx, E, fixed) {
    return hop(ctx, E, fixed, () => { sfx.fanWind(2.2); E.tween(2.2, t => { ctx.speed = 36 * Math.sin(Math.PI * t); }); });
  },
};
