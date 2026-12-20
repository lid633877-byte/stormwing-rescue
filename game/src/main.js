// STORMWING: Runway to Rescue — main loop, input, screens, mission flow, showcase shots.
// 12 missions · 3 aircraft · 3 regions · 9 upgrade levels · 12 achievements · flight recorder.
import { AIRCRAFT, MISSIONS } from './data.js';
import { layoutMission } from './missions.js';
import { stepFlight } from './flight.js';
import { drawScene } from './render.js';
import { drawDebrief, drawHUD, drawHangar, drawPause, drawTitle } from './hud.js';
import { aircraftUnlocked, checkAchievements, gradeFor, loadSave, storeSave } from './systems.js';
import { engineSound, ensureAudio, isMuted, setMuted, sfx } from './audio.js';

const canvas = document.getElementById('game');
canvas.width = 1280; canvas.height = 720;
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');

const G = {
  screen: 'title', overlay: null, time: 0, buttons: [],
  mouse: { x: -99, y: -99, down: false },
  save: loadSave(), showcase: false, shotMode: null, frozen: false,
  missionIndex: 0, mission: MISSIONS[0], objectives: [], runway: null, dropzone: null,
  objIndex: 0, passed: 0, missed: 0, elapsed: 0, timePenalty: 0,
  weatherNow: 0.15, windNow: 2, packages: [], particles: [], recorder: [], recordTimer: 0,
  dropCooldown: 0, cargo: 100, banner: null, bannerUntil: 0, warning: null, warningUntil: 0,
  score: 0, combo: 0, bestCombo: 0, popups: [], bursts: [],
  over: false, stopped: false, landedOnRunway: false, debrief: null, flags: {},
  settings: { reducedMotion: false },
  aircraft: AIRCRAFT[0], upgrades: { engine: 0, airframe: 0, stabilizer: 0 },
  plane: null,
};
G.settings = G.save.settings;
setMuted(!!G.save.muted);

function freshPlane(ac) {
  const hullMax = ac.hull + G.upgrades.airframe * 20;
  return {
    x: 0, y: 240, z: 0, speed: 58, bank: 0, pitch: 0, heading: 0, vsi: 0,
    throttle: 0.72, fuel: 100, hull: hullMax, hullMax, grounded: false,
  };
}

function startMission(idx, opts = {}) {
  G.missionIndex = idx;
  const layout = layoutMission(idx);
  G.mission = layout.mission;
  G.objectives = layout.objectives;
  G.bonus = layout.bonus; G.thermals = layout.thermals; G.rescue = layout.rescue;
  G.inThermal = false; G.lowPassCd = 0; G.shake = 0;
  G.runway = layout.runway;
  G.dropzone = layout.dropzone;
  G.aircraft = AIRCRAFT[opts.aircraft ?? G.save.aircraft];
  G.upgrades = G.save.upgrades;
  G.plane = freshPlane(G.aircraft);
  if (G.mission.type === 'landing') { G.plane.y = 190; G.plane.speed = 62; G.plane.throttle = 0.45; }
  G.objIndex = 0; G.passed = 0; G.missed = 0; G.elapsed = 0; G.timePenalty = 0;
  G.packages = []; G.particles = []; G.recorder = []; G.recordTimer = 0;
  G.dropCooldown = 0; G.cargo = 100; G.over = false; G.stopped = false;
  G.score = 0; G.combo = 0; G.bestCombo = 0; G.popups = []; G.bursts = [];
  G.landedOnRunway = false; G.debrief = null; G.flags = {};
  G.fuelWarned = G.stallWarned = G.stressWarned = false;
  G.banner = null; G.warning = null;
  G.weatherNow = G.mission.weather * 0.72;
  G.windNow = G.mission.wind;
  G.screen = 'flying';
  G.frozen = !!opts.frozen;
  status.textContent = `${G.mission.name}: ${G.mission.brief}`;
}

function demoScene() {
  // Title/hangar backdrop: a live autopilot flight over the coast, looping.
  if (!G.plane || G.plane.z > 4200) {
    const keep = G.screen;
    startMission(0);
    G.screen = keep;
    G.plane.z = 1500; G.plane.y = 245; G.plane.bank = 13; G.objIndex = 1; G.passed = 1;
  }
  G.plane.z += 46 * (1 / 60);
  G.plane.bank = 13 + Math.sin(G.time * 0.5) * 7;
  G.plane.y = 245 + Math.sin(G.time * 0.7) * 14;
  G.weatherNow = 0.18; G.windNow = 3;
}

