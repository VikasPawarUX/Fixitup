import { THREE } from '../kit.js';

export function screen(width, height, curve = 0.04) {
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 120;
  const ink = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter;
  const geometry = new THREE.PlaneGeometry(width, height, 14, 12);
  const pos = geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), u = x * 2 / width, v = y * 2 / height;
    pos.setXYZ(i, x * (1 - 0.07 * v ** 4), y * (1 - 0.08 * u ** 4),
      curve * Math.max(0, 1 - u ** 2 - v ** 2));
  }
  const mesh = new THREE.Mesh(geometry,
    new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }));
  mesh.userData.fx = true;
  mesh.raycast = () => {};
  const paint = draw => {
    ink.fillStyle = '#171e26';
    ink.fillRect(0, 0, 160, 120);
    draw(ink);
    ink.fillStyle = '#12152026';
    for (let y = 1; y < 120; y += 3) ink.fillRect(0, y, 160, 1);
    texture.needsUpdate = true;
  };
  paint(() => {});
  return { mesh, paint };
}
