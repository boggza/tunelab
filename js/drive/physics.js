/* ============================================================
   DRIVE / PHYSICS: one model of a car for every car
     DriveData.from()  turns the build (power, weight, gearbox, tires,
                       brakes, ride height, body ...) into numbers
     DriveCar          rigid body on four sprung wheels: tire slip,
                       weight transfer, engine, clutch, gears, brakes
   Car frame: metres, x forward, y up, z right, origin on the road in
   the middle of the wheelbase. No three.js in here, so it can be
   tested without a browser.
   ============================================================ */

const DriveData = (() => {
  const G = 9.81, RHO = 1.2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
  // grip on asphalt = 1; roll = rolling resistance; loose = how much off-road tires help
  const SURFACE = {
    asphalt: { mu: 1, roll: 0.012, rough: 0.0015 }, concrete: { mu: 0.98, roll: 0.012, rough: 0.0015 }, kerb: { mu: 0.92, roll: 0.015, rough: 0.012 }, paint: { mu: 0.94, roll: 0.012, rough: 0.001 },
    cobble: { mu: 0.86, roll: 0.018, rough: 0.008 }, gravel: { mu: 0.62, roll: 0.045, rough: 0.012, loose: 1 }, grass: { mu: 0.55, roll: 0.05, rough: 0.016, loose: 1 }, dirt: { mu: 0.7, roll: 0.03, rough: 0.012, loose: 1 },
    sand: { mu: 0.55, roll: 0.1, rough: 0.012, loose: 1 }, mud: { mu: 0.46, roll: 0.12, rough: 0.016, loose: 1 }, rock: { mu: 0.85, roll: 0.03, rough: 0.024 }, water: { mu: 0.5, roll: 0.16, rough: 0.014, loose: 1 }
  };

  const rearEngine = (car, id = car.id || '') => /porsche-911|porsche-959|porsche-356|porsche-930|beetle|nuova-500|fiat-500-1957|polski-fiat|alpine-a110|delorean|skoda-130|corvair|renault-5-turbo/.test(id);
  const midEngine = car => car.body === 'supercar' && car.drive !== 'FWD' || /mr2|nsx|cayman|boxster|elise|exige|evora|emira|fiero|lancia-037|205-t16|corvette-(stingray-c8|z06-c8|e-ray)|alfa-romeo-4c|x1-?9|f40|miura|countach/.test(car.id || '');

  /* car, cfg: database entry and build; s: model.spec (wheel positions, body box) */
  function from(car, cfg, s) {
    const st = computeStats(car, cfg), e = engineInfo(car, cfg), year = carStartYear(car), mod = year >= 2012, truck = ['suv', 'pickup'].includes(car.body), sup = car.body === 'supercar';
    const m = st.kg + 75, L = s.f.x - s.r.x, len = s.box.x1 - s.box.x0, W = s.box.w * 2, H = s.box.h, drive = st.drive;
    const lift = (cfg.rideHeight || 0) / 1000, h = clamp({ suv: 0.66, pickup: 0.69, supercar: 0.44, roadster: 0.46, coupe: 0.5, hatchback: 0.53, wagon: 0.55, sedan: 0.53 }[car.body] ?? 0.53, 0.3, H * 0.44) - (e.electric ? 0.06 : 0) + lift * 0.8;
    const front = rearEngine(car) ? 0.4 : midEngine(car) ? 0.43 : car.drive === 'FWD' ? 0.61 : e.electric ? 0.49 : car.drive === 'AWD' ? 0.55 : 0.53;

    // engine: a torque curve through the car's real peak torque and peak power
    const redline = e.electric ? 16000 : e.rotary ? 9000 : e.diesel ? 4800 : e.cyl >= 10 ? 8500 : e.cyl === 8 && sup ? 8400 : st.hp / Math.max(1, e.cyl || 4) > 55 && !e.forced ? 8200 : year < 1975 ? 6000 : car.body === 'pickup' ? 6000 : 6800;
    const idle = e.electric ? 0 : e.diesel ? 750 : (e.cyl || 4) >= 8 ? 700 : 850, forced = e.forced || cfg.induction !== 'stock' && !e.electric, P = st.hp * 745.7;
    const rp = redline * (e.diesel ? 0.82 : forced ? 0.86 : 0.93), tp = P / (rp * Math.PI / 30), peak = Math.max(st.tq, tp * 1.03);
    const curve = e.electric ? null : forced && !e.diesel ? [[0, 0.3], [idle, 0.42], [redline * 0.27, 0.8], [redline * 0.36, 1], [redline * 0.68, 0.98]] : e.diesel ? [[0, 0.35], [idle, 0.5], [redline * 0.34, 0.97], [redline * 0.42, 1], [redline * 0.6, 0.98]] : [[0, 0.4], [idle, 0.56], [redline * 0.35, 0.83], [redline * 0.62, 1], [redline * 0.75, 0.98]];
    if (curve) curve.push([rp, tp / peak], [redline, tp / peak * 0.93], [redline * 1.03, 0]);

    // gears
    const kind = cfg.trans !== 'stock' ? cfg.trans : e.electric ? 'ev' : mod && (sup || forced && st.hp > 280 && !truck) ? 'dct' : year >= 1990 && (truck || LUXURY_MAKES.includes(plain(car.make)) && !/\bm[1-6]\b|rs|gt3|type r/i.test(car.model)) || /rolls|bentley|cadillac/i.test(car.make) ? 'auto' : 'manual';
    const n = e.electric ? 1 : { dct: cfg.trans === 'dct' ? 8 : 7, seq: 6, auto: mod ? 8 : year < 2003 ? 4 : 6, manual: cfg.trans === 'manual' ? 6 : year < 1972 ? 4 : year < 1998 ? 5 : 6 }[kind] || 6;
    const r = s.r.r, vTop = st.top / 3.6, w = v => v / r * 30 / Math.PI;      // wheel rpm at a speed
    const v1 = clamp(44 + st.hp / m * 1000 * 0.075, 42, 92) / 3.6, ratios = [];
    for (let i = 0; i < n; i++) ratios.push(n === 1 ? redline * 0.97 / w(vTop) : i === n - 1 && n >= 6 ? 0 : redline / w(v1 * Math.pow(vTop * redline / rp / v1, Math.pow(i / ((n >= 6 ? n - 2 : n - 1)), 0.92))));
    if (n >= 6) ratios[n - 1] = ratios[n - 2] * 0.8;      // the last gear is for cruising

    // air: whatever stops this much power at the car's top speed
    const eff = drive === 'AWD' ? 0.85 : 0.88, cda = clamp((P * eff / vTop - 0.012 * m * G) / (0.5 * RHO * vTop * vTop), 0.42, truck ? 1.6 : 1.1);
    const tire = cfg.tires, off = tire === 'offroad' ? 1.42 : tire === 'semislick' ? 0.75 : truck ? 1.12 : 1;
    const mu = clamp(385.8 / st.braking / G * 1.03, 0.75, 1.65), race = cfg.suspension === 'coilovers';
    // launch grip: how much better than plain rubber on asphalt this car gets off the line, from its 0-100 time
    const ax = 27.78 / st.zero100 / G, share = drive === 'AWD' ? 1 : drive === 'FWD' ? front - ax * h / L : 1 - front + ax * h / L, traction = clamp(ax * 1.12 / share / mu, 1, 1.75);
    const f = { supercar: 2.2, coupe: 1.7, roadster: 1.7, hatchback: 1.55, sedan: 1.45, wagon: 1.45, suv: 1.35, pickup: 1.4 }[car.body] || 1.5, fn = f * ({ coilovers: 1.35, springs: 1.2, air: 0.95 }[cfg.suspension] || 1) * (year < 1975 ? 0.85 : 1);
    return {
      name: `${car.make} ${car.model}`, year, body: car.body, m, h, front, L, len, W, H, box: s.box, wheels: [s.f, s.f, s.r, s.r].map((q, i) => ({ x: q.x, y: q.y, r: q.r, z: (i % 2 ? -1 : 1) * (q.z0 + q.z1) / 2, front: i < 2 })),
      hp: st.hp, tq: peak, redline, idle, rp, curve, forced, electric: e.electric, diesel: e.diesel, rotary: e.rotary, cyl: e.cyl || (e.electric ? 0 : 4), engineName: e.name, base: P / peak * 30 / Math.PI, P,
      ratios, reverse: n === 1 ? ratios[0] : ratios[0] * 1.05, trans: kind, shiftTime: { manual: 0.32, auto: 0.22, dct: 0.08, seq: 0.06, ev: 0 }[kind], drive, eff, split: rearEngine(car) || sup ? 0.32 : 0.42,
      lock: { stock: st.hp > 300 ? 90 : 25, lsd1: 150, lsd15: 220, lsd2: 300 }[cfg.diff] ?? 240, cda, traction, gain: 1, cla: (sup ? 0.7 : 0) + (st.downforce || 0) * 0.035, mu, off, handling: st.handling, top: vTop, limit: vTop * 1.015, nitro: st.nitrous || 0,
      brake: m * G * mu * 1.25, abs: year >= 1994 || car.kg > 1300 && year > 1988, tc: year >= 1998, fn, zeta: race ? 0.5 : cfg.suspension === 'stock' && year < 1990 ? 0.3 : 0.4, roll: { stock: 0.5, street: 0.8, race: 1.1 }[cfg.swaybars] ?? (cfg.swaybars === 'stock' ? 0.5 : 0.85), lift,
      steer: truck ? 0.6 : 0.62, wheelTurn: sup || year > 2015 && st.handling > 70 ? 13 : 15.5, stats: st
    };
  }

  // two test launches, then small corrections: every car should reach 100 km/h in its own time
  function calibrate(d) {
    const flat = { ground(x, z, y, o) { o.y = 0; o.nx = o.nz = 0; o.ny = 1; o.type = 'asphalt'; } }, aim = d.stats.zero100;
    for (let k = 0; k < 4; k++) {
      const c = new DriveCar(d);
      let t = 0;
      c.input.throttle = 1;
      while (c.speed < 27.78 && t < aim * 2.2) { c.step(1 / 60, flat); t += 1 / 60; }
      const q = t / aim;
      if (Math.abs(q - 1) < 0.04) break;
      d.gain = clamp(d.gain * Math.pow(q, 0.9), 0.8, 1.9);
      d.traction = clamp(d.traction * Math.pow(q, 0.6), 1, 2.1);
    }
    return d;
  }

  return { from, calibrate, SURFACE, G, RHO, clamp, lerp };
})();

