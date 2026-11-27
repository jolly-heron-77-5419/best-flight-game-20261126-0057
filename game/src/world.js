// Skylane Courier — the valley itself: sky, terrain, river, runway, trees,
// houses, clouds, birds and the gold rings. All of it is drawn on a 2D canvas
// with a small perspective projector, so the game needs no 3D library.

import { AIRFIELDS, RUNWAY, clamp, lerp, mulberry32, riverX, smoothstep, terrainHeight } from './config.js';

// Project a world point into screen space. Returns { sx, sy, s } where s is
// pixels-per-metre at that depth, or null when the point is behind the camera.
export function project(cam, wx, wy, wz) {
  const dx = wx - cam.x;
  const dy = wy - cam.y;
  const dz = wz - cam.z;
  const syaw = Math.sin(cam.yaw);
  const cyaw = Math.cos(cam.yaw);
  const along = dx * syaw + dz * cyaw;
  const right = dx * cyaw - dz * syaw;
  if (along < 3) return null;
  const cp = Math.cos(cam.pitch);
  const sp = Math.sin(cam.pitch);
  const forward = along * cp + dy * sp;
  if (forward < 3) return null;
  const up = dy * cp - along * sp;
  const s = cam.focal / forward;
  return { sx: cam.cx + right * s, sy: cam.cy - up * s, s };
}

// Fixed scenery, laid out once from a seed so every flight sees one valley.
export function buildScenery() {
  const rand = mulberry32(20261126);
  const trees = [];
  for (let i = 0; i < 300; i++) {
    const z = rand() * 5800;
    const side = rand() < 0.5 ? -1 : 1;
    const x = side * (26 + rand() * 130);
    const h = terrainHeight(x, z);
    if (h > 105) continue;
    trees.push({ x, z, y: h, size: 6 + rand() * 6, shade: rand() });
  }
  const houses = [];
  for (const field of AIRFIELDS) {
    for (let i = 0; i < 4; i++) {
      const x = (rand() < 0.5 ? -1 : 1) * (20 + rand() * 14);
      const z = field.z - 60 + rand() * 150;
      houses.push({ x, z, y: terrainHeight(x, z), w: 7 + rand() * 4, h: 4 + rand() * 2, warm: rand() < 0.6 });
    }
  }
  const clouds = [];
  for (let i = 0; i < 26; i++) {
    clouds.push({
      x: (rand() - 0.5) * 420,
      y: 150 + rand() * 120,
      z: rand() * 5800,
      r: 22 + rand() * 30,
    });
  }
  const birds = [];
  for (let i = 0; i < 6; i++) {
    birds.push({ x: (rand() - 0.5) * 120, y: 55 + rand() * 70, z: 300 + rand() * 4200, phase: rand() * 6.28, speed: 0.05 + rand() * 0.05 });
  }
  return { trees, houses, clouds, birds };
}

function groundColor(x, z, h) {
  if (h > 96) return '#e8eef2'; // snow
  if (h > 62) return '#8d8172'; // rock
  if (h > 46) return '#7d8f5a'; // high grass
  // patchwork fields in the valley floor
  const patch = (Math.floor(x / 46) + Math.floor(z / 46)) % 2 === 0;
  if (Math.abs(x - riverX(z)) < 7) return '#3f8fd2'; // the river
  return patch ? '#69a94b' : '#7cbd58';
}

