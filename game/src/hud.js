// HUD + screens: lit instrument strip, heading tape, title, hangar, debrief.
// Big numbers, few words — readable at thumbnail size.
import { AIRCRAFT, ACHIEVEMENTS, MISSIONS, REGIONS, UPGRADES } from './data.js';
import { objectiveHint, objectiveLabel } from './missions.js';
import { aircraftUnlocked, missionUnlocked } from './systems.js';

export const FONT = 'system-ui, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

export function panel(ctx, x, y, w, h, fill = 'rgba(10,22,38,0.82)', stroke = 'rgba(120,200,240,0.35)') {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 14);
  ctx.fillStyle = fill; ctx.fill();
  ctx.strokeStyle = stroke; ctx.lineWidth = 1.6; ctx.stroke();
}

export function button(G, ctx, x, y, w, h, label, action, opts = {}) {
  const hover = G.mouse.x >= x && G.mouse.x <= x + w && G.mouse.y >= y && G.mouse.y <= y + h;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 12);
  ctx.fillStyle = opts.disabled ? 'rgba(60,72,88,0.75)' : opts.primary ? (hover ? '#ffa02e' : '#ff8a14') : hover ? 'rgba(38,74,110,0.95)' : 'rgba(16,36,58,0.9)';
  ctx.fill();
  ctx.strokeStyle = opts.primary ? '#ffd9a0' : 'rgba(140,210,250,0.55)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = opts.disabled ? '#93a5b8' : opts.primary ? '#231303' : '#eaf6ff';
  ctx.font = `800 ${opts.size || 23}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(label, x + w / 2, y + h / 2 + 1);
  if (!opts.disabled) G.buttons.push({ x, y, w, h, action });
  return hover;
}

function bar(ctx, x, y, w, h, ratio, color, label, value) {
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, h / 2); ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.roundRect(x, y, Math.max(h, w * Math.max(0, Math.min(1, ratio))), h, h / 2); ctx.fill();
  ctx.fillStyle = '#cfe9f7'; ctx.font = `700 15px ${FONT}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(label, x, y - 11);
  ctx.textAlign = 'right'; ctx.fillText(value, x + w, y - 11);
}

