/* ============================================================
   DRIVE / TRAFFIC: every other car on a map
     fleet()    parked and moving cars drawn as instances; bodies
                come from Body3D, so no extra models are needed
     create()   highway lanes, town streets with signals, and race
                opponents. They follow the road by calculation, not
                with the full physics of the player's car
   ============================================================ */

const DriveTraffic = (() => {
  const { clamp, lerp, smooth } = DriveGround;
  const STREET = ['toyota-camry', 'opel-corsa', 'honda-cr-v', 'skoda-octavia-rs', 'toyota-corolla', 'volvo-240-estate'], RACE = ['lexus-lfa', 'maserati-mc20', 'alpine-a110'];
  const PAINT = ['#d9dcde', '#1c1f22', '#8c9197', '#f2f2ee', '#27406b', '#8a1a20', '#4b5157', '#355243', '#b7a98d', '#2b2d31'], RPAINT = ['#ffb703', '#1d4ed8', '#c1121f', '#2f9e5b', '#e9e9e4'];

  // fewer triangles for cars nobody sits in: points in the same small cell become one
  function thin(T, g, size) {
    const p = g.attributes.position, n = g.attributes.normal, c = g.attributes.color, at = new Map(), map = new Uint32Array(p.count), P = [], N = [], C = [], K = [], ix = [];
    for (let i = 0; i < p.count; i++) {
      const nx = n.getX(i), ny = n.getY(i), nz = n.getZ(i), side = Math.abs(nx) > Math.abs(ny) && Math.abs(nx) > Math.abs(nz) ? (nx > 0 ? 0 : 1) : Math.abs(ny) > Math.abs(nz) ? (ny > 0 ? 2 : 3) : nz > 0 ? 4 : 5, k = [p.getX(i), p.getY(i), p.getZ(i)].map(v => Math.round(v / size)).join() + ',' + side + ',' + c.getX(i).toFixed(2);
      let q = at.get(k); if (q === undefined) { at.set(k, q = K.length); K.push(0); P.push(0, 0, 0); N.push(0, 0, 0); C.push(c.getX(i), c.getY(i), c.getZ(i)); }
      K[q]++; map[i] = q; P[q * 3] += p.getX(i); P[q * 3 + 1] += p.getY(i); P[q * 3 + 2] += p.getZ(i); N[q * 3] += nx; N[q * 3 + 1] += ny; N[q * 3 + 2] += nz;
    }
    for (let q = 0; q < K.length; q++) { let l = Math.hypot(N[q * 3], N[q * 3 + 1], N[q * 3 + 2]); if (!(l > 0.01)) { N[q * 3] = N[q * 3 + 2] = 0; N[q * 3 + 1] = l = 1; } for (let e = 0; e < 3; e++) { P[q * 3 + e] /= K[q]; N[q * 3 + e] /= l; } }
    const id = g.index.array; for (let i = 0; i < id.length; i += 3) { const a = map[id[i]], b = map[id[i + 1]], d = map[id[i + 2]]; if (a !== b && b !== d && a !== d) ix.push(a, b, d); }
    g.dispose(); const o = new T.BufferGeometry(); o.setAttribute('position', new T.Float32BufferAttribute(P, 3)); o.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); o.setAttribute('color', new T.Float32BufferAttribute(C, 3)); o.setIndex(ix); return o;
  }

  // one body as three meshes: paint, everything else, lamps
  function shape(T, id, size) {
    const m = Body3D.build(T, getCar(id)), sets = { paint: [], rest: [], lamp: [] }, tone = { glass: [0.012, 0.016, 0.02], black: [0.014, 0.015, 0.017], chrome: [0.5, 0.51, 0.53], well: [0.004, 0.004, 0.005], headlight: [1, 0.95, 0.85], taillight: [0.9, 0.03, 0.03] };
    for (const e of m.mats) { const g = e.meshes[0].geometry; sets[e.role === 'paint' ? 'paint' : e.role === 'head' || e.role === 'tail' ? 'lamp' : 'rest'].push([g, tone[e.name] || [1, 1, 1]]); e.mat.dispose(); }
    const join = l => { const p = [], n = [], c = [], ix = []; for (const [g, t] of l) { const o = p.length / 3, a = g.attributes.position.array, b = g.attributes.normal.array, i = g.index.array; for (let k = 0; k < a.length; k++) { p.push(a[k]); n.push(b[k]); c.push(t[k % 3]); } for (const k of i) ix.push(k + o); g.dispose(); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); g.setAttribute('color', new T.Float32BufferAttribute(c, 3)); g.setIndex(ix); return g; };
    return { spec: m.spec, paint: thin(T, join(sets.paint), size), rest: thin(T, join(sets.rest), size * 1.3), lamp: thin(T, join(sets.lamp), size) };
  }

  function fleet(w, ids, per, size = 0.11) {       // per: how many of each body at most; size: how coarse the bodies are
    const T = w.T, mats = w.mats, M = new T.Matrix4(), X = new T.Vector3(), Y = new T.Vector3(), Z = new T.Vector3(), W4 = new T.Matrix4(), C = new T.Color(), total = ids.length * per;
    const pm = mats.get('fpaint', () => { const m = new T.MeshStandardMaterial({ roughness: 0.28, metalness: 0.25, side: T.DoubleSide }); m.userData.rim = true; return w.tools.patch(m, w.U); }), rm = mats.get('frest', () => w.tools.patch(new T.MeshStandardMaterial({ roughness: 0.22, metalness: 0.4, vertexColors: true, side: T.DoubleSide }), w.U)), lm = mats.get('flamp', () => new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }));
    const tyre = mats.get('ftyre', () => w.tools.patch(new T.MeshStandardMaterial({ roughness: 0.7, map: w.tools.canvasTex(256, 128, g => { g.fillStyle = '#121315'; g.fillRect(0, 0, 256, 128); g.translate(192, 64); g.fillStyle = '#0b0c0d'; g.beginPath(); g.arc(0, 0, 45, 0, 7); g.fill(); g.fillStyle = '#a9adb2'; for (let i = 0; i < 5; i++) { g.rotate(6.2832 / 5); g.beginPath(); g.moveTo(-8, 0); g.lineTo(-5, -44); g.lineTo(5, -44); g.lineTo(8, 0); g.fill(); } g.lineWidth = 4; g.strokeStyle = '#b9bdc2'; g.beginPath(); g.arc(0, 0, 44, 0, 7); g.stroke(); }) }), w.U));
    const wg = new T.CylinderGeometry(1, 1, 1, 18).rotateX(Math.PI / 2), uv = wg.attributes.uv, nn = wg.attributes.normal; for (let i = 0; i < uv.count; i++) Math.abs(nn.getZ(i)) > 0.5 ? uv.setXY(i, 0.5 + uv.getX(i) * 0.5, uv.getY(i)) : uv.setXY(i, 0.1, 0.5);
    const wheels = new T.InstancedMesh(wg, tyre, total * 4), glowM = mats.get('fglow', () => { const m = new T.MeshBasicMaterial({ map: w.tools.canvasTex(128, 128, (g, a, b) => { g.fillStyle = '#000'; g.fillRect(0, 0, a, b); for (const y of [46, 82]) { const q = g.createRadialGradient(28, y, 2, 58, y, 58); q.addColorStop(0, 'rgba(255,240,214,0.75)'); q.addColorStop(1, 'rgba(255,240,214,0)'); g.fillStyle = q; g.fillRect(0, 0, a, b); } }), blending: T.AdditiveBlending, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }); return m; }), glow = new T.InstancedMesh(new T.PlaneGeometry(13, 5).rotateX(-Math.PI / 2).translate(7.5, 0.06, 0), glowM, total);
    const kinds = ids.map(id => { const s = shape(T, id, size), o = { s, n: 0, paint: new T.InstancedMesh(s.paint, pm, per), rest: new T.InstancedMesh(s.rest, rm, per), lamp: new T.InstancedMesh(s.lamp, lm, per) }; for (const m of [o.paint, o.rest, o.lamp]) { m.count = 0; m.frustumCulled = false; m.receiveShadow = m !== o.lamp; w.group.add(m); } o.paint.castShadow = o.rest.castShadow = true; return o; });
    wheels.count = glow.count = 0; wheels.frustumCulled = glow.frustumCulled = false; wheels.castShadow = true; w.group.add(wheels, glow);
    let last = -1, all = 0;
    w.tick.push(() => { const n = w.U.uNight.value; if (n === last) return; last = n; lm.color.setScalar(0.35 + 2.6 * n); glow.visible = n > 0.25; glowM.opacity = n * 0.6; });
    return {
      add(k, hex) { const o = kinds[k % kinds.length]; if (o.n >= per) return null; const h = { o, i: o.n++, j: all++, spec: o.s.spec, roll: 0, lit: true }; o.paint.count = o.rest.count = o.lamp.count = o.n; wheels.count = all * 4; glow.count = all; o.paint.setColorAt(h.i, C.set(hex)); o.lamp.setColorAt(h.i, C.setScalar(1)); return h; },
      // position on the road, direction and up of the road there
      set(h, x, y, z, fx, fy, fz, steer = 0, ux = 0, uy = 1, uz = 0) {
        X.set(fx, fy, fz).normalize(); Z.crossVectors(X, Y.set(ux, uy, uz)).normalize(); Y.crossVectors(Z, X); M.makeBasis(X, Y, Z).setPosition(x, y, z);
        h.o.paint.setMatrixAt(h.i, M); h.o.rest.setMatrixAt(h.i, M); h.o.lamp.setMatrixAt(h.i, M); if (h.lit) glow.setMatrixAt(h.j, M); else glow.setMatrixAt(h.j, W4.makeScale(0, 0, 0));
        for (let q = 0; q < 4; q++) { const s = q < 2 ? h.spec.f : h.spec.r, d = q % 2 ? -1 : 1, cs = Math.cos(steer * (q < 2 ? 1 : 0)), sn = Math.sin(steer * (q < 2 ? 1 : 0)), cr = Math.cos(h.roll), sr = Math.sin(h.roll), R = s.r, tw = s.z1 - s.z0; W4.set(cs * cr * R, cs * sr * R, -sn * tw * d, s.x, -sr * R, cr * R, 0, s.y, sn * cr * R, sn * sr * R, cs * tw * d, d * (s.z0 + s.z1) / 2, 0, 0, 0, 1); wheels.setMatrixAt(h.j * 4 + q, W4.premultiply(M)); }
      },
      brake(h, on) { if (h.on === on) return; h.on = on; h.o.lamp.setColorAt(h.i, C.setScalar(on ? 1.9 : 1)); h.o.lamp.instanceColor.needsUpdate = true; },
      push() { for (const o of kinds) for (const m of [o.paint, o.rest, o.lamp]) m.instanceMatrix.needsUpdate = true; wheels.instanceMatrix.needsUpdate = glow.instanceMatrix.needsUpdate = true; }
    };
  }

  /* o: { traffic: 0..1, rivals: how many, stats of the player's car } */
  function create(w, o) {
    const G = w.G, rnd = Surface3D.random(w.map.seed + 5), pick = l => l[(rnd() * l.length) | 0], list = [], main = G.roads.find(r => r.route) || G.roads[0];
    const self = { rivals: [], list };
    const solid = (h, m) => { const b = h.spec.box, L = b.x1 - b.x0; m.r = b.w * 0.96; m.f = [1, 0]; m.vx = m.vz = 0; m.circles = [L / 2 - m.r, 0, m.r - L / 2]; m.half = L / 2; G.movers.push(m); return m; };

    // parked cars
    if (w.parked.length) { const f = fleet(w, STREET, Math.ceil(w.parked.length / STREET.length) + 1, w.parked.length > 60 ? 0.17 : 0.13); w.parked.forEach(([x, y, z, rot], i) => { const h = f.add(i, pick(PAINT)); if (!h) return; h.lit = false; f.set(h, x, y, z, Math.cos(rot), 0, -Math.sin(rot)); const b = h.spec.box; G.box(x, z, b.x1 - b.x0, b.w * 1.95, rot, y - 0.4, y + b.h); w.lm.shadeBox(x, z, b.x1 - b.x0, b.w * 2, rot, 0.75); }); f.push(); }

    /* highway: lanes on both sides, cars keep their distance */
    const hw = G.roads.find(r => r.traffic);
    if (hw && o.traffic) {
      const n = Math.round(hw.traffic * o.traffic), f = fleet(w, STREET, Math.ceil(n / STREET.length) + 1);
      for (let i = 0; i < n; i++) { const h = f.add(i, pick(PAINT)), dir = i % 2 ? -1 : 1, lane = (i >> 1) % 3; if (!h) continue; list.push(solid(h, { h, kind: 'road', dir, lane, lat: dir * (3.05 + lane * 3.5), s: ((i / n + rnd() * 0.02) % 1) * hw.L, v: 0, want: [33, 28, 23][lane] + rnd() * 3 })); }
      self.fleet = f;
    }
    /* town: straight on or turning at every junction, stopping at red */
    if (G.grid && o.traffic) {
      const g = G.grid, n = Math.round(w.map.city.traffic * o.traffic), f = fleet(w, STREET, Math.ceil(n / STREET.length) + 1);
      for (let i = 0; i < n; i++) { const h = f.add(i, pick(PAINT)); if (!h) continue; const m = solid(h, { h, kind: 'town', i: 1 + (rnd() * (g.nx - 1) | 0), j: 1 + (rnd() * (g.nz - 1) | 0), d: pick([[1, 0], [-1, 0], [0, 1], [0, -1]]), t: 0, v: 0, want: (g.hw > 7 ? 13 : 9) + rnd() * 2.5 }); route(m); m.t = rnd() * m.len * 0.7; list.push(m); }
      self.fleet = f;
    }
    // next piece for a town car: from the middle of junction (i, j) one block on in direction d, in the right lane
    function route(m) {
      const g = G.grid, off = g.hw * (g.hw > 7 ? 0.68 : 0.46), [dx, dz] = m.d, ox = -dz * off, oz = dx * off, R = g.hw + 1.5;
      m.a = [g.X(m.i) + dx * R + ox, g.Z(m.j) + dz * R + oz]; m.i += dx; m.j += dz;
      m.b = [g.X(m.i) - dx * R + ox, g.Z(m.j) - dz * R + oz]; m.len = Math.hypot(m.b[0] - m.a[0], m.b[1] - m.a[1]); m.turn = null; m.t = 0;
    }
    function choose(m) {
      const g = G.grid, [dx, dz] = m.d, ways = [[dx, dz], [dx, dz], [-dz, dx], [dz, -dx]].filter(([a, b]) => m.i + a >= 0 && m.i + a <= g.nx && m.j + b >= 0 && m.j + b <= g.nz), d = pick(ways), from = m.b;
      m.d = d; route(m); const to = m.a, c = d[0] === dx && d[1] === dz ? [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2] : dx ? [to[0], from[1]] : [from[0], to[1]]; m.turn = { from, to, c, len: Math.hypot(from[0] - c[0], from[1] - c[1]) * 0.8 + Math.hypot(to[0] - c[0], to[1] - c[1]) * 0.8 + 0.1 };
    }

    /* race opponents: a speed for every metre from the bends ahead, a line that cuts them */
    if (o.rivals) {
      const r = main, f = fleet(w, w.map.cat === 'Off-road' ? ['toyota-rav4', 'rivian-r1t', 'honda-cr-v'] : RACE, Math.ceil(o.rivals / 3) + 1, 0.06), k = r.blur(r.k, Math.round(14 / r.step)), st = o.stats, line = new Float32Array(r.n), W2 = r.hw - 1.5;
      for (let i = 0; i < r.n; i++) line[i] = clamp(k[i] * 160, -1, 1) * W2 * 0.8;
      const lat = r.blur(line, Math.round(26 / r.step)), rough = r.st.rut || r.style === 'gravel', mu = (o.mu || 1) * (rough ? 0.42 : 0.86);
      for (let i = 0; i < o.rivals; i++) {
        const h = f.add(i, RPAINT[i % 5]); if (!h) continue;
        const skill = o.skill * (1 - i * 0.06), pace = Math.sqrt(skill), v = new Float32Array(r.n), g = 9.81 * mu * skill; for (let q = 0; q < r.n; q++) v[q] = Math.min(st.top / 3.6 * 0.96 * pace, Math.sqrt(g / Math.max(Math.abs(k[q]), Math.abs(r.k[q]) * 0.8, 1e-4)), rough ? 26 : 200);
        for (let pass = 0; pass < 2; pass++) for (let q = r.n - 2; q >= 0; q--) v[q] = Math.min(v[q], Math.sqrt(v[q + 1] ** 2 + 2 * g * 0.72 * r.step)); if (r.closed) v[r.n - 1] = v[0];
        const slot = i, m = solid(h, { h, kind: 'race', name: ['Rossi-K.', 'Hale', 'Okafor', 'Lindqvist', 'Moreau'][i % 5], s: r.L * r.start - 9 - (slot + (slot >= o.slot ? 1 : 0)) * 8, side: ((slot + (slot >= o.slot ? 1 : 0)) % 2 ? 1 : -1) * r.hw * 0.42, v: 0, prof: v, line: lat, acc: 27.78 / st.zero100 * 1.1 * pace, top: st.top / 3.6, dist: 0, free: 0 }); m.s0 = m.s; m.dist = m.s - r.L * r.start; m.latNow = m.side; list.push(m); self.rivals.push(m);
      }
      self.raceFleet = f;
    }

    self.go = false;       // opponents wait for the start
    const blocked = (m, x, z, fx, fz, player, reach) => {      // free road ahead, in metres
      let b = reach; const see = (px, pz, half, wide) => { const dx = px - x, dz = pz - z, a = dx * fx + dz * fz, s = Math.abs(dx * -fz + dz * fx); if (a > 0 && a < b + half + m.half && s < wide) b = Math.min(b, a - half - m.half); };
      see(player.x, player.z, player.half, 2.1); for (const q of list) if (q !== m && Math.abs(q.x - x) + Math.abs(q.z - z) < reach * 1.5) see(q.x, q.z, q.half, 1.9); return b;
    };
    const place = (m, f, x, y, z, fx, fy, fz, dt, steer, ux, uy, uz) => { m.vx = fx * m.v; m.vz = fz * m.v; m.x = x; m.y = y; m.z = z; m.f[0] = fx; m.f[1] = fz; m.h.roll += m.v * dt / m.h.spec.f.r; f.set(m.h, x, y, z, fx, fy, fz, steer, ux, uy, uz); };

    // player: { x, z, half, s, lat, v }
    self.update = (dt, player) => {
      for (const m of list) {
        // a touch from behind must not stop them, or both cars stay stuck
        if (m.bump) { if ((player.x - m.x) * m.f[0] + (player.z - m.z) * m.f[1] > m.half * 0.4) { m.v *= Math.max(0, 1 - m.bump * 0.12); m.hold = 0.6; } m.bump = 0; }
        if (m.hold > 0) m.hold -= dt;
        if (m.kind === 'road') {
          const r = hw, p = G.place(r, m.s, m.lat), fx = p.tx * m.dir, fz = p.tz * m.dir, gap = blocked(m, p.x, p.z, fx, fz, player, 55), aim = Math.min(m.want, Math.max(0, (gap - 5) * 0.75)); m.v += clamp(aim - m.v, -8 * dt, 2.4 * dt); fleetBrake(self.fleet, m, aim < m.v - 1); m.s = ((m.s + m.v * m.dir * dt) % r.L + r.L) % r.L; const q = Math.hypot(p.bank, 1); place(m, self.fleet, p.x, p.y, p.z, fx, p.slope * m.dir, fz, dt, 0, p.tz * p.bank / q, 1 / q, -p.tx * p.bank / q);
        } else if (m.kind === 'town') {
          const L = m.turn ? m.turn.len : m.len; let x, z, fx, fz, steer = 0;
          if (m.turn) { const t = clamp(m.t / L, 0, 1), { from: a, c, to: b } = m.turn; x = (1 - t) ** 2 * a[0] + 2 * t * (1 - t) * c[0] + t * t * b[0]; z = (1 - t) ** 2 * a[1] + 2 * t * (1 - t) * c[1] + t * t * b[1]; fx = (1 - t) * (c[0] - a[0]) + t * (b[0] - c[0]); fz = (1 - t) * (c[1] - a[1]) + t * (b[1] - c[1]); const l = Math.hypot(fx, fz) || 1; fx /= l; fz /= l; const cr = (c[0] - a[0]) * (b[1] - c[1]) - (c[1] - a[1]) * (b[0] - c[0]); steer = Math.sign(Math.round(cr)) * 0.35; } else { const t = m.t / L; x = lerp(m.a[0], m.b[0], t); z = lerp(m.a[1], m.b[1], t); fx = m.d[0]; fz = m.d[1]; }
          let gap = blocked(m, x, z, fx, fz, player, 26); if (!m.turn && w.signal && m.i > 0 && m.j > 0 && m.i < G.grid.nx && m.j < G.grid.nz && w.signal[m.d[0] ? 1 : 0] !== 2) gap = Math.min(gap, L - m.t + 1.5);
          const aim = Math.min(m.turn && steer ? 6 : m.want, Math.max(0, (gap - 3.5) * 0.9), !m.turn ? Math.sqrt(36 + 2 * 3 * Math.max(0, L - m.t)) : 99); m.v += clamp(aim - m.v, -9 * dt, 3 * dt); fleetBrake(self.fleet, m, aim < m.v - 0.5); m.t += m.v * dt;
          if (m.t >= L) { if (m.turn) { m.turn = null; m.t -= L; } else { const rest = m.t - L; choose(m); m.t = rest; } }
          place(m, self.fleet, x, 0, z, fx, 0, fz, dt, steer);
        } else {
          const r = main, i = r.closed ? r.wrap(Math.floor(((m.s % r.L) + r.L) % r.L / r.step)) : Math.min(r.n - 1, Math.floor(m.s / r.step)), sp = m.prof[i];
          let aim = self.go ? sp : 0, goal = m.dist > 90 ? m.line[i] : lerp(m.side, m.line[i], smooth(20, 90, m.dist));
          const ahead = q => { let d = q - m.s; if (r.closed) d = ((d + r.L / 2) % r.L + r.L) % r.L - r.L / 2; return d; };
          for (const q of [player, ...self.rivals]) { if (q === m) continue; const d = ahead(q.s), l = q.lat - m.latNow; if (d > -5 && d < 24 && Math.abs(q.lat - goal) < 2.5) { goal = q.lat + (q.lat > 0 ? -2.7 : 2.7); } if (d > 0 && d < 9 + m.v * 0.25 && Math.abs(l) < 2) aim = Math.min(aim, Math.max(q.v - 0.5 + (d - 7) * 0.6, 0)); }
          goal = clamp(goal, -r.hw + 1.2, r.hw - 1.2); const old = m.latNow; m.latNow += clamp(goal - m.latNow, -3 * dt, 3 * dt) * Math.min(1, m.v / 8); if (m.hold > 0) aim = Math.min(aim, m.v * 0.99);
          const pull = m.acc * clamp(1.25 - m.v / m.top * 1.2, 0.05, 1); m.v += clamp(aim - m.v, -11 * dt, pull * dt); fleetBrake(self.raceFleet, m, aim < m.v - 1); m.s += m.v * dt; m.dist += m.v * dt; m.lat = m.latNow;
          if (r.closed) m.s = ((m.s % r.L) + r.L) % r.L; else if (m.s > r.L - 5) { m.s = r.L - 5; m.v = 0; }
          const p = G.place(r, m.s, m.latNow), y = p.y + (p.up ? 0 : G.profile(r, m.latNow)), side = m.v > 1 ? (m.latNow - old) / dt / m.v : 0, fx = p.tx - p.tz * side, fz = p.tz + p.tx * side, q = Math.hypot(p.bank, 1); place(m, self.raceFleet, p.x, y, p.z, fx, p.slope, fz, dt, clamp(p.k * 2.8 + side, -0.5, 0.5), p.tz * p.bank / q, 1 / q, -p.tx * p.bank / q);
        }
      }
      if (self.fleet) self.fleet.push(); if (self.raceFleet) self.raceFleet.push();
    };
    const fleetBrake = (f, m, on) => f.brake(m.h, on);
    self.restart = () => { for (const m of self.rivals) { m.s = m.s0; m.v = 0; m.dist = m.s0 - main.L * main.start; m.latNow = m.side; } self.go = false; };
    return self;
  }

  return { create };
})();
