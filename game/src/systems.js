// Campaign persistence, credits, upgrades and achievements (localStorage, offline).
import { AIRCRAFT, ACHIEVEMENTS, MISSIONS, UPGRADES } from './data.js';

const KEY = 'stormwing-save-v1';

export function defaultSave() {
  return {
    credits: 0, completed: {}, medals: {}, bestTimes: {},
    upgrades: { engine: 0, airframe: 0, stabilizer: 0 },
    achievements: {}, aircraft: 0, muted: false,
    settings: { reducedMotion: false, invertPitch: false },
  };
}

export function loadSave() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaultSave();
    const s = { ...defaultSave(), ...JSON.parse(raw) };
    s.upgrades = { ...defaultSave().upgrades, ...s.upgrades };
    s.settings = { ...defaultSave().settings, ...s.settings };
    return s;
  } catch { return defaultSave(); }
}

export function storeSave(save) {
  try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* private mode */ }
}

export function aircraftUnlocked(save, i) {
  const need = AIRCRAFT[i].unlockAfter;
  return need < 0 || !!save.completed[need];
}

export function missionUnlocked(save, i) {
  return i === 0 || !!save.completed[i - 1] || !!save.completed[i];
}

// Returns list of newly-unlocked achievement ids.
export function checkAchievements(save, ctx = {}) {
  const got = [];
  const done = (i) => !!save.completed[i];
  const tests = {
    first: Object.keys(save.completed).length >= 1,
    rings: !!ctx.perfectRings,
    delivery: !!ctx.delivered,
    soft: !!ctx.softTouchdown,
    coast: [0, 1, 2, 3].every(done),
    canyon: [4, 5, 6, 7].every(done),
    frost: [8, 9, 10, 11].every(done),
    clean: !!ctx.cleanHull,
    ahead: !!ctx.beatPar,
    hangar: AIRCRAFT.every((_, i) => aircraftUnlocked(save, i)),
    tuned: UPGRADES.every((u) => save.upgrades[u.id] >= 3),
    champion: MISSIONS.every((_, i) => done(i)),
  };
  for (const a of ACHIEVEMENTS) {
    if (tests[a.id] && !save.achievements[a.id]) { save.achievements[a.id] = true; got.push(a); }
  }
  return got;
}

export function gradeFor(G) {
  const hullRatio = G.plane.hull / G.plane.hullMax;
  const timeRatio = (G.elapsed + G.timePenalty) / G.mission.par;
  const score = hullRatio * 0.45 + Math.max(0, 1.25 - timeRatio) * 0.4 + (G.missed === 0 ? 0.15 : 0);
  if (score >= 0.92) return 'S';
  if (score >= 0.8) return 'A';
  if (score >= 0.66) return 'B';
  if (score >= 0.5) return 'C';
  return 'D';
}