function banner(text, secs = 2.4) { G.banner = text; G.bannerUntil = G.time + secs; }
function warn(text, secs = 2.2) { G.warning = text; G.warningUntil = G.time + secs; }

function finishMission(success, reason = '') {
  if (G.over) return;
  G.over = true;
  const idx = G.missionIndex;
  const wasCompleted = !!G.save.completed[idx];
  const unlockedBefore = AIRCRAFT.map((_, i) => aircraftUnlocked(G.save, i));
  const grade = success ? gradeFor(G) : '—';
  const medals = success ? [
    true,
    G.elapsed + G.timePenalty <= G.mission.par,
    G.plane.hull >= G.plane.hullMax * 0.92,
  ] : [false, false, false];
  let credits = 0;
  if (success) {
    credits = Math.round((150 + medals.filter(Boolean).length * 45 + (grade === 'S' ? 80 : grade === 'A' ? 50 : 0)) * (wasCompleted ? 0.4 : 1));
    if (!G.showcase) {
      G.save.credits += credits;
      G.save.completed[idx] = true;
      G.save.medals[idx] = Math.max(G.save.medals[idx] || 0, medals.filter(Boolean).length);
      const t = Math.round(G.elapsed + G.timePenalty);
      if (!G.save.bestTimes[idx] || t < G.save.bestTimes[idx]) G.save.bestTimes[idx] = t;
    }
  }
  let newAchievements = [];
  if (!G.showcase) {
    newAchievements = checkAchievements(G.save, {
      perfectRings: success && G.mission.type === 'rings' && G.missed === 0,
      delivered: !!G.flags.delivered,
      softTouchdown: !!G.flags.soft,
      cleanHull: success && G.plane.hull >= G.plane.hullMax,
      beatPar: success && medals[1],
    });
    storeSave(G.save);
  }
  const unlockedNow = AIRCRAFT.findIndex((_, i) => !unlockedBefore[i] && aircraftUnlocked(G.save, i));
  G.debrief = {
    success, reason, grade, medals, credits, newAchievements, score: G.score, bestCombo: G.bestCombo,
    unlocked: unlockedNow >= 0 ? AIRCRAFT[unlockedNow].name : null,
  };
  G.screen = 'debrief';
  if (success) { sfx.unlock(); } else { sfx.crash(); }
  status.textContent = success ? `Mission complete. Grade ${grade}.` : `Mission failed. ${reason}`;
}

function popup(text, color = '#ffd98a', x = 640, y = 300) {
  G.popups.push({ text, color, x, y, born: G.time });
}
function burst(x = 640, y = 330, n = 26) {
  const colors = ['#ffb020', '#2ee6a8', '#7df0ff', '#ffffff', '#ff7a1a'];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + Math.random() * 0.4, v = 90 + Math.random() * 190;
    G.bursts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, born: G.time, color: colors[i % colors.length], r: 3 + Math.random() * 4 });
  }
}
function award(points, label, color) {
  G.score += points;
  popup(`+${points}  ${label}`, color);
  burst();
}

