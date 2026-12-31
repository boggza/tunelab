/* ============================================================
   PARTS 3D: builds every exterior part as real geometry, fitted to
   the measured surface of the car it goes on (see Car3D.measure).
   fit()    finds the attachment points of one car
   PART[k]  one builder per part category: (c, id, cfg) => THREE.Group
   All coordinates are the car's own: metres, x forward, y up, z right.
   ============================================================ */

const Parts3D = (() => {
  let T = null;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const median = l => l.length ? l.slice().sort((a, b) => a - b)[l.length >> 1] : null;
  const range = (n, f) => Array.from({ length: n }, (_, i) => f(i / (n - 1), i));

  /* ---------- geometry helpers ---------- */

  // one mesh from many geometries; UVs come from the position so patterns (carbon, mesh) keep one scale everywhere
  function mesh(list, mat) {
    let n = 0;
    const parts = list.filter(Boolean).map(g => { if (!g.attributes.normal) g.computeVertexNormals(); const h = g.index ? g.toNonIndexed() : g; n += h.attributes.position.count; if (h !== g) g.dispose(); return h; });
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2);
    let o = 0;
    for (const g of parts) { pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); o += g.attributes.position.count; g.dispose(); }
    for (let i = 0; i < n; i += 3) {
      const a = Math.abs(nor[i * 3] + nor[i * 3 + 3] + nor[i * 3 + 6]), b = Math.abs(nor[i * 3 + 1] + nor[i * 3 + 4] + nor[i * 3 + 7]), c = Math.abs(nor[i * 3 + 2] + nor[i * 3 + 5] + nor[i * 3 + 8]);
      for (let k = i; k < i + 3; k++) {
        const x = pos[k * 3], y = pos[k * 3 + 1], z = pos[k * 3 + 2];
        uv[k * 2] = (a > b && a > c ? z : x) * 10;
        uv[k * 2 + 1] = (b >= a && b >= c ? z : y) * 10;
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pos, 3));
    g.setAttribute('normal', new T.BufferAttribute(nor, 3));
    g.setAttribute('uv', new T.BufferAttribute(uv, 2));
    const m = new T.Mesh(g, mat);
    m.castShadow = m.receiveShadow = true;
    return m;
  }

  function group(...meshes) {
    const g = new T.Group();
    for (const m of meshes) if (m) g.add(m);
    return g;
  }

  // smooth surface through a grid of points; keep(i, j) can leave cells out
  function sheet(rows, keep) {
    const nv = rows.length, nu = rows[0].length, pos = [], idx = [];
    for (const r of rows) for (const p of r) pos.push(p[0], p[1], p[2]);
    for (let j = 0; j < nv - 1; j++) for (let i = 0; i < nu - 1; i++) {
      if (keep && !keep(i, j)) continue;
      const a = j * nu + i;
      idx.push(a, a + 1, a + nu, a + 1, a + nu + 1, a + nu);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }

  // sweep a closed cross-section along a path; stations: [{ at(o, u) => [x, y, z] }], section: [[out, up], ...]
  function sweep(stations, section, caps = true) {
    const geos = [];
    const pts = stations.map((s, i) => (typeof section === 'function' ? section(i / (stations.length - 1)) : section).map(q => s(q[0], q[1])));
    const n = pts[0].length;
    for (let k = 0; k < n; k++) geos.push(sheet([pts.map(p => p[k]), pts.map(p => p[(k + 1) % n])]));
    if (caps) for (const p of [pts[0], pts[pts.length - 1]]) {
      const pos = [];
      for (let k = 1; k < n - 1; k++) pos.push(...p[0], ...p[k], ...p[k + 1]);
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      g.computeVertexNormals();
      geos.push(g);
    }
    return geos;
  }

  // rounds off the look of soft shapes: neighbouring faces share a normal unless they meet at a sharp edge
  function soften(g, crease = 0.45) {
    const h = g.index ? g.toNonIndexed() : g, p = h.attributes.position, n = p.count, fn = [], by = new Map(), out = new Float32Array(n * 3);
    const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3();
    for (let i = 0; i < n; i += 3) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1).sub(a); c.fromBufferAttribute(p, i + 2).sub(a); fn.push(new T.Vector3().crossVectors(b, c)); }
    const key = i => [p.getX(i), p.getY(i), p.getZ(i)].map(v => Math.round(v * 5e3)).join();
    for (let i = 0; i < n; i++) { const k = key(i); if (!by.has(k)) by.set(k, []); by.get(k).push(i / 3 | 0); }
    for (let i = 0; i < n; i++) { const me = fn[i / 3 | 0], ml = me.length() || 1; a.set(0, 0, 0); for (const f of by.get(key(i))) if (fn[f].dot(me) > crease * ml * fn[f].length()) a.add(fn[f]); a.normalize(); out.set([a.x, a.y, a.z], i * 3); }
    h.setAttribute('normal', new T.BufferAttribute(out, 3));
    return h;
  }

  function box(w, h, d, x, y, z, rx = 0, ry = 0, rz = 0, r = 0) {
    let g;
    if (r) {
      const s = new T.Shape(), a = w / 2 - r, b = h / 2 - r;
      s.absarc(a, b, r, 0, Math.PI / 2); s.absarc(-a, b, r, Math.PI / 2, Math.PI); s.absarc(-a, -b, r, Math.PI, Math.PI * 1.5); s.absarc(a, -b, r, Math.PI * 1.5, Math.PI * 2);
      const bev = Math.min(r, d / 2) * 0.5;
      g = new T.ExtrudeGeometry(s, { depth: d - 2 * bev, bevelThickness: bev, bevelSize: bev * 0.9, bevelOffset: -bev * 0.9, bevelSegments: 3, curveSegments: 6 });
      g.translate(0, 0, -d / 2 + bev);
    } else g = new T.BoxGeometry(w, h, d);
    if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); if (rz) g.rotateZ(rz);
    return g.translate(x, y, z);
  }

  // cylinder between two points
  function rod(a, b, r, seg = 12, r2 = r, open = false) {
    const A = new T.Vector3(...a), d = new T.Vector3(...b).sub(A), g = new T.CylinderGeometry(r2, r, d.length(), seg, 1, open);
    g.translate(0, d.length() / 2, 0);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()));
    return g.translate(A.x, A.y, A.z);
  }

  function tube(points, r, seg = 40, closed = false) {
    return new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p)), closed, 'centripetal'), seg, r, 8, closed);
  }

  const mirrored = f => [f(1), f(-1)].flat();

  /* ---------- attachment points ---------- */

  function fit(three, model, car) {
    T = three;
    const { sm, spec } = model, { box: bx } = spec, W = bx.w, H = bx.h;
    const c = { sm, spec, car, W, H, fw: spec.f, rw: spec.r };

    // wheel arches: the first body panel met when going out from the wheel centre
    const arch = w => {
      const ref = median(range(9, t => sm.side(w.x + lerp(-0.12, 0.12, t), w.y + w.r * 1.3)).filter(v => v !== null)) ?? w.z1;
      const rs = [];
      for (let a = 25; a <= 155; a += 8) {
        const ca = Math.cos(a * Math.PI / 180), sa = Math.sin(a * Math.PI / 180);
        for (let r = w.r * 0.8; r < w.r * 1.7; r += 0.01) {
          const z = sm.side(w.x + ca * r, w.y + sa * r);
          if (z !== null && z > Math.min(ref, w.z1) - 0.09) { rs.push(r); break; }
        }
      }
      return { r: clamp(median(rs) || w.r * 1.12, w.r * 0.97, w.r * 1.32), z: Math.max(ref, w.z1 - 0.04) };
    };
    c.fa = arch(spec.f);
    c.ra = arch(spec.r);

    c.F = end(c, 1);
    c.R = end(c, -1);

    // hood: from the base of the windshield to the nose
    const top = (x, z) => { const l = []; for (const d of [-0.02, 0, 0.02]) for (const e of [-0.02, 0, 0.02]) { const v = sm.top(x + d, z + e); if (v !== null) l.push(v); } return median(l); };
    c.top = top;
    const isRole = (map, u, v, role) => { const m = map.m[v * map.nu + u]; return m >= 0 && (spec[role] || []).includes(m); };
    let cowl = null, run = 0;
    for (let x = spec.f.x + 0.35; x > spec.f.x - 1.4; x -= Car3D.CELL) {
      if (isRole(sm.maps.top, sm.cx(x), sm.cz(0.12), 'g')) { if (++run === 4) { cowl = x + 0.08; break; } } else run = 0;
    }
    if (cowl === null) { // no separate glass: where the surface starts to climb
      let prev = top(spec.f.x + 0.3, 0.1);
      for (let x = spec.f.x + 0.2; x > spec.f.x - 1.4; x -= 0.1) { const y = top(x, 0.1); if (y - prev > 0.042) { cowl = x + 0.08; break; } prev = y; }
    }
    c.cowl = clamp(cowl ?? spec.f.x - 0.45, spec.f.x - 1.1, spec.f.x + 0.45);
    let nose = c.F.x;
    for (let x = c.F.x; x > spec.f.x; x -= 0.02) { const a = top(x, 0.15), b = top(x - 0.1, 0.15); if (a !== null && b !== null && b - a < 0.05 && a > c.F.cut) { nose = x; break; } }
    c.nose = clamp(nose, spec.f.x + 0.15, c.F.x - 0.03);
    c.hoodHalf = x => { // stays clear of the headlights and the fender tops
      let z = W * 0.76;
      for (let q = 0.3 * W; q < z; q += 0.02) if (isRole(sm.maps.top, sm.cx(x), sm.cz(q), 'h') || isRole(sm.maps.top, sm.cx(x), sm.cz(-q), 'h')) { z = q - 0.02; break; }
      // and stops where the body falls away to the side
      let y = top(x, 0.1);
      for (let q = 0.16; q < z; q += 0.04) { const v = top(x, q); if (v === null || y === null || y - v > 0.026) { z = q - 0.05; break; } y = Math.min(y, v); }
      return Math.max(z, 0.2);
    };

    // roof
    const near = median([0.35, 0.4, 0.45, 0.5, 0.55].flatMap(t => [-0.12, 0, 0.12].map(z => top(lerp(spec.r.x, spec.f.x, t), z) ?? 0))); let roofY = top(lerp(spec.r.x, spec.f.x, 0.45), 0) ?? H;
    if (near - roofY > 0.3) roofY = near;      // measured through a gap in the roof
    let r0 = null, r1 = null;
    for (let x = spec.r.x - 0.9; x < c.cowl; x += 0.02) { const y = top(x, 0); if (y !== null && y > roofY - 0.075) { if (r0 === null) r0 = x; r1 = x; } }
    c.roof = { x0: r0 ?? spec.r.x, x1: r1 ?? 0, y: roofY, z: 0 };
    for (let z = 0.2; z < W; z += 0.02) { const y = top((c.roof.x0 + c.roof.x1) / 2, z); if (y !== null && y > roofY - 0.1) c.roof.z = z; }
    c.roof.z = clamp(c.roof.z, 0.35, W);

    // the trailing edge a spoiler sits on: the furthest point back and up
    const deckAt = z => {
      let best = null, bs = -1e9;
      for (let x = spec.r.x + 0.1; x > bx.x0 - 0.02; x -= 0.02) { const y = top(x, z); if (y === null || y < H * 0.45 || y > roofY + 0.1) continue;   // no antennas
        const s = -x * 0.8 + y; if (s > bs) { bs = s; best = { x, y }; } }
      return best;
    };
    const zs = range(13, t => t * W * 0.78), raw = zs.map(deckAt), mid = raw[0] || { x: bx.x0 + 0.1, y: H * 0.65 };
    const deck = raw.map(d => d && Math.abs(d.y - mid.y) < 0.2 && Math.abs(d.x - mid.x) < 0.45 ? d : null);
    deck[0] = deck[0] || mid;
    for (let i = 1; i < deck.length; i++) if (!deck[i]) deck[i] = { x: deck[i - 1].x + 0.01, y: deck[i - 1].y - 0.004 };
    const soft = deck.map((_, i) => { const l = [deck[Math.max(0, i - 1)], deck[i], deck[Math.min(12, i + 1)]]; return { x: (l[0].x + l[1].x + l[2].x) / 3, y: (l[0].y + l[1].y + l[2].y) / 3 }; });
    c.deck = z => { const t = clamp(Math.abs(z) / (W * 0.78), 0, 0.9999) * 12, i = Math.floor(t); return { x: lerp(soft[i].x, soft[i + 1].x, t - i), y: lerp(soft[i].y, soft[i + 1].y, t - i) }; };
    c.deckOnRoof = mid.y > roofY - 0.22;

    // lamps, as seen from the front and the back
    const lamp = (map, role, e) => {
      const l = [];
      for (let v = 0; v < map.nv; v++) for (let u = 0; u < map.nu; u++) if (isRole(map, u, v, role)) { const z = Math.abs((u + 0.5) * Car3D.CELL - sm.W), y = (v + 0.5) * Car3D.CELL; if (z > W * 0.42 && y > e.bottom + 0.1) l.push([z, y]); }
      if (l.length > 25) { const zz = l.map(p => p[0]).sort((a, b) => a - b), yy = l.map(p => p[1]).sort((a, b) => a - b), q = (a, t) => a[Math.floor((a.length - 1) * t)]; return { z0: q(zz, 0.08), z1: q(zz, 0.92), y0: q(yy, 0.1), y1: q(yy, 0.9), known: true }; }
      const h = e.noseTop - e.bottom;
      return { z0: W * 0.6, z1: W * 0.86, y0: e.bottom + h * 0.7, y1: e.bottom + h * 0.88, known: false };
    };
    c.head = lamp(sm.maps.front, 'h', c.F);
    c.tail = lamp(sm.maps.rear, 't', c.R);

    // door mirrors: what sticks out next to the front windows
    {
      const X = range(46, t => c.cowl + 0.3 - t * 1.05), Y = range(27, t => H * (0.5 + t * 0.34)), door = Y.map(y => median(range(9, t => sm.side(c.cowl - 0.75 - t * 0.55, y)).filter(v => v !== null)) ?? W * 0.8);
      const hit = [];
      X.forEach(x => Y.forEach((y, j) => { const z = sm.side(x, y), k = sm.side(x, y - 0.24); if (z !== null && z > door[j] + 0.07 && (k === null || z > k + 0.02)) hit.push([x, y, z, door[j]]); }));
      const found = hit.length > 12, m = i => hit.map(p => p[i]);
      c.mirror = found
        ? { x0: Math.min(...m(0)) - 0.03, x1: Math.max(...m(0)) + 0.03, y0: Math.min(...m(1)) - 0.03, y1: Math.max(...m(1)) + 0.04, z: Math.max(...m(3)) + 0.02, out: Math.max(...m(2)), found }
        : { x0: c.cowl - 0.3, x1: c.cowl - 0.1, y0: H * 0.64, y1: H * 0.64 + 0.14, z: sm.side(c.cowl - 0.25, H * 0.62) ?? W * 0.86, out: 0, found };
    }

    // side sills
    c.sill = x => { for (let y = 0.06; y < 0.6; y += 0.02) { const z = sm.side(x, y); if (z !== null && z > W * 0.72) return y; } return 0.22; };
    return c;
  }

  // one end of the car (dir 1 = front, -1 = rear): bumper outline and heights
  function end(c, dir) {
    const { sm, spec, W } = c, w = dir > 0 ? spec.f : spec.r, a = dir > 0 ? c.fa : c.ra;
    const face = dir > 0 ? sm.front : sm.rear, tipX = dir > 0 ? spec.box.x1 : spec.box.x0;
    const cx = w.x + dir * (a.r + 0.015);
    const e = { dir, cx, x: tipX };
    const reach = y => { let m = null; for (const z of [0, 0.1, 0.2, 0.3, 0.4]) { const x = face(z, y); if (x !== null && (m === null || x * dir > m * dir)) m = x; } return m; };
    const xs = [];
    for (let y = 0.04; y < c.H; y += 0.02) xs.push([y, reach(y)]);
    const far = Math.max(...xs.map(q => q[1] === null ? -9 : q[1] * dir));
    e.x = far * dir;
    const over = Math.max(0.2, far - cx * dir);
    e.bottom = (xs.find(q => q[1] !== null && q[1] * dir > far - over * 0.45) || [0.18])[0];
    e.noseTop = (xs.filter(q => q[1] !== null && q[1] * dir > far - Math.min(0.3, over * 0.5)).pop() || [0.7])[0];
    e.bottom = clamp(e.bottom, 0.08, 0.5);
    e.noseTop = Math.max(e.noseTop, e.bottom + 0.25);
    // where the bumper ends and the lamps, grille or trunk begin
    const map = dir > 0 ? sm.maps.front : sm.maps.rear, ids = dir > 0 ? spec.h : spec.t, ys = [];
    for (let v = 0; v < map.nv; v++) for (let u = 0; u < map.nu; u++) if ((ids || []).includes(map.m[v * map.nu + u]) && Math.abs((u + 0.5) * Car3D.CELL - sm.W) > W * 0.45) { const y = (v + 0.5) * Car3D.CELL; if (y > e.bottom + 0.15) ys.push(y); }
    ys.sort((p, q) => p - q);
    const h = e.noseTop - e.bottom, guess = e.bottom + h * (dir > 0 ? 0.62 : 0.5);
    e.cut = ys.length > 25 ? clamp(ys[Math.floor(ys.length * 0.06)] - 0.015, e.bottom + h * 0.38, e.bottom + h * 0.72) : guess;

    // visual hull: furthest point of the body in direction phi at height y
    const hull = (phi, y) => {
      const cp = Math.cos(phi), sp = Math.sin(phi);
      for (let r = over + W; r > 0.15; r -= 0.01) {
        const x = cx + dir * r * cp, z = r * sp, f = face(z, y);
        if (f === null || x * dir > f * dir + 0.005) continue;
        const s = sm.side(x, y);
        if (s !== null && z <= s) return r;
      }
      return null;
    };
    const N = 41, M = 14, rows = [];
    for (let j = 0; j < M; j++) {
      const y = lerp(e.bottom + 0.01, e.cut, j / (M - 1));
      rows.push(range(N, t => hull(t * Math.PI / 2, y)));
    }
    // fill gaps from the neighbours, then smooth so grilles and vents do not dent the new surface
    for (let i = 0; i < N; i++) {
      const col = rows.map(r => r[i]).filter(v => v !== null), m = median(col);
      for (const r of rows) if (r[i] === null || (m !== null && r[i] < m - 0.12)) r[i] = m;
    }
    for (const r of rows) { let last = r.find(v => v !== null) ?? W; for (let i = 0; i < N; i++) { if (r[i] === null) r[i] = last; last = r[i]; } }
    const blur = (get, set, n) => { for (let k = 0; k < 3; k++) { const v = range(n, (_, i) => get(i)); for (let i = 0; i < n; i++) set(i, (v[Math.max(0, i - 1)] + 2 * v[i] + v[Math.min(n - 1, i + 1)]) / 4); } };
    for (const r of rows) blur(i => r[i], (i, v) => { r[i] = v; }, N);
    for (let i = 0; i < N; i++) blur(j => rows[j][i], (j, v) => { rows[j][i] = v; }, M);

    // outline at each height, evenly spaced along its length: t = 0 at the middle, 1 at the wheel arch
    const lines = rows.map(r => {
      const p = r.map((q, i) => { const phi = i / (N - 1) * Math.PI / 2; return [cx + dir * q * Math.cos(phi), q * Math.sin(phi)]; });
      const len = [0];
      for (let i = 1; i < N; i++) len.push(len[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
      return t => {
        const L = clamp(t, 0, 1) * len[N - 1];
        let i = 1;
        while (i < N - 1 && len[i] < L) i++;
        const k = (L - len[i - 1]) / (len[i] - len[i - 1] || 1);
        return [lerp(p[i - 1][0], p[i][0], k), lerp(p[i - 1][1], p[i][1], k)];
      };
    });
    // surface point: t along the outline (-1..1), y height, off = distance out from the original surface
    e.at = (t, y, off = 0) => {
      const v = clamp((y - e.bottom - 0.01) / (e.cut - e.bottom - 0.01), 0, 1) * (M - 1), j = Math.min(M - 2, Math.floor(v)), k = v - j, s = t < 0 ? -1 : 1, u = Math.abs(t);
      const g = q => { const a = lines[j](q), b = lines[j + 1](q); return [lerp(a[0], b[0], k), lerp(a[1], b[1], k)]; };
      const p = g(u);
      let n = [dir, 0];
      if (u > 0.01) { const a = g(Math.max(0, u - 0.04)), b = g(Math.min(1, u + 0.04)), dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; n = [dz / l * dir, -dx / l * dir]; }
      return [p[0] + n[0] * off, y, s * (p[1] + n[1] * off)];
    };
    e.width = W;
    return e;
  }

  /* ---------- front and rear bumpers ---------- */

  const along = (e, y, t0, t1, n) => range(n, t => { const u = lerp(t0, t1, t); return (o, up) => e.at(u, y + up, o); });

  // a full replacement bumper: painted shell with modelled openings, mesh inserts and blades
  function shell(c, e, M, layout) {
    const { tk, vk, open, off, dark } = layout, h = e.cut - e.bottom + (layout.drop || 0), yb = e.bottom - (layout.drop || 0);
    const y = v => yb + v * h, NU = 6, NV = 5;
    const us = [], vs = [];
    for (let i = 0; i < tk.length - 1; i++) for (let k = 0; k < NU; k++) us.push([i, k / NU]);
    us.push([tk.length - 2, 1]);
    for (let j = 0; j < vk.length - 1; j++) for (let k = 0; k < NV; k++) vs.push([j, k / NV]);
    vs.push([vk.length - 2, 1]);
    const tilt = layout.tilt || 0;
    const tAt = (i, k, v) => { const f = q => q === 0 || q === tk.length - 1 ? tk[q] : tk[q] + Math.sign(tk[q]) * tilt * (v - 0.4); return lerp(f(i), f(i + 1), k); };
    const vAt = (j, k) => lerp(vk[j], vk[j + 1], k);
    const offAt = v => { let j = 0; while (j < off.length - 2 && v > off[j + 1][0]) j++; const k = clamp((v - off[j][0]) / (off[j + 1][0] - off[j][0]), 0, 1), s = k * k * (3 - 2 * k); return lerp(off[j][1], off[j + 1][1], s); };
    const P = (i, k, v, d = 0) => e.at(tAt(i, k, v), y(v), offAt(v) + d);
    const rows = vs.map(([j, kv]) => us.map(([i, ku]) => P(i, ku, vAt(j, kv))));
    const cell = (i, j) => [Math.min(tk.length - 2, Math.floor(i / NU)), Math.min(vk.length - 2, Math.floor(j / NV))];
    const isOpen = (i, j) => open.some(o => o[0] === i && o[1] === j), isDark = (i, j) => (dark || []).some(o => o[0] === i && o[1] === j);
    const painted = sheet(rows, (i, j) => { const q = cell(i, j); return !isOpen(...q) && !isDark(...q); });
    const black = [], net = [], blades = [];
    if (dark) black.push(sheet(rows, (i, j) => isDark(...cell(i, j))));
    const D = layout.depth || 0.07;
    for (const [i, j] of open) {
      const loop = [], S = 8;
      for (let k = 0; k < S; k++) loop.push([k / S, 0]);
      for (let k = 0; k < S; k++) loop.push([1, k / S]);
      for (let k = 0; k < S; k++) loop.push([1 - k / S, 1]);
      for (let k = 0; k < S; k++) loop.push([0, 1 - k / S]);
      loop.push([0, 0]);
      const q = (u, w, d) => P(i, u, vAt(j, w), d);
      black.push(sheet([loop.map(l => q(l[0], l[1], 0.004)), loop.map(l => q(lerp(0.5, l[0], 0.94), lerp(0.5, l[1], 0.9), -0.015)), loop.map(l => q(lerp(0.5, l[0], 0.92), lerp(0.5, l[1], 0.88), -D))]));
      net.push(sheet(range(5, w => range(9, u => q(u, w, -D + 0.004)))));
      if (layout.blade && Math.abs(tk[i] + tk[i + 1]) < 0.2) for (const w of layout.blade) {
        blades.push(...sweep(range(17, t => (o, up) => { const p = q(t, w, -0.02 + o); p[1] += up; return p; }), [[-0.03, -0.006], [0.012, -0.004], [0.012, 0.004], [-0.03, 0.006]]));
      }
    }
    // close the ends into the wheel arches and tuck the top edge under the panel above
    for (const t of [-1, 1]) black.push(sheet([0, 0.35].map(d => range(9, v => { const p = e.at(t, y(v), offAt(v)); return [p[0], p[1], p[2] - t * d]; }))));
    black.push(sheet([0, -0.05].map(d => us.map(([i, k]) => P(i, k, 1, d)))));
    black.push(sheet([0, -0.25].map(d => us.map(([i, k]) => P(i, k, 0, d)))));
    return group(mesh([painted], M.paint), mesh(black, M.black), net.length && mesh(net, M.mesh), blades.length && mesh(blades, M.carbon));
  }

  const FRONT_SHELLS = {
    sport: {
      tk: [-1, -0.76, -0.5, -0.36, 0.36, 0.5, 0.76, 1], vk: [0, 0.1, 0.2, 0.66, 1], tilt: -0.1, blade: [0.5], drop: 0.02,
      open: [[1, 2], [3, 2], [5, 2]], dark: [0, 1, 2, 3, 4, 5, 6].map(i => [i, 0]),
      off: [[0, 0.035], [0.1, 0.045], [0.2, 0.026], [0.66, 0.02], [1, 0.004]]
    },
    race: {
      tk: [-1, -0.84, -0.6, -0.5, 0.5, 0.6, 0.84, 1], vk: [0, 0.08, 0.16, 0.78, 1], tilt: 0.08, blade: [0.36, 0.68], drop: 0.03,
      open: [[1, 2], [3, 2], [5, 2]], dark: [0, 1, 2, 3, 4, 5, 6].map(i => [i, 0]),
      off: [[0, 0.05], [0.08, 0.055], [0.16, 0.035], [0.78, 0.028], [1, 0.004]]
    }
  };
  const REAR_SHELLS = {
    sport: {
      tk: [-1, -0.86, -0.7, -0.5, 0.5, 0.7, 0.86, 1], vk: [0, 0.34, 0.42, 0.74, 1], tilt: -0.06, drop: 0,
      open: [[1, 2], [5, 2]], dark: [[2, 0], [3, 0], [4, 0]], depth: 0.04,
      off: [[0, 0.01], [0.34, 0.03], [0.42, 0.024], [0.74, 0.02], [1, 0.004]]
    },
    gt: {
      tk: [-1, -0.88, -0.66, -0.56, 0.56, 0.66, 0.88, 1], vk: [0, 0.44, 0.5, 0.84, 1], tilt: 0.05, drop: -0.02,
      open: [[1, 2], [5, 2]], dark: [[2, 0], [3, 0], [4, 0]], depth: 0.05,
      off: [[0, 0.015], [0.44, 0.045], [0.5, 0.036], [0.84, 0.022], [1, 0.004]]
    }
  };
  const replacesBumper = (key, id) => key === 'front' ? !!FRONT_SHELLS[id] : key === 'rear' ? !!REAR_SHELLS[id] : false;

  const LIP = [[-0.03, 0.05], [0.012, 0.045], [0.03, 0.005], [0.05, -0.03], [0.045, -0.042], [-0.06, -0.036]];

  function splitter(c, e, M, y, out) {
    const N = 49, edge = range(N, t => e.at(lerp(-0.9, 0.9, t), y + 0.03, out)), inner = range(N, t => { const p = e.at(lerp(-0.9, 0.9, t), y + 0.03, -0.22); return p; });
    const lift = (p, d) => [p[0], y + d, p[2]];
    const plate = [sheet([edge.map(p => lift(p, 0.006)), inner.map(p => lift(p, 0.006))]), sheet([edge.map(p => lift(p, -0.006)), inner.map(p => lift(p, -0.006))]), sheet([edge.map(p => lift(p, 0.006)), edge.map(p => lift(p, -0.006))])];
    // end fences
    for (const s of [-1, 1]) {
      const a = e.at(s * 0.88, y + 0.03, out), b = e.at(s * 0.7, y + 0.03, out);
      plate.push(...sweep(range(7, t => (o, up) => { const p = e.at(s * lerp(0.7, 0.9, t), y + 0.03, out + o); return [p[0], y + up * lerp(0.35, 1, t), p[2]]; }), [[-0.004, 0], [0.004, 0], [0.004, 0.075], [-0.004, 0.075]]));
    }
    const rods = mirrored(s => {
      const a = e.at(s * 0.3, y + 0.03, out - 0.02), b = e.at(s * 0.3, Math.min(e.cut - 0.02, y + 0.2), 0.012);
      return [rod([a[0], y, a[2]], b, 0.005, 10), rod([a[0], y - 0.002, a[2]], [a[0], y + 0.014, a[2]], 0.012, 10), rod(b, [b[0] - e.dir * 0.02, b[1], b[2]], 0.012, 10)];
    });
    return [mesh(plate, M.carbon), mesh(rods, M.metal)];
  }

  function canards(e, M, off = 0) {
    const g = [], h = e.cut - e.bottom;
    for (const s of [-1, 1]) for (const [v, len] of [[0.42, 1], [0.72, 0.8]]) {
      const y0 = e.bottom + h * v, row = d => range(9, t => { const p = e.at(s * lerp(0.7, 0.7 + 0.24 * len, t), y0, off + d * (0.02 + 0.075 * Math.pow(t, 0.7))); p[1] += 0.055 * t * t - 0.01 + (d ? 0.004 : 0); return p; });
      const a = row(0), b = row(1);
      g.push(sheet([a, b]), sheet([a, b].map(r => r.map(p => [p[0], p[1] - 0.007, p[2]]))), sheet([b, b.map(p => [p[0], p[1] - 0.007, p[2]])]));
      const tip = b[8], tb = a[8];
      g.push(sheet([[tb, tip], [[tb[0], tb[1] + 0.03, tb[2]], [tip[0], tip[1] + 0.03, tip[2]]]]));
    }
    return mesh(g, M.carbon);
  }

  function fogs(e, M) {
    const h = e.cut - e.bottom, rim = [], lens = [];
    for (const s of [-1, 1]) {
      const p = e.at(s * 0.62, e.bottom + h * 0.44, -0.01), q = e.at(s * 0.62, e.bottom + h * 0.44, -0.05);
      rim.push(rod(q, p, 0.042, 24, 0.045, true));
      lens.push(rod(q, e.at(s * 0.62, e.bottom + h * 0.44, -0.018), 0.036, 24, 0.04));
    }
    return [mesh(rim, M.metal), mesh(lens, M.lampFront)];
  }

  function diffuser(c, e, M, race) {
    const w = race ? 0.62 : 0.5, n = race ? 7 : 5, y0 = Math.max(0.09, e.bottom - 0.03), rise = race ? 0.13 : 0.1, out = race ? 0.09 : 0.035;
    const tz = t => e.at(t, e.bottom + 0.04, out);
    const lip = range(25, t => { const p = tz(lerp(-w, w, t)); return [p[0], y0 + rise, p[2]]; });
    const deep = lip.map(p => [p[0] - e.dir * 0.62, y0 - 0.01, p[2] * 0.92]);
    const mid = lip.map((p, i) => [lerp(p[0], deep[i][0], 0.45), y0 + rise * 0.42, lerp(p[2], deep[i][2], 0.45)]);
    const plate = [sheet([lip, mid, deep]), sheet([lip, lip.map(p => [p[0] - e.dir * 0.005, p[1] + 0.035, p[2]]), lip.map(p => [p[0] - e.dir * (out + 0.03), p[1] + 0.045, p[2]])])];
    const fins = [];
    for (let i = 0; i < n; i++) {
      const p = tz(lerp(-w * 0.94, w * 0.94, i / (n - 1))), z = p[2], X = x => p[0] - e.dir * x;
      const s = new T.Shape(), ext = race ? 0.03 : 0;
      s.moveTo(-ext, rise + 0.01); s.lineTo(-ext, race ? -0.01 : 0.03); s.lineTo(0.12, -0.02); s.lineTo(0.56, -0.02); s.lineTo(0.3, rise * 0.3); s.closePath();
      const f = new T.ExtrudeGeometry(s, { depth: 0.008, bevelEnabled: false });
      const a = f.attributes.position;
      for (let k = 0; k < a.count; k++) a.setXYZ(k, X(a.getX(k)), y0 + a.getY(k), z + a.getZ(k) - 0.004);
      f.computeVertexNormals();
      fins.push(f);
    }
    return [mesh(plate, M.carbon), mesh(fins, race ? M.carbon : M.black)];
  }

  /* ---------- fenders ---------- */

  const FLARE = { wide: 0.065, bolt: 0.05, front: 0.055, rear: 0.055 };

  function flare(c, w, a, out, M, kind) {
    const { sm, H } = c, rIn = Math.max(a.r - 0.008, w.r + 0.015), rOut = rIn + (kind === 'bolt' ? 0.085 : 0.13), low = Math.max(0.13, c.sill((c.fw.x + c.rw.x) / 2));
    const lim = Math.asin(clamp((low - w.y) / rIn, -0.95, 0.4)), N = 49;
    const g = { paint: [], bolts: [], inner: [] };
    // body depth next to the arch, smoothed around it
    const zs = range(N, t => {
      const th = lerp(lim, Math.PI - lim, t), l = [];
      for (let r = rOut + 0.02; r > rIn - 0.01; r -= 0.015) { const z = sm.side(w.x + Math.cos(th) * r, w.y + Math.sin(th) * r); if (z !== null && z > a.z - 0.16) l.push(z); }
      return l.length ? Math.max(...l.slice(0, 3)) : null;
    });
    const ref = median(zs.filter(v => v !== null)) ?? a.z;
    for (let i = 0; i < N; i++) if (zs[i] === null) zs[i] = ref;
    for (let k = 0; k < 4; k++) { const v = zs.slice(); for (let i = 0; i < N; i++) zs[i] = (v[Math.max(0, i - 1)] + v[i] * 2 + v[Math.min(N - 1, i + 1)]) / 4; }
    const edge = Math.max(...zs.slice(10, N - 10)) + out;
    for (const s of [-1, 1]) {
      const sec = [[1, -0.012, 0], [0.97, 0.004, 0], [0.8, 0.16, 1], [0.55, 0.52, 1], [0.3, 0.86, 1], [0.1, 1, 1], [0, 1, 1]];
      const pt = (i, r, z) => { const th = lerp(lim, Math.PI - lim, i / (N - 1)); return [w.x + Math.cos(th) * r, Math.min(w.y + Math.sin(th) * r, H), s * z]; };
      // keep the flare under the top of the fender on low cars
      const roomAt = i => { const th = lerp(lim, Math.PI - lim, i / (N - 1)); let r = rOut; while (r > rIn + 0.05 && sm.side(w.x + Math.cos(th) * r, w.y + Math.sin(th) * r) === null) r -= 0.01; return r; };
      const room = range(N, (_, i) => roomAt(i));
      for (let k = 0; k < 3; k++) { const v = room.slice(); for (let i = 0; i < N; i++) room[i] = Math.min(v[i], (v[Math.max(0, i - 1)] + v[i] * 2 + v[Math.min(N - 1, i + 1)]) / 4 + 0.004); }
      const fade = i => { const e = Math.min(i, N - 1 - i) / 5; return e < 1 ? 0.55 + 0.45 * e : 1; };
      const rows = sec.map(q => range(N, (_, i) => pt(i, lerp(rIn, room[i], q[0]), q[2] ? lerp(zs[i], lerp(zs[i], edge, fade(i)), q[1]) : zs[i] + q[1])));
      g.paint.push(sheet(rows));
      const lipZ = i => lerp(zs[i], edge, fade(i));
      g.paint.push(sheet([rows[6], range(N, (_, i) => pt(i, rIn, lipZ(i) - 0.018))]));
      g.inner.push(sheet([range(N, (_, i) => pt(i, rIn, lipZ(i) - 0.018)), range(N, (_, i) => pt(i, rIn + 0.004, zs[i] - 0.1))]));
      if (kind !== 'smooth') for (let i = 4; i < N - 3; i += 5) {
        const a0 = pt(i, lerp(rIn, room[i], 0.87), lerp(zs[i], edge, 0.09)), b0 = [a0[0], a0[1], a0[2] + s * 0.012];
        g.bolts.push(rod(a0, b0, 0.009, 6));
      }
    }
    g.edge = edge;
    return g;
  }

  /* ---------- spoilers and wings ---------- */

  function foil(chord, thick, camber) {
    const top = range(12, t => [t * chord, camber * Math.sin(Math.PI * t) * chord + thick * chord * (1.48 * Math.sqrt(t) - 0.63 * t - 1.76 * t * t + 1.42 * t ** 3 - 0.51 * t ** 4)]);
    const bot = range(12, t => [t * chord, camber * Math.sin(Math.PI * t) * chord - 0.45 * thick * chord * (1.48 * Math.sqrt(t) - 0.63 * t - 1.76 * t * t + 1.42 * t ** 3 - 0.51 * t ** 4)]);
    return top.concat(bot.slice(1, -1).reverse());
  }

  function wing(c, M, swan) {
    const d = c.deck(0.3), onRoof = c.deckOnRoof, half = Math.min(c.W * 0.93, 0.9), chord = 0.27, x = d.x + (onRoof ? 0.02 : 0.04), y = d.y + (onRoof ? 0.13 : 0.3);
    // negative angle: the trailing edge points up
    const ang = 0.16, S = foil(chord, 0.11, -0.06), rotX = (p, q) => [x + 0.14 - p * Math.cos(ang), y + q + p * Math.sin(ang)];
    const main = sweep(range(21, t => (o, u) => { const z = lerp(-half, half, t), sag = -0.018 * Math.pow(Math.abs(t - 0.5) * 2, 3); const r = rotX(o, u); return [r[0], r[1] + sag, z]; }), S);
    const S2 = foil(0.09, 0.12, -0.05);
    const flap = sweep(range(21, t => (o, u) => [x + 0.14 - chord * 0.97 - o * Math.cos(0.5), y + chord * Math.sin(ang) + 0.02 + u + o * Math.sin(0.5), lerp(-half, half, t)]), S2);
    const plates = mirrored(s => { const p = new T.Shape(); p.moveTo(0.17, 0.045); p.lineTo(0.155, -0.06); p.lineTo(-0.15, -0.06); p.lineTo(-0.2, 0.115); p.lineTo(-0.08, 0.105); p.closePath(); const g = new T.ExtrudeGeometry(p, { depth: 0.008, bevelEnabled: false }); return g.translate(x, y, s * half - 0.004); });
    const posts = mirrored(s => {
      const z = s * Math.min(0.42, half * 0.5), dk = c.deck(z), foot = [dk.x + 0.16, (c.top(dk.x + 0.16, z) ?? dk.y)], p = new T.Shape();
      if (swan) { // over the top, holding the wing from above
        const wx = x - 0.02, wy = y + 0.045;
        p.moveTo(foot[0] + 0.09, foot[1] - 0.02); p.bezierCurveTo(foot[0] + 0.08, wy + 0.02, wx + 0.18, wy + 0.13, wx + 0.02, wy + 0.1); p.quadraticCurveTo(wx - 0.05, wy + 0.08, wx - 0.05, wy);
        p.lineTo(wx + 0.05, wy - 0.02); p.quadraticCurveTo(wx + 0.05, wy + 0.055, wx + 0.1, wy + 0.04); p.bezierCurveTo(foot[0] - 0.01, wy, foot[0] - 0.02, foot[1] + 0.12, foot[0] - 0.06, foot[1] - 0.02);
      } else { p.moveTo(foot[0] + 0.1, foot[1] - 0.02); p.lineTo(x + 0.1, y - 0.004); p.lineTo(x - 0.06, y + 0.02); p.lineTo(foot[0] - 0.08, foot[1] - 0.02); }
      p.closePath();
      const g = new T.ExtrudeGeometry(p, { depth: 0.012, bevelEnabled: false, curveSegments: 14 }).translate(0, 0, z - 0.006);
      return [g, box(0.24, 0.012, 0.07, foot[0], foot[1] + 0.004, z, 0, 0, 0)];
    });
    return group(mesh(main.concat(flap), M.carbon), mesh(plates, M.carbon), mesh(posts, swan ? M.black : M.metal));
  }

  // lip and ducktail follow the trailing edge of the trunk (or roof)
  function tailLip(c, mat, h, back, front) {
    const half = c.W * 0.76, st = range(33, t => { const z = lerp(-half, half, t), d = c.deck(z), f = Math.sqrt(clamp((1 - Math.abs(t - 0.5) * 2) / 0.22, 0.12, 1)); return (o, u) => [d.x - o, d.y + (u > 0 ? u * f : u), z]; });
    const on = (o, u) => [o, u];
    const sec = [on(-front, -0.012), on(-front, 0.006), on(-front * 0.45, h * 0.3), on(back * 0.6, h * 0.9), on(back, h), on(back + 0.004, h - 0.012), on(back * 0.4, h * 0.25), on(0.012, -0.03)];
    return group(mesh(sweep(st, sec), mat));
  }

  /* ---------- hood ---------- */

  function hood(c, id, M) {
    const x0 = c.cowl + 0.02, x1 = c.nose - 0.02, NU = 41, NV = 33;
    const Y = range(NU, t => { const x = lerp(x0, x1, t), hw = c.hoodHalf(x); return range(NV, s => { const z = lerp(-hw, hw, s); return [x, c.top(x, z), z]; }); });
    for (const r of Y) for (let j = 0; j < NV; j++) if (r[j][1] === null) r[j][1] = r[NV - 1 - j][1] ?? r[NV >> 1][1] ?? c.F.noseTop;
    // smooth out the measuring grid, then lift the skin just enough to clear the old hood everywhere
    const near = (a, i, j, f) => f(a[Math.max(0, i - 1)][j], a[Math.min(NU - 1, i + 1)][j], a[i][Math.max(0, j - 1)], a[i][Math.min(NV - 1, j + 1)], a[i][j]);
    const pass = (a, f) => a.map((r, i) => r.map((_, j) => near(a, i, j, f))), avg = (p, q, r, s, m) => (p + q + r + s + 4 * m) / 8;
    const raw = Y.map(r => r.map(p => p[1]));
    let base = raw, lift, half = Y.map(r => r[NV - 1][2]);
    for (let k = 0; k < 16; k++) { base = pass(base, avg); half = half.map((v, i) => (half[Math.max(0, i - 1)] + 2 * v + half[Math.min(NU - 1, i + 1)]) / 4); }
    lift = pass(pass(raw.map((r, i) => r.map((v, j) => Math.max(0, Math.min(0.03, v - base[i][j])))), Math.max), Math.max);
    for (let k = 0; k < 8; k++) lift = pass(lift, avg);
    for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) { Y[i][j][1] = base[i][j] + lift[i][j]; Y[i][j][2] = lerp(-half[i], half[i], j / (NV - 1)); }
    const carbon = id === 'carbon' || id === 'carbonvent', vent = id === 'vented' || id === 'carbonvent';
    const up = d => Y.map((r, i) => r.map((p, j) => [p[0], p[1] + d + (i === 0 || i === NU - 1 || j === 0 || j === NV - 1 ? -0.004 : 0), p[2]]));
    const skin = up(0.009), rim = [skin[0], skin[NU - 1], skin.map(r => r[0]), skin.map(r => r[NV - 1])].map(l => sheet([l, l.map(p => [p[0], p[1] - 0.02, p[2]])]));
    const main = carbon ? M.carbon : M.paint, out = [mesh([sheet(skin), ...rim], main)];
    if (vent) {
      const L = x1 - x0, at = (x, z, d) => { const i = clamp((x - x0) / L * (NU - 1), 0, NU - 1.001), r = Y[Math.floor(i)], hw = r[NV - 1][2], j = clamp((z / hw + 1) / 2 * (NV - 1), 0, NV - 1.001), a = Math.floor(i), b = Math.floor(j); return [x, lerp(lerp(Y[a][b][1], Y[a + 1][b][1], i - a), lerp(Y[a][b + 1][1], Y[a + 1][b + 1][1], i - a), j - b) + 0.009 + d, z]; };
      const hole = [], fin = [], hw = c.hoodHalf((x0 + x1) / 2), v = (xa, xb, za, zb, n) => {
        const skew = 0.12 * Math.sign(za + zb);
        const p = (t, s, d) => at(lerp(xa, xb, t), lerp(za, zb, s) - (Math.abs(za + zb) > 0.1 ? skew * (t - 0.5) * 0.5 : 0), d);
        hole.push(sheet(range(9, t => range(7, s => p(t, s, 0.003)))));
        const frame = [[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]].flatMap((q, i, l) => i < 4 ? range(8, k => [lerp(q[0], l[i + 1][0], k), lerp(q[1], l[i + 1][1], k)]) : []);
        fin.push(sheet([frame.map(q => p(q[0], q[1], 0.001)), frame.map(q => p(lerp(0.5, q[0], 0.97), lerp(0.5, q[1], 0.97), 0.014)), frame.map(q => p(lerp(0.5, q[0], 0.9), lerp(0.5, q[1], 0.92), 0.003))]));
        for (let i = 0; i < n; i++) { const t = (i + 0.9) / (n + 0.3); fin.push(sheet([range(7, s => p(t, lerp(0.06, 0.94, s), 0.004)), range(7, s => p(t - 0.75 / n, lerp(0.06, 0.94, s), 0.02))])); }
      };
      v(x0 + L * 0.42, x0 + L * 0.74, -0.16, 0.16, 4);
      for (const s of [-1, 1]) v(x0 + L * 0.2, x0 + L * 0.5, s * hw * 0.5, s * hw * 0.8, 5);
      out.push(mesh(hole, M.void), mesh(fin, carbon ? M.carbon : M.black));
    }
    return group(...out);
  }

  /* ---------- roof, underbody and small parts ---------- */

  // visor over the rear window
  function roofSpoiler(c, M) {
    const r = c.roof, half = r.z * 0.94, x0 = r.x0 + 0.05;
    const st = range(33, t => { const z = lerp(-half, half, t), f = Math.sqrt(clamp((1 - Math.abs(t - 0.5) * 2) / 0.2, 0.1, 1)), x = x0 + 0.1 * Math.pow(z / half, 4), y = c.top(x, z) ?? r.y; return (o, u) => [x - o * (o > 0 ? f : 1), y + u, z]; });
    return group(mesh(sweep(st, [[-0.14, -0.012], [-0.14, 0.004], [0.02, 0.018], [0.2, 0.016], [0.215, 0.004], [0.2, -0.008], [0.02, -0.014]]), M.paint));
  }

  // new door mirrors in place of the car's own
  function mirrors(c, id, M) {
    const m = c.mirror, race = id === 'race', x = (m.x0 + m.x1) / 2, y = (m.y0 + m.y1) / 2 + (race ? 0.02 : 0), z0 = m.z - 0.03, w = race ? 0.15 : 0.2, h = race ? 0.085 : 0.125, z = z0 + (race ? 0.17 : 0.12) + w / 2;
    const cap = [], glass = [], arm = [];
    for (const s of [-1, 1]) {
      const g = new T.SphereGeometry(0.5, 32, 20), p = g.attributes.position, sq = (v, k) => Math.sign(v) * Math.pow(Math.abs(v) * 2, k) / 2;
      for (let i = 0; i < p.count; i++) { const X = p.getX(i); p.setXYZ(i, X > 0 ? X * (race ? 0.2 : 0.26) : Math.max(X * 0.2, -0.045), sq(p.getY(i), 0.7) * h, sq(p.getZ(i), 0.6) * w); }
      g.computeVertexNormals();
      cap.push(g.translate(x, y, s * z));
      glass.push(box(0.004, h * 0.8, w * 0.84, x - 0.047, y, s * z, 0, 0, 0, 0.02));
      if (race) arm.push(rod([x + 0.02, y - 0.05, s * z0], [x + 0.02, y - 0.01, s * (z - w * 0.3)], 0.009, 10));
      else for (const d of [-0.025, 0.025]) arm.push(box(0.055, 0.014, z - w * 0.35 - z0, x + 0.02, y - h * 0.24 + d, s * (z0 + z - w * 0.35) / 2, 0, 0, 0, 0.006));
    }
    return group(mesh(cap, id === 'carbon' ? M.carbon : race ? M.black : M.paint), mesh(arm, M.black), mesh(glass, M.polish));
  }

  function roofPart(c, id, M) {
    const r = c.roof, L = r.x1 - r.x0, y = (x, z) => c.top(x, z) ?? r.y, xm = (r.x0 + r.x1) / 2;
    if (id === 'rack' || id === 'box') {
      const z0 = r.z * 0.86, len = Math.max(0.9, L * 0.88), rails = [], bars = [];
      for (const s of [-1, 1]) {
        const xs = [-0.5, -0.38, 0, 0.38, 0.5], h = [0.0, 0.075, 0.085, 0.075, 0.0];
        rails.push(tube(xs.map((q, i) => { const x = xm + q * len; return [x, y(x, s * z0) + h[i], s * z0]; }), 0.014, 40));
      }
      for (const q of [-0.26, 0.26]) { const x = xm + q * len; bars.push(box(0.05, 0.018, 2 * z0, x, y(x, 0) + 0.085, 0, 0, 0, 0, 0.008)); }
      const g = [mesh(rails, M.metal), mesh(bars, M.black)];
      if (id === 'box') {
        const bl = Math.min(1.7, len * 1.05), b = new T.SphereGeometry(0.5, 40, 20), p = b.attributes.position;
        const sq = (v, k) => Math.sign(v) * Math.pow(Math.abs(v) * 2, k) / 2;
        for (let i = 0; i < p.count; i++) { const X = sq(p.getX(i), 0.45), Yv = sq(p.getY(i), 0.5), Z = sq(p.getZ(i), 0.4); p.setXYZ(i, xm + X * bl, y(xm, 0) + 0.29 + Yv * 0.36 * (X > 0 ? 1 - X * 0.5 : 1), Z * 0.78); }
        b.computeVertexNormals();
        g.push(mesh([b], M.black), mesh([box(bl * 0.98, 0.012, 0.795, xm, y(xm, 0) + 0.27, 0)], M.metal));
      }
      return group(...g);
    }
    if (id === 'lightbar') {
      const x = r.x1 - 0.06, half = r.z * 0.82, yb = y(x, 0) + 0.07, h = range(25, t => { const z = lerp(-half, half, t); return [x - 0.12 * Math.pow(z / half, 2), yb, z]; });
      const st = h.map(p => (o, u) => [p[0] + o, p[1] + u, p[2]]);
      const cells = [];
      for (let i = 1; i < 24; i++) cells.push(box(0.012, 0.05, 2 * half / 26, h[i][0] + 0.031, h[i][1], h[i][2]));
      const legs = mirrored(s => box(0.05, 0.08, 0.02, h[2][0] - 0.01, yb - 0.045, s * half * 0.84));
      const ends = mirrored(s => { const p = h[s > 0 ? 24 : 0]; return box(0.075, 0.076, 0.012, p[0], yb, p[2] + s * 0.005); });
      return group(mesh(sweep(st, [[-0.035, -0.03], [0.03, -0.034], [0.03, 0.034], [-0.035, 0.03]]).concat(legs, ends), M.black), mesh(cells, M.lampFront));
    }
    // scoop
    const x0 = r.x1 - 0.12, wd = 0.17, len = 0.42, hgt = 0.1;
    const sk = range(13, t => range(17, s => { const a = s * Math.PI, x = x0 - t * len, k = Math.pow(1 - t, 0.7), z = -Math.cos(a) * wd * lerp(1, 0.55, t); return [x, y(x, z) + 0.004 + Math.pow(Math.sin(a), 0.55) * hgt * k, z]; }));
    const lip = tube(sk[0], 0.008, 30), dark = sheet([sk[0].map(p => [p[0] - 0.03, p[1], p[2]]), sk[0].map(p => [p[0] - 0.03, y(p[0], p[2]) + 0.002, p[2]])]);
    return group(mesh([sheet(sk), lip], M.paint), mesh([dark], M.void));
  }

  function skirts(c, id, M) {
    const x1 = c.fw.x - c.fa.r - 0.02, x0 = c.rw.x + c.ra.r + 0.02, N = 25, g = [], fins = [];
    const ys = range(N, t => c.sill(lerp(x0, x1, t))), y = median(ys);
    const zs = range(N, t => { const x = lerp(x0, x1, t), l = [0.03, 0.06, 0.1].map(d => c.sm.side(x, y + d)).filter(v => v !== null); return l.length ? Math.max(...l) : c.W * 0.9; });
    for (let k = 0; k < 4; k++) { const v = zs.slice(); for (let i = 0; i < N; i++) zs[i] = (v[Math.max(0, i - 1)] + v[i] * 2 + v[Math.min(N - 1, i + 1)]) / 4; }
    for (const s of [-1, 1]) {
      const st = range(N, (t, i) => (o, u) => [lerp(x0, x1, t), y + u, s * (zs[i] + o)]);
      if (id === 'sport') g.push(...sweep(st, t => { const k = 1 + 0.5 * Math.pow(Math.abs(t - 0.5) * 2, 4); return [[-0.03, 0.095 * k], [0.008, 0.088 * k], [0.026, 0.03], [0.052, -0.02], [0.05, -0.05], [-0.06, -0.045]]; }));
      else {
        g.push(...sweep(st, t => { const f = clamp(Math.min(t, 1 - t) / 0.06, 0.3, 1); return [[-0.08, -0.012], [0.085 * f, -0.018], [0.085 * f, -0.03], [-0.08, -0.026]]; }));
        g.push(...sweep(st, [[-0.02, 0.05], [0.007, 0.046], [0.012, -0.015], [-0.02, -0.015]]));
        for (const q of [0.03, 0.12, 0.21]) { const i = Math.round(q * (N - 1)), x = lerp(x0, x1, q); fins.push(box(0.16, 0.07, 0.006, x + 0.04, y + 0.012, s * (zs[i] + 0.075), 0, s * 0.1, 0.18)); }
      }
    }
    return id === 'sport' ? group(mesh(g, M.paint)) : group(mesh(g, M.carbon), mesh(fins, M.carbon));
  }

  function tips(c, id, M) {
    const e = c.R, tubeG = [], inner = [], y = e.bottom + 0.055, one = (x, yy, z, dx, dz, r) => {
      const L = 0.2, l = Math.hypot(dx, dz), u = [dx / l, dz / l];
      const a = [x - u[0] * L, yy + 0.01, z - u[1] * L], b = [x + u[0] * 0.035, yy, z + u[1] * 0.035];
      tubeG.push(rod(a, b, r, 28, r, true), rod(a, b, r - 0.006, 28, r - 0.006, true));
      tubeG.push(new T.TorusGeometry(r - 0.003, 0.0045, 8, 28).rotateY(Math.atan2(u[0], u[1])).translate(...b));
      inner.push(rod(a, [b[0] - u[0] * 0.07, b[1], b[2] - u[1] * 0.07], r - 0.007, 20));
    };
    if (id === 'side') for (const s of [-1, 1]) { const x = c.rw.x + c.ra.r + 0.22, yy = Math.max(0.1, c.sill(x) - 0.03), z = c.sm.side(x, yy + 0.08) ?? c.W * 0.9; for (const d of [0, 0.1]) one(x + d, yy, s * z, -0.35, s, 0.036); }
    else {
      const at = (t, r) => { const p = e.at(t, y, 0.0); one(p[0], y, p[2], e.dir, 0, r); };
      if (id === 'single') at(0.42, 0.052);
      if (id === 'dual') { at(0.45, 0.046); at(-0.45, 0.046); }
      if (id === 'quad') for (const t of [0.39, 0.52]) { at(t, 0.041); at(-t, 0.041); }
    }
    return group(mesh(tubeG, M.tip), mesh(inner, M.void));
  }

  function plate(c, M) {
    const g = [];
    for (const e of [c.F, c.R]) {
      const { sm } = c, face = e.dir > 0 ? sm.front : sm.rear, h = 0.115, w = 0.52;
      let best = null, bs = 1e9;
      const lo = e.bottom + 0.08, hi = e.dir > 0 ? e.cut - 0.05 : Math.max(e.cut, e.noseTop - 0.05);
      for (let y = lo; y < hi; y += 0.02) {
        const xs = [];
        for (const v of [-0.5, 0, 0.5]) for (const z of [0, 0.12, 0.24]) xs.push(face(z, y + v * h));
        if (xs.some(x => x === null)) continue;
        const m = Math.max(...xs.map(x => x * e.dir)), s = xs.reduce((a, x) => a + m - x * e.dir, 0) + Math.abs(y - lerp(lo, hi, e.dir > 0 ? 0.35 : 0.6)) * 0.35 + (e.x * e.dir - m) * 0.4;
        if (s < bs) { bs = s; best = { y, x: m * e.dir, tilt: Math.atan2((xs[6] - xs[0]) * e.dir, h) }; }
      }
      best = best || { y: (lo + hi) / 2, x: e.x, tilt: 0 };
      if (c.on && c.on(e.dir > 0 ? 'front' : 'rear')) best = { y: e.dir > 0 ? e.bottom + (e.cut - e.bottom) * 0.8 : e.bottom + (e.cut - e.bottom) * 0.62, x: e.at(0, e.bottom + (e.cut - e.bottom) * 0.7, 0.05)[0], tilt: 0 };
      const p = new T.PlaneGeometry(w, h).rotateX(-clamp(best.tilt, -0.5, 0.5)).rotateY(e.dir * Math.PI / 2).translate(best.x + e.dir * 0.014, best.y, 0);
      const back = new T.BoxGeometry(w + 0.012, h + 0.012, 0.01).rotateX(-clamp(best.tilt, -0.5, 0.5)).rotateY(e.dir * Math.PI / 2).translate(best.x + e.dir * 0.008, best.y, 0);
      const m = new T.Mesh(p, M.plate);
      g.push(m, mesh([back], M.black));
    }
    return group(...g);
  }

  function drl(c, M) {
    const e = c.F, h = c.head, tFor = z => { for (let t = 0; t < 1; t += 0.01) if (Math.abs(e.at(t, e.cut)[2]) >= z) return t; return 0.9; };
    const y = h.known ? h.y0 + 0.012 : e.cut + 0.01, { sm } = c;
    const g = mirrored(s => {
      const pts = range(9, t => { const z = lerp(h.z0 + 0.02, h.z1, t), yy = y + 0.03 * Math.pow(t, 3), a = sm.front(z, yy), b = e.at(tFor(z), e.cut)[0]; return [Math.max(a ?? -9, a === null ? b : a - 0.0) + 0.008, yy, s * z]; });
      for (let i = 1; i < 8; i++) pts[i][0] = Math.max(pts[i][0], (pts[i - 1][0] + pts[i + 1][0]) / 2);
      return tube(pts, 0.006, 30);
    });
    return group(mesh(g, M.drl));
  }

  // full-width LED bar between the taillights
  function tailBar(c, M) {
    const { sm } = c, y = lerp(c.tail.y0, c.tail.y1, 0.55), half = c.tail.z1 * 0.94, pts = range(33, t => { const z = lerp(-half, half, t), x = sm.rear(z, y); return [x, y, z]; });
    const xs = pts.map(p => p[0]).filter(v => v !== null), mx = median(xs) ?? c.R.x;
    for (const p of pts) if (p[0] === null || Math.abs(p[0] - mx) > 0.4) p[0] = mx;
    for (let k = 0; k < 2; k++) for (let i = 1; i < 32; i++) pts[i][0] = Math.min(pts[i][0], (pts[i - 1][0] + pts[i + 1][0]) / 2);
    const st = pts.map(p => (o, u) => [p[0] - 0.012 + o, p[1] + u, p[2]]);
    return group(mesh(sweep(st, [[0.02, -0.013], [-0.002, -0.013], [-0.002, 0.013], [0.02, 0.013]]), M.lampRear), mesh(sweep(st, [[0.02, -0.02], [0.003, -0.02], [0.003, 0.02], [0.02, 0.02]]), M.black));
  }

  /* ---------- wheels ---------- */

  // built around the origin with the outside facing +z

  function wheel(cfg, o, M) {
    const { R, width: w } = o, rim = clamp(cfg.rimSize * 0.0127 + 0.006, R * 0.52, R * 0.87), h = w / 2, tyre = [], tread = [], white = [], face = [], bar = [], dark = [], bolts = [];
    const lathe = (pts, seg = 72) => new T.LatheGeometry(pts.map(p => new T.Vector2(p[0], p[1])), seg).rotateX(Math.PI / 2);
    // ---- tire
    const off = cfg.tires === 'offroad', slick = cfg.tires === 'semislick', bulge = off ? 0.012 : cfg.tires === 'drift' ? -0.004 : 0.006, sh = off ? 0.012 : slick ? 0.03 : 0.022, tr = off ? R - 0.014 : R;
    const side = s => [[rim - 0.004, s * (h - 0.018)], [rim + 0.012, s * (h - 0.002)], [lerp(rim, tr, 0.45), s * (h + bulge)], [tr - sh, s * (h - 0.006)], [tr - sh * 0.35, s * (h - 0.018)], [tr, s * (h - 0.034)]];
    tyre.push(lathe([...side(-1), ...side(1).reverse()], 96));
    if (cfg.tires === 'whitewall') white.push(lathe([[lerp(rim, tr, 0.3), h + 0.0055], [lerp(rim, tr, 0.52), h + bulge + 0.0025], [lerp(rim, tr, 0.72), h + 0.0045]], 96));
    if (off) {
      const n = 30;
      for (let i = 0; i < n; i++) for (const [z, wd, ph, len] of [[h - 0.022, 0.05, 0, 0.034], [-(h - 0.022), 0.05, 0.5, 0.034], [w * 0.14, w * 0.2, 0.25, 0.04], [-w * 0.14, w * 0.2, 0.75, 0.04]]) tread.push(new T.BoxGeometry(len, 0.02, wd).rotateY(z > 0 ? 0.25 : -0.25).translate(0, tr + 0.004, z).rotateZ((i + ph) / n * Math.PI * 2));
    } else if (!slick) {
      const sport = cfg.tires === 'sport';
      for (const z of cfg.tires === 'drift' ? [-0.3, 0.3] : sport ? [-0.2, 0, 0.2] : [-0.28, -0.09, 0.09, 0.28]) dark.push(new T.CylinderGeometry(tr + 0.0006, tr + 0.0006, sport ? 0.013 : 0.007, 96, 1, true).rotateX(Math.PI / 2).translate(0, 0, z * w));
      if (cfg.tires !== 'drift' && !sport) for (let i = 0; i < 64; i++) for (const s of [-1, 1]) dark.push(new T.BoxGeometry(0.004, 0.0016, w * 0.11).rotateY(s * 0.5).translate(0, tr, s * (h - 0.034 - w * 0.06)).rotateZ((i + (s > 0 ? 0.5 : 0)) / 64 * Math.PI * 2));
    } else for (const z of [-0.12, 0.12]) dark.push(new T.CylinderGeometry(tr + 0.0006, tr + 0.0006, 0.009, 96, 1, true).rotateX(Math.PI / 2).translate(0, 0, z * w));

    if (o.tireOnly) return { spinning: group(mesh([...tyre, ...tread], M.tire), dark.length && mesh(dark, M.rubberDark), white.length && mesh(white, M.whitewall)), rim, face: 0 };

    // ---- barrel and lip
    const st = cfg.wheelStyle, dish = st === 'dish' ? 0.62 : st === 'mesh' ? 0.3 : st === 'steel' ? 0.24 : 0.1, fz = h - 0.012 - dish * w * 0.75, r = rim - 0.004;
    const lip = [[r, h - 0.014], [r + 0.004, h - 0.004], [r - 0.004, h - 0.002], [r - 0.014, h - 0.012]];
    bar.push(lathe([[r - 0.02, -h + 0.02], [r - 0.004, -h + 0.006], [r - 0.004, -h + 0.02], [r - 0.03, -h * 0.5], [r - 0.03, Math.min(fz - 0.01, h * 0.4)], [r - 0.016, h - 0.03], [r - 0.014, h - 0.012]]));
    const lipG = lathe(lip);
    // ---- face: all shapes lie in the xy plane, z = depth
    const ri = r - 0.02, spin = (g, a) => g.rotateZ(a), curve = (g, amount) => { // spokes lean in towards the hub
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const q = Math.hypot(p.getX(i), p.getY(i)) / ri; p.setZ(i, p.getZ(i) + amount * (q * q - 1)); }
      g.computeVertexNormals();
      return g;
    };
    const around = (n, make, ph = 0) => { for (let i = 0; i < n; i++) for (const g of make()) face.push(spin(g, (i / n + ph) * Math.PI * 2)); };
    const lean = st === 'dish' ? 0 : 0.035, d = 0.028;
    // one spoke: centre line mid(t) and half width half(t) from the hub (t = 0) to the barrel (t = 1)
    const spoke = (mid, half, k = lean, r0 = 0.03, thick = d) => {
      const n = 14, prof = [[-1, 0], [-1, 0.72], [-0.86, 0.93], [-0.5, 1], [0, 1.04], [0.5, 1], [0.86, 0.93], [1, 0.72], [1, 0]];
      return [curve(sheet(prof.map(p => range(n, t => { const x = lerp(r0, ri + 0.012, t); return [x, mid(t) + p[0] * half(t), p[1] * thick]; }))), k)];
    };
    const flat = () => 0;
    if (st === '5spoke') around(5, () => spoke(flat, t => 0.03 + 0.016 * Math.pow(Math.abs(t - 0.45) * 2, 2)));
    else if (st === 'multi') around(10, () => spoke(flat, t => 0.0115 + 0.008 * Math.pow(t, 3)));
    else if (st === 'ysplit') around(5, () => [...spoke(t => Math.max(0, t - 0.3) * ri * 0.42, t => 0.0155 - 0.003 * t, lean * 1.4), ...spoke(t => -Math.max(0, t - 0.3) * ri * 0.42, t => 0.0155 - 0.003 * t, lean * 1.4)]);
    else if (st === 'mesh') { for (const s of [-1, 1]) for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, b = a + s * 0.52, z = fz + 0.012; face.push(rod([Math.cos(a) * ri * 0.3, Math.sin(a) * ri * 0.3, z - 0.03], [Math.cos(b) * (ri + 0.012), Math.sin(b) * (ri + 0.012), z], 0.0068, 8)); } for (let i = 0; i < 32; i++) { const a = (i + 0.5) / 32 * Math.PI * 2; bolts.push(rod([Math.cos(a) * (ri + 0.004), Math.sin(a) * (ri + 0.004), fz + 0.014], [Math.cos(a) * (ri + 0.004), Math.sin(a) * (ri + 0.004), fz + 0.026], 0.0045, 6)); } }
    else if (st === 'dish') { around(5, () => spoke(flat, t => 0.036 + 0.03 * t * t, 0)); for (let i = 0; i < 30; i++) { const a = i / 30 * Math.PI * 2; bolts.push(rod([Math.cos(a) * (ri - 0.004), Math.sin(a) * (ri - 0.004), fz + d], [Math.cos(a) * (ri - 0.004), Math.sin(a) * (ri - 0.004), fz + d + 0.014], 0.005, 6)); } }
    else if (st === 'turbine') around(16, () => spoke(t => 0.058 * t * t, t => 0.006 + 0.0085 * t, lean, 0.045, 0.02));
    else { // steel: a pressed disc with round holes
      const s = new T.Shape(); s.absarc(0, 0, ri + 0.014, 0, Math.PI * 2);
      for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2, q = new T.Path(); q.absarc(Math.cos(a) * ri * 0.76, Math.sin(a) * ri * 0.76, ri * 0.105, 0, Math.PI * 2, true); s.holes.push(q); }
      face.push(new T.ExtrudeGeometry(s, { depth: 0.008, bevelThickness: 0.003, bevelSize: 0.002, bevelSegments: 2, curveSegments: 40 }));
      bolts.push(lathe([[0.001, 0.05], [ri * 0.24, 0.045], [ri * 0.36, 0.02], [ri * 0.38, 0]]).translate(0, 0, fz + 0.006));
    }
    if (st !== 'mesh') for (const g of face) g.translate(0, 0, fz);
    // hub, lug nuts and cap
    const hub = [lathe([[0.001, 0.012], [0.03, 0.012], [0.062, 0.006], [0.072, -0.03]]).translate(0, 0, fz + (lean ? 0 : 0.02))];
    if (st !== 'steel') for (let i = 0; i < 5; i++) { const a = (i + 0.5) / 5 * Math.PI * 2; bolts.push(rod([Math.cos(a) * 0.048, Math.sin(a) * 0.048, fz], [Math.cos(a) * 0.048, Math.sin(a) * 0.048, fz + 0.024], 0.0085, 6)); }
    dark.push(new T.CylinderGeometry(0.026, 0.026, 0.004, 24).rotateX(Math.PI / 2).translate(0, 0, fz + 0.014 + (lean ? 0 : 0.02)));
    const spinning = group(mesh([...tyre, ...tread], M.tire), dark.length && mesh(dark, M.rubberDark), white.length && mesh(white, M.whitewall), mesh([...face, ...hub, ...bar], M.rim), mesh([lipG], dish > 0.2 ? M.polish : M.rim), bolts.length && mesh(bolts, M.metal));
    return { spinning, rim, face: fz };
  }

  // disc and caliper; the caliper does not turn with the wheel
  function brake(cfg, rim, width, M, right) {
    const kit = BRAKE_KIT[cfg.brakes] || BRAKE_KIT.stock, look = !cfg.rotor || cfg.rotor === 'stock' ? kit.rotor : cfg.rotor, r = clamp(rim * kit.size, 0.1, rim - 0.035), z = -width * 0.12, holes = [];
    const s = new T.Shape(), hub = new T.Path(), edge = a => r * (look === 'wave' ? 0.975 + 0.025 * Math.cos(a * 12) : 1);
    for (let i = 0; i < 144; i++) { const a = i / 144 * Math.PI * 2; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * edge(a), Math.sin(a) * edge(a)); }
    hub.absarc(0, 0, r * 0.52, 0, Math.PI * 2, true); s.holes.push(hub);
    // two plates with the cooling gap between them
    const plate = q => new T.ExtrudeGeometry(s, { depth: 0.01, bevelEnabled: false, curveSegments: 48 }).translate(0, 0, z + q), vanes = range(36, t => box(r * 0.42, 0.006, 0.01, r * 0.75, 0, z).rotateZ(t * Math.PI * 2 * 35 / 36));
    if (look === 'drilled' || look === 'both') for (let i = 0; i < 48; i++) { const a = i / 48 * Math.PI * 2, q = r * (0.62 + 0.13 * (i % 3)); holes.push(new T.CircleGeometry(0.0045, 10).translate(Math.cos(a) * q, Math.sin(a) * q, z + 0.0155)); }
    if (look === 'slotted' || look === 'both') for (let i = 0; i < 8; i++) holes.push(new T.PlaneGeometry(0.006, r * 0.38).rotateZ(0.5).translate(0, r * 0.76, z + 0.0156).rotateZ(i / 8 * Math.PI * 2 + 0.06));
    const hat = new T.CylinderGeometry(r * 0.52, r * 0.55, 0.04, 40).rotateX(Math.PI / 2).translate(0, 0, z + 0.01);
    const c = new T.Shape(), a0 = Math.PI - kit.span, a1 = Math.PI + kit.span, lo = r * (kit.pistons > 1 ? 0.6 : 0.68), hi = r + 0.016, face = z - 0.035 + kit.deep + 0.006;
    c.absarc(0, 0, hi, a0, a1, false); c.absarc(0, 0, lo, a1, a0, true);
    const cal = [new T.ExtrudeGeometry(c, { depth: kit.deep, bevelThickness: 0.006, bevelSize: 0.005, bevelSegments: 3, curveSegments: 20 }).translate(0, 0, z - 0.035)], bolts = [];
    // piston housings and bolts on the outside
    for (let i = 0; i < kit.pistons; i++) { const a = Math.PI + ((i + 0.5) / kit.pistons * 2 - 1) * kit.span * 0.86, q = (lo + hi) / 2, w = Math.min((hi - lo) * 0.36, kit.span * r * 0.86 / kit.pistons * 0.8); cal.push(new T.CylinderGeometry(w * 0.86, w, 0.006, 28).rotateX(Math.PI / 2).translate(Math.cos(a) * q, Math.sin(a) * q, face + 0.003)); }
    for (const q of [-0.93, 0.93]) for (const e of [0.2, 0.8]) { const a = Math.PI + q * kit.span, l = lerp(lo, hi, e); bolts.push(new T.CylinderGeometry(0.0055, 0.0055, 0.006, 6).rotateX(Math.PI / 2).translate(Math.cos(a) * l, Math.sin(a) * l, face + 0.002)); }
    if (!right) for (const g of [...cal, ...bolts]) g.rotateZ(Math.PI);
    return { spin: group(mesh([plate(-0.015), plate(0.005), ...vanes], cfg.brakes === 'ceramic' ? M.ceramic : M.disc), mesh([hat], M.black), holes.length && mesh(holes, M.void)), still: group(mesh(cal, M.caliper), mesh(bolts, M.metal)) };
  }

  /* ---------- one builder per category ---------- */

  const PART = {
    front: (c, id, cfg, M) => {
      const e = c.F;
      if (id === 'lip') return group(mesh(sweep(along(e, e.bottom + 0.015, -0.93, 0.93, 57), LIP), M.black));
      if (id === 'splitter') return group(...splitter(c, e, M, e.bottom - 0.012, 0.075), canards(e, M));
      if (id === 'sport') return group(shell(c, e, M, FRONT_SHELLS.sport), ...fogs(e, M));
      if (id === 'race') return group(shell(c, e, M, FRONT_SHELLS.race), ...splitter(c, e, M, e.bottom - 0.035, 0.12), canards(e, M, 0.026));
    },
    rear: (c, id, cfg, M) => {
      const e = c.R;
      if (id === 'diffuser') return group(...diffuser(c, e, M, false));
      if (id === 'race') return group(...diffuser(c, e, M, true));
      if (id === 'sport') return group(shell(c, e, M, REAR_SHELLS.sport), ...diffuser(c, e, M, false));
      if (id === 'gt') return group(shell(c, e, M, REAR_SHELLS.gt), ...diffuser(c, e, M, true));
    },
    skirts: (c, id, cfg, M) => skirts(c, id, M),
    fenders: (c, id, cfg, M) => {
      const f = id !== 'rear' && flare(c, c.fw, c.fa, FLARE[id], M, id), r = id !== 'front' && flare(c, c.rw, c.ra, FLARE[id] + (id === 'bolt' ? 0 : 0.012), M, id);
      const all = k => [...(f ? f[k] : []), ...(r ? r[k] : [])];
      const g = group(mesh(all('paint'), id === 'bolt' ? M.black : M.paint), mesh(all('inner'), M.black), mesh(all('bolts'), M.metal));
      g.userData.edge = { f: f ? f.edge : null, r: r ? r.edge : null };
      return g;
    },
    hood: (c, id, cfg, M) => hood(c, id, M),
    canards: (c, id, cfg, M) => group(canards(c.F, M, cfg.front === 'sport' ? 0.022 : 0)),
    mirrors: (c, id, cfg, M) => mirrors(c, id, M),
    spoiler: (c, id, cfg, M) => id === 'roof' ? roofSpoiler(c, M) : id === 'lip' ? tailLip(c, M.black, 0.035, 0.05, 0.06) : id === 'ducktail' ? tailLip(c, M.paint, 0.095, 0.1, 0.17) : wing(c, M, id === 'swan'),
    roofAcc: (c, id, cfg, M) => roofPart(c, id, M),
    tips: (c, id, cfg, M) => tips(c, id, M),
    mudflaps: (c, id, cfg, M) => {
      const g = [];
      for (const [w, a] of [[c.fw, c.fa], [c.rw, c.ra]]) for (const s of [-1, 1]) g.push(box(0.008, Math.max(0.16, w.r * 0.75), 0.24, w.x - a.r - 0.012, Math.max(0.2, w.r * 0.66), s * ((w.z0 + w.z1) / 2 + 0.01), 0, 0, 0.12));
      return group(mesh(g, M.flap));
    },
    towhook: (c, id, cfg, M) => {
      const g = [];
      for (const e of [c.F, c.R]) { const p = e.at(0.32, e.bottom + (e.cut - e.bottom) * 0.62, 0.01), x = p[0] + e.dir * 0.07; g.push(rod([p[0] - e.dir * 0.04, p[1], p[2]], [x, p[1], p[2]], 0.009, 10), new T.TorusGeometry(0.036, 0.009, 10, 28).translate(x + e.dir * 0.036, p[1], p[2])); }
      return group(mesh(g, M.tow));
    },
    plate: (c, id, cfg, M) => plate(c, M),
    drl: (c, id, cfg, M) => drl(c, M),
    taillights: (c, id, cfg, M) => tailBar(c, M)
  };
  const OFF = { front: 'stock', rear: 'stock', skirts: 'stock', fenders: 'stock', hood: 'stock', spoiler: 'none', roofAcc: 'none', mirrors: 'stock', canards: false, drl: 'none', plate: '', mudflaps: false, towhook: false };

  /* ---------- what fits on which car ---------- */

  // returns the reason a part does not fit, or null
  function conflict(car, key, id) {
    if (key === 'roofAcc' && id !== 'none' && car.body === 'roadster') return 'Roadsters have no roof';
    if (key === 'spoiler' && id === 'roof' && ['roadster', 'pickup'].includes(car.body)) return car.body === 'pickup' ? 'Made for cars with a tailgate window' : 'Roadsters have no roof';
    if (key === 'spoiler' && car.body === 'pickup' && (id === 'gt' || id === 'swan')) return 'Needs a trunk lid, this car has an open bed';
    if (key === 'hood' && car.id === 'tata-nano' && ['vented', 'carbonvent'].includes(id)) return 'The hood is too short for vents';
    return null;
  }

  return { fit, PART, OFF, wheel, brake, conflict, replacesBumper, mesh, group, soften, sheet, sweep, box, rod, tube, clamp, lerp, range, median, setThree: t => { T = t; } };
})();
