// Skylane Courier — the game itself: boot, the frame loop, the camera, the
// menus, and the rules that turn physics events into a scored flight.

import { SoundEngine } from './audio.js';
import { RUNWAY, clamp, formatTime, terrainHeight } from './config.js';
import { drawHUD } from './hud.js';
import { Input } from './input.js';
import { advanceCourier, buildMission, checkMissionComplete, topUpFreeFlight } from './missions.js';
import { createFlight, stepFlight } from './physics.js';
import { drawChasePlane, drawCockpit } from './plane.js';
import { applyShot, shotMode } from './shots.js';
import { buildScenery, drawAirfieldProps, drawBirds, drawClouds, drawHouses, drawRings, drawSky, drawTerrain, drawTrees, project } from './world.js';

const $ = (id) => document.getElementById(id);

class Game {
  constructor() {
    this.canvas = $('game');
    this.ctx = this.canvas.getContext('2d');
    this.w = 0;
    this.h = 0;
    this.dpr = 1;
    this.input = new Input(this.canvas);
    this.sound = new SoundEngine();
    this.scenery = buildScenery();
    this.mode = 'menu'; // menu | flying | paused | over
    this.cameraMode = 'chase'; // chase | cockpit
    // Deep link for testing the cockpit: ?cam=cockpit starts in cockpit view.
    if (new URLSearchParams(window.location.search).get('cam') === 'cockpit') {
      this.cameraMode = 'cockpit';
    }
    this.mission = buildMission('ringrun');
    this.state = createFlight('ringrun');
    this.cam = { x: 0, y: 20, z: -80, yaw: 0, pitch: 0, focal: 700, cx: 640, cy: 360 };
    this.time = 0;
    this.last = 0;
    this.frozen = false;
    this.frozenTime = 0;
    this.toastUntil = 0;
    this.prevStalled = false;
    this.best = this.loadBest();
    this.shot = shotMode();
    this.resize();
    window.addEventListener('resize', () => this.resize());
    this.wireMenu();
    this.render(); // a frame exists even before the first animation tick
    requestAnimationFrame((t) => this.loop(t));
    if (this.shot) applyShot(this, this.shot);
  }

  loadBest() {
    try {
      return JSON.parse(localStorage.getItem('skylane-best') || '{}');
    } catch {
      return {};
    }
  }

  saveBest() {
    try {
      localStorage.setItem('skylane-best', JSON.stringify(this.best));
    } catch {
      // private mode or a host that forbids storage: bests just don't persist
    }
  }

  resize() {
    this.dpr = Math.min(1.75, window.devicePixelRatio || 1);
    this.w = window.innerWidth;
    this.h = window.innerHeight;
    this.canvas.width = Math.floor(this.w * this.dpr);
    this.canvas.height = Math.floor(this.h * this.dpr);
  }

  wireMenu() {
    $('m-ringrun').addEventListener('click', () => this.startMission('ringrun'));
    $('m-courier').addEventListener('click', () => this.startMission('courier'));
    $('m-free').addEventListener('click', () => this.startMission('free'));
    $('playBtn').addEventListener('click', () => this.startMission('ringrun'));
    $('howBtn').addEventListener('click', () => $('howLine').classList.toggle('hidden'));
    $('againBtn').addEventListener('click', () => this.startMission(this.mission.kind));
    $('menuBtn').addEventListener('click', () => this.showMenu());
    $('resumeBtn').addEventListener('click', () => this.togglePause(false));
    $('quitBtn').addEventListener('click', () => this.showMenu());
    this.updateBestLine();
  }

  updateBestLine() {
    const parts = [];
    for (const [kind, v] of Object.entries(this.best)) {
      parts.push(`${v.name}: ${v.score} pts${v.time ? ' in ' + formatTime(v.time) : ''}`);
    }
    $('bestLine').textContent = parts.length
      ? 'Best on this computer — ' + parts.join(' · ')
      : 'Best flights are saved on this computer.';
  }