class DriveCar {
  constructor(d) {
    this.d = d;
    const G = 9.81, { m, L, front } = d;
    this.cg = [-L / 2 + front * L + (d.wheels[0].x + d.wheels[2].x) / 2, d.h, 0];
    this.I = [m * (d.W * d.W + d.H * d.H) / 12 * 0.75, m * (d.len * d.len + d.W * d.W) / 12 * 0.92, m * (d.len * d.len + d.H * d.H) / 12 * 0.85];
    this.w = d.wheels.map(q => {
      const load = m * G * (q.front ? front : 1 - front) / 2, k = load / G * Math.pow(2 * Math.PI * d.fn * (q.front ? 0.97 : 1.06), 2);
      return { ...q, load, k, c: 2 * d.zeta * Math.sqrt(k * load / G), rest: load / k, comp: load / k, om: 0, a: 0, I: 0.9 + q.r * q.r * 14, sx: 0, sy: 0, Fz: load, slip: 0, surf: 'asphalt', drop: 0, steer: 0, hit: true };
    });
    this.input = { throttle: 0, brake: 0, steer: 0, hand: 0, nitro: 0 };
    this.assist = { abs: true, tc: true, esc: true, steer: true };
    this.auto = true;
    this.wet = 0;
    this.nitro = 1; this.fuel = 0.8; this.temp = 70;
    this.reset(0, 0, 0, 0);
  }

