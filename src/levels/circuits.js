import { THREE } from '../kit.js';
import { V } from '../engine.js';
import { sfx } from '../sfx.js';
import { L } from './parts.js';
import { part } from './workbench-parts.js';

// The iron is modelled around its tip so the same point can track the finger and the target.
export function solderingIron(E) {
  const handle = E.mesh(k => {
    k.rcyl(0.087, 0.48, -0.91, 0.084, 0, 0x386e66, { rz: -L, b: 0.031 });
    for (let i = 0; i < 4; i++) k.rcyl(0.092, 0.025, -0.72 + i * 0.054, 0.084, 0, 0x254b47, { rz: -L, seg: 14 });
    k.rcyl(0.045, 0.13, -1.02, 0.084, 0, 0x33333c, { rz: -L, seg: 14 });
  }, 0x244f48, true, 'rubber');
  const shaft = E.mesh(k => {
    k.beam([-0.45, 0.081, 0], [-0.12, 0.021, 0], 0.065, 0xb6bbbc);
    k.beam([-0.12, 0.021, 0], [0, 0.004, 0], 0.028, 0xc48251);
  }, 0x586166, true, 'metal');
  const iron = new THREE.Group();
  iron.add(handle, shaft);
  return iron;
}

export function solderPoints(ctx, E, positions, fixed) {
  positions.forEach((position, i) => {
    const pad = E.mesh(k => {
      k.rcyl(0.092, 0.015, 0, 0, 0, 0x805338, { seg: 16 });
      for (const x of [-1, 1]) k.box(0.085, 0.008, 0.031, x * 0.105, 0.004, 0, 0xc39a55);
    }, 0x534039, true, 'metal');
    const broken = E.mesh(k => {
      k.rcyl(0.026, 0.037, -0.032, 0.012, 0, 0x5d4241, { seg: 10 });
      k.rcyl(0.023, 0.025, 0.038, 0.014, 0.009, 0xc88167, { seg: 10 });
    }, 0x47383d);
    const joined = E.mesh(k => k.rcyl(0.055, 0.031, 0, 0.012, 0, 0xe2d4b3, { seg: 14, top: 0.027 }), 0x686465, true, 'metal');
    const point = part(ctx, 'joint' + i, new THREE.Group(), V(...position));
    point.add(pad, broken, joined);
    broken.visible = !fixed;
    joined.visible = fixed;
    point.userData.join = () => { broken.visible = false; joined.visible = true; };
  });
}

export const solder = count => ({
  t: 'solder', lesson: 'solder', tool: 'iron',
  points: Array.from({ length: count }, (_, i) => 'joint' + i),
  focus: ['main', 'iron'], onJoin: solderFeedback,
});

const signalMaterials = new Map();
export function circuitIndicator(ctx, E, key, position, fixed, first) {
  const cover = E.mesh(k => k.rcyl(0.046, 0.027, 0, 0, 0, 0x534948, { seg: 12 }), 0x423638);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.029, 10, 8));
  lamp.position.y = 0.027;
  cover.add(lamp);
  part(ctx, key + 'Lamp', cover, V(...position));
  const show = state => {
    if (!signalMaterials.has(state)) {
      const color = { waiting: 0x554746, ready: 0xe7ac5d, on: 0x91e6b1 }[state];
      signalMaterials.set(state, new THREE.MeshBasicMaterial({ color }));
    }
    lamp.material = signalMaterials.get(state);
  };
  show(fixed ? 'on' : first ? 'ready' : 'waiting');
  ctx.nodes[key + 'Lamp'].userData.signal = show;
}

export const circuit = (items, onConnect, before) => ({
  t: 'circuit', lesson: 'circuit', items, focus: ['main', ...items], onConnect, before,
});

export function solderFeedback(E, at) {
  sfx.solderJoin();
  E.sparks(at, 0.115, 5, [0xffeabf, 0xffb66f, 0xfffff2]);
  E.ripple(at, 0.14, 3);
  // A few tiny translucent puffs live only for the join animation.
  const geo = new THREE.SphereGeometry(0.031, 8, 6);
  const puffs = Array.from({ length: 3 }, () => {
    const puff = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xe9ddd0, transparent: true, depthWrite: false, opacity: 0 }));
    puff.position.copy(at);
    E.scene.add(puff);
    return puff;
  });
  let age = 0;
  const update = dt => {
    age += dt;
    for (const [i, puff] of puffs.entries()) {
      const t = Math.max(0, Math.min(1, (age - i * 0.08) / 0.45));
      puff.position.set(at.x + (i - 1) * t * 0.06, at.y + 0.026 + t * 0.22, at.z - t * 0.045);
      puff.scale.setScalar(1 + t * 1.65);
      puff.material.opacity = 0.25 * Math.sin(Math.PI * t);
    }
    if (age < 0.65) return;
    E.updaters.delete(update);
    for (const puff of puffs) { puff.removeFromParent(); puff.material.dispose(); }
    geo.dispose();
  };
  E.updaters.add(update);
}