  showMenu() {
    this.mode = 'menu';
    this.sound.update(0, 0, false);
    const menu = $('menu');
    menu.style.left = '';
    menu.style.width = '';
    menu.classList.remove('hidden');
    $('end').classList.add('hidden');
    $('pause').classList.add('hidden');
    this.updateBestLine();
  }

  hideOverlays() {
    $('menu').classList.add('hidden');
    $('end').classList.add('hidden');
    $('pause').classList.add('hidden');
  }

  startMission(kind, opts) {
    const options = opts || {};
    this.mission = buildMission(kind);
    this.state = createFlight(kind);
    this.mode = 'flying';
    this.hideOverlays();
    if (!options.silent) {
      this.sound.ensure();
      this.sound.click();
      this.toast(this.mission.briefing, 5200);
      $('status').textContent = this.mission.name + ' started. ' + this.mission.briefing;
    }
  }

  toast(text, ms) {
    const el = $('toast');
    el.textContent = text;
    el.classList.remove('hidden');
    this.toastUntil = this.time + (ms || 2600) / 1000;
  }

  togglePause(force) {
    const toPause = force !== undefined ? force : this.mode === 'flying';
    if (toPause && this.mode === 'flying') {
      this.mode = 'paused';
      $('pause').classList.remove('hidden');
      this.sound.update(0, 0, false);
    } else if (!toPause && this.mode === 'paused') {
      this.mode = 'flying';
      $('pause').classList.add('hidden');
    }
  }

  endFlight(title, sub, statsHtml) {
    this.mode = 'over';
    $('endTitle').textContent = title;
    $('endSub').textContent = sub;
    $('endStats').innerHTML = statsHtml;
    $('end').classList.remove('hidden');
    this.sound.update(0, 0, false);
    const key = this.mission.kind;
    const prev = this.best[key];
    if (!prev || this.state.score > prev.score) {
      this.best[key] = { name: this.mission.name, score: this.state.score, time: Math.round(this.state.time) };
      this.saveBest();
    }
  }

