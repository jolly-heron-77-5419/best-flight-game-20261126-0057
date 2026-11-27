// Skylane Courier — the lit instruments: altitude, speed, heading, climb,
// throttle, fuel and damage, drawn on the canvas so they are part of every
// frame (and every screenshot) rather than a DOM overlay.

import { clamp, feet, formatTime, knots, terrainHeight } from './config.js';
import { missionObjective } from './missions.js';
import { project } from './world.js';

function chip(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(8, 18, 28, 0.72)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(140, 210, 255, 0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

function bar(ctx, x, y, w, h, frac, color, bg) {
  ctx.fillStyle = bg || 'rgba(255,255,255,0.16)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 4);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x, y, Math.max(0, w * clamp(frac, 0, 1)), h, 4);
  ctx.fill();
}

export function drawHUD(ctx, state, mission, cam, w, h, time) {
  const pad = 12;
  ctx.textBaseline = 'alphabetic';

  // --- top-left: the three numbers a pilot actually flies by
  chip(ctx, pad, pad, 218, 64);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#8fd8ff';
  ctx.font = '600 10px system-ui, sans-serif';
  ctx.fillText('ALTITUDE', pad + 10, pad + 15);
  ctx.fillText('SPEED', pad + 82, pad + 15);
  ctx.fillText('CLIMB', pad + 152, pad + 15);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.fillText(feet(state.altitude) + '', pad + 10, pad + 38);
  ctx.fillText(knots(state.speed) + '', pad + 82, pad + 38);
  const vs = Math.round(state.verticalSpeed * 196);
  ctx.fillStyle = state.verticalSpeed > 1 ? '#7dff9e' : state.verticalSpeed < -3 ? '#ff8a7a' : '#ffffff';
  ctx.fillText((vs >= 0 ? '+' : '') + vs, pad + 152, pad + 38);
  ctx.fillStyle = '#8fd8ff';
  ctx.font = '600 10px system-ui, sans-serif';
  ctx.fillText('ft', pad + 52, pad + 38);
  ctx.fillText('kt', pad + 122, pad + 38);
  ctx.fillText('fpm', pad + 196, pad + 38);

  // --- top-centre: compass strip with the heading lit in the middle
  const cw = 300;
  const cx = w / 2 - cw / 2;
  chip(ctx, cx, pad, cw, 44);
  const heading = state.headingDeg;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(cx, pad, cw, 44, 8);
  ctx.clip();
  ctx.fillStyle = '#8fd8ff';
  ctx.font = '600 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const pxPerDeg = cw / 120;
  for (let d = -60; d <= 60; d += 5) {
    const deg = Math.round((heading + d) / 5) * 5;
    const norm = ((deg % 360) + 360) % 360;
    const sx = w / 2 + ((((deg - heading + 540) % 360) - 180) * pxPerDeg);
    if (sx < cx + 4 || sx > cx + cw - 4) continue;
    const major = norm % 45 === 0;
    ctx.strokeStyle = major ? '#ffffff' : 'rgba(255,255,255,0.45)';
    ctx.lineWidth = major ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(sx, pad + (major ? 8 : 14));
    ctx.lineTo(sx, pad + 24);
    ctx.stroke();
    if (major) {
      const label = norm === 0 ? 'N' : norm === 90 ? 'E' : norm === 180 ? 'S' : norm === 270 ? 'W' : String(norm).padStart(3, '0');
      ctx.fillText(label, sx, pad + 38);
    }
  }
  ctx.restore();
  ctx.fillStyle = '#ffd34d';
  ctx.beginPath();
  ctx.moveTo(w / 2 - 6, pad + 2);
  ctx.lineTo(w / 2 + 6, pad + 2);
  ctx.lineTo(w / 2, pad + 10);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffd34d';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText(Math.round(heading) + '°', w / 2, pad + 58);

  // --- top-right: score, clock and the job in hand
  chip(ctx, w - pad - 218, pad, 218, 64);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#8fd8ff';
  ctx.font = '600 10px system-ui, sans-serif';
  ctx.fillText('SCORE', w - pad - 148, pad + 15);
  ctx.fillText('TIME', w - pad - 76, pad + 15);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.fillText(String(state.score), w - pad - 148, pad + 38);
  ctx.fillText(formatTime(state.time), w - pad - 76, pad + 38);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd34d';
  ctx.font = '600 11px system-ui, sans-serif';
  ctx.fillText(missionObjective(mission, state), w - pad - 208, pad + 57);

  // --- left edge: throttle, fuel, damage
  const bx = pad;
  let by = pad + 84;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#8fd8ff';
  ctx.font = '600 10px system-ui, sans-serif';
  ctx.fillText('THROTTLE', bx, by - 4);
  bar(ctx, bx, by, 130, 10, state.throttle, '#ffd34d');
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.fillText(Math.round(state.throttle * 100) + '%', bx + 138, by + 9);
  by += 30;
  ctx.fillStyle = '#8fd8ff';
  ctx.font = '600 10px system-ui, sans-serif';
  ctx.fillText('FUEL', bx, by - 4);
  bar(ctx, bx, by, 130, 10, state.fuel / 100, state.fuel < 25 ? '#ff5a4e' : '#3ddc78');
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.fillText(Math.round(state.fuel) + '%', bx + 138, by + 9);
  by += 30;
  ctx.fillStyle = '#8fd8ff';
  ctx.font = '600 10px system-ui, sans-serif';
  ctx.fillText('DAMAGE', bx, by - 4);
  bar(ctx, bx, by, 130, 10, state.damage / 100, '#ff5a4e');
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.fillText(Math.round(state.damage) + '%', bx + 138, by + 9);
  by += 26;
  ctx.fillStyle = state.gear ? '#7dff9e' : '#cfe6f5';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.fillText(state.gear ? '● GEAR DOWN' : '○ GEAR UP  (G)', bx, by);

  // --- centre reticle
  const rcx = w / 2;
  const rcy = h * 0.47;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(rcx, rcy, 13, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffd34d';
  ctx.beginPath();
  ctx.arc(rcx, rcy, 2.5, 0, Math.PI * 2);
  ctx.fill();

  // --- off-screen pointer toward the next ring or airfield
  const target = nextTarget(mission, state);
  if (target) {
    const p = project(cam, target.x, target.y, target.z);
    const dist = Math.max(0, Math.round(Math.hypot(target.x - state.x, target.y - state.y, target.z - state.z)));
    if (p && (p.sx < 40 || p.sx > w - 40 || p.sy < 80 || p.sy > h - 80)) {
      const ax = clamp(p.sx, 50, w - 50);
      const ay = clamp(p.sy, 90, h - 90);
      const ang = Math.atan2(p.sy - ay, p.sx - ax);
      ctx.save();
      ctx.translate(ax, ay);
      ctx.rotate(ang);
      ctx.fillStyle = target.fuel ? '#3ddc78' : '#ffd34d';
      ctx.beginPath();
      ctx.moveTo(14, 0);
      ctx.lineTo(-8, -9);
      ctx.lineTo(-4, 0);
      ctx.lineTo(-8, 9);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#ffd34d';
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(dist + 'm', ax, ay + 26);
    }
  }

  // --- warnings, flashing so they cannot be missed
  const warnings = [];
  if (state.stalled) warnings.push(['STALL — NOSE DOWN, POWER UP', '#ff5a4e']);
  if (state.fuel < 25 && state.fuel > 0) warnings.push(['LOW FUEL', '#ff8a3d']);
  if (state.engineOut) warnings.push(['ENGINE OUT — GLIDE TO A RUNWAY', '#ff5a4e']);
  const groundClearance = state.altitude - terrainHeight(state.x, state.z);
  if (!state.onGround && groundClearance < 22 && state.verticalSpeed < -1) warnings.push(['TERRAIN — PULL UP', '#ff5a4e']);
  if (warnings.length && Math.floor(time * 3) % 2 === 0) {
    ctx.textAlign = 'center';
    ctx.font = 'bold 17px system-ui, sans-serif';
    warnings.forEach(([text, color], i) => {
      const wy = h * 0.2 + i * 26;
      const tw = ctx.measureText(text).width + 24;
      chip(ctx, w / 2 - tw / 2, wy - 19, tw, 26);
      ctx.fillStyle = color;
      ctx.fillText(text, w / 2, wy);
    });
  }

  // --- landing guidance on final approach
  if (mission.targetField && !state.onGround) {
    const field = mission.targetField;
    const dist = field.z - state.z;
    if (dist > 0 && dist < 700) {
      ctx.textAlign = 'center';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.fillStyle = '#bfe9ff';
      ctx.fillText(`FINAL: ${field.name} runway ${dist}m ahead — gear ${state.gear ? 'DOWN ✓' : 'UP — press G'}`, w / 2, h - 18);
    }
  }
}

function nextTarget(mission, state) {
  if (mission.rings && mission.rings[mission.nextRing]) {
    const ring = mission.rings[mission.nextRing];
    return { x: ring.x, y: ring.y, z: ring.z, fuel: ring.fuel };
  }
  if (mission.targetField) {
    return { x: 0, y: mission.targetField.elev + 4, z: mission.targetField.z, fuel: false };
  }
  return null;
}
