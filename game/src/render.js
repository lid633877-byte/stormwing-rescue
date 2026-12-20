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
    // seeded detail: tree clusters, farmhouses, turbines, rock spires, pines
    if (dists[i] < 1500) {
      for (let k = 0; k < 11; k++) {
        const hx = hash(segZ * 3 + k, k * 7), hz = hash(k * 13, segZ);
        const wx = -560 + hx * 1120, wz = z1 + hz * (z2 - z1);
        if (G.mission.region === 'coast' && wx < -150) continue;
        if (G.mission.region === 'frost' && wx < -210) continue;
        if (Math.abs(wx) < 52) continue; // keep the corridor readable
        const p = project(G, wx, 0, wz);
        if (!p) continue;
        const sz = Math.max(1.6, 11 * p.s), kind = hash(k, segZ * 5);
        if (G.mission.region === 'canyon' && kind > 0.72) {
          // redstone spire with a lit face and a shadow face
          poly(ctx, [{ x: p.x - sz * 0.9, y: p.y }, { x: p.x, y: p.y - sz * 3.4 }, { x: p.x + sz * 0.25, y: p.y }], '#a8552f');
          poly(ctx, [{ x: p.x, y: p.y - sz * 3.4 }, { x: p.x + sz * 0.95, y: p.y }, { x: p.x + sz * 0.25, y: p.y }], '#7c3a20');
        } else if (kind > 0.86 && dists[i] < 900) {
          // farmhouse / outpost cabin: walls, roof, lit window
          ctx.fillStyle = G.mission.region === 'frost' ? '#dfe9f2' : '#f3e7cf';
          ctx.fillRect(p.x - sz * 1.1, p.y - sz * 1.15, sz * 2.2, sz * 1.15);
          poly(ctx, [{ x: p.x - sz * 1.35, y: p.y - sz * 1.1 }, { x: p.x, y: p.y - sz * 2.0 }, { x: p.x + sz * 1.35, y: p.y - sz * 1.1 }],
            G.mission.region === 'frost' ? '#5d7d9c' : '#b84a2e');
          ctx.fillStyle = '#ffd98a'; ctx.fillRect(p.x - sz * 0.28, p.y - sz * 0.85, sz * 0.56, sz * 0.5);
        } else if (G.mission.region === 'coast' && kind > 0.78 && wx > 240 && dists[i] < 1100) {
          // wind turbine on the headland, blades turning
          ctx.strokeStyle = '#eef4f6'; ctx.lineWidth = Math.max(1.4, sz * 0.22);
          ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x, p.y - sz * 3.6); ctx.stroke();
          const a0 = G.time * 1.7 + k;
          for (let b = 0; b < 3; b++) {
            const a = a0 + (b * Math.PI * 2) / 3;
            ctx.beginPath(); ctx.moveTo(p.x, p.y - sz * 3.6);
            ctx.lineTo(p.x + Math.cos(a) * sz * 1.7, p.y - sz * 3.6 + Math.sin(a) * sz * 1.7); ctx.stroke();
          }
        } else {
          // tree / pine cluster with a soft shadow
          ctx.fillStyle = 'rgba(10,30,25,0.20)';
          ctx.beginPath(); ctx.ellipse(p.x + sz * 0.5, p.y, sz * 0.9, sz * 0.22, 0, 0, 7); ctx.fill();
          ctx.fillStyle = G.mission.region === 'frost' ? '#3d6a8a' : G.mission.region === 'canyon' ? '#6d7a35' : '#175c38';
          for (const [ox, sc] of [[0, 1], [-0.62, 0.66], [0.62, 0.74]]) {
            ctx.beginPath();
            ctx.moveTo(p.x + ox * sz, p.y - sz * 2.0 * sc);
            ctx.lineTo(p.x + ox * sz - sz * 0.52 * sc, p.y);
            ctx.lineTo(p.x + ox * sz + sz * 0.52 * sc, p.y);
            ctx.closePath(); ctx.fill();
          }
          if (G.mission.region === 'frost') { ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(p.x, p.y - sz * 1.92, sz * 0.2, 0, 7); ctx.fill(); }
        }
      }
      // water sparkle + shoreline foam
      if (G.mission.region !== 'canyon') {
        for (let k = 0; k < 5; k++) {
          const wx = -620 + hash(segZ + k, 21) * 330, wz = z1 + hash(k, segZ + 4) * (z2 - z1);
          const p = project(G, wx, 0, wz);
          if (!p) continue;
          ctx.strokeStyle = 'rgba(220,248,255,0.5)'; ctx.lineWidth = Math.max(1, 1.8 * p.s);
          ctx.beginPath(); ctx.moveTo(p.x - 14 * p.s, p.y); ctx.lineTo(p.x + 14 * p.s, p.y); ctx.stroke();
        }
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

function drawRoad(ctx, G) {
  // a coast road with tiny cars / a canyon track: scale cue that reads at thumbnail size
  const roadX = G.mission.region === 'canyon' ? 190 : G.mission.region === 'frost' ? 150 : -96;
  for (let d = 0; d < 1700; d += 120) {
    const z1 = G.plane.z - 20 + d, z2 = z1 + 120;
    const a = project(G, roadX - 7, 0, z2), b = project(G, roadX + 7, 0, z2);
    const c = project(G, roadX + 7, 0, z1), e = project(G, roadX - 7, 0, z1);
    if (!a || !b || !c || !e) continue;
    poly(ctx, [a, b, c, e], G.mission.region === 'frost' ? '#8aa4ba' : '#4a4f55');
    const m1 = project(G, roadX - 0.7, 0, z2), m2 = project(G, roadX + 0.7, 0, z2);
    const m3 = project(G, roadX + 0.7, 0, z1 + 55), m4 = project(G, roadX - 0.7, 0, z1 + 55);
    if (m1 && m2 && m3 && m4) poly(ctx, [m1, m2, m3, m4], 'rgba(255,240,190,0.85)');
    if (hash(Math.floor(z1 / 120), 8) > 0.62) {
      const car = project(G, roadX + (hash(d, 3) > 0.5 ? 3.4 : -3.4), 0, z1 + 60);
      if (car) { ctx.fillStyle = ['#e23b2e', '#ffffff', '#ffb020'][Math.floor(hash(d, 6) * 3)]; ctx.fillRect(car.x - 4 * car.s, car.y - 3.4 * car.s, 8 * car.s, 3.4 * car.s); }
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
      if (pts.length > 8) { poly(ctx, pts, col); ctx.strokeStyle = 'rgba(255,150,20,0.9)'; ctx.lineWidth = 3; ctx.beginPath(); pts.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y))); ctx.closePath(); ctx.stroke(); }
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
  // guidance: beacon pillar, dashed line and a distance tag on the next objective
  const dropTarget = G.dropzone && !G.dropzone.done && G.screen === 'flying'
    ? { x: G.dropzone.x, y: 60, z: G.dropzone.z, r: G.dropzone.r, drop: true } : null;
  const next = dropTarget || G.objectives[G.objIndex];
  if (next && G.screen === 'flying') {
    const p = project(G, next.x, next.y, next.z);
    const ground = project(G, next.x, 0, next.z);
    if (p && ground && p.dz < 1600) {
      const g = ctx.createLinearGradient(0, p.y, 0, ground.y);
      g.addColorStop(0, 'rgba(255,176,32,0.34)'); g.addColorStop(1, 'rgba(255,176,32,0)');
      ctx.fillStyle = g;
      const bw = Math.max(3, 13 * p.s);
      ctx.fillRect(p.x - bw / 2, p.y, bw, ground.y - p.y);
    }
    if (p) {
      ctx.save(); ctx.setLineDash([3, 11]); ctx.strokeStyle = 'rgba(255,200,90,0.5)'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(VIEW.W / 2, 470); ctx.lineTo(p.x, p.y); ctx.stroke(); ctx.restore();
      const dist = Math.max(0, Math.round(next.z - G.plane.z));
      const label = `${next.drop ? 'DROP ZONE' : next.finish ? 'FINISH' : 'NEXT RING'} · ${dist} m`;
      ctx.font = '900 19px system-ui, sans-serif';
      const tw = ctx.measureText(label).width + 26;
      const lx = Math.max(12, Math.min(VIEW.W - tw - 12, p.x + next.r * p.s + 16));
      const ly = Math.max(196, Math.min(500, p.y - 17));
      ctx.fillStyle = 'rgba(20,14,2,0.82)';
      ctx.beginPath(); ctx.roundRect(lx, ly, tw, 34, 9); ctx.fill();
      ctx.strokeStyle = '#ffb020'; ctx.lineWidth = 1.8; ctx.stroke();
      ctx.fillStyle = '#ffd98a'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(label, lx + tw / 2, ly + 18);
      ctx.textBaseline = 'alphabetic';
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
  // wingtip contrails streaming toward the camera (speed you can see)
  if (G.screen === 'flying' && !G.plane.grounded) {
    for (const s of [-1, 1]) {
      const tipX = cx + s * 196 * scale * ac.span * Math.cos(bank * 0.82);
      const tipY = cy + bob + 30 * scale + s * Math.sin(bank * 0.82) * 150 * scale;
      const grad = ctx.createLinearGradient(tipX, tipY, tipX + s * 60, tipY + 190);
      grad.addColorStop(0, 'rgba(255,255,255,0.55)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.strokeStyle = grad; ctx.lineWidth = 7 * scale; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(tipX, tipY);
      ctx.quadraticCurveTo(tipX + s * 26, tipY + 95, tipX + s * 58, tipY + 196); ctx.stroke();
    }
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
  // panel lines, rivets and registration on the rear fuselage
  ctx.strokeStyle = 'rgba(30,45,65,0.35)'; ctx.lineWidth = 1.8;
  for (const yy of [-6, 14, 52, 74]) { ctx.beginPath(); ctx.moveTo(-34 + Math.abs(yy) * 0.12, yy); ctx.lineTo(34 - Math.abs(yy) * 0.12, yy); ctx.stroke(); }
  ctx.fillStyle = 'rgba(30,45,65,0.55)';
  for (let i = 0; i < 7; i++) { ctx.beginPath(); ctx.arc(-27 + i * 9, 57, 1.7, 0, 7); ctx.fill(); }
  ctx.fillStyle = 'rgba(20,35,55,0.72)'; ctx.font = '900 15px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(ac.id === 'albatross' ? 'SW-03' : ac.id === 'peregrine' ? 'SW-02' : 'SW-01', 0, 62);
  // landing gear down when low / on final, with wheel fairings
  if (G.plane.y < 130 || G.plane.grounded) {
    for (const s of [-1, 1]) {
      ctx.strokeStyle = '#33414f'; ctx.lineWidth = 6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(s * 26, 34); ctx.lineTo(s * 40, 76); ctx.stroke();
      ctx.fillStyle = '#1c2733'; ctx.beginPath(); ctx.ellipse(s * 42, 84, 10, 15, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#cfd8dc'; ctx.beginPath(); ctx.arc(s * 42, 84, 4.5, 0, 7); ctx.fill();
    }
    ctx.strokeStyle = '#33414f'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(0, -52); ctx.lineTo(0, -26); ctx.stroke();
    ctx.fillStyle = '#1c2733'; ctx.beginPath(); ctx.ellipse(0, -18, 7, 11, 0, 0, 7); ctx.fill();
  }
  // anti-collision strobe on the fin (double blink)
  const strobe = (G.time % 1.1) < 0.07 || ((G.time + 0.18) % 1.1) < 0.07;
  if (strobe) {
    const g = ctx.createRadialGradient(0, 30, 1, 0, 30, 34);
    g.addColorStop(0, 'rgba(255,70,50,0.9)'); g.addColorStop(1, 'rgba(255,70,50,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 30, 34, 0, 7); ctx.fill();
  }
  ctx.fillStyle = '#ff4632'; ctx.beginPath(); ctx.arc(0, 30, 4.5, 0, 7); ctx.fill();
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


// Wingman "Pip": a second rescue plane holding formation off your left wing.
function drawWingman(ctx, G) {
  if (G.screen !== 'flying' && G.screen !== 'paused') return;
  const wx = G.plane.x - 165 + Math.sin(G.time * 0.7) * 14;
  const wy = G.plane.y + 26 + Math.sin(G.time * 1.3) * 7;
  const wz = G.plane.z + 300;
  const p = project(G, wx, wy, wz);
  if (!p) return;
  const s = Math.max(0.32, Math.min(1.15, p.s * 1.55));
  // contrails
  ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 3.4 * s; ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(p.x + side * 74 * s, p.y + 12 * s);
    ctx.quadraticCurveTo(p.x + side * 92 * s, p.y + 62 * s, p.x + side * 118 * s, p.y + 118 * s); ctx.stroke();
  }
  ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(((G.plane.bank * 0.45 + Math.sin(G.time) * 4) * Math.PI) / 180); ctx.scale(s, s);
  for (const side of [-1, 1]) {
    poly(ctx, [{ x: side * 10, y: -4 }, { x: side * 78, y: 8 }, { x: side * 78, y: 19 }, { x: side * 12, y: 15 }], '#dfe9f2');
    poly(ctx, [{ x: side * 58, y: 5 }, { x: side * 78, y: 8 }, { x: side * 78, y: 19 }, { x: side * 58, y: 16 }], '#0fb5c9');
    ctx.fillStyle = side < 0 ? '#ff3b30' : '#2ee66b';
    ctx.beginPath(); ctx.arc(side * 78, 19, 3.6, 0, 7); ctx.fill();
  }
  poly(ctx, [{ x: -15, y: 16 }, { x: -11, y: -30 }, { x: 0, y: -42 }, { x: 11, y: -30 }, { x: 15, y: 16 }, { x: 8, y: 40 }, { x: -8, y: 40 }], '#eef3f6');
  poly(ctx, [{ x: -7, y: -14 }, { x: -5, y: -32 }, { x: 0, y: -37 }, { x: 5, y: -32 }, { x: 7, y: -14 }], '#0b2c44');
  poly(ctx, [{ x: -14, y: 8 }, { x: 14, y: 8 }, { x: 14, y: 16 }, { x: -14, y: 16 }], '#0fb5c9');
  ctx.fillStyle = 'rgba(25,35,50,0.22)';
  ctx.beginPath(); ctx.ellipse(0, -44, 17, 16, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(30,40,55,0.7)'; ctx.lineWidth = 3.4;
  const a = G.time * 44;
  ctx.beginPath(); ctx.moveTo(-Math.cos(a) * 15, -44 - Math.sin(a) * 14); ctx.lineTo(Math.cos(a) * 15, -44 + Math.sin(a) * 14); ctx.stroke();
  ctx.restore();
  ctx.font = '900 16px system-ui, sans-serif'; ctx.textAlign = 'center';
  const label = 'PIP · WINGMAN';
  const tw = ctx.measureText(label).width + 20;
  ctx.fillStyle = 'rgba(6,26,38,0.78)';
  ctx.beginPath(); ctx.roundRect(p.x - tw / 2, p.y - 86 * s - 30, tw, 26, 8); ctx.fill();
  ctx.strokeStyle = 'rgba(125,240,255,0.8)'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.fillStyle = '#aef3ff'; ctx.fillText(label, p.x, p.y - 86 * s - 12);
}

// Thermal columns, golden shortcut rings and the SOS rescue target.
function drawDepthLayer(ctx, G) {
  for (const t of G.thermals || []) {
    const base = project(G, t.x, 0, t.z), top = project(G, t.x, 380, t.z);
    if (!base || !top || base.dz > 1900) continue;
    const w = Math.max(6, t.r * base.s);
    const g = ctx.createLinearGradient(0, top.y, 0, base.y);
    g.addColorStop(0, 'rgba(174,243,255,0)'); g.addColorStop(1, 'rgba(174,243,255,0.32)');
    ctx.fillStyle = g; ctx.fillRect(base.x - w / 2, top.y, w, base.y - top.y);
    ctx.strokeStyle = 'rgba(174,243,255,0.75)'; ctx.lineWidth = Math.max(1.6, 3 * base.s);
    for (let i = 0; i < 4; i++) {
      const f = ((G.time * 0.22 + i / 4) % 1);
      const y = base.y - f * (base.y - top.y);
      const rw = w * (0.34 + f * 0.3);
      ctx.globalAlpha = 0.85 - f * 0.55;
      ctx.beginPath(); ctx.ellipse(base.x + Math.sin(G.time * 2 + i * 2) * rw * 0.24, y, rw, rw * 0.24, 0, 0, 7); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    if (base.dz < 1100 && top.y + 26 > 232) {
      ctx.font = '900 16px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(6,26,38,0.78)';
      const tw = ctx.measureText('🌀 THERMAL').width + 20;
      const lx = Math.max(tw / 2 + 8, Math.min(1280 - tw / 2 - 8, base.x));
      const ly = Math.max(140, top.y + 26);
      ctx.beginPath(); ctx.roundRect(lx - tw / 2, ly, tw, 26, 8); ctx.fill();
      ctx.fillStyle = '#aef3ff'; ctx.fillText('🌀 THERMAL', lx, ly + 18);
    }
  }
  for (const b of G.bonus || []) {
    if (b.done || b.missed || b.z < G.plane.z - 40) continue;
    const p = project(G, b.x, b.y, b.z);
    if (!p) continue;
    const rad = b.r * p.s;
    if (rad < 4) continue;
    const pulse = 1 + Math.sin(G.time * 5) * 0.07;
    ctx.save(); ctx.translate(p.x, p.y);
    const g = ctx.createRadialGradient(0, 0, rad * 0.5, 0, 0, rad * 1.8);
    g.addColorStop(0, 'rgba(255,225,77,0.34)'); g.addColorStop(1, 'rgba(255,225,77,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, rad * 1.8, 0, 7); ctx.fill();
    ctx.strokeStyle = '#ffe14d'; ctx.lineWidth = Math.max(3, rad * 0.2);
    ctx.beginPath(); ctx.arc(0, 0, rad * pulse, 0, 7); ctx.stroke();
    ctx.fillStyle = '#ffe14d'; ctx.font = `900 ${Math.max(13, rad * 0.95)}px system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('★', 0, 1);
    ctx.restore();
    if (p.dz < 950) {
      ctx.font = '900 16px system-ui, sans-serif'; ctx.textAlign = 'center';
      const label = '★ SHORTCUT +250';
      const tw = ctx.measureText(label).width + 20;
      ctx.fillStyle = 'rgba(38,28,2,0.84)';
      const lx = Math.max(tw / 2 + 8, Math.min(1280 - tw / 2 - 8, p.x));
      const ly = Math.max(140, p.y - rad - 38);
      ctx.beginPath(); ctx.roundRect(lx - tw / 2, ly, tw, 26, 8); ctx.fill();
      ctx.strokeStyle = '#ffe14d'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.fillStyle = '#ffeeb0'; ctx.fillText(label, lx, ly + 18);
    }
  }
  // stranded rescue target: red flare, smoke column, pulsing SOS ring
  const r = G.rescue;
  if (r) {
    const p = project(G, r.x, 0, r.z);
    if (p && p.dz < 2100 && p.dz > 30) {
      const s = p.s;
      ctx.strokeStyle = `rgba(255,70,50,${0.55 + Math.sin(G.time * 4) * 0.3})`;
      ctx.lineWidth = Math.max(2, 4 * s);
      ctx.beginPath(); ctx.ellipse(p.x, p.y, 52 * s * (1 + Math.sin(G.time * 3) * 0.08), 13 * s, 0, 0, 7); ctx.stroke();
      // boat / outpost silhouette
      ctx.fillStyle = '#26313d';
      ctx.beginPath();
      ctx.moveTo(p.x - 34 * s, p.y); ctx.lineTo(p.x + 34 * s, p.y); ctx.lineTo(p.x + 22 * s, p.y - 13 * s); ctx.lineTo(p.x - 22 * s, p.y - 13 * s);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#f4ead2'; ctx.fillRect(p.x - 11 * s, p.y - 26 * s, 22 * s, 14 * s);
      // flare smoke rising and drifting
      for (let i = 0; i < 7; i++) {
        const f = ((G.time * 0.16 + i / 7) % 1);
        ctx.fillStyle = `rgba(255,${Math.round(90 + f * 90)},60,${0.75 - f * 0.6})`;
        ctx.beginPath();
        ctx.arc(p.x + Math.sin(f * 6 + i) * 12 * s + f * 46 * s, p.y - 22 * s - f * 190 * s, (5 + f * 17) * s, 0, 7);
        ctx.fill();
      }
      const glow = ctx.createRadialGradient(p.x, p.y - 20 * s, 1, p.x, p.y - 20 * s, 58 * s);
      glow.addColorStop(0, 'rgba(255,90,50,0.85)'); glow.addColorStop(1, 'rgba(255,90,50,0)');
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(p.x, p.y - 20 * s, 58 * s, 0, 7); ctx.fill();
      if (p.dz < 1300) {
        ctx.font = '900 18px system-ui, sans-serif'; ctx.textAlign = 'center';
        const label = '🆘 SOS — RESCUE TARGET';
        const tw = ctx.measureText(label).width + 22;
        let ly = Math.max(140, p.y - 150 * s - 34);
        if (ly > 205 && ly < 292 && p.x > 360 && p.x < 920) ly = 292;
        const lx = Math.max(tw / 2 + 8, Math.min(1280 - tw / 2 - 8, p.x));
        ctx.fillStyle = 'rgba(60,10,6,0.86)';
        ctx.beginPath(); ctx.roundRect(lx - tw / 2, ly, tw, 30, 9); ctx.fill();
        ctx.strokeStyle = '#ff6b57'; ctx.lineWidth = 1.8; ctx.stroke();
        ctx.fillStyle = '#ffd9d2'; ctx.fillText(label, lx, ly + 21);
      }
    }
  }
}

export function drawScene(ctx, G) {
  const region = REGIONS[G.mission.region];
  ctx.save();
  // gentle camera roll with bank (reduced-motion setting damps it)
  const roll = (G.plane.bank * Math.PI) / 180 * (G.settings.reducedMotion ? 0.04 : 0.13);
  if (G.shake > 0 && !G.settings.reducedMotion) {
    ctx.translate((Math.random() - 0.5) * 13 * G.shake, (Math.random() - 0.5) * 10 * G.shake);
    G.shake = Math.max(0, G.shake - 0.028);
  }
  ctx.translate(VIEW.W / 2, VIEW.H / 2); ctx.rotate(-roll); ctx.translate(-VIEW.W / 2, -VIEW.H / 2);
  drawSky(ctx, G, region);
  drawTerrain(ctx, G, region);
  drawRoad(ctx, G);
  drawLandmarks(ctx, G, region);
  drawRunway(ctx, G);
  drawDepthLayer(ctx, G);
  drawObjectives(ctx, G);
  drawPackages(ctx, G);
  drawWingman(ctx, G);
  ctx.restore();
  drawAircraft(ctx, G, G.screen === 'debrief' ? 930 : 640, G.screen === 'debrief' ? 430 : 466, G.screen === 'debrief' ? 0.92 : 1.16);
  drawJuice(ctx, G);
  drawWeather(ctx, G);
  // storm vignette
  if (G.weatherNow > 0.55) {
    const v = ctx.createRadialGradient(640, 360, 320, 640, 360, 820);
    v.addColorStop(0, 'rgba(10,16,30,0)'); v.addColorStop(1, `rgba(10,16,30,${(G.weatherNow - 0.55) * 0.75})`);
    ctx.fillStyle = v; ctx.fillRect(0, 0, VIEW.W, VIEW.H);
  }
}

// Score popups and confetti bursts: the game-feel layer (medium tier on rings,
// large tier reserved for deliveries and soft touchdowns via award()).
function drawJuice(ctx, G) {
  for (const b of G.bursts || []) {
    const t = G.time - b.born;
    if (t < 0 || t > 0.95) continue;
    const x = b.x + b.vx * t, y = b.y + b.vy * t + 210 * t * t;
    ctx.globalAlpha = Math.max(0, 1 - t / 0.95);
    ctx.fillStyle = b.color;
    ctx.beginPath(); ctx.arc(x, y, b.r * (1 - t * 0.4), 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const p of G.popups || []) {
    const t = G.time - p.born;
    if (t < 0 || t > 1.7) continue;
    const pop = t < 0.16 ? 0.7 + (t / 0.16) * 0.42 : 1.12 - Math.min(0.12, (t - 0.16) * 0.2);
    ctx.save();
    ctx.translate(p.x, p.y - t * 46);
    ctx.scale(pop, pop);
    ctx.globalAlpha = t > 1.25 ? Math.max(0, 1 - (t - 1.25) / 0.45) : 1;
    ctx.font = '900 37px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.lineWidth = 7; ctx.strokeStyle = 'rgba(8,20,38,0.85)';
    ctx.strokeText(p.text, 0, 0);
    ctx.fillStyle = p.color; ctx.fillText(p.text, 0, 0);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}