  handleEvents(events) {
    for (const ev of events) {
      if (ev.type === 'ring') {
        this.sound.ringChime(ev.perfect);
        this.toast(
          ev.refuel
            ? `⛽ Fuel ring! +${ev.points} pts, tank topped up`
            : ev.perfect
              ? `◎ Perfect centre! +${ev.points} pts`
              : `◉ Ring! +${ev.points} pts`,
          1800,
        );
      } else if (ev.type === 'missed') {
        this.toast('Ring missed — keep flying, the next one is ahead.', 1800);
      } else if (ev.type === 'landed') {
        this.sound.successFanfare();
        this.toast(
          ev.soft
            ? `🛬 Butter-smooth landing at ${ev.field.name}! +${ev.bonus} pts`
            : `🛬 Down at ${ev.field.name}! +${ev.bonus} pts`,
          3200,
        );
      } else if (ev.type === 'stopped') {
        if (this.mission.kind === 'courier' && ev.field) {
          const before = this.mission.targetField;
          advanceCourier(this.mission, ev.field);
          this.state.fuel = 100;
          this.state.deliveries = this.mission.deliveriesDone.length;
          if (this.mission.complete) {
            const done = checkMissionComplete(this.mission, this.state);
            this.state.score += done.timeBonus;
            this.endFlight(
              'All mail delivered!',
              'Three airfields, three happy postmasters.',
              `<b>Score:</b> ${this.state.score} (incl. ${done.timeBonus} time bonus)<br>` +
              `<b>Time:</b> ${formatTime(this.state.time)} &nbsp; <b>Landings:</b> ${this.state.landings}<br>` +
              `<b>Rings:</b> ${this.state.ringsHit} &nbsp; <b>Fuel left:</b> ${Math.round(this.state.fuel)}%`,
            );
          } else {
            this.toast(`📬 Mail delivered at ${ev.field.name}! Tank refuelled — next: ${this.mission.targetField.name}.`, 4200);
            this.state.status = 'flying';
          }
        } else {
          this.state.status = 'flying';
        }
      } else if (ev.type === 'hard') {
        this.sound.thud();
        this.toast('⚠ ' + ev.reason + ` Damage ${Math.round(this.state.damage)}%.`, 2600);
      } else if (ev.type === 'gear-warning') {
        this.toast(`⚠ ${ev.field.name} ahead — lower the gear (G) before landing!`, 3000);
      } else if (ev.type === 'fuel-empty') {
        this.toast('⛽ Tank empty! Glide to the nearest runway.', 4000);
      } else if (ev.type === 'crash') {
        this.sound.thud();
        this.endFlight(
          'Crashed.',
          ev.reason || 'The flight ended in the scenery.',
          `<b>Score:</b> ${this.state.score}<br>` +
          `<b>Time:</b> ${formatTime(this.state.time)} &nbsp; <b>Rings:</b> ${this.state.ringsHit}<br>` +
          `The mail plane can be rebuilt. The mail cannot. Fly again?`,
        );
      } else if (ev.type === 'outoffuel') {
        this.endFlight(
          'Out of fuel.',
          ev.reason,
          `<b>Score:</b> ${this.state.score}<br><b>Time:</b> ${formatTime(this.state.time)} &nbsp; <b>Rings:</b> ${this.state.ringsHit}`,
        );
      }
    }
    // a finished ring run is a result the moment the last hoop is flown
    if (this.mode === 'flying' && !this.mission.complete) {
      const done = checkMissionComplete(this.mission, this.state);
      if (done.complete) {
        this.state.score += done.timeBonus;
        this.sound.successFanfare();
        this.endFlight(
          'Ring Run complete!',
          'All twelve rings, flown clean.',
          `<b>Score:</b> ${this.state.score} (incl. ${done.timeBonus} time bonus)<br>` +
          `<b>Time:</b> ${formatTime(this.state.time)} &nbsp; <b>Rings:</b> ${this.state.ringsHit} hit, ${this.state.ringsMissed} missed<br>` +
          `Land back at Meadowfield to make it official — or fly again for a faster time.`,
        );
      }
    }
  }

  updateCamera() {
    const s = this.state;
    if (this.cameraMode === 'cockpit') {
      this.cam.x = s.x + Math.sin(s.heading) * 2.2;
      this.cam.z = s.z + Math.cos(s.heading) * 2.2;
      this.cam.y = s.y + 1.5;
      this.cam.yaw = s.heading;
      this.cam.pitch = s.pitch;
    } else {
      this.cam.x = s.x - Math.sin(s.heading) * 15;
      this.cam.z = s.z - Math.cos(s.heading) * 15;
      this.cam.y = s.y + 4.6 - Math.sin(s.pitch) * 6;
      this.cam.yaw = s.heading;
      this.cam.pitch = s.pitch * 0.55;
    }
    this.cam.focal = Math.min(this.w, this.h) * 0.92;
    this.cam.cx = this.w / 2;
    this.cam.cy = this.h * 0.47;
    // On the title screen the camera drifts gently, so the valley behind the
    // menu feels alive instead of frozen.
    if (this.mode === 'menu' && !this.frozen) {
      this.cam.yaw = Math.sin(this.time * 0.06) * 0.1;
      this.cam.pitch = 0.02;
    }
  }

