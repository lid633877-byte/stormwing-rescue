// Chase-view pseudo-3D renderer: projected terrain strips, landmarks, rings,
// runway, weather and the aircraft — all drawn in code, no image assets.
import { REGIONS } from './data.js';

export const VIEW = { W: 1280, H: 720, horizon: 318, focal: 640 };

export function hash(a, b) {
  let h = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return h - Math.floor(h);
}

// Project a world point. Camera sits just behind/above the aircraft.
export function project(G, wx, wy, wz) {
  const dz = wz - G.plane.z + 26;
  if (dz < 6) return null;
  const s = VIEW.focal / dz;
  return {
    x: VIEW.W / 2 + (wx - G.plane.x) * s - G.plane.heading * 5.5,
    y: VIEW.horizon - G.plane.pitch * 2.2 + (G.plane.y + 15 - wy) * s,
    s, dz,
  };
}

function poly(ctx, pts, fill) {
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
}

function groundColor(region, regionId, cx, segZ) {
  const h = hash(Math.floor(cx / 90), segZ);
  if (regionId === 'coast') {
    if (cx < -210) return region.water[Math.floor(h * 3)];
    if (cx < -130) return region.sand;
    if (cx > 430) return region.dark;
    return region.land[Math.floor(h * 4)];
  }
  if (regionId === 'canyon') {
    const riverX = Math.sin(segZ * 0.55) * 150 - 60;
    if (Math.abs(cx - riverX) < 55) return region.water[Math.floor(h * 3)];
    const terrace = Math.min(3, Math.floor(Math.abs(cx) / 190));
    return region.land[(terrace + Math.floor(h * 2)) % 4];
  }
  // frost
  if (cx < -260) return region.water[Math.floor(h * 3)];
  if (cx < -190) return region.sand;
  return region.land[Math.floor(h * 4)];
}

function drawTerrain(ctx, G, region) {
  const dists = [0, 40, 90, 160, 260, 400, 580, 810, 1100, 1450, 1900, 2450];
  const edges = [-1100, -650, -430, -300, -210, -130, -60, 0, 60, 130, 210, 300, 430, 650, 1100];
  // far to near so nearer strips paint over
  for (let i = dists.length - 2; i >= 0; i--) {
    const z1 = G.plane.z - 30 + dists[i], z2 = G.plane.z - 30 + dists[i + 1];
    const segZ = Math.floor(z1 / 90);
    for (let j = 0; j < edges.length - 1; j++) {
      const x1 = edges[j], x2 = edges[j + 1];
      const a = project(G, x1, 0, z2), b = project(G, x2, 0, z2);
      const c = project(G, x2, 0, z1), d = project(G, x1, 0, z1);
      if (!a || !b || !c || !d) continue;
      poly(ctx, [a, b, c, d], groundColor(region, G.mission.region, (x1 + x2) / 2, segZ));
    }
    // seeded detail: trees / rocks / snow lumps / rooftops in this strip
    if (dists[i] < 1200) {
      for (let k = 0; k < 7; k++) {
        const hx = hash(segZ * 3 + k, k * 7), hz = hash(k * 13, segZ);
        const wx = -520 + hx * 1040, wz = z1 + hz * (z2 - z1);
        if (G.mission.region === 'coast' && wx < -150) continue;
        if (Math.abs(wx) < 45) continue; // keep the corridor readable
        const p = project(G, wx, 0, wz);
        if (!p) continue;
        const sz = Math.max(1.5, 9 * p.s);
        ctx.fillStyle = G.mission.region === 'frost' ? '#8fb0cc' : G.mission.region === 'canyon' ? '#7c3f22' : '#175c38';
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - sz * 1.7); ctx.lineTo(p.x - sz * 0.55, p.y); ctx.lineTo(p.x + sz * 0.55, p.y);
        ctx.closePath(); ctx.fill();
      }
    }
    // fog wash on far strips
    if (dists[i] > 700) {
      const p = project(G, 0, 0, z2);
      if (p) {
        ctx.fillStyle = region.fog + Math.min(0.5, (dists[i] - 700) / 3400 + G.weatherNow * 0.16) + ')';
        ctx.fillRect(0, p.y - 2, VIEW.W, VIEW.H - p.y + 2);
      }
    }
  }
}

