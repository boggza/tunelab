/* ============================================================
   DRIVE / AUDIO: everything you hear
     engine   two layers, both locked to the revs. Firings: the tone
              of a generated recording (samples.js), repeated in the
              firing rhythm of that engine at several speeds.
              Recording: the steady loop itself, tuned to the engine
              order closest to its own pitch. Without a recording the
              tone is computed
     profile  cylinders, layout, fuel, turbo or supercharger, exhaust
              option and size of the engine decide the sound
     rest     tires, road, wind, rain, shifts, blow-off, horn, hits,
              birds or town in the background
   ============================================================ */

const DriveAudio = (() => {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // when the cylinders fire, in parts of one cycle (two turns); uneven rhythms give V8 and flat-four their beat
  function rhythm(d, name) {
    const n = d.rotary ? 6 : clamp(d.cyl || 4, 1, 16), even = Array.from({ length: n }, (_, i) => i / n), jitter = l => l.map((t, i) => t + [0, 0.16, -0.08, 0.05][i % 4] / n);
    if (/flat-?4|boxer|h4/i.test(name)) return { at: [0, 0.2, 0.5, 0.7], amp: [1, 0.72, 1, 0.72] };
    if (n === 8 && !/flat-?plane/i.test(name) && !/ferrari|lotus|mclaren/i.test(d.name)) return { at: [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875], amp: [1, 0.62, 0.95, 0.9, 0.55, 1, 0.62, 0.9] };      // cross-plane burble
    if (n === 10 || /v10/i.test(name)) return { at: even.map((t, i) => t + (i % 2 ? 0.022 : 0)), amp: even.map((_, i) => i % 2 ? 0.86 : 1) };
    if (n === 6 && /v6/i.test(name)) return { at: jitter(even), amp: [1, 0.78, 0.94, 0.8, 1, 0.84] };
    if (n <= 3) return { at: even, amp: even.map((_, i) => 1 - i * 0.12) };
    return { at: even, amp: even.map((_, i) => 1 - (i * 7 % 5) * 0.035) };
  }

  // which recording fits; the first one that exists is used
  function voice(d, name, blower, liters) {
    const n = d.cyl || 4, flat = /flat|boxer/i.test(name), t = d.forced;
    if (d.electric) return ['ev'];
    if (d.diesel) return ['diesel', 'v6'];
    if (d.rotary) return ['rotary'];
    if (n <= 2) return ['i2'];
    if (n === 3) return ['i3'];
    if (n === 4) return flat ? ['b4', 'i4t'] : [t ? 'i4t' : 'i4'];
    if (n === 5) return ['i5t'];
    if (n === 6) return flat ? ['b6', 'i6'] : /v6|vr6/i.test(name) ? [t ? 'v6t' : 'v6'] : [t ? 'i6t' : 'i6'];
    if (n === 8) return blower ? ['v8sc'] : /ferrari|lotus|mclaren/i.test(d.name) || /flat-?plane/i.test(name) ? ['v8f'] : t ? ['v8t', 'v8bb'] : [liters >= 6.5 ? 'v8bb' : 'v8'];
    return n === 10 ? ['v10', 'v8f'] : n === 12 ? ['v12', t ? 'i6t' : 'i6'] : ['w16', 'v6t'];
  }
  const cache = {};
  function recording(keys) {
    const k = typeof DriveSamples === 'object' && keys.find(q => DriveSamples[q]); if (!k) return null;
    return cache[k] = cache[k] || (() => {
      const [hz, a, b] = DriveSamples[k], bin = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)), mu = new Int8Array(bin(a).buffer), ir = Float32Array.from(new Int16Array(bin(b).buffer), v => v / 32767);
      const wave = Float32Array.from(mu, v => Math.sign(v) * (Math.pow(256, Math.abs(v) / 127) - 1) / 255); let e = 0; for (const v of wave) e += v * v; e = 0.24 / Math.sqrt(e / wave.length); for (let i = 0; i < wave.length; i++) wave[i] *= e;
      return { key: k, hz, wave, ir };
    })();
  }

  function profile(d, cfg) {
    const name = d.engineName || '', liters = parseFloat((name.match(/(\d+\.\d)\s*L/i) || [])[1]) || (d.cyl || 4) * 0.5, ex = cfg.exhaust;
    const blower = /supercharg/i.test(name) || /super|^sc$/.test(cfg.induction || '');
    return {
      d, rec: recording(voice(d, name, blower, liters)), rhythm: rhythm(d, name), liters, pipe: clamp(235 - liters * 21 + (d.cyl >= 10 ? 90 : 0) + (d.rotary ? 60 : 0), 85, 330), rasp: { stock: 0.35, sport: 0.55, valved: 0.72, titanium: 0.8, straight: 1 }[ex] ?? 0.6, loud: { stock: 0.62, straight: 1.1 }[ex] ?? 0.85,
      turbo: d.forced && !/supercharg/i.test(name) || cfg.induction && /turbo|twin/.test(cfg.induction), blower, pops: d.electric || d.diesel ? 0 : { straight: 1, valved: 0.75, sport: 0.4, titanium: 0.6 }[ex] ?? (d.hp > 420 ? 0.35 : 0.05)
    };
  }

  // one loop: whole engine cycles at a given speed
  function loop(ctx, p, rpm) {
    const sr = ctx.sampleRate, cyc = 120 / rpm, k = Math.max(2, Math.round(0.55 / cyc)), n = Math.round(cyc * k * sr), out = new Float32Array(n), { at, amp } = p.rhythm, d = p.d, r = Surface3D.random(rpm | 0), hi = rpm / d.redline, ir = p.rec && p.rec.ir;
    const f1 = p.pipe, f2 = p.pipe * (2.65 + hi * 0.5), f3 = p.pipe * 5.9, D1 = 34 + hi * 26, D2 = 85 + (1 - p.rasp) * 90, noise = d.diesel ? 0.5 : 0.1 + p.rasp * 0.2;
    for (let c = 0; c < k; c++) at.forEach((t, i) => {
      const a = amp[i] * (0.93 + r() * 0.14), s = Math.floor((c + t) * cyc * sr), len = Math.min(n, Math.floor(sr * 0.085)); let lp = 0;
      for (let q = 0; q < len; q++) {
        const u = q / sr, att = Math.min(1, u * 1600), w = r() * 2 - 1; lp += (w - lp) * 0.35;
        if (ir) {      // the recorded tone, with some of the computed thump and crackle around it
          const x = u * 22050, j = x | 0, w2 = j + 1 < ir.length ? ir[j] + (ir[j + 1] - ir[j]) * (x - j) : 0;
          out[(s + q) % n] += (w2 * 1.3 + Math.sin(6.2832 * f1 * u) * Math.exp(-u * D1) * att * 0.3 + lp * Math.exp(-u * (d.diesel ? 260 : 130)) * noise * att + (d.diesel ? Math.sin(6.2832 * 2100 * u) * Math.exp(-u * 420) * 0.35 : 0)) * a;
          continue;
        }
        const v = Math.sin(6.2832 * f1 * u) * Math.exp(-u * D1) + Math.sin(6.2832 * f2 * u + 0.6) * Math.exp(-u * D2) * (0.3 + p.rasp * 0.45) + Math.sin(6.2832 * f3 * u) * Math.exp(-u * 210) * p.rasp * 0.3 + lp * Math.exp(-u * (d.diesel ? 260 : 130)) * noise * 1.5 + (d.diesel ? Math.sin(6.2832 * 2100 * u) * Math.exp(-u * 420) * 0.35 : 0);
        out[(s + q) % n] += v * att * a;
      }
    });
    let m = 0; for (const v of out) m = Math.max(m, Math.abs(v)); for (let i = 0; i < n; i++) { const v = out[i] / m * 1.25; out[i] = Math.tanh(v) * 0.8; }
    const b = ctx.createBuffer(1, n, sr); b.copyToChannel(out, 0); return b;
  }

  function create(d, cfg, world) {
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return null;
    const ctx = new C(), t0 = () => ctx.currentTime, p = profile(d, cfg), master = ctx.createGain(), comp = ctx.createDynamicsCompressor(), body = ctx.createBiquadFilter(), eng = ctx.createGain(), tone = ctx.createBiquadFilter();
    master.gain.value = 0; body.type = 'lowpass'; body.frequency.value = 18000; tone.type = 'lowpass'; tone.Q.value = 0.8;
    eng.connect(tone).connect(body).connect(master); master.connect(comp).connect(ctx.destination);
    const G = (v = 0, to = body) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; }, set = (a, v, k = 0.04) => a.setTargetAtTime(v, t0(), k);
    const osc = (type, f, to) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.connect(to); o.start(); return o; };
    const nb = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate); { const a = nb.getChannelData(0); let b = 0; for (let i = 0; i < a.length; i++) { const w = Math.random() * 2 - 1; b = (b + 0.03 * w) / 1.03; a[i] = w * 0.55 + b * 5; } const f = 4000; for (let i = 0; i < f; i++) a[i] = a[i] * i / f + a[a.length - f + i] * (1 - i / f); }
    const hiss = (type, f, q, to) => { const s = ctx.createBufferSource(); s.buffer = nb; s.loop = true; s.loopEnd = nb.duration - 0.1; const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const g = G(0, to); s.connect(b).connect(g); s.start(0, Math.random() * 2); return { g: g.gain, f: b.frequency, r: s.playbackRate }; };

    /* engine */
    let play;
    if (d.electric) {
      const parts = [[1, 'sine', 0.2], [2.02, 'triangle', 0.11], [5.33, 'sine', 0.05], [8, 'sine', 0.028]].map(([m, t, g]) => { const q = G(0, eng); return { m, g, q, o: osc(t, 60, q) }; }), inv = G(0, eng), io = osc('sawtooth', 900, inv), R = p.rec; inv.gain.value = 0; let rs, rg;
      // the recorded whine rises with the speed of the motor
      if (R) { const b = ctx.createBuffer(1, R.wave.length, 22050), s = ctx.createBufferSource(), g = G(0, eng); b.copyToChannel(R.wave, 0); s.buffer = b; s.loop = true; s.connect(g); s.start(); rs = s.playbackRate; rg = g.gain; }
      play = (rpm, load, v) => { const f = 40 + rpm / 60 * 4.4; if (R) { set(rs, 0.45 + 1.75 * rpm / d.redline, 0.03); set(rg, 0.7 * (0.1 + 0.9 * Math.abs(load)) * clamp(v / 9, 0, 1), 0.04); } for (const q of parts) { set(q.o.frequency, f * q.m, 0.03); set(q.q.gain, q.g * (R ? 0.55 : 1) * (0.12 + 0.9 * Math.abs(load)) * clamp(v / 9, 0.05, 1)); } set(io.frequency, 1500 + load * 500 + v * 6); set(inv.gain, 0.012 * load); };
    } else {
      const pts = [d.idle * 1.05, d.idle + (d.redline - d.idle) * 0.24, d.idle + (d.redline - d.idle) * 0.55, d.redline * 0.95], L = pts.map(r => { const s = ctx.createBufferSource(); s.buffer = loop(ctx, p, r); s.loop = true; const g = G(0, eng); s.connect(g); s.start(); return { r, s, g: g.gain }; }), R = p.rec;
      if (R) {      // the recording: each speed uses the engine order that needs the least re-tuning
        const b = ctx.createBuffer(1, R.wave.length, 22050), n = d.rotary ? 6 : d.cyl || 4, orders = [n * 2, n, n / 2, n / 4].filter(m => m >= 1 && m % 1 === 0); b.copyToChannel(R.wave, 0);
        for (const l of L) { const off = m => Math.abs(Math.log2(m * l.r / 120 / R.hz) - 0.35), m = orders.reduce((x, y) => off(y) < off(x) ? y : x), s = ctx.createBufferSource(), g = G(0, eng); s.buffer = b; s.loop = true; s.connect(g); s.start(0, Math.random()); l.rec = { s, g: g.gain, k: m / 120 / R.hz, w: Math.min(1, m * l.r / 60 / R.hz) };      // w: quieter where it is slowed down a lot
        }
      }
      play = (rpm, load) => {
        let i = 0; while (i < L.length - 2 && rpm > L[i + 1].r) i++; const t = clamp((rpm - L[i].r) / (L[i + 1].r - L[i].r), 0, 1), v = (0.3 + 0.62 * load) * (0.62 + 0.38 * rpm / d.redline) * p.loud;
        L.forEach((l, k) => { const g = k === i ? Math.cos(t * Math.PI / 2) * v : k === i + 1 ? Math.sin(t * Math.PI / 2) * v : 0; set(l.s.playbackRate, clamp(rpm / l.r, 0.25, 4), 0.02); set(l.g, g * (l.rec ? 1.25 - 0.5 * load : 1), 0.03); if (l.rec) { set(l.rec.s.playbackRate, clamp(rpm * l.rec.k, 0.2, 4), 0.02); set(l.rec.g, g * l.rec.w * (0.45 + 0.5 * load), 0.03); } });
      };
    }
    const intake = hiss('bandpass', 400, 1.2, eng), turbo = G(0, body), tw = osc('sine', 3000, turbo), sc = G(0, body), so = osc('sawtooth', 900, sc), gearW = G(0, body), go = osc('triangle', 300, gearW);
    /* the rest */
    const squeal = G(0, body), sq = [osc('sawtooth', 780, squeal), osc('triangle', 1130, squeal)], sqN = hiss('bandpass', 1500, 2.5, body), loose = hiss('bandpass', 900, 0.6, body), road = hiss('lowpass', 260, 0.4, body), wind = hiss('bandpass', 620, 0.5, body), rain = hiss('highpass', 2600, 0.3, body), roof = hiss('bandpass', 1100, 0.8, body), brk = hiss('bandpass', 3400, 7, body), amb = hiss('lowpass', world.kind === 'land' ? 500 : 190, 0.3, master), horn = G(0, body);
    osc('sawtooth', d.year < 1970 ? 330 : d.m > 2200 ? 290 : 415, horn); osc('sawtooth', d.year < 1970 ? 392 : d.m > 2200 ? 350 : 520, horn);

    const burst = (dur, f, q, g, type = 'bandpass', f2, to = body) => { const s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), a = ctx.createGain(), t = t0(); s.buffer = nb; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t); if (f2) b.frequency.exponentialRampToValueAtTime(f2, t + dur); a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(0.0008, t + dur); s.connect(b).connect(a).connect(to); s.start(t, Math.random() * 2, dur + 0.05); };
    const beep = (f, dur, g = 0.16, type = 'sine', to = master) => { const o = ctx.createOscillator(), a = ctx.createGain(), t = t0(); o.type = type; o.frequency.value = f; a.gain.setValueAtTime(g, t); a.gain.setValueAtTime(g, t + dur * 0.8); a.gain.exponentialRampToValueAtTime(0.0008, t + dur); o.connect(a).connect(to); o.start(t); o.stop(t + dur + 0.02); };

    let gear = 1, boost = 0, lastThr = 0, vol = 0.8, hit = 0, chirp = 2, popAt = 0, scr = 0;
    return {
      ctx, beep,
      volume: v => { vol = v; }, horn: on => set(horn.gain, on ? 0.13 : 0, 0.01), tick: on => burst(0.02, on ? 2600 : 1900, 6, 0.35),
      silence: () => set(master.gain, 0, 0.05), close: () => ctx.close(),
      // c: the car; o: { inside, wet, rain, covered, nature }
      update(c, dt, o) {
        if (ctx.state === 'suspended') ctx.resume();
        const v = Math.abs(c.speed), load = c.load || 0, r = c.rpm / d.redline;
        set(master.gain, vol, 0.1); set(body.frequency, o.inside ? 1700 : 18000, 0.08); set(eng.gain, (o.inside ? 1.25 : 1) * (c.limiter > 0 ? 0.35 : c.shift > 0 ? 0.6 : 1), 0.012);
        set(tone.frequency, d.electric ? 9000 : 420 + (0.25 + p.rasp) * (900 + 5200 * r) * (0.35 + 0.65 * load));
        play(Math.max(c.rpm, d.idle * 0.9), load, v);
        set(intake.g, d.electric ? 0 : 0.05 * load * (0.3 + r)); set(intake.f, 260 + r * 900);
        if (p.turbo) { set(turbo.gain, 0.02 * c.boost * c.boost); set(tw.frequency, 1700 + 6200 * c.boost * (0.4 + 0.6 * r)); if (boost > 0.45 && load < 0.15 && lastThr > 0.5) burst(0.38, 3800, 0.9, 0.3 * boost, 'bandpass', 1300); }
        if (p.blower) { set(sc.gain, 0.022 * load * r); set(so.frequency, 300 + r * 1900); }
        set(gearW.gain, (d.trans === 'seq' ? 0.05 : c.gear < 0 ? 0.045 : 0.004) * clamp(v / 8, 0, 1)); set(go.frequency, 120 + Math.abs(c.wheelRpm()) * (c.gear < 0 ? 0.9 : 0.5));
        if (p.pops && lastThr > 0.6 && load < 0.1 && r > 0.55) popAt = 0.7; if (popAt > 0) { popAt -= dt; if (Math.random() < dt * 16 * p.pops) burst(0.05 + Math.random() * 0.04, 260 + Math.random() * 420, 1.2, 0.75 * p.pops); }
        boost = c.boost; lastThr = lastThr * (1 - dt * 12) + load * dt * 12;
        if (c.gear !== gear) { if (!d.electric) { burst(0.05, d.trans === 'seq' ? 1500 : 480, 1.5, d.trans === 'seq' ? 0.5 : 0.22); if (d.trans === 'dct' && load > 0.6) burst(0.09, 190, 1, 0.7); } gear = c.gear; }
        // tires and road
        let sk = 0, lo = 0, rough = 0; for (const w of c.w) { const S = DriveData.SURFACE[w.surf] || DriveData.SURFACE.asphalt, k = w.hit ? w.skid || 0 : 0; if (S.loose) lo = Math.max(lo, k); else sk = Math.max(sk, k); rough += w.hit ? (S.loose ? 1 : w.surf === 'cobble' ? 0.8 : w.surf === 'kerb' ? 1.6 : 0.22) / 4 : 0; }
        const dry = 1 - o.wet * 0.75; set(squeal.gain, 0.035 * sk * dry); sq[0].frequency.value = 640 + sk * 190 + Math.random() * 40; sq[1].frequency.value = 980 + sk * 260 + Math.random() * 60; set(sqN.g, 0.2 * sk); set(loose.g, 0.5 * lo + 0.3 * clamp(v / 25, 0, 1) * clamp(rough - 0.3, 0, 1)); set(loose.f, 500 + v * 18);
        set(road.g, clamp(v / 45, 0, 1.2) * (0.2 + 0.32 * rough) * (o.inside ? 1.5 : 0.7)); set(road.f, 120 + v * 7); set(wind.g, Math.pow(clamp(v / 75, 0, 1.3), 2) * 0.5); set(wind.f, 380 + v * 13);
        set(rain.g, o.covered ? 0 : o.rain * 0.05 + o.wet * clamp(v / 40, 0, 1) * 0.12); set(roof.g, o.rain && o.inside && !o.covered ? 0.2 : 0);
        set(brk.g, c.input.brake > 0.2 && v > 0.6 && v < 5 ? 0.05 * c.input.brake : 0); set(amb.g, world.kind === 'land' ? 0.016 : 0.055, 0.5);
        if (c.impact > 0.12 && c.impact > hit + 0.1) { burst(0.32, 150, 0.7, 1.6 * c.impact, 'lowpass', 60); burst(0.18, 1900, 1.5, 0.45 * c.impact); } hit = c.impact;
        scr = c.scrape || 0; if (scr > 0.1 && Math.random() < dt * 30) burst(0.06, 2300, 3, 0.12 * scr); c.scrape = scr * 0.9;
        if (o.nature && (chirp -= dt) < 0) { chirp = 1.5 + Math.random() * 5; const f = 2600 + Math.random() * 1800, n = 2 + Math.random() * 4 | 0; for (let i = 0; i < n; i++) setTimeout(() => { if (ctx.state === 'running') beep(f * (1 + (i % 2) * 0.13), 0.06, 0.012 * vol); }, i * 95); }
      }
    };
  }

  // the configurator's rev button: the same engine, standing still
  function rev(car, cfg) {
    const w = x => ({ x, y: 0.32, r: 0.32, z0: 0.6, z1: 0.85 }), d = DriveData.from(car, cfg, { f: w(1.3), r: w(-1.3), box: { x0: -2.2, x1: 2.1, h: 1.4, w: 0.92 } });      // the sound does not depend on the body
    const a = create(d, cfg, { kind: 'land' }); if (!a) return 0;
    const c = { speed: 0, load: 0, rpm: d.idle, limiter: 0, shift: 0, boost: 0, gear: 1, w: [], input: { brake: 0 }, impact: 0, scrape: 0, wheelRpm: () => 0 }, top = d.redline * 0.93, begin = performance.now(); let last = begin;
    const step = () => {
      const now = performance.now(), t = (now - begin) / 1000, dt = Math.min(0.1, (now - last) / 1000); last = now; if (t > 2.6) { clearInterval(run); a.close(); return; }
      const on = t < 0.95; c.load = on ? 1 : 0; c.rpm = on ? d.idle + (top - d.idle) * Math.pow(Math.min(1, t / 0.75), 1.4) : d.idle + (top - d.idle) * Math.exp(-(t - 0.95) * 2.6); c.boost = on ? Math.min(1, t * 1.5) : c.boost * Math.exp(-dt * 9); c.speed = d.electric ? c.rpm / d.redline * 30 : 0;
      a.volume(t > 2.1 ? 0 : 0.75); a.update(c, dt, { inside: false, wet: 0, rain: 0, covered: false, nature: false });
    }, run = setInterval(step, 16); step();
    return 2200;
  }

  return { create, profile, rhythm, voice, rev };
})();
