import { V, ease } from '../engine.js';
import { decalMesh } from '../materials.js';
import { sfx } from '../sfx.js';
import { runner as cartoonRunner } from './whiskers.js';
import { solder, solderingIron, solderPoints } from './circuits.js';
import { L, FONT, hop } from './parts.js';
import { assembly, part, socket, screws, repairTools, workLayout, panelSteps, discard, fit, frameCover } from './workbench-parts.js';

const shell = 0x48474e, charcoal = 0x36363c, black = 0x22232b, trim = 0x5b5962, steel = 0xb2ada5;
const lid = V(0, 0.49, 0), loaded = V(-0.43, 0.26, 0.265);
const repairKit = { cleaning: false };
const joints = [[0.38, 0.169, 0.48], [1.05, 0.169, 0.52]];
const panel = panelSteps(['screw0', 'screw1', 'screw2', 'screw3'], { x: 0, z: 1.69, portraitX: 0, portraitZ: 1.69 });

const cassetteView = view => ({ ...view, pol: view.pol + 0.18, speed: 3.2 });

function overviewFrame(E, x) {
  if (!E.portrait) return;
  return [-1.70, 1.70].flatMap(side => [
    V(x + side, 0, -0.88), V(x + side, 1.82, -0.67), V(x + side, 0, 4.83),
  ]);
}

function screwdriverFrame(E, x) {
  if (!E.portrait) return;
  // The driver and screw dish are the only loose tools needed in this shot.
  return [-1.55, 1.55].flatMap(side => [
    V(x + side, 0, -0.80),
    V(x + side, 1.82, -0.67),
    V(x + side, 0, 0.82),
  ]).concat([
    V(x - 1.33, 0.16, 2.72), V(x - 0.12, 0.16, 3.10),
    V(x + 0.35, 0.08, 3.49), V(x + 1.04, 0.08, 4.10),
  ]);
}

function repairFrame(step, ctx, E) {
  if (!E.portrait) return step.focus(ctx, E);
  if (step.t === 'tool') return overviewFrame(E, ctx.root.getWorldPosition(V()).x);
  if (step.t === 'solder') return ['main', 'iron'];
  const at = (x, y, z) => ctx.root.localToWorld(ctx.lay(x, y, z));
  if (step.cameraView === cassetteView) {
    // Keep the same shot after the tape leaves its resting spot.
    return ['main', at(-1.14, 0.17, 4.83), at(0.2, 0.17, 4.83)];
  }
  // Include both ends of the cover and parts transfers in one composition.
  return [-1.55, 1.55].flatMap(x => [
    at(x, 0, -0.82), at(x, 0.72, 0.82), at(x, 0.1, 2.5),
  ]).concat([at(1.4, 0.16, 3.43), at(-1.27, 0.08, 3.91)]);
}

export function cassette(E, worn = false) {
  const c = E.mesh(k => {
    k.rbox(1.26, 0.12, 0.73, 0, 0, 0, worn ? 0x464044 : black, { r: 0.034 });
    k.rbox(1.16, 0.095, 0.13, 0, 0.013, 0.33, charcoal, { r: 0.018 });
    for (const x of [-0.35, 0.35]) {
      k.rcyl(0.143, 0.008, x, 0.122, -0.1, 0x303236, { seg: 24 });
      k.rcyl(0.088, 0.01, x, 0.127, -0.1, 0xd8d4c0, { seg: 16 });
      k.rcyl(0.035, 0.008, x, 0.135, -0.1, black, { seg: 8 });
    }
    if (worn) k.beam([0.42, 0.09, -0.31], [0.56, 0.15, -0.39], 0.03, 0x59382b);
  }, 0x303036, true, 'plastic');
  const label = decalMesh(1.08, 0.25, 640, (ink, w, h) => {
    ink.fillStyle = worn ? '#e8d1a8' : '#f1dfb7';
    ink.fillRect(0, 0, w, h);
    ink.fillStyle = 'rgba(147,105,61,0.12)';
    for (let i = 0; i < 18; i++) {
      const x = (i * 87 + 19) % w, y = (i * 43 + 12) % h;
      ink.fillRect(x, y, (i % 4 + 1) * 2, 2);
    }
    ink.strokeStyle = 'rgba(115,81,51,0.24)';
    ink.lineWidth = 2;
    ink.strokeRect(4, 4, w - 8, h - 8);
    ink.textBaseline = 'middle';
    if (worn) {
      ink.save();
      ink.translate(w * 0.10, h * 0.53);
      ink.rotate(-0.026);
      ink.fillStyle = '#65463a';
      ink.font = `bold ${Math.round(h * 0.46)}px Kalam, cursive`;
      ink.fillText('DO NOT ERASE!', 0, 0, w * 0.8);
      ink.strokeStyle = '#a94c44';
      ink.lineWidth = 4;
      ink.beginPath();
      ink.moveTo(w * 0.025, h * 0.28);
      ink.quadraticCurveTo(w * 0.34, h * 0.34, w * 0.65, h * 0.27);
      ink.stroke();
      ink.restore();
      return;
    }
    ['#c36760', '#dfa263', '#6d9e92'].forEach((shade, i) => {
      ink.fillStyle = shade;
      ink.fillRect(w * 0.04, h * (0.15 + i * 0.044), w * 0.55, h * 0.033);
    });
    ink.fillStyle = '#563b42';
    ink.font = `bold italic ${Math.round(h * 0.25)}px Georgia, serif`;
    ink.fillText('Whiskers & Trouble ’89', w * 0.048, h * 0.62, w * 0.55);
    ink.save();
    ink.translate(w * 0.66, h * 0.65);
    ink.scale(h / 47, h / 47);
    cartoonRunner(ink, 14, 0, 1, false);
    cartoonRunner(ink, 43, 2, 2, true);
    ink.restore();
  }, 0.122);
  label.position.z = 0.178;
  c.add(label);
  return c;
}