export function drawHUD(ctx, G, minimal = false) {
  const p = G.plane, region = REGIONS[G.mission.region];
  const kt = Math.round(p.speed * 1.944), ft = Math.max(0, Math.round(p.y * 3.281));
  const hdg = Math.round(((region.headingBase + p.heading) % 360 + 360) % 360);

  if (!minimal) {
  // top-left: mission + objective
  panel(ctx, 22, 20, 392, 104);
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#8fd8f2'; ctx.font = `800 19px ${FONT}`;
  ctx.fillText(`${region.name} · MISSION ${G.missionIndex + 1}/12`, 42, 50);
  ctx.fillStyle = '#ffffff'; ctx.font = `900 33px ${FONT}`;
  ctx.fillText(G.mission.name.toUpperCase(), 42, 86);
  ctx.fillStyle = '#ffb020'; ctx.font = `900 25px ${FONT}`;
  ctx.fillText(objectiveLabel(G), 42, 116);

  // top-center: heading tape
  panel(ctx, 492, 20, 296, 104);
  ctx.save(); ctx.beginPath(); ctx.roundRect(502, 28, 276, 60, 10); ctx.clip();
  ctx.fillStyle = '#d9f2ff'; ctx.font = `800 19px ${FONT}`; ctx.textAlign = 'center';
  for (let d = -60; d <= 60; d += 15) {
    const val = ((hdg + d) % 360 + 360) % 360;
    const x = 640 + d * 2.1;
    ctx.fillRect(x - 1, 62, 2, d % 45 === 0 ? 16 : 9);
    if (d % 45 === 0) ctx.fillText(String(val).padStart(3, '0'), x, 56);
  }
  ctx.restore();
  ctx.fillStyle = '#ffb020';
  ctx.beginPath(); ctx.moveTo(640, 84); ctx.lineTo(630, 70); ctx.lineTo(650, 70); ctx.closePath(); ctx.fill();
  ctx.font = `900 27px ${FONT}`; ctx.textAlign = 'center';
  ctx.fillText(`HDG ${String(hdg).padStart(3, '0')}°`, 640, 122);

  // top-right: clock + wind
  panel(ctx, 926, 20, 332, 104);
  const remain = Math.max(0, G.mission.time - G.elapsed - G.timePenalty);
  ctx.textAlign = 'right';
  ctx.fillStyle = remain < 25 ? '#ff6b57' : '#ffffff'; ctx.font = `900 40px ${FONT}`;
  ctx.fillText(`${Math.floor(remain / 60)}:${String(Math.floor(remain % 60)).padStart(2, '0')}`, 1236, 66);
  ctx.fillStyle = '#8fd8f2'; ctx.font = `800 19px ${FONT}`;
  ctx.fillText(`WIND ${Math.round(G.windNow * 1.944)} KT ${G.windNow > 7 ? '⚠ CROSSWIND' : ''}`, 1236, 96);
  ctx.fillStyle = '#cfe9f7'; ctx.font = `700 17px ${FONT}`;
  ctx.fillText(`PAR ${G.mission.par}s · ${G.aircraft.name}`, 1236, 118);

  // score + combo chip under the heading tape
  panel(ctx, 522, 132, 236, 44, 'rgba(10,22,38,0.78)', G.combo > 1 ? '#ffb020' : 'rgba(120,200,240,0.35)');
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff'; ctx.font = `900 24px ${FONT}`;
  ctx.fillText(G.combo > 1 ? `SCORE ${G.score} · x${G.combo}` : `SCORE ${G.score}`, 640, 162);

  // rescue loop: REACH -> DELIVER -> EVACUATE, stage lit by mission progress
  {
    const stage = G.mission.type === 'drop' ? (G.dropzone.done ? 2 : G.plane.z > G.dropzone.z - 1400 ? 1 : 0)
      : G.objIndex >= G.objectives.length ? 2 : G.passed > 0 ? 1 : 0;
    const labels = ['REACH', 'DELIVER', 'EVACUATE'];
    panel(ctx, 462, 182, 356, 34, 'rgba(10,22,38,0.78)');
    ctx.font = `900 17px ${FONT}`; ctx.textAlign = 'center';
    labels.forEach((lab, i) => {
      const x = 462 + 62 + i * 116;
      ctx.fillStyle = i < stage ? '#2ee6a8' : i === stage ? '#ffb020' : '#6d8aa3';
      ctx.fillText(`${i < stage ? '✓ ' : ''}${lab}`, x, 205);
      if (i < 2) { ctx.fillStyle = '#6d8aa3'; ctx.fillText('▸', x + 58, 205); }
    });
  }

  // warning banner
  if (G.warning && G.time < G.warningUntil) {
    ctx.fillStyle = 'rgba(160,30,20,0.88)';
    ctx.beginPath(); ctx.roundRect(440, 224, 400, 54, 12); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = `900 30px ${FONT}`; ctx.textAlign = 'center';
    ctx.fillText(`⚠ ${G.warning}`, 640, 261);
  } else if (G.banner && G.time < G.bannerUntil) {
    ctx.fillStyle = 'rgba(12,60,40,0.88)';
    ctx.beginPath(); ctx.roundRect(390, 224, 500, 54, 12); ctx.fill();
    ctx.fillStyle = '#d8ffe9'; ctx.font = `900 30px ${FONT}`; ctx.textAlign = 'center';
    ctx.fillText(G.banner, 640, 261);
  }

  }
  // bottom instrument strip: lit avionics console
  const grad = ctx.createLinearGradient(0, 596, 0, 720);
  grad.addColorStop(0, 'rgba(14,26,42,0.92)'); grad.addColorStop(1, 'rgba(6,12,22,0.97)');
  ctx.fillStyle = grad; ctx.fillRect(0, 596, 1280, 124);
  ctx.fillStyle = 'rgba(120,220,255,0.5)'; ctx.fillRect(0, 596, 1280, 2.5);

  const gauge = (x, label, value, unit, color = '#7df0ff') => {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#7fa8c4'; ctx.font = `800 17px ${FONT}`;
    ctx.fillText(label, x, 630);
    ctx.fillStyle = color; ctx.font = `900 52px ${FONT}`;
    ctx.fillText(value, x, 682);
    ctx.fillStyle = '#7fa8c4'; ctx.font = `800 16px ${FONT}`;
    ctx.fillText(unit, x, 706);
  };
  gauge(118, 'SPEED', String(kt), 'KNOTS', kt < G.aircraft.stall * 1.944 + 12 ? '#ff6b57' : '#7df0ff');
  gauge(300, 'ALTITUDE', ft.toLocaleString('en-US'), 'FEET');
  gauge(478, 'VERT SPEED', `${p.vsi >= 0 ? '+' : ''}${Math.round(p.vsi * 196.85)}`, 'FT / MIN', p.vsi < -1300 ? '#ff6b57' : '#7df0ff');

  // artificial horizon
  const hx = 640, hy = 660, hr = 47;
  ctx.save();
  ctx.beginPath(); ctx.arc(hx, hy, hr, 0, 7); ctx.clip();
  ctx.translate(hx, hy); ctx.rotate((-p.bank * Math.PI) / 180);
  const pitchPx = p.pitch * 1.7;
  ctx.fillStyle = '#2e7fc2'; ctx.fillRect(-hr, -hr + pitchPx, hr * 2, hr + pitchPx);
  ctx.fillStyle = '#7a5230'; ctx.fillRect(-hr, pitchPx, hr * 2, hr);
  ctx.fillStyle = '#fff'; ctx.fillRect(-hr, pitchPx - 1.5, hr * 2, 3);
  ctx.restore();
  ctx.strokeStyle = 'rgba(160,225,255,0.8)'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(hx, hy, hr, 0, 7); ctx.stroke();
  ctx.strokeStyle = '#ffb020'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(hx - 34, hy); ctx.lineTo(hx - 12, hy); ctx.moveTo(hx + 12, hy); ctx.lineTo(hx + 34, hy); ctx.stroke();
  ctx.fillStyle = '#ffb020'; ctx.beginPath(); ctx.arc(hx, hy, 4, 0, 7); ctx.fill();
  ctx.fillStyle = '#7fa8c4'; ctx.font = `800 15px ${FONT}`; ctx.textAlign = 'center';

  // throttle + fuel + hull
  bar(ctx, 742, 648, 210, 17, p.throttle, '#ffb020', 'THROTTLE', `${Math.round(p.throttle * 100)}%`);
  bar(ctx, 742, 694, 210, 17, p.fuel / 100, p.fuel < 22 ? '#ff6b57' : '#2ee6a8', 'FUEL', `${Math.round(p.fuel)}%`);
  bar(ctx, 992, 648, 238, 17, p.hull / p.hullMax, p.hull < p.hullMax * 0.35 ? '#ff6b57' : '#4cc9f0', 'HULL', `${Math.max(0, Math.round(p.hull / p.hullMax * 100))}%`);
  bar(ctx, 992, 694, 238, 17, G.cargo / 100, '#c39bff', G.mission.type === 'courier' ? 'CARGO' : 'SUPPLIES', `${Math.round(G.cargo)}%`);

  if (minimal) return;
  // contextual hint, one line only
  ctx.fillStyle = 'rgba(8,18,32,0.72)';
  const hint = objectiveHint(G);
  ctx.font = `800 19px ${FONT}`;
  const hw = ctx.measureText(hint).width + 44;
  ctx.beginPath(); ctx.roundRect(640 - hw / 2, 548, hw, 36, 18); ctx.fill();
  ctx.fillStyle = '#ffe2ae'; ctx.textAlign = 'center';
  ctx.fillText(hint, 640, 573);
}

