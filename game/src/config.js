// Skylane Courier — shared tuning, world math and deterministic helpers.
// Every number that shapes the flight model or the valley lives here so the
// other modules read one source of truth instead of disagreeing constants.

export const TAU = Math.PI * 2;

export function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
export function lerp(a, b, t) { return a + (b - a) * t; }
export function smoothstep(a, b, x) {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}
export function deg(rad) { return ((rad * 180 / Math.PI) % 360 + 360) % 360; }

// Deterministic random: the same seed always builds the same valley, so a
// screenshot taken today matches the game a player flies tomorrow.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function random() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const PLANE = {
  maxSpeed: 96,        // m/s at full throttle (~186 kt)
  cruiseSpeed: 62,     // m/s, comfortable cruise
  stallSpeed: 27,      // m/s, below this the wing quits
  maxPitch: 0.62,      // radians, nose up/down authority
  maxRoll: 1.05,       // radians of bank
  pitchRate: 0.85,     // rad/s toward commanded pitch
  rollRate: 2.1,       // rad/s toward commanded bank
  turnRate: 0.55,      // heading change per radian of bank, scaled by speed
  sinkRate: 4.2,       // m/s of sink when slow, before the wing bites
  brakeDrag: 26,       // extra m/s^2 of drag with the airbrake out
  gearDrag: 6,         // drag with the gear down
  fuelDrain: 0.42,     // fuel points per second at cruise throttle
  fuelDrainFull: 0.85, // fuel points per second at full throttle
  startFuel: 100,
};

export const RUNWAY = { width: 15, length: 230, elev: 8 };

// Four airfields along the valley, each a flat patch with a runway.
export const AIRFIELDS = [
  { id: 'home',   name: 'Meadowfield', z: 0,    elev: 8 },
  { id: 'alpine', name: 'Alpine Pass', z: 1700, elev: 8 },
  { id: 'ridge',  name: 'Ridgeview',   z: 3500, elev: 8 },
  { id: 'summit', name: 'Summit Lake', z: 5400, elev: 8 },
];

export const ROUTE_LENGTH = 5800; // the valley runs this far; Free Flight loops it

export function riverX(z) {
  let x = 58 * Math.sin(z * 0.0038) + 18;
  // Keep the river clear of the runways, so a final approach reads as a
  // runway ahead instead of a blue strip across it.
  for (const field of AIRFIELDS) {
    const d = Math.abs(z - field.z);
    if (d < 280) x = lerp(52, x, smoothstep(140, 280, d));
  }
  return x;
}

// Terrain height in metres at world (x, z). Rolling valley floor in the
// middle, high ridges on both sides, flat pads under the airfields.
export function terrainHeight(x, z) {
  const ax = Math.abs(x);
  let h = 14 * Math.sin(x * 0.018 + z * 0.007)
    + 22 * Math.sin(x * 0.009 - z * 0.0045 + 1.7)
    + 10 * Math.sin(x * 0.05 + z * 0.02 + 0.6);
  const ridge = Math.max(0, ax - 55) * 0.85 * (0.7 + 0.3 * Math.sin(z * 0.006 + 2));
  h += ridge;
  const valleyFloor = 6 + 4 * Math.sin(z * 0.01);
  h = lerp(valleyFloor, h, smoothstep(18, 72, ax));
  for (const field of AIRFIELDS) {
    const d = Math.hypot(x, z - field.z);
    if (d < 95) h = lerp(field.elev, h, smoothstep(42, 95, d));
    // A flat approach corridor along each runway's centreline, so the
    // runway is visible on final instead of hiding behind a bump.
    if (Math.abs(x) < 26 && z > field.z - 330 && z < field.z + RUNWAY.length / 2) {
      const t = smoothstep(26, 10, Math.abs(x)) * smoothstep(field.z - 330, field.z - 180, z);
      h = lerp(field.elev, h, 1 - t);
    }
  }
  return Math.max(2, h);
}

export const MISSIONS = {
  ringrun: {
    kind: 'ringrun', name: 'Ring Run', short: 'RING RUN',
    briefing: 'Thread all 12 gold rings down the valley. Fast and clean beats fast and bent.',
    rings: 12, fuel: 100,
  },
  courier: {
    kind: 'courier', name: 'Mail Courier', short: 'MAIL COURIER',
    briefing: 'Land at Alpine Pass, Ridgeview and Summit Lake in order. Each delivery refuels you.',
    rings: 6, fuel: 100,
  },
  free: {
    kind: 'free', name: 'Free Flight', short: 'FREE FLIGHT',
    briefing: 'Endless rings down the valley. Green rings refuel. Fly until the tank or the mountain wins.',
    rings: 0, fuel: 100,
  },
};

export function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  return m + ':' + String(s % 60).padStart(2, '0');
}

export function knots(ms) { return Math.round(ms * 1.944); }
export function feet(m) { return Math.round(m * 3.281); }