// The ground, drawn far-to-near as textured quads between depth slices.
export function drawTerrain(ctx, cam, w, h) {
  const sliceStep = 16;
  const farZ = cam.z + 470;
  const nearZ = cam.z - 24;
  const slices = [];
  for (let z = farZ; z > nearZ; z -= sliceStep) slices.push(z);
  // Each slice holds one projected point per x sample.
  const xs = [];
  for (let x = -170; x <= 170; x += 10) xs.push(x);
  const projected = slices.map((z) => xs.map((x) => {
    const y = terrainHeight(x, z);
    return { p: project(cam, x, y, z), y };
  }));
  for (let i = 0; i < slices.length - 1; i++) {
    const zFar = slices[i];
    const zNear = slices[i + 1];
    for (let j = 0; j < xs.length - 1; j++) {
      const a = projected[i][j].p;
      const b = projected[i][j + 1].p;
      const c = projected[i + 1][j + 1].p;
      const d = projected[i + 1][j].p;
      if (!a || !b || !c || !d) continue;
      const xMid = xs[j] + 5;
      const hMid = (projected[i][j].y + projected[i + 1][j].y) / 2;
      let color = groundColor(xMid, (zFar + zNear) / 2, hMid);
      // The runway: flat asphalt with dashes and edge lines.
      const field = AIRFIELDS.find((f) => Math.abs((zFar + zNear) / 2 - f.z) < RUNWAY.length / 2);
      if (field && Math.abs(xMid) < RUNWAY.width / 2 + 1) {
        color = '#3c4148';
        if (Math.abs(xMid) < 1 && Math.floor(((zFar + zNear) / 2) / 18) % 2 === 0) color = '#f2f2f2';
        if (Math.abs(xMid) > RUNWAY.width / 2 - 1.4) color = '#dfe3e6';
      }
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(a.sx, a.sy);
      ctx.lineTo(b.sx, b.sy);
      ctx.lineTo(c.sx, c.sy);
      ctx.lineTo(d.sx, d.sy);
      ctx.closePath();
      ctx.fill();
    }
  }
  // Fill below the nearest visible slice down to the bottom of the screen:
  // the ground carries on under the camera, and without this the sky would
  // show through in a band along the bottom edge.
  for (let i = slices.length - 1; i >= 0; i--) {
    const pts = projected[i].map((e) => e.p).filter(Boolean);
    if (pts.length < xs.length / 2) continue;
    const gy = terrainHeight(cam.x, cam.z);
    let color = groundColor(cam.x, cam.z, gy);
    const field = AIRFIELDS.find((f) => Math.abs(cam.z - f.z) < RUNWAY.length / 2);
    if (field && Math.abs(cam.x) < RUNWAY.width / 2 + 1) color = '#3c4148';
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(pts[0].sx, pts[0].sy);
    for (const p of pts) ctx.lineTo(p.sx, p.sy);
    ctx.lineTo(pts[pts.length - 1].sx, h + 4);
    ctx.lineTo(pts[0].sx, h + 4);
    ctx.closePath();
    ctx.fill();
    break;
  }
}

export function drawSky(ctx, cam, w, h, time) {
  const horizon = cam.cy + cam.pitch * cam.focal * 0.9;
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#2f6fb4');
  grad.addColorStop(0.45, '#7ec8e3');
  grad.addColorStop(0.62, '#cfeefb');
  grad.addColorStop(1, '#dcefd8');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  // Sun, fixed in the west so the light always reads the same way.
  const sunAngle = 2.4 - cam.yaw;
  const sunX = cam.cx + Math.sin(sunAngle) * w * 0.62;
  const sunY = horizon - 150 - Math.sin(time * 0.05) * 4;
  const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 120);
  glow.addColorStop(0, 'rgba(255, 246, 200, 0.95)');
  glow.addColorStop(0.25, 'rgba(255, 232, 150, 0.55)');
  glow.addColorStop(1, 'rgba(255, 232, 150, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(sunX - 130, sunY - 130, 260, 260);
  ctx.fillStyle = '#fff6c8';
  ctx.beginPath();
  ctx.arc(sunX, sunY, 26, 0, Math.PI * 2);
  ctx.fill();
  // Two distant ridge lines, sliding with heading for parallax.
  const ridgeY = horizon + 6;
  for (let layer = 0; layer < 2; layer++) {
    const amp = layer === 0 ? 66 : 40;
    const base = ridgeY + layer * 26;
    const shift = (cam.yaw * (layer === 0 ? 90 : 170)) % (w * 0.5);
    ctx.fillStyle = layer === 0 ? 'rgba(74, 96, 128, 0.85)' : 'rgba(96, 122, 148, 0.75)';
    ctx.beginPath();
    ctx.moveTo(-20, h);
    for (let sx = -20; sx <= w + 20; sx += 24) {
      const n = Math.sin((sx + shift) * 0.011 + layer * 9) * 0.6 + Math.sin((sx + shift) * 0.027 + layer * 4) * 0.4;
      ctx.lineTo(sx, base - (n * 0.5 + 0.5) * amp);
    }
    ctx.lineTo(w + 20, h);
    ctx.closePath();
    ctx.fill();
  }
}