export function drawTitle(ctx, G) {
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(6,16,30,0.42)'; ctx.fillRect(0, 0, 1280, 720);
  ctx.fillStyle = '#ffb020'; ctx.font = `900 26px ${FONT}`;
  ctx.fillText('✈  12 MISSIONS · 3 AIRCRAFT · 3 STORM REGIONS  ✈', 640, 118);
  ctx.font = `900 118px ${FONT}`;
  ctx.lineWidth = 10; ctx.strokeStyle = 'rgba(8,24,44,0.85)';
  ctx.strokeText('STORMWING', 640, 228);
  const grad = ctx.createLinearGradient(0, 140, 0, 235);
  grad.addColorStop(0, '#ffffff'); grad.addColorStop(0.55, '#ffe9b0'); grad.addColorStop(1, '#ff8a14');
  ctx.fillStyle = grad; ctx.fillText('STORMWING', 640, 228);
  ctx.fillStyle = '#eaf6ff'; ctx.font = `900 40px ${FONT}`;
  ctx.fillText('RUNWAY TO RESCUE', 640, 282);
  ctx.fillStyle = '#cfe9f7'; ctx.font = `600 23px ${FONT}`;
  ctx.fillText('Fly relief through the storm — thread the rings, drop the supplies, land on the lit runway.', 640, 326);
  button(G, ctx, 470, 368, 340, 66, '▶  FLY THE CAMPAIGN', 'hangar', { primary: true, size: 26 });
  button(G, ctx, 470, 450, 340, 54, 'HOW TO FLY', 'help', { size: 22 });
  ctx.fillStyle = 'rgba(220,240,255,0.85)'; ctx.font = `600 19px ${FONT}`;
  ctx.fillText('← → bank · ↑ climb · ↓ descend · SHIFT/CTRL throttle · SPACE drop · ESC pause · M mute', 640, 548);
  if (G.save.credits || Object.keys(G.save.completed).length) {
    ctx.fillStyle = '#ffd98a'; ctx.font = `800 21px ${FONT}`;
    ctx.fillText(`Campaign: ${Object.keys(G.save.completed).length}/12 missions · ${G.save.credits} credits · ${Object.keys(G.save.achievements).length}/12 achievements`, 640, 586);
  }
  if (G.overlay === 'help') {
    panel(ctx, 290, 120, 700, 470, 'rgba(8,20,38,0.96)');
    ctx.fillStyle = '#ffb020'; ctx.font = `900 36px ${FONT}`; ctx.textAlign = 'center';
    ctx.fillText('HOW TO FLY', 640, 178);
    ctx.fillStyle = '#eaf6ff'; ctx.font = `600 23px ${FONT}`; ctx.textAlign = 'left';
    const lines = [
      '🕹  Bank & climb:  ← → ↑ ↓  or  A D W S  (hold mouse to steer)',
      '🔥  Throttle:  SHIFT up · CTRL down · mouse wheel',
      '🎯  Follow the amber ring — the dashed line points to it',
      '📦  Supply missions: press SPACE over the amber zone',
      '🛬  Landing: slow below 110 kt, level wings, gentle descent',
      '⛈  Storms build along the route: gusts push you sideways',
      '🏅  Medals for finishing, beating par, and a clean airframe',
      '★  Golden shortcut rings: small, off-line, +250 if you dare',
      '🌀  Ride thermals for free altitude · skim low for LOW PASS +150',
      '💰  Earn credits → 9 upgrade levels → unlock 3 aircraft',
    ];
    lines.forEach((l, i) => ctx.fillText(l, 350, 232 + i * 40));
    button(G, ctx, 520, 512, 240, 52, 'CLOSE', 'close-overlay', { primary: true });
  }
}

