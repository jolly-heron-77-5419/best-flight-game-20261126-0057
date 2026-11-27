// Skylane Courier — the three ways to fly: a timed ring run, a three-stop
// mail delivery, and an endless free flight down the valley.

import { AIRFIELDS, MISSIONS, terrainHeight } from './config.js';

function ringAt(z, r, fuel) {
  const x = 46 * Math.sin(z * 0.004 + 1.1);
  const y = terrainHeight(x, z) + 72 + 34 * Math.sin(z * 0.006 + 0.4);
  return { x, y, z, r: r || 10, fuel: !!fuel, passed: false, missed: false };
}

export function buildMission(kind) {
  const def = MISSIONS[kind] || MISSIONS.ringrun;
  const mission = {
    kind: def.kind,
    name: def.name,
    short: def.short,
    briefing: def.briefing,
    rings: [],
    nextRing: 0,
    targetFields: [],
    targetField: null,
    deliveriesDone: [],
    complete: false,
    lastRingZ: 0,
    ringCount: 0,
  };
  if (kind === 'ringrun') {
    // early rings are wide and forgiving; the last ones tighten up
    for (let i = 0; i < 12; i++) mission.rings.push(ringAt(300 + i * 280, i < 4 ? 11 : 9, false));
    mission.lastRingZ = 300 + 11 * 280;
  } else if (kind === 'courier') {
    // guide rings lead the pilot from one airfield to the next
    const legs = [850, 2550, 4450];
    for (const z of legs) mission.rings.push(ringAt(z, 11, false));
    mission.rings.push(ringAt(1250, 11, false));
    mission.rings.push(ringAt(3000, 11, false));
    mission.rings.push(ringAt(4900, 11, false));
    mission.rings.sort((a, b) => a.z - b.z);
    mission.lastRingZ = 4900;
    mission.targetFields = [AIRFIELDS[1], AIRFIELDS[2], AIRFIELDS[3]];
    mission.targetField = mission.targetFields[0];
  } else {
    // free flight: rings are spawned ahead as the pilot flies
    for (let i = 0; i < 4; i++) mission.rings.push(ringAt(320 + i * 330, 10, i === 3));
    mission.lastRingZ = 320 + 3 * 330;
    mission.ringCount = 4;
  }
  return mission;
}

// Free Flight keeps the valley stocked: whenever the next ring is close
// behind the distance the pilot can see, lay another one further down.
export function topUpFreeFlight(mission, state) {
  if (mission.kind !== 'free') return;
  while (mission.lastRingZ < state.z + 1100) {
    mission.lastRingZ += 330;
    mission.ringCount += 1;
    const fuel = mission.ringCount % 5 === 0;
    mission.rings.push(ringAt(mission.lastRingZ, 10, fuel));
  }
}

// After a courier landing, move the delivery on to the next airfield.
export function advanceCourier(mission, field) {
  if (mission.kind !== 'courier') return;
  if (mission.targetField && field.id === mission.targetField.id) {
    mission.deliveriesDone.push(field);
    const idx = mission.targetFields.indexOf(field);
    mission.targetField = mission.targetFields[idx + 1] || null;
    if (!mission.targetField) mission.complete = true;
  }
}

export function missionObjective(mission, state) {
  if (mission.kind === 'ringrun') {
    const left = mission.rings.length - mission.nextRing;
    return left > 0 ? `Rings ${mission.nextRing + 1}/12 — ${left} to go` : 'All rings flown — land at Meadowfield!';
  }
  if (mission.kind === 'courier') {
    if (mission.complete) return 'All mail delivered!';
    return `Deliver to ${mission.targetField.name} — stop ${mission.deliveriesDone.length + 1} of 3`;
  }
  return `Free Flight — ${state.ringsHit} rings, keep the tank full`;
}

export function checkMissionComplete(mission, state) {
  if (mission.kind === 'ringrun') {
    if (mission.nextRing >= mission.rings.length) {
      mission.complete = true;
      const timeBonus = Math.max(0, Math.round(2400 - state.time * 8));
      return { complete: true, timeBonus };
    }
  }
  if (mission.kind === 'courier' && mission.complete) {
    const timeBonus = Math.max(0, Math.round(3000 - state.time * 6));
    return { complete: true, timeBonus };
  }
  return { complete: false, timeBonus: 0 };
}
