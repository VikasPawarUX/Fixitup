import { THREE } from '../kit.js';
import { decalMesh, decalTexture } from '../materials.js';
import { V, ease } from '../engine.js';
import { sfx } from '../sfx.js';
import { Q, L, hop, clearTools, loosen } from './parts.js';
import { circuit, circuitIndicator } from './circuits.js';
import { deck } from './vcr.js';
import { screen } from './retro-screen.js';
import { whiskers } from './whiskers.js';
import { assembly, part, socket, screws, repairTools, workLayout, panelSteps, discard, fit, frameCover } from './workbench-parts.js';

const casingRed = 0xb94e42, dark = 0xa29e92, cream = 0xe1dbcd, slate = 0x41464a;
const panel = panelSteps(['screw0', 'screw1', 'screw2', 'screw3'],
  { rx: L, ry: Math.PI, y: 0.06, portraitX: 0, portraitZ: 1.68 });
const openPanel = {
  ...panel.open[1],
  to(ctx, E) {
    const pose = panel.open[1].to(ctx, E);
    if (!E.portrait && !E.mobile) pose.pos = ctx.lay(0, 0.06, 1.65);
    return pose;
  },
  focus(ctx, E) {
    if (E.portrait || E.mobile) return panel.open[1].focus(ctx, E);
    const { pos, quat } = openPanel.to(ctx, E);
    const landing = [-1.16, 1.16].flatMap(x => [-0.715, 0.715].flatMap(y =>
      [-0.242, 0.025].map(z => ctx.root.localToWorld(V(x, y, z).applyQuaternion(quat).add(pos)))));
    return ['main', 'cover', ...landing];
  },
};
const kit = { cleaning: false };
const repairToolsOnMat = ['driver', 'dish', 'tray'];
const videoIn = V(-1.02, 0.24, 0.755);
function rearScrewFrame(step) {
  if (step.t !== 'tool') return step;
  return {
    ...step,
    focus: ctx => [...step.focus, ...[-1.51, 1.51].flatMap(x => [
      ctx.root.localToWorld(V(x, 0.09, 2.08)),
      ctx.root.localToWorld(V(x, 1.64, 2.08)),
    ])],
  };
}

const playbackLayout = portrait => portrait
  ? { vcr: [0, 0, 1.91], avCable: [-0.69, 0.048, 1.10] }
  : { vcr: [-2.48, 0, 0.48], avCable: [-1.64, 0.048, 1.12] };
const playbackView = { persp: true, margin: 1.13 };
const cartoonView = view => ({ ...view, pol: view.pol + 0.14, speed: 3.2 });
function playbackFrame(ctx, E) {
  const [x, , z] = playbackLayout(E.portrait).vcr;
  const [plugX, , plugZ] = playbackLayout(E.portrait).avCable;
  // Frame the final positions in advance so props sliding in or out never drive the zoom.
  return [
    V(-1.29, 0, -0.88), V(1.29, 0, 0.87),
    V(-1.29, 1.79, -0.61), V(1.29, 1.79, 0.76), V(0.87, 2.38, -0.25),
    V(x - 1.13, 0, z - 0.61), V(x + 1.13, 0.48, z + 0.67),
    V(x - 1.13, 0.48, z + 0.67), V(x + 1.13, 0, z - 0.61),
    V(plugX - 0.16, 0.33, plugZ + 0.18),
  ].map(point => ctx.root.localToWorld(point));
}
const coverAt = V(0, 0.87, -0.57), speakerAt = V(-0.76, 0.97, -0.43);
const tuneAt = V(0.74, 0.25, 0.755), powerAt = V(1.015, 0.25, 0.755);
const antennaAt = V(0.68, 1.73, -0.25);
// The rear repair view reverses the cabinet's local X axis.
const wireAt = [V(0.34, 1.14, -0.51), V(0.72, 1.14, -0.51)];
const wireOrigins = [V(-0.51, 0.473, -0.34), V(-0.24, 0.473, -0.34), V(-0.75, 0.473, -0.34)];
const looseLeads = wireOrigins.slice(0, 2).map(at => V(at.x, 0.444, -0.51));
const speakerLeadSocket = V(0.19, -0.10, -0.077);
const speakerLeadPark = V(wireOrigins[2].x, 0.444, -0.51);
const wireColors = [0xc96358, 0x6ea9d3, 0xe6bf59];
const flip = { t: 'flip', item: 'main', axis: 'y', angle: Math.PI, lift: 0.3, focus: ['main'] };
const rearDetailView = { persp: true, margin: 1.16, speed: 3.2 };
const mobileRepair = E => E.portrait || E.mobile;

