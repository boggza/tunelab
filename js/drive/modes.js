/* ============================================================
   DRIVE / MODES: the rules of free drive, race, time trial, off-road
   challenge, test drive and parking. They only read the car and the
   road, so every mode works with every car
     create(s, o)  s: session { w, G, map, car, tr, hud, sound, units },
                   o: { mode, laps, rivals, level }
     -> { spawn, update(dt), restart(), info, target, back(), hold }
   ============================================================ */

const DriveModes = (() => {
  const LIST = {
    free: ['Free drive', 'No rules and no clock. Explore the map.'],
    race: ['Race', 'Standing start against opponents, with checkpoints, laps and positions.'],
    trial: ['Time trial', 'Alone against the clock. Your best lap is kept for every map.'],
    offroad: ['Off-road challenge', 'Reach every gate before the time runs out.'],
    test: ['Test drive', 'Measures acceleration, braking, top speed and grip of your build.'],
    parking: ['Parking', 'Five parking tasks, scored by time, position and contact.']
  };
  const LEVELS = { offroad: ['Easy', 'Medium', 'Hard'], race: ['Easy', 'Medium', 'Hard'], parking: ['1 Pull in', '2 Reverse in', '3 Underground', '4 Up the ramp', '5 Roof deck'] };
  const { clamp } = DriveData;
  const time = t => t == null || !isFinite(t) ? '--:--.---' : `${Math.floor(t / 60)}:${(t % 60).toFixed(3).padStart(6, '0')}`;

  const KEY = 'tunelab.laps';
  const records = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
  function record(id, t, car) { const all = records(), old = all[id]; if (old && old.t <= t) return false; all[id] = { t, car }; try { localStorage.setItem(KEY, JSON.stringify(all)); } catch (e) { /* storage is full or blocked: the record lasts until the page closes */ } return true; }

  const mainRoad = (G, mode) => mode === 'test' && G.roads.find(r => r.run) || G.roads.find(r => r.route) || G.roads[0];
  const lane = r => r.style === 'highway' ? 6.55 : r.style === 'road' || r.style === 'street' && !r.ghost ? r.hw / 2 : 0;
  const onRoad = (G, r, s, lat) => { const p = G.place(r, s, lat); return { x: p.x, y: p.y, z: p.z, yaw: Math.atan2(-p.tz, p.tx) }; };

  /* two posts with a glowing band, and an outline for a parking bay */
  function gate(T, group) {
    const g = new T.Group(), m = new T.MeshBasicMaterial({ color: '#ff5a1f', transparent: true, opacity: 0.85 }), b = new T.MeshBasicMaterial({ color: '#ff8a3d', transparent: true, opacity: 0.2, side: T.DoubleSide, depthWrite: false }), post = new T.CylinderGeometry(0.09, 0.09, 4, 10), pane = new T.PlaneGeometry(1, 1);
    const L = new T.Mesh(post, m), R = new T.Mesh(post, m), P = new T.Mesh(pane, b), Q = new T.Mesh(pane, m); g.add(L, R, P, Q); g.visible = false; group.add(g);
    return { g, show(p, w) { g.visible = !!p; if (!p) return; g.position.set(p.x, p.y, p.z); g.rotation.y = p.yaw - Math.PI / 2; L.position.set(-w, 1.6, 0); R.position.set(w, 1.6, 0); P.scale.set(w * 2, 3.4, 1); P.position.y = 1.7; Q.scale.set(w * 2, 0.12, 1); Q.position.y = 3.5; }, dispose() { group.remove(g); post.dispose(); pane.dispose(); m.dispose(); b.dispose(); } };
  }

  function create(s, o) {
    const { G, car, map } = s, r = mainRoad(G, o.mode), T = s.w.T, me = car.d.name, mark = gate(T, s.w.scene), self = { info: {}, target: null, hold: 0, road: r, over: null };
    const recId = `${map.id}/${o.mode}`, open = !r.closed, total = open ? 1 : o.laps || r.laps || 2, s0 = r.L * r.start;
    let pos = null, at = s0, dist = 0, hint = s0, wrong = 0;
    const follow = () => {      // distance driven along the road since the start line
      const a = G.along(r, car.p[0], car.p[2], hint); let d = a.s - at; if (!open) d = ((d + r.L / 2) % r.L + r.L) % r.L - r.L / 2;
      if (Math.abs(d) < 60 && a.d < r.hw + 40) { dist += d; at = a.s; hint = a.s; } self.lat = a.lat; self.s = a.s; self.off = a.d; return d;
    };
    const h0 = {}, level = (p, x, z) => { const c = Math.cos(p.yaw), s2 = Math.sin(p.yaw); return G.ground(p.x + c * x + s2 * z, p.z - s2 * x + c * z, p.y + 0.6, h0).y; };      // the car stands as the ground does
    const place = (p, d) => { const l = car.d.L, w = car.d.W, F = level(p, l / 2, 0), B = level(p, -l / 2, 0), Lf = level(p, 0, -w / 2), Rt = level(p, 0, w / 2); car.reset(p.x, Math.max((F + B) / 2, (Lf + Rt) / 2) + 0.03, p.z, p.yaw, Math.atan2(F - B, l), Math.atan2(Lf - Rt, w)); const a = G.along(r, p.x, p.z); at = hint = a.s; dist = d ?? (() => { let q = a.s - s0; if (!open) q = ((q + r.L / 2) % r.L + r.L) % r.L - r.L / 2; return q; })(); follow(); s.placed(); };
    self.back = () => { const q = open ? clamp(s0 + dist, 5, r.L - 5) : s0 + dist; place(onRoad(G, r, q, lane(r)), dist); };
    self.progress = () => dist;
    self.dispose = () => mark.dispose();
    self.update = () => { follow(); };

    /* ---------- laps: race and time trial ---------- */
    if (o.mode === 'race' || o.mode === 'trial') {
      const race = o.mode === 'race', end = open ? r.L - s0 - 60 : r.L, n = Math.max(3, Math.round(end / 420)), ng = n * total, gap = end / n, grid = race && map.cat === 'Racing', W = Math.min(r.hw + 1.5, 9);
      let t = 0, lap = 1, k = 1, from = 0, best = null, splits = [], ref = null, light = 0, going = false, done = false;
      const next = () => { const q = s0 + gap * k; self.target = k <= ng && !done ? onRoad(G, r, open ? q : q % r.L, 0) : null; mark.show(!grid || k % n === 0 ? self.target : null, W); };
      const lights = q => { for (let i = 0; i < (s.w.lights || []).length; i++) s.w.lights[i].color.set(i < q ? '#ff1a1f' : '#2a0406').multiplyScalar(i < q ? 2.5 : 1); };
      self.spawn = () => {
        t = 0; lap = 1; k = 1; from = 0; splits = []; light = race ? 4.2 : 0; going = !race; done = false; self.hold = race ? 1 : 0; self.over = null;
        const slot = race ? o.rivals : 0, q = race ? s0 - 9 - slot * 8 : s0 - 14; if (s.tr) s.tr.restart(); lights(0);
        place(onRoad(G, r, open ? Math.max(3, q) : (q + r.L) % r.L, race ? (slot % 2 ? 1 : -1) * r.hw * 0.42 : r.style === 'highway' ? 6.55 : 0)); next();
      };
      const finish = () => {
        done = true; mark.show(null); self.target = null; const p = place2(), rec = best !== null && record(recId, best, me);
        self.over = { title: race ? p === 1 ? 'You won!' : `Finished ${ord(p)}` : open ? 'Finished' : 'Session complete', rows: [[race ? 'Race time' : 'Total time', time(t)], ...(open ? [] : [['Best lap', time(best)]]), ...(race ? [['Position', `${p} of ${s.tr.rivals.length + 1}`]] : []), ['Record here', records()[recId] ? `${time(records()[recId].t)} · ${records()[recId].car}` : '--']], good: rec || race && p === 1 };
        if (rec) s.hud.say('New record', time(best), 4);
      };
      const place2 = () => 1 + (race ? s.tr.rivals.filter(q => q.done !== undefined ? q.done < t : q.dist > dist).length : 0);
      self.update = dt => {
        if (light > 0) {      // five red lights, then all out
          const b = Math.ceil(light); light -= dt; const lit = clamp(Math.floor((4.2 - light) / 0.7), 0, 5); lights(lit);
          if (Math.ceil(light) !== b && light > 0 && b <= 4) { s.hud.say(String(Math.ceil(light)), '', 0.7); s.sound && s.sound.beep(520, 0.16); }
          if (light <= 0) { lights(0); self.hold = 0; going = true; if (s.tr) s.tr.go = true; s.hud.say('GO', '', 1); s.sound && s.sound.beep(1040, 0.45); }
        }
        const step = follow(); if (going && !done && (race || dist > 0)) t += dt;
        if (!race && dist <= 0) t = 0;
        if (race) for (const q of s.tr.rivals) if (q.done === undefined && q.dist >= end * total) q.done = t; 
        if (!done && dist >= gap * k) {
          if (Math.abs(self.lat) < r.hw + 7) {
            const T1 = t - from; if (k % n) { splits.push(T1); const q = ref && ref[(k - 1) % n]; s.hud.split(q ? T1 - q : null, time(T1)); s.sound && s.sound.beep(880, 0.08, 0.1); }
            else { const b = best === null || T1 < best; splits.push(T1); if (b) { best = T1; ref = splits; } splits = []; from = t; if (k < ng) { s.hud.say(total - lap === 1 ? 'Last lap' : `Lap ${lap + 1}`, `${time(T1)}${b && lap > 1 ? '  best lap' : ''}`, 2.6); lap++; } s.sound && s.sound.beep(1200, 0.16, 0.12); }
            k++; if (k > ng) finish(); else next();
          } else if (dist < gap * k + 60) s.hud.warn('Checkpoint missed: R puts you back on the road');
        }
        wrong = step < -0.02 && car.speed > 4 ? wrong + dt : 0; if (wrong > 1.5) s.hud.warn('Wrong way');
        const rec = records()[recId]; self.info = { time: time(done ? self.over.t ?? t : t - (open ? 0 : from)), label: open ? 'Time' : `Lap ${Math.min(lap, total)}/${total}`, best: rec ? time(rec.t) : null, last: best !== null ? time(best) : null, gate: `${Math.min(k - 1, ng)}/${ng}`, pos: race ? [place2(), s.tr.rivals.length + 1] : null, frac: clamp(dist / (end * total), 0, 1) };
        if (done && !self.over.t) self.over.t = t;
      };
    }

    /* ---------- off-road: gates against a countdown ---------- */
    else if (o.mode === 'offroad') {
      const lv = o.level || 0, h = {}, gates = [], n = [9, 12, 15][lv], rnd = Surface3D.random(map.seed + lv), slow = { mudforest: 0.72, quarry: 0.8 }[map.id] || 1;
      for (let i = 1; i <= n; i++) { const q = (s0 + r.L * i / (n + 0.4)) % r.L, side = lv === 0 ? 0 : (rnd() - 0.5) * 2 * r.hw * (lv === 1 ? 0.5 : 0.8); gates.push(onRoad(G, r, q, side)); }
      if (lv === 2) for (const m of (map.land.mounds || []).slice(0, 3)) { const near = gates.reduce((a, g, i) => { const d = Math.hypot(g.x - m[0], g.z - m[1]); return d < a[0] ? [d, i] : a; }, [1e9, 0])[1], g = gates[near]; gates.splice(near + 1, 0, { x: m[0], z: m[1], y: 0, yaw: Math.atan2(-(m[1] - g.z), m[0] - g.x) }); }
      for (const g of gates) { G.ground(g.x, g.z, g.y + 60, h); if (G.around) g.y = Math.max(G.height(g.x, g.z), h.y > g.y + 20 ? g.y : h.y); }
      const W = [4.6, 3.8, 3.2][lv], pace = [6.2, 8, 9.6][lv] * slow; let k = 0, left = 0, t = 0, live = false, hits = 0, was = 0;
      const legs = gates.map((g, i) => { const p = i ? gates[i - 1] : G.place(r, s0); return Math.hypot(g.x - p.x, g.z - p.z) * 1.12; });
      const next = () => { self.target = gates[k] || null; mark.show(self.target, W); };
      self.spawn = () => { k = 0; t = 0; hits = 0; live = false; self.over = null; left = 12 + legs[0] / pace; place(onRoad(G, r, s0, 0)); next(); };
      self.back = () => { const p = k ? gates[k - 1] : onRoad(G, r, s0, 0); place(p, dist); left -= 3; };
      self.update = dt => {
        follow(); if (Math.abs(car.speed) > 1) live = true; if (car.impact > 0.25 && was <= 0.25) hits++; was = car.impact;
        if (live && !self.over) { left -= dt; t += dt; }
        const g = gates[k]; if (g && !self.over) {
          if (Math.hypot(car.p[0] - g.x, car.p[2] - g.z) < W + 0.8 && Math.abs(car.p[1] - g.y) < 5) { k++; if (k < gates.length) { left += 4 + legs[k] / pace; s.hud.say(`Gate ${k}/${gates.length}`, `+${Math.round(4 + legs[k] / pace)} s`, 1.3); s.sound && s.sound.beep(880, 0.12, 0.12); next(); } else { mark.show(null); self.target = null; const rec = record(`${recId}/${lv}`, t, me); s.sound && s.sound.beep(1200, 0.3, 0.12); self.over = { title: 'Challenge complete', good: true, rows: [['Difficulty', LEVELS.offroad[lv]], ['Time', time(t)], ['Time left', `${left.toFixed(1)} s`], ['Hard hits', hits], ['Record', rec ? 'New record' : time(records()[`${recId}/${lv}`].t)]] }; } }
          else if (left <= 0) { left = 0; self.over = { title: 'Out of time', rows: [['Difficulty', LEVELS.offroad[lv]], ['Gates', `${k} of ${gates.length}`]] }; }
        }
        self.info = { time: `${left.toFixed(1)} s`, label: 'Time left', gate: `${k}/${gates.length}`, alarm: left < 6, extra: LEVELS.offroad[lv], frac: k / gates.length };
      };
      self.gates = gates; self.pace = pace;
    }

    /* ---------- test drive: measures itself, in any order ---------- */
    else if (o.mode === 'test') {
      const st = car.d.stats, L = r.style === 'highway' ? 6.55 : 0; let run, brk, top, gs, gT, got;
      self.spawn = () => { run = 'ready'; brk = null; top = gs = gT = 0; got = {}; self.over = null; place(onRoad(G, r, r.run ? 30 : (s0 + 5) % r.L, L)); };
      self.update = dt => {
        follow(); const v = Math.abs(car.speed), i = car.input, f = car.acc;
        if (v < 0.25) { if (i.throttle < 0.1) run = 'ready'; else if (run === 'ready') run = { t: 0, d: 0 }; }
        if (run && run.t !== undefined) {
          const was = run.v || 0; run.t += dt; run.d += v * dt; run.v = v; const cross = lim => was < lim && v >= lim, tt = () => run.t;
          if (cross(27.78)) { got.a = Math.min(got.a ?? 99, tt()); s.hud.say(`0-100 km/h  ${tt().toFixed(1)} s`, `on paper ${st.zero100} s`, 2.6); }
          if (cross(55.56)) { got.b = Math.min(got.b ?? 999, tt()); s.hud.say(`0-200 km/h  ${tt().toFixed(1)} s`, '', 2.6); }
          if (run.d >= 402.3 && !run.q) { run.q = true; got.q = Math.min(got.q ?? 999, tt()); got.qv = v; s.hud.say(`Quarter mile  ${tt().toFixed(1)} s`, `at ${s.speed(v)}`, 2.6); }
          if (i.brake > 0.3 || i.throttle < 0.05 && run.t > 1) run = null;
        }
        if (i.brake > 0.85 && v >= 27.78) brk = { on: false, d: 0 };
        if (brk) { if (i.brake < 0.6) brk = null; else if (v < 27.78) { brk.d += v * dt; if (v < 0.4) { got.s = Math.min(got.s ?? 999, brk.d); s.hud.say(`100-0 km/h  ${brk.d.toFixed(1)} m`, `on paper ${st.braking} m`, 2.6); brk = null; } } }
        top = Math.max(top, car.speed); const g = Math.abs(f[0] * car.r[0] + f[2] * car.r[2]) / 9.81; gs += (g - gs) * Math.min(1, dt * 3); if (car.impact > 0.03) gs = 0; if (car.grounded > 2 && v > 6) gT = Math.max(gT, gs);
        const row = (n, v2, paper) => [n, v2 ?? '--', paper];
        self.info = { label: 'Test drive', rows: [row('0-100 km/h', got.a && `${got.a.toFixed(1)} s`, `${st.zero100} s`), row('0-200 km/h', got.b && `${got.b.toFixed(1)} s`), row('Quarter mile', got.q && `${got.q.toFixed(1)} s`), row('Braking 100-0', got.s && `${got.s.toFixed(0)} m`, `${st.braking} m`), row('Top speed', top > 3 && s.speed(top), s.speed(st.top / 3.6)), row('Cornering', gT > 0.2 && `${gT.toFixed(2)} g`)] };
      };
    }

    /* ---------- parking ---------- */
    else if (o.mode === 'parking') {
      const h = map.deck.h, PL = [{ k: 0, x: -34, z: 0, yaw: 0, bz: 7.6, bx: 4 }, { k: 0, x: -20, z: 0, yaw: 0, bz: -7.6, bx: 14, rev: true }, { k: -1, x: 38, z: 19, yaw: Math.PI, bz: 12.8, bx: -14, rev: true }, { k: 0, x: -46, z: 19, yaw: 0, bz: -7.6, bx: -10, up: 1 }, { k: 2, x: 44, z: -19, yaw: Math.PI, bz: 7.6, bx: 22, up: 1, rev: true }][o.level || 0];
      const free = s.w.bays.filter(b => !b.taken && Math.abs((b.x + 53.3) % 10.6 - 5.3) < 2 /* none beside a pillar, wide cars would not fit */ && b.k === PL.k + (PL.up || 0) && Math.abs(b.z - PL.bz) < 0.5).sort((a, b) => Math.abs(a.x - PL.bx) - Math.abs(b.x - PL.bx)), bay = free[0];
      const lineM = new T.MeshBasicMaterial({ color: '#ff5a1f', transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }), pad = new T.Mesh(new T.PlaneGeometry(2.45, 4.8).rotateX(-Math.PI / 2), lineM); pad.position.set(bay.x, bay.y + 0.02, bay.z); s.w.scene.add(pad);
      let t = 0, hits = 0, still = 0, was = 0, live = false;
      self.target = { x: bay.x, y: bay.y, z: bay.z }; self.bay = bay; self.level = PL;
      const drop = self.dispose; self.dispose = () => { drop(); s.w.scene.remove(pad); pad.geometry.dispose(); lineM.dispose(); };
      self.spawn = () => { t = hits = still = 0; live = false; self.over = null; place({ x: PL.x, y: PL.k * h, z: PL.z, yaw: PL.yaw }); s.hud.say(PL.rev ? 'Reverse into the marked bay' : 'Drive into the marked bay', PL.up ? 'It is one level up, take the ramp' : '', 4); };
      self.back = () => self.spawn();
      self.update = dt => {
        if (Math.abs(car.speed) > 0.3) live = true; if (live && !self.over) t += dt; if (car.impact > 0.04 && was <= 0.04 && !self.over) { hits++; s.hud.warn('Contact'); } was = car.impact;
        const mid = (car.d.box.x0 + car.d.box.x1) / 2, c = car.at(mid, 0.3, 0), dx = Math.abs(c[0] - bay.x), dz = Math.abs(c[2] - bay.z), a = Math.abs(Math.cos(car.yaw)), ok = dx < Math.max(0.2, (2.65 - car.d.W) / 2 + 0.1) && dz < Math.max(0.5, (5.2 - car.d.len) / 2 + 0.35) && a < 0.16 && Math.abs(c[1] - bay.y) < 1.5, nose = Math.sign(car.f[2]), right = !PL.rev || nose === -Math.sign(PLane(bay));
        lineM.color.set(ok ? right ? '#34d399' : '#ffb703' : '#ff5a1f'); still = ok && right && Math.abs(car.speed) < 0.12 ? still + dt : 0;
        if (ok && !right) s.hud.warn('The nose has to point to the lane');
        if (still > 1 && !self.over) { const stars = clamp(3 - hits - (t > [25, 40, 45, 60, 70][o.level || 0] ? 1 : 0) - (dx > 0.22 || a > 0.09 ? 1 : 0), 1, 3); record(`${recId}/${o.level || 0}`, t, me); s.sound && s.sound.beep(1200, 0.3, 0.12); self.over = { title: 'Parked', good: true, stars, rows: [['Time', time(t)], ['Contacts', hits], ['Off centre', `${Math.round(dx * 100)} cm`], ['Angle', `${(Math.asin(clamp(a, 0, 1)) * 57.3).toFixed(1)}°`]] }; }
        self.info = { time: time(t), label: LEVELS.parking[o.level || 0], gate: `${hits} contact${hits === 1 ? '' : 's'}`, dist: Math.hypot(c[0] - bay.x, c[2] - bay.z) };
      };
      // side of the bay that is closed: bays open to the lane next to them
      const PLane = b => Math.abs(b.z) < 10.2 ? b.z : -b.z;
    }

    /* ---------- free ---------- */
    else { self.spawn = () => place(onRoad(G, r, (s0 + 6) % r.L, lane(r))); self.update = () => { follow(); self.info = {}; }; }

    // the next real bend, for the arrow at the top: { side, dist, hard }
    self.bend = () => {
      if (!r || o.mode === 'parking' || o.mode === 'offroad' || self.off > r.hw + 12 || r.ghost) return null;
      const v = Math.max(12, car.speed), i0 = Math.round(self.s / r.step), reach = Math.min(170, 35 + v * 3); let q = 0, d = 0;
      for (let k = 2; k * r.step < reach; k++) { const c = r.k[r.wrap(i0 + k)]; if (Math.abs(c) > 0.011) { d = k * r.step; for (let j = 0; j < 12; j++) { const e = r.k[r.wrap(i0 + k + j)]; if (Math.abs(e) > Math.abs(q)) q = e; } break; } }
      return q ? { side: Math.sign(q), dist: d, hard: Math.abs(q) > 0.045 ? 2 : Math.abs(q) > 0.022 ? 1 : 0 } : null;
    };
    return self;
  }

  const ord = n => n + (['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] || 'th');

  return { LIST, LEVELS, create, time, records, mainRoad };
})();