function handleEvents(events) {
  for (const e of events) {
    if (e === 'gate') {
      sfx.ring();
      G.combo++; G.bestCombo = Math.max(G.bestCombo, G.combo);
      award(100 * G.combo, G.combo > 1 ? `RING COMBO x${G.combo}` : 'CLEAN RING', '#ffd98a');
      banner(`RING ${G.passed} — CLEAN THROUGH!`);
    }
    else if (e === 'finish-gate') {
      sfx.ring();
      G.combo++; G.bestCombo = Math.max(G.bestCombo, G.combo);
      award(150 * G.combo, 'FINISH GATE', '#2ee6a8');
      if (G.mission.type === 'drop' && !G.dropzone.done) finishMission(false, 'You exited without delivering the supplies.');
      else finishMission(true);
    }
    else if (e === 'gate-missed') {
      sfx.miss(); G.combo = 0; popup('COMBO LOST', '#ff8a7a', 640, 300); warn('GATE MISSED  +6s');
      const last = G.objectives[G.objectives.length - 1];
      if (last?.finish && G.objIndex >= G.objectives.length) finishMission(false, 'You missed the finish gate.');
    }
    else if (e === 'bonus-ring') { sfx.ring(); G.combo++; G.bestCombo = Math.max(G.bestCombo, G.combo); award(250, 'GOLDEN SHORTCUT!', '#ffe14d'); banner('★ GOLDEN SHORTCUT — RISK PAID OFF!'); G.shake = Math.max(G.shake, 0.35); }
    else if (e === 'thermal') { award(80, 'THERMAL LIFT', '#aef3ff'); banner('🌀 THERMAL LIFT — FREE ALTITUDE!'); }
    else if (e === 'low-pass') { award(150, 'LOW PASS!', '#ffb3e2'); banner('⚡ LOW PASS — SKIMMING THE DECK!'); G.shake = Math.max(G.shake, 0.3); }
    else if (e === 'dropped') { sfx.drop(); banner('SUPPLIES AWAY!'); }
    else if (e === 'delivered') { sfx.delivered(); G.flags.delivered = true; G.combo++; award(300, 'SUPPLY DELIVERED', '#2ee6a8'); banner('✓ SUPPLY DELIVERED — EXIT THROUGH THE RING', 3.2); }
    else if (e === 'drop-missed') { sfx.miss(); warn('DROP MISSED THE ZONE — TRY AGAIN'); }
    else if (e === 'touchdown-soft') { sfx.touchdown(); G.flags.soft = true; G.landedOnRunway = true; award(200, 'SOFT TOUCHDOWN', '#7df0ff'); banner('🛬 SOFT TOUCHDOWN!'); }
    else if (e === 'touchdown') { sfx.touchdown(); G.landedOnRunway = true; banner('🛬 TOUCHDOWN — BRAKE WITH SPACE'); }
    else if (e === 'hard-landing') { sfx.crash(); G.landedOnRunway = true; warn('HARD LANDING — HULL DAMAGED'); }
    else if (e === 'ditched') { warn('DITCHED OFF THE RUNWAY'); }
    else if (e === 'crash' || e === 'hull-zero') finishMission(false, 'The airframe gave up. The storm keeps this one.');
    else if (e === 'stall') { sfx.warning(); warn('⚠ STALL — NOSE DOWN, ADD POWER'); }
    else if (e === 'stress') { sfx.warning(); warn('⚠ OVERSPEED — AIRFRAME STRESS'); }
    else if (e === 'fuel-out') { sfx.warning(); warn('⚠ FUEL EMPTY — GLIDE TO THE STRIP'); }
    else if (e === 'time-up') { if (!G.landedOnRunway) finishMission(false, 'Out of time — the front closed in.'); }
    else if (e === 'stopped') {
      if (G.landedOnRunway) finishMission(true);
      else finishMission(false, 'Down safely, but not on the runway.');
    }
  }
  if (!G.over && G.plane.z > G.mission.length + 700 && G.screen === 'flying') {
    finishMission(false, 'You flew past the objective into the storm.');
  }
}

// ---------- input ----------
const keys = new Set();
let dropQueued = false;
addEventListener('keydown', (ev) => {
  ensureAudio();
  const k = ev.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) ev.preventDefault();
  if (k === ' ' && !keys.has(' ')) dropQueued = true;
  keys.add(k);
  if (G.frozen && G.screen === 'flying') G.frozen = false;
  if (k === 'm') { setMuted(!isMuted()); G.save.muted = isMuted(); if (!G.showcase) storeSave(G.save); }
  if (k === 'escape') {
    if (G.overlay) G.overlay = null;
    else if (G.screen === 'flying') G.screen = 'paused';
    else if (G.screen === 'paused') G.screen = 'flying';
    else if (G.screen === 'hangar') G.screen = 'title';
  }
  if (k === 'r' && (G.screen === 'flying' || G.screen === 'paused' || G.screen === 'debrief')) startMission(G.missionIndex);
  if (k === 'enter' && G.screen === 'title') G.screen = 'hangar';
});
addEventListener('keyup', (ev) => keys.delete(ev.key.toLowerCase()));

function canvasPos(ev) {
  const r = canvas.getBoundingClientRect();
  return { x: ((ev.clientX - r.left) / r.width) * 1280, y: ((ev.clientY - r.top) / r.height) * 720 };
}
canvas.addEventListener('mousemove', (ev) => { G.mouse = { ...canvasPos(ev), down: G.mouse.down }; });
canvas.addEventListener('mousedown', (ev) => {
  ensureAudio();
  G.mouse = { ...canvasPos(ev), down: true };
  const hit = [...G.buttons].reverse().find((b) => G.mouse.x >= b.x && G.mouse.x <= b.x + b.w && G.mouse.y >= b.y && G.mouse.y <= b.y + b.h);
  if (hit) { sfx.click(); dispatch(hit.action); }
});
addEventListener('mouseup', () => { G.mouse.down = false; });
canvas.addEventListener('wheel', (ev) => {
  if (G.screen === 'flying' && G.plane) G.plane.throttle = Math.max(0, Math.min(1, G.plane.throttle - Math.sign(ev.deltaY) * 0.06));
}, { passive: true });