export function drawHangar(ctx, G) {
  ctx.fillStyle = 'rgba(6,16,30,0.66)'; ctx.fillRect(0, 0, 1280, 720);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff'; ctx.font = `900 44px ${FONT}`;
  ctx.fillText('HANGAR & MISSIONS', 44, 66);
  ctx.fillStyle = '#ffd98a'; ctx.font = `900 27px ${FONT}`; ctx.textAlign = 'right';
  ctx.fillText(`💰 ${G.save.credits} CREDITS`, 1236, 64);
  ctx.textAlign = 'left';

  // aircraft cards
  AIRCRAFT.forEach((ac, i) => {
    const x = 44 + i * 404, y = 92, w = 384, h = 128;
    const unlocked = aircraftUnlocked(G.save, i), selected = G.save.aircraft === i;
    panel(ctx, x, y, w, h, selected ? 'rgba(90,52,8,0.9)' : 'rgba(10,22,38,0.88)', selected ? '#ffb020' : 'rgba(120,200,240,0.35)');
    ctx.fillStyle = ac.accent; ctx.fillRect(x, y, 10, h);
    ctx.fillStyle = '#fff'; ctx.font = `900 32px ${FONT}`;
    ctx.fillText(unlocked ? ac.name : `🔒 ${ac.name}`, x + 26, y + 42);
    ctx.fillStyle = '#8fd8f2'; ctx.font = `800 18px ${FONT}`;
    ctx.fillText(unlocked ? ac.role.toUpperCase() : `UNLOCK: FINISH MISSION ${ac.unlockAfter + 1}`, x + 26, y + 70);
    ctx.fillStyle = '#cfe9f7'; ctx.font = `600 17px ${FONT}`;
    ctx.fillText(unlocked ? `Top ${Math.round(ac.maxSpeed * 1.944)} kt · Hull ${ac.hull} · ${ac.props === 2 ? 'Twin prop' : 'Single prop'}` : ac.blurb, x + 26, y + 100);
    if (selected) { ctx.fillStyle = '#ffb020'; ctx.font = `900 19px ${FONT}`; ctx.textAlign = 'right'; ctx.fillText('✓ SELECTED', x + w - 18, y + 42); ctx.textAlign = 'left'; }
    if (unlocked) G.buttons.push({ x, y, w, h, action: `aircraft:${i}` });
  });

  // mission grid 4 x 3 by region
  MISSIONS.forEach((m, i) => {
    const col = i % 4, row = Math.floor(i / 4);
    const x = 44 + col * 304, y = 244 + row * 104, w = 288, h = 90;
    const unlocked = missionUnlocked(G.save, i), done = !!G.save.completed[i];
    panel(ctx, x, y, w, h, done ? 'rgba(14,54,38,0.9)' : 'rgba(10,22,38,0.88)', done ? '#2ee6a8' : 'rgba(120,200,240,0.35)');
    ctx.fillStyle = '#8fd8f2'; ctx.font = `800 15px ${FONT}`;
    ctx.fillText(`${REGIONS[m.region].name} · ${m.type.toUpperCase()}`, x + 16, y + 26);
    ctx.fillStyle = unlocked ? '#fff' : '#7d93a8'; ctx.font = `900 23px ${FONT}`;
    ctx.fillText(`${i + 1}. ${unlocked ? m.name : '🔒 Locked'}`, x + 16, y + 56);
    ctx.fillStyle = '#ffd98a'; ctx.font = `800 17px ${FONT}`;
    const medals = G.save.medals[i] || 0;
    ctx.fillText(done ? `${'★'.repeat(medals)}${'☆'.repeat(3 - medals)}  best ${G.save.bestTimes[i] || '—'}s` : unlocked ? `par ${m.par}s · wind ${Math.round(m.wind * 1.944)} kt` : 'finish the previous mission', x + 16, y + 80);
    if (unlocked) G.buttons.push({ x, y, w, h, action: `mission:${i}` });
  });

  // upgrades row
  UPGRADES.forEach((u, i) => {
    const x = 44 + i * 404, y = 570, w = 384, h = 92;
    const rank = G.save.upgrades[u.id];
    panel(ctx, x, y, w, h);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fff'; ctx.font = `900 20px ${FONT}`;
    ctx.fillText(`${u.icon} ${u.name}`, x + 20, y + 32);
    ctx.fillStyle = '#cfe9f7'; ctx.font = `600 15px ${FONT}`;
    ctx.fillText(u.desc, x + 20, y + 58);
    ctx.fillStyle = '#ffb020'; ctx.font = `900 20px ${FONT}`;
    ctx.fillText('●'.repeat(rank) + '○'.repeat(3 - rank), x + 20, y + 82);
    if (rank < 3) button(G, ctx, x + w - 128, y + 20, 110, 52, `${u.costs[rank]} cr`, `upgrade:${u.id}`, { size: 20, disabled: G.save.credits < u.costs[rank] });
    else { ctx.fillStyle = '#2ee6a8'; ctx.font = `900 19px ${FONT}`; ctx.textAlign = 'right'; ctx.fillText('MAXED', x + w - 20, y + 52); ctx.textAlign = 'left'; }
  });
  button(G, ctx, 44, 676, 170, 38, '← TITLE', 'title', { size: 18 });
  const ach = Object.keys(G.save.achievements).length;
  ctx.fillStyle = '#cfe9f7'; ctx.font = `700 18px ${FONT}`; ctx.textAlign = 'right';
  ctx.fillText(`Achievements ${ach}/12 · click a mission to fly`, 1236, 700);
  ctx.textAlign = 'left';
}

