/* ============================================================
   DRIVE / HUD: everything drawn over the picture while driving
   ============================================================ */

const DriveHud = (() => {
  const { clamp } = DriveData;
  const el = (cls, html = '', tag = 'div') => { const e = document.createElement(tag); e.className = cls; e.innerHTML = html; return e; };

  /* s: session { map, G, car, opts, speed(v) } */
  function create(host, s) {
    const root = el('dh'), d = s.car.d, dpr = Math.min(2, window.devicePixelRatio || 1);
    root.innerHTML = `
      <div class="dh-place"><b></b><span></span></div>
      <div class="dh-lap" hidden><div class="dh-pos"></div><div class="dh-time"></div><div class="dh-sub"></div><div class="dh-rows"></div></div>
      <div class="dh-mid"><div class="dh-bend" hidden></div><div class="dh-say" aria-live="polite"><b></b><span></span></div><div class="dh-split"></div><div class="dh-warn"></div></div>
      <canvas class="dh-map" width="440" height="440" aria-hidden="true"></canvas>
      <div class="dh-car"><b></b><span></span><em></em></div>
      <canvas class="dh-gauge" width="620" height="620" aria-hidden="true"></canvas>
      <div class="dh-fps" hidden></div>`;
    host.appendChild(root);
    const $ = q => root.querySelector(q), text = (n, t) => { if (n.textContent !== t) n.textContent = t; };
    $('.dh-car b').textContent = d.name; $('.dh-car span').textContent = `${d.stats.hp} hp · ${Math.round(d.stats.kg)} kg · ${d.drive} · ${{ manual: 'manual', auto: 'automatic', dct: 'dual-clutch', seq: 'sequential', ev: 'single-speed' }[d.trans]}`;
    const gauge = $('.dh-gauge'), gg = gauge.getContext('2d'), mapC = $('.dh-map'), mg = mapC.getContext('2d');
    let sayT = 0, splitT = 0, warnT = 0, slow = 0;

    /* ---------- the map: drawn once, then moved and turned ---------- */
    const G = s.G, B = (() => {
      if (G.grid) { const g = G.grid; return [g.X(0) - 30, g.Z(0) - 30, g.X(g.nx) + 30, g.Z(g.nz) + 30]; }
      if (s.map.deck) return [-75, -45, 75, 45];
      let a = 1e9, b = 1e9, c = -1e9, e = -1e9; for (const r of G.roads) for (let i = 0; i < r.n; i++) { a = Math.min(a, r.x[i]); b = Math.min(b, r.z[i]); c = Math.max(c, r.x[i]); e = Math.max(e, r.z[i]); } return [a - 60, b - 60, c + 60, e + 60];
    })(), S = Math.min(2.2, 2000 / Math.max(B[2] - B[0], B[3] - B[1])), plan = document.createElement('canvas');
    plan.width = (B[2] - B[0]) * S; plan.height = (B[3] - B[1]) * S;
    {
      const g = plan.getContext('2d'), X = x => (x - B[0]) * S, Z = z => (z - B[1]) * S; g.lineJoin = g.lineCap = 'round';
      const line = (r, w, c) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); for (let i = 0; i < r.n; i++) g.lineTo(X(r.x[i]), Z(r.z[i])); g.stroke(); };
      if (G.grid) { const q = G.grid; g.strokeStyle = '#4a5464'; g.lineWidth = q.hw * 2 * S; for (let i = 0; i <= q.nx; i++) { g.beginPath(); g.moveTo(X(q.X(i)), Z(q.Z(0))); g.lineTo(X(q.X(i)), Z(q.Z(q.nz))); g.stroke(); } for (let j = 0; j <= q.nz; j++) { g.beginPath(); g.moveTo(X(q.X(0)), Z(q.Z(j))); g.lineTo(X(q.X(q.nx)), Z(q.Z(j))); g.stroke(); } }
      if (s.map.deck) { g.fillStyle = '#2a313c'; g.fillRect(X(-64), Z(-33), 128 * S, 66 * S); g.fillStyle = '#5a6576'; for (const z of [0, 19, -19]) g.fillRect(X(-58), Z(z - 3.4), 116 * S, 6.8 * S); for (const z of [-7.6, 7.6, -12.8, 12.8]) for (let x = -52; x < 52; x += 2.65) { g.strokeStyle = '#7d8899'; g.lineWidth = 0.3 * S; g.strokeRect(X(x - 1.3), Z(z - 2.4), 2.6 * S, 4.8 * S); } }
      const wide = r => Math.max(r.hw * 2 * S, 7); for (const r of G.roads) if (!r.ghost && !r.route) { line(r, wide(r) + 5, '#0c0f14'); line(r, wide(r), '#aab4c2'); }
      for (const r of G.roads) if (r.route && !r.ghost && s.showRoute) line(r, 4.5 * S, '#ff5a1f');
      const r = G.roads[0]; if (r && r.closed && !r.ghost && !r.route) { const p = G.place(r, r.L * r.start); g.strokeStyle = '#ff5a1f'; g.lineWidth = 6; g.beginPath(); g.moveTo(X(p.x) - p.tz * 12, Z(p.z) + p.tx * 12); g.lineTo(X(p.x) + p.tz * 12, Z(p.z) - p.tx * 12); g.stroke(); }
    }
    // zoom: pixels per metre
    function drawMap(g, x, y, w, h, zoom, bg = '#12171e') {
      const c = s.car, a = -Math.PI / 2 - Math.atan2(c.f[2], c.f[0]), k = zoom / S, put = (px, pz) => { const u = (px - c.p[0]) * zoom, v = (pz - c.p[2]) * zoom, cs = Math.cos(a), sn = Math.sin(a); return [x + w / 2 + u * cs - v * sn, y + h * 0.62 + u * sn + v * cs]; };
      g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = bg; g.fillRect(x, y, w, h);
      g.save(); g.translate(x + w / 2, y + h * 0.62); g.rotate(a); g.scale(k, k); g.drawImage(plan, -(c.p[0] - B[0]) * S, -(c.p[2] - B[1]) * S); g.restore();
      const dot = (px, pz, col, r) => { const [u, v] = put(px, pz); g.fillStyle = col; g.beginPath(); g.arc(u, v, r, 0, 7); g.fill(); };
      const f = w / 220; if (s.tr) for (const m of s.tr.list) if (m.x !== undefined) dot(m.x, m.z, m.kind === 'race' ? '#ffb703' : '#6f7c8f', (m.kind === 'race' ? 5 : 3) * f);
      const t = s.mode && s.mode.target; if (t) { let [u, v] = put(t.x, t.z); u = clamp(u, x + 9 * f, x + w - 9 * f); v = clamp(v, y + 9 * f, y + h - 9 * f); g.strokeStyle = '#ff5a1f'; g.lineWidth = 4 * f; g.beginPath(); g.arc(u, v, 7 * f, 0, 7); g.stroke(); }
      g.translate(x + w / 2, y + h * 0.62); g.fillStyle = '#fff'; g.strokeStyle = '#0b0d10'; g.lineWidth = 2 * f; g.beginPath(); g.moveTo(0, -10 * f); g.lineTo(7 * f, 8 * f); g.lineTo(0, 4 * f); g.lineTo(-7 * f, 8 * f); g.closePath(); g.stroke(); g.fill(); g.restore();
    }

    /* ---------- speedometer ---------- */
    const red = d.electric ? 1 : d.redline, max = d.electric ? 1 : Math.ceil(d.redline / 1000 + 0.4) * 1000, A0 = Math.PI * 0.78, A1 = Math.PI * 2.22;
    function drawGauge() {
      const g = gg, c = s.car, C = 310, R = 262, a = v => A0 + (A1 - A0) * clamp(v, 0, 1), rv = d.electric ? c.input.throttle * 0.98 : c.rpm / max, F = (z, b = 700) => { g.font = `${b} ${z}px Rajdhani, sans-serif`; };
      g.clearRect(0, 0, 620, 620); const bg = g.createRadialGradient(C, C, 60, C, C, 300); bg.addColorStop(0, 'rgba(8,10,14,.82)'); bg.addColorStop(0.86, 'rgba(8,10,14,.62)'); bg.addColorStop(1, 'rgba(8,10,14,0)'); g.fillStyle = bg; g.beginPath(); g.arc(C, C, 300, 0, 7); g.fill();
      const arc = (r, f, t, w, col) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.arc(C, C, r, f, t); g.stroke(); };
      arc(R, A0, A1, 14, 'rgba(255,255,255,.13)'); if (!d.electric) arc(R, a(red / max), A1, 14, 'rgba(255,60,50,.65)');
      arc(R, A0, a(rv), 14, !d.electric && c.rpm > d.redline * 0.94 ? '#ff3b30' : '#ff5a1f'); arc(R - 16, a(rv) - 0.012, a(rv) + 0.012, 46, '#fff');
      g.textAlign = 'center'; g.textBaseline = 'middle'; F(30, 600); g.fillStyle = '#c9d1dc'; const N = d.electric ? 5 : max / 1000; for (let i = 0; i <= N; i++) { const q = a(i / N), u = Math.cos(q), v = Math.sin(q); g.fillText(d.electric ? i * 20 : i, C + u * (R - 52), C + v * (R - 52)); g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 4; g.beginPath(); g.moveTo(C + u * (R - 14), C + v * (R - 14)); g.lineTo(C + u * (R - 27), C + v * (R - 27)); g.stroke(); }
      const mph = s.opts.units === 'mph', v = Math.round(Math.abs(c.speed) * (mph ? 2.23694 : 3.6)); F(148); g.fillStyle = '#fff'; g.fillText(v, C, C + 4); F(30, 600); g.fillStyle = '#9aa6b6'; g.fillText(mph ? 'mph' : 'km/h', C, C + 74);
      F(74); g.fillStyle = c.limiter > 0 ? '#ff3b30' : '#ffb703'; g.fillText(c.gear < 0 ? 'R' : c.gear === 0 ? 'N' : d.electric ? 'D' : c.gear, C, C - 140); F(21, 600); g.fillStyle = '#9aa6b6'; g.fillText(d.electric ? '% POWER' : c.auto ? 'AUTO' : 'MANUAL', C, C - 92);
      const lamp = (x, t, on, col) => { F(24); g.fillStyle = on ? col : 'rgba(255,255,255,.16)'; g.fillText(t, x, C + 118); }; lamp(C - 84, 'ABS', c.input.brake > 0.1 && c.w.some(w => w.skid > 0.12), '#ffb703'); lamp(C - 28, 'TC', c.assist.tc && c.input.throttle > 0.1 && c.w.some(w => w.slip > 0.9), '#ffb703'); lamp(C + 28, '(P)', c.input.hand, '#ff3b30'); lamp(C + 84, s.lampText(), s.lampText() !== '--', '#4bb4ff');
      const bar = (y, k, col, t) => { g.fillStyle = 'rgba(255,255,255,.13)'; g.fillRect(C - 90, y, 180, 9); g.fillStyle = col; g.fillRect(C - 90, y, 180 * clamp(k, 0, 1), 9); F(19, 600); g.fillStyle = '#9aa6b6'; g.textAlign = 'right'; g.fillText(t, C - 100, y + 5); g.textAlign = 'center'; };
      bar(C + 150, c.fuel, '#aab4c2', d.electric ? 'BATT' : 'FUEL'); if (d.nitro) bar(C + 174, c.nitro, '#38bdf8', 'NOS'); else if (d.forced) bar(C + 174, c.boost, '#38bdf8', 'BOOST');
    }

    const self = {
      root, drawMap,
      say(a, b = '', t = 2) { text($('.dh-say b'), a); text($('.dh-say span'), b); $('.dh-say').classList.add('on'); sayT = t; },
      warn(t) { text($('.dh-warn'), t); $('.dh-warn').classList.add('on'); warnT = 1.2; },
      split(q, t) { const n = $('.dh-split'); n.textContent = q === null ? t : `${q < 0 ? '−' : '+'}${Math.abs(q).toFixed(2)}`; n.className = `dh-split on ${q === null ? '' : q < 0 ? 'good' : 'bad'}`; splitT = 2.2; },
      apply() { const h = s.opts.hud; const out = h.cockpit || !s.cams.inside; root.hidden = s.hideHud; gauge.hidden = !h.gauge || !out; mapC.hidden = !h.map || !out; $('.dh-car').hidden = !h.info || !out; $('.dh-place').hidden = !h.info; root.classList.toggle('no-time', !h.timing); $('.dh-fps').hidden = !h.fps; },
      update(dt) {
        if (sayT > 0 && (sayT -= dt) <= 0) $('.dh-say').classList.remove('on'); if (warnT > 0 && (warnT -= dt) <= 0) $('.dh-warn').classList.remove('on'); if (splitT > 0 && (splitT -= dt) <= 0) $('.dh-split').classList.remove('on');
        if (root.hidden) return; if (!gauge.hidden) drawGauge();
        if ((slow -= dt) > 0) return; slow = 1 / 15;
        if (!mapC.hidden) { const v = Math.abs(s.car.speed), z = (s.map.deck ? 5.2 : clamp(2.6 - v * 0.022, 0.75, 2.6)); mg.clearRect(0, 0, 440, 440); mg.save(); mg.beginPath(); mg.arc(220, 220, 216, 0, 7); mg.clip(); drawMap(mg, 0, 0, 440, 440, z, 'rgba(10,13,18,.72)'); mg.restore(); mg.strokeStyle = 'rgba(255,255,255,.22)'; mg.lineWidth = 4; mg.beginPath(); mg.arc(220, 220, 217, 0, 7); mg.stroke(); }
        const i = s.mode.info, lap = $('.dh-lap'); text($('.dh-place b'), s.map.name); text($('.dh-place span'), `${DriveModes.LIST[s.o.mode][0]} · ${s.clock()} · ${s.dist()}`); text($('.dh-car em'), s.modeText());
        lap.hidden = !(i.time || i.rows) || !s.opts.hud.timing;
        if (!lap.hidden) {
          const pos = $('.dh-pos'); pos.hidden = !i.pos; if (i.pos) pos.innerHTML = `<b>${i.pos[0]}</b><span>/${i.pos[1]}</span>`; text($('.dh-time'), i.time || ''); $('.dh-time').classList.toggle('alarm', !!i.alarm);
          text($('.dh-sub'), [i.label, i.gate && (s.o.mode === 'parking' ? i.gate : `Gate ${i.gate}`), i.extra, i.last && `Best lap ${i.last}`, i.best && `Record ${i.best}`].filter(Boolean).join('  ·  '));
          const key = i.rows ? i.rows.join() : ''; if ($('.dh-rows').dataset.k !== key) { $('.dh-rows').dataset.k = key; $('.dh-rows').innerHTML = (i.rows || []).map(r => `<div class="${r[1] === '--' ? '' : 'done'}"><span>${r[0]}</span><b>${r[1]}</b><i>${r[2] ? `paper ${r[2]}` : ''}</i></div>`).join(''); }
        }
        const b = s.mode.bend(), n = $('.dh-bend'); n.hidden = !b; if (b) { n.className = `dh-bend h${b.hard} ${b.side > 0 ? 'r' : 'l'}`; const t = `${Math.max(0, Math.round(b.dist / 5) * 5)} m`; if (n.dataset.t !== t + n.className) { n.dataset.t = t + n.className; n.innerHTML = `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="${b.hard === 2 ? 'M14 42V20a6 6 0 0 1 6-6h18M30 5l9 9-9 9' : b.hard ? 'M14 42V30C14 20 20 14 36 13M27 5l10 8-8 10' : 'M16 42V30c0-8 4-13 14-19M20 8l12 2-2 12'}" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg><span>${t}</span>`; } }
        text($('.dh-fps'), s.fps());
      },
      dispose() { root.remove(); }
    };
    self.apply();
    return self;
  }

  return { create };
})();