function rearDetail(ctx) {
  return [-1.09, 1.04].flatMap(x => [
    V(x, 0.35, -0.67), V(x, 1.36, -0.67), V(x, 0.35, -0.04),
  ]).map(point => ctx.nodes.main.localToWorld(point));
}

function speakerDetail(step) {
  const connecting = step.t === 'circuit';
  const tool = step.item === 'lead2' || step.item === 'oldSpeaker' ? 'tray'
    : step.items?.[0] === 'speaker' ? 'speaker' : null;
  if (!tool && !connecting) return step;
  return {
    ...step,
    focus: (ctx, E) => mobileRepair(E) ? [...rearDetail(ctx), ...(tool ? [tool] : [])] : step.focus(ctx, E),
    phoneZoom: rearDetailView,
    dim: false,
  };
}

let cavityGlowTexture;
function lightCavity(ctx) {
  cavityGlowTexture ??= decalTexture(128, 128, (ink, width, height) => {
    const glow = ink.createRadialGradient(width / 2, height / 2, 0, width / 2, height / 2, width / 2);
    glow.addColorStop(0, 'rgba(255,226,170,1)');
    glow.addColorStop(0.55, 'rgba(255,214,150,.55)');
    glow.addColorStop(1, 'rgba(255,205,140,0)');
    ink.fillStyle = glow;
    ink.fillRect(0, 0, width, height);
  });
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.38), new THREE.MeshBasicMaterial({
    map: cavityGlowTexture, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  glow.position.set(0, 0.82, -0.55);
  glow.rotation.y = Math.PI;
  glow.userData.fx = glow.userData.noBounds = true;
  glow.raycast = () => {};
  glow.visible = false;
  const { main, cover } = ctx.nodes;
  main.add(glow);
  ctx.update = dt => {
    const open = cover.parent !== main || cover.position.distanceToSquared(coverAt) > 0.05 ** 2;
    glow.material.opacity += ((open ? 0.28 : 0) - glow.material.opacity) * (1 - Math.exp(-dt * 4));
    glow.visible = glow.material.opacity > 0.01;
  };
  return glow;
}

function speaker(E, torn = false) {
  return E.mesh(k => {
    k.rcyl(0.25, 0.075, 0, 0, 0.03, torn ? 0x747671 : 0xa3afb0, { rx: -L, seg: 28 });
    k.cyl(0.154, 0.216, 0.037, 0, 0, -0.047, torn ? 0x292d30 : 0x525c63, { rx: -L, seg: 28 });
    k.sph(0.07, 0, 0, -0.083, torn ? 0x4c4a4b : 0x737b80, { s: [1, 1, 0.4], seg: 16 });
    socketDetail(k, speakerLeadSocket, 2);
    if (torn) k.beam([-0.18, 0.09, -0.051], [0.09, -0.13, -0.09], 0.028, 0x884c47);
  }, 0x293033, true, 'rubber');
}

function dial(E, broken = false, face = 0x99aaa2) {
  return E.mesh(k => {
    k.rcyl(0.079, 0.071, 0, 0, 0, broken ? 0x847a66 : face, { rx: L, seg: broken ? 8 : 24 });
    k.rbox(0.013, 0.037, 0.006, 0, 0.012, 0.071, dark, { r: 0.003 });
  }, 0x6e563e);
}

function powerButton(E) {
  const button = E.mesh(k => {
    k.rbox(0.16, 0.129, 0.062, 0, -0.0645, 0.024, 0x545952, { r: 0.018 });
  }, 0x545952);
  const mark = decalMesh(0.081, 0.081, 620, (ink, w, h) => {
    ink.strokeStyle = '#f2e7cb';
    ink.lineWidth = w * 0.085;
    ink.lineCap = 'round';
    ink.beginPath();
    ink.arc(w / 2, h * 0.55, w * 0.29, -Math.PI * 0.28, Math.PI * 1.28);
    ink.moveTo(w / 2, h * 0.12);
    ink.lineTo(w / 2, h * 0.51);
    ink.stroke();
  });
  mark.rotation.x = L;
  mark.position.z = 0.057;
  button.add(mark);
  return button;
}

function powerGlow() {
  const glow = decalMesh(0.16, 0.12, 480, (ink, w, h) => {
    const halo = ink.createRadialGradient(w / 2, h / 2, 1, w / 2, h / 2, h / 2);
    halo.addColorStop(0, 'rgba(150,255,167,0.7)');
    halo.addColorStop(1, 'rgba(100,240,140,0)');
    ink.fillStyle = halo;
    ink.fillRect(0, 0, w, h);
    ink.fillStyle = '#b6ffc4';
    ink.fillRect(w * 0.36, h * 0.40, w * 0.28, h * 0.20);
  });
  glow.rotation.x = L;
  glow.position.set(0.53, 0.261, 0.768);
  glow.material.emissive.setHex(0x64ea81);
  glow.material.emissiveMap = glow.material.map;
  glow.userData.noBounds = true;
  glow.visible = false;
  return glow;
}

function manufacturerSticker() {
  const sticker = decalMesh(0.94, 0.40, 530, (ink, w, h) => {
    const paper = ink.createLinearGradient(0, 0, w, h);
    paper.addColorStop(0, '#efe4ca');
    paper.addColorStop(1, '#d9c9a6');
    ink.fillStyle = paper;
    ink.fillRect(0, 0, w, h);
    ink.strokeStyle = '#28241f';
    ink.lineWidth = 2;
    ink.strokeRect(5, 5, w - 10, h - 10);
    ink.fillStyle = '#28241f';
    ink.font = 'bold 31px Georgia, serif';
    ink.fillText('NOSTALUX® COLOUR TV', 20, 42);
    ink.font = 'bold 20px monospace';
    ink.fillText('MODEL NO. NT-1987', 20, 71);
    ink.font = '23px Georgia, serif';
    ink.fillText('Picture blurry? Adjust the antenna.', 20, 111);
    ink.fillText('Still blurry? Call Dad.', 20, 141);
    ink.font = 'italic 22px Georgia, serif';
    ink.fillText('Made to last. Not to be replaced.', 20, 182);
  });
  sticker.rotation.set(L, Math.PI, 0, 'YXZ');
  sticker.position.set(0.06, -0.195, -0.247);
  return sticker;
}

const aerialAngle = 0.27;
const aerialAxis = V(Math.sin(aerialAngle), Math.cos(aerialAngle), 0);
const aerialTravel = 0.19;
const aerialRest = aerialAxis.clone().multiplyScalar(0.27);
function antenna(E, extended = false) {
  const stem = E.mesh(k => {
    k.rcyl(0.085, 0.085, 0, 0, 0, slate, { seg: 18 });
    k.rcyl(0.034, 0.29, 0, 0.075, 0, 0xc4cacf, { rz: -aerialAngle, seg: 14 });
  }, 0x67747f, true, 'metal');
  const tip = E.mesh(k => {
    k.rcyl(0.026, 0.22, 0, 0.075, 0, 0xb4bec1, { rz: -aerialAngle, seg: 12 });
    k.rcyl(0.016, 0.13, aerialAxis.x * 0.20, 0.075 + aerialAxis.y * 0.20, 0, 0xd7dde0, { rz: -aerialAngle, seg: 10 });
    k.sph(0.025, aerialAxis.x * 0.33, 0.075 + aerialAxis.y * 0.33, 0, 0xc4cacf, { seg: 10 });
  }, 0x67747f, true, 'metal');
  tip.position.copy(aerialAxis).multiplyScalar(extended ? 0.27 : 0.27 - aerialTravel);
  stem.add(tip);
  tip.name = 'antennaTip';
  return stem;
}

const wireTail = V(0, 0.039, -0.065);

function connector(E, i) {
  return E.mesh(k => {
    k.rbox(0.105, 0.082, 0.067, 0, 0, 0, wireColors[i], { r: 0.014 });
    k.rcyl(0.026, 0.043, 0, 0.04, 0.028, 0xc7bd9e, { rx: L, seg: 12 });
    k.rcyl(0.027, 0.036, 0, wireTail.y, -0.031, 0x47413d, { rx: -L, seg: 12 });
  }, 0x5b5047);
}

function socketDetail(k, at, i) {
  k.rbox(0.139, 0.107, 0.055, at.x, at.y - 0.014, at.z + 0.061, wireColors[i], { r: 0.012 });
  k.rcyl(0.038, 0.015, at.x, at.y + 0.04, at.z + 0.04, 0xa8a08d, { rx: -L, seg: 14 });
  k.rcyl(0.019, 0.017, at.x, at.y + 0.04, at.z + 0.039, 0x373633, { rx: -L, seg: 12 });
}

function wireRoute(main, lead, a, b, i) {
  const start = main.worldToLocal(a.clone());
  const end = main.worldToLocal(b.clone());
  const tailDirection = main.worldToLocal(lead.localToWorld(V(0, wireTail.y, -0.13))).sub(end).normalize();
  const length = start.distanceTo(end);
  const bend = Math.min(0.12, length * 0.27);
  const exit = start.clone().add(V(0, 0, -bend));
  const approach = end.clone().addScaledVector(tailDirection, bend * 0.7);
  const middle = exit.clone().lerp(approach, 0.47);
  middle.y -= Math.min(0.085, length * 0.09);
  middle.y = Math.max(0.47, middle.y);
  middle.z -= Math.min(0.04 + i * 0.008, length * 0.09);
  return new THREE.CatmullRomCurve3([a, main.localToWorld(exit), main.localToWorld(middle), main.localToWorld(approach), b]);
}

function startCartoon(ctx, sound = false) {
  ctx.tvAudio?.stop();
  ctx.tvAudio = sound ? sfx.television() : null;
  ctx.powerGlow.material.opacity = 1;
  ctx.powerGlow.visible = true;
  ctx.cartoonTime = 0;
  ctx.cartoonFrame = -1;
  ctx.setPlayerCounter?.(0);
  ctx.tvAudio?.power();
}

function advanceCartoon(ctx, dt) {
  if (ctx.cartoonTime == null) return;
  const previous = ctx.cartoonTime;
  const time = ctx.cartoonTime += dt;
  const crossed = at => previous < at && time >= at;
  const speaker = ctx.tvAudio;
  if (speaker) {
    if (crossed(0.43)) speaker.rings();
    const step = Math.floor((time - 1.48) / 0.17);
    if (time < 3.33 && step >= 0 && crossed(1.48 + step * 0.17)) speaker.footstep(step);
    if (crossed(3.33)) speaker.crash();
    if (crossed(3.78)) speaker.title();
  }
  const frame = Math.floor(time * 14);
  if (frame === ctx.cartoonFrame) return;
  ctx.cartoonFrame = frame;
  ctx.screen.paint(ink => whiskers(ink, frame / 14));
  ctx.setPlayerCounter?.(Math.floor(time));
}

async function bringVcr(ctx, E, runner) {
  clearTools(ctx, E, repairToolsOnMat);
  await E.wait(0.5);
  if (runner.dead) return;

  ctx.borrowStation?.('vcr');
  ctx.avStage = true;
  const layout = playbackLayout(E.portrait);
  const source = deck(E, true);
  source.display.visible = false;
  const player = part(ctx, 'vcr', source.root, V(...layout.vcr), ctx.root);
  player.scale.setScalar(0.78);
  ctx.playerDisplay = source.display;
  ctx.setPlayerCounter = source.setCounter;
  const plug = part(ctx, 'avCable', E.mesh(k => {
    k.rbox(0.21, 0.122, 0.12, 0, -0.027, 0.01, 0xd9aa63, { r: 0.023 });
    k.rcyl(0.029, 0.071, 0, 0.023, -0.085, 0xbfc3ba, { rx: -L, seg: 12 });
    for (let i = 0; i < 3; i++) k.box(0.158, 0.008, 0.012, 0, 0.095, i * 0.024, 0x725347);
  }, 0x68513e, true), V(...layout.avCable), ctx.root);
  plug.userData.liftExtra = -0.23;
  player.attach(plug);
  const park = player.position.clone();
  player.position.x += E.portrait ? 7 : -Math.max(7, E.w / E.view.ppu);
  ctx.videoLead = E.wire(0x31303b,
    () => player.localToWorld(V(0.91, 0.19, 0.69)),
    () => plug.localToWorld(V(0, 0.035, 0.076)), { r: 0.017, lift: 0.035 });
  sfx.slide();
  await E.move(player, { pos: park, dur: 0.68, ez: ease.out });
  if (runner.dead) return;
  ctx.root.attach(plug);
  loosen(ctx, 'avCable');
}

export default {
  id: 'television',
  name: 'CRT Television',
  memory: { name: 'CRT Television', note: 'Saturday cartoons looked best when we sat on the carpet.' },
  benchScale: 0.78,
  accentAt: [1.18, 2.07, 0.38],
  view: { az: 0, pol: 0.82, polPortrait: 0.72 },
  celebrationView: cartoonView,
  build(E, fixed) {
    const ctx = assembly(), { main } = ctx.nodes;
    main.add(E.mesh(k => {
      k.rbox(2.5, 1.62, 0.23, 0, 0.12, 0.56, casingRed, { r: 0.043 });
      k.rbox(2.38, 0.18, 1.21, 0, 0.12, -0.03, casingRed, { r: 0.036 });
      k.rbox(2.33, 0.11, 0.92, 0, 1.59, 0.08, casingRed, { r: 0.028 });
      for (const side of [-1, 1]) {
        k.prism([[-0.57, 0.23], [0.62, 0.23], [0.62, 1.18], [0.35, 1.32],
          [0.35, 1.54], [-0.19, 1.69], [-0.57, 1.69]],
          0.17, side * 1.135, 0, 0, casingRed, { ry: L, bevel: 0.023 });
        for (let i = 0; i < 5; i++) {
          k.rbox(0.018, 0.026, 0.21, side * 1.222, 0.64 + i * 0.049, -0.42, dark, { r: 0.004 });
        }
        k.rbox(0.23, 0.12, 0.74, side * 0.96, 0, 0.12, dark, { r: 0.028 });
      }
      k.rbox(2.40, 1.55, 0.108, 0, 0.16, 0.673, casingRed, { r: 0.029 });
      k.rbox(2.31, 1.29, 0.08, 0, 0.39, 0.723, slate, { r: 0.035 });
      k.rbox(2.31, 0.194, 0.054, 0, 0.168, 0.728, cream, { r: 0.014 });
      for (let i = 0; i < 4; i++) {
        k.rbox(0.36, 0.014, 0.012, -0.70, 0.202 + i * 0.029, 0.759, 0x6b665d, { r: 0.004 });
      }
      k.rbox(0.22, 0.078, 0.014, -0.31, 0.219, 0.759, 0xb68048, { r: 0.009 });
      for (let i = 0; i < 3; i++) {
        k.rbox(0.09, 0.043, 0.025, -0.03 + i * 0.15, 0.225, 0.763, 0x777a72, { r: 0.007 });
      }
      k.rbox(0.044, 0.022, 0.013, 0.53, 0.25, 0.759, 0xb68048, { r: 0.004 });
      k.rcyl(0.11, 0.029, antennaAt.x, 1.708, antennaAt.z, dark);
    }, 0x827864));
    main.add(E.mesh(k => {
      k.rbox(0.19, 0.146, 0.029, videoIn.x, 0.182, videoIn.z - 0.01, dark, { r: 0.022 });
      k.rcyl(0.079, 0.031, videoIn.x, videoIn.y + 0.009, videoIn.z + 0.008, 0xcd9d58, { rx: L, seg: 16 });
      k.rcyl(0.039, 0.034, videoIn.x, videoIn.y + 0.009, videoIn.z + 0.017, slate, { rx: L, seg: 16 });
    }, 0x64452f, true, 'metal'));
    ctx.powerGlow = powerGlow();
    main.add(ctx.powerGlow);
    ctx.screen = screen(2.17, 1.14, 0.045);
    const glass = ctx.screen.mesh;
    glass.position.set(0, 1.035, 0.801);
    main.add(glass);
    const cover = part(ctx, 'cover', E.mesh(k => {
      k.rbox(2.32, 1.43, 0.16, 0, -0.715, -0.055, casingRed, { r: 0.073 });
      k.prism([[0.066, -0.42], [0.214, -0.42], [0.214, 0.33], [0.1, 0.46], [0.066, 0.46]],
        1.55, 0.06, 0, 0, casingRed, { ry: L, bevel: 0.028 });
      for (let i = 0; i < 15; i++) k.rbox(0.043, 0.38, 0.023, -0.56 + i * 0.078, 0.02, -0.219, slate, { r: 0.007 });
    }, 0x887e6c, true), coverAt);
    cover.add(manufacturerSticker());
    part(ctx, fixed ? 'speaker' : 'oldSpeaker', speaker(E, !fixed), speakerAt);
    part(ctx, fixed ? 'tune' : 'oldTune', dial(E, !fixed), tuneAt);
    part(ctx, 'power', powerButton(E), powerAt);
    if (fixed) part(ctx, 'antenna', antenna(E, true), antennaAt);
    main.add(E.mesh(k => {
      k.rbox(1.75, 0.91, 0.19, 0, 0.31, 0.36, slate, { r: 0.07 });
      k.rbox(1.05, 0.14, 0.59, -0.30, 0.28, -0.27, 0x537269, { r: 0.03 });
      for (const [i, at] of wireOrigins.entries()) {
        k.rbox(0.128, 0.086, 0.096, at.x, 0.421, at.z + 0.050, wireColors[i], { r: 0.012 });
        k.rcyl(0.035, 0.024, at.x, at.y, at.z + 0.021, 0xc1af8c, { rx: -L, seg: 14 });
        k.rcyl(0.023, 0.010, at.x, at.y, at.z + 0.004, 0x484342, { rx: -L, seg: 12 });
        k.box(0.014, 0.005, 0.25, at.x + 0.048, 0.421, at.z + 0.17, 0x87936a);
        k.box(0.105, 0.005, 0.013, at.x + 0.090, 0.421, at.z + 0.288, 0x87936a);
        k.rcyl(0.033, 0.059, at.x + 0.067, 0.42, -0.063, 0x374c55, { seg: 12 });
        k.rcyl(0.023, 0.004, at.x + 0.067, 0.478, -0.063, 0xb7b6a0, { seg: 12 });
      }
      for (let i = 0; i < 6; i++) k.rbox(0.085, 0.14, 0.086, 0.03 - i * 0.135, 0.398, -0.18, i % 2 ? 0x8e9577 : 0x9b746a, { r: 0.014 });
    }, 0x304a43));
    main.add(E.mesh(k => {
      k.rbox(0.82, 0.19, 0.078, 0.57, 1.10, -0.43, 0x536457, { r: 0.016 });
      for (const [i, at] of wireAt.entries()) {
        socketDetail(k, at, i);
        k.box(0.17, 0.011, 0.006, at.x + 0.049, 1.259, -0.472, 0x8a9875);
      }
    }, 0x30413c));
    for (const [i, at] of wireAt.entries()) {
      const name = 'lead' + i;
      part(ctx, name, connector(E, i), fixed ? at : looseLeads[i], main, fixed ? Q() : Q(0, Math.PI));
      socket(ctx, name + 'Slot', at, name);
      circuitIndicator(ctx, E, name, [at.x + 0.095, at.y + 0.043, at.z - 0.015], fixed, false);
    }
    screws(E, ctx, [[-1.03, 0.29, -0.71], [1.03, 0.29, -0.71], [-1.03, 1.44, -0.71], [1.03, 1.44, -0.71]], { upright: -1, seatColor: 0x813e36 });
    part(ctx, 'lead2', connector(E, 2), speakerAt.clone().add(speakerLeadSocket));
    circuitIndicator(ctx, E, 'lead2', [0.93, 1.14, -0.525], fixed, false);
    socket(ctx, 'coverSlot', coverAt, 'cover');
    socket(ctx, 'speakerSlot', speakerAt, 'speaker');
    socket(ctx, 'tuneSlot', tuneAt, 'tune');
    socket(ctx, 'antennaSlot', antennaAt, 'antenna');
    socket(ctx, 'avCableSlot', videoIn, 'avCable');
    const glow = fixed ? null : lightCavity(ctx);
    const leadShadows = fixed ? [] : [...looseLeads, speakerLeadPark].map((at, i) => {
      const shadow = decalMesh(0.21, 0.15, 320, (ink, w, h) => {
        ink.save();
        ink.scale(w, h);
        const fade = ink.createRadialGradient(0.5, 0.5, 0.08, 0.5, 0.5, 0.5);
        fade.addColorStop(0, 'rgba(22,25,23,.78)');
        fade.addColorStop(1, 'rgba(22,25,23,0)');
        ink.fillStyle = fade;
        ink.fillRect(0, 0, 1, 1);
        ink.restore();
      }, 0.422);
      shadow.position.x = at.x + 0.018;
      shadow.position.z = at.z + 0.028;
      shadow.visible = false;
      shadow.userData.noBounds = true;
      main.add(shadow);
      return { shadow, at, lead: ctx.nodes['lead' + i] };
    });
    const updateCavity = ctx.update;
    ctx.update = dt => {
      updateCavity?.(dt);
      for (const { shadow, lead, at } of leadShadows) {
        const distance = ctx.wires ? main.worldToLocal(lead.getWorldPosition(V())).distanceTo(at) : 0.18;
        shadow.material.opacity = 0.64 * Math.max(0, 1 - distance / 0.18);
        shadow.visible = shadow.material.opacity > 0.01;
      }
      advanceCartoon(ctx, dt);
    };
    ctx.dispose = () => {
      ctx.tvAudio?.stop();
      if (glow) {
        glow.geometry.dispose();
        glow.material.dispose();
      }
      ctx.wires?.forEach(wire => wire.remove());
      ctx.videoLead?.remove();
    };
    return ctx;
  },
  tools(E, ctx) {
    const aerial = antenna(E);
    ctx.nodes.antennaTip = aerial.getObjectByName('antennaTip');
    const replacement = speaker(E);
    socket(ctx, 'lead2Slot', speakerLeadSocket, 'lead2', undefined, replacement);
    return repairTools(ctx, E, { speaker: replacement, tune: dial(E), antenna: aerial }, kit);
  },
  layout(portrait, ctx) {
    if (ctx?.avStage) return playbackLayout(portrait);
    const layout = workLayout(portrait, [['speaker', 0.094, L], ['tune', 0, -L], ['antenna', 0.063, 0, -L]], kit);
    if (portrait) {
      layout.tray[2] = 2.92;
      layout.driver[2] = 3.68;
      layout.dish[2] = 3.97;
      layout.speaker[2] = layout.tune[2] = 4.43;
      layout.antenna = [-0.9, 0.124, 4.99, 0, 0, -L + aerialAngle];
    } else {
      layout.dish[2] = -0.34;
      layout.speaker = [-2.41, 0.094, -0.81, 0, L];
      layout.tune = [-2.05, 0, -0.67, 0, -L];
      layout.antenna = [-3.07, 0.124, -1.14, 0, 0, -L + aerialAngle];
    }
    return layout;
  },
  steps: frameCover([
    flip,
    rearScrewFrame(panel.open[0]),
    openPanel,
    { t: 'pull', item: 'lead2', dir: [0, 0, -1], dist: 0.16, rest: speakerLeadPark.toArray(), restRot: [0, Math.PI, 0],
      focus: ['main', 'lead2'], before(ctx, E) {
        const { main } = ctx.nodes;
        ctx.wires = wireColors.map((color, i) => {
          const lead = ctx.nodes['lead' + i];
          return E.wire(color,
            () => main.localToWorld(wireOrigins[i].clone()),
            () => lead.localToWorld(wireTail.clone()), {
              r: 0.018,
              route: (a, b) => wireRoute(main, lead, a, b, i),
            });
        });
      } },
    discard('oldSpeaker', [0, 0.16, 0], [L, 0, 0]),
    fit('speaker'),
    { ...circuit(['lead2', 'lead0', 'lead1']), lightsTogether: true, async after(_ctx, E) {
      if (!mobileRepair(E)) return;
      await E.wait(0.68);
    } },
    { ...panel.close[0], focus: openPanel.focus, after(ctx) { ctx.wires.forEach(wire => wire.remove()); ctx.wires = null; } },
    rearScrewFrame(panel.close[1]),
    flip,
    discard('oldTune', [0.47, 0.13, 0.30], [-L, 0, 0]),
    fit('tune'),
    fit('antenna'),
    { t: 'pull', item: 'antennaTip', dir: aerialAxis.toArray(), dist: aerialTravel, rest: aerialRest.toArray(), strict: true, arc: 0, squash: false,
      sound: 'antennaExtend', focus: playbackFrame, zoom: playbackView, dim: false },
    { t: 'auto', focus: playbackFrame, zoom: playbackView, dim: false, run: bringVcr },
    fit('avCable', 'avCableSlot', { focus: playbackFrame, zoom: playbackView, dim: false, onSnap: () => sfx.plug() }),
    { t: 'tap', item: 'power', pressAxis: 'z', depth: 0.018, focus: playbackFrame, zoom: playbackView, cameraView: cartoonView, dim: false, async run(ctx, E) {
      ctx.playerDisplay.visible = true;
      startCartoon(ctx, true);
      advanceCartoon(ctx, 0);
      await E.wait(2.55);
    }, async after(ctx, E) {
      const { vcr, avCable } = ctx.nodes;
      const exit = ctx.nodes.main.localToWorld(videoIn.clone().add(V(0, 0, 0.24)));
      const docked = vcr.localToWorld(V(0.91, 0.19, 0.69));
      sfx.unplug();
      await E.move(avCable, { pos: avCable.parent.worldToLocal(exit), dur: 0.22, ez: ease.out });
      ctx.root.attach(avCable);
      await E.move(avCable, { pos: ctx.root.worldToLocal(docked), quat: new THREE.Quaternion(), dur: 0.33, arc: 0.12 });
      vcr.attach(avCable);
      avCable.visible = false;
      ctx.videoLead.remove();
      ctx.videoLead = null;
      ctx.setPlayerCounter = null;
    } },
  ]).map(speakerDetail),
  async returnToShelf(ctx, E) {
    const player = ctx.nodes.vcr;
    if (!player) return;
    ctx.cartoonTime = null;
    ctx.tvAudio?.powerOff();
    const shutdown = E.tween(0.32, t => {
      ctx.powerGlow.material.opacity = 1 - t;
      ctx.powerGlow.visible = t < 1;
      ctx.screen.paint(ink => {
        if (t >= 1) return;
        ink.fillStyle = `rgba(247,239,213,${1 - t ** 3})`;
        const width = 2 + 156 * (1 - t ** 3);
        const height = 2 + 113 * Math.max(0, 1 - t * 3.4) ** 2;
        ink.fillRect(80 - width / 2, 60 - height / 2, width, height);
      });
    }, ease.lin);
    E.scene.attach(player);
    const shelf = ctx.shelfPose?.('vcr');
    const dest = shelf ?? { pos: player.position.clone().add(V(-7, 0, 0)) };
    await Promise.all([shutdown, E.move(player, { ...dest, dur: 0.6, arc: 0.6, ez: ease.inOut })]);
    ctx.tvAudio?.stop();
    ctx.tvAudio = null;
  },
  tapHome(ctx, E, fixed) { return hop(ctx, E, fixed, () => startCartoon(ctx)); },
};
