// Arcade flight model + weather + damage/fuel + landing evaluator.
// stepFlight returns event strings; main.js turns them into sound, banners and achievements.

export function stepFlight(G, input, dt) {
  const events = [];
  const p = G.plane, ac = G.aircraft;
  const up = G.upgrades;
  const maxSpeed = ac.maxSpeed * (1 + up.engine * 0.08);

  // weather front builds along the route
  G.weatherNow = Math.min(1, G.mission.weather * (0.72 + 0.45 * Math.min(1, p.z / G.mission.length)));
  const gust = Math.sin(G.time * 0.9 + p.z * 0.004) + Math.sin(G.time * 2.3) * 0.55;
  G.windNow = G.mission.wind * (0.55 + G.weatherNow * 0.8);
  const gustPush = gust * G.windNow * 0.55 / (ac.gustResist * (1 + up.stabilizer * 0.45));

  // controls -> attitude (auto-level assistance eases bank back to wings-level)
  const targetBank = input.bank * 52;
  p.bank += (targetBank - p.bank) * Math.min(1, dt * (input.bank ? 3.2 : 1.7));
  p.bank += gustPush * dt * 2.4;
  p.bank = Math.max(-68, Math.min(68, p.bank));
  const targetPitch = input.pitch * 15;
  p.pitch += (targetPitch - p.pitch) * Math.min(1, dt * 2.6);

  p.throttle = Math.max(0, Math.min(1, p.throttle + input.throttleDelta * dt * 0.55));
  if (p.fuel <= 0) { p.throttle = 0; if (!G.fuelWarned) { G.fuelWarned = true; events.push('fuel-out'); } }
  p.fuel = Math.max(0, p.fuel - dt * (0.26 + p.throttle * 0.62));

  // speed: thrust vs drag, gravity trades speed for altitude
  const thrust = p.throttle * ac.accel * (1 + up.engine * 0.08) * (p.hull < p.hullMax * 0.3 ? 0.8 : 1);
  const drag = (p.speed / maxSpeed) ** 2 * ac.accel * 1.06;
  p.speed += (thrust - drag - p.pitch * 0.16) * dt;
  p.speed = Math.max(0, Math.min(maxSpeed * 1.12, p.speed));

  const stalled = p.speed < ac.stall && p.y > 4;
  if (stalled && !G.stallWarned) { G.stallWarned = true; events.push('stall'); }
  if (!stalled) G.stallWarned = false;

  // heading from bank; corridor keeps you roughly on course
  p.heading += Math.sin((p.bank * Math.PI) / 180) * ac.turn * dt * 26;
  p.heading += -p.heading * dt * 0.22; // gentle course-keeping
  p.heading = Math.max(-42, Math.min(42, p.heading));

  const climbRate = stalled ? -13 : Math.sin((p.pitch * Math.PI) / 180) * p.speed * 0.62 * ac.climb;
  p.vsi = climbRate;
  const prevZ = p.z, prevY = p.y;
  p.z += Math.cos((p.heading * Math.PI) / 180) * p.speed * dt;
  p.x += Math.sin((p.heading * Math.PI) / 180) * p.speed * dt + gustPush * dt * 1.6;
  p.x = Math.max(-620, Math.min(620, p.x));
  p.y += climbRate * dt;
  if (p.y > 620) { p.y = 620; }

  // overspeed stress
  if (p.speed > maxSpeed * 1.05) {
    p.hull -= dt * 2.2;
    if (!G.stressWarned) { G.stressWarned = true; events.push('stress'); }
  } else G.stressWarned = false;

  // supply drop
  if (input.drop && G.mission.type === 'drop' && !G.dropzone.done && G.dropCooldown <= 0) {
    G.packages.push({ x: p.x, y: p.y - 4, z: p.z + 6, vy: 0, vz: p.speed * 0.8 });
    G.dropCooldown = 4;
    events.push('dropped');
  }
  G.dropCooldown = Math.max(0, G.dropCooldown - dt);
  for (const pkg of G.packages) {
    pkg.vy = Math.min(21, pkg.vy + dt * 26);
    pkg.y -= pkg.vy * dt;
    pkg.z += pkg.vz * dt; pkg.vz *= (1 - dt * 0.45);
    pkg.x += G.windNow * dt * 0.35;
    if (pkg.y <= 0 && !pkg.landed) {
      pkg.landed = true; pkg.y = 0;
      const dz = G.dropzone;
      const dist = Math.hypot(pkg.x - dz.x, pkg.z - dz.z);
      if (dz && !dz.done && dist <= dz.r) { dz.done = true; events.push('delivered'); }
      else events.push('drop-missed');
    }
  }
  G.packages = G.packages.filter((pkg) => !pkg.landed || G.time - (pkg.landTime ??= G.time) < 6);

  // objective gates: judged as the aircraft crosses the gate plane
  const obj = G.objectives[G.objIndex];
  if (obj && prevZ < obj.z && p.z >= obj.z) {
    const dist = Math.hypot(p.x - obj.x, p.y - obj.y);
    if (dist <= obj.r) {
      obj.done = true; G.passed++;
      events.push(obj.finish ? 'finish-gate' : 'gate');
    } else {
      obj.missed = true; G.missed++;
      G.timePenalty += 6;
      events.push('gate-missed');
    }
    G.objIndex++;
  }

  // golden shortcut rings: optional risk line, judged on crossing, no miss penalty
  for (const b of G.bonus || []) {
    if (!b.done && !b.missed && prevZ < b.z && p.z >= b.z) {
      if (Math.hypot(p.x - b.x, p.y - b.y) <= b.r) { b.done = true; events.push('bonus-ring'); }
      else b.missed = true;
    }
  }
  // thermal columns: real lift you can ride to save fuel and altitude
  G.inThermal = false;
  for (const t of G.thermals || []) {
    if (Math.hypot(p.x - t.x, p.z - t.z) < t.r && p.y < 400 && !p.grounded) {
      G.inThermal = true;
      p.y = Math.min(620, p.y + 10.5 * dt);
      p.vsi += 10.5;
      if (!t.used) { t.used = true; events.push('thermal'); }
    }
  }
  // low pass: skim the deck fast for bonus points (risk = terrain)
  G.lowPassCd = Math.max(0, (G.lowPassCd || 0) - dt);
  if (!p.grounded && p.y > 16 && p.y < 58 && p.speed > 64 && p.z > 700 && G.lowPassCd <= 0 && G.mission.type !== 'landing') {
    G.lowPassCd = 14; events.push('low-pass');
  }

  // ground contact: landing evaluator vs crash
  if (!p.grounded && ((p.y <= 2.2 && prevY > 2.2) || p.y <= 0)) {
    p.y = Math.max(0, p.y);
    const r = G.runway;
    const onRunway = r && Math.abs(p.x - r.x) <= r.w / 2 + 6 && p.z >= r.z0 - 10 && p.z <= r.z1;
    const gentle = climbRate > -7.5 && p.speed < 58 && Math.abs(p.bank) < 16;
    if (onRunway && gentle) {
      events.push(climbRate > -3 ? 'touchdown-soft' : 'touchdown');
      p.grounded = true;
    } else if (onRunway && climbRate > -13 && p.speed < 74) {
      const dmg = Math.round((-climbRate - 6) * 3.2);
      p.hull -= dmg; G.cargo = Math.max(0, G.cargo - dmg);
      events.push('hard-landing');
      p.grounded = true;
    } else if (p.speed < 30 && climbRate > -6 && !onRunway && p.z < G.mission.length) {
      events.push('ditched');
      p.grounded = true; p.hull -= 18;
    } else {
      p.hull = 0;
      events.push('crash');
    }
  }
  if (p.grounded) {
    p.speed = Math.max(0, p.speed - dt * (input.brake ? 26 : 11));
    p.y = 0; p.bank *= (1 - dt * 3); p.pitch *= (1 - dt * 3);
    p.z += p.speed * dt;
    if (p.speed < 4 && !G.stopped) { G.stopped = true; events.push('stopped'); }
  }

  // smoke when hurt
  if (p.hull < p.hullMax * 0.72 && Math.random() < dt * 22) {
    G.particles.push({ x: p.x + 4, y: p.y + 2, z: p.z - 4, size: 7 + Math.random() * 8, life: 1 });
  }
  for (const pt of G.particles) { pt.life -= dt * 0.55; pt.y += dt * 3; pt.size += dt * 9; }
  G.particles = G.particles.filter((pt) => pt.life > 0);

  // flight recorder: 1 sample / second
  G.recordTimer -= dt;
  if (G.recordTimer <= 0) {
    G.recordTimer = 1;
    G.recorder.push({ x: Math.round(p.x), y: Math.round(p.y), z: Math.round(p.z), spd: Math.round(p.speed), hull: Math.round(p.hull) });
  }

  G.elapsed += dt;
  if (G.elapsed + G.timePenalty > G.mission.time && !G.over) events.push('time-up');
  if (p.hull <= 0 && !G.over) events.push('hull-zero');
  return events;
}
