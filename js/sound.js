/* ============================================================
   ENGINE SOUND - synthesized with the Web Audio API (no files)
   ============================================================ */

const EngineSound = (() => {
  let ctx = null;
  let noise = null;

  function getCtx() {
    if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    if (!noise) {
      noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    return ctx;
  }

  function burst(c, out, at, dur, freq, gain) {
    const src = c.createBufferSource();
    src.buffer = noise;
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = freq;
    const g = c.createGain();
    g.gain.setValueAtTime(gain, at);
    g.gain.exponentialRampToValueAtTime(0.001, at + dur);
    src.connect(bp).connect(g).connect(out);
    src.start(at);
    src.stop(at + dur + 0.05);
  }

  // profile: { electric, rotary, diesel, cyl, forced, exhaust }
  function rev(p) {
    const c = getCtx();
    const t0 = c.currentTime + 0.02, peakAt = t0 + 0.75, end = t0 + 2.2;
    const master = c.createGain();
    master.connect(c.destination);
    const vol = p.exhaust === 'straight' ? 0.5 : p.exhaust === 'stock' ? 0.28 : 0.38;
    master.gain.setValueAtTime(0.0001, t0);
    master.gain.exponentialRampToValueAtTime(vol, t0 + 0.08);
    master.gain.setValueAtTime(vol, peakAt + 0.2);
    master.gain.exponentialRampToValueAtTime(0.0001, end);

    if (p.electric) {
      for (const [type, mult, g] of [['sine', 1, 0.5], ['triangle', 2.01, 0.15]]) {
        const o = c.createOscillator(), gn = c.createGain();
        o.type = type;
        o.frequency.setValueAtTime(140 * mult, t0);
        o.frequency.exponentialRampToValueAtTime(1500 * mult, peakAt);
        o.frequency.exponentialRampToValueAtTime(140 * mult, end);
        gn.gain.value = g;
        o.connect(gn).connect(master);
        o.start(t0);
        o.stop(end);
      }
      return 2200;
    }

    const cyl = p.rotary ? 4 : Math.max(2, p.cyl || 4);
    const redline = p.rotary ? 9000 : p.diesel ? 4500 : cyl >= 10 ? 8500 : 7000;
    const fire = rpm => rpm / 60 * cyl / 2;
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = p.exhaust === 'straight' ? 2600 : p.exhaust === 'stock' ? 1100 : 1700;
    lp.Q.value = 2;
    lp.connect(master);

    for (const [type, mult, g] of [['sawtooth', 1, 0.55], ['square', 0.5, 0.35], ['sawtooth', 1.005, 0.25]]) {
      const o = c.createOscillator(), gn = c.createGain();
      o.type = type;
      o.frequency.setValueAtTime(fire(900) * mult, t0);
      o.frequency.exponentialRampToValueAtTime(fire(redline) * mult, peakAt);
      o.frequency.setValueAtTime(fire(redline) * mult, peakAt + 0.15);
      o.frequency.exponentialRampToValueAtTime(fire(900) * mult, end);
      gn.gain.value = g;
      o.connect(gn).connect(lp);
      o.start(t0);
      o.stop(end);
    }

    if (p.forced) {
      const w = c.createOscillator(), wg = c.createGain();
      w.type = 'sine';
      w.frequency.setValueAtTime(2200, t0);
      w.frequency.exponentialRampToValueAtTime(7000, peakAt);
      wg.gain.setValueAtTime(0.0001, t0);
      wg.gain.exponentialRampToValueAtTime(0.04, peakAt);
      wg.gain.exponentialRampToValueAtTime(0.0001, peakAt + 0.3);
      w.connect(wg).connect(master);
      w.start(t0);
      w.stop(end);
      burst(c, master, peakAt + 0.2, 0.35, 3500, 0.25); // blow-off valve
    }
    if (p.exhaust === 'straight' || p.exhaust === 'valved') {
      for (let i = 0; i < 5; i++) burst(c, master, peakAt + 0.35 + i * 0.13 + Math.random() * 0.05, 0.06, 600, 0.9); // pops
    }
    return 2200;
  }

  return { rev };
})();
