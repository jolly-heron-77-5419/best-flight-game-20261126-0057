// Skylane Courier — deterministic screenshot staging. The maker takes the
// screenshots by opening the game with ?shot=start, ?shot=play or ?shot=land:
// each one freezes the same moment, so the shot is a real render of the game.

import { AIRFIELDS, RUNWAY } from './config.js';

// Returns the shot mode from the URL, or null for normal play.
export function shotMode() {
  const shot = new URLSearchParams(window.location.search).get('shot');
  return shot === 'start' || shot === 'play' || shot === 'land' ? shot : null;
}

// Put the game into the staged moment for this shot. Called once at boot,
// before the first frame is drawn.
export function applyShot(game, mode) {
  if (mode === 'start') {
    game.startMission('ringrun', { silent: true });
    game.mode = 'menu';
    game.state.speed = 0;
    game.state.throttle = 0.3;
    game.state.y = RUNWAY.elev + 1.2;
    game.state.z = -60;
    game.state.onGround = true;
    game.showMenu();
    // Slide the menu left so the parked plane and its runway stay visible
    // on the right of the frame instead of hiding behind the panel.
    const menu = document.getElementById('menu');
    menu.style.left = '24%';
    menu.style.width = '560px';
    game.frozen = true;
    game.frozenTime = 6.5;
    return;
  }
  if (mode === 'play') {
    game.startMission('ringrun', { silent: true });
    game.hideOverlays();
    const ring = game.mission.rings[3];
    game.state.x = ring.x;
    game.state.y = ring.y + 2;
    game.state.z = ring.z - 60;
    game.state.heading = 0;
    game.state.speed = 68;
    game.state.throttle = 0.72;
    game.state.pitch = 0.03;
    game.state.roll = 0.1;
    game.state.fuel = 78;
    game.state.score = 350;
    game.state.time = 64;
    game.state.onGround = false;
    game.mission.nextRing = 3;
    game.frozen = true;
    game.frozenTime = 6.5;
    return;
  }
  if (mode === 'land') {
    game.startMission('courier', { silent: true });
    game.hideOverlays();
    const field = AIRFIELDS[1];
    // Offset a touch right of the centreline so the runway itself stays
    // visible beside the plane instead of hiding directly behind it.
    game.state.x = 6;
    game.state.y = field.elev + 22;
    game.state.z = field.z - 200;
    game.state.heading = -0.03;
    game.state.speed = 46;
    game.state.throttle = 0.34;
    game.state.pitch = -0.07;
    game.state.roll = 0.02;
    game.state.gear = true;
    game.state.fuel = 54;
    game.state.score = 1150;
    game.state.time = 186;
    game.state.onGround = false;
    game.mission.nextRing = 2;
    game.frozen = true;
    game.frozenTime = 6.5;
  }
}