function dispatch(action) {
  if (action === 'hangar') { G.screen = 'hangar'; G.overlay = null; }
  else if (action === 'title') G.screen = 'title';
  else if (action === 'help') G.overlay = 'help';
  else if (action === 'close-overlay') G.overlay = null;
  else if (action === 'resume') G.screen = 'flying';
  else if (action.startsWith('mission:')) startMission(Number(action.slice(8)));
  else if (action.startsWith('aircraft:')) {
    G.save.aircraft = Number(action.slice(9));
    if (!G.showcase) storeSave(G.save);
  } else if (action.startsWith('upgrade:')) {
    const id = action.slice(8);
    const u = { engine: [120, 220, 360], airframe: [120, 220, 360], stabilizer: [120, 220, 360] }[id];
    const rank = G.save.upgrades[id];
    if (rank < 3 && G.save.credits >= u[rank]) {
      G.save.credits -= u[rank]; G.save.upgrades[id]++;
      checkAchievements(G.save, {});
      if (!G.showcase) storeSave(G.save);
      sfx.unlock();
    }
  }
}

function readInput() {
  const left = keys.has('arrowleft') || keys.has('a');
  const right = keys.has('arrowright') || keys.has('d');
  const up = keys.has('arrowup') || keys.has('w');
  const down = keys.has('arrowdown') || keys.has('s');
  let bank = (right ? 1 : 0) - (left ? 1 : 0);
  let pitch = (up ? 1 : 0) - (down ? 1 : 0);
  if (G.save.settings.invertPitch) pitch = -pitch;
  if (G.mouse.down && G.screen === 'flying') {
    bank = Math.max(-1, Math.min(1, (G.mouse.x - 640) / 320));
    pitch = Math.max(-1, Math.min(1, (430 - G.mouse.y) / 260));
  }
  const throttleDelta = (keys.has('shift') ? 1 : 0) - (keys.has('control') ? 1 : 0);
  const input = { bank, pitch, throttleDelta, drop: dropQueued, brake: keys.has(' ') };
  dropQueued = false;
  return input;
}

