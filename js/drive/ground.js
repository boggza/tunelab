/* ============================================================
   DRIVE / GROUND: the shape of a map, used by the picture and by
   the physics alike, so a wheel always stands on what you see.
     create(map) -> roads     splines sampled every few metres
                    height()  the terrain grid
                    ground()  highest surface under a wheel (roads on
                              bridges and in tunnels included)
                    circle(), wall(), hit()   things to run into
   No three.js in here.
   ============================================================ */

const DriveGround = (() => {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t, smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  // sh: shoulder width, off: what the shoulder is made of, rut: depth of the wheel tracks
  const STYLE = {
    track: { type: 'asphalt', sh: 1.6, off: 'grass' }, speed: { type: 'asphalt', sh: 2, off: 'grass' }, road: { type: 'asphalt', sh: 0.9, off: 'gravel' }, highway: { type: 'asphalt', sh: 1.4, off: 'gravel' }, ramp: { type: 'asphalt', sh: 0.8, off: 'gravel' },
    gravel: { type: 'gravel', sh: 0.8, off: 'gravel', rut: 0.05 }, sand: { type: 'sand', sh: 1, off: 'sand', rut: 0.07 }, mud: { type: 'mud', sh: 0.7, off: 'dirt', rut: 0.13 }, street: { type: 'asphalt', sh: 0, off: 'concrete' }
  };

  function noise2(seed) {
    const h = (i, j) => { let a = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(seed, 1442695041) | 0; a = Math.imul(a ^ a >>> 13, 1274126177); return ((a ^ a >>> 16) >>> 0) / 4294967296; };
    return (x, y) => { const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, s = a * a * a * (a * (a * 6 - 15) + 10), t = b * b * b * (b * (b * 6 - 15) + 10); return (h(i, j) * (1 - s) + h(i + 1, j) * s) * (1 - t) + (h(i, j + 1) * (1 - s) + h(i + 1, j + 1) * s) * t; };
  }

  // curve through the points, cut into equal steps
  function spline(pts, closed, step) {
    const n = pts.length, at = i => closed ? pts[(i + n) % n] : i < 0 ? pts[0].map((v, k) => 2 * v - pts[1][k]) : i >= n ? pts[n - 1].map((v, k) => 2 * v - pts[n - 2][k]) : pts[i], raw = [], dims = pts[0].length;
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const p = [at(i - 1), at(i), at(i + 1), at(i + 2)], d = (a, b) => Math.pow(Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, 0.5), t1 = d(p[0], p[1]), t2 = t1 + d(p[1], p[2]), t3 = t2 + d(p[2], p[3]), m = Math.max(8, Math.ceil(Math.hypot(p[1][0] - p[2][0], p[1][1] - p[2][1]) / 2));
      for (let q = 0; q < m; q++) {
        const t = lerp(t1, t2, q / m), o = [];
        for (let k = 0; k < dims; k++) {
          const a1 = lerp(p[0][k], p[1][k], t / t1), a2 = lerp(p[1][k], p[2][k], (t - t1) / (t2 - t1)), a3 = lerp(p[2][k], p[3][k], (t - t2) / (t3 - t2)), b1 = lerp(a1, a2, t / t2), b2 = lerp(a2, a3, (t - t1) / (t3 - t1));
          o.push(lerp(b1, b2, (t - t1) / (t2 - t1)));
        }
        raw.push(o);
      }
    }
    raw.push([...(closed ? pts[0] : pts[n - 1])]);
    let L = 0; const s = [0];
    for (let i = 1; i < raw.length; i++) s.push(L += Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]));
    const N = Math.max(4, Math.round(L / step)), out = [];
    for (let i = 0, k = 0; i <= N; i++) { const q = L * i / N; while (k < s.length - 2 && s[k + 1] < q) k++; const t = (q - s[k]) / (s[k + 1] - s[k] || 1); out.push(raw[k].map((v, e) => lerp(v, raw[k + 1][e], t))); }
    return { P: out, L };
  }

  function create(map) {
    const land = map.land, S = land ? land.size : 0, cell = land ? land.cell : 0, N = land ? Math.round(S / cell) : 0, n1 = noise2(map.seed), n2 = noise2(map.seed + 77), n3 = noise2(map.seed + 191);
    const roads = [], self = { map, roads, N, cell, S };

    /* ---------- the land before roads ---------- */

    function natural(x, z) {
      const f = land.freq;
      let h;
      if (land.dunes) { const w = n1(x * f * 0.4, z * f * 0.4) * 5, q = n2(x * f * 0.55 + w * 0.35, z * f * 1.5 + w * 0.2), r = 1 - Math.abs(q * 2 - 1); h = (Math.pow(r, 2.2) * 0.75 + n1(x * f, z * f) * 0.4 - 0.2) * land.amp + n3(x * 0.03, z * 0.03) * 1.2; }
      else {
        let a = 0, amp = 1, sum = 0, q = f;
        for (let o = 0; o < 5; o++) { let v = (o % 2 ? n2 : n1)(x * q + o * 17.3, z * q - o * 9.1); if (land.ridge) v = 1 - Math.abs(v * 2 - 1); a += v * amp; sum += amp; amp *= 0.46; q *= 2.1; }
        h = (a / sum - 0.5) * 2 * land.amp;
      }
      if (land.ridge) h += land.amp * 0.55;
      if (land.terrace) { const t = land.terrace, k = Math.floor(h / t), r = h / t - k; h = (k + smooth(0.55, 0.95, r)) * t; }
      if (land.shore) { const edge = z + n1(x * 0.004, 3) * 90 - 45; h = edge > 235 ? lerp(-14, -1.5, smooth(420, 235, edge)) : lerp(-1.5, Math.max(4, h * 0.6 + 26 + Math.max(0, -edge) * 0.13), smooth(235, 170, edge)); }
      for (const [mx, mz, r, up] of land.mounds || []) h += up * Math.pow(Math.max(0, 1 - ((x - mx) ** 2 + (z - mz) ** 2) / (r * r * 1.7)), 1.5);
      return h;
    }

    /* ---------- roads ---------- */

    function addRoad(def) {
      const st = STYLE[def.style], step = def.style === 'highway' || def.style === 'speed' ? 5 : 2.5, { P, L } = spline(def.pts, def.closed, step), n = P.length;
      const r = { ...def, st, n, L, step: L / (n - 1), x: new Float32Array(n), y: new Float32Array(n), z: new Float32Array(n), tx: new Float32Array(n), tz: new Float32Array(n), k: new Float32Array(n), bank: new Float32Array(n), up: new Uint8Array(n), reach: def.hw + st.sh + 2.2, i: roads.length };
      const wrap = i => def.closed ? (i + n - 1) % (n - 1) : clamp(i, 0, n - 1);
      r.wrap = wrap;
      for (let i = 0; i < n; i++) { r.x[i] = P[i][0]; r.z[i] = P[i][1]; }
      for (let i = 0; i < n; i++) { const a = wrap(i - 1), b = wrap(i + 1), x = r.x[b] - r.x[a], z = r.z[b] - r.z[a], l = Math.hypot(x, z) || 1; r.tx[i] = x / l; r.tz[i] = z / l; }
      for (let i = 0; i < n; i++) { const a = wrap(i - 2), b = wrap(i + 2); r.k[i] = (r.tx[a] * r.tz[b] - r.tz[a] * r.tx[b]) / (4 * r.step); }     // + turns right
      const blur = (src, m, times = 2) => { let a = src; for (let t = 0; t < times; t++) { const o = new Float32Array(n); for (let i = 0; i < n; i++) { let s = 0; for (let j = -m; j <= m; j++) s += a[wrap(i + j)]; o[i] = s / (2 * m + 1); } a = o; } return a; };
      r.blur = blur;
      if (def.y !== undefined) r.y.fill(def.y);
      else if (def.pts[0].length > 2) r.y = blur(Float32Array.from(P, p => p[2]), Math.round(12 / r.step));
      else if (land) r.y = blur(Float32Array.from(P, p => Math.max(natural(p[0], p[1]), (land.water ?? -1e3) + 3.2)), Math.round(({ highway: 190, track: 55 }[def.style] || (st.rut ? 11 : 34)) / r.step), 3);
      if (land) {
        const kk = blur(r.k, Math.round(18 / r.step)), max = def.bank || { track: 0.05, highway: 0.045, road: 0.05 }[def.style] || 0;
        for (let i = 0; i < n; i++) r.bank[i] = -clamp(kk[i] * (def.bank ? 200 : 6), -1, 1) * (def.bank ? Math.tan(max) : max);
        if (def.bank) r.bank = blur(r.bank, Math.round(45 / r.step));
      }
      r.every = Math.max(1, Math.round(4 / r.step));      // length of one built piece, in samples; tunnels are whole pieces
      const part = (l, v, q) => { for (const [a, b] of l || []) for (let i = Math.round(a * (n - 1) / q) * q; i <= Math.floor(b * (n - 1) / q) * q; i++) r.up[i] = v; };
      part(def.bridges, 1, 1); part(def.tunnels, 2, r.every);
      roads.push(r);
      return r;
    }

    // closest point of a road; hint-free, uses the grid below
    const G = 24, near = new Map(), key = (i, j) => (i + 2000) * 4096 + j + 2000;
    function indexRoads() {
      near.clear();
      for (const r of roads) {
        const R = r.reach + 4;
        for (let i = 0; i < r.n - 1; i++) for (let a = Math.floor((Math.min(r.x[i], r.x[i + 1]) - R) / G); a <= Math.floor((Math.max(r.x[i], r.x[i + 1]) + R) / G); a++) for (let b = Math.floor((Math.min(r.z[i], r.z[i + 1]) - R) / G); b <= Math.floor((Math.max(r.z[i], r.z[i + 1]) + R) / G); b++) {
          const k = key(a, b); let l = near.get(k); if (!l) near.set(k, l = []); l.push(r.i, i);
        }
      }
    }
    const B = [];
    // for every road close to (x, z): nearest segment, position along it, distance to the side (+ right)
    function around(x, z) {
      B.length = 0;
      const l = near.get(key(Math.floor(x / G), Math.floor(z / G)));
      if (!l) return B;
      for (let q = 0; q < l.length; q += 2) {
        const r = roads[l[q]], i = l[q + 1], ax = r.x[i], az = r.z[i], dx = r.x[i + 1] - ax, dz = r.z[i + 1] - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1), ex = x - ax - dx * t, ez = z - az - dz * t, d = ex * ex + ez * ez;
        // one entry per road and level: a road may pass over itself
        let e = null;
        for (const b of B) if (b.r === r) { const g = Math.abs(b.i - i); if ((r.closed ? Math.min(g, r.n - 1 - g) : g) < 60) { e = b; break; } }      // the two ends of a circuit are one place
        if (!e) B.push({ r, i, t, d }); else if (d < e.d) { e.i = i; e.t = t; e.d = d; }
      }
      return B;
    }

    // height of a road's surface at a distance to the side of its centre line
    function profile(r, lat) {
      const a = Math.abs(lat), { hw, st } = r;
      if (a <= hw) return st.rut ? -st.rut * Math.exp(-(((a - 0.82) / 0.3) ** 2)) + st.rut * 0.4 * Math.exp(-((a / 0.3) ** 2)) : 0;
      if (a <= hw + st.sh) return -0.05 * (a - hw) / (st.sh || 1);
      return -0.05 - (a - hw - st.sh) * 0.17;
    }

    /* ---------- terrain grid ---------- */

    let H = null; const mouths = [];
    const surfaces = [];
    if (land) {
      for (const d of map.roads) addRoad(d);
      const main = roads[0];
      // a road that crosses above another one climbs early enough
      for (const r of roads.filter(q => q.over)) for (let i = 0; i < main.n; i += 2) for (let j = 0; j < r.n; j++) {
        const d = Math.hypot(main.x[i] - r.x[j], main.z[i] - r.z[j]);
        if (d > 420) continue;
        r.y[j] = Math.max(r.y[j], main.y[i] + 7 - Math.max(0, d - main.hw - 14) * 0.05);
        if (d < main.hw + 9) r.up[j] = 1;
      }
      for (const r of roads.filter(q => q.over)) { const y = r.blur(r.y, 6), hold = r.y; for (let j = 0; j < r.n; j++) if (!r.up[j]) hold[j] = Math.max(y[j], hold[j] - 0.4); }
      // slip roads start and end at the height of the roads they join
      for (const r of roads.filter(q => q.style === 'ramp')) {
        const h = i => { let b = 1e9, y = 0; for (const o of roads) if (o !== r && o.style !== 'ramp') for (let k = 0; k < o.n; k++) { const d = Math.hypot(o.x[k] - r.x[i], o.z[k] - r.z[i]); if (d < b) { b = d; y = o.y[k]; } } return y; }, a = h(0), b = h(r.n - 1);
        for (let i = 0; i < r.n; i++) r.y[i] = lerp(a, b, smooth(0.12, 0.94, i / (r.n - 1))) - 0.03;
      }
      indexRoads();

      const V = N + 1, blend = land.blend || 26;
      H = new Float32Array(V * V);
      for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) H[j * V + i] = natural(i * cell - S / 2, j * cell - S / 2);
      // a mountain road with set heights: the slopes between its bends follow the road, the peaks stand further away
      if (land.ridge) {
        const m = roads[0], ps = []; for (let i = 0; i < m.n; i += Math.round(26 / m.step)) ps.push([m.x[i], m.z[i], m.y[i]]);
        for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) { const x = i * cell - S / 2, z = j * cell - S / 2; let s = 0, w = 0, d = 1e9; for (const p of ps) { const q = (p[0] - x) ** 2 + (p[1] - z) ** 2 + 90, k = 1 / (q * Math.sqrt(q)); s += p[2] * k; w += k; if (q < d) d = q; } d = Math.sqrt(d); const k = j * V + i, rough = (n1(x * 0.021, z * 0.021) - 0.45) * 13 + (n2(x * 0.06, z * 0.06) - 0.5) * 4; H[k] = lerp(s / w + rough * smooth(8, 60, d), H[k] + 40, smooth(70, 420, d)); }
      }
      const vert = (x, z, R, f) => { for (let j = Math.max(0, Math.ceil((z - R + S / 2) / cell)); j <= Math.min(N, (z + R + S / 2) / cell); j++) for (let i = Math.max(0, Math.ceil((x - R + S / 2) / cell)); i <= Math.min(N, (x + R + S / 2) / cell); i++) f(j * V + i, Math.hypot(i * cell - S / 2 - x, j * cell - S / 2 - z), i * cell - S / 2, j * cell - S / 2); };
      for (const p of map.pads || []) for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) { const x = Math.abs(i * cell - S / 2 - p.x) - p.w / 2, z = Math.abs(j * cell - S / 2 - p.z) - p.d / 2, d = Math.hypot(Math.max(0, x), Math.max(0, z)); H[j * V + i] = lerp(p.y - 0.4, H[j * V + i], smooth(cell * 1.5, cell * 1.5 + 60, d)); }
      // mountains over tunnels, valleys under bridges
      for (const r of roads) {
        const up = new Float32Array(V * V);
        for (let i = 0; i < r.n; i += 2) if (r.up[i] === 2) vert(r.x[i], r.z[i], 95, (k, d) => { up[k] = Math.max(up[k], (r.y[i] + 26 - H[k]) * smooth(95, r.hw + 22, d)); });
        for (let k = 0; k < H.length; k++) if (up[k] > 0) H[k] += up[k];
        for (const [a, b] of r.bridges || []) {
          const m = Math.round((a + b) / 2 * (r.n - 1)), half = (b - a) * r.L / 2, tx = r.tx[m], tz = r.tz[m], deep = land.water !== undefined ? land.water - 5 : r.y[m] - 30;
          for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) { const dx = i * cell - S / 2 - r.x[m], dz = j * cell - S / 2 - r.z[m], side = dx * -tz + dz * tx, along = Math.abs(dx * tx + dz * tz + Math.sin(side * 0.006) * half * 0.8 * smooth(40, 200, Math.abs(side))), k = j * V + i; H[k] = Math.min(H[k], lerp(deep, H[k] + 1, smooth(half * 0.45, half * 1.05, along))); }
        }
      }
      // roads cut into the land; the main road last, it has the last word
      for (const r of [...roads].reverse()) {
        const inner = r.reach + cell * 0.75, D = new Float32Array(V * V).fill(1e9), Y = new Float32Array(V * V);
        for (let i = 0; i < r.n; i++) if (!r.up[i]) vert(r.x[i], r.z[i], inner + blend, (k, d, x, z) => { if (d < D[k]) { D[k] = d; const lat = (x - r.x[i]) * -r.tz[i] + (z - r.z[i]) * r.tx[i]; Y[k] = r.y[i] + clamp(lat, -inner, inner) * r.bank[i]; } });
        for (let k = 0; k < H.length; k++) if (D[k] < 1e8) H[k] = lerp(Y[k] - 0.26 - Math.min(0.12, cell * 0.01), H[k], smooth(inner, inner + blend, D[k]));
      }
      for (const r of roads) if (r.closed || !r.over) {      // the land never pokes through a road
        for (let i = 0; i < r.n; i++) if (!r.up[i]) vert(r.x[i], r.z[i], r.reach + cell * 0.72, (k, d, x, z) => { const lat = (x - r.x[i]) * -r.tz[i] + (z - r.z[i]) * r.tx[i]; if (Math.abs((x - r.x[i]) * r.tx[i] + (z - r.z[i]) * r.tz[i]) < cell) H[k] = Math.min(H[k], r.y[i] + lat * r.bank[i] - 0.24); });
      }
      // tunnel mouths: behind each one the hill covers the whole tube, at the opening it ends level with the wall
      for (const r of roads) {
        const D = new Float32Array(V * V).fill(1e9), I = new Int32Array(V * V), wide = r.hw + 2 + cell * 1.42; 
        for (let i = 0; i < r.n; i++) if (r.up[i] === 2) vert(r.x[i], r.z[i], wide + 16, (k, d) => { if (d < D[k]) { D[k] = d; I[k] = i; } });
        for (let i = 0; i < r.n; i++) if (r.up[i] === 2) for (const dir of [-1, 1]) if (r.up[i + dir] !== 2) mouths.push({ r, m: i, dir, x: r.x[i], y: r.y[i], z: r.z[i], tx: r.tx[i] * dir, tz: r.tz[i] * dir, slope: (r.y[i + dir] - r.y[i]) / r.step, out: cell * 1.45 });
        for (let k = 0; k < H.length; k++) if (D[k] < 1e8) {
          const i = I[k], x = (k % V) * cell - S / 2 - r.x[i], z = Math.floor(k / V) * cell - S / 2 - r.z[i], q = x * r.tx[i] + z * r.tz[i], lat = Math.abs(x * -r.tz[i] + z * r.tx[i]);
          let deep = 1e9; for (const m of mouths) if (m.r === r && Math.abs(m.m - i) * r.step < 200) deep = Math.min(deep, (m.m - i) * m.dir * r.step - q * m.dir < -1e-6 ? -1 : Math.abs(m.m - i) * r.step - q * m.dir);
          if (deep <= 0) continue;
          H[k] = Math.max(H[k], r.y[i] + 11 - Math.max(0, lat - wide) * 0.8);
          if (deep < cell * 2) H[k] = Math.min(H[k], r.y[i] + 11 + deep * 0.6 + Math.max(0, lat - r.reach) * 0.6);
        }
      }
    }

    // (x, z) seen from a tunnel mouth: metres out of the hill (- into it) and to the side; null when far away
    function mouth(m, x, z) { const dx = x - m.x, dz = z - m.z, d = dx * m.tx + dz * m.tz, lat = dx * -m.tz + dz * m.tx; return Math.abs(d) < m.out && Math.abs(lat) < m.r.reach ? { d, lat } : null; }

    // same triangles as the picture
    function height(x, z) {
      if (!H) return 0;
      const u = clamp((x + S / 2) / cell, 0, N - 1e-4), v = clamp((z + S / 2) / cell, 0, N - 1e-4), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, V = N + 1, k = j * V + i;
      return a + b < 1 ? H[k] + (H[k + 1] - H[k]) * a + (H[k + V] - H[k]) * b : H[k + V + 1] + (H[k + V] - H[k + V + 1]) * (1 - a) + (H[k + 1] - H[k + V + 1]) * (1 - b);
    }

    // what the open land is made of
    const BIOME = { meadow: 'grass', forest: 'grass', dry: 'grass', alpine: 'grass', coast: 'grass', wet: 'dirt', desert: 'sand', canyon: 'dirt' };
    function cover(x, z, h, slope) {
      const b = land.biome, q = n3(x * 0.021, z * 0.021);
      if (slope > (b === 'alpine' ? 0.75 : b === 'canyon' ? 0.55 : 0.95)) return 'rock';
      if (land.water !== undefined && h < land.water + (land.shore ? 3 : 1)) return 'sand';
      if (b === 'forest' && q > 0.72 || b === 'wet' && q > 0.62) return b === 'wet' ? 'mud' : 'dirt';
      return BIOME[b] || 'grass';
    }

    function ground(x, z, y, o) {
      if (self.flat) return self.flat(x, z, y, o);      // towns and buildings bring their own floor
      let top = -1e9, sx = 0, sz = 0, type = 'grass', skip = false, R = null;
      o.road = null; o.mu = 1; o.rough = 0;
      for (const e of around(x, z)) {
        const { r, i, t } = e, dx = r.x[i + 1] - r.x[i], dz = r.z[i + 1] - r.z[i], tx = dx / r.step, tz = dz / r.step, lat = (x - r.x[i] - dx * t) * -tz + (z - r.z[i] - dz * t) * tx, a = Math.abs(lat), up = r.up[i] === 2 && r.up[i + 1] !== 2 ? 0 : r.up[i];
        if (a > r.reach + (up === 2 ? 2 : 0)) continue;
        const bk = lerp(r.bank[i], r.bank[i + 1], t), h = lerp(r.y[i], r.y[i + 1], t) + lat * bk + (up ? 0 : profile(r, lat));
        if (up === 1 && y < h - 1.3) continue;               // under the bridge
        if (up === 2) { if (y > h + 8) continue; skip = true; } else if (!up) for (const m of mouths) if (m.r === r && mouth(m, x, z)) skip = true;      // the hill is cut away in front of the opening
        if (h > top) {
          top = h; R = e; e.lat = lat;
          const g = (r.y[i + 1] - r.y[i]) / r.step, s2 = a > r.hw && !up ? -Math.sign(lat) * (a > r.hw + r.st.sh ? 0.17 : 0.03) : 0;
          sx = g * tx + (bk + s2) * -tz; sz = g * tz + (bk + s2) * tx;
          type = a <= r.hw + (r.style === 'track' && !up ? 0 : 0.05) ? r.st.type : a < r.hw + 1.1 && r.style === 'track' && Math.abs(r.k[i]) > 0.0055 ? 'kerb' : up ? 'concrete' : r.st.off;
        }
      }
      for (const p of map.pads || []) if (Math.abs(x - p.x) < p.w / 2 && Math.abs(z - p.z) < p.d / 2 && p.y > top) { top = p.y; sx = sz = 0; type = 'asphalt'; R = null; }
      if (!skip) {
        const h = height(x, z);
        if (h > top) { const e = 0.6; top = h; R = null; sx = (height(x + e, z) - height(x - e, z)) / (2 * e); sz = (height(x, z + e) - height(x, z - e)) / (2 * e); type = cover(x, z, h, Math.hypot(sx, sz)); }
      }
      for (const s of surfaces) { const h = s(x, z, y); if (h && h.y > top) { top = h.y; sx = h.sx || 0; sz = h.sz || 0; type = h.type; R = null; } }
      if (land.water !== undefined && top < land.water - 0.02) { type = 'water'; o.deep = land.water - top; } else o.deep = 0;
      const l = 1 / Math.hypot(sx, 1, sz);
      o.y = top; o.nx = -sx * l; o.ny = l; o.nz = -sz * l; o.type = type; o.road = R;
      if (R && R.r.st.rut && Math.abs(R.lat) < R.r.hw) o.rough = 0.01;
      return o;
    }

    /* ---------- things to run into ---------- */

    const C = 16, solid = new Map(), put = (x0, z0, x1, z1, e) => { for (let a = Math.floor(x0 / C); a <= Math.floor(x1 / C); a++) for (let b = Math.floor(z0 / C); b <= Math.floor(z1 / C); b++) { const k = key(a, b); let l = solid.get(k); if (!l) solid.set(k, l = []); l.push(e); } };
    const circle = (x, z, r, y0, y1, soft) => { const e = { x, z, r, y0, y1, soft }; put(x - r - 0.2, z - r - 0.2, x + r + 0.2, z + r + 0.2, e); return e; };
    const wall = (ax, az, bx, bz, y0, y1, soft) => { const l = Math.hypot(bx - ax, bz - az); if (l < 0.05) return; const e = { ax, az, bx, bz, l, tx: (bx - ax) / l, tz: (bz - az) / l, y0, y1, soft }; put(Math.min(ax, bx) - 0.3, Math.min(az, bz) - 0.3, Math.max(ax, bx) + 0.3, Math.max(az, bz) + 0.3, e); return e; };
    const box = (x, z, w, d, rot, y0, y1) => { const c = Math.cos(rot), s = Math.sin(rot), p = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [x + a * w / 2 * c + b * d / 2 * s, z - a * w / 2 * s + b * d / 2 * c]); for (let i = 0; i < 4; i++) wall(...p[i], ...p[(i + 1) % 4], y0, y1); };
    const movers = [];      // traffic and opponents: { x, z, y, r, vx, vz, circles: [offset ...], f: [x, z] }

    const seen = new Set();
    function hit(car) {
      const { p, f, r, d } = car, y = p[1] - d.h, hx = Math.hypot(f[0], f[2]) || 1, fx = f[0] / hx, fz = f[2] / hx, rx = -fz, rz = fx, mid = (d.box.x0 + d.box.x1) / 2, cx = p[0] + fx * (mid - car.cg[0]), cz = p[2] + fz * (mid - car.cg[0]), hl = d.len / 2, hw = d.W / 2;
      // circle against the car's outline
      const round = (x, z, R, vo, soft) => {
        const dx = x - cx, dz = z - cz, a = dx * fx + dz * fz, b = dx * rx + dz * rz, qa = clamp(a, -hl, hl), qb = clamp(b, -hw, hw);
        let na = a - qa, nb = b - qb, l = Math.hypot(na, nb), deep;
        if (l > R) return 0;
        if (l < 1e-4) { if (hl - Math.abs(a) < hw - Math.abs(b)) { na = Math.sign(a) || 1; nb = 0; deep = R + hl - Math.abs(a); } else { nb = Math.sign(b) || 1; na = 0; deep = R + hw - Math.abs(b); } l = 1; } else deep = R - l;
        const nx = -(na * fx + nb * rx) / l, nz = -(na * fz + nb * rz) / l;
        return car.bounce([cx + qa * fx + qb * rx, p[1], cz + qa * fz + qb * rz], nx, nz, deep, vo, soft) || 0.01;
      };
      seen.clear();
      for (const [a, b] of [[hl, 0], [0, 0], [-hl, 0]]) for (const e of solid.get(key(Math.floor((cx + fx * a) / C), Math.floor((cz + fz * a) / C))) || []) {
        if (seen.has(e) || y > e.y1 || y + d.H < e.y0) continue;
        seen.add(e);
        if (e.r !== undefined) { if (round(e.x, e.z, e.r, null, e.soft)) car.lastHit = e; continue; }
        const nx0 = -e.tz, nz0 = e.tx, side = (cx - e.ax) * nx0 + (cz - e.az) * nz0, s = side < 0 ? -1 : 1, nx = nx0 * s, nz = nz0 * s;
        if (Math.abs(side) > hl + hw) continue;
        let worst = 0, W = null;
        for (const [u, v] of [[1, 1], [1, -1], [-1, 1], [-1, -1], [0, 1], [0, -1]]) {
          const X = cx + fx * hl * u + rx * hw * v, Z = cz + fz * hl * u + rz * hw * v, along = (X - e.ax) * e.tx + (Z - e.az) * e.tz, q = (X - e.ax) * nx + (Z - e.az) * nz;
          if (along > 0 && along < e.l && q < worst) { worst = q; W = [X, p[1], Z]; }
        }
        if (W) { car.bounce(W, nx, nz, -worst, null, e.soft); car.lastHit = e; }
        else { round(e.ax, e.az, 0.05, null, e.soft); round(e.bx, e.bz, 0.05, null, e.soft); }
      }
      for (const m of movers) {
        if (Math.abs(m.x - cx) + Math.abs(m.z - cz) > 14 || Math.abs(m.y - y) > 2) continue;
        for (const o of m.circles) { const v = round(m.x + m.f[0] * o, m.z + m.f[1] * o, m.r, [m.vx, m.vz]); if (v > 0.01) { m.bump = Math.max(m.bump || 0, v); car.lastHit = m; } }
      }
      const lim = self.limit;
      if (lim) for (const i of [0, 2]) if (Math.abs(p[i]) > lim) { p[i] = Math.sign(p[i]) * lim; if (car.v[i] * p[i] > 0) car.v[i] *= -0.1; car.edge = true; }
    }

    // position along a road, for laps, traffic and the way back
    function place(r, s, lat = 0) {
      const q = r.closed ? ((s % r.L) + r.L) % r.L : clamp(s, 0, r.L), u = Math.min(q / r.step, r.n - 1.001), i = Math.floor(u), t = u - i, tx = lerp(r.tx[i], r.tx[i + 1], t), tz = lerp(r.tz[i], r.tz[i + 1], t), l = Math.hypot(tx, tz) || 1;
      return { x: lerp(r.x[i], r.x[i + 1], t) - tz / l * lat, z: lerp(r.z[i], r.z[i + 1], t) + tx / l * lat, y: lerp(r.y[i], r.y[i + 1], t) + lat * r.bank[i], tx: tx / l, tz: tz / l, slope: (r.y[i + 1] - r.y[i]) / r.step, bank: r.bank[i], k: r.k[i], i, up: r.up[i] };
    }
    function along(r, x, z, hint) {       // -> { s, lat, d }
      let b = 1e18, k = 0;
      const test = i => { const d = (r.x[i] - x) ** 2 + (r.z[i] - z) ** 2; if (d < b) { b = d; k = i; } };
      if (hint !== undefined) { const c = Math.round(hint / r.step); for (let q = -24; q <= 24; q++) test(r.wrap(c + q)); }
      if (hint === undefined || b > 3600) for (let i = 0; i < r.n; i++) test(i);
      const s = (x - r.x[k]) * r.tx[k] + (z - r.z[k]) * r.tz[k];
      return { s: k * r.step + s, lat: (x - r.x[k]) * -r.tz[k] + (z - r.z[k]) * r.tx[k], d: Math.sqrt(b), i: k };
    }

    if (S) self.limit = S / 2 - 25;
    return Object.assign(self, { natural, height, cover, ground, addRoad, indexRoads, around, profile, circle, wall, box, hit, movers, surfaces, place, along, H, mouths, mouth, noise: [n1, n2, n3], spline });
  }

  return { create, STYLE, clamp, lerp, smooth, noise2 };
})();
