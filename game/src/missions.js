// Mission layout generation + objective evaluation for the four mission templates.
import { MISSIONS } from './data.js';
import { hash } from './render.js';

// Build the objective list, runway and drop zone for a mission index.
export function layoutMission(idx) {
  const m = MISSIONS[idx];
  const objectives = [];
  let runway = null, dropzone = null;
  const gateAt = (i, n, zFrom, zTo, r, yBase) => {
    const t = n === 1 ? 0.5 : i / (n - 1);
    return {
      x: Math.sin(idx * 7 + i * 2.35) * 150,
      y: yBase + Math.sin(idx * 3 + i * 1.7) * 55,
      z: zFrom + (zTo - zFrom) * t,
      r, done: false, missed: false,
    };
  };
  if (m.type === 'rings') {
    for (let i = 0; i < m.gates; i++) objectives.push(gateAt(i, m.gates, 900, m.length - 700, 46, 235));
    objectives.push({ x: 0, y: 220, z: m.length, r: 58, done: false, missed: false, finish: true });
  } else if (m.type === 'courier') {
    for (let i = 0; i < m.gates; i++) objectives.push(gateAt(i, m.gates, 1000, m.length - 1900, 62, 250));
    runway = { x: 0, z0: m.length - 1050, z1: m.length, w: 46 };
  } else if (m.type === 'drop') {
    dropzone = { x: Math.sin(idx * 5) * 90, z: m.length * 0.58, r: 120, done: false };
    objectives.push({ x: 0, y: 250, z: m.length, r: 60, done: false, missed: false, finish: true });
  } else { // landing: two alignment gates then the strip
    objectives.push({ x: 0, y: 150, z: m.length - 1750, r: 52, done: false, missed: false });
    objectives.push({ x: 0, y: 82, z: m.length - 1150, r: 46, done: false, missed: false });
    runway = { x: 0, z0: m.length - 850, z1: m.length, w: 46 };
  }
  // v3 depth layer: optional golden shortcut rings (small, off-line, big points),
  // thermal lift columns, and the stranded rescue target each sortie is flown for.
  const bonus = [0.38, 0.62, 0.86].map((f, i) => ({
    x: (i % 2 ? -1 : 1) * (150 + hash(idx, i * 3) * 70),
    y: 190 + hash(i, idx * 5) * 150,
    z: m.length * f, r: 27, done: false, missed: false, bonus: true,
  }));
  const thermals = [0.34, 0.58, 0.82].map((f, i) => ({
    x: (i % 2 ? 1 : -1) * (120 + hash(idx * 2, i) * 90),
    z: m.length * f, r: 78, used: false,
  }));
  const rescue = m.type === 'drop'
    ? { x: dropzone.x + 175, z: dropzone.z + 60 }
    : m.type === 'landing' || m.type === 'courier'
      ? { x: 195, z: m.length - 620 }
      : { x: m.region === 'coast' ? -285 : 240, z: m.length * 0.62 };
  return { mission: m, objectives, runway, dropzone, bonus, thermals, rescue };
}

export function objectiveLabel(G) {
  const m = G.mission, total = G.objectives.length;
  if (m.type === 'rings') return `RINGS ${G.passed} / ${m.gates}`;
  if (m.type === 'courier') return G.objIndex < m.gates ? `CHECKPOINTS ${G.passed} / ${m.gates}` : 'LAND ON THE LIT RUNWAY';
  if (m.type === 'drop') return G.dropzone.done ? 'EXIT THROUGH THE RING' : 'DROP SUPPLIES IN THE ZONE';
  return G.objIndex < 2 ? `ALIGNMENT GATES ${G.passed} / 2` : 'LAND ON THE LIT RUNWAY';
}

export function objectiveHint(G) {
  const m = G.mission;
  if (m.type === 'drop' && !G.dropzone.done) return 'SPACE — DROP SUPPLIES OVER THE AMBER ZONE';
  if ((m.type === 'landing' || m.type === 'courier') && G.objIndex >= G.objectives.length) return 'FLARE GENTLY — TOUCH DOWN SLOW AND LEVEL';
  if (G.plane.fuel < 22) return 'FUEL LOW — EASE THE THROTTLE';
  return '← → BANK · ↑ CLIMB · ↓ DESCEND · SHIFT / CTRL THROTTLE';
}
