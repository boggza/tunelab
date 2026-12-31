/* ============================================================
   DRIVE: one session: the car from the configurator, one map, one
   mode. Every module below gets the same session object, none of
   them knows about a certain car or map
     Drive.start(host, { car, cfg, mapId, mode, ... , opts, tell, on })
   ============================================================ */

const Drive = (() => {
  const { clamp, lerp } = DriveData;
  const MODES = [['Comfort', { curve: 1.5, tc: true, esc: true }], ['Sport', { curve: 1.05, tc: true, esc: true }], ['Track', { curve: 1, tc: false, esc: false }]];
  let now = null;

  /* q: { car, cfg, mapId, mode, laps, rivals, level, hour, weather, opts }, tell(text, 0..1), on(event, data) */
  async function start(host, q, tell, on) {
    if (now) now.exit();
    const map = DriveMaps.find(q.mapId), opts = q.opts, quality = DriveWorld.QUALITY[opts.quality] || DriveWorld.QUALITY.medium, pause = () => new Promise(r => setTimeout(r, 0));
    const stage = document.createElement('div'); stage.className = 'dr-stage'; host.appendChild(stage);
    const v = Viewer3D.lend(stage);
    if (!v) { stage.remove(); throw new Error('The 3D car is not ready yet'); }
    const { T, renderer } = v, keep = { tm: renderer.toneMapping, pr: renderer.getPixelRatio(), auto: renderer.shadowMap.autoUpdate }, undo = [];
    const s = { v, map, opts, o: q, hideHud: false, car: null, showRoute: q.mode !== 'free' }; let dead = false, raf = 0;
    const exit = () => {
      if (dead) return; dead = true; now = null; cancelAnimationFrame(raf);
      for (const f of undo.reverse()) { try { f(); } catch (e) { console.error(e); } }
      renderer.toneMapping = keep.tm; renderer.shadowMap.autoUpdate = keep.auto; renderer.setPixelRatio(keep.pr); renderer.setRenderTarget(null);
      Viewer3D.giveBack(); stage.remove();
    };
    now = s; s.exit = exit;
    try {
      renderer.toneMapping = T.ACESFilmicToneMapping;
      tell('Measuring the car', 0.02); await pause();
      const d = DriveData.calibrate(DriveData.from(v.car, v.cfg, v.model.spec)), car = s.car = new DriveCar(d);
      const w = s.w = await DriveWorld.build(T, renderer, map, quality, tell); undo.push(() => w.dispose());
      if (dead) return null;
      const G = s.G = w.G, scene = w.scene, main = DriveModes.mainRoad(G, q.mode); if (!main.closed) main.start = Math.max(main.start || 0, Math.min(0.2, 62 / main.L)); if (main.start === undefined) main.start = 0.02;
      tell('Traffic and opponents', 0.82); await pause();
      s.tr = DriveTraffic.create(w, { traffic: ['race', 'trial'].includes(q.mode) ? 0 : opts.traffic, rivals: q.mode === 'race' ? q.rivals : 0, slot: q.rivals, skill: [0.5, 0.68, 0.9][q.level || 0], stats: { top: Math.max(d.stats.top, 120), zero100: clamp(d.stats.zero100, 2.4, 14) }, mu: clamp(d.mu, 0.85, 1.45) });

      /* ---------- the car in the world ---------- */
      const { root, body } = v, lamps = [], gone = []; scene.add(root); undo.push(() => scene.remove(root));
      root.traverse(o => {
        if (o.userData.lamp) lamps.push(o);
        // "transmission" glass makes three.js draw the whole world a second time; the lenses are see-through without it
        for (const m of [].concat(o.material || [])) if (m.transmission > 0) { const t = m.transmission, a = m.transparent, c0 = m.color.clone(), { r: cr, g: cg, b: cb } = c0; m.transmission = 0; m.transparent = true; if (Math.min(cr, cg, cb) > 0.5 * Math.max(cr, cg, cb)) m.color.multiplyScalar(0.2); if (!a && m.opacity > 0.9) { m.opacity = 0.35; undo.push(() => { m.opacity = 1; }); } undo.push(() => { m.transmission = t; m.transparent = a; m.color.copy(c0); }); }
      });
      const c = v.c, beams = [1, -1].map(z => { const l = new T.SpotLight(v.headHex, 0, 150, 0.52, 0.85, 1.15), x = c.head ? (c.head.z0 + c.head.z1) / 2 : d.W * 0.35, y = c.head ? (c.head.y0 + c.head.y1) / 2 : 0.65; l.position.set(d.box.x1 - 0.1, y, z * x); l.target.position.set(d.box.x1 + 20, y - 0.9, z * (x + 0.6)); root.add(l, l.target); gone.push(l, l.target); return l; });
      undo.push(() => { for (const o of gone) { o.removeFromParent(); if (o.dispose) o.dispose(); } });
      const wheels = v.corners.map((k, i) => ({ k, p: car.w[(i < 2 ? 0 : 2) + (k.s > 0 ? 0 : 1)] }));

      /* inside mirror and reversing camera show the real surroundings */
      const live = v.cabin() && v.cabin().userData.live, rear = { mir: null, cam: null };
      if (live && live.mirror && quality.mirror) {
        const rt = new T.WebGLRenderTarget(448, 112, { type: T.HalfFloatType }), m = new T.MeshBasicMaterial({ map: rt.texture, side: T.DoubleSide, fog: false }), old = live.mirror.material; live.mirror.material = m;
        rear.mir = { rt, cam: new T.PerspectiveCamera(17, 4, 0.5, 420) }; undo.push(() => { live.mirror.material = old; m.dispose(); rt.dispose(); });
      }
      if (live && live.screen) {
        const W = 256, H = 160, rt = new T.WebGLRenderTarget(W, H), cv = document.createElement('canvas'), buf = new Uint8Array(W * H * 4), img = new ImageData(W, H), lut = Uint8Array.from({ length: 256 }, (_, i) => 255 * Math.pow(i / 255, 1 / 2.2)); cv.width = W; cv.height = H;
        rear.cam = { rt, cv, cam: new T.PerspectiveCamera(88, W / H, 0.05, 160), busy: false, on: false, take() { const me = this; me.busy = true; renderer.readRenderTargetPixelsAsync(rt, 0, 0, W, H, buf).then(() => { if (dead) return; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const a = ((H - 1 - y) * W + (W - 1 - x)) * 4, b = (y * W + x) * 4; for (let e = 0; e < 3; e++) img.data[b + e] = lut[buf[a + e]]; img.data[b + 3] = 255; } cv.getContext('2d').putImageData(img, 0, 0); me.on = true; }).catch(() => {}).finally(() => { me.busy = false; }); } }; undo.push(() => rt.dispose());
      }
      const rearView = (cam, rt, x, y, z, pitch) => { const e = new T.Euler(pitch, Math.PI / 2, 0, 'YXZ'); cam.position.copy(body.localToWorld(new T.Vector3(x, y, z))); body.getWorldQuaternion(cam.quaternion).multiply(new T.Quaternion().setFromEuler(e)); cam.updateMatrixWorld(); root.visible = false; const a = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, cam); renderer.setRenderTarget(null); renderer.shadowMap.autoUpdate = a; root.visible = true; };

      /* ---------- the rest ---------- */
      tell('Instruments and sound', 0.88); await pause();
      const cams = s.cams = DriveCameras.create(T, v, w, car), fx = DriveFx.create(w), pipe = Pipeline3D.create(T, renderer, await Pipeline3D.lib()); undo.push(() => fx.dispose(), () => pipe.dispose());
      const post = quality.air ? DrivePost.create(T, renderer, w, quality) : null; if (post) undo.push(() => post.dispose(), DrivePost.rim(root, v.cabin(), w.U));
      pipe.set({ ao: quality.ao, bloom: quality.bloom, samples: quality.samples, aoScale: 0.5, radius: 0.6, extra: post });
      let hour = q.hour ?? map.hour, weather = q.weather || map.weather, skyAt = 0, scale = 1, cap = 1, ms = 16, frames = 0, sum = 0, paused = true, time = 0, odo = 0, drive = opts.drive ?? 1, lights = 0, sig = 0, blink = 0, lampSig = '', covered = false, thin = 0, dashT = 0, screenT = 0, mirT = 0, turnA = 0, bad = 0;
      const sky = () => { w.sky.set(hour, weather); skyAt = hour; car.wet = w.sky.wet; }; sky();
      const pops = DriveAudio.profile(d, v.cfg).pops;
      s.speed = x => `${Math.round(Math.abs(x) * (opts.units === 'mph' ? 2.23694 : 3.6))} ${opts.units === 'mph' ? 'mph' : 'km/h'}`;
      s.clock = () => `${String(Math.floor(hour)).padStart(2, '0')}:${String(Math.floor(hour % 1 * 60)).padStart(2, '0')}`;
      s.dist = () => opts.units === 'mph' ? `${(odo / 1609.34).toFixed(1)} mi` : `${(odo / 1000).toFixed(1)} km`;
      s.modeText = () => `${MODES[drive][0]} · ${car.auto ? 'automatic' : 'manual'}`;
      s.lampText = () => lights === 0 ? (lampOn() ? 'AUTO' : '--') : lights === 1 ? 'LOW' : lights === 2 ? 'HIGH' : '--';
      s.fps = () => `${Math.round(1000 / ms)} fps · ${Math.round(scale * 100)}%`; s.stats = () => ({ ms, scale, ...pipe.stats() });
      s.placed = () => { cams.snap(); fx.clear(); };
      const lampOn = () => lights === 1 || lights === 2 || lights === 0 && (w.U.uNight.value > 0.3 || w.sky.wet > 0.1 || covered || w.sky.rain > 0);
      const setDrive = k => { drive = opts.drive = (k + 3) % 3; const m = MODES[drive][1]; Object.assign(car.assist, { tc: m.tc, esc: m.esc, abs: opts.abs, steer: opts.steerHelp }); };
      s.hud = DriveHud.create(host, s); undo.push(() => s.hud.dispose());
      s.mode = DriveModes.create(s, q); undo.push(() => s.mode.dispose());
      try { s.sound = DriveAudio.create(d, v.cfg, map); } catch (e) { s.sound = null; } undo.push(() => s.sound && s.sound.close());
      const input = s.input = DriveInput.create(stage, act, (dx, dy) => { cams.look.x = clamp(cams.look.x - dx * 0.0042, -2.6, 2.6); cams.look.y = clamp(cams.look.y - dy * 0.003, -0.75, 0.6); cams.look.idle = 0; }); undo.push(() => input.dispose()); input.live(false);

      function act(a) {
        if (a === 'pause') { if (!s.mode.over) on(paused ? 'resume' : 'pause'); return; }
        if (paused) return;
        if (a === 'gearUp' || a === 'gearDown') { if (car.auto && !d.electric) { car.auto = false; opts.gearbox = 'manual'; s.hud.say('Manual gearbox', 'T: automatic', 1.6); } car.shiftTo(car.gear + (a === 'gearUp' ? 1 : -1)); }
        else if (a === 'camera') { opts.camera = cams.next(); s.hud.apply(); s.hud.say(DriveCameras.LIST.find(l => l[0] === opts.camera)[1], '', 1.2); on('save'); }
        else if (a === 'lights') { lights = (lights + 1) % 4; s.hud.say(['Lights: automatic', 'Low beam', 'High beam', 'Lights off'][lights], '', 1.2); }
        else if (a === 'sigLeft' || a === 'sigRight') { const k = a === 'sigLeft' ? -1 : 1; sig = sig === k ? 0 : k; blink = 0; }
        else if (a === 'reset') { if (!s.mode.hold) s.mode.back(); }
        else if (a === 'gearbox') { if (d.electric) s.hud.say('Single-speed electric drive', '', 1.4); else { car.auto = !car.auto; opts.gearbox = car.auto ? 'auto' : 'manual'; s.hud.say(car.auto ? 'Automatic gearbox' : 'Manual gearbox', car.auto ? '' : 'E and Q change gear', 1.6); on('save'); } }
        else if (a === 'driveMode') { setDrive(drive + 1); s.hud.say(MODES[drive][0], ['Soft throttle, all assists', 'Sharp throttle, all assists', 'No traction or stability control'][drive], 1.8); on('save'); }
        else if (a === 'hud') { s.hideHud = !s.hideHud; s.hud.apply(); }
        else if (a === 'help') on('help');
      }

      const size = () => { const W = host.clientWidth || 1280, H = host.clientHeight || 720; renderer.setDrawingBufferSize(W, H, Math.max(0.4, Math.min(window.devicePixelRatio || 1, quality.dpr) * scale)); renderer.domElement.style.cssText = 'width:100%;height:100%;display:block'; cams.cam.aspect = W / H; cams.cam.updateProjectionMatrix(); };
      let resized = false;      // resizing wipes the canvas, so it only happens right before the next picture is drawn
      const ro = new ResizeObserver(() => { resized = true; }); ro.observe(host); undo.push(() => ro.disconnect());

      const place = () => {      // the picture follows the physics
        const p = car.at(0, 0, 0); root.position.set(p[0], p[1], p[2]); root.quaternion.set(...car.q);
        for (const { k, p: q2 } of wheels) { k.hub.position.y = k.w.y + q2.drop; k.hub.rotation.y = -q2.steer; k.spin.rotation.z = -q2.a % (Math.PI * 2); }
      };
      const g = {};
      function tick(dt) {
        time += dt; input.read(dt, car, MODES[drive][1]);
        if (s.mode.hold || s.mode.over) { car.input.throttle = 0; car.input.brake = 1; car.input.nitro = 0; }
        car.step(dt, G2); odo += Math.abs(car.speed) * dt;
        const r = s.mode.road, half = d.len / 2;
        s.tr.update(dt, { x: car.p[0], z: car.p[2], half, s: s.mode.s ?? 0, lat: s.mode.lat ?? 0, v: car.speed });
        s.mode.update(dt);
        G.ground(car.p[0], car.p[2], car.p[1], g); covered = map.deck ? Math.abs(car.p[0]) < 64 && Math.abs(car.p[2]) < 33 && car.p[1] < (map.deck.floors - 2) * map.deck.h - 0.8 : !!(g.road && g.road.r.up[g.road.i] === 2);
        cams.roof = map.deck && covered ? (Math.floor((car.p[1] + 0.3) / map.deck.h) + 1) * map.deck.h - 0.5 : covered ? g.y + 4.2 : 0;
        if (car.broken || car.p[1] < g.y - 40) { car.broken = false; s.mode.spawn(); }
        const over = car.u[1] < 0.3 && Math.abs(car.speed) < 2; bad = over ? bad + dt : 0; if (bad > 1.2) s.hud.warn('R puts the car back on its wheels');
        if (car.edge) { s.hud.warn('End of the map'); car.edge = false; }
        fx.update(dt, car, renderer.domElement.height, w.sky.wet, { rain: w.sky.rain, covered, pops, cam: cams.cam.position });
        if (sig) { blink += dt; } if (sig && turnA && Math.abs(car.steer) < 0.02 && Math.abs(turnA) > 0.12 && Math.sign(turnA) === sig) sig = 0; turnA = Math.abs(car.steer) > 0.12 ? car.steer : Math.abs(car.steer) < 0.02 ? 0 : turnA;
        if (opts.flow) { hour = (hour + dt * opts.flow / 3600) % 24; if (Math.abs(hour - skyAt) > 0.06) sky(); }
      }
      const G2 = { ground: (x, z, y, o) => G.ground(x, z, y, o), hit: k => G.hit(k) };

      function lampsNow() {
        const on2 = lampOn(), hi = lights === 2, bl = sig && blink % 0.72 < 0.36, q2 = { head: on2, tail: on2, brake: car.input.brake > 0.05 && !s.mode.hold || !!s.mode.hold, reverse: car.gear < 0, left: sig < 0 && bl, right: sig > 0 && bl }, k = Object.values(q2).map(Number).join('');
        if (k !== lampSig) { if (sig && s.sound && lampSig.slice(4) !== k.slice(4)) s.sound.tick(!!bl); lampSig = k; v.setLamps(q2); }
        for (const b of beams) { b.intensity = on2 ? hi ? 95 : 46 : 0; b.target.position.y = b.position.y - (hi ? 0.1 : 0.9); }
        const p = root.worldToLocal(cams.cam.position.clone()); for (const o of lamps) if (o.userData.face) o.visible = o.userData.on && (p.x - o.position.x) * o.userData.face > 0.25;
      }

      function dash(dt) {
        const cabin = v.cabin(); if (!cabin) return; const near = cams.inside;
        const t = { kmh: Math.abs(car.speed) * 3.6, rpm: car.rpm, gear: car.gear < 0 ? 'R' : car.gear === 0 ? 'N' : d.electric ? 'D' : String(car.gear), fuel: car.fuel, temp: car.temp, steer: car.steer * Math.min(d.wheelTurn, 8), throttle: car.input.throttle, brake: car.input.brake, clutch: car.shift > 0 && d.trans === 'manual' ? 1 : 0, mode: MODES[drive][0].toUpperCase(), time, odo: odo / 1000, boost: car.boost * 1.4, mph: opts.units === 'mph', lights: lampOn(), hand: car.input.hand, out: weather === 'rain' ? 12 : 21 - 9 * w.sky.night, place: map.name, lap: s.mode.info.time,
          drawMap: (g2, x, y, a, b) => { if (car.gear < 0 && rear.cam && rear.cam.on) { g2.drawImage(rear.cam.cv, x, y, a, b); const st = car.steer; for (const [n, col] of [[0, '#34d399'], [1, '#ffb703'], [2, '#ff3b30']]) { const y0 = y + b * (0.62 + n * 0.12), y1 = y + b * (0.74 + n * 0.12), k = 0.17 + n * 0.07, k1 = k + 0.07; g2.strokeStyle = col; g2.lineWidth = 5; g2.beginPath(); for (const e of [-1, 1]) { g2.moveTo(x + a * (0.5 + e * k + st * 0.16 * (1 - n / 3)), y0); g2.lineTo(x + a * (0.5 + e * k1 + st * 0.16 * (1 - (n + 1) / 3)), y1); } g2.stroke(); } } else s.hud.drawMap(g2, x, y, a, b, clamp(3 - car.speed * 0.025, 1, 3)); } };
        dashT -= dt; screenT -= dt; const full = near && screenT <= 0, cl = near && dashT <= 0; Cabin3D.show(cabin, t, full ? undefined : cl ? 'cluster' : 'move'); if (full) screenT = 0.16; if (cl) dashT = 0.045;
      }

      function draw(dt) {
        if (resized) { resized = false; size(); }
        place(); cams.update(dt, car.steer); lampsNow(); dash(dt); w.update(dt, cams.cam, { x: car.p[0], y: car.p[1], z: car.p[2] });
        thin += ((covered ? 1 : 0) - thin) * Math.min(1, dt * 3 + 0.001); renderer.toneMappingExposure = w.sky.exposure * (1 + thin * 0.25);
        w.sky.update(dt, cams.cam, { x: car.p[0], y: car.p[1], z: car.p[2] }, car.v, covered); if (v.model.shadowMat) v.model.shadowMat.opacity = car.grounded > 1 ? 0.8 : 0;
        if (cams.inside && (mirT -= dt) <= 0) {      // one small extra picture per frame at most
          if (car.gear < 0 && rear.cam && !rear.cam.busy) { rearView(rear.cam.cam, rear.cam.rt, d.box.x0 - 0.02, Math.min(0.95, d.H * 0.62), 0, -0.42); rear.cam.take(); mirT = 0.05; }
          else if (rear.mir) { rearView(rear.mir.cam, rear.mir.rt, d.box.x0 + 0.2, d.H * 0.86, 0, -0.035); mirT = 0.04; }
        }
        if (car.gear >= 0 && rear.cam) rear.cam.on = false;
        if (post) {
          const on2 = beams[0].intensity > 0, p = new T.Vector3(), f = new T.Vector3(); if (on2) { p.copy(beams[0].position).add(beams[1].position).multiplyScalar(0.5); root.localToWorld(p); f.set(1, -0.02, 0).applyQuaternion(root.quaternion); }
          post.air(car.p[1], covered, on2 ? p : null, f, lights === 2 ? 3 : 1.6); pipe.glow(quality.bloom * (1 + 0.25 * w.sky.night));
        }
        pipe.render(scene, cams.cam);
      }

      let last = 0, idle = 0;
      function frame(t) {
        if (dead) return; raf = requestAnimationFrame(frame);
        const real = Math.min(200, t - last), dt = Math.min(0.066, real / 1000); last = t; if (real <= 0) return;
        try {
          if (paused) { if ((idle += real) > 90 || resized) { idle = 0; draw(0.0001); } return; }
          ms += (real - ms) * 0.08; tick(dt); draw(dt); s.hud.update(dt);
          if (s.sound) { s.sound.volume(opts.volume); s.sound.update(car, dt, { inside: cams.inside, wet: w.sky.wet, rain: w.sky.rain, covered, nature: map.kind === 'land' && w.sky.night < 0.4 && !w.sky.rain && map.cat !== 'Off-road' }); s.sound.horn(input.is('horn')); }
          cams.back = input.is('behind');
          if (s.mode.over && !s.told) { s.told = true; setTimeout(() => { if (!dead) { s.pause(true); on('over', s.mode.over); } }, 1300); }
          // resolution follows the frame time, so slower computers stay smooth
          sum += Math.min(real, 60); if (++frames >= 90) {
            const a = sum / frames, old = scale; frames = sum = 0;
            if (opts.adapt) {
              if (a > 21 && scale > 0.5) { cap = Math.min(cap, scale - 0.05); scale = Math.max(0.5, scale * clamp(Math.sqrt(17 / a), 0.6, 0.94)); }
              else if (a < 17.4 && scale < cap - 0.03) scale = Math.min(cap, scale + 0.15);
              if (scale !== old) resized = true;
            }
          }
        } catch (e) { exit(); on('error', e); }
      }

      s.pause = p => { if (p === paused) return; paused = p; input.live(!p); if (p && s.sound) s.sound.silence(); last = performance.now(); frames = sum = 0; };
      s.restart = () => { s.told = false; s.mode.spawn(); input.zero(); s.pause(false); };
      s.weather = (h, wt) => { hour = h ?? hour; weather = wt || weather; sky(); }; s.sky = () => ({ hour, weather });
      s.apply = () => { setDrive(drive); car.auto = opts.gearbox !== 'manual' || d.electric; cams.fov = opts.fov; opts.camera = cams.set(opts.camera); s.hud.apply(); if (!opts.adapt) { scale = cap = 1; } size(); };
      s.tick = tick; s.draw = draw; s.pipe = pipe; s.post = post; s.isPaused = () => paused;
      const hide = () => { if (document.hidden && !paused) on('pause'); }; document.addEventListener('visibilitychange', hide); undo.push(() => document.removeEventListener('visibilitychange', hide));
      s.apply(); s.mode.spawn();
      tell('Preparing the graphics', 0.93); await pause(); if (dead) return null;
      place(); cams.update(0.016, 0); lampsNow(); if (renderer.compileAsync) await renderer.compileAsync(scene, cams.cam); if (dead) return null;
      draw(0.016); s.tr.update(0.016, { x: 1e5, z: 1e5, half: 2, s: 0, lat: 0, v: 0 }); draw(0.016);
      // everything goes to the graphics card once now, not at the moment it first comes into view
      const seen = []; scene.traverse(o => { if (!o.isLight) { seen.push([o, o.visible, o.frustumCulled]); o.visible = true; o.frustumCulled = false; } }); try { pipe.render(scene, cams.cam); } finally { for (const [o, a, b] of seen) { o.visible = a; o.frustumCulled = b; } }
      // changing the resolution costs a hitch, so the right one is found before the start
      if (opts.adapt) for (let k = 0; k < 3; k++) {
        const gl = renderer.getContext(), px = new Uint8Array(4), a = [];
        for (let i = 0; i < 7; i++) { const t = performance.now(); draw(0.001); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); a.push(performance.now() - t); }
        const t = a.sort((x, y) => x - y)[3] + 1; if (t < 17 || scale <= 0.5) break;
        scale = Math.max(0.5, scale * clamp(Math.sqrt(15.5 / t), 0.6, 0.95)); cap = Math.min(1, scale + 0.15); resized = true; await pause(); if (dead) return null;
      }
      draw(0.016); tell('Ready', 1); last = performance.now(); raf = requestAnimationFrame(frame);
      return s;
    } catch (e) { exit(); throw e; }
  }

  return { start, MODES: MODES.map(m => m[0]), session: () => now };
})();