  // the point of the road under the middle of the car; pitch: nose up, roll: right side down
  reset(x, y, z, yaw, pitch = 0, roll = 0) {
    this.v = [0, 0, 0]; this.om = [0, 0, 0];
    const [a, b, c, d, e, g] = [yaw, pitch, roll].flatMap(t => [Math.sin(t / 2), Math.cos(t / 2)]);
    this.q = [b * d * e + a * c * g, a * d * g + b * c * e, b * c * g - a * d * e, b * d * g - a * c * e];
    this.p = [0, 0, 0]; this.axes(); this.p = this.at(0, 0, 0).map((v, i) => [x, y, z][i] - v);
    for (const w of this.w) { w.om = 0; w.comp = w.rest; w.slip = w.sx = w.sy = 0; }
    this.gear = 1; this.rpm = this.d.idle; this.shift = 0; this.boost = 0; this.steer = 0; this.impact = 0; this.acc = [0, 0, 0]; this.time = 0; this.air = 0; this.limiter = 0; this.wasReverse = false;
    this.axes();
  }

  // forward, up and right of the car in the world
  axes() {
    const [x, y, z, w] = this.q;
    this.f = [1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y)];
    this.u = [2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x)];
    this.r = [2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y)];
  }

  // a point given in the car frame, in the world
  at(x, y, z) {
    const { f, u, r, p, cg } = this; x -= cg[0]; y -= cg[1];
    return [p[0] + f[0] * x + u[0] * y + r[0] * z, p[1] + f[1] * x + u[1] * y + r[1] * z, p[2] + f[2] * x + u[2] * y + r[2] * z];
  }
  velAt(P) {
    const { v, om, p } = this, x = P[0] - p[0], y = P[1] - p[1], z = P[2] - p[2];
    return [v[0] + om[1] * z - om[2] * y, v[1] + om[2] * x - om[0] * z, v[2] + om[0] * y - om[1] * x];
  }
  get speed() { return this.v[0] * this.f[0] + this.v[1] * this.f[1] + this.v[2] * this.f[2]; }
  get yaw() { return Math.atan2(-this.f[2], this.f[0]); }

  torque(rpm) {
    const d = this.d;
    if (d.electric) return rpm > d.redline ? 0 : d.tq * Math.min(1, d.base / Math.max(rpm, 1));
    const c = d.curve;
    for (let i = 1; i < c.length; i++) if (rpm <= c[i][0]) { const t = (rpm - c[i - 1][0]) / (c[i][0] - c[i - 1][0]); return d.tq * (c[i - 1][1] + (c[i][1] - c[i - 1][1]) * t); }
    return 0;
  }

  shiftTo(g) {
    const d = this.d;
    if (g === this.gear || g < -1 || g > d.ratios.length || this.shift > 0) return false;
    // no gear that would over-rev the engine, no reverse at speed
    if (g > 0 && g < this.gear && this.wheelRpm() * d.ratios[g - 1] > d.redline * 1.04) return false;
    if (g === -1 && this.speed > 2 || g > 0 && this.speed < -2) return false;
    this.last = this.gear; this.gear = g; this.shift = d.shiftTime; this.sinceShift = 0;
    return true;
  }
  ratio(g = this.gear) { return g > 0 ? this.d.ratios[g - 1] : g < 0 ? -this.d.reverse : 0; }
  driven() { return this.d.drive === 'FWD' ? [0, 1] : this.d.drive === 'RWD' ? [2, 3] : [0, 1, 2, 3]; }
  wheelRpm() { const k = this.driven(); let s = 0; for (const i of k) s += this.w[i].om; return s / k.length * 30 / Math.PI; }

  // automatic: keeps the engine where the throttle needs it
  autoShift() {
    const d = this.d, t = this.input.throttle, n = d.ratios.length;
    if (!this.auto || this.gear < 1 || this.shift > 0 || (this.sinceShift || 0) < 0.45 && t < 0.98) return;
    const v = Math.abs(this.speed), at = g => v / this.w[2].r * 30 / Math.PI * d.ratios[g - 1], low = d.idle + (d.redline - d.idle) * 0.24, up = low + (d.redline * 0.975 - low) * Math.pow(t, 1.3);
    const turn = this.wheelRpm() * d.ratios[this.gear - 1], slip = turn > at(this.gear) * 1.25;
    if (this.gear < n && Math.max(at(this.gear), slip ? 0 : turn) > up && !slip && this.air < 0.1) this.shiftTo(this.gear + 1);
    else if (this.gear > 1) {
      let g = this.gear; const want = lowT => d.idle + (d.redline - d.idle) * (0.1 + 0.5 * lowT * lowT);
      while (g > 1 && at(g) < want(Math.max(t, this.input.brake * 0.5)) && at(g - 1) < d.redline * 0.9) g--;
      if (g < this.gear) this.shiftTo(g);
    }
  }

  /* world: { ground(x, z, y, out), hit(car) }, dt: any frame time */
  step(dt, world) {
    const H = 1 / 240;
    this.time += Math.min(dt, 0.1);
    this.autoShift();
    this.impact *= Math.exp(-dt * 6);
    const v0 = [...this.v];
    let n = 0;
    while (this.time >= H && n < 26) { this.tick(H, world); this.time -= H; n++; }
    if (n) { const k = 1 - Math.exp(-dt * 12); for (let i = 0; i < 3; i++) this.acc[i] += ((this.v[i] - v0[i]) / (n * H) - this.acc[i]) * k; }
    if (this.p.some(v => !isFinite(v))) this.broken = true;
  }

  tick(dt, world) {
    const { d, w, input, I } = this, { clamp, SURFACE } = DriveData, G = 9.81;
    this.axes();
    const { f, u, r } = this, F = [0, -d.m * G, 0], M = [0, 0, 0], vx = this.speed, sp = Math.abs(vx), vr = this.v[0] * r[0] + this.v[1] * r[1] + this.v[2] * r[2];
    const push = (P, a, b, c) => { F[0] += a; F[1] += b; F[2] += c; const x = P[0] - this.p[0], y = P[1] - this.p[1], z = P[2] - this.p[2]; M[0] += y * c - z * b; M[1] += z * a - x * c; M[2] += x * b - y * a; };

    /* steering: full lock when slow; at speed no more than the tires can use, plus what a slide needs */
    const grip = d.mu * (w[0].mu ?? 1), beta = sp > 4 ? Math.atan2(vr, sp) : 0;
    let max = d.steer;
    if (this.assist.steer) max = Math.min(d.steer, Math.atan(d.L * grip * G * 1.05 / Math.max(vx * vx, 1)) + 0.075 + (sp > 6 ? Math.min(0.4, Math.abs(beta) * (Math.sign(beta) === Math.sign(input.steer) ? 1 : 0)) : 0));
    let want = input.steer * max;
    if (this.assist.steer && sp > 8 && vx > 0) want = clamp(want + clamp(beta, -0.5, 0.5) * 0.55, -d.steer, d.steer);   // the front wheels follow a slide on their own, as real steering does
    this.steer += clamp(want - this.steer, -dt * 4.2, dt * 4.2);

    /* engine and gearbox */
    const idx = this.driven(), ratio = this.ratio(), wr = this.wheelRpm() * ratio;
    let thr = input.throttle, T = 0;
    this.sinceShift = (this.sinceShift || 0) + dt;
    if (this.shift > 0) { this.shift = Math.max(0, this.shift - dt); thr *= d.trans === 'dct' || d.trans === 'seq' ? 0.35 : 0; }
    const cut = Math.abs(vx) > d.limit ? 0 : 1, open = ratio === 0;
    if (open || this.shift > 0 && d.trans !== 'dct') {
      const aim = open ? d.idle + (d.redline * 1.0 - d.idle) * thr : Math.max(d.idle, wr);
      this.rpm += (aim - this.rpm) * (1 - Math.exp(-dt * (open ? 5 : 14)));
    } else {
      const launch = d.electric ? 0 : d.idle + (d.redline * (d.forced ? 0.46 : 0.42) - d.idle) * Math.min(1, thr * 1.3);     // the clutch slips until the car catches up
      const aim = Math.max(wr, launch, d.idle);
      this.rpm += (aim - this.rpm) * (1 - Math.exp(-dt * 26));
    }
    if (this.rpm > d.redline && !d.electric) this.limiter = 0.05;
    this.limiter = Math.max(0, this.limiter - dt);
    if (d.forced) this.boost += ((thr > 0.1 ? thr * clamp((this.rpm / d.redline - 0.14) / 0.2, 0, 1) : 0) - this.boost) * (1 - Math.exp(-dt * (thr > this.boost ? 3.4 : 9)));
    let nos = 0;
    if (d.nitro && input.nitro && thr > 0.5 && this.nitro > 0) { this.nitro = Math.max(0, this.nitro - dt / 9); nos = d.nitro * 745.7 / Math.max(this.rpm, 2500) * 30 / Math.PI; }
    this.nos = nos > 0;
    if (!open && !(this.shift > 0 && d.trans !== 'dct' && d.trans !== 'seq')) {
      const drag = d.electric ? (sp > 1.5 ? 0.2 : sp * 0.13) * d.tq * (1 - thr) : (d.tq * 0.09 + 12) * (this.rpm / d.redline + 0.25) * (1 - thr) * (wr > d.idle ? 1 : 0);
      const pull = this.limiter > 0 ? 0 : (this.torque(this.rpm) * (d.forced ? 0.55 + 0.45 * this.boost : 1) + nos) * thr * cut;
      T = (pull * d.eff * (1 + (d.gain - 1) * clamp(1.6 - sp / 27.8, 0, 1)) - drag) * ratio;
    }
    this.load = thr;

    // torque to the wheels, slip-limiting between them
    const n = idx.length, share = i => n === 2 ? 0.5 : (i < 2 ? d.split : 1 - d.split) / 2, mean = idx.reduce((a, i) => a + w[i].om, 0) / n, tq = [0, 0, 0, 0];
    for (const i of idx) tq[i] = T * share(i) + clamp((mean - w[i].om) * d.lock * 0.35, -d.lock * 9, d.lock * 9);

    /* wheels */
    let grounded = 0;
    const g = this.g = this.g || {}, brake = input.brake * d.brake, bias = clamp(d.front + 0.16, 0.55, 0.78);
    this.lockup = this.spinning = 0;
    for (let i = 0; i < 4; i++) {
      const k = w[i], P = this.at(k.x, k.y, k.z);
      world.ground(P[0], P[2], P[1] - k.y * 0.5, g);
      const S = SURFACE[g.type] || SURFACE.asphalt, rough = S.rough + (g.rough || 0);
      k.surf = g.type;
      k.a += k.om * dt;
      // bumps too small for the ground model
      const bump = rough / (1 + sp * 0.045) * (Math.sin(P[0] * 3.1 + P[2] * 1.7) * 0.5 + Math.sin(P[0] * 7.3 - P[2] * 5.9) * 0.35 + Math.sin(P[2] * 11.7 + P[0] * 2.3) * 0.25);
      const gap = (P[1] - g.y - bump) * g.ny, up = Math.max(0.35, u[0] * g.nx + u[1] * g.ny + u[2] * g.nz), comp = k.rest + (k.r - gap - (k.r - k.y)) / up, vel = (comp - k.comp) / dt;
      k.comp = comp;
      k.drop = clamp(comp - k.rest, -0.13, 0.16);
      let Fz = 0;
      if (comp > 0) {
        const over = comp - k.rest - 0.085 - (d.body === 'suv' || d.body === 'pickup' ? 0.05 : 0), mate = w[i ^ 1];
        Fz = k.k * comp + k.c * clamp(vel, -3, 3) * (vel < 0 ? 1.25 : 0.85) + (over > 0 ? over * k.k * (vel < 0 ? 3 : 9) : 0) + (comp - Math.max(0, mate.comp)) * k.k * d.roll;
        Fz = clamp(Fz, 0, k.load * 6);
      }
      k.Fz = Fz; k.hit = Fz > 0;
      if (Fz > 0) { if (!grounded++) this.nrm = [g.nx, g.ny, g.nz]; }
      const steer = k.front ? this.steer : 0, cs = Math.cos(steer), sn = Math.sin(steer);
      k.steer = steer;
      // rolling and sideways directions on the ground
      let a = f[0] * cs + r[0] * sn, b = f[1] * cs + r[1] * sn, c = f[2] * cs + r[2] * sn, t = a * g.nx + b * g.ny + c * g.nz;
      a -= t * g.nx; b -= t * g.ny; c -= t * g.nz; t = 1 / (Math.hypot(a, b, c) || 1); a *= t; b *= t; c *= t;
      const A = b * g.nz - c * g.ny, B = c * g.nx - a * g.nz, C = a * g.ny - b * g.nx, s = A * r[0] + B * r[1] + C * r[2] < 0 ? -1 : 1, X = A * s, Y = B * s, Z = C * s;
      const Q = [P[0] - g.nx * k.r * 0.98, P[1] - g.ny * k.r * 0.98, P[2] - g.nz * k.r * 0.98], V = this.velAt(Q), vl = V[0] * a + V[1] * b + V[2] * c, vs = V[0] * X + V[1] * Y + V[2] * Z;

      const loose = S.loose ? 1 : 0, wet = loose ? 1 - this.wet * 0.12 : 1 - this.wet * 0.26, mu = k.mu = S.mu * wet * (g.mu ?? 1) * (loose ? d.off : d.off > 1.3 ? 0.9 : 1);
      const m0 = d.mu * mu * (1 - 0.07 * clamp(Fz / k.load - 1, -1, 2)) * (k.front ? 1 : 1.05), px = loose ? 0.2 : 0.105, py = loose ? 0.24 : 0.135, soft = Math.max(Math.abs(vl), 2.6);
      const sy = clamp(-vs / soft / py, -30, 30), peak = m0 * Fz;
      const curve = q => q < 1 ? q * (1.6 - 0.6 * q * q) : loose ? 0.98 : 1 - 0.17 * (1 - Math.exp(-(q - 1) * 0.55));
      const trac = thr > 0 && !loose ? 1 + (d.traction - 1) * Math.max(0, 1 - Math.abs(sy) * 1.4) * (1 - this.wet * 0.6) : 1;
      const force = om => { const sx = (om * k.r - vl) / soft / px, q = Math.hypot(sx, sy) || 1e-6, c = curve(q) * peak / q; return [sx * c * (sx * ratio > 0 ? trac : 1), sy * c, q, sx]; };

      // wheel speed, solved a little ahead so that stiff tires stay stable
      let Tb = brake * (k.front ? bias : 1 - bias) / 2 * k.r;
      if (!k.front && input.hand) Tb = Math.max(Tb, peak * k.r * 1.5 + 600);
      const now = force(k.om), h = 0.05 + Math.abs(k.om) * 1e-3, next = force(k.om + h), slope = Math.max(0, (next[0] - now[0]) / h) * k.r;
      if (input.brake && d.abs && this.assist.abs && !(input.hand && !k.front) && sp > 2.5 && now[3] < -1.05) Tb *= 0.25;
      let td = tq[i];
      // traction control: no more torque than the tire can put down (older cars get a looser hand)
      if (this.assist.tc && Math.abs(vl) < 60) { const cap = Math.sqrt(Math.max(0.05, 1 - Math.min(0.95, sy * sy * 0.8))) * peak * k.r * trac * (d.tc ? 0.98 : 1.06); if (now[3] * Math.sign(td) > (d.tc ? 0.75 : 1)) td = clamp(td, -cap, cap); }
      const inert = k.I + (idx.includes(i) && !open ? 0.12 * Math.min(ratio * ratio, 120) / n : 0);
      let om = k.om + dt * (td - now[0] * k.r) / inert / (1 + dt * slope / inert);
      const stop = dt * Tb / inert / (1 + dt * slope / inert);
      om = Math.abs(om) <= stop ? 0 : om - Math.sign(om) * stop;
      k.om = clamp(om, -400, 400);
      const [fx, fy, q, sx] = force(k.om), roll = S.roll * Fz * clamp(vl, -1, 1);
      k.fx = fx; k.fy = fy; k.slip = q; k.sx = sx; k.sy = sy; k.skid = Fz > 0 ? clamp((q - 1) * 0.8, 0, 1) * clamp(Math.hypot(vl - k.om * k.r, vs) / 4, 0, 1) : 0;
      const fl = fx - roll;
      if (Fz > 0) {
        // forces act a bit above the road (suspension geometry), which keeps body roll realistic
        push([Q[0] + u[0] * d.h * 0.32, Q[1] + u[1] * d.h * 0.32, Q[2] + u[2] * d.h * 0.32], fl * a + fy * X, fl * b + fy * Y, fl * c + fy * Z);
        push(P, g.nx * Fz, g.ny * Fz, g.nz * Fz);
      }
      k.P = Q;
    }
    this.air = grounded ? 0 : this.air + dt;
    this.grounded = grounded;

    /* air */
    const V2 = Math.hypot(...this.v), dr = 0.5 * 1.2 * d.cda * V2;
    F[0] -= dr * this.v[0]; F[1] -= dr * this.v[1]; F[2] -= dr * this.v[2];
    const down = 0.5 * 1.2 * d.cla * vx * vx;
    F[0] -= u[0] * down; F[1] -= u[1] * down; F[2] -= u[2] * down;

    // stability control: brakes away yaw that the driver did not ask for; older cars get a looser version and can slide
    const yawRate = this.om[0] * u[0] + this.om[1] * u[1] + this.om[2] * u[2];
    if (this.assist.esc && sp > 7 && grounded > 2 && !input.hand) {
      const aim = clamp(-vx * Math.tan(this.steer) / d.L, -grip * G / sp, grip * G / sp), miss = yawRate - aim, old = d.year < 1998, free = old ? 0.16 : 0.1, side = Math.abs(beta) > (old ? 0.16 : 0.1) && beta * yawRate > 0;
      if (Math.abs(miss) > free && Math.abs(yawRate) > Math.abs(aim) || side) { const t = -((miss - Math.sign(miss) * Math.min(free, Math.abs(miss))) * (old ? 2.6 : 3.4) + (side ? beta * 9 : 0)) * I[1]; M[0] += u[0] * t; M[1] += u[1] * t; M[2] += u[2] * t; }
    }

    // anti-roll help: takes the swing out of a car that is about to tip over; without it bumps beside the road flip cars that would only lean
    if (grounded && u[1] > 0.1) {
      const N = this.nrm, lean = r[0] * N[0] + r[1] * N[1] + r[2] * N[2], over = lean - clamp(lean, -0.24, 0.24), rate = this.om[0] * f[0] + this.om[1] * f[1] + this.om[2] * f[2];
      if (over) { const t = (over * 55 - rate * 6) * I[0]; for (let i = 0; i < 3; i++) M[i] += f[i] * t; }
    }

    /* the body itself touching the ground */
    const b = d.box;
    for (const [x, y, z] of this.corners || (this.corners = [b.x0, b.x1].flatMap(x => [0.16, b.h * 0.95].flatMap(y => [-1, 1].map(s => [y > 0.5 ? x * 0.45 : x, y + d.lift, s * b.w * (y > 0.5 ? 0.72 : 0.95)]))))) {
      const P = this.at(x, y, z);
      world.ground(P[0], P[2], P[1] + 0.3, g);
      const deep = g.y - P[1];
      if (deep > 0 && deep < 1.5) {
        const V = this.velAt(P), N = Math.max(0, deep * d.m * 160 - V[1] * d.m * 7), t = Math.hypot(V[0], V[2]) || 1, fr = Math.min(0.5 * N, t * d.m * 6);
        push(P, -V[0] / t * fr, N, -V[2] / t * fr);
        if (V[1] < -1.5) this.impact = Math.max(this.impact, clamp(-V[1] / 8, 0, 1));
        this.scrape = clamp(t / 12, 0, 1);
      }
    }

    /* motion */
    for (let i = 0; i < 3; i++) this.v[i] += F[i] / d.m * dt;
    const to = (V, i) => { const A = [f, u, r][i]; return V[0] * A[0] + V[1] * A[1] + V[2] * A[2]; };
    const lo = [0, 1, 2].map(i => to(this.om, i)), lm = [0, 1, 2].map(i => to(M, i)), gy = [(I[1] - I[2]) * lo[1] * lo[2], (I[2] - I[0]) * lo[2] * lo[0], (I[0] - I[1]) * lo[0] * lo[1]];
    for (let i = 0; i < 3; i++) lo[i] = clamp((lo[i] + (lm[i] + gy[i]) / I[i] * dt) * (1 - (grounded ? 0.12 : 0.9) * dt), -9, 9);
    for (let i = 0; i < 3; i++) this.om[i] = f[i] * lo[0] + u[i] * lo[1] + r[i] * lo[2];
    for (let i = 0; i < 3; i++) this.p[i] += this.v[i] * dt;
    const [ox, oy, oz] = this.om, [qx, qy, qz, qw] = this.q, e = dt / 2;
    const q = [qx + e * (ox * qw + oy * qz - oz * qy), qy + e * (oy * qw + oz * qx - ox * qz), qz + e * (oz * qw + ox * qy - oy * qx), qw - e * (ox * qx + oy * qy + oz * qz)], l = 1 / Math.hypot(...q);
    this.q = q.map(v => v * l);
    // parked: no creeping
    if (sp < 0.25 && (input.brake > 0.05 || input.hand) && Math.hypot(...this.v) < 0.3 && grounded > 2) { this.v[0] *= 0.9; this.v[2] *= 0.9; }

    if (world.hit) world.hit(this);
    this.temp += ((70 + 24 * thr + 8 * this.rpm / d.redline) - this.temp) * dt * 0.02;
    this.fuel = Math.max(0.05, this.fuel - thr * dt * d.hp * 4e-9);
  }

  // push out of an obstacle: P contact point, n = direction out of it, deep = how far inside, vo = its own speed
  bounce(P, nx, nz, deep, vo, soft) {
    this.p[0] += nx * deep; this.p[2] += nz * deep;
    const V = this.velAt(P), vx = V[0] - (vo ? vo[0] : 0), vz = V[2] - (vo ? vo[1] : 0), vn = vx * nx + vz * nz;
    if (vn >= 0) return 0;
    const x = P[0] - this.p[0], z = P[2] - this.p[2], I = this.I[1], hit = (ix, iz) => { this.v[0] += ix / this.d.m; this.v[2] += iz / this.d.m; this.om[1] += (z * ix - x * iz) / I; };
    const c = z * nx - x * nz, j = -(1 + (soft ? 0.05 : 0.18)) * vn / (1 / this.d.m + c * c / I);
    hit(nx * j, nz * j);
    const tx = -nz, tz = nx, vt = vx * tx + vz * tz, ct = z * tx - x * tz, jt = DriveData.clamp(-vt / (1 / this.d.m + ct * ct / I), -j * 0.3, j * 0.3);
    hit(tx * jt, tz * jt);
    this.impact = Math.max(this.impact, DriveData.clamp(-vn / 12, 0, 1));
    return -vn;
  }
}