// ---------- showcase screenshot states (seeded, reachable gameplay) ----------
function showcase(name) {
  G.showcase = true; G.shotMode = name;
  if (name === 'coast') {
    startMission(0, { frozen: true });
    const next = G.objectives[3];
    G.passed = 3; G.objIndex = 3;
    Object.assign(G.plane, { x: next.x - 20, y: next.y + 8, z: next.z - 330, bank: 17, pitch: 4, vsi: 5.2, speed: 74, throttle: 0.78, fuel: 82, heading: 12 });
    G.elapsed = 34; G.weatherNow = 0.16; G.windNow = 2.4;
    G.score = 600; G.combo = 3; G.bestCombo = 3;
    popup('+300  RING COMBO x3', '#ffd98a', 640, 292); burst(640, 348, 30);
  } else if (name === 'storm') {
    startMission(11, { frozen: true });
    G.passed = 2; G.objIndex = 2;
    G.objectives.forEach((o) => { o.done = true; });
    Object.assign(G.plane, { x: -44, y: 62, z: G.runway.z0 - 400, bank: -8, pitch: -3, vsi: -4.6, speed: 55, throttle: 0.5, fuel: 54, heading: -4 });
    G.score = 1250; G.combo = 2;
    G.plane.hull = Math.round(G.plane.hullMax * 0.68);
    G.elapsed = 58; G.weatherNow = 0.95; G.windNow = 11.5;
    warn('CROSSWIND', 999);
    for (let i = 0; i < 9; i++) G.particles.push({ x: G.plane.x + 6 + i * 3, y: G.plane.y + 3 + i * 1.6, z: G.plane.z - 8 - i * 17, size: 8 + i * 2.4, life: 0.95 - i * 0.09 });
  } else if (name === 'drop') {
    startMission(6, { frozen: true, aircraft: 2 });
    const dz = G.dropzone;
    Object.assign(G.plane, { x: dz.x - 96, y: 238, z: dz.z - 540, bank: 10, pitch: 2, vsi: 2.4, speed: 69, throttle: 0.72, fuel: 76, heading: 6 });
    G.packages.push({ x: dz.x - 18, y: 128, z: dz.z - 150, vy: 14, vz: 22 });
    G.packages.push({ x: dz.x + 34, y: 196, z: dz.z - 330, vy: 9, vz: 30 });
    G.elapsed = 64; G.weatherNow = 0.42; G.windNow = 5.6;
    G.score = 900; G.combo = 2;
    banner('📦 SUPPLIES AWAY!', 999);
  } else if (name === 'hangar') {
    G.save.credits = 740; G.save.aircraft = 2;
    G.save.completed = { 0: true, 1: true, 2: true, 3: true, 4: true, 5: true, 6: true, 7: true };
    G.save.medals = { 0: 3, 1: 2, 2: 3, 3: 2, 4: 2, 5: 3, 6: 2, 7: 2 };
    G.save.bestTimes = { 0: 64, 1: 81, 2: 74, 3: 61, 4: 83, 5: 88, 6: 79, 7: 71 };
    G.save.upgrades = { engine: 2, airframe: 1, stabilizer: 2 };
    G.save.achievements = { first: 1, rings: 1, delivery: 1, soft: 1, coast: 1, canyon: 1, clean: 1, ahead: 1 };
    startMission(8, { frozen: true, aircraft: 2 });
    G.screen = 'hangar';
  } else if (name === 'debrief') {
    startMission(3, { frozen: true });
    G.passed = 2; G.objIndex = 2;
    G.objectives.forEach((o) => { o.done = true; });
    Object.assign(G.plane, { x: 0, y: 0, z: G.runway.z0 + 430, bank: 0, speed: 0, throttle: 0, fuel: 63, grounded: true });
    G.plane.hull = Math.round(G.plane.hullMax * 0.88);
    G.elapsed = 64; G.weatherNow = 0.5; G.windNow = 6;
    G.recorder = Array.from({ length: 64 }, (_, i) => ({
      x: Math.round(Math.sin(i / 7) * 90 * (1 - i / 64)), y: Math.max(0, Math.round(210 * (1 - i / 60))), z: Math.round((i / 63) * (G.runway.z0 + 430)), spd: 60, hull: 92,
    }));
    G.debrief = { success: true, reason: '', grade: 'A', medals: [true, true, false], credits: 240, unlocked: 'PEREGRINE', newAchievements: [] };
    G.screen = 'debrief'; G.over = true;
  }
}

// ---------- main loop ----------
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  G.time += dt;
  G.buttons = [];

  if (G.screen === 'title' || G.screen === 'hangar') {
    demoScene();
    drawScene(ctx, G);
    if (G.screen === 'title') drawTitle(ctx, G); else drawHangar(ctx, G);
    engineSound(0, 0, false);
    return;
  }
  if (G.screen === 'flying' && !G.frozen) {
    handleEvents(stepFlight(G, readInput(), dt));
  }
  drawScene(ctx, G);
  drawHUD(ctx, G, G.screen === 'debrief');
  if (G.screen === 'paused') drawPause(ctx, G);
  if (G.screen === 'debrief' && G.debrief) drawDebrief(ctx, G);
  engineSound(G.plane.throttle, G.plane.speed / 100, G.screen === 'flying' && !G.frozen);
}

const shot = new URLSearchParams(location.search).get('shot');
if (shot) showcase(shot);
else { G.plane = freshPlane(G.aircraft); }
requestAnimationFrame(frame);

// Test hooks (also handy for curious players in the console).
window.__storm = {
  state: G,
  startMission,
  dispatch,
  summary: () => ({
    screen: G.screen, mission: G.missionIndex, objIndex: G.objIndex, passed: G.passed, missed: G.missed,
    x: Math.round(G.plane.x), y: Math.round(G.plane.y), z: Math.round(G.plane.z),
    speed: Math.round(G.plane.speed), hull: Math.round(G.plane.hull), fuel: Math.round(G.plane.fuel),
    elapsed: Math.round(G.elapsed), over: G.over,
    debrief: G.debrief ? { success: G.debrief.success, grade: G.debrief.grade, credits: G.debrief.credits } : null,
    score: G.score, combo: G.combo, bonus: (G.bonus||[]).filter(b=>b.done).length, thermals: (G.thermals||[]).filter(t=>t.used).length,
    credits: G.save.credits, completed: Object.keys(G.save.completed).length,
  }),
  step: (input, dt = 1 / 30) => { handleEvents(stepFlight(G, input, dt)); G.time += dt; },
};
