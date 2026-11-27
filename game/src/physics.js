// Skylane Courier — the flight model: an arcade aeroplane with a throttle,
// a wing that stalls, banked turns, fuel, and landings that have to be earned.

import { AIRFIELDS, PLANE, RUNWAY, clamp, lerp, terrainHeight } from './config.js';

export function createFlight(missionKind) {
  return {
    x: 0, y: RUNWAY.elev + 1.2, z: -60,
    heading: 0, pitch: 0, roll: 0,
    speed: 0, throttle: 0,
    fuel: 100, damage: 0,
    gear: false, brake: false,
    onGround: true, airborne: false,
    verticalSpeed: 0, stalled: false, engineOut: false,
    score: 0, time: 0, ringsHit: 0, ringsMissed: 0,
    deliveries: 0, landings: 0, softestLanding: null,
    status: 'flying', // flying | landed-stop | crashed | complete | outoffuel
    statusReason: '',
    altitude: RUNWAY.elev + 1.2,
    headingDeg: 0,
    fuelEmptyAnnounced: false,
    gearWarned: false,
  };
}

// One physics step. `input` is { pitch, roll, throttleUp, throttleDown, brake }
// with pitch/roll in -1..1. Returns an array of events for the game to act on.
export function stepFlight(state, input, dt, mission) {
  const events = [];
  if (state.status !== 'flying' && state.status !== 'landed-stop') return events;

  // throttle
  if (input.throttleUp) state.throttle = clamp(state.throttle + 0.55 * dt, 0, 1);
  if (input.throttleDown) state.throttle = clamp(state.throttle - 0.55 * dt, 0, 1);
  state.brake = !!input.brake;
  if (state.fuel <= 0) {
    state.throttle = 0;
    state.engineOut = true;
    if (!state.fuelEmptyAnnounced) {
      state.fuelEmptyAnnounced = true;
      events.push({ type: 'fuel-empty' });
    }
  }

  // speed chases the throttle, with drag from brake and gear
  const targetSpeed = state.throttle * PLANE.maxSpeed;
  state.speed += (targetSpeed - state.speed) * 0.45 * dt;
  if (state.brake) state.speed = Math.max(0, state.speed - PLANE.brakeDrag * dt);
  if (state.gear) state.speed = Math.max(0, state.speed - PLANE.gearDrag * dt);
  if (state.onGround) state.speed = Math.max(0, state.speed - 1.5 * dt);

  // attitude chases the stick
  const targetPitch = input.pitch * PLANE.maxPitch;
  const targetRoll = input.roll * PLANE.maxRoll;
  state.pitch += (targetPitch - state.pitch) * Math.min(1, PLANE.pitchRate * dt * 2.4);
  state.roll += (targetRoll - state.roll) * Math.min(1, PLANE.rollRate * dt * 2.4);

  // stall: below flying speed the wing quits, the nose drops and she sinks
  const lift = clamp(state.speed / PLANE.stallSpeed, 0, 1);
  state.stalled = state.speed < PLANE.stallSpeed && !state.onGround;
  if (state.stalled) {
    state.pitch = lerp(state.pitch, -0.18, Math.min(1, dt * 1.4));
    if (state.speed < PLANE.stallSpeed * 0.7) events.push({ type: 'stall' });
  }

  // banked turn: heading follows the bank, more so the faster she flies
  const speedFactor = clamp(state.speed / 42, 0.25, 1);
  state.heading += state.roll * PLANE.turnRate * speedFactor * dt;
  state.headingDeg = ((state.heading * 180 / Math.PI) % 360 + 360) % 360;

  // vertical speed: climb from the wing, sink when slow — but not while she
  // is rolling on her wheels, or she would sink through the runway
  const vy = state.speed * Math.sin(state.pitch) * lift - PLANE.sinkRate * (1 - lift);
  state.verticalSpeed = vy;
  state.x += Math.sin(state.heading) * state.speed * dt;
  state.z += Math.cos(state.heading) * state.speed * dt;
  if (state.onGround) {
    state.y = terrainHeight(state.x, state.z) + 1.2;
    state.verticalSpeed = 0;
  } else {
    state.y += vy * dt;
  }

  // fuel burns faster the harder the engine works
  const drain = PLANE.fuelDrain + state.throttle * (PLANE.fuelDrainFull - PLANE.fuelDrain);
  state.fuel = Math.max(0, state.fuel - drain * dt);

  state.time += dt;
  state.altitude = state.y;

  // the valley walls: flying into a ridge is a crash, not a shortcut
  if (Math.abs(state.x) > 185) {
    state.status = 'crashed';
    state.statusReason = 'You flew into the valley wall.';
    events.push({ type: 'crash', reason: state.statusReason });
    return events;
  }

  // ground contact
  const groundY = terrainHeight(state.x, state.z) + 1.2;
  if (state.y <= groundY) {
    state.y = groundY;
    const field = AIRFIELDS.find((f) => Math.abs(state.z - f.z) < RUNWAY.length / 2 && Math.abs(state.x) < RUNWAY.width / 2 + 2);
    if (state.onGround) {
      // already rolling: either lift off again or roll to a stop
      if (state.speed > PLANE.stallSpeed && state.pitch > 0.06) {
        state.onGround = false;
        state.airborne = true;
        state.status = 'flying';
        state.y = groundY + 0.4;
      } else if (state.speed < 8 && state.status === 'flying' && state.airborne) {
        state.status = 'landed-stop';
        events.push({ type: 'stopped', field });
      }
      return events;
    }
    // first touch: a landing has to be earned — gear, gentle, slow, level
    const gentle = vy > -7;
    const slow = state.speed < 52;
    const level = Math.abs(state.roll) < 0.4 && Math.abs(state.pitch) < 0.38;
    if (field && state.gear && gentle && slow && level) {
      const soft = Math.abs(vy) < 2.5;
      state.onGround = true;
      state.landings += 1;
      if (state.softestLanding === null || Math.abs(vy) < state.softestLanding) state.softestLanding = Math.abs(vy);
      const bonus = 400 + (soft ? 150 : 0) + Math.max(0, Math.round(100 - state.speed * 1.2));
      state.score += bonus;
      events.push({ type: 'landed', field, soft, bonus, descent: Math.abs(vy) });
      if (state.speed < 8) {
        state.status = 'landed-stop';
        events.push({ type: 'stopped', field });
      }
    } else if (field && state.gear && slow && (level || gentle)) {
      // one thing wrong: a hard touchdown that bends the plane, but she
      // stays on the runway and can roll out or go around
      const steep = !gentle;
      state.damage += steep ? 40 : 30;
      state.onGround = true;
      state.y = groundY;
      state.verticalSpeed = 0;
      state.speed *= 0.5;
      events.push({ type: 'hard', reason: steep ? 'Too steep — flare before the runway next time.' : 'Hard touchdown — wings level next time.' });
      if (state.damage >= 100) {
        state.status = 'crashed';
        state.statusReason = 'The plane broke apart on the runway.';
        events.push({ type: 'crash', reason: state.statusReason });
      }
    } else {
      state.status = 'crashed';
      if (!state.gear && field) state.statusReason = 'You landed gear-up on the runway.';
      else if (field) state.statusReason = 'Too fast or too steep for the runway.';
      else state.statusReason = 'You hit the ground outside the airfield.';
      events.push({ type: 'crash', reason: state.statusReason });
    }
    return events;
  }
  state.onGround = false;
  if (state.y - groundY > 5) state.airborne = true;

  // rings: pass through the hoop, or fly past it and lose it
  if (mission && mission.rings) {
    const ring = mission.rings[mission.nextRing];
    if (ring && !ring.passed && !ring.missed) {
      const dz = state.z - ring.z;
      if (Math.abs(dz) < 9) {
        const dist = Math.hypot(state.x - ring.x, state.y - ring.y);
        if (dist < ring.r) {
          ring.passed = true;
          state.ringsHit += 1;
          const perfect = dist < ring.r * 0.45;
          const points = 100 + (perfect ? 50 : 0);
          state.score += points;
          if (ring.fuel) {
            state.fuel = Math.min(100, state.fuel + 35);
            events.push({ type: 'ring', ring, perfect, points, refuel: true });
          } else {
            events.push({ type: 'ring', ring, perfect, points });
          }
          mission.nextRing += 1;
        }
      } else if (dz > 9) {
        ring.missed = true;
        state.ringsMissed += 1;
        events.push({ type: 'missed', ring });
        mission.nextRing += 1;
      }
    }
  }

  // gear warning on final approach
  if (mission && mission.targetField) {
    const field = mission.targetField;
    const dist = field.z - state.z;
    if (dist > 0 && dist < 420 && state.y < 90 && !state.gear && !state.gearWarned) {
      state.gearWarned = true;
      events.push({ type: 'gear-warning', field });
    }
    if (dist > 500) state.gearWarned = false;
  }

  // out of fuel and sinking to the ground with no runway: the flight ends
  if (state.fuel <= 0 && state.speed < 12 && state.y - groundY < 30) {
    state.status = 'outoffuel';
    state.statusReason = 'Out of fuel — the mail never arrived.';
    events.push({ type: 'outoffuel', reason: state.statusReason });
  }
  return events;
}