function drawSky(ctx, G, region) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.horizon + 60);
  const storm = G.weatherNow;
  grad.addColorStop(0, storm > 0.6 ? '#232f47' : region.sky[0]);
  grad.addColorStop(0.62, storm > 0.6 ? '#4a5d7d' : region.sky[1]);
  grad.addColorStop(1, region.sky[2]);
  ctx.fillStyle = grad; ctx.fillRect(0, 0, VIEW.W, VIEW.H);
  // sun with halo
  const sunX = 980 - G.plane.heading * 4, sunY = 118;
  const halo = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 150);
  halo.addColorStop(0, 'rgba(255,243,196,0.95)'); halo.addColorStop(0.25, 'rgba(255,240,190,0.45)'); halo.addColorStop(1, 'rgba(255,240,190,0)');
  ctx.fillStyle = halo; ctx.fillRect(sunX - 160, sunY - 160, 320, 320);
  ctx.fillStyle = region.sun; ctx.beginPath(); ctx.arc(sunX, sunY, 30, 0, 7); ctx.fill();
  // distant mountain / glacier silhouette, parallax with lateral position
  ctx.fillStyle = G.mission.region === 'frost' ? 'rgba(120,150,190,0.75)' : G.mission.region === 'canyon' ? 'rgba(150,84,48,0.65)' : 'rgba(46,110,96,0.6)';
  ctx.beginPath(); ctx.moveTo(0, VIEW.horizon);
  for (let x = 0; x <= VIEW.W; x += 64) {
    const peak = 46 + hash(Math.floor((x + G.plane.x * 0.6) / 64), 7) * 95;
    ctx.lineTo(x, VIEW.horizon - peak);
  }
  ctx.lineTo(VIEW.W, VIEW.horizon); ctx.closePath(); ctx.fill();
  // clouds: seeded billboards drifting with the world
  for (let i = 0; i < 26; i++) {
    const cz = G.plane.z + ((i * 173 + 220) % 2400);
    const cx = -700 + hash(i, 31) * 1400;
    const cy = 400 + hash(i, 47) * 220;
    const p = project(G, cx, cy, cz);
    if (!p || p.y > VIEW.horizon + 30) continue;
    const w = Math.min(210, 95 * p.s * 2.2), dark = storm > 0.55;
    ctx.fillStyle = dark ? 'rgba(52,64,88,0.82)' : 'rgba(255,255,255,0.78)';
    for (const [ox, oy, r] of [[0, 0, 0.5], [-0.42, 0.1, 0.36], [0.42, 0.08, 0.4], [0.12, -0.22, 0.38]]) {
      ctx.beginPath(); ctx.ellipse(p.x + ox * w, p.y + oy * w * 0.4, w * r, w * r * 0.42, 0, 0, 7); ctx.fill();
    }
    if (dark) { ctx.fillStyle = 'rgba(30,40,60,0.55)'; ctx.beginPath(); ctx.ellipse(p.x, p.y + w * 0.12, w * 0.52, w * 0.16, 0, 0, 7); ctx.fill(); }
  }
  // lightning in heavy weather (deterministic in shot mode)
  if (storm > 0.8 && (G.shotMode === 'storm' || hash(Math.floor(G.time * 2), 99) > 0.93)) {
    ctx.strokeStyle = 'rgba(255,246,180,0.95)'; ctx.lineWidth = 4; ctx.beginPath();
    let lx = 210, ly = 60; ctx.moveTo(lx, ly);
    for (const [dx, dy] of [[26, 52], [-18, 44], [30, 58], [-12, 50], [22, 66]]) { lx += dx; ly += dy; ctx.lineTo(lx, ly); }
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,246,180,0.35)'; ctx.lineWidth = 11; ctx.stroke();
  }
}