  render() {
    const ctx = this.ctx;
    const t = this.frozen ? this.frozenTime : this.time;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.updateCamera();
    const { w, h } = this;
    drawSky(ctx, this.cam, w, h, t);
    drawTerrain(ctx, this.cam, w, h);
    drawClouds(ctx, this.cam, this.scenery);
    drawHouses(ctx, this.cam, this.scenery);
    drawAirfieldProps(ctx, this.cam);
    drawTrees(ctx, this.cam, this.scenery);
    drawBirds(ctx, this.cam, this.scenery, t);
    drawRings(ctx, this.cam, this.mission.rings, this.mission.nextRing, t);
    // the plane's shadow on the ground below, so height reads at a glance
    if (this.mode !== 'menu' || this.shot === 'start') {
      const ground = project(this.cam, this.state.x, terrainHeight(this.state.x, this.state.z) + 0.6, this.state.z);
      if (ground && this.cameraMode === 'chase') {
        const rx = clamp(9 * ground.s, 4, 90);
        ctx.fillStyle = 'rgba(10, 20, 10, 0.28)';
        ctx.beginPath();
        ctx.ellipse(ground.sx, ground.sy, rx, rx * 0.32, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (this.cameraMode === 'cockpit') {
      drawCockpit(ctx, w, h, this.state, t);
    } else if (this.mode !== 'menu' || this.shot) {
      drawChasePlane(ctx, w / 2, h * 0.62, Math.min(w, h) * 0.24, this.state.roll, this.state.pitch, this.state.throttle, t);
    }
    if (this.mode === 'flying' || this.mode === 'paused' || this.mode === 'over' || this.shot === 'play' || this.shot === 'land') {
      drawHUD(ctx, this.state, this.mission, this.cam, w, h, t);
    }
    // soft vignette so the frame feels like a photograph, not a spreadsheet
    const vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.45, w / 2, h / 2, Math.max(w, h) * 0.75);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,10,20,0.22)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);
    if (this.toastUntil && t > this.toastUntil) {
      $('toast').classList.add('hidden');
      this.toastUntil = 0;
    }
  }

  loop(timestamp) {
    requestAnimationFrame((t) => this.loop(t));
    const now = timestamp / 1000;
    let dt = this.last ? clamp(now - this.last, 0, 0.05) : 0.016;
    this.last = now;
    if (this.frozen) dt = 0;
    this.time += dt;

    // global keys, whatever the mode
    if (this.input.consume('KeyM')) {
      this.sound.setMuted(!this.sound.muted);
      this.toast(this.sound.muted ? 'Sound off' : 'Sound on', 1200);
    }
    if (this.input.consume('KeyC') && this.mode === 'flying') {
      this.cameraMode = this.cameraMode === 'chase' ? 'cockpit' : 'chase';
      this.toast(this.cameraMode === 'cockpit' ? 'Cockpit camera' : 'Chase camera', 1200);
    }
    if (this.mode === 'menu') {
      if (this.input.consume('Digit1')) this.startMission('ringrun');
      else if (this.input.consume('Digit2')) this.startMission('courier');
      else if (this.input.consume('Digit3')) this.startMission('free');
      else if (this.input.consume('Enter')) this.startMission('ringrun');
    } else if (this.mode === 'flying') {
      if (this.input.consume('KeyP')) this.togglePause(true);
      else if (this.input.consume('Escape')) this.showMenu();
      else if (this.input.consume('KeyR')) this.startMission(this.mission.kind);
      if (this.input.consume('KeyG')) {
        this.state.gear = !this.state.gear;
        this.sound.click();
        this.toast(this.state.gear ? 'Gear down — three greens' : 'Gear up', 1400);
      }
      const axes = this.input.axes(this.w, this.h);
      const events = stepFlight(this.state, axes, dt, this.mission);
      topUpFreeFlight(this.mission, this.state);
      if (this.state.stalled && !this.prevStalled) this.toast('⚠ STALL — push the nose down and add power!', 2200);
      this.prevStalled = this.state.stalled;
      this.sound.update(this.state.throttle, this.state.speed, true);
      this.handleEvents(events);
    } else if (this.mode === 'paused') {
      if (this.input.consume('KeyP') || this.input.consume('Escape')) this.togglePause(false);
    } else if (this.mode === 'over') {
      if (this.input.consume('KeyR') || this.input.consume('Enter')) this.startMission(this.mission.kind);
      else if (this.input.consume('Escape')) this.showMenu();
    }
    this.input.endFrame();
    this.render();
  }
}

new Game();
