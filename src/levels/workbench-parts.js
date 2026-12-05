import { THREE } from '../kit.js';
import { V } from '../engine.js';
import { dustTexture } from '../materials.js';
import { Q, L, addTools, cloth, dish, screwdriver, screw, tray } from './parts.js';

export function assembly() {
  const root = new THREE.Group();
  const main = new THREE.Group();
  root.add(main);
  return { root, nodes: { main }, slots: {}, loose: new Set(), home: {}, focus: ['main'] };
}

export function part(ctx, name, mesh, position, parent = ctx.nodes.main, quat = Q()) {
  mesh.name = name;
  mesh.position.copy(position);
  mesh.quaternion.copy(quat);
  mesh.userData.kind ??= name;
  ctx.nodes[name] = mesh;
  parent.add(mesh);
  return mesh;
}

export function socket(ctx, name, position, kind, quat = Q(), parent = ctx.nodes.main) {
  ctx.slots[name] = { parent, pos: position, quat, kind };
}

export function screwSeat(k, center, color, { rx = 0, rz = 0 } = {}) {
  const normal = V(0, 1, 0).applyQuaternion(Q(rx, 0, rz));
  for (const [radius, depth, shade] of [[0.069, 0.002, color], [0.033, 0.005, 0x29282a]]) {
    const p = center.clone().addScaledVector(normal, depth);
    k.cyl(radius, radius, 0.003, p.x, p.y, p.z, shade, { rx, rz, seg: 18 });
  }
}

export function screws(E, ctx, positions, { upright = 0, seatColor, surfaceOffset = 0 } = {}) {
  const parent = ctx.nodes.main;
  const mount = new THREE.Group();
  if (upright) mount.rotation.x = upright * L;
  parent.add(mount);
  const cover = ctx.nodes.cover;
  const seats = E.mesh(k => {
    for (const [x, y, z] of positions) {
      const center = V(x, y, z).sub(cover.position);
      const normal = upright ? V(0, 0, upright) : V(0, 1, 0);
      center.addScaledVector(normal, surfaceOffset);
      screwSeat(k, center, seatColor, { rx: upright * L });
    }
  }, seatColor);
  cover.add(seats);
  return positions.map((p, i) => {
    const name = 'screw' + i;
    const [x, y, z] = p;
    ctx.nodes[name] = screw(E, mount, x, upright ? upright * z : y, upright ? -upright * y : z, { name, scale: 1.15 });
    return name;
  });
}

export function repairTools(ctx, E, spare, { fasteners = true, cleaning = true, traySize = [1.15, 0.9] } = {}) {
  for (const [name, item] of Object.entries(spare)) item.userData.kind ??= name;
  const tools = { ...spare, tray: tray(E, ...traySize) };
  if (fasteners) Object.assign(tools, { driver: screwdriver(E), dish: dish(E) });
  if (cleaning) tools.cloth = cloth(E);
  return addTools(ctx, tools, [...Object.keys(spare), ...(fasteners ? ['driver'] : [])]);
}

export function workLayout(portrait, spare, { fasteners = true, cleaning = true } = {}) {
  const layout = { tray: portrait ? [0.85, 0, 2.17] : [2.55, 0, 0.85] };
  if (fasteners) {
    layout.driver = portrait ? [-0.38, 0.085, 2.9, 0, 0, L] : [2.65, 0.085, -1.05, 0, 0, L];
    layout.dish = portrait ? [0.78, 0, 2.98] : [2.55, 0, 0];
  }
  if (cleaning) layout.cloth = portrait ? [0.88, 0, 3.65] : [2.6, 0, 1.85];
  for (const [i, [name, y = 0, rx = 0, rz = 0, ry = 0]] of spare.entries()) {
    layout[name] = portrait
      ? [-0.82 + i % 2 * 0.88, y, 3.65 + Math.floor(i / 2) * 0.64, ry, rx, rz]
      : [-2.55 - i % 2 * 0.68, y, -1.05 + Math.floor(i / 2) * 0.95, ry, rx, rz];
  }
  return layout;
}

export function panelSteps(at, { x = -2.85, z = 1.22, y = 0.04, rx = 0, ry = 0, rz = 0, portraitX = -0.35, portraitZ = -1.85 } = {}) {
  const rest = (ctx, E) => ({ parent: ctx.root, pos: ctx.lay(E.portrait ? portraitX : x, y, E.portrait ? portraitZ : z), quat: Q(0, ry).multiply(Q(rx, 0, rz)) });
  const focus = (ctx, E) => ['main', 'cover', ctx.root.localToWorld(rest(ctx, E).pos)];
  const out = { t: 'tool', tool: 'driver', at, mode: 'out', dish: 'dish', along: true, focus: ['main', 'driver', 'dish'] };
  const off = { t: 'move', item: 'cover', open: true, to: rest, focus };
  const on = { t: 'move', item: 'cover', to: 'coverSlot', focus };
  const inside = { t: 'tool', tool: 'driver', at, mode: 'in', along: true, focus: ['main', 'driver', 'dish'] };
  return at.length ? { open: [out, off], close: [on, inside] } : { open: [off], close: [on] };
}

let dust;
export function dusty(ctx, marks, rx = -L) {
  dust ??= dustTexture();
  const parent = ctx.nodes.main, materials = [];
  for (const [i, [x, y, z, size]] of marks.entries()) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size * 0.8).rotateX(rx),
      new THREE.MeshStandardMaterial({ map: dust, transparent: true, opacity: 0.95, depthWrite: false, roughness: 1 }));
    m.renderOrder = 1;
    materials.push(m.material);
    part(ctx, 'dust' + i, m, V(x, y, z), parent);
  }
  const dispose = ctx.dispose;
  ctx.dispose = () => { dispose?.(); materials.forEach(material => material.dispose()); };
}

export const wipe = count => ({
  t: 'rub', item: 'main', tool: 'cloth', dirt: Array.from({ length: count }, (_, i) => 'dust' + i),
  px: 530, directTouch: true, focus: ['main', 'cloth'],
});
export const discard = (item, at = [0, 0.09, 0], atRot) => ({ t: 'remove', item, to: 'tray', at, atRot, focus: ['main', 'tray'] });
export const fit = (item, slot = item + 'Slot', extra = {}) => ({
  t: 'place', items: [item], slots: [slot], focus: ['main', item], ...extra,
});

// A detached panel still occupies bench space during the work inside the case.
export function frameCover(steps) {
  return steps.map(step => ({
    ...step,
    focus: (ctx, E) => {
      const focus = typeof step.focus === 'function' ? step.focus(ctx, E) : step.focus ?? ['main'];
      return [...focus, 'cover'];
    },
  }));
}