function box(ctx, G, wx, wy, wz, w, h, depth, cTop, cSide) {
  const a = project(G, wx - w / 2, wy + h, wz), b = project(G, wx + w / 2, wy + h, wz);
  const c = project(G, wx + w / 2, wy, wz), d = project(G, wx - w / 2, wy, wz);
  const a2 = project(G, wx - w / 2, wy + h, wz + depth), b2 = project(G, wx + w / 2, wy + h, wz + depth);
  if (!a || !b || !c || !d || !a2 || !b2) return;
  poly(ctx, [a, b, c, d], cSide);
  poly(ctx, [a, a2, b2, b], cTop);
}

function drawLandmarks(ctx, G, region) {
  const kind = region.landmark, base = Math.floor(G.plane.z / 2600) * 2600;
  for (let rep = 0; rep < 2; rep++) {
    const z0 = base + rep * 2600;
    if (kind === 'lighthouse') {
      const p = project(G, -218, 0, z0 + 1500);
      if (p && p.dz < 2400) {
        const h = 98 * p.s, w = Math.max(3, 16 * p.s);
        for (let i = 0; i < 5; i++) {
          ctx.fillStyle = i % 2 ? '#e23b2e' : '#ffffff';
          ctx.fillRect(p.x - w / 2 + i * w * 0.06, p.y - h + (h / 5) * i, w - i * w * 0.12, h / 5);
        }
        ctx.fillStyle = '#22303e'; ctx.fillRect(p.x - w * 0.42, p.y - h - 7 * p.s, w * 0.84, 8 * p.s);
        const beam = ctx.createRadialGradient(p.x, p.y - h, 2, p.x, p.y - h, 90 * p.s);
        beam.addColorStop(0, 'rgba(255,240,170,0.85)'); beam.addColorStop(1, 'rgba(255,240,170,0)');
        ctx.fillStyle = beam; ctx.fillRect(p.x - 95 * p.s, p.y - h - 95 * p.s, 190 * p.s, 190 * p.s);
      }
      // harbor warehouses + boats on the right
      for (let i = 0; i < 5; i++) box(ctx, G, 238 + i * 20, 0, z0 + 620 + i * 175, 52, 24 + hash(i, rep) * 16, 46, '#8a4b32', i % 2 ? '#e8e0cc' : '#cfd8dc');
      for (let i = 0; i < 3; i++) box(ctx, G, -330 - i * 55, 0, z0 + 500 + i * 320, 16, 9, 44, '#f4f4f4', '#d63c2a');
    } else if (kind === 'bridge') {
      const z = z0 + 1400, a = project(G, -420, 46, z), b = project(G, 420, 46, z);
      if (a && b && a.dz < 2400) {
        ctx.strokeStyle = '#5d3a24'; ctx.lineWidth = Math.max(2, 5 * a.s);
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.quadraticCurveTo((a.x + b.x) / 2, a.y + 60 * a.s, b.x, b.y); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(a.x, a.y - 34 * a.s); ctx.quadraticCurveTo((a.x + b.x) / 2, a.y - 4 * a.s, b.x, b.y - 34 * a.s); ctx.stroke();
        for (let i = 0; i <= 8; i++) {
          const t = i / 8, x = a.x + (b.x - a.x) * t, yTop = a.y - 34 * a.s + Math.sin(t * Math.PI) * 30 * a.s;
          ctx.beginPath(); ctx.moveTo(x, yTop); ctx.lineTo(x, yTop + 92 * a.s); ctx.stroke();
        }
      }
      for (let i = 0; i < 4; i++) box(ctx, G, 300 + i * 70, 0, z0 + 650 + i * 210, 40, 16, 36, '#a85a34', '#e6d3ae');
    } else {
      // research station: domes + antenna + lit windows
      for (let i = 0; i < 4; i++) {
        const p = project(G, 265 + i * 66, 0, z0 + 820 + i * 150);
        if (!p || p.dz > 2400) continue;
        const r = 26 * p.s;
        ctx.fillStyle = '#f2f7fb'; ctx.beginPath(); ctx.arc(p.x, p.y, r, Math.PI, 0); ctx.fill();
        ctx.fillStyle = '#ffb347';
        for (let wnd = 0; wnd < 3; wnd++) ctx.fillRect(p.x - r * 0.55 + wnd * r * 0.45, p.y - r * 0.42, Math.max(1.5, r * 0.16), Math.max(1.5, r * 0.16));
      }
      const mast = project(G, 330, 0, z0 + 1050);
      if (mast && mast.dz < 2400) {
        ctx.strokeStyle = '#d7e5f0'; ctx.lineWidth = Math.max(1.5, 3 * mast.s);
        ctx.beginPath(); ctx.moveTo(mast.x, mast.y); ctx.lineTo(mast.x, mast.y - 88 * mast.s); ctx.stroke();
        ctx.fillStyle = (Math.floor(G.time * 1.6) % 2) ? '#ff4444' : '#7a1a1a';
        ctx.beginPath(); ctx.arc(mast.x, mast.y - 90 * mast.s, Math.max(2, 4.5 * mast.s), 0, 7); ctx.fill();
      }
      // glacier shards left
      for (let i = 0; i < 5; i++) {
        const p = project(G, -330 - hash(i, rep) * 160, 0, z0 + 420 + i * 430);
        if (!p || p.dz > 2400) continue;
        const h = (46 + hash(i, 3) * 50) * p.s, w = 30 * p.s;
        poly(ctx, [{ x: p.x - w, y: p.y }, { x: p.x, y: p.y - h }, { x: p.x + w * 0.4, y: p.y }], '#bcd9ee');
        poly(ctx, [{ x: p.x, y: p.y - h }, { x: p.x + w, y: p.y }, { x: p.x + w * 0.4, y: p.y }], '#8fb8d8');
      }
    }
  }
}