function belt(E, worn) {
  const color = worn ? black : 0xd9c481;
  return E.mesh(k => {
    for (const x of [-0.25, 0.25]) k.torus(0.12, 0.023, x, 0.035, 0, worn ? 0x605659 : color,
      { rx: -L, from: x < 0 ? L : -L, arc: worn && x > 0 ? 2.1 : Math.PI });
    for (const z of [-0.12, 0.12]) k.beam([-0.25, 0.035, z], [0.25, 0.035, z], 0.045, color);
  }, 0x232226, true, 'rubber');
}

function drawCounter(ink, width, height, seconds) {
  const minutes = String(Math.floor(seconds / 60)).padStart(2, '0');
  const remainder = String(seconds % 60).padStart(2, '0');
  ink.clearRect(0, 0, width, height);
  ink.fillStyle = '#efbf65';
  ink.font = 'bold 17px monospace';
  ink.textBaseline = 'middle';
  ink.fillText(`▶ ${minutes}:${remainder}`, 16, height / 2);
}

export function deck(E, fixed, includeInternals = true) {
  const ctx = assembly(), { main } = ctx.nodes;
  main.add(E.mesh(k => {
    k.rbox(2.85, 0.075, 1.52, 0, 0.035, 0, black, { r: 0.022 });
    for (const x of [-1.3, 1.3]) k.rbox(0.25, 0.4, 1.52, x, 0.1, 0, charcoal, { r: 0.023 });
    k.rbox(2.8, 0.41, 0.07, 0, 0.08, -0.73, charcoal, { r: 0.018 });
    // Four rails frame the loading mouth and leave an open path into the transport.
    k.rbox(2.84, 0.159, 0.105, 0, 0.095, 0.735, charcoal, { r: 0.017 });
    k.rbox(2.84, 0.09, 0.105, 0, 0.425, 0.735, shell, { r: 0.021 });
    k.rbox(0.34, 0.181, 0.1, -1.25, 0.245, 0.735, charcoal, { r: 0.017 });
    k.rbox(1.15, 0.181, 0.1, 0.82, 0.245, 0.735, charcoal, { r: 0.017 });
    k.rbox(0.72, 0.137, 0.029, 0.83, 0.275, 0.797, black, { r: 0.011 });
    k.box(2.75, 0.014, 0.013, 0, 0.105, 0.791, trim);
    for (const x of [-1.11, 1.11]) k.rbox(0.35, 0.047, 1.08, x, 0, 0, black, { r: 0.015 });
    for (let i = 0; i < 4; i++) k.rbox(0.102, 0.047, 0.04, 0.65 + i * 0.157, 0.145, 0.803, trim, { r: 0.009 });
    for (let i = 0; i < 4; i++) k.box(0.011, 0.024, 0.21, 1.428, 0.21 + i * 0.037, -0.53, black);
  }, 0x2e2f38));
  part(ctx, 'cover', E.mesh(k => {
    k.rbox(2.84, 0.085, 1.54, 0, 0, 0, shell, { r: 0.024 });
    for (let i = 0; i < 10; i++) k.box(0.031, 0.004, 0.19, 0.52 + i * 0.075, 0.085, -0.51, black);
  }, 0x34333b, true), lid);
  // Recess the transport guides so the closed flap hides them.
  part(ctx, 'loadingGuides', E.mesh(k => {
    k.rbox(1.28, 0.027, 0.12, 0, 0, -0.07, steel, { r: 0.009 });
    for (const x of [-0.51, 0.51]) {
      k.rbox(0.13, 0.013, 0.10, x, 0.027, -0.07, 0xc3aa78, { r: 0.004 });
    }
  }, 0x6f6459), V(-0.43, 0.211, 0.775));
  if (!fixed && includeInternals) {
    // A warm glint on the lower lip makes the opening readable from the repair camera.
    const slotLight = decalMesh(1.30, 0.053, 410, (ink, w, h) => {
      const glow = ink.createLinearGradient(0, 0, 0, h);
      glow.addColorStop(0, 'rgba(239,194,122,0)');
      glow.addColorStop(0.48, 'rgba(242,205,150,0.88)');
      glow.addColorStop(1, 'rgba(239,194,122,0)');
      ink.fillStyle = glow;
      ink.fillRect(w * 0.025, 0, w * 0.95, h);
      ink.fillStyle = '#e4cb9c';
      for (const x of [w * 0.12, w * 0.88]) ink.fillRect(x - w * 0.039, h * 0.34, w * 0.078, h * 0.22);
    });
    slotLight.rotation.x = L;
    slotLight.position.set(-0.43, 0.236, 0.801);
    slotLight.material.emissive.setHex(0xc89b61);
    slotLight.material.emissiveMap = slotLight.material.map;
    slotLight.material.opacity = 0;
    slotLight.visible = false;
    ctx.slotLight = slotLight;
    main.add(slotLight);
  }
  part(ctx, 'door', E.mesh(k => {
    k.rbox(1.33, 0.144, 0.03, 0, -0.144, 0, black, { r: 0.008 });
    k.box(1.22, 0.019, 0.006, 0, -0.028, 0.017, trim);
    k.rbox(1.22, 0.103, 0.009, 0, -0.126, -0.014, 0x8d8170, { r: 0.004 });
  }, 0x21222a), V(-0.43, 0.427, 0.775));
  part(ctx, 'eject', E.mesh(k => {
    k.rbox(0.15, 0.065, 0.056, 0, 0, 0, trim, { r: 0.012 });
    k.prism([[-0.027, 0.028], [0.027, 0.028], [0, 0.051]], 0.003, 0, 0, 0.03, 0xd1c6ae);
    k.box(0.052, 0.006, 0.003, 0, 0.016, 0.03, 0xd1c6ae);
  }, 0x393740), V(-0.76, 0.135, 0.812));
  part(ctx, 'play', E.mesh(k => {
    k.rbox(0.16, 0.069, 0.056, 0, 0, 0, trim, { r: 0.013 });
    k.prism([[-0.018, 0.024], [0.023, 0.04], [-0.018, 0.056]], 0.004, 0, 0, 0.03, 0xcad9cc);
  }, 0x34353b), V(0.405, 0.137, 0.812));
  const badge = decalMesh(0.48, 0.074, 210, (x, w, h) => {
    x.fillStyle = '#b6aa96'; x.font = FONT(h * 0.71); x.textBaseline = 'middle'; x.fillText('REELMONT', 3, h / 2);
  });
  badge.rotation.x = L;
  badge.position.set(-0.91, 0.475, 0.791);
  main.add(badge);
  const display = decalMesh(0.61, 0.12, 230, (ink, w, h) => drawCounter(ink, w, h, 0));
  let shownSeconds = 0;
  ctx.setCounter = seconds => {
    if (seconds === shownSeconds) return;
    const texture = display.material.map;
    const canvas = texture.image;
    drawCounter(canvas.getContext('2d'), canvas.width, canvas.height, seconds);
    texture.needsUpdate = true;
    shownSeconds = seconds;
  };
  display.rotation.x = L;
  display.position.set(0.83, 0.342, 0.815);
  display.material.emissive.setHex(0xa26631);
  display.material.emissiveMap = display.material.map;
  display.visible = fixed && includeInternals;
  main.add(display);
  ctx.display = display;
  if (!includeInternals) return ctx;
  main.add(E.mesh(k => {
    k.rbox(2.57, 0.045, 1.3, 0, 0.115, 0, 0x446258, { r: 0.015 });
    k.rbox(1.26, 0.002, 0.73, loaded.x, 0.16, loaded.z, 0x3b554d, { r: 0.001 });
    for (const x of [-0.8, -0.05, 0.53, 1.03]) {
      k.rcyl(x > 0.1 ? 0.12 : 0.14, 0.11, x, 0.16, -0.22, steel, { seg: 22 });
      k.rcyl(0.06, 0.03, x, 0.27, -0.22, 0x444c4b, { seg: 12 });
    }
    k.rcyl(0.18, 0.13, -0.5, 0.17, -0.52, steel, { seg: 24, rx: 0.16 });
    for (let i = 0; i < 8; i++) k.box(0.15, 0.08, 0.06, 0.43 + i % 4 * 0.19, 0.16, 0.23 + Math.floor(i / 4) * 0.16, i % 2 ? 0xa29461 : 0x223343);
    for (const x of [-1.16, 0.27]) k.rbox(0.065, 0.11, 0.92, x, 0.15, 0.14, steel, { r: 0.015 });
  }, 0x293937, true, 'pcb'));
  if (!fixed) {
    part(ctx, 'jammed', cassette(E, true), V(-0.45, 0.29, 0.28)).rotation.y = 0.17;
    part(ctx, 'oldBelt', belt(E, true), V(0.78, 0.268, -0.22));

  } else {
    part(ctx, 'belt', belt(E, false), V(0.78, 0.268, -0.22));
    part(ctx, 'tape', cassette(E), loaded);
  }
  solderPoints(ctx, E, joints, fixed);
  screws(E, ctx, [[-1.3, 0.57, -0.61], [1.3, 0.57, -0.61], [-1.3, 0.57, 0.61], [1.3, 0.57, 0.61]], { seatColor: 0x2d2c32, surfaceOffset: 0.006 });
  socket(ctx, 'coverSlot', lid, 'cover');
  socket(ctx, 'beltSlot', V(0.78, 0.268, -0.22), 'belt');
  socket(ctx, 'tapeSlot', loaded, 'tape');
  ctx.slots.tapeSlot.entry = V(loaded.x, loaded.y, 1.16);
  return ctx;
}