export function drawClouds(ctx, cam, scenery) {
  for (const cloud of scenery.clouds) {
    const p = project(cam, cloud.x, cloud.y, cloud.z);
    if (!p) continue;
    const rx = clamp(cloud.r * p.s, 10, 150);
    const ry = rx * 0.36;
    if (p.sx < -rx || p.sx > cam.cx * 2 + rx) continue;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.beginPath();
    ctx.ellipse(p.sx, p.sy, rx, ry, 0, 0, Math.PI * 2);
    ctx.ellipse(p.sx - rx * 0.55, p.sy + ry * 0.18, rx * 0.6, ry * 0.8, 0, 0, Math.PI * 2);
    ctx.ellipse(p.sx + rx * 0.55, p.sy + ry * 0.18, rx * 0.62, ry * 0.8, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawTrees(ctx, cam, scenery) {
  const near = scenery.trees
    .map((t) => ({ t, p: project(cam, t.x, t.y, t.z) }))
    .filter((e) => e.p && e.p.s > 0.4)
    .sort((a, b) => b.p.s - a.p.s);
  for (const { t, p } of near) {
    const size = t.size * p.s;
    if (size < 2.5) continue;
    const green = t.shade < 0.5 ? '#2e6b34' : '#3a7d3f';
    ctx.fillStyle = '#6b4a2f';
    ctx.fillRect(p.sx - Math.max(1, size * 0.06), p.sy - size * 0.3, Math.max(2, size * 0.12), size * 0.3);
    ctx.fillStyle = green;
    ctx.beginPath();
    ctx.moveTo(p.sx, p.sy - size);
    ctx.lineTo(p.sx - size * 0.42, p.sy - size * 0.22);
    ctx.lineTo(p.sx + size * 0.42, p.sy - size * 0.22);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(p.sx, p.sy - size * 0.78);
    ctx.lineTo(p.sx - size * 0.32, p.sy - size * 0.08);
    ctx.lineTo(p.sx + size * 0.32, p.sy - size * 0.08);
    ctx.closePath();
    ctx.fill();
  }
}

export function drawHouses(ctx, cam, scenery) {
  for (const house of scenery.houses) {
    const p = project(cam, house.x, house.y, house.z);
    if (!p || p.s < 0.5) continue;
    const wpx = house.w * p.s;
    const hpx = house.h * p.s;
    if (wpx < 3) continue;
    ctx.fillStyle = house.warm ? '#e8d9b0' : '#dfe6ea';
    ctx.fillRect(p.sx - wpx / 2, p.sy - hpx, wpx, hpx);
    ctx.fillStyle = '#a34d3a';
    ctx.beginPath();
    ctx.moveTo(p.sx - wpx / 2 - 1, p.sy - hpx);
    ctx.lineTo(p.sx, p.sy - hpx * 1.55);
    ctx.lineTo(p.sx + wpx / 2 + 1, p.sy - hpx);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffd76a';
    ctx.fillRect(p.sx - wpx * 0.22, p.sy - hpx * 0.6, Math.max(2, wpx * 0.14), Math.max(2, hpx * 0.24));
  }
}

export function drawBirds(ctx, cam, scenery, time) {
  for (const bird of scenery.birds) {
    const bx = bird.x + Math.sin(time * bird.speed + bird.phase) * 40;
    const p = project(cam, bx, bird.y + Math.sin(time * 0.7 + bird.phase) * 4, bird.z);
    if (!p) continue;
    const span = clamp(7 * p.s, 3, 18);
    if (span < 4) continue;
    const flap = Math.sin(time * 7 + bird.phase) * span * 0.4;
    ctx.strokeStyle = 'rgba(40, 40, 44, 0.7)';
    ctx.lineWidth = Math.max(1, span * 0.12);
    ctx.beginPath();
    ctx.moveTo(p.sx - span, p.sy - flap);
    ctx.lineTo(p.sx, p.sy);
    ctx.lineTo(p.sx + span, p.sy - flap);
    ctx.stroke();
  }
}

// Airfield furniture: windsock, hangar and beacon lights beside each runway.
export function drawAirfieldProps(ctx, cam) {
  for (const field of AIRFIELDS) {
    const sock = project(cam, 12, terrainHeight(12, field.z - 40) + 7, field.z - 40);
    if (sock) {
      const pole = 7 * sock.s;
      // the pole stays a few pixels wide however close it is; a width that
      // scaled with distance turned it into a billboard up close
      ctx.strokeStyle = '#3a3a3a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(sock.sx, sock.sy);
      ctx.lineTo(sock.sx, sock.sy - pole);
      ctx.stroke();
      const coneW = Math.min(pole * 0.55, 26);
      ctx.fillStyle = '#ff7a1a';
      ctx.beginPath();
      ctx.moveTo(sock.sx, sock.sy - pole);
      ctx.lineTo(sock.sx + coneW, sock.sy - pole + pole * 0.18);
      ctx.lineTo(sock.sx, sock.sy - pole + pole * 0.32);
      ctx.closePath();
      ctx.fill();
    }
    const hangar = project(cam, -20, terrainHeight(-20, field.z + 30), field.z + 30);
    if (hangar) {
      const wpx = 16 * hangar.s;
      const hpx = 7 * hangar.s;
      if (wpx > 4) {
        ctx.fillStyle = '#7d8a96';
        ctx.fillRect(hangar.sx - wpx / 2, hangar.sy - hpx, wpx, hpx);
        ctx.fillStyle = '#5d6a76';
        ctx.beginPath();
        ctx.moveTo(hangar.sx - wpx / 2, hangar.sy - hpx);
        ctx.lineTo(hangar.sx, hangar.sy - hpx * 1.6);
        ctx.lineTo(hangar.sx + wpx / 2, hangar.sy - hpx);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ffd34d';
        ctx.font = `bold ${Math.max(8, Math.floor(hpx * 0.42))}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText(field.name.toUpperCase(), hangar.sx, hangar.sy - hpx * 1.75);
      }
    }
  }
}

export function drawRings(ctx, cam, rings, nextIndex, time) {
  for (let i = 0; i < rings.length; i++) {
    const ring = rings[i];
    if (ring.passed) continue;
    const p = project(cam, ring.x, ring.y, ring.z);
    if (!p) continue;
    const isNext = i === nextIndex;
    const radius = ring.r * p.s;
    if (radius < 3) continue;
    const pulse = isNext ? 1 + 0.05 * Math.sin(time * 4) : 1;
    const r = radius * pulse;
    // faint tether down to the ground so the ring's height reads at a glance
    const ground = project(cam, ring.x, terrainHeight(ring.x, ring.z), ring.z);
    if (ground) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.setLineDash([4, 7]);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(p.sx, p.sy + r);
      ctx.lineTo(ground.sx, ground.sy);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    const color = ring.fuel ? '#3ddc78' : isNext ? '#ffd34d' : '#bfe9ff';
    ctx.lineWidth = clamp(r * 0.09, 2.5, 11);
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.35;
    ctx.beginPath();
    ctx.arc(p.sx, p.sy, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.arc(p.sx, p.sy, r, 0, Math.PI * 2);
    ctx.stroke();
    // chevrons on the ring so it reads as a gate, not a halo
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.85;
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + time * 0.25;
      ctx.beginPath();
      ctx.arc(p.sx + Math.cos(a) * r, p.sy + Math.sin(a) * r, clamp(r * 0.05, 1.5, 5), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (isNext) {
      const dist = Math.max(0, Math.round(ring.z - cam.z));
      ctx.font = `bold ${Math.max(11, Math.floor(clamp(r * 0.16, 11, 20)))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffd34d';
      ctx.fillText((ring.fuel ? 'FUEL ' : 'NEXT ') + dist + 'm', p.sx, p.sy - r - 10);
    }
  }
}