function drawRunway(ctx, G) {
  const r = G.runway; if (!r) return;
  const a = project(G, r.x - r.w / 2, 0, r.z1), b = project(G, r.x + r.w / 2, 0, r.z1);
  const c = project(G, r.x + r.w / 2, 0, r.z0), d = project(G, r.x - r.w / 2, 0, r.z0);
  if (!a || !b || !c || !d) return;
  poly(ctx, [a, b, c, d], '#2c3440');
  // threshold stripes + centreline dashes
  ctx.fillStyle = '#f5f7fa';
  for (let i = 0; i < 6; i++) {
    const x = r.x - r.w / 2 + (i + 0.5) * (r.w / 6);
    const p1 = project(G, x - 1.6, 0, r.z0 + 26), p2 = project(G, x + 1.6, 0, r.z0 + 26);
    const p3 = project(G, x + 1.6, 0, r.z0 + 4), p4 = project(G, x - 1.6, 0, r.z0 + 4);
    if (p1 && p2 && p3 && p4) poly(ctx, [p1, p2, p3, p4], '#f5f7fa');
  }
  for (let z = r.z0 + 60; z < r.z1 - 30; z += 70) {
    const p1 = project(G, r.x - 1.1, 0, z + 34), p2 = project(G, r.x + 1.1, 0, z + 34);
    const p3 = project(G, r.x + 1.1, 0, z), p4 = project(G, r.x - 1.1, 0, z);
    if (p1 && p2 && p3 && p4) poly(ctx, [p1, p2, p3, p4], 'rgba(245,247,250,0.92)');
  }
  // edge lights with glow — the "lit runway" the brief asks for
  for (let z = r.z0; z <= r.z1; z += 55) {
    for (const side of [-1, 1]) {
      const p = project(G, r.x + side * (r.w / 2 + 3), 0, z);
      if (!p) continue;
      const rGlow = Math.max(2, 7 * p.s);
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, rGlow * 2.4);
      g.addColorStop(0, 'rgba(255,190,80,0.95)'); g.addColorStop(1, 'rgba(255,190,80,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, rGlow * 2.4, 0, 7); ctx.fill();
      ctx.fillStyle = '#ffd98a'; ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1.2, rGlow * 0.45), 0, 7); ctx.fill();
    }
  }
  // PAPI-style approach lights
  for (let i = 0; i < 4; i++) {
    const p = project(G, r.x - r.w / 2 - 14, 0, r.z0 + i * 16);
    if (!p) continue;
    ctx.fillStyle = i < 2 ? '#ff5544' : '#ffffff';
    ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1.6, 3.4 * p.s), 0, 7); ctx.fill();
  }
}