export default {
  id: 'vcr',
  name: 'VCR',
  memory: { name: 'VCR', note: 'Movie night began with the clunk of a tape.' },
  benchScale: 0.85,
  view: { az: 0, pol: 0.62, polPortrait: 0.5 },
  celebrationView: cassetteView,
  build: deck,
  entryFrame: overviewFrame,
  tools(E, ctx) { return repairTools(ctx, E, { belt: belt(E, false), tape: cassette(E), iron: solderingIron(E) }, repairKit); },
  layout(portrait) {
    const layout = workLayout(portrait, [['belt'], ['tape']], repairKit);
    if (portrait) {
      layout.tray = [0.78, 0, 2.96];
      layout.dish = [0.68, 0, 3.78];
      layout.iron = [1.24, 0.021, 4.01, L];
      layout.tape = [-0.47, 0, 4.44];
    } else {
      layout.tape = [-2.58, 0, -0.18];
      layout.iron = [3.02, 0.021, 1.67];
    }
    return layout;
  },
  steps: frameCover([
    ...panel.open,
    discard('jammed', [0, 0.11, 0], [0, 0.23, 0]),
    discard('oldBelt', [0, 0.26, 0]),
    fit('belt'),
    { ...solder(2), deckTilt: 0.34 },
    ...panel.close,
    { t: 'tap', item: 'eject', focus: ['main', 'tape'], cameraView: cassetteView, async run(ctx, E) {
      sfx.open();
      ctx.slotLight.visible = true;
      await E.tween(0.44, t => {
        ctx.nodes.door.rotation.x = L * t;
        ctx.slotLight.material.opacity = t * t;
      }, ease.inOut);
    } },
    fit('tape', 'tapeSlot', { cameraView: cassetteView, async onSnap(obj, slot, ctx, E) {
      sfx.cassetteLoad();
      await E.tween(0.24, t => {
        ctx.nodes.door.rotation.x = L * (1 - t);
        ctx.slotLight.material.opacity = 1 - t;
      }, ease.inOut);
      ctx.slotLight.visible = false;
    } }),
    { t: 'tap', item: 'play', press: false, focus: ['main'], cameraView: cassetteView, run(ctx) {
      ctx.display.visible = true;
      sfx.press();
    } },
  ]).map(step => ({
    ...step,
    focus: (ctx, E) => repairFrame(step, ctx, E),
    phoneZoom: { persp: true, margin: 1.1, speed: 2.8 },
    dim: false,
    ...(step.t === 'tool' && {
      holdSeatedOnPortrait: true,
      seatedFocus(ctx, E) {
        if (E.portrait) return screwdriverFrame(E, ctx.root.getWorldPosition(V()).x);
        return [-1, 1].flatMap(side => [
          V(side * 3.32, 0.2, -1.47), V(side * 3.32, 0.22, 1.94),
          V(side * 1.55, 1.83, -0.68), V(side * 1.55, 1.83, 0.68),
        ]).map(point => ctx.root.localToWorld(point));
      },
      seatedZoom: { persp: true, margin: 1.1, speed: 3.2 },
    }),
  })),
  tapHome(ctx, E, fixed) {
    return hop(ctx, E, fixed, () => { sfx.cassetteLoad(); ctx.display.visible = true; });
  },
};
