// Skylane Courier — the aeroplane itself, drawn on canvas: a little red-and-
// cream mail plane in chase view, and a full instrument panel in cockpit view.

import { clamp } from './config.js';

// Chase view: the plane seen from behind and slightly above, banking with the
// roll the pilot commands. px, py is the centre of the fuselage on screen.
export function drawChasePlane(ctx, px, py, size, roll, pitch, throttle, time) {
  ctx.save();
  ctx.translate(px, py + pitch * 26);
  ctx.rotate(roll);
  const s = size; // s ~ wingspan in pixels
  // main wing
  ctx.fillStyle = '#c9402e';
  ctx.beginPath();
  ctx.moveTo(-s * 0.52, s * 0.06);
  ctx.lineTo(-s * 0.46, -s * 0.05);
  ctx.lineTo(s * 0.46, -s * 0.05);
  ctx.lineTo(s * 0.52, s * 0.06);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f5eeda';
  ctx.beginPath();
  ctx.moveTo(-s * 0.34, s * 0.05);
  ctx.lineTo(-s * 0.30, -s * 0.045);
  ctx.lineTo(s * 0.30, -s * 0.045);
  ctx.lineTo(s * 0.34, s * 0.05);
  ctx.closePath();
  ctx.fill();
  // fuselage, tail at the bottom (near the viewer), nose at the top
  const body = ctx.createLinearGradient(0, -s * 0.55, 0, s * 0.42);
  body.addColorStop(0, '#f7f1dd');
  body.addColorStop(1, '#e2d5b4');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(0, -s * 0.58);
  ctx.bezierCurveTo(s * 0.13, -s * 0.5, s * 0.15, -s * 0.1, s * 0.11, s * 0.3);
  ctx.bezierCurveTo(s * 0.09, s * 0.4, -s * 0.09, s * 0.4, -s * 0.11, s * 0.3);
  ctx.bezierCurveTo(-s * 0.15, -s * 0.1, -s * 0.13, -s * 0.5, 0, -s * 0.58);
  ctx.fill();
  // red cheatline along the fuselage
  ctx.strokeStyle = '#c9402e';
  ctx.lineWidth = Math.max(2, s * 0.035);
  ctx.beginPath();
  ctx.moveTo(-s * 0.115, s * 0.16);
  ctx.quadraticCurveTo(-s * 0.12, -s * 0.2, -s * 0.06, -s * 0.48);
  ctx.moveTo(s * 0.115, s * 0.16);
  ctx.quadraticCurveTo(s * 0.12, -s * 0.2, s * 0.06, -s * 0.48);
  ctx.stroke();
  // cockpit windows
  ctx.fillStyle = '#274b63';
  ctx.beginPath();
  ctx.ellipse(0, -s * 0.3, s * 0.075, s * 0.1, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.beginPath();
  ctx.ellipse(-s * 0.025, -s * 0.33, s * 0.02, s * 0.045, 0, 0, Math.PI * 2);
  ctx.fill();
  // tailplane and fin (near the viewer, at the bottom)
  ctx.fillStyle = '#c9402e';
  ctx.beginPath();
  ctx.moveTo(-s * 0.3, s * 0.34);
  ctx.lineTo(-s * 0.26, s * 0.26);
  ctx.lineTo(s * 0.26, s * 0.26);
  ctx.lineTo(s * 0.3, s * 0.34);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(0, s * 0.42);
  ctx.lineTo(-s * 0.09, s * 0.24);
  ctx.lineTo(s * 0.09, s * 0.24);
  ctx.closePath();
  ctx.fill();
  // tail number
  ctx.fillStyle = '#fff';
  ctx.font = `bold ${Math.max(8, Math.floor(s * 0.09))}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('SL-07', 0, s * 0.36);
  // navigation lights: red on the left wingtip, green on the right
  ctx.fillStyle = '#ff3b30';
  ctx.beginPath();
  ctx.arc(-s * 0.5, s * 0.01, Math.max(2, s * 0.028), 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#35e065';
  ctx.beginPath();
  ctx.arc(s * 0.5, s * 0.01, Math.max(2, s * 0.028), 0, Math.PI * 2);
  ctx.fill();
  // propeller: a blurred disc and two blades spinning with the throttle
  const propR = s * 0.3;
  const propY = -s * 0.6;
  ctx.fillStyle = 'rgba(40, 40, 46, 0.16)';
  ctx.beginPath();
  ctx.ellipse(0, propY, propR, propR * 0.32, 0, 0, Math.PI * 2);
  ctx.fill();
  const bladeAngle = time * (6 + throttle * 26);
  ctx.strokeStyle = 'rgba(30, 30, 34, 0.75)';
  ctx.lineWidth = Math.max(2, s * 0.045);
  ctx.beginPath();
  ctx.moveTo(-Math.cos(bladeAngle) * propR, propY - Math.sin(bladeAngle) * propR * 0.32);
  ctx.lineTo(Math.cos(bladeAngle) * propR, propY + Math.sin(bladeAngle) * propR * 0.32);
  ctx.stroke();
  ctx.fillStyle = '#c9402e';
  ctx.beginPath();
  ctx.arc(0, propY, Math.max(3, s * 0.045), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// One round gauge on the panel: a labelled dial with a needle at `value`
// (0..1) and a digital readout underneath.
function gauge(ctx, x, y, r, label, value, readout, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#0d141b';
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#5a6d7d';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.strokeStyle = '#3a4a58';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r * 0.82, Math.sin(a) * r * 0.82);
    ctx.lineTo(Math.cos(a) * r * 0.94, Math.sin(a) * r * 0.94);
    ctx.stroke();
  }
  const a = Math.PI * 0.75 + clamp(value, 0, 1) * Math.PI * 1.5;
  ctx.strokeStyle = color || '#ffd34d';
  ctx.lineWidth = Math.max(2, r * 0.09);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(Math.cos(a) * r * 0.72, Math.sin(a) * r * 0.72);
  ctx.stroke();
  ctx.fillStyle = '#eaf4ff';
  ctx.beginPath();
  ctx.arc(0, 0, Math.max(2, r * 0.08), 0, Math.PI * 2);
  ctx.fill();
  ctx.font = `600 ${Math.max(9, Math.floor(r * 0.28))}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#8fd8ff';
  ctx.fillText(label, 0, r * 0.62);
  if (readout !== undefined) {
    ctx.font = `bold ${Math.max(10, Math.floor(r * 0.34))}px system-ui, sans-serif`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(readout, 0, r * 1.35);
  }
  ctx.restore();
}

// Cockpit view: the world through the windscreen above, and a lit panel of
// instruments below — attitude, altitude, airspeed, heading, fuel, climb.
export function drawCockpit(ctx, w, h, state, time) {
  const panelH = h * 0.34;
  const panelY = h - panelH;
  // glareshield and panel
  ctx.fillStyle = '#101820';
  ctx.beginPath();
  ctx.moveTo(0, panelY + 26);
  ctx.quadraticCurveTo(w / 2, panelY - 14, w, panelY + 26);
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
  ctx.fillRect(0, panelY + 26, w, 3);
  // windscreen pillars
  ctx.fillStyle = '#0a0f14';
  ctx.beginPath();
  ctx.moveTo(w * 0.3, 0);
  ctx.lineTo(w * 0.36, panelY + 20);
  ctx.lineTo(w * 0.3, panelY + 20);
  ctx.lineTo(w * 0.24, 0);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(w * 0.7, 0);
  ctx.lineTo(w * 0.64, panelY + 20);
  ctx.lineTo(w * 0.7, panelY + 20);
  ctx.lineTo(w * 0.76, 0);
  ctx.closePath();
  ctx.fill();
  // nose and spinning prop over the windscreen
  ctx.fillStyle = '#e2d5b4';
  ctx.beginPath();
  ctx.ellipse(w / 2, panelY + 22, w * 0.045, 16, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  const propR = Math.min(w, h) * 0.075;
  const bladeAngle = time * (6 + state.throttle * 26);
  ctx.strokeStyle = 'rgba(30, 30, 34, 0.6)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(w / 2 - Math.cos(bladeAngle) * propR, panelY + 6 - Math.sin(bladeAngle) * propR * 0.3);
  ctx.lineTo(w / 2 + Math.cos(bladeAngle) * propR, panelY + 6 + Math.sin(bladeAngle) * propR * 0.3);
  ctx.stroke();
  ctx.fillStyle = 'rgba(40, 40, 46, 0.12)';
  ctx.beginPath();
  ctx.ellipse(w / 2, panelY + 6, propR, propR * 0.3, 0, 0, Math.PI * 2);
  ctx.fill();

  const r = Math.min(w, h) * 0.062;
  const cy = panelY + panelH * 0.52;
  const gap = r * 2.5;
  const cx0 = w / 2 - gap * 1.5;

  // attitude indicator: a ball that rolls and pitches with the plane
  ctx.save();
  ctx.translate(cx0 - gap * 0.5, cy);
  ctx.fillStyle = '#0d141b';
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.92, 0, Math.PI * 2);
  ctx.clip();
  ctx.rotate(state.roll);
  ctx.translate(0, state.pitch * r * 1.4);
  ctx.fillStyle = '#3f8fd2';
  ctx.fillRect(-r, -r * 2, r * 2, r * 2);
  ctx.fillStyle = '#8a6b45';
  ctx.fillRect(-r, 0, r * 2, r * 2);
  ctx.fillStyle = '#fff';
  ctx.fillRect(-r, -1, r * 2, 2);
  ctx.restore();
  ctx.strokeStyle = '#5a6d7d';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffd34d';
  ctx.beginPath();
  ctx.moveTo(-r * 0.3, 0);
  ctx.lineTo(r * 0.3, 0);
  ctx.lineTo(0, r * 0.16);
  ctx.closePath();
  ctx.fill();
  ctx.font = `600 ${Math.max(9, Math.floor(r * 0.28))}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#8fd8ff';
  ctx.fillText('ATTITUDE', 0, r * 1.45);
  ctx.restore();

  gauge(ctx, cx0 + gap * 0.5, cy, r, 'AIRSPEED', state.speed / 96, Math.round(state.speed * 1.944) + ' kt', '#59d6ff');
  gauge(ctx, cx0 + gap * 1.5, cy, r, 'ALTITUDE', clamp(state.altitude / 300, 0, 1), Math.round(state.altitude * 3.281) + ' ft', '#ffd34d');
  gauge(ctx, cx0 + gap * 2.5, cy, r, 'HEADING', state.headingDeg / 360, Math.round(state.headingDeg) + '°', '#7dff9e');
  gauge(ctx, cx0 + gap * 3.5, cy, r, 'FUEL', state.fuel / 100, Math.round(state.fuel) + '%', state.fuel < 25 ? '#ff5a4e' : '#3ddc78');
  gauge(ctx, cx0 + gap * 4.5, cy, r, 'CLIMB', clamp(0.5 + state.verticalSpeed / 16, 0, 1), (state.verticalSpeed >= 0 ? '+' : '') + Math.round(state.verticalSpeed * 196) + ' fpm', '#ff9de2');
}