function drawObjectives(ctx, G) {
  // drop zone: glowing ground target + beacon
  if (G.dropzone && !G.dropzone.done) {
    const dz = G.dropzone;
    for (const [rad, col] of [[dz.r, 'rgba(255,170,40,0.30)'], [dz.r * 0.62, 'rgba(255,170,40,0.38)'], [dz.r * 0.3, 'rgba(255,90,40,0.55)']]) {
      const pts = [];
      for (let i = 0; i < 28; i++) {
        const t = (i / 28) * Math.PI * 2;
        const p = project(G, dz.x + Math.cos(t) * rad, 0, dz.z + Math.sin(t) * rad);
        if (p) pts.push(p);
      }
      if (pts.length > 8) poly(ctx, pts, col);
    }
    const top = project(G, dz.x, 240, dz.z), bot = project(G, dz.x, 0, dz.z);
    if (top && bot) {
      const g = ctx.createLinearGradient(0, top.y, 0, bot.y);
      g.addColorStop(0, 'rgba(255,180,60,0)'); g.addColorStop(1, 'rgba(255,180,60,0.4)');
      ctx.fillStyle = g; ctx.fillRect(bot.x - 9 * bot.s, top.y, 18 * bot.s, bot.y - top.y);
    }
    // outpost tents beside the zone
    for (let i = 0; i < 3; i++) box(ctx, G, dz.x + 95 + i * 34, 0, dz.z - 30 + i * 42, 22, 11, 20, '#b85c30', '#f0e2c4');
  }
  // rings / checkpoints, far to near; next objective pulses amber, later ones pale
  const objs = [...G.objectives].filter((o) => !o.done && o.z > G.plane.z - 60).sort((a, b) => b.z - a.z);
  for (const o of objs) {
    const p = project(G, o.x, o.y, o.z);
    if (!p) continue;
    const isNext = o === G.objectives[G.objIndex];
    const rad = o.r * p.s;
    if (rad < 3) continue;
    const pulse = isNext ? 1 + Math.sin(G.time * 4) * 0.045 : 1;
    ctx.save();
    ctx.translate(p.x, p.y);
    if (isNext) {
      const g = ctx.createRadialGradient(0, 0, rad * 0.7, 0, 0, rad * 1.45);
      g.addColorStop(0, 'rgba(255,170,40,0)'); g.addColorStop(0.75, 'rgba(255,170,40,0.35)'); g.addColorStop(1, 'rgba(255,170,40,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, rad * 1.45, 0, 7); ctx.fill();
    }
    ctx.strokeStyle = isNext ? '#ffb020' : 'rgba(190,225,245,0.75)';
    ctx.lineWidth = Math.max(2.5, rad * 0.14);
    ctx.beginPath(); ctx.arc(0, 0, rad * pulse, 0, 7); ctx.stroke();
    ctx.strokeStyle = isNext ? '#ffe9b0' : 'rgba(255,255,255,0.6)';
    ctx.lineWidth = Math.max(1.2, rad * 0.045);
    ctx.beginPath(); ctx.arc(0, 0, rad * pulse * 0.9, 0, 7); ctx.stroke();
    // chevrons pointing through
    if (isNext && rad > 26) {
      ctx.fillStyle = '#ffb020';
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(s * rad * 1.18, -rad * 0.16); ctx.lineTo(s * rad * 1.38, 0); ctx.lineTo(s * rad * 1.18, rad * 0.16);
        ctx.closePath(); ctx.fill();
      }
    }
    ctx.restore();
  }
  // guidance line to next objective
  const next = G.objectives[G.objIndex];
  if (next && G.screen === 'flying') {
    const p = project(G, next.x, next.y, next.z);
    if (p) {
      ctx.save(); ctx.setLineDash([3, 11]); ctx.strokeStyle = 'rgba(255,200,90,0.5)'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(VIEW.W / 2, 470); ctx.lineTo(p.x, p.y); ctx.stroke(); ctx.restore();
    }
  }
}

