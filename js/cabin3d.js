/* ============================================================
   CABIN 3D: builds a full interior sized to the car it goes in
     style()   what this car's cabin is like: its age, make and class
               decide the shape of dash, wheel, seats, vents, gauges
     build()   makes every piece as geometry, one material per surface
     live()    moves the wheel, needles, screens and pedals; used by
               the viewer (ignition sweep) and by drive mode
   Same frame as Parts3D (metres, x forward, y up, z right).
   ============================================================ */

const Cabin3D = (() => {
  const { mesh, group, soften, sheet, sweep, box, rod, tube, lerp, clamp, range } = Parts3D;
  const S = Surface3D;
  let T = null;

  // options that change what the cabin looks like
  const KEYS = ['seatType', 'seatMaterial', 'seatColor', 'stitchColor', 'steering', 'steeringMaterial', 'steeringColor',
    'dashMaterial', 'dashColor', 'trim', 'gauges', 'screen', 'knob', 'pedals', 'cage', 'cageColor', 'harness', 'harnessColor',
    'rearSeats', 'weight', 'sound', 'carpetColor', 'headlinerColor', 'beltColor', 'ambient', 'ambientColor', 'gaugePod',
    'extinguisher', 'drivingSide'];

  // where things go in this car
  function layout(c) {
    const floor = clamp(c.sill(0) + 0.03, 0.14, Math.max(0.16, c.H * 0.36)), open = c.roof.y - floor < 0.86;    // top down: the highest point is the windscreen or lower
    const roofY = open ? floor + 1.02 : c.roof.y - 0.055;
    const dash = Math.min(c.cowl - 0.42, c.fw.x - 0.5), z = clamp(c.W * 0.42, 0.3, 0.42);
    // a pickup's short cab: the seat back stops at the rear window
    const hip = Math.max(dash - 0.7, c.car.body === 'pickup' ? Math.min(c.roof.x0 + 0.5, dash - 0.45) : -9);
    const eye = Math.min(floor + 1.02, roofY - 0.13), side = c.W - 0.13;
    const rear = Math.max(c.rw.x - 0.05, hip - 0.86), hasRear = !['roadster', 'supercar'].includes(c.car.body) && hip - c.rw.x > 0.5
      && (c.top(rear - 0.1, 0) ?? c.roof.y) > c.roof.y - 0.45;   // not in a pickup bed
    const back = hasRear ? rear - 0.42 : hip - 0.52;
    return { open, roofY, floor, dash, hip, z, eye, side, rear, hasRear, back, belt: lerp(floor, roofY, 0.56), top: Math.min(lerp(floor, roofY, 0.6), eye - 0.16) };
  }

  function eye(c, seat, rhd) {
    const l = layout(c), s = rhd ? 1 : -1;
    return seat === 'driver' ? { pos: [l.hip + 0.06, l.eye, s * l.z], dir: [1, -0.2, -s * 0.08] } : { pos: [Math.max(l.back + 0.3, l.hip - 0.98), l.eye, 0], dir: [1, -0.24, 0] };
  }

  /* ---------- what kind of cabin this car has ---------- */

  const ROUND_VENTS = ['mercedes-benz', 'mini', 'ferrari', 'ford', 'bentley', 'aston martin', 'mclaren', 'alfa romeo', 'fiat', 'abarth', 'dodge', 'chevrolet', 'pagani', 'bugatti', 'smart'];
  const FLAT_WHEEL = ['lamborghini', 'ferrari', 'audi', 'seat', 'cupra', 'volkswagen', 'mclaren', 'chevrolet', 'nissan', 'renault', 'peugeot', 'hyundai', 'bugatti', 'koenigsegg', 'lotus', 'aston martin'];
  const WOOD = ['bentley', 'rolls-royce', 'mercedes-benz', 'jaguar', 'lexus', 'lincoln', 'genesis', 'hongqi', 'maybach', 'buick', 'daimler', 'volvo'];

  function style(car, cfg) {
    const y = carStartYear(car), mk = plain(car.make), eng = engineInfo(car, cfg), sup = car.body === 'supercar', hpt = car.hp / car.kg * 1000;
    const era = y < 1975 ? 0 : y < 1995 ? 1 : y < 2012 ? 2 : 3, lux = LUXURY_MAKES.includes(mk) || ['bentley', 'rolls-royce', 'hongqi', 'volvo'].includes(mk), sport = sup || hpt > 170 || /\b(gt|gti|type r|sti|evo|rs|amg|m[2-8]|gt-?r|turbo|st|nismo|z06|srt)\b/i.test(car.model);
    const truck = ['suv', 'pickup'].includes(car.body), min = eng.electric && ['tesla', 'rivian', 'polestar', 'nio', 'xpeng', 'zeekr', 'lucid'].includes(mk);
    const auto = eng.electric || cfg.trans !== 'manual' && (['dct', 'auto', 'seq'].includes(cfg.trans) || era === 3 && (lux || sup || truck || hpt > 300) || era === 2 && (lux && !sport || truck && car.hp > 220) || /rolls|bentley|cadillac|lincoln/.test(mk));
    return {
      y, mk, era, lux, sport, sup, truck, min, auto, ev: eng.electric, hash: [...car.id || car.model].reduce((a, q) => (a * 31 + q.charCodeAt(0)) >>> 0, 7),
      vents: min ? 'strip' : era === 0 ? 'none' : ROUND_VENTS.includes(mk) && era >= 2 ? 'round' : mk === 'lamborghini' || mk === 'lexus' && era === 3 ? 'hex' : 'slat',
      flat: era === 3 && FLAT_WHEEL.includes(mk) && (sport || mk !== 'volkswagen'), wood: WOOD.includes(mk),
      two: lux && !sport || min ? 1 : 0       // two-tone cabin
    };
  }

  /* ---------- small tools ---------- */

  const HALF = -Math.PI / 2;
  // a flat piece drawn facing +z (x to the right) turned to face the people in the car; tilt leans its top away from them
  const face = (g, x, y, z, tilt = 0, yaw = 0) => g.rotateY(HALF + yaw).rotateZ(-tilt).translate(x, y, z);

  function outline(w, h, r) {
    const s = new T.Shape(), a = w / 2 - r, b = h / 2 - r;
    s.absarc(a, b, r, 0, Math.PI / 2); s.absarc(-a, b, r, Math.PI / 2, Math.PI); s.absarc(-a, -b, r, Math.PI, Math.PI * 1.5); s.absarc(a, -b, r, Math.PI * 1.5, Math.PI * 2);
    return s;
  }
  const extrude = (s, depth, bevel = 0.0015, seg = 2) => new T.ExtrudeGeometry(s, { depth, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: seg, curveSegments: 10 });
  // rounded frame, open in the middle
  function frame(w, h, r, t, depth) {
    const s = outline(w, h, r);
    s.holes.push(outline(w - 2 * t, h - 2 * t, Math.max(0.001, r - t)));
    return extrude(s, depth);
  }
  const slab = (w, h, r, depth, bevel) => extrude(outline(w, h, r), depth, bevel);
  const ring = (R, r, seg = 40) => new T.TorusGeometry(R, r, 10, seg);
  const disc = (R, z0, z1, seg = 32, R2 = R) => new T.CylinderGeometry(R2, R, z1 - z0, seg).rotateX(Math.PI / 2).translate(0, 0, (z0 + z1) / 2);
  const at = (g, x, y, z = 0) => g.translate(x, y, z);

  // smooth curve through values, t from 0 to 1
  function curve(pts) {
    const n = pts.length - 1, dim = pts[0].length;
    return t => {
      const q = clamp(t, 0, 1) * n, i = Math.min(n - 1, Math.floor(q)), f = q - i, p = k => pts[clamp(k, 0, n)], [a, b, d, e] = [p(i - 1), p(i), p(i + 1), p(i + 2)];
      return Array.from({ length: dim }, (_, k) => 0.5 * (2 * b[k] + (d[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * d[k] - e[k]) * f * f + (3 * b[k] - a[k] - 3 * d[k] + e[k]) * f * f * f));
    };
  }

  // real stitches: small raised threads along a line; up = which way they stand off the surface
  function stitches(path, up, pitch = 0.0062, len = 0.0044, wide = 0.00075) {
    const n = path.length, d = [0]; for (let i = 1; i < n; i++) d.push(d[i - 1] + Math.hypot(...path[i].map((v, k) => v - path[i - 1][k])));
    const total = d[n - 1], pos = [], u = new T.Vector3(), t = new T.Vector3(), s = new T.Vector3();
    let i = 1;
    for (let q = pitch / 2; q < total; q += pitch) {
      while (i < n - 1 && d[i] < q) i++;
      const k = (q - d[i - 1]) / (d[i] - d[i - 1] || 1), p = path[i].map((v, e) => lerp(path[i - 1][e], v, k));
      t.set(...path[i].map((v, e) => v - path[i - 1][e])).normalize();
      u.set(...(typeof up === 'function' ? up(q / total) : up)).normalize();
      s.crossVectors(t, u).normalize();
      const P = (a, b, h) => [p[0] + t.x * a + s.x * b + u.x * h, p[1] + t.y * a + s.y * b + u.y * h, p[2] + t.z * a + s.z * b + u.z * h];
      const a = P(-len / 2, 0, 0), b = P(len / 2, 0, 0), l = P(0, wide, 0), r = P(0, -wide, 0), m = P(0, 0, wide * 1.1);
      pos.push(...a, ...l, ...m, ...l, ...b, ...m, ...b, ...r, ...m, ...r, ...a, ...m);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    return g;
  }

  function canvasTex(w, h, draw) {
    const k = document.createElement('canvas');
    k.width = w; k.height = h;
    draw(k.getContext('2d'), w, h);
    const t = new T.CanvasTexture(k);
    t.anisotropy = 8;
    t.colorSpace = T.SRGBColorSpace;
    return t;
  }

  const glowing = (map, k = 0.9) => new T.MeshPhysicalMaterial({ color: '#000000', emissive: '#ffffff', emissiveMap: map, emissiveIntensity: k, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.03 });

  /* ---------- the pictures on buttons ---------- */

  const ICONS = ['fan', 'defrost', 'rear', 'recirc', 'seat', 'ac', 'auto', 'hazard', 'lock', 'esp', 'park', 'mode', 'plus', 'minus', 'next', 'prev', 'phone', 'voice', 'menu', 'vol', 'P', 'R', 'N', 'D'];
  const icons = () => S.once('icons', () => {
    const t = canvasTex(768, 512, (g, W) => {
      g.clearRect(0, 0, W, 512);
      ICONS.forEach((k, i) => {
        g.save(); g.translate((i % 6) * 128 + 64, Math.floor(i / 6) * 128 + 64);
        g.strokeStyle = g.fillStyle = k === 'hazard' ? '#ff3a2a' : '#eef1f4'; g.lineWidth = 7; g.lineCap = g.lineJoin = 'round'; g.textAlign = 'center'; g.textBaseline = 'middle';
        const L = (...p) => { g.beginPath(); g.moveTo(p[0], p[1]); for (let q = 2; q < p.length; q += 2) g.lineTo(p[q], p[q + 1]); g.stroke(); }, A = (x, y, r, a = 0, b = 7) => { g.beginPath(); g.arc(x, y, r, a, b); g.stroke(); }, W2 = (s, z = 58) => { g.font = `700 ${z}px Inter, Arial, sans-serif`; g.fillText(s, 0, 4); };
        if (k === 'fan') { for (let q = 0; q < 4; q++) { g.rotate(Math.PI / 2); g.beginPath(); g.ellipse(0, -21, 10, 19, 0.4, 0, 7); g.fill(); } }
        else if (k === 'defrost' || k === 'rear') { if (k === 'rear') g.strokeRect(-36, -26, 72, 48); else { g.beginPath(); g.moveTo(-40, 20); g.quadraticCurveTo(0, -44, 40, 20); g.closePath(); g.stroke(); } for (const x of [-16, 0, 16]) { g.beginPath(); g.moveTo(x, 34); g.bezierCurveTo(x - 9, 20, x + 9, 10, x, -8); g.stroke(); } }
        else if (k === 'recirc') { A(0, 0, 26, 0.6, 5.6); L(12, 24, 24, 14, 32, 28); }
        else if (k === 'seat') { L(-14, -36, -6, 14, 26, 14); L(-6, 14, -10, 32, 26, 32); }
        else if (k === 'ac') W2('A/C', 44); else if (k === 'auto') W2('AUTO', 36); else if (k === 'esp') W2('ESP', 40); else if (k === 'mode') W2('MODE', 32); else if (k === 'menu') { for (const y of [-18, 0, 18]) L(-28, y, 28, y); }
        else if (k === 'hazard') { L(0, -34, 36, 28, -36, 28, 0, -34); L(0, -14, 18, 18, -18, 18, 0, -14); }
        else if (k === 'lock') { g.strokeRect(-22, -4, 44, 34); A(0, -6, 16, Math.PI, 0); }
        else if (k === 'park') { A(0, 0, 25); W2('P', 34); } else if (k === 'plus') { L(-22, 0, 22, 0); L(0, -22, 0, 22); } else if (k === 'minus') L(-22, 0, 22, 0);
        else if (k === 'next' || k === 'prev') { g.scale(k === 'next' ? 1 : -1, 1); g.beginPath(); g.moveTo(-26, -20); g.lineTo(4, 0); g.lineTo(-26, 20); g.moveTo(0, -20); g.lineTo(28, 0); g.lineTo(0, 20); g.fill(); }
        else if (k === 'phone') { g.lineWidth = 16; A(0, 26, 34, Math.PI * 1.15, Math.PI * 1.85); } else if (k === 'voice') { g.lineWidth = 20; L(0, -22, 0, 4); g.lineWidth = 6; A(0, 4, 22, 0, Math.PI); L(0, 26, 0, 36); }
        else if (k === 'vol') { g.beginPath(); g.moveTo(-30, -10); g.lineTo(-14, -10); g.lineTo(4, -26); g.lineTo(4, 26); g.lineTo(-14, 10); g.lineTo(-30, 10); g.fill(); A(6, 0, 22, -0.8, 0.8); }
        else W2(k, 70);
        g.restore();
      });
    });
    t.userData.keep = true;
    return t;
  });
  // quads with a picture each, facing +z
  function decals(list) {
    const pos = [], uv = [], nor = [];
    for (const [k, x, y, z, s] of list) {
      const i = ICONS.indexOf(k), u0 = (i % 6) / 6, u1 = u0 + 1 / 6, v1 = 1 - Math.floor(i / 6) / 4, v0 = v1 - 0.25, a = s / 2;
      for (const [p, q, u, v] of [[-a, -a, u0, v0], [a, -a, u1, v0], [a, a, u1, v1], [-a, -a, u0, v0], [a, a, u1, v1], [-a, a, u0, v1]]) { pos.push(x + p, y + q, z); uv.push(u, v); nor.push(0, 0, 1); }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    return g;
  }

  /* ---------- gauges ---------- */

  const ANG = t => (0.75 + 1.5 * t) * Math.PI;      // canvas angle of a needle, 0..1

  function dialFace(o) {   // o: max, step, label, red, st, unit, small
    return canvasTex(o.small ? 256 : 640, o.small ? 256 : 640, (g, w) => {
      const r = w / 2, st = o.st;
      g.translate(r, r);
      const bg = g.createRadialGradient(0, 0, r * 0.1, 0, 0, r); bg.addColorStop(0, st.in); bg.addColorStop(1, st.face);
      g.fillStyle = bg; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill();
      if (o.red) { g.strokeStyle = '#e02418'; g.lineWidth = r * 0.055; g.beginPath(); g.arc(0, 0, r * 0.9, ANG(o.red), ANG(1)); g.stroke(); }
      g.fillStyle = g.strokeStyle = st.ink; g.textAlign = 'center'; g.textBaseline = 'middle';
      const big = Math.round(o.max / o.step), sub = o.small ? 2 : 5;
      for (let i = 0; i <= big * sub; i++) {
        const t = i / (big * sub), a = ANG(t), m = i % sub === 0, l = m ? 0.78 : 0.86;
        g.strokeStyle = o.red && t >= o.red ? '#ff4a3a' : st.ink; g.lineWidth = r * (m ? 0.022 : 0.009);
        g.beginPath(); g.moveTo(Math.cos(a) * r * 0.93, Math.sin(a) * r * 0.93); g.lineTo(Math.cos(a) * r * l, Math.sin(a) * r * l); g.stroke();
        if (m && (!o.small || i % (sub * big) === 0 || big < 5)) { g.font = `${st.weight || 600} ${r * (o.small ? 0.24 : 0.15)}px ${st.font || 'Inter, Arial'}, sans-serif`; g.fillText(o.small && o.ends ? o.ends[i ? 1 : 0] : Math.round(o.max * t), Math.cos(a) * r * 0.63, Math.sin(a) * r * 0.63); }
      }
      g.font = `500 ${r * (o.small ? 0.2 : 0.085)}px Inter, Arial, sans-serif`; g.globalAlpha = 0.8;
      g.fillText(o.label, 0, r * (o.small ? 0.62 : 0.34));
      g.globalAlpha = 1;
    });
  }

  // digital and race clusters are one live picture
  function drawCluster(g, w, h, q, kind, st) {
    g.fillStyle = '#04060a'; g.fillRect(0, 0, w, h);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const F = (z, b = 600) => { g.font = `${b} ${z}px Rajdhani, Inter, sans-serif`; }, t = clamp(q.rpm / q.maxRpm, 0, 1), sp = Math.round(q.mph ? q.kmh * 0.6214 : q.kmh), unit = q.mph ? 'mph' : 'km/h';
    if (kind === 'race') {
      for (let i = 0; i < 24; i++) { const k = i / 24, on = t > 0.35 + k * 0.62; g.fillStyle = on ? k > 0.8 ? '#2d7bff' : k > 0.55 ? '#ff2a2a' : k > 0.3 ? '#ffc93c' : '#22d65e' : '#14181f'; g.beginPath(); g.roundRect(26 + i * 40.6, 18, 34, 34, 8); g.fill(); }
      F(250, 700); g.fillStyle = t > 0.95 ? '#ff3030' : '#ffd60a'; g.fillText(q.gear, w / 2, 222);
      F(104, 700); g.fillStyle = '#fff'; g.fillText(sp, 210, 170); g.fillText(Math.round(q.rpm / 10) * 10, 818, 170);
      F(28); g.fillStyle = '#8f9aa8'; g.fillText(unit, 210, 232); g.fillText('RPM', 818, 232);
      F(36, 700); g.fillStyle = '#c8d2de'; g.fillText(`WATER ${Math.round(q.temp)}°`, 210, 316); g.fillText(`FUEL ${Math.round(q.fuel * 60)} L`, 818, 316); F(30, 700); g.fillStyle = '#35e07a'; g.fillText(q.lap || q.mode, w / 2, 372);
      return;
    }
    const acc = st.accent, bg = g.createRadialGradient(w / 2, h, 40, w / 2, h, w * 0.6); bg.addColorStop(0, '#101d30'); bg.addColorStop(1, '#04060a'); g.fillStyle = bg; g.fillRect(0, 0, w, h);
    const gauge = (x, v, txt, sub, red) => {
      const R = 158, y = h / 2 + 6;
      g.lineWidth = 3; g.strokeStyle = '#26364c'; g.beginPath(); g.arc(x, y, R + 12, ANG(0), ANG(1)); g.stroke();
      g.lineWidth = 17; g.strokeStyle = '#132033'; g.beginPath(); g.arc(x, y, R - 6, ANG(0), ANG(1)); g.stroke();
      if (red) { g.strokeStyle = '#6d1410'; g.beginPath(); g.arc(x, y, R - 6, ANG(red), ANG(1)); g.stroke(); }
      const gr = g.createLinearGradient(x - R, 0, x + R, 0); gr.addColorStop(0, acc); gr.addColorStop(1, red && v > red ? '#ff3b2f' : '#ffffff'); g.strokeStyle = gr; g.beginPath(); g.arc(x, y, R - 6, ANG(0), ANG(clamp(v, 0.004, 1))); g.stroke();
      for (let i = 0; i <= 8; i++) { const a = ANG(i / 8); g.lineWidth = 3; g.strokeStyle = '#8da0b8'; g.beginPath(); g.moveTo(x + Math.cos(a) * (R - 20), y + Math.sin(a) * (R - 20)); g.lineTo(x + Math.cos(a) * (R - 34), y + Math.sin(a) * (R - 34)); g.stroke(); }
      F(108, 700); g.fillStyle = '#fff'; g.fillText(txt, x, y + 4); F(27); g.fillStyle = '#8da0b8'; g.fillText(sub, x, y + 66);
    };
    gauge(206, q.ev ? clamp(q.throttle, 0, 1) : t, q.ev ? Math.round(q.throttle * 100) : (q.rpm / 1000).toFixed(1), q.ev ? '% POWER' : 'x1000 rpm', q.ev ? 0 : q.redline / q.maxRpm);
    gauge(w - 206, q.kmh / q.maxKmh, sp, unit);
    F(120, 700); g.fillStyle = '#fff'; g.fillText(q.gear, w / 2, 176);
    F(28); g.fillStyle = acc; g.fillText(q.mode, w / 2, 256);
    F(30); g.fillStyle = '#c8d2de'; g.fillText(clock(), w / 2 - 74, 44); g.fillText(`${Math.round(q.out ?? 21)}°C`, w / 2 + 74, 44);
    g.fillStyle = '#16243a'; g.fillRect(w / 2 - 110, 322, 220, 9); g.fillStyle = q.fuel < 0.15 ? '#ff5a3c' : '#41d98a'; g.fillRect(w / 2 - 110, 322, 220 * q.fuel, 9);
    F(25); g.fillStyle = '#8da0b8'; g.fillText(`${q.ev ? 'Battery' : 'Fuel'} ${Math.round(q.fuel * 100)}%   ·   ${(q.odo || 0).toFixed(1)} km`, w / 2, 356);
    if (q.lights) { g.fillStyle = '#35d06f'; F(24, 700); g.fillText('LIGHTS', w / 2, 92); }
    if (q.hand) { g.fillStyle = '#ff4438'; F(26, 700); g.fillText('(P)', w / 2 + 92, 92); }
  }

  const clock = () => { const d = new Date(); return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };

  // infotainment: map, music, climate, drive mode; the map is the real one while driving
  function drawScreen(g, w, h, q, st) {
    const F = (z, b = 600) => { g.font = `${b} ${z}px Inter, Arial, sans-serif`; }, tall = h > w, acc = st.accent;
    g.fillStyle = '#0a0d13'; g.fillRect(0, 0, w, h);
    const bar = 46, mh = tall ? h * 0.52 : h - bar, mw = tall ? w : w * 0.62;
    g.save(); g.beginPath(); g.rect(0, bar, mw, mh); g.clip();
    if (q.drawMap) q.drawMap(g, 0, bar, mw, mh);
    else {
      g.fillStyle = '#1a2230'; g.fillRect(0, bar, mw, mh);
      g.fillStyle = '#1e3a2c'; g.beginPath(); g.roundRect(mw * 0.6, bar + 14, mw * 0.3, mh * 0.34, 18); g.fill(); g.fillStyle = '#17304d'; g.beginPath(); g.ellipse(mw * 0.12, bar + mh * 0.86, mw * 0.26, mh * 0.22, 0.3, 0, 7); g.fill();
      g.lineCap = 'round'; for (const [ww, c] of [[15, '#0d131d'], [11, '#46536a']]) { g.strokeStyle = c; g.lineWidth = ww; for (let i = -2; i < 7; i++) { g.beginPath(); g.moveTo(i * 92, bar); g.lineTo(i * 92 + 60, bar + mh); g.stroke(); g.beginPath(); g.moveTo(0, bar + i * 74); g.lineTo(mw, bar + i * 74 + 46); g.stroke(); } }
      g.strokeStyle = acc; g.lineWidth = 10; g.beginPath(); g.moveTo(mw * 0.5, bar + mh); g.lineTo(mw * 0.46, bar + mh * 0.62); g.lineTo(mw * 0.72, bar + mh * 0.5); g.lineTo(mw * 0.66, bar); g.stroke();
      g.fillStyle = '#fff'; g.beginPath(); g.moveTo(mw * 0.46, bar + mh * 0.56); g.lineTo(mw * 0.46 + 15, bar + mh * 0.56 + 34); g.lineTo(mw * 0.46, bar + mh * 0.56 + 25); g.lineTo(mw * 0.46 - 15, bar + mh * 0.56 + 34); g.fill();
    }
    g.restore();
    g.fillStyle = 'rgba(8,11,16,.94)'; g.fillRect(0, 0, w, bar);
    g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillStyle = '#fff'; F(22, 700); g.fillText(clock(), 16, 24); g.textAlign = 'right'; F(18); g.fillStyle = '#aab6c6'; g.fillText(`${Math.round(q.out ?? 21)}°C`, w - 16, 24); g.textAlign = 'center'; g.fillText(q.place || 'Navigation', w / 2, 24);
    const x = tall ? 0 : mw, y0 = tall ? bar + mh : bar, pw = tall ? w : w - mw, ph = h - y0;
    g.fillStyle = '#10151d'; g.fillRect(x, y0, pw, ph);
    const card = (cy, ch, title, val, extra) => { g.fillStyle = '#19212c'; g.beginPath(); g.roundRect(x + 10, cy, pw - 20, ch, 12); g.fill(); g.textAlign = 'left'; F(15); g.fillStyle = '#8b98a9'; g.fillText(title, x + 24, cy + 20); F(25, 700); g.fillStyle = '#fff'; g.fillText(val, x + 24, cy + 48); if (extra) extra(cy); };
    const ch = (ph - 40) / 3;
    card(y0 + 10, ch, 'DRIVE MODE', q.mode, cy => { ['ECO', 'COMFORT', 'SPORT'].forEach((n, i) => { g.fillStyle = q.mode.toUpperCase().includes(n) ? acc : '#2b3645'; g.beginPath(); g.roundRect(x + 24 + i * 30, cy + ch - 14, 24, 5, 2); g.fill(); }); });
    card(y0 + 20 + ch, ch, 'MEDIA', 'TuneLab Radio', cy => { for (let i = 0; i < 22; i++) { const k = (Math.sin(q.time * 5 + i * 1.7) * 0.5 + 0.5) * (Math.sin(i * 0.9 + q.time * 2) * 0.3 + 0.7); g.fillStyle = i % 5 ? '#3b4b60' : acc; g.fillRect(x + 24 + i * ((pw - 60) / 22), cy + ch - 8 - k * 15, 4, k * 15); } });
    card(y0 + 30 + ch * 2, ch, 'CLIMATE', '21.5°  AUTO', cy => { for (let i = 0; i < 6; i++) { g.fillStyle = i < 3 ? '#4bb4ff' : '#2b3645'; g.fillRect(x + pw - 84 + i * 10, cy + ch - 12 - i * 3, 6, 5 + i * 3); } });
  }

  /* ---------- upholstery: closed soft shape, lofted from cross-sections ---------- */

  // o: h height, w(v) half width, f(u, v) front depth, b(v) back depth, at(z, y, x) => [x, y, z]; returns { mid, edge, back } grids
  const US = [-1, -0.985, -0.95, -0.89, -0.8, -0.72, -0.665, -0.645, -0.63, -0.615, -0.595, -0.54, -0.44, -0.33, -0.22, -0.11, 0, 0.11, 0.22, 0.33, 0.44, 0.54, 0.595, 0.615, 0.63, 0.645, 0.665, 0.72, 0.8, 0.89, 0.95, 0.985, 1];
  function pillow(o, nv = 36) {
    const V = range(nv, t => { const e = 0.5 - 0.5 * Math.cos(Math.PI * t); return lerp(t, e, 0.72); });
    const round = v => Math.pow(Math.max(0, 1 - Math.pow(Math.abs(v * 2 - 1), o.pow || 9)), 0.42);
    const row = (us, back) => V.map(v => us.map(u => {
      const k = round(v), w = o.w(v) * lerp(0.86, 1, k), side = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u), 10)), 0.45);
      const x = back ? -o.b(v) * side * k : o.f(u, v) * side * k;
      return o.at(u * w, v * o.h, x);
    }));
    const cut = [9, 23];
    return { mid: sheet(row(US.slice(cut[0], cut[1] + 1))), edge: [sheet(row(US.slice(0, cut[0] + 1))), sheet(row(US.slice(cut[1])))], back: sheet(row(US, true)), line: (u, v0, v1, n = 40) => range(n, t => { const v = lerp(v0, v1, t), k = round(v) * Math.pow(1 - Math.pow(Math.abs(u), 10), 0.45); return o.at(u * o.w(v), v * o.h, o.f(u, v) * k + 0.0008); }) };
  }

  const bump = (x, c, s) => Math.exp(-Math.pow((x - c) / s, 2));
  const step = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const seam = u => 0.006 * bump(Math.abs(u), 0.63, 0.018);    // where two panels are sewn together

  // seat patterns: relief of the middle panel
  function pattern(kind, u, v) {
    if (Math.abs(u) > 0.6) return 0;
    const e = step(0.6, 0.5, Math.abs(u));
    if (kind === 'pleats') return e * 0.006 * Math.pow(Math.abs(Math.sin((u / 0.6 + 1) * Math.PI * 4)), 0.5);
    if (kind === 'bars') return e * 0.007 * Math.pow(Math.abs(Math.sin(v * Math.PI * 9)), 0.45);
    if (kind === 'quilt') return e * 0.007 * Math.pow(Math.abs(Math.sin((u * 2.1 + v * 5) * Math.PI) * Math.sin((u * 2.1 - v * 5) * Math.PI)), 0.4);
    if (kind === 'panels') return -e * 0.006 * (bump(v, 0.34, 0.012) + bump(v, 0.66, 0.012));
    return 0;
  }

  // one front seat with its hip point at the origin, floor h below it; q = +1 when the door is on the right
  function seat(kind, st, m, h, q) {
    const shell = kind === 'bucket' || kind === 'carbonshell', sporty = shell || kind === 'sport' || kind === 'stock' && st.sport && st.era > 0, old = st.era === 0 && kind === 'stock';
    const bol = { comfort: 0.055, sport: 0.085, bucket: 0.1, carbonshell: 0.11 }[kind] ?? (sporty ? 0.07 : old ? 0.012 : 0.04);
    const half = shell ? 0.255 : kind === 'comfort' ? 0.268 : 0.258, top = shell ? 0.84 : sporty && !old ? 0.64 : old ? 0.54 : 0.63, lean = shell ? 0.27 : old ? 0.24 : 0.34;
    const pat = m.quilted ? 'quilt' : old ? 'pleats' : kind === 'comfort' ? 'bars' : st.era === 1 ? 'pleats' : sporty ? 'panels' : 'bars';
    const mid = [], edge = [], hard = [], black = [], thread = [], chrome = [], sh = [], piping = [];
    const cl = Math.cos(lean), sl = Math.sin(lean), T1 = (z, y, x) => [-0.12 - y * sl + x * cl, 0.02 + y * cl + x * sl, z];     // back
    const pit = shell ? 0.17 : 0.1, cp = Math.cos(pit), sp = Math.sin(pit), T2 = (z, y, x) => [-0.14 + y * cp - x * sp, 0.0 + y * sp + x * cp, z];     // cushion: y runs forward, x up

    const wBack = v => half * (shell ? 0.9 + 0.17 * bump(v, 0.62, 0.17) - 0.38 * step(0.74, 0.97, v) : old ? 1 - 0.06 * v : 0.95 + 0.05 * bump(v, 0.45, 0.3) - (sporty ? 0.2 : 0.13) * step(0.72, 1, v));
    const back = pillow({ h: top, w: wBack, b: v => shell ? 0.012 : 0.075 - 0.025 * v, at: T1, pow: shell ? 14 : 9,
      f: (u, v) => 0.055 + 0.018 * bump(v, 0.3, 0.2) + bol * step(0.55, 0.9, Math.abs(u)) * bump(v, 0.42, shell ? 0.36 : 0.3) * (1 - 0.35 * step(0.92, 1, Math.abs(u))) - seam(u) + pattern(pat, u, v) + (shell ? 0.03 * step(0.78, 0.9, v) * step(0.6, 0.3, Math.abs(u)) : 0) });
    const cush = pillow({ h: 0.52, w: v => half * (1 + 0.03 * v), b: () => 0.05, at: T2, pow: 10,
      f: (u, v) => 0.085 + 0.014 * v - 0.02 * bump(v, 0.25, 0.25) + bol * 0.75 * step(0.55, 0.9, Math.abs(u)) * (0.6 + 0.4 * v) * step(1.02, 0.86, v) - seam(u) + pattern(pat === 'panels' ? 'panels' : pat, u, v) });
    mid.push(back.mid, cush.mid); edge.push(...back.edge, ...cush.edge, cush.back);
    (shell ? sh : old ? edge : st.era < 2 ? edge : black).push(back.back);
    const nb = [cl, sl, 0], nc = [-sp, cp, 0];
    if (!old || m.quilted) for (const s of [-1, 1]) for (const d of [0.012, -0.012]) { thread.push(stitches(back.line(s * (0.63 + d * 1.6), 0.06, shell ? 0.8 : 0.93), nb)); thread.push(stitches(cush.line(s * (0.63 + d * 1.6), 0.05, 0.94), nc)); }
    if (pat === 'panels') for (const v of [0.34, 0.66]) for (const p of [back, cush]) thread.push(stitches(range(24, t => p.line(lerp(-0.56, 0.56, t), v + 0.016, v + 0.016, 1)[0]), p === back ? nb : nc));
    if (sporty) for (const s of [-1, 1]) piping.push(tube(back.line(s * 0.955, 0.08, 0.9, 24), 0.0028, 40));

    if (!shell && !(old && st.y < 1968)) {   // headrest on two posts
      const hy = top + (sporty ? 0.05 : 0.07), hh = kind === 'comfort' ? 0.21 : 0.175, hw = kind === 'comfort' ? 0.15 : 0.125;
      const hr = pillow({ h: hh, w: v => hw * (1 - 0.12 * step(0.6, 1, v) - 0.06 * step(0.4, 0, v)), b: () => 0.035, pow: 5, at: (z, y, x) => T1(z, hy + y, x + 0.005), f: (u, v) => 0.05 + 0.012 * bump(v, 0.55, 0.4) + (kind === 'comfort' ? 0.04 * step(0.6, 0.95, Math.abs(u)) : 0) - seam(u) * 0.6 }, 22);
      mid.push(hr.mid); edge.push(...hr.edge, hr.back);
      for (const s of [-1, 1]) { chrome.push(rod(T1(s * 0.055, top - 0.06, 0.012), T1(s * 0.055, hy + 0.04, 0.012), 0.0065, 14)); black.push(rod(T1(s * 0.055, top - 0.015, 0.012), T1(s * 0.055, top + 0.012, 0.012), 0.013, 16)); thread.push(stitches(hr.line(s * 0.66, 0.1, 0.9, 16), nb)); }
    }
    if (shell) {
      // one-piece shell with shoulder wings, harness slots and side mounts
      const o = range(30, t => { const v = t; return [wBack(v) + 0.022 + (v > 0.4 && v < 0.8 ? 0.012 : 0), v * top * 1.02]; });
      const out = d => [...[-1, 1].map(s => sheet(o.map(p => range(7, k => T1(s * p[0] * lerp(0.0, 1, k), p[1], -0.022 - d + (s ? 0.07 * Math.pow(k, 5) : 0))))))];
      sh.push(...out(0.0), ...[-1, 1].map(s => sheet(range(18, t => range(6, k => { const p = T2(s * (half + 0.022 + 0.008 * k / 5), t * 0.46, -0.05 + k / 5 * (0.17 + 0.05 * Math.sin(t * Math.PI))); return p; })))), sheet(range(12, t => range(9, k => T2(lerp(-half - 0.022, half + 0.022, k), t * 0.5, -0.052)))));
      for (const s of [-1, 1]) black.push(at(slab(0.075, 0.02, 0.009, 0.004), 0, 0).rotateY(HALF).rotateY(Math.PI).rotateZ(lean).translate(...T1(s * 0.082, top * 0.74, 0.082)));
      for (const s of [-1, 1]) hard.push(box(0.4, 0.09, 0.006, 0.08, -h * 0.5 - 0.02, s * (half + 0.03), 0, 0, 0, 0.002));
    } else {
      // plastic side trim with the adjustment controls, facing the door
      black.push(soften(box(0.46, 0.07, 0.03, 0.09, -0.045, q * (half + 0.004), 0, 0, 0.08, 0.02)), box(0.42, 0.05, 0.022, 0.09, -0.05, -q * (half + 0.002), 0, 0, 0.08, 0.015));
      if (st.era >= 2) { chrome.push(soften(box(0.085, 0.017, 0.013, 0.12, -0.035, q * (half + 0.024), 0, 0, 0.08, 0.006)), soften(box(0.017, 0.06, 0.013, 0.045, -0.03, q * (half + 0.024), 0, 0, 0.25, 0.006)), rod([0.2, -0.032, q * (half + 0.016)], [0.2, -0.032, q * (half + 0.028)], 0.014, 20)); }
      else black.push(rod([-0.1, -0.02, q * half], [-0.1, -0.02, q * (half + 0.03)], 0.034, 24), box(0.14, 0.016, 0.014, 0.16, -0.04, q * (half + 0.02), 0, 0, 0.12, 0.005));
      if (!old) black.push(sheet(range(8, t => range(6, k => T1(lerp(-0.17, 0.17, k), lerp(0.08, 0.3, t), -0.08 + 0.02 * t - 0.012 * Math.sin(Math.PI * t))))));     // map pocket
    }
    for (const s of [-1, 1]) hard.push(box(0.6, 0.026, 0.04, 0.1, -h + 0.02, s * 0.19, 0, 0, 0, 0.004), box(0.07, Math.max(0.04, h - 0.08), 0.03, 0.3, -h / 2 - 0.03, s * 0.19), box(0.07, Math.max(0.04, h - 0.08), 0.03, -0.08, -h / 2 - 0.03, s * 0.19));
    return group(mesh(mid, m.seatMid), mesh(edge, m.seat), mesh(thread, m.stitch), piping.length && mesh(piping, m.stitch), sh.length && mesh(sh, kind === 'carbonshell' ? m.carbon : m.shell), mesh(black, m.plastic), chrome.length && mesh(chrome, m.chrome), mesh(hard, m.dark));
  }

  /* ---------- steering wheel, built facing +z, turned to the driver by build() ---------- */

  function badge(st, car) {
    const name = car.make.replace(/[^A-Za-z ]/g, ' ').trim(), short = name.length <= 5 ? name : name.split(/\s+/).length > 1 ? name.split(/\s+/).map(w => w[0]).join('') : name.slice(0, 3);
    return canvasTex(256, 256, g => {
      const b = g.createRadialGradient(110, 90, 10, 128, 128, 128); b.addColorStop(0, '#3a4049'); b.addColorStop(1, '#0b0d10');
      g.fillStyle = b; g.fillRect(0, 0, 256, 256); g.strokeStyle = '#c9ced5'; g.lineWidth = 7; g.beginPath(); g.arc(128, 128, 112, 0, 7); g.stroke();
      g.fillStyle = '#e9edf2'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 ${short.length > 4 ? 60 : short.length > 2 ? 84 : 118}px Rajdhani, Inter, sans-serif`; g.fillText(short.toUpperCase(), 128, 136, 196);
    });
  }

  function steering(cfg, st, m, car) {
    const k = cfg.steering, old = st.era === 0, stock = k === 'stock', R = { deepdish: 0.175, sport: 0.18 }[k] || (old ? 0.2 : st.era === 1 ? 0.19 : st.truck ? 0.192 : 0.184);
    const flat = k === 'sport' || stock && st.flat, thick = k === 'deepdish' ? [0.0145, 0.0145] : stock && old ? [0.0095, 0.0105] : st.era === 1 && stock ? [0.013, 0.014] : [0.0155, 0.0175];
    const out = [], add = (g, mat) => { if (g && (!Array.isArray(g) || g.length)) out.push(mesh(Array.isArray(g) ? g : [g], mat)); };
    const lit = [], thread = [], keys = [];

    // the rim: an oval section swept around, with thumb rests; o = its outline
    const rim = (pts, closed, mats, tk = thick, thumbs = true) => {
      const cv = new T.CatmullRomCurve3(pts.map(p => new T.Vector3(p[0], p[1], p[2] || 0)), closed, 'centripetal'), N = 168, M = 14, rows = [], L = [];
      for (let i = 0; i <= N; i++) {
        const t = i / N, p = cv.getPointAt(closed ? t % 1 : t), d = cv.getTangentAt(closed ? t % 1 : t), n = new T.Vector3(d.y, -d.x, 0).normalize(), a = Math.atan2(p.y, p.x);   // n points outward
        const out2 = n.dot(new T.Vector3(p.x, p.y, 0)) > 0 ? 1 : -1, th = thumbs ? 0.0045 * (bump(a, 0.62, 0.16) + bump(a, Math.PI - 0.62, 0.16)) : 0;
        rows.push(range(M + 1, q => { const b = q * Math.PI * 2, rx = tk[0] + th * Math.max(0, -Math.cos(b)); return [p.x + n.x * out2 * Math.cos(b) * rx, p.y + n.y * out2 * Math.cos(b) * rx, p.z + Math.sin(b) * (tk[1] + th * 0.5)]; }));
        L.push([[p.x - n.x * out2 * tk[0] * 1.02, p.y - n.y * out2 * tk[0] * 1.02, p.z + tk[1] * 0.25], [n.x * -out2, n.y * -out2, 0.3], a]);
      }
      const zone = a => { a = Math.abs(a); return a < 0.62 || a > Math.PI - 0.62 ? 1 : 0; }, parts = [[], []];
      let i0 = 0, z0 = zone(L[0][2]);
      for (let i = 1; i <= N; i++) { const z = zone(L[i][2]); if (z !== z0 || i === N) { parts[z0].push(sheet(rows.slice(i0, i + 1))); i0 = i; z0 = z; } }
      add(parts[0], mats[0]); add(parts[1], mats[1]);
      if (!closed) for (const e of [0, N]) add(new T.SphereGeometry(tk[1], 16, 10).translate(...cv.getPointAt(e / N).toArray()), mats[0]);
      if (m.sewn) { thread.push(stitches(L.map(l => l[0]), t => L[Math.round(t * N)][1], 0.0055)); }
      return cv;
    };
    const circle = f => range(41, t => { const a = t * Math.PI * 2, y = Math.sin(a) * R; return [Math.cos(a) * R, f ? y < -R * 0.8 ? -R * 0.8 - (y + R * 0.8) * -0.12 : y : y]; }).slice(0, 40);
    const grips = cfg.steeringMaterial === 'stock' || cfg.steeringMaterial === 'leather' ? [m.grip, st.era === 3 && !old ? m.gripPerf : m.grip] : [m.grip, m.grip];

    // a spoke: flat bar from the hub to the rim, widening at both ends
    const spoke = (a, w0, w1, z0, z1, r0, r1, th = 0.009) => {
      const n = [Math.cos(a), Math.sin(a)], s = [-n[1], n[0]];
      return sweep(range(12, t => (q, u) => { const r = lerp(r0, r1, t), w = lerp(w0, w1, t) * (0.72 + 0.28 * Math.pow(Math.abs(t * 2 - 1), 2)); return [n[0] * r + s[0] * q * w, n[1] * r + s[1] * q * w, lerp(z0, z1, t * t * (3 - 2 * t)) + u * th]; }), [[-1, -0.5], [-0.95, 0.35], [-0.6, 0.62], [0, 0.7], [0.6, 0.62], [0.95, 0.35], [1, -0.5]]);
    };
    // airbag cover: domed pad with outline r(a)
    const pad = (r, z, dome, mat, z1 = z - 0.03) => {
      add(soften(sheet(range(16, e => range(49, t => { const a = t * Math.PI * 2, q = r(a) * Math.pow(e, 0.8); return [Math.cos(a) * q, Math.sin(a) * q, z + dome * (1 - Math.pow(e, 5))]; })))), mat);
      add(sheet([0, 1].map(e => range(49, t => { const a = t * Math.PI * 2, q = r(a) * lerp(1, 0.9, e); return [Math.cos(a) * q, Math.sin(a) * q, lerp(z, z1, e)]; }))), m.plastic);
    };
    const emblem = (y, z, r) => { const e = new T.Mesh(new T.CircleGeometry(r, 40).translate(0, y, z + 0.0012), new T.MeshPhysicalMaterial({ map: badge(st, car), roughness: 0.3, metalness: 0.4, clearcoat: 1 })); out.push(e); add(ring(r, 0.0018).translate(0, y, z), m.chrome); };
    const pod = (s, list, x, y) => {      // buttons on the spokes
      add(at(slab(0.05, 0.043, 0.012, 0.006), s * x, y, -0.006), m.piano);
      list.forEach((n, i) => { const px = s * x + (i % 2 ? 0.0115 : -0.0115), py = y + (i < 2 ? 0.0095 : -0.0095); keys.push(at(slab(0.02, 0.0155, 0.004, 0.002, 0.0008), px, py, 0.0015)); lit.push([n, px, py, 0.0064, 0.0115]); });
      add(rod([s * x + s * 0.03, y - 0.006, 0.0], [s * x + s * 0.03, y + 0.006, 0.0], 0.0055, 16), m.chrome);
    };
    const paddles = (r = 0.12) => { for (const s of [-1, 1]) add(at(slab(0.052, 0.1, 0.016, 0.0035), 0, 0).rotateY(s * 0.12).translate(s * r, 0.034, -0.05), m.paddle); };

    if (k === 'yoke' || k === 'race') {
      if (k === 'race') rim([[-0.155, -0.075], [-0.168, 0.015], [-0.15, 0.092], [-0.08, 0.108], [0, 0.11], [0.08, 0.108], [0.15, 0.092], [0.168, 0.015], [0.155, -0.075], [0.09, -0.112], [0, -0.116], [-0.09, -0.112]], true, grips, [0.0155, 0.0175], false);
      else { rim([[-0.075, -0.118], [-0.15, -0.112], [-0.178, -0.03], [-0.174, 0.07], [-0.15, 0.104]], false, grips, [0.0165, 0.019], false); rim([[0.075, -0.118], [0.15, -0.112], [0.178, -0.03], [0.174, 0.07], [0.15, 0.104]], false, grips, [0.0165, 0.019], false); add(rod([-0.08, -0.118, 0], [0.08, -0.118, 0], 0.012, 14), m.grip); }
      const w = k === 'race' ? 0.265 : 0.27, h = k === 'race' ? 0.15 : 0.12, y = k === 'race' ? -0.004 : -0.035;
      add(at(slab(w, h, 0.03, 0.012, 0.004), 0, y, -0.012), m.carbon);
      add(at(frame(0.112, 0.062, 0.006, 0.006, 0.004), 0, y + 0.034, 0.002), m.plastic);
      const cols = ['#e5383b', '#22c55e', '#ffb703', '#3aa0ff', '#f1f3f5', '#ff6b00'];
      cols.forEach((c, i) => { const s = i % 2 ? 1 : -1, r = i >> 1; add(rod([s * 0.092, y + 0.045 - r * 0.036, 0.002], [s * 0.092, y + 0.045 - r * 0.036, 0.013], 0.0092, 20), m.key(c)); add(at(ring(0.0115, 0.0016, 24), s * 0.092, y + 0.045 - r * 0.036, 0.0045), m.metal); });
      for (const s of [-1, 1]) { add(at(disc(0.0145, 0.002, 0.017, 18, 0.012), s * 0.036, y - 0.028), m.metal); add(at(disc(0.0165, 0.002, 0.0065, 24), s * 0.036, y - 0.028), m.plastic); }
      out.lcd = { w: 0.098, h: 0.048, y: y + 0.034, z: 0.0055 };
      paddles(0.1);
      add([rod([0, 0, -0.07], [0, 0, -0.012], 0.03, 28), disc(0.042, -0.05, -0.036)], m.metal);
    } else if (k === 'deepdish') {
      rim(circle(false), true, [m.grip, m.grip], thick, false);
      for (const a of [0, Math.PI, -Math.PI / 2]) {
        const n = [Math.cos(a), Math.sin(a)], s = [-n[1], n[0]], zz = r => -0.072 * (1 - Math.pow(clamp((r - 0.05) / (R - 0.06), 0, 1), 1.7));
        for (const e of [-1, 1]) add(sweep(range(14, t => (q, u) => { const r = lerp(0.03, R, t), c = e * lerp(0.02, 0.0125, t); return [n[0] * r + s[0] * (c + q), n[1] * r + s[1] * (c + q), zz(r) + u]; }), [[-0.0062, -0.0016], [-0.0062, 0.0016], [0.0062, 0.0016], [0.0062, -0.0016]]), m.metal);
        for (const r of [0.05, 0.1, 0.145]) add(sweep([-1, 1].map(e => (q, u) => [n[0] * (r + q) + s[0] * e * 0.014, n[1] * (r + q) + s[1] * e * 0.014, zz(r) + u]), [[-0.006, -0.0015], [-0.006, 0.0015], [0.006, 0.0015], [0.006, -0.0015]]), m.metal);
      }
      add(disc(0.045, -0.075, -0.069, 40), m.metal);
      for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; add(disc(0.0042, -0.069, -0.0655, 6).translate(Math.cos(a) * 0.036, Math.sin(a) * 0.036, 0), m.dark); }
      add([disc(0.026, -0.07, -0.056, 32, 0.023), rod([0, 0, -0.13], [0, 0, -0.075], 0.036, 28)], m.plastic); emblem(0, -0.056, 0.02);
    } else if (stock && old) {
      rim(circle(false), true, cfg.steeringMaterial === 'stock' && !['ferrari', 'porsche', 'shelby', 'jaguar', 'aston martin', 'alfa romeo', 'lotus'].includes(st.mk) ? [m.bakelite, m.bakelite] : cfg.steeringMaterial === 'stock' ? [m.wood, m.wood] : grips, thick, false);
      const three = st.sport || st.hash % 3 === 0;
      for (const a of three ? [0, Math.PI, -Math.PI / 2] : [-0.12, Math.PI + 0.12]) {
        add(spoke(a, three ? 0.017 : 0.011, three ? 0.012 : 0.009, -0.045, 0, 0.03, R, 0.0035), m.metalB);
        if (three) for (let i = 0; i < 3; i++) add(disc(0.0062 - i * 0.0008, -0.05, 0.004, 18).translate(Math.cos(a) * (0.075 + i * 0.032), Math.sin(a) * (0.075 + i * 0.032), -0.022 + i * 0.011), m.black);
      }
      if (!three) add(ring(R * 0.62, 0.0032, 60).translate(0, 0, -0.03), m.chrome);
      pad(() => 0.042, -0.04, 0.012, m.plastic); emblem(0, -0.028, 0.022);
    } else if (stock && st.era === 1) {
      rim(circle(false), true, grips);
      const box4 = ['mercedes-benz', 'volvo', 'audi', 'saab', 'volkswagen', 'toyota', 'nissan', 'lexus', 'cadillac', 'lincoln', 'lada', 'peugeot', 'citroen'].includes(st.mk);
      for (const a of box4 ? [-0.18, Math.PI + 0.18, -1.05, -Math.PI + 1.05] : [0.02, Math.PI - 0.02, -Math.PI / 2]) add(spoke(a, box4 ? 0.019 : 0.024, box4 ? 0.017 : 0.019, -0.03, 0, 0.03, R, 0.012), m.plastic);
      pad(a => { const c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)); return box4 ? 1 / Math.pow(Math.pow(c / 0.085, 5) + Math.pow(s / 0.058, 5), 1 / 5) : 1 / Math.pow(Math.pow(c / 0.062, 4) + Math.pow(s / 0.056, 4), 1 / 4); }, -0.024, 0.014, m.soft); emblem(0, -0.0095, 0.019);
    } else {
      // airbag wheel; modern ones have buttons, paddles and a metal trim on the spokes
      rim(circle(flat), true, grips);
      const mod = st.era === 3 || k === 'sport', four = stock && !st.sport && !mod && st.hash % 2 === 0, shape = ['bmw', 'mazda', 'porsche', 'mini', 'aston martin', 'lotus'].includes(st.mk) ? 'round' : ['audi', 'lamborghini', 'seat', 'cupra', 'alfa romeo', 'lexus'].includes(st.mk) ? 'shield' : 'box', bm = mod ? m.piano : m.plastic;
      for (const s of [-1, 1]) add(spoke(s > 0 ? 0.03 : Math.PI - 0.03, 0.03, 0.026, -0.018, -0.002, 0.04, R - 0.005, 0.014), m.plastic);
      if (four) for (const a of [-1.12, -Math.PI + 1.12]) add(spoke(a, 0.018, 0.017, -0.024, -0.002, 0.04, R, 0.012), m.plastic);
      else {
        const rl = flat ? R * 0.83 : R; add(spoke(-Math.PI / 2, mod ? 0.034 : 0.026, mod ? 0.028 : 0.021, -0.024, -0.002, 0.045, rl, 0.012), m.plastic);
        for (const s of [-1, 1]) add(sweep(range(10, t => (q, u) => [s * lerp(0.03, 0.0235, t) + q, -lerp(0.062, rl - 0.012, t), lerp(-0.012, 0.0045, t) + u]), [[-0.004, 0], [-0.003, 0.0028], [0.003, 0.0028], [0.004, 0]]), mod && st.sport ? m.carbon : m.metalB);
      }
      const R0 = { round: a => 0.06 + 0.004 * Math.cos(2 * a), shield: a => { const c = Math.abs(Math.cos(a)), s = Math.sin(a); return 1 / Math.pow(Math.pow(c / (0.072 + 0.014 * s), 3.2) + Math.pow(Math.abs(s) / (s > 0 ? 0.05 : 0.068), 3.2), 1 / 3.2); }, box: a => { const c = Math.abs(Math.cos(a)), s = Math.sin(a); return 1 / Math.pow(Math.pow(c / (0.078 + 0.008 * s), 3.6) + Math.pow(Math.abs(s) / (s > 0 ? 0.052 : 0.06), 3.6), 1 / 3.6); } }[shape];
      pad(R0, -0.008, 0.014, m.soft);
      if (m.sewn && st.era === 3) thread.push(stitches(range(60, t => { const a = lerp(-0.5, Math.PI + 0.5, t), q = R0(a) * 0.93; return [Math.cos(a) * q, Math.sin(a) * q, 0.0033]; }), [0, 0, 1]));
      emblem(0.002, 0.0066, 0.0205);
      if (mod || st.era === 2 && st.lux) { pod(-1, ['plus', 'voice', 'minus', 'menu'], 0.112, 0.006); pod(1, ['prev', 'next', 'phone', 'vol'], 0.112, 0.006); }
      if (st.auto && (st.sport || mod && !st.min)) paddles();
      if (k === 'sport') add(tube(range(9, t => { const a = Math.PI / 2 + (t - 0.5) * 0.12; return [Math.cos(a) * R, Math.sin(a) * R, 0]; }), 0.0184, 10), m.stitch);
      if (st.sup && mod) { add([disc(0.0125, -0.002, 0.012, 28).translate(-0.052, -0.066, 0)], m.key('#c1121f')); add(ring(0.0145, 0.0018, 28).translate(-0.052, -0.066, 0.004), m.metal); }
      void bm;
    }
    if (keys.length) add(keys, m.keycap);
    if (thread.length) add(thread, m.stitch);
    if (lit.length) out.push(new T.Mesh(decals(lit), m.icons));
    const g = group(...out);
    g.lcd = out.lcd;
    return g;
  }

  /* ---------- the whole cabin ---------- */

  function build(three, c, cfg, o) {
    T = three;
    S.setThree(T);
    const l = layout(c), s = o.rhd ? 1 : -1, car = c.car, st = style(car, cfg), col = k => interiorColor(car, cfg, k), out = [], two = T.DoubleSide, std = q => new T.MeshStandardMaterial({ side: two, ...q });
    const strip = cfg.weight === 'stripped', dashHex = col('dashColor'), mk = S.make, kinds = { stock: st.era === 0 ? 'vinyl' : 'softtouch', leather: 'leather', alcantara: 'alcantara', carbon: 'carbon' };
    const trimKind = cfg.trim === 'stock' ? st.wood ? 'wood' : st.era === 0 ? 'bodymetal' : st.lux || st.sport && st.era === 3 ? st.hash % 3 ? 'aluminum' : 'carbon' : st.era === 3 ? 'piano' : 'plastic' : cfg.trim === 'matte' ? 'plastic' : cfg.trim;
    const seatKind = { stock: st.era === 0 ? 'vinyl' : st.lux || car.hp > 300 && st.era > 1 ? 'leather' : 'fabric', quilted: 'leather' }[cfg.seatMaterial] || cfg.seatMaterial;
    const midKind = { leather: st.era >= 2 && cfg.seatMaterial !== 'quilted' ? 'perforated' : 'leather' }[seatKind] || seatKind;
    const thread = cfg.stitchColor === 'factory' ? st.sport && st.era >= 2 ? '#b3202a' : '#8b8f96' : cfg.stitchColor, paintMat = () => new T.MeshPhysicalMaterial({ color: o.paint, roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.04, side: two });
    const seatHex = col('seatColor'), lower = new T.Color(dashHex).multiplyScalar(0.72), accent = ['#38b6ff', '#ff6a3d', '#6ee7a8', '#ffb347', '#9fb8ff'][st.hash % 5];
    const m = {
      seat: mk(seatKind, seatHex), seatMid: mk(midKind, seatHex), quilted: cfg.seatMaterial === 'quilted', stitch: std({ color: thread, roughness: 0.55 }),
      dash: mk(kinds[cfg.dashMaterial], dashHex), soft: mk(cfg.dashMaterial === 'stock' ? 'softtouch' : kinds[cfg.dashMaterial], dashHex), lower: mk('plastic', lower), door: mk(kinds[cfg.dashMaterial], dashHex),
      grip: mk({ stock: st.era === 0 ? 'vinyl' : 'leather' }[cfg.steeringMaterial] || cfg.steeringMaterial, col('steeringColor')), gripPerf: mk('perforated', col('steeringColor')), bakelite: new T.MeshPhysicalMaterial({ color: st.hash % 4 ? '#141416' : '#d9cfb4', roughness: 0.3, clearcoat: 0.8, side: two }), wood: mk('wood'),
      trim: cfg.trim === 'paint' || trimKind === 'bodymetal' ? paintMat() : mk(trimKind, trimKind === 'plastic' ? '#2a2b2f' : '#ffffff'),
      floor: strip ? std({ color: o.paint, roughness: 0.5, metalness: 0.2 }) : mk('carpet', new T.Color(col('carpetColor')).multiplyScalar(1.3)), mat: mk('carpet', new T.Color(col('carpetColor')).multiplyScalar(0.8)), roof: strip ? std({ color: o.paint, roughness: 0.5, metalness: 0.2 }) : mk(st.sport && st.era === 3 ? 'alcantara' : 'headliner', new T.Color(col('headlinerColor')).lerp(new T.Color('#ffffff'), 0.1)),
      belt: mk('webbing', col('beltColor')), harness: mk('webbing', cfg.harnessColor), cage: new T.MeshPhysicalMaterial({ color: cfg.cageColor, roughness: 0.35, clearcoat: 0.8, side: two }),
      plastic: mk('plastic', '#17181b'), black: std({ color: '#050506', roughness: 0.9 }), shell: new T.MeshPhysicalMaterial({ color: '#0c0d0f', roughness: 0.3, clearcoat: 1, side: two }), carbon: mk('carbon'), piano: mk('piano'), rubber: mk('rubber'),
      metal: mk('aluminum'), metalB: mk('aluminum'), chrome: mk('chrome'), dark: mk('darkmetal'), paddle: st.lux || st.sup ? mk('carbon') : mk('aluminum'), keycap: std({ color: '#1c1e22', roughness: 0.55 }), red: std({ color: '#b3111c', roughness: 0.35 }),
      icons: new T.MeshStandardMaterial({ color: '#c9d0d8', emissive: '#ffffff', emissiveMap: icons(), map: icons(), emissiveIntensity: 0.5, transparent: true, depthWrite: false, roughness: 0.6 }),
      glow: std({ color: cfg.ambientColor, emissive: cfg.ambientColor, emissiveIntensity: 3 }), body: std({ color: o.paint, roughness: 0.45, metalness: 0.2 }), glass: mk('glass'),
      sewn: st.era >= 2 || cfg.steeringMaterial !== 'stock', key: hex => std({ color: hex, roughness: 0.4 })
    };
    const add = (g, mat) => { if (!g || Array.isArray(g) && !g.length) return null; const q = g.isObject3D ? g : mesh(Array.isArray(g) ? g : [g], mat); out.push(q); return q; };
    const dz = l.side, xb = l.back, sew = m.sewn && cfg.dashMaterial !== 'carbon' || ['leather', 'alcantara'].includes(cfg.dashMaterial), live = { needles: [], pedals: [] }, lit = [], keys = [], glowLines = [], threads = [];
    // inner side of the body at (x, y)
    const wall = (x, y, d = 0) => { const w = range(9, t => c.sm.side(x + lerp(-0.2, 0.2, t), y)).filter(v => v !== null).sort((a, b) => a - b), v = w.length ? w[w.length >> 2] : c.W - 0.06; return clamp(v - 0.045, 0.34, c.W) - d; };

    /* floor, tunnel, firewall, back wall */
    add([sheet([[xb, l.floor, 0], [l.dash + 0.36, l.floor, 0], [l.dash + 0.46, l.floor + 0.05, 0], [l.dash + 0.62, l.floor + 0.26, 0]].map(p => range(17, t => [p[0], p[1], lerp(-dz, dz, t)])))], m.floor);
    add(sweep(range(17, t => (q, u) => [lerp(xb, l.dash + 0.45, t), l.floor + u, q]), range(15, t => { const a = t * Math.PI; return [-Math.cos(a) * 0.15, Math.pow(Math.sin(a), 0.6) * 0.17]; })), m.floor);
    add([sheet([[l.dash + 0.62, l.floor + 0.24], [l.dash + 0.6, l.top + 0.02]].map(p => range(5, t => [p[0], p[1], lerp(-dz, dz, t)])))], m.black);
    // wheel housings where the wheels reach into the cabin
    for (const w of [c.fw, c.rw]) if (w.x - w.r < l.dash + 0.66 && w.x + w.r > xb) {      // only the part above the floor and behind the wheel, so nothing shows outside
      const r = w.r + 0.035, a0 = Math.asin(clamp((l.floor - w.y) / r, -0.6, 0.9)), z0 = Math.min(w.z0 - 0.05, dz - 0.05), z1 = Math.max(z0 + 0.03, Math.min(dz, w.z1 - 0.06)), arc = z => range(33, t => { const a = lerp(a0, Math.PI - a0, t); return [w.x + Math.cos(a) * r, w.y + Math.sin(a) * r, z]; });
      add([-1, 1].flatMap(q => [sheet([arc(q * z0), arc(q * z1)]), sheet([arc(q * z0), arc(q * z0).map(p => [p[0], l.floor, p[2]])])]), strip ? m.black : m.floor);
    }
    if (!strip && cfg.weight === 'stock') for (const q of [-1, 1]) {   // floor mats with a bound edge
      const mx = l.dash + 0.02, g = slab(0.56, 0.44, 0.05, 0.006, 0.002).rotateX(-Math.PI / 2).translate(mx, l.floor + 0.006, q * l.z * 1.02);
      add([g], m.mat);
      add([tube(outline(0.56, 0.44, 0.05).getPoints(8).map(p => [mx + p.x, l.floor + 0.013, q * l.z * 1.02 + p.y]), 0.0045, 90, true)], m.stitch);
    }
    add([sheet([[xb + 0.04, l.floor], [xb - 0.06, l.top + 0.02]].map(p => range(9, t => [p[0], p[1], lerp(-dz, dz, t)])))], strip ? m.body : m.floor);

    /* headliner, visors, mirror; the pillars are the car's own, lined by the viewer */
    const rx1 = Math.min(c.roof.x1, l.dash + 0.28), rx0 = c.roof.x0, rz = Math.min(c.roof.z, dz - 0.02), roof = car.body !== 'roadster' && !l.open;
    if (roof) {
      const ceil = (x, z) => Math.min(l.roofY, Math.max(l.roofY - 0.1, (c.top(x, z) ?? c.roof.y) - 0.035));
      const edge = x => clamp(wall(clamp(x, rx0, rx1), l.roofY - 0.075, 0.0), 0.35, dz + 0.04);
      // the front edge follows the windscreen frame: it ends where the roof starts to slope, so that no corner hangs into the view
      const until = z => { let x = rx1 + 0.03; while (x > rx1 - 0.45 && (c.top(x - 0.03, z) ?? c.roof.y) - 0.035 < l.roofY - 0.06) x -= 0.02; return x; }, fx = until(0), back = Math.max(0.12, fx - Math.min(until(0.85 * edge(rx1)), until(-0.85 * edge(rx1))));
      m.roof.side = T.FrontSide;      // seen from below only, its edge must not show through the side windows
      add([sheet(range(30, t => range(41, q => { const u = 1 - q * 2, x = lerp(rx0 - 0.05, fx, t) - step(0.6, 1, t) * back * u * u, e = edge(x), z = u * e, drop = Math.pow(Math.abs(u), 9) * (0.07 - 0.05 * step(0.45, 0.8, t)) + (t > 0.97 ? 0.012 : 0); const y = ceil(clamp(x, rx0, rx1), z * 0.94) - drop, w = Math.min(...[-0.06, 0, 0.06].map(a => c.sm.side(x + a, y + 0.01)).filter(v => v > 0.35), 9) - 0.035; return [x, y, clamp(z, -w, w)]; })))], m.roof);
      for (const q of [-1, 1]) if (!strip) {
        // sun visor, clip and vanity lid; grab handle over the door
        const vx = rx1 - 0.075, vy = ceil(vx, l.z) - 0.02;
        add([soften(at(slab(0.35, 0.145, 0.03, 0.01, 0.005), 0, 0)).rotateY(HALF).rotateZ(-1.52 + Math.atan((ceil(vx + 0.07, l.z) - ceil(vx - 0.07, l.z)) / 0.14)).translate(vx, vy + 0.014, q * l.z)], m.roof);
        add([rod([rx1 - 0.012, vy + 0.004, q * (l.z + 0.16)], [rx1 - 0.012, vy + 0.004, q * (l.z - 0.17)], 0.0045, 10)], m.dark);
        if (car.body !== 'supercar' && st.era > 0) { const gx = l.hip + 0.2, gy = l.roofY - 0.085, gz = edge(gx) - 0.012; add([tube([[gx - 0.09, gy + 0.012, q * gz], [gx - 0.075, gy - 0.022, q * (gz - 0.028)], [gx, gy - 0.028, q * (gz - 0.034)], [gx + 0.075, gy - 0.022, q * (gz - 0.028)], [gx + 0.09, gy + 0.012, q * gz]], 0.0085, 40)], m.plastic); }
      }
      // mirror on its stalk, overhead console with lamps and switches
      const mx = rx1 + 0.0, my = l.roofY - 0.085;
      add([rod([mx + 0.05, l.roofY - 0.012, 0], [mx + 0.012, my + 0.01, 0], 0.009, 14, 0.007), at(new T.SphereGeometry(0.013, 16, 12), mx + 0.012, my, 0)], m.plastic);
      add([soften(face(slab(0.235, 0.066, 0.028, 0.02, 0.006), mx + 0.012, my, 0, -0.14, s * 0.22))], m.plastic);
      const mir = new T.Mesh(new T.ShapeGeometry(outline(0.222, 0.053, 0.022)), new T.MeshStandardMaterial({ color: '#dfe5ea', metalness: 1, roughness: 0.02 }));
      { const p = mir.geometry.attributes.position, u = mir.geometry.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, 0.5 - p.getX(i) / 0.222, 0.5 + p.getY(i) / 0.053); }
      face(mir.geometry, mx - 0.0155, my, 0, -0.14, s * 0.22);
      mir.name = 'mirror'; live.mirror = mir; out.push(mir);
      if (!strip && st.era > 0) {
        const cx = rx1 - 0.14, cy = ceil(cx, 0) - 0.004, up = g => g.rotateX(Math.PI / 2).rotateY(-Math.PI / 2);     // faces down
        add([up(slab(0.115, 0.15, 0.025, 0.014, 0.004)).translate(cx, cy, 0)], st.lux ? m.piano : m.plastic);
        const lens = std({ color: '#f4efe2', emissive: '#ffe9c4', emissiveIntensity: 0.35, roughness: 0.3 });
        add([-1, 1].map(q => up(slab(0.034, 0.05, 0.01, 0.004, 0.001)).translate(cx, cy - 0.0155, q * 0.03)), lens);
        add([-1, 0, 1].map(q => up(slab(0.018, 0.013, 0.004, 0.003, 0.001)).translate(cx - 0.045, cy - 0.016, q * 0.028)), m.keycap);
      }
    } else {
      const fx = Math.min(c.cowl - 0.45, l.dash + 0.2);
      const mx = fx + 0.05, my = c.roof.y - 0.1; add([soften(face(slab(0.22, 0.06, 0.026, 0.02, 0.006), mx, my, 0, -0.1, s * 0.22)), rod([mx + 0.06, my - 0.1, 0], [mx + 0.01, my, 0], 0.007, 12)], m.plastic);
    }

    /* doors: every zone is its own surface */
    const x0 = xb, x1 = l.dash + 0.32, hgt = l.top - l.floor;
    for (const q of [-1, 1]) {
      const p = (x, y, d = 0) => [x, y, q * Math.min(wall(x, y), dz + 0.035) - q * d], driver = q === s;
      if (strip) {
        add([sheet(range(9, v => range(13, t => p(lerp(x0, x1, t), lerp(l.floor, l.top, v)))))], m.body);
        add([rod(p(l.hip + 0.1, l.floor + 0.12, 0.02), p(l.dash + 0.05, l.top - 0.08, 0.02), 0.014, 16), rod(p(l.hip + 0.1, l.top - 0.08, 0.02), p(l.dash + 0.05, l.floor + 0.12, 0.02), 0.014, 16)], m.metal);
        add([tube(range(7, t => p(l.dash - 0.33 + 0.16 * t, l.top - 0.12 - 0.02 * Math.sin(t * Math.PI), 0.018 + 0.02 * Math.sin(t * Math.PI))), 0.008, 20)], m.red);
      } else {
        const ex = l.hip - 0.12, fx = l.dash + 0.02, arm = 0.52, y = v => l.floor + v * hgt, rise = x => 0.05 * step(ex, fx + 0.1, x);
        const zone = (v0, v1, f, mat, nv = 10, a = x0, b = x1) => add([sheet(range(nv, v => range(45, t => { const x = lerp(a, b, t), u = lerp(v0, v1, v); return p(x, y(u) + rise(x) * hgt * step(0.15, 0.6, u), f(v, x, u)); })))], mat);
        const pocket = x => step(ex + 0.02, ex + 0.12, x) * step(fx + 0.12, fx + 0.02, x);
        zone(0, 0.36, (v, x) => 0.018 + 0.02 * Math.sin(v * Math.PI) + pocket(x) * 0.045 * step(0.05, 0.3, v) * step(1, 0.72, v), m.lower, 16);       // lower panel with the pocket
        zone(0.36, 0.49, (v, x) => 0.03 + 0.008 * Math.sin(v * Math.PI), m.seat, 8);
        zone(0.49, 0.6, (v, x) => 0.03 + (0.052 * step(ex - 0.06, ex + 0.1, x) * step(fx + 0.02, fx - 0.16, x)) * Math.sin(Math.min(1, v * 1.25) * Math.PI * 0.62) * (v > 0.94 ? 0.8 : 1), m.door, 12);    // armrest
        zone(0.605, 0.76, (v, x) => 0.032 + 0.007 * Math.sin(v * Math.PI), cfg.seatMaterial === 'stock' ? m.seatMid : m.seat, 8);
        zone(0.765, 0.8, () => 0.04, m.trim, 3);                                                                            // trim strip
        zone(0.805, 1.0, (v, x) => 0.034 + 0.022 * Math.sin(v * Math.PI * 0.75) + (v > 0.93 ? -0.02 * (v - 0.93) / 0.07 : 0), m.dash, 12);          // shoulder
        add([sheet([1.0, 1.02].map((v, i) => range(45, t => { const x = lerp(x0, x1, t); return p(x, y(1) + rise(x) * hgt - i * 0.004, 0.018 - i * 0.03); })))], m.rubber);
        if (sew) threads.push(stitches(range(40, t => { const x = lerp(x0 + 0.05, x1 - 0.05, t); return p(x, y(0.845) + rise(x) * hgt, 0.0465); }), [0, 0.3, -q]), stitches(range(30, t => { const x = lerp(ex + 0.05, fx - 0.12, t); return p(x, y(0.575) + rise(x) * hgt, 0.0815); }), [0, 0.8, -q]));
        // pull handle, inside handle in its bowl, window and mirror switches
        const hx = l.dash - 0.22, hy = y(0.7) + rise(hx) * hgt;
        add([soften(at(slab(0.125, 0.046, 0.021, 0.004, 0.002), 0, 0)).rotateY(q > 0 ? Math.PI : 0).translate(...p(hx, hy, 0.041))], m.black);
        add([sweep(range(10, t => (a, b) => { const x = hx + 0.045 - 0.1 * t, k = p(x, hy, 0.047 + 0.012 * Math.sin(t * Math.PI * 0.8)); return [k[0], k[1] + a, k[2] - q * b]; }), [[-0.009, 0], [-0.008, 0.004], [0, 0.0055], [0.008, 0.004], [0.009, 0]]).flat()].flat(), m.chrome);
        add([frame(0.128, 0.049, 0.022, 0.0025, 0.002).rotateY(q > 0 ? Math.PI : 0).translate(...p(hx, hy, 0.043))], m.chrome);
        const ax = l.dash - 0.36, ay = y(0.6) + rise(ax) * hgt + 0.003, az = p(ax, ay, 0.06)[2];
        if (st.era > 0) {
          add([soften(box(0.2, 0.008, 0.052, ax, ay, az, 0, 0, 0.06, 0.003))], st.lux ? m.piano : m.plastic);
          for (let i = 0; i < (driver ? 4 : 1); i++) keys.push(soften(box(0.026, 0.01, 0.018, ax - 0.045 + (i >> 1) * 0.036, ay + 0.007 + (i >> 1) * 0.002, az + (driver ? (i % 2 ? 0.012 : -0.012) : 0), 0, 0, 0.16, 0.003)));
          if (driver) { add([rod([ax + 0.062, ay + 0.002, az], [ax + 0.062, ay + 0.02, az], 0.0095, 22), rod([ax + 0.062, ay, az], [ax + 0.062, ay + 0.006, az], 0.0135, 22)], m.keycap); }
        } else { // window crank
          const k = p(ax, y(0.45), 0.045); add([rod(k, [k[0], k[1], k[2] - q * 0.02], 0.014, 18), rod([k[0], k[1], k[2] - q * 0.018], [k[0] - 0.09, k[1] - 0.03, k[2] - q * 0.03], 0.0055, 12), rod([k[0] - 0.09, k[1] - 0.03, k[2] - q * 0.025], [k[0] - 0.09, k[1] - 0.03, k[2] - q * 0.055], 0.0095, 16)], m.chrome);
        }
        glowLines.push(tube(range(20, t => { const x = lerp(l.hip - 0.1, x1 - 0.04, t); return p(x, y(0.7625) + rise(x) * hgt, 0.041); }), 0.0022, 60));
      }
      // speakers with a perforated grille
      const big = cfg.sound !== 'stock', R = big ? 0.082 : 0.066, sx = l.dash - 0.13, sy = l.floor + 0.19, sp = p(sx, sy, 0.062), flip = g => g.rotateY(q > 0 ? Math.PI : 0).translate(...sp);
      add([flip(ring(R, 0.0042, 48))], big ? m.metal : m.plastic);
      add([flip(disc(R, -0.03, 0.001, 40))], m.grille || (m.grille = std({ color: '#26282c', roughness: 0.7, metalness: 0.3, normalMap: null, map: S.once('grille', () => { const n = 26; return S.color(256, (u, v) => { const X = u * n, Y = v * n, w = Math.hypot((X + (Math.floor(Y) % 2) * 0.5) % 1 - 0.5, Y % 1 - 0.5) < 0.3 ? 12 : 150; return [w, w, w]; }); }) })));
      if (big) { add([flip(disc(R * 0.3, 0, 0.008, 32, R * 0.12))], m.metal); const tw = p(l.dash + 0.22, l.top + 0.035, 0.03); add([rod(tw, [tw[0] - 0.012, tw[1] + 0.002, tw[2] - q * 0.012], 0.022, 28)], m.metal); }
    }

    /* dashboard: one curved section swept across the car, cut into zones */
    const D = l.dash, ty = l.top + 0.01, cz = s * l.z, stack = st.min || st.era === 0 ? 0 : 1, flatDash = st.era === 0;
    const nz = 61, Z = range(nz, t => lerp(-1, 1, t)), end = z => { const e = Math.min(wall(D + 0.08, ty - 0.03), dz + 0.02); return z * e; };
    const prof = curve(flatDash
      ? [[Math.max(0.3, c.cowl - D - 0.04), 0.0], [0.2, 0.012], [0.07, 0.02], [0.0, 0.014], [-0.012, -0.012], [-0.004, -0.05], [-0.002, -0.1], [0.0, -0.15], [0.02, -0.19], [0.08, -0.215], [0.3, -0.22]]
      : [[Math.max(0.3, c.cowl - D - 0.04), 0.0], [0.24, 0.022], [0.1, 0.03], [0.012, 0.014], [-0.026, -0.018], [-0.018, -0.056], [-0.026, -0.098], [-0.036, -0.14], [-0.012, -0.21], [0.07, -0.285], [0.34, -0.31]]);
    const dashAt = (t, zt, lift = 0) => {
      const z = end(zt), [a, u] = prof(t), low = step(0.35, 0.62, t) * step(1.0, 0.8, t);
      const mid = stack * low * 0.05 * bump(z, 0, st.truck ? 0.2 : 0.16), wrap = 0.075 * Math.pow(Math.abs(zt), 6) * step(0.1, 0.35, t), pass = st.era >= 2 ? 0.014 * bump(z, -s * l.z, 0.24) * bump(t, 0.75, 0.12) : 0;
      const hood = st.min ? 0 : 0.012 * bump(z, cz, 0.22) * bump(t, 0.24, 0.12);
      return [D + a - mid - pass + wrap - lift, ty + u + hood + lift * 0.3, z];
    };
    const dz2 = (t0, t1, n, mat, sink = 0, z0 = 0, z1 = nz - 1) => add([sheet(range(n, k => Z.slice(z0, z1 + 1).map(z => { const e = k === 0 || k === 1 ? 0.006 : 0, t = lerp(t0, t1, k); return dashAt(t, z, -sink - e); })))], mat);
    const TB = flatDash ? [0.42, 0.62] : [0.485, 0.6];
    dz2(0, 0.4, 22, m.dash); dz2(0.402, TB[0] - 0.002, 8, m.soft); dz2(TB[0], TB[1], 7, m.trim, -0.003); dz2(TB[1] + 0.002, 0.8, 14, cfg.dashMaterial === 'stock' ? m.lower : m.dash); dz2(0.802, 1, 8, m.lower);
    if (sew) for (const t of [0.352, 0.366]) threads.push(stitches(Z.map(z => dashAt(t, z, 0.0012)), [-0.5, 0.85, 0]));
    if (st.lux || st.sport) for (const t of [TB[0], TB[1]]) add([tube(Z.map(z => dashAt(t, z, 0.0035)), 0.0016, 120)], m.chrome);
    glowLines.push(tube(Z.map(z => dashAt(TB[1] + 0.012, z, 0.003)), 0.0022, 120));
    // glove box: shut line, latch; defroster slots; speaker or sensor in the middle of the top
    const gz = -s * (l.z + 0.02) / end(1), gw = 0.19 / end(1), G = (t, z) => dashAt(t, z, 0.0012);
    add([tube([...range(12, t => G(0.655, gz - gw + 2 * gw * t)), ...range(6, t => G(lerp(0.665, 0.79, t), gz + gw)), ...range(12, t => G(0.795, gz + gw - 2 * gw * t)), ...range(6, t => G(lerp(0.785, 0.665, t), gz - gw))], 0.0016, 140, true)], m.black);
    add([soften(face(slab(0.06, 0.016, 0.007, 0.004, 0.0015), ...dashAt(0.68, gz, 0.004), 0.1))], st.lux ? m.chrome : m.plastic);
    if (st.era > 0) add(range(2, (t, i) => sheet(range(3, k => range(24, e => { const z = (i ? 1 : -1) * lerp(0.12, 0.78, e); return dashAt(0.045 + k * 0.018, z, 0.0012); })))), m.black);

    /* vents */
    const vY = 0.44, V = [[-0.86, 0], [0.86, 0], ...(cfg.screen === 'big' && st.vents !== 'strip' ? [] : [[-0.1 / end(1), 1], [0.1 / end(1), 1]])], blades = [], bez = [], dark = [];
    if (st.vents === 'strip') { for (const [a, b] of [[-0.95, -0.2], [0.2, 0.95]]) add([sheet(range(3, k => range(24, e => dashAt(0.43 + k * 0.012, lerp(a, b, e), 0.0015))))], m.black); }
    else if (st.vents !== 'none') for (const [z, mid] of V) {
      const P = dashAt(vY, z), yaw = mid ? 0 : -z * 0.16, F = g => face(g, P[0] - 0.004, P[1] - 0.002, P[2], 0.05, yaw);
      if (st.vents === 'round') {
        const R = 0.035; bez.push(F(ring(R, 0.0042, 48).translate(0, 0, 0.004))); dark.push(F(disc(R, -0.03, -0.012, 36)));
        for (let i = 0; i < 9; i++) blades.push(F(box(R * 0.86, 0.0022, 0.012, R * 0.55, 0, -0.002, 0.5).rotateZ(i / 9 * Math.PI * 2)));
        blades.push(F(disc(0.0095, -0.006, 0.004, 24))); bez.push(F(ring(0.0095, 0.0012, 24).translate(0, 0, 0.004)));
      } else {
        const w = mid ? 0.13 : 0.118, h = mid ? 0.058 : 0.062, hex = st.vents === 'hex';
        const o2 = (W, H) => { if (!hex) return outline(W, H, 0.01); const S2 = new T.Shape(); [[-0.5, 0], [-0.36, 0.5], [0.36, 0.5], [0.5, 0], [0.36, -0.5], [-0.36, -0.5]].forEach((e, i) => S2[i ? 'lineTo' : 'moveTo'](e[0] * W, e[1] * H)); S2.closePath(); return S2; };
        const fr = o2(w, h); fr.holes.push(o2(w - 0.01, h - 0.01)); bez.push(F(extrude(fr, 0.007).translate(0, 0, -0.001))); dark.push(F(extrude(o2(w - 0.006, h - 0.006), 0.002, 0).translate(0, 0, -0.024)));
        for (let i = 0; i < 5; i++) { const y = lerp(-0.4, 0.4, i / 4) * (h - 0.014), k = hex ? 1 - Math.abs(y / h) * 0.55 : 1; blades.push(F(box((w - 0.011) * k, 0.002, 0.015, 0, y, -0.004, 0.22))); }
        for (let i = 0; i < 7; i++) blades.push(F(box(0.0016, h - 0.014, 0.01, lerp(-0.4, 0.4, i / 6) * (w - 0.02) * (hex ? 0.75 : 1), 0, -0.016)));
        blades.push(F(slab(0.014, 0.011, 0.003, 0.006, 0.001).translate(0, 0, 0.002)));
      }
    }
    add(dark, m.black); add(blades, m.plastic); add(bez, st.lux || st.sport ? m.metalB : m.plastic);

    /* instrument cluster */
    const eng = engineInfo(car, cfg), stats = computeStats(car, cfg), race = cfg.gauges === 'race', digital = cfg.gauges === 'digital', redline = eng.rotary ? 9000 : eng.diesel ? 4800 : eng.cyl >= 10 ? 8500 : st.sport ? 7600 : 6500, maxRpm = Math.ceil(redline / 1000 + 0.6) * 1000, maxKmh = Math.max(200, Math.ceil(stats.top / 20 + 0.5) * 20);
    live.scale = { redline, maxRpm, maxKmh, ev: eng.electric };
    const cw = race ? 0.25 : st.min ? 0.24 : 0.33, ch = race ? 0.098 : 0.128, tilt = 0.2, cx = D + 0.012, cy = ty + 0.044, inFace = (g, x = 0, y = 0, z = 0) => face(g.translate(x, y, z), cx, cy, cz, tilt);
    if (!st.min || cfg.gauges !== 'digital') {
      // hood: a shell with thickness that arches over the gauges
      const arch = (k, e, up) => range(41, t => { const a = lerp(-0.12, Math.PI + 0.12, t), w = (cw / 2 + 0.028 + up) * k; return [D + e, cy - 0.055 + Math.pow(Math.max(0, Math.sin(a)), 0.52) * (ch * 0.98 + up) * k * (Math.sin(a) < 0 ? 0 : 1) - (Math.sin(a) < 0 ? 0.03 : 0), cz - Math.cos(a) * w]; });
      add([sheet([arch(0.9, 0.2, -0.05), arch(0.97, 0.14, -0.012), arch(1, 0.07, 0.006), arch(1, 0.0, 0.012), arch(1, -0.03, 0.014), arch(1, -0.046, 0.01), arch(1, -0.048, 0.002)])], race ? m.carbon : m.dash);
      add([sheet([arch(1, -0.048, 0.002), arch(1, -0.044, -0.004), arch(1, 0.0, -0.01), arch(1, 0.03, -0.012)])], m.plastic);
      if (sew && !race) threads.push(stitches(arch(1, -0.026, 0.0155).slice(2, -2), t => [0, Math.sin(t * Math.PI) + 0.1, -Math.cos(t * Math.PI)]));
    }
    if (digital || race) {
      const tex = canvasTex(1024, 400, () => { }), scr = new T.Mesh(new T.PlaneGeometry(cw, ch), glowing(tex, race ? 1.1 : 1));
      inFace(scr.geometry); out.push(scr);
      live.cluster = { tex, g: tex.image.getContext('2d'), kind: cfg.gauges };
      add([inFace(slab(cw + 0.014, ch + 0.014, 0.01, 0.01, 0.002), 0, 0, -0.0135)], m.piano);
    } else {
      const retro = cfg.gauges === 'retro', S2 = retro ? { face: '#e9e1cd', in: '#f6f0e0', ink: '#221d15', font: 'Georgia', weight: 700 } : st.era === 1 ? { face: '#0b0c0e', in: '#17181b', ink: '#f2ead8' } : st.sport && st.hash % 4 === 0 ? { face: '#d8dce0', in: '#f3f5f7', ink: '#14171b' } : { face: '#08090b', in: '#16191e', ink: '#eef2f6' };
      add([inFace(slab(cw + 0.05, ch + 0.05, 0.03, 0.004), 0, 0, -0.018)], retro ? m.trim : m.black);
      const big = 0.057, dials = [[-0.0845, 0.002, big, { max: eng.electric ? 100 : maxRpm / 1000, step: eng.electric ? 20 : 1, red: eng.electric ? 0 : redline / maxRpm, label: eng.electric ? '% power' : 'x1000 r/min' }, 'rpm'], [0.0845, 0.002, big, { max: maxKmh, step: maxKmh > 260 ? 40 : 20, label: 'km/h' }, 'kmh'], [0, 0.032, 0.0235, { max: 1, step: 1, label: eng.electric ? 'BATT' : 'FUEL', small: true, ends: ['E', 'F'] }, 'fuel'], [0, -0.03, 0.0235, { max: 1, step: 1, label: 'TEMP', small: true, ends: ['C', 'H'] }, 'temp']];
      for (const [x, y, r, d, key] of dials) {
        const map = dialFace({ ...d, st: S2 }), f = new T.Mesh(new T.CircleGeometry(r, 48), new T.MeshStandardMaterial({ map, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: retro ? 0.12 : 0.55, roughness: 0.6 }));
        inFace(f.geometry, x, y, 0); out.push(f);
        add([inFace(new T.CylinderGeometry(r + 0.001, r + 0.004, 0.016, 48, 1, true).rotateX(Math.PI / 2), x, y, 0.008)], m.plastic);
        add([inFace(ring(r + 0.003, retro ? 0.0028 : 0.0014, 56), x, y, 0.0165)], retro || st.lux || st.sport ? m.chrome : m.plastic);
        // a real needle on a pin
        const nd = new T.Group(), arm = new T.BoxGeometry(r * 0.98, r * 0.036, 0.0008).translate(r * 0.3, 0, 0.0035), hub = disc(r * 0.13, 0.001, 0.0065, 20);
        const ink = std({ color: retro ? '#b3211a' : '#ff5a26', emissive: '#ff4a1a', emissiveIntensity: retro ? 0 : 0.9, roughness: 0.5 });
        nd.add(mesh([arm], ink), mesh([hub], m.plastic));
        const holder = new T.Group(); holder.rotation.set(0, HALF, 0); const pv = new T.Group(); pv.rotation.z = -tilt; pv.position.set(cx, cy, cz); nd.position.set(x, y, 0.0005); holder.add(nd); pv.add(holder); out.push(pv);
        live.needles.push({ key, o: nd });
      }
      const gl = new T.Mesh(new T.PlaneGeometry(cw + 0.03, ch + 0.02), m.glass); inFace(gl.geometry, 0, 0, 0.022); out.push(gl);
    }

    /* middle of the dash: screen, radio, climate, buttons */
    const sc = (t, x, lift = 0) => dashAt(t, x / end(1), lift), sf = (g, t, x, y = 0, k = 0.1) => { const P = sc(t, 0, 0.003); return face(g.translate(x, y, 0), P[0], P[1], 0, k); };
    const knobAt = (t, x, y, r) => { const g = []; g.push(sf(disc(r, 0, 0.017, 36, r * 0.93), t, x, y)); add(g, st.lux ? m.metal : m.plastic); add([sf(ring(r * 1.12, 0.0016, 36).translate(0, 0, 0.001), t, x, y)], m.chrome); add([sf(box(0.0016, r * 0.6, 0.001, 0, r * 0.55, 0.0175), t, x, y)], m.key('#ffffff')); };
    const row = (t, y, list, w, h, gap = 0.003, z = 0.0055) => { const n = list.length, W = n * (w + gap); list.forEach((k, i) => { const x = -W / 2 + (i + 0.5) * (w + gap); keys.push(sf(slab(w, h, 0.0028, 0.003, 0.001).translate(0, 0, z), t, x, y)); const P = sc(t, 0, 0.003); lit.push(face(decals([[k, x, y, z + 0.0043, Math.min(w, h) * 0.95]]), P[0], P[1], 0, 0.1)); }); };
    if (cfg.screen === 'touch' || cfg.screen === 'big') {
      const big = cfg.screen === 'big', w = big ? (st.min ? 0.36 : 0.23) : st.era === 3 && st.lux ? 0.29 : 0.235, h = big ? (st.min ? 0.225 : 0.3) : w * 0.56, x = D - (big ? 0.075 : 0.03), y = big && !st.min ? ty - 0.045 : ty + h / 2 - (st.min ? 0.06 : 0.008), yaw = s * 0.09;
      const pw = 720, ph = Math.round(pw * h / w), tex = canvasTex(pw, ph, () => { }), scr = new T.Mesh(new T.PlaneGeometry(w, h), glowing(tex, 0.95));
      face(scr.geometry.translate(0, 0, 0.0125), x, y, 0, 0.12, yaw); scr.name = 'screen'; out.push(scr);
      live.screen = { tex, g: tex.image.getContext('2d'), mesh: scr, w: pw, h: ph };
      add([face(slab(w + 0.02, h + 0.02, 0.01, 0.009, 0.0025), x, y, 0, 0.12, yaw)], m.piano);
      add([face(frame(w + 0.025, h + 0.025, 0.012, 0.0028, 0.007), x, y, 0, 0.12, yaw)], m.metalB);
      add([box(0.05, 0.05, 0.1, x + 0.035, y - 0.04, 0, 0, 0, 0.2, 0.01)], m.plastic);
    } else if (cfg.screen === 'radio') {
      add([sf(slab(0.182, 0.052, 0.004, 0.006, 0.0015), 0.6, 0)], m.plastic);
      const lcd = canvasTex(512, 128, (g, w, h) => { g.fillStyle = '#071018'; g.fillRect(0, 0, w, h); g.fillStyle = st.era === 1 ? '#ffb347' : '#6fd0ff'; g.font = '700 74px Rajdhani, monospace'; g.textBaseline = 'middle'; g.fillText('FM 98.6', 26, 70); g.font = '600 34px Rajdhani, monospace'; g.fillText('ST  CH 4', 330, 70); });
      const L = new T.Mesh(new T.PlaneGeometry(0.095, 0.021), glowing(lcd, 0.9)); sf(L.geometry.translate(0, 0, 0.0082), 0.6, 0, 0.011); out.push(L);
      for (const q of [-1, 1]) knobAt(0.6, q * 0.076, 0.002, 0.0115);
      for (let i = 0; i < 6; i++) keys.push(sf(slab(0.0165, 0.009, 0.002, 0.003, 0.0008).translate(0, 0, 0.006), 0.6, -0.046 + i * 0.0184, -0.014));
      add([sf(slab(0.104, 0.011, 0.002, 0.0015, 0.0005).translate(0, 0, 0.006), 0.6, 0, -0.002)], m.black);
    }
    if (st.era > 0 && !st.min && !strip) {
      if (st.era === 3 || st.lux) {   // climate panel: two dials with keys between
        add([sf(slab(0.25, 0.05, 0.012, 0.004, 0.0015), 0.685, 0)], m.piano);
        for (const q of [-1, 1]) knobAt(0.685, q * 0.098, 0, 0.0175);
        row(0.685, 0.011, ['fan', 'auto', 'ac', 'recirc'], 0.027, 0.0165); row(0.685, -0.0105, ['defrost', 'seat', 'rear', 'minus'], 0.027, 0.0165);
        row(0.625, 0, ['esp', 'hazard', 'park'], 0.034, 0.0125, 0.005);
      } else { for (const q of [-1, 0, 1]) { knobAt(0.72, q * 0.066, 0, 0.021); } row(0.655, 0, ['hazard', 'rear', 'ac'], 0.034, 0.013, 0.006); }
    } else if (st.era === 0 && !strip) { // pull knobs and a lighter on the metal dash
      for (const x of [-0.15, -0.095, -0.04, 0.05, 0.105]) { add([sf(rod([0, 0, 0], [0, 0, 0.022], 0.0035, 10), 0.68, x), sf(disc(0.0095, 0.02, 0.032, 22, 0.008), 0.68, x)], m.chrome); }
    }
    // start button or ignition lock
    { const P = dashAt(0.56, (cz - s * 0.215) / end(1), 0.004), F = g => face(g, P[0], P[1], P[2], 0.1); if (st.era === 3) { add([F(disc(0.0165, 0, 0.007, 36))], st.sport ? m.red : m.keycap); add([F(ring(0.0185, 0.002, 36).translate(0, 0, 0.003))], m.metalB); } else add([F(ring(0.012, 0.0022, 28)), F(disc(0.0105, -0.004, 0.002, 24)), F(box(0.0022, 0.017, 0.02, 0, 0, 0.012))], m.metalB); }

    /* steering wheel on its column, stalks */
    const sw = steering(cfg, st, m, car), sx = D - 0.185 - (cfg.steering === 'deepdish' ? -0.02 : 0), sy = Math.max(l.floor + 0.5, Math.min(ty - 0.062, l.eye - 0.71 * (l.eye - ty + 0.02) - 0.175)), spin = new T.Group(), tiltG = new T.Group(), turned = new T.Group();
    if (sw.lcd) { const tex = canvasTex(256, 128, (g, w, h) => { g.fillStyle = '#05080c'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffd60a'; g.font = '700 96px Rajdhani, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('N', w / 2, 70); }), L = new T.Mesh(new T.PlaneGeometry(sw.lcd.w, sw.lcd.h).translate(0, sw.lcd.y, sw.lcd.z), glowing(tex)); sw.add(L); live.wheelLcd = { tex, g: tex.image.getContext('2d') }; }
    spin.add(sw); turned.rotation.y = HALF; turned.add(spin); tiltG.add(turned); tiltG.rotation.z = -(st.truck ? 0.5 : 0.38); tiltG.position.set(sx, sy, cz);
    spin.name = 'steering'; live.wheel = spin;
    out.push(tiltG);
    add([rod([sx + 0.025, sy - 0.012, cz], [D + 0.1, sy - 0.115, cz], 0.034, 24, 0.045), soften(box(0.13, 0.075, 0.085, D - 0.065, sy - 0.046, cz, 0, 0, -0.38, 0.025))], m.plastic);
    for (const q of [-1, 1]) { const a = [D - 0.075, sy - 0.03, cz + q * 0.035], b = [D - 0.1, sy - 0.004, cz + q * 0.155]; add([rod(a, b, 0.0075, 14, 0.0062), rod(b.map((v, i) => lerp(a[i], v, 0.72)), b.map((v, i) => lerp(a[i], v, 1.05)), 0.0098, 16, 0.0088)], m.plastic); add([rod(b.map((v, i) => lerp(a[i], v, 0.7)), b.map((v, i) => lerp(a[i], v, 0.72)), 0.0102, 16)], m.chrome); }

    /* console, shifter, hand brake, cup holders, armrest */
    const base = l.floor + (strip ? 0.16 : 0.285), con = t => { const x = lerp(l.hip - 0.24, D + 0.03, t); return [x, l.floor + 0.13 + 0.11 + 0.14 * Math.pow(t, 2.6)]; }, conY = x => con(clamp((x - l.hip + 0.24) / (D + 0.27 - l.hip), 0, 1))[1], hasCon = !strip && !(st.era === 0 && !st.sport);
    const kx = D - 0.245, ky = hasCon ? conY(kx) : l.floor + 0.18;
    if (hasCon) {
      const w = st.lux || st.truck ? 0.125 : 0.105, pr = range(29, t => t);
      add([sheet(pr.map(t => { const [x, y] = con(t); return range(21, e => { const a = e * Math.PI, sy2 = Math.pow(Math.sin(a), 0.32); return [x, lerp(l.floor + 0.05, y, sy2), -Math.cos(a) * w * (1 + 0.1 * (1 - sy2))]; }); }))], cfg.dashMaterial === 'stock' ? m.lower : m.dash);
      add([sheet(range(20, t => { const [x, y] = con(lerp(0.32, 0.97, t)); return range(9, e => [x, y + 0.0022 - (Math.abs(e * 2 - 1) > 0.98 ? 0.003 : 0), lerp(-w * 0.78, w * 0.78, e)]); }))], m.trim);
      if (st.lux || st.sport) for (const q of [-1, 1]) add([tube(range(20, t => { const [x, y] = con(lerp(0.32, 0.97, t)); return [x, y + 0.002, q * w * 0.79]; }), 0.0018, 40)], m.chrome);
      if (sew) for (const q of [-1, 1]) threads.push(stitches(range(24, t => { const [x, y] = con(lerp(0.02, 0.98, t)); return [x, y - 0.012, q * w * 0.955]; }), [0, 0.5, q]));
      // armrest lid with a stitched edge
      const ax = l.hip - 0.09, ay = conY(ax) + 0.035, lid = pillow({ h: 0.29, w: () => w * 0.86, b: () => 0.02, pow: 12, at: (z, y, x) => [ax - 0.16 + y, ay + x, z], f: u => 0.02 + 0.006 * (1 - u * u) }, 18);
      add([lid.mid, ...lid.edge, lid.back], m.seat); add([box(0.29, 0.05, w * 1.66, ax - 0.015, ay - 0.022, 0, 0, 0, 0, 0.006)], m.lower);
      threads.push(stitches(lid.line(0.8, 0.06, 0.94, 14), [0, 1, 0]), stitches(lid.line(-0.8, 0.06, 0.94, 14), [0, 1, 0]));
      // cup holders
      const ux = lerp(ax + 0.16, kx - 0.1, 0.42), uy = conY(ux) + 0.004;
      if (kx - ux > 0.13) for (const q of [-1, 1]) { const px = st.lux ? ux : ux + q * 0.0, pz = q * 0.041; add([ring(0.0365, 0.0024, 44).rotateX(Math.PI / 2).translate(px, uy, pz)], m.chrome); add([new T.CircleGeometry(0.036, 36).rotateX(-Math.PI / 2).translate(px, uy - 0.0005, pz)], m.black); for (let i = 0; i < 3; i++) add([box(0.012, 0.003, 0.006, px + Math.cos(i * 2.1) * 0.03, uy + 0.001, pz + Math.sin(i * 2.1) * 0.03, 0, -i * 2.1)], m.rubber); }
      // drive mode dial and electronic parking brake
      if (st.era === 3) {
        const px = kx - 0.075, py = conY(px) + 0.003, up = g => g.rotateX(-Math.PI / 2).rotateY(-Math.PI / 2);
        add([up(disc(0.019, 0, 0.014, 40, 0.0175)).translate(px, py, s * 0.05)], m.metal); add([up(ring(0.022, 0.0016, 40)).translate(px, py + 0.002, s * 0.05)], m.chrome); lit.push(up(decals([['mode', 0, 0, 0, 0.024]])).translate(px, py + 0.0146, s * 0.05));
        keys.push(up(slab(0.026, 0.036, 0.005, 0.005, 0.0015)).translate(px, py, -s * 0.05)); lit.push(up(decals([['park', 0, 0, 0, 0.02]])).translate(px, py + 0.0068, -s * 0.05));
      }
    }
    const knobMat = { stock: st.lux || st.auto ? m.piano : m.grip, aluminum: m.metal, leather: m.grip, wood: m.wood, titanium: std({ color: '#8b74c4', metalness: 1, roughness: 0.22 }), crystal: new T.MeshPhysicalMaterial({ color: '#e9f6ff', roughness: 0.02, metalness: 0, clearcoat: 1, transparent: true, opacity: 0.55, emissive: '#7fc8ff', emissiveIntensity: 0.2 }) }[cfg.knob], lever = new T.Group();
    lever.position.set(kx, ky - 0.01, 0);
    if (st.auto && cfg.knob === 'stock' && !strip) {   // selector with its gate letters
      add([frame(0.075, 0.12, 0.016, 0.004, 0.003).rotateX(-Math.PI / 2).rotateY(-Math.PI / 2).translate(kx + 0.005, ky + 0.004, 0)], m.chrome);
      lit.push(...['P', 'R', 'N', 'D'].map((n, i) => decals([[n, 0, 0, 0, 0.0135]]).rotateX(-Math.PI / 2).rotateY(-Math.PI / 2).translate(kx + 0.05 - i * 0.021, ky + 0.0085, -s * 0.026)));
      if (!st.min) lever.add(mesh([rod([0, 0, 0], [-0.004, 0.06, 0], 0.011, 18, 0.009)], m.metal), mesh([soften(box(0.066, 0.05, 0.042, -0.012, 0.085, 0, 0, 0, 0.12, 0.018))], knobMat), mesh([soften(box(0.036, 0.004, 0.026, -0.012, 0.1115, 0, 0, 0, 0.12, 0.0015))], m.metal));
    } else {
      // gaiter with folds, metal collar, lever and knob
      const H = 0.075; lever.add(mesh([sheet(range(18, t => range(33, e => { const a = e * Math.PI * 2, k = lerp(1, 0.2, Math.pow(t, 0.75)), f = 1 + 0.07 * Math.sin(t * 22) * (1 - t) + 0.03 * Math.sin(a * 4 + t * 5) * (1 - t); const c4 = Math.pow(Math.pow(Math.abs(Math.cos(a)), 4) + Math.pow(Math.abs(Math.sin(a)), 4), -0.25); return [Math.cos(a) * c4 * 0.055 * k * f, t * H, Math.sin(a) * c4 * 0.048 * k * f]; })))], m.sewn ? m.grip : m.rubber));
      add([frame(0.108, 0.124, 0.02, 0.0045, 0.004).rotateX(-Math.PI / 2).rotateY(-Math.PI / 2).translate(kx, ky - 0.004, 0)], st.lux || st.sport ? m.metalB : m.plastic);
      const long = st.era < 2 ? 0.17 : 0.115, ky2 = long + 0.02, kg = new T.SphereGeometry(0.0255, 36, 26);
      if (cfg.knob === 'stock' || cfg.knob === 'leather') { const p = kg.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 0.0255; const k = 0.82 + 0.2 * step(-1, 0.5, y); p.setXYZ(i, p.getX(i) * k, p.getY(i) * 1.35, p.getZ(i) * k); } kg.computeVertexNormals(); }
      lever.add(mesh([rod([0, 0.02, 0], [-0.016, long, 0], 0.0058, 16)], m.chrome), mesh([kg.translate(-0.018, ky2, 0)], knobMat), mesh([rod([-0.0155, long - 0.014, 0], [-0.0165, long + 0.002, 0], 0.0105, 24, 0.0125)], m.metal));
      const gate = canvasTex(128, 128, g => { g.fillStyle = '#101114'; g.beginPath(); g.arc(64, 64, 62, 0, 7); g.fill(); g.strokeStyle = g.fillStyle = '#eef1f4'; g.lineWidth = 5; g.beginPath(); for (const x of [34, 64, 94]) { g.moveTo(x, 38); g.lineTo(x, 90); } g.moveTo(34, 64); g.lineTo(94, 64); g.stroke(); g.font = '700 22px Inter, sans-serif'; g.textAlign = 'center'; ['1', '3', '5'].forEach((t, i) => g.fillText(t, 34 + i * 30, 30)); ['2', '4', st.era < 1 ? 'R' : '6'].forEach((t, i) => g.fillText(t, 34 + i * 30, 112)); });
      if (['stock', 'leather', 'aluminum'].includes(cfg.knob)) lever.add(new T.Mesh(new T.CircleGeometry(0.0115, 28).rotateX(-Math.PI / 2).rotateY(-Math.PI / 2).rotateZ(0.12).translate(-0.022, ky2 + (cfg.knob === 'aluminum' ? 0.0256 : 0.0346), 0), new T.MeshStandardMaterial({ map: gate, roughness: 0.4 })));
    }
    live.lever = lever; out.push(lever);
    if (st.era < 3 || strip) {
      const hx = l.hip + 0.02, hy = hasCon ? conY(hx + 0.1) : l.floor + 0.17, hz = -s * (hasCon ? 0.055 : 0.05), hand = new T.Group();
      hand.add(mesh([rod([0, 0, 0], [0.2, 0.012, 0], 0.011, 16, 0.0095)], strip ? m.metal : m.plastic), mesh([rod([0.09, 0.0055, 0], [0.205, 0.0123, 0], 0.0155, 22, 0.0145)], strip ? m.red : m.grip), mesh([rod([0.203, 0.0122, 0], [0.216, 0.013, 0], 0.0062, 14)], m.chrome));
      hand.position.set(hx, hy + 0.012, hz); live.hand = hand; out.push(hand);
      if (!strip) add([soften(box(0.11, 0.035, 0.05, hx + 0.02, hy + 0.004, hz, 0, 0, 0.1, 0.015))], m.grip);
    }

    /* pedals with rubber ribs or drilled metal */
    const alu = cfg.pedals === 'aluminum' || st.sup;
    const list = st.auto ? [[-0.035, 0.1, 'brake'], [0.09, 0.05, 'gas']] : [[-0.125, 0.066, 'clutch'], [-0.015, 0.066, 'brake'], [0.095, 0.05, 'gas']];
    for (const [q, w, key] of list) {
      const gas = key === 'gas', h = gas ? 0.15 : 0.062, g = new T.Group(), pad = [slab(w, h, 0.01, 0.006, 0.002)], rib = [];
      if (alu) for (let i = 0; i < (gas ? 7 : 3); i++) for (let j = 0; j < (w > 0.08 ? 4 : 2); j++) rib.push(disc(0.0052, 0.006, 0.0095, 16).translate((j - ((w > 0.08 ? 4 : 2) - 1) / 2) * 0.021, (i - ((gas ? 7 : 3) - 1) / 2) * 0.0185, 0));
      else for (let i = 0; i < (gas ? 11 : 5); i++) rib.push(box(w * 0.84, 0.0042, 0.004, 0, (i - ((gas ? 11 : 5) - 1) / 2) * 0.0118, 0.0085));
      const P = new T.Group(); P.add(mesh(pad.map(e => face(e, 0, gas ? 0.02 : 0, 0, 0.55)), alu ? m.metal : m.dark), mesh(rib.map(e => face(e, 0, gas ? 0.02 : 0, 0, 0.55)), m.rubber), mesh([tube([[0.004, 0.0, 0], [0.05, 0.09, 0], [0.075, 0.2, 0]], 0.0075, 14)], m.dark));
      g.add(P); g.position.set(D + 0.235, l.floor + (gas ? 0.1 : 0.145), cz + q); live.pedals.push({ key, o: P }); out.push(g);
    }
    add([face(slab(0.075, 0.2, 0.012, 0.012, 0.003), D + 0.34, l.floor + 0.15, cz + (st.auto ? -0.2 : -0.225), 0.75)], alu ? m.metal : m.rubber);

    /* front seats, belts, harness */
    const sh = clamp((l.eye - l.floor) * 0.27, 0.16, 0.34);
    for (const q of [-1, 1]) {
      const g = seat(cfg.seatType, st, m, sh, q);
      g.position.set(l.hip - 0.08, l.floor + sh, q * l.z);
      const room = l.roofY - (l.floor + sh) - 0.02, need = ['stock', 'comfort', 'sport'].includes(cfg.seatType) ? 0.89 : 0.86;
      if (room < need) g.scale.y = Math.max(0.7, room / need);
      add(g);
      const pt = (x, y, z) => { const v = new T.Vector3(x, y * g.scale.y, z).add(g.position); return [v.x, v.y, v.z]; };
      const strap = (pts, mat, w = 0.046) => { // flat webbing through points, wide side facing forward
        const cv = new T.CatmullRomCurve3(pts.map(p => new T.Vector3(...p))), n = 40, r = [[], [], []];
        for (let i = 0; i <= n; i++) { const p = cv.getPoint(i / n), t = cv.getTangent(i / n), sd = new T.Vector3().crossVectors(t, new T.Vector3(1, 0.4, 0)).normalize().multiplyScalar(w / 2); r[0].push([p.x + sd.x, p.y + sd.y, p.z + sd.z]); r[1].push([p.x + 0.002, p.y + 0.001, p.z]); r[2].push([p.x - sd.x, p.y - sd.y, p.z - sd.z]); }
        add([sheet(r)], mat);
      };
      if (cfg.harness === 'none') { // hangs on the B pillar beside the seat, buckle by the console
        const bx = l.hip - 0.21, w = wall(bx, l.top + 0.1, 0.055), hi = Math.min(l.roofY - 0.16, l.eye + 0.02);
        strap([[bx, hi, q * w], [bx + 0.01, lerp(hi, l.floor, 0.35), q * (w - 0.002)], [bx + 0.015, l.floor + 0.32, q * (w - 0.012)], [bx + 0.02, l.floor + 0.1, q * (w - 0.004)]], m.belt);
        add([soften(box(0.035, 0.07, 0.022, bx, hi + 0.005, q * (w + 0.002), 0, 0, 0, 0.01))], m.plastic); add([soften(box(0.012, 0.052, 0.034, bx + 0.018, l.floor + 0.42, q * (w - 0.014), 0, 0, 0, 0.005))], m.chrome);
        const B = pt(-0.03, 0.07, -q * 0.285); add([soften(box(0.022, 0.075, 0.034, ...B, 0, 0, 0.2, 0.007))], m.plastic); add([soften(box(0.018, 0.006, 0.026, B[0] - 0.008, B[1] + 0.038, B[2], 0, 0, 0.2, 0.002))], m.red); add([rod([B[0], B[1] - 0.03, B[2]], [B[0] + 0.01, l.floor + sh - 0.1, B[2]], 0.006, 10)], m.dark);
      } else {
        for (const e of [-1, 1]) { strap([[l.hip - 0.42, l.floor + sh + 0.42, q * l.z + e * 0.07], pt(-0.27, 0.64, e * 0.08), pt(-0.1, 0.5, e * 0.085), pt(-0.02, 0.32, e * 0.065), pt(0.04, 0.16, e * 0.022)], m.harness, 0.055); strap([pt(-0.04, 0.0, e * 0.27), pt(0.02, 0.13, e * 0.17), pt(0.045, 0.145, e * 0.025)], m.harness, 0.05); add([soften(box(0.012, 0.045, 0.062, ...pt(-0.055, 0.42, e * 0.076), 0, 0, 0.3, 0.004))], m.dark); }
        if (cfg.harness === '6pt') for (const e of [-0.02, 0.02]) strap([pt(0.34, 0.12, e), pt(0.2, 0.125, e), pt(0.055, 0.14, e)], m.harness, 0.035);
        add([rod(pt(0.035, 0.145, 0), pt(0.06, 0.158, 0), 0.031, 32)], m.metal); add([rod(pt(0.06, 0.158, 0), pt(0.066, 0.161, 0), 0.022, 28)], m.red);
      }
    }

    /* rear bench, or the empty floor behind the seats */
    const bench = l.hasRear && cfg.rearSeats === 'stock' && !strip;
    if (bench) {
      const y = l.floor + sh * 0.95, bw = dz * 2 - 0.16, mid = [], edge = [], tb = 0.56, le = 0.3, cl = Math.cos(le), sl = Math.sin(le), hi = Math.min(tb, (l.roofY - y - 0.1) / cl);
      for (const q of [-1, 1]) {
        const zc = q * bw / 4, W2 = bw / 4 - 0.012, pat = m.quilted ? 'quilt' : st.era < 2 ? 'pleats' : 'bars';
        const b = pillow({ h: hi, w: () => W2, b: () => 0.05, at: (z, v, x) => [l.rear - 0.2 - v * sl + x * cl, y + 0.04 + v * cl + x * sl, zc + z], f: (u, v) => 0.06 + 0.02 * step(0.6, 0.9, Math.abs(u)) - seam(u) + pattern(pat, u, v) }, 26), k = pillow({ h: 0.5, w: () => W2, b: () => 0.06, at: (z, v, x) => [l.rear - 0.17 + v, y - 0.01 + x + v * 0.07, zc + z], f: (u, v) => 0.08 + 0.02 * step(0.6, 0.9, Math.abs(u)) - seam(u) + pattern(pat, u, v) }, 26);
        mid.push(b.mid, k.mid); edge.push(...b.edge, b.back, ...k.edge, k.back);
        const hy = Math.min(hi + 0.02, (l.roofY - y - 0.2) / cl), h2 = pillow({ h: 0.12, w: () => 0.12, b: () => 0.03, pow: 5, at: (z, v, x) => [l.rear - 0.215 - (hy + v) * sl + x, y + 0.04 + (hy + v) * cl, zc + z], f: () => 0.045 }, 14);
        if (st.era > 0) { mid.push(h2.mid); edge.push(...h2.edge, h2.back); }
      }
      add(mid, m.seatMid); add(edge, m.seat);
      if (cfg.harness === 'none') add([-1, 1].map(q => box(0.02, 0.05, 0.03, l.rear - 0.08, y + 0.1, q * 0.09)), m.red);
    }
    if (cfg.sound === 'competition') {
      const x = bench ? l.rear - 0.4 : l.hip - 0.5, yy = l.floor + 0.24 + (bench ? 0.42 : 0);
      add([box(0.3, 0.4, 0.92, x, yy, 0, 0, 0, 0, 0.02)], m.floor);
      for (const q of [-0.22, 0.22]) { add([ring(0.15, 0.016, 56).rotateY(HALF).translate(x + 0.155, yy, q)], m.metal); add([sheet(range(10, t => range(41, e => { const r = lerp(0.04, 0.14, t), a = e * Math.PI * 2; return [x + 0.12 + 0.034 * Math.pow(t, 0.7) + (t > 0.75 ? 0.01 * Math.sin((t - 0.75) * 4 * Math.PI) : 0), yy + Math.sin(a) * r, q + Math.cos(a) * r]; })))], m.rubber); add([new T.SphereGeometry(0.044, 32, 14).scale(0.5, 1, 1).translate(x + 0.122, yy, q)], m.chrome); }
    }

    /* roll cage */
    if (cfg.cage !== 'none') {
      const r = 0.021, hx = l.hip - 0.36, g = [], feet = [], hz = dz - 0.045, hy = l.roofY - 0.045, rzc = Math.min(rz, hz) - 0.03, near = [-0.07, 0, 0.07], low = (f, k) => { let v = 9; for (const a of near) for (const b of near) { const w = f(a, b); if (w !== null && w > k) v = Math.min(v, w); } return v; };
      // stays inside the body along its whole length, not only at its ends
      const wheelAt = (x, y) => [c.fw, c.rw].find(q => Math.hypot(x - q.x, y - q.y) < q.r + 0.06), room = (x, y) => { const k = wheelAt(x, y); return Math.max(0.2, Math.min(low((a, b) => c.sm.side(x + a, y + b), 0.25) - 0.075, k ? k.z0 - 0.08 : 9)); },
        eave = Math.min(0.5, c.roof.z * 0.85),      // beside an open sunroof or a rack the roof is as high as it really is
        inside = ([x, y, z]) => { const h = room(x, y), z1 = clamp(z, -h, h), t = Math.min(low((a, b) => c.sm.top(x + a, z1 + b), l.top) - 0.05, low((a, b) => c.sm.top(x + a, eave + b * 0.5), l.top)); return [x, Math.min(y, t), z1]; };
      const bend = (pts, seg = 60) => { let p = new T.CatmullRomCurve3(pts.map(q => new T.Vector3(...q)), false, 'centripetal').getPoints(48).map(q => inside([q.x, q.y, q.z])); for (let k = 0; k < 3; k++) p = p.map((q, i) => i && i < 48 ? inside([0, 1, 2].map(e => (p[i - 1][e] + 2 * q[e] + p[i + 1][e]) / 4)) : q); return tube(p, r, seg); };
      g.push(bend([[hx, l.floor, -hz], [hx, l.top, -hz], [hx, hy - 0.06, -rzc - 0.02], [hx, hy, -rzc + 0.08], [hx, hy, 0], [hx, hy, rzc - 0.08], [hx, hy - 0.06, rzc + 0.02], [hx, l.top, hz], [hx, l.floor, hz]], 120));
      const hb = Math.min(hz, room(hx, l.floor + 0.62)); g.push(rod([hx, l.floor + 0.62, -hb], [hx, l.floor + 0.62, hb], r, 20), bend([[hx, l.floor + 0.06, -s * hz], [hx, hy - 0.03, s * (rzc - 0.1)]]));
      for (const q of [-1, 1]) g.push(bend([[hx, hy - 0.02, q * (rzc - 0.08)], [Math.max(xb + 0.06, hx - 0.75), l.floor + 0.3, q * (hz - 0.06)]]));
      if (cfg.cage === 'full') {
        const fx = Math.min(rx1, D + 0.2), bz = Math.min(hz, ...range(9, t => { const x = lerp(hx, D + 0.22, t); return Math.min(room(x, l.floor + 0.42), room(x, l.floor + 0.12)); }));
        for (const q of [-1, 1]) {
          g.push(bend([[D + 0.24, l.floor, q * hz], [D + 0.2, l.top, q * hz], [fx - 0.06, hy - 0.04, q * rzc], [fx - 0.24, hy, q * rzc], [hx, hy, q * (rzc - 0.06)]], 100));
          g.push(rod([hx, l.floor + 0.42, q * bz], [D + 0.22, l.floor + 0.12, q * bz], r, 20), rod([hx, l.floor + 0.12, q * bz], [D + 0.21, l.floor + 0.42, q * bz], r, 20));
          feet.push(rod([D + 0.24, l.floor, q * hz], [D + 0.24, l.floor + 0.008, q * hz], 0.05, 24));
        }
        g.push(bend([[fx - 0.1, hy - 0.02, -rzc], [fx - 0.1, hy - 0.02, rzc]]), bend([[fx - 0.14, hy, -rzc], [hx, hy, rzc - 0.05]]), bend([[fx - 0.14, hy, rzc], [hx, hy, -rzc + 0.05]]));
      }
      add(g, m.cage);
      add([...feet, ...[-1, 1].map(q => box(0.13, 0.008, 0.11, hx, l.floor + 0.006, q * (hz - 0.03)))], m.metal);
      if (!strip) add([-1, 1].map(q => { const a = inside([hx, l.top - 0.1, q * hz]), b = inside([hx, hy - 0.12, q * (rzc + 0.03)]); return rod(a, b, 0.034, 20); }), m.rubber);     // padding by the heads
    }

    if (cfg.gaugePod) {
      const t = 0.34, px = lerp(c.cowl - 0.06, rx1, t) - 0.05, pz = s * (wall(px, lerp(l.top, l.roofY, t)) - 0.055), py = lerp(l.top, l.roofY, t);
      for (const d of [0, 0.072]) {
        const x = px - d * 0.5, y = py + d * 0.85, F = g => g.rotateY(HALF + s * 0.35).translate(x, y, pz);
        add([F(disc(0.033, -0.045, 0.002, 36))], m.plastic); add([F(ring(0.031, 0.0022, 40).translate(0, 0, 0.003))], m.chrome);
        const map = dialFace({ max: d ? 10 : 3, step: d ? 2 : 1, label: d ? 'OIL bar' : 'BOOST', small: true, ends: ['0', d ? '10' : '3'], st: { face: '#08090b', in: '#16191e', ink: '#eef2f6' } }), f = new T.Mesh(F(new T.CircleGeometry(0.029, 32).translate(0, 0, 0.0025)), new T.MeshStandardMaterial({ map, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.6 }));
        out.push(f);
        const h = new T.Group(), nd = mesh([box(0.026, 0.0018, 0.0008, 0.009, 0, 0.0045)], std({ color: '#ff5a26', emissive: '#ff4a1a', emissiveIntensity: 0.9 })); h.rotation.y = HALF + s * 0.35; h.position.set(x, y, pz); const pv = new T.Group(); pv.add(nd); h.add(pv); out.push(h); live.needles.push({ key: d ? 'oil' : 'boost', o: pv });
      }
    }
    if (cfg.extinguisher) {
      const y = l.floor + 0.075, z = -s * l.z, x = l.hip + 0.45;
      add([rod([x, y, z - 0.15], [x, y, z + 0.12], 0.052, 32), new T.SphereGeometry(0.052, 28, 14).translate(x, y, z - 0.15), new T.SphereGeometry(0.052, 28, 14).translate(x, y, z + 0.12)], m.red);
      add([rod([x, y, z + 0.15], [x, y, z + 0.21], 0.014, 16), box(0.02, 0.012, 0.08, x, y + 0.02, z + 0.21), ...[-0.08, 0.06].map(d => ring(0.054, 0.005, 36).translate(x, y, z + d))], m.metal);
    }
    if (cfg.ambient) {
      glowLines.push(...[-1, 1].map(q => tube([[l.hip, l.floor + 0.02, q * (dz - 0.05)], [D, l.floor + 0.02, q * (dz - 0.05)], [D + 0.3, l.floor + 0.05, q * (dz - 0.05)]], 0.004, 24)));
      add(glowLines, m.glow);
      for (const q of [-1, 1]) { const p = new T.PointLight(cfg.ambientColor, 0.45, 1.5, 1.4); p.position.set(D - 0.1, l.floor + 0.25, q * (dz - 0.2)); out.push(p); }
    } else glowLines.forEach(g => g.dispose());
    add(keys, m.keycap); add(threads, m.stitch);
    if (lit.length) out.push(...lit.map(g => new T.Mesh(g, m.icons)));

    const g = new T.Group();
    out.forEach(q => g.add(q));
    const inRoot = new Set(out);
    g.traverse(q => { if (q.isMesh) { q.castShadow = false; q.receiveShadow = true; if (inRoot.has(q) && q.material !== m.cage && q.material !== m.roof) tuck(q.geometry, c); } });
    g.name = 'cabin';
    g.userData = { live, st, accent, wheelAxis: 1 };
    // materials that ended up unused would never be freed with the scene
    const used = new Set(); g.traverse(q => { if (q.material) used.add(q.material); });
    for (const v of Object.values(m)) if (v && v.isMaterial && !used.has(v)) v.dispose();
    show(g, {});
    return g;
  }

  // nothing in the cabin may poke through the bodywork or into the wheels
  function tuck(geo, c, gap = 0) {
    const p = geo.attributes.position, { open } = layout(c);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), w = c.sm.side(x, y);
      const k = [c.fw, c.rw].find(q => Math.hypot(x - q.x, y - q.y) < q.r + 0.02), h = k ? Math.max(Math.min(k.z0, w ?? 9) - 0.05, 0.2) : w === null ? null : Math.max(w - 0.03 - gap, 0.2), z1 = h !== null && Math.abs(z) > h ? Math.sign(z) * h : z, t = c.sm.top(x, z1);
      if (z1 !== z) p.setZ(i, z1);
      if (t !== null && !open && t > (c.car.body === 'roadster' ? c.roof.y - 0.25 : c.roof.y - 0.6) && y > t - 0.02 - gap) p.setY(i, t - 0.02 - gap);
    }
  }

  /* ---------- moving parts and screens ---------- */

  const IDLE = { kmh: 0, rpm: 0, gear: 'P', fuel: 0.72, temp: 88, steer: 0, throttle: 0, brake: 0, clutch: 0, mode: 'COMFORT', time: 0, odo: 0, boost: 0, mph: false };

  // q: any of IDLE's fields; steer = angle of the steering wheel (radians, + = right)
  function show(cabin, q, only) {
    const u = cabin.userData, v = u.live, s = { ...IDLE, ...v.scale, ...q };
    if (v.wheel) v.wheel.rotation.z = -s.steer;
    const val = { rpm: s.ev ? s.throttle : s.rpm / s.maxRpm, kmh: s.kmh / s.maxKmh, fuel: s.fuel, temp: clamp((s.temp - 50) / 80, 0, 1), boost: clamp(s.boost / 3 + 0.02, 0, 1), oil: s.rpm ? clamp(0.25 + s.rpm / s.maxRpm * 0.5, 0, 1) : 0 };
    for (const n of v.needles) n.o.rotation.z = -ANG(clamp(val[n.key], 0, 1.04));
    for (const p of v.pedals) p.o.rotation.z = -0.22 * ({ gas: s.throttle, brake: s.brake, clutch: s.clutch }[p.key] || 0);
    if (v.hand) v.hand.rotation.z = s.hand ? 0.42 : 0.06;
    if (only === 'move') return;
    if (v.cluster) { drawCluster(v.cluster.g, 1024, 400, s, v.cluster.kind, u); v.cluster.tex.needsUpdate = true; }
    if (v.screen && only !== 'cluster') { drawScreen(v.screen.g, v.screen.w, v.screen.h, s, u); v.screen.tex.needsUpdate = true; }
    if (v.wheelLcd) { const g = v.wheelLcd.g; g.fillStyle = '#05080c'; g.fillRect(0, 0, 256, 128); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffd60a'; g.font = '700 104px Rajdhani, sans-serif'; g.fillText(s.gear, 128, 66); g.fillStyle = '#fff'; g.font = '700 42px Rajdhani, sans-serif'; g.fillText(Math.round(s.mph ? s.kmh * 0.6214 : s.kmh), 48, 66); g.fillText((s.rpm / 1000).toFixed(1), 208, 66); v.wheelLcd.tex.needsUpdate = true; }
  }

  return { build, eye, layout, KEYS, show, style, drawCluster };
})();