export function drawDebrief(ctx, G) {
  const d = G.debrief;
  panel(ctx, 56, 84, 560, 518, 'rgba(8,20,38,0.94)', 'rgba(255,176,32,0.6)');
  ctx.textAlign = 'left';
  ctx.fillStyle = d.success ? '#2ee6a8' : '#ff6b57'; ctx.font = `900 46px ${FONT}`;
  ctx.fillText(d.success ? 'MISSION COMPLETE' : 'MISSION FAILED', 92, 158);
  ctx.fillStyle = '#fff'; ctx.font = `900 30px ${FONT}`;
  ctx.fillText(`${G.mission.name} · GRADE ${d.grade}`, 92, 200);
  // medals
  const medalNames = ['FINISH', 'BEAT PAR', 'CLEAN HULL'];
  medalNames.forEach((name, i) => {
    const x = 92 + i * 168;
    ctx.fillStyle = d.medals[i] ? '#ffb020' : 'rgba(255,255,255,0.16)';
    ctx.beginPath(); ctx.arc(x + 34, 258, 30, 0, 7); ctx.fill();
    ctx.fillStyle = d.medals[i] ? '#231303' : '#7d93a8'; ctx.font = `900 30px ${FONT}`; ctx.textAlign = 'center';
    ctx.fillText('★', x + 34, 270);
    ctx.fillStyle = '#cfe9f7'; ctx.font = `800 15px ${FONT}`;
    ctx.fillText(name, x + 34, 308);
    ctx.textAlign = 'left';
  });
  // flight recorder route trace
  panel(ctx, 92, 330, 488, 128, 'rgba(10,30,52,0.9)');
  ctx.fillStyle = '#8fd8f2'; ctx.font = `800 16px ${FONT}`;
  ctx.fillText('✈ FLIGHT RECORDER — ROUTE TRACE', 110, 356);
  const rec = G.recorder;
  if (rec.length > 1) {
    const maxZ = Math.max(...rec.map((r) => r.z), 1);
    ctx.strokeStyle = '#ffb020'; ctx.lineWidth = 3; ctx.beginPath();
    rec.forEach((r, i) => {
      const x = 116 + (r.z / maxZ) * 440, y = 436 - Math.min(58, r.y / 3.4);
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    });
    ctx.stroke();
    ctx.fillStyle = '#7df0ff'; ctx.beginPath(); ctx.arc(116, 436 - Math.min(58, rec[0].y / 3.4), 5, 0, 7); ctx.fill();
    ctx.fillStyle = '#2ee6a8'; ctx.beginPath(); ctx.arc(116 + 440, 436 - Math.min(58, rec[rec.length - 1].y / 3.4), 6, 0, 7); ctx.fill();
  }
  ctx.fillStyle = '#eaf6ff'; ctx.font = `700 21px ${FONT}`;
  ctx.fillText(`Time ${Math.round(G.elapsed + G.timePenalty)}s (par ${G.mission.par}s) · Hull ${Math.max(0, Math.round(G.plane.hull))}% · Misses ${G.missed}`, 92, 496);
  if (d.success) {
    ctx.fillStyle = '#ffd98a'; ctx.font = `900 30px ${FONT}`;
    ctx.fillText(`+${d.credits} CREDITS · SCORE ${d.score ?? G.score}`, 92, 538);
  } else {
    ctx.fillStyle = '#ffb3a7'; ctx.font = `700 21px ${FONT}`;
    ctx.fillText(d.reason, 92, 538);
  }
  if (d.unlocked) {
    ctx.fillStyle = '#7df0ff'; ctx.font = `900 25px ${FONT}`;
    ctx.fillText(`✈ ${d.unlocked} UNLOCKED!`, 92, 576);
  }
  if (d.newAchievements?.length) {
    ctx.fillStyle = '#c39bff'; ctx.font = `800 19px ${FONT}`;
    ctx.fillText(`🏆 ${d.newAchievements.map((a) => a.name).join(' · ')}`, 92, 606);
  }
  button(G, ctx, 660, 500, 250, 60, d.success && G.missionIndex < 11 ? 'NEXT MISSION ▶' : 'FLY AGAIN', d.success && G.missionIndex < 11 ? `mission:${G.missionIndex + 1}` : `mission:${G.missionIndex}`, { primary: true, size: 22 });
  button(G, ctx, 930, 500, 250, 60, 'HANGAR', 'hangar', { size: 22 });
}

export function drawPause(ctx, G) {
  ctx.fillStyle = 'rgba(6,16,30,0.62)'; ctx.fillRect(0, 0, 1280, 720);
  panel(ctx, 440, 190, 400, 330, 'rgba(8,20,38,0.96)');
  ctx.fillStyle = '#fff'; ctx.font = `900 44px ${FONT}`; ctx.textAlign = 'center';
  ctx.fillText('PAUSED', 640, 262);
  button(G, ctx, 520, 292, 240, 54, 'RESUME', 'resume', { primary: true });
  button(G, ctx, 520, 360, 240, 54, 'RESTART (R)', `mission:${G.missionIndex}`);
  button(G, ctx, 520, 428, 240, 54, 'HANGAR', 'hangar');
}