function drawPackages(ctx, G) {
  for (const pkg of G.packages) {
    const p = project(G, pkg.x, pkg.y, pkg.z);
    if (!p) continue;
    const s = Math.max(4, 13 * p.s);
    // parachute canopy
    ctx.fillStyle = '#ff7a1a';
    ctx.beginPath(); ctx.arc(p.x, p.y - s * 1.5, s * 1.25, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#fff3e0';
    ctx.beginPath(); ctx.arc(p.x, p.y - s * 1.5, s * 0.62, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = 'rgba(40,40,40,0.7)'; ctx.lineWidth = 1.4;
    for (const dx of [-1.1, -0.4, 0.4, 1.1]) { ctx.beginPath(); ctx.moveTo(p.x + dx * s, p.y - s * 1.45); ctx.lineTo(p.x, p.y); ctx.stroke(); }
    ctx.fillStyle = '#8a5a2b'; ctx.fillRect(p.x - s * 0.55, p.y, s * 1.1, s * 0.85);
    ctx.fillStyle = '#ff7a1a'; ctx.fillRect(p.x - s * 0.55, p.y + s * 0.34, s * 1.1, s * 0.18);
  }
}

function drawWeather(ctx, G) {
  const w = G.weatherNow;
  if (w > 0.35) {
    // rain / snow streaks rushing past the camera
    const snow = G.mission.region === 'frost';
    ctx.strokeStyle = snow ? 'rgba(255,255,255,0.75)' : 'rgba(190,220,245,0.55)';
    ctx.lineWidth = snow ? 2.4 : 1.6;
    const n = Math.floor(w * 130);
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const fx = hash(i, Math.floor(G.time * 3)) * VIEW.W;
      const fy = (hash(i * 3, 5) * VIEW.H + G.time * (snow ? 260 : 900) * (0.6 + hash(i, 9))) % VIEW.H;
      ctx.moveTo(fx, fy); ctx.lineTo(fx + (snow ? 7 : 13) + G.windNow * 0.7, fy + (snow ? 9 : 26));
    }
    ctx.stroke();
  }
  // speed streaks at low altitude
  if (G.plane.y < 130 && G.screen === 'flying') {
    ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const side = i % 2 ? 1 : -1, fy = 180 + hash(i, Math.floor(G.time * 6)) * 420;
      const fx = VIEW.W / 2 + side * (330 + hash(i, 4) * 260);
      ctx.moveTo(fx, fy); ctx.lineTo(fx + side * 56, fy + 12);
    }
    ctx.stroke();
  }
}

// The hero: a big faceted chase-view aircraft, banked, props spinning, nav lights lit.
export function drawAircraft(ctx, G, cx = 640, cy = 512, scale = 1) {
  const ac = G.aircraft, bank = (G.plane.bank * Math.PI) / 180;
  const bob = Math.sin(G.time * 2.1) * 3;
  // ground shadow
  const sh = project(G, G.plane.x, 0, G.plane.z + 30);
  if (sh && G.plane.y < 420) {
    ctx.fillStyle = `rgba(10,25,35,${Math.max(0.05, 0.34 - G.plane.y / 1400)})`;
    ctx.beginPath(); ctx.ellipse(sh.x, sh.y, 120 * sh.s * 1.6, 16 * sh.s, 0, 0, 7); ctx.fill();
  }
  ctx.save();
  ctx.translate(cx, cy + bob);
  ctx.rotate(bank * 0.82);
  ctx.scale(scale * ac.span, scale);
  const W2 = 196; // half wingspan px
  // wings (swept, two tones + accent tips)
  for (const s of [-1, 1]) {
    poly(ctx, [{ x: s * 30, y: -8 }, { x: s * W2, y: 14 }, { x: s * W2, y: 34 }, { x: s * 34, y: 28 }], ac.wing);
    poly(ctx, [{ x: s * (W2 - 42), y: 8 }, { x: s * W2, y: 14 }, { x: s * W2, y: 34 }, { x: s * (W2 - 42), y: 29 }], ac.accent);
    ctx.strokeStyle = 'rgba(24,38,54,0.55)'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(s * 30, -8); ctx.lineTo(s * W2, 14); ctx.lineTo(s * W2, 34); ctx.lineTo(s * 34, 28); ctx.closePath(); ctx.stroke();
    // aileron line
    ctx.strokeStyle = 'rgba(30,40,55,0.35)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(s * 70, 8); ctx.lineTo(s * (W2 - 14), 32); ctx.stroke();
    // nav light: red left, green right
    ctx.fillStyle = s < 0 ? '#ff3b30' : '#2ee66b';
    ctx.beginPath(); ctx.arc(s * W2, 35, 5.5, 0, 7); ctx.fill();
    const g = ctx.createRadialGradient(s * W2, 35, 1, s * W2, 35, 26);
    g.addColorStop(0, s < 0 ? 'rgba(255,59,48,0.55)' : 'rgba(46,230,107,0.55)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(s * W2, 35, 26, 0, 7); ctx.fill();
  }
  // tailplane + fin
  for (const s of [-1, 1]) poly(ctx, [{ x: s * 12, y: 66 }, { x: s * 78, y: 84 }, { x: s * 78, y: 96 }, { x: s * 14, y: 86 }], ac.wing);
  poly(ctx, [{ x: -7, y: 88 }, { x: 0, y: 18 }, { x: 9, y: 88 }], ac.accent);
  ctx.fillStyle = '#ffffff'; ctx.font = '900 17px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('✦', 1, 66);
  // fuselage: tapered body with shaded sides
  poly(ctx, [{ x: -38, y: 34 }, { x: -30, y: -58 }, { x: 0, y: -88 }, { x: 30, y: -58 }, { x: 38, y: 34 }, { x: 20, y: 94 }, { x: -20, y: 94 }], ac.body);
  poly(ctx, [{ x: 0, y: -88 }, { x: 30, y: -58 }, { x: 38, y: 34 }, { x: 20, y: 94 }, { x: 0, y: 94 }], 'rgba(20,35,55,0.14)');
  // rescue stripe
  poly(ctx, [{ x: -37, y: 22 }, { x: 37, y: 22 }, { x: 36, y: 38 }, { x: -36, y: 38 }], ac.accent);
  // canopy with glass reflection
  poly(ctx, [{ x: -17, y: -30 }, { x: -13, y: -66 }, { x: 0, y: -76 }, { x: 13, y: -66 }, { x: 17, y: -30 }, { x: 10, y: -14 }, { x: -10, y: -14 }], ac.canopy);
  poly(ctx, [{ x: -12, y: -34 }, { x: -8, y: -62 }, { x: -1, y: -68 }, { x: -4, y: -34 }], 'rgba(190,235,255,0.75)');
  // pilot silhouette
  ctx.fillStyle = '#0d2233'; ctx.beginPath(); ctx.arc(0, -44, 8.5, 0, 7); ctx.fill();
  ctx.fillStyle = '#ffb020'; ctx.fillRect(-8.5, -50, 17, 4.5);
  // engine cowling + prop disc(s)
  const propAt = (px, py, r) => {
    ctx.fillStyle = 'rgba(25,35,50,0.20)';
    ctx.beginPath(); ctx.ellipse(px, py, r, r * 0.94, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(25,35,50,0.4)'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.ellipse(px, py, r, r * 0.94, 0, 0, 7); ctx.stroke();
    const a = G.time * 46;
    ctx.strokeStyle = 'rgba(30,40,55,0.75)'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    for (const off of [0, Math.PI]) {
      ctx.beginPath(); ctx.moveTo(px, py);
      ctx.lineTo(px + Math.cos(a + off) * r * 0.92, py + Math.sin(a + off) * r * 0.86); ctx.stroke();
    }
    ctx.fillStyle = ac.accent; ctx.beginPath(); ctx.arc(px, py, 7, 0, 7); ctx.fill();
  };
  if (ac.props === 2) {
    for (const s of [-1, 1]) {
      poly(ctx, [{ x: s * 92 - 15, y: 6 }, { x: s * 92 + 15, y: 6 }, { x: s * 92 + 12, y: 40 }, { x: s * 92 - 12, y: 40 }], ac.body);
      propAt(s * 92, 2, 34);
    }
  } else {
    propAt(0, -90, 38);
  }
  // damage scars + smoke source marker
  if (G.plane.hull < G.plane.hullMax * 0.75) {
    ctx.fillStyle = 'rgba(35,30,28,0.65)';
    for (const [x, y, r] of [[118, 30, 13], [142, 36, 8], [-24, 52, 9]]) {
      ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.55, 0.4, 0, 7); ctx.fill();
    }
  }
  ctx.restore();
  // smoke trail particles (world-anchored, drawn after the plane)
  for (const p of G.particles) {
    const pr = project(G, p.x, p.y, p.z);
    if (!pr) continue;
    ctx.fillStyle = `rgba(60,62,68,${p.life * 0.4})`;
    ctx.beginPath(); ctx.arc(pr.x, pr.y, Math.max(2, Math.min(30, p.size * pr.s * 0.14)), 0, 7); ctx.fill();
  }
}

export function drawScene(ctx, G) {
  const region = REGIONS[G.mission.region];
  ctx.save();
  // gentle camera roll with bank (reduced-motion setting damps it)
  const roll = (G.plane.bank * Math.PI) / 180 * (G.settings.reducedMotion ? 0.04 : 0.13);
  ctx.translate(VIEW.W / 2, VIEW.H / 2); ctx.rotate(-roll); ctx.translate(-VIEW.W / 2, -VIEW.H / 2);
  drawSky(ctx, G, region);
  drawTerrain(ctx, G, region);
  drawLandmarks(ctx, G, region);
  drawRunway(ctx, G);
  drawObjectives(ctx, G);
  drawPackages(ctx, G);
  ctx.restore();
  drawAircraft(ctx, G, 640, 496, 1.24);
  drawWeather(ctx, G);
  // storm vignette
  if (G.weatherNow > 0.55) {
    const v = ctx.createRadialGradient(640, 360, 320, 640, 360, 820);
    v.addColorStop(0, 'rgba(10,16,30,0)'); v.addColorStop(1, `rgba(10,16,30,${(G.weatherNow - 0.55) * 0.75})`);
    ctx.fillStyle = v; ctx.fillRect(0, 0, VIEW.W, VIEW.H);
  }
}
