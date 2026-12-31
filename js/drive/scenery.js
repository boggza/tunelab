/* ============================================================
   DRIVE / SCENERY: what stands on a map
     trees, grass, rocks       with simple pictures for far ones
     circuit                   grid, gantry, pits, stands, barriers
     country                   houses, farms, signs, billboards
     city                      streets, buildings, lamps, signals
     deck                      the parking building
   Everything solid is also given to the ground model, so it can be
   hit. All brands on signs are invented.
   ============================================================ */

const DriveScenery = (() => {
  const { clamp, lerp, smooth } = DriveGround;
  let T = null, W = null, mats, bat, G, rnd, tex;
  const pick = l => l[Math.floor(rnd() * l.length)], span = (a, b) => a + (b - a) * rnd();
  const FONT = "'Rajdhani','Arial Narrow',Arial,sans-serif";

  /* ---------- trees ---------- */

  const TREES = {
    broad: { h: [7, 12], r: 0.42, trunk: 0.05, leaf: ['#4a5a30', '#5f703a', '#788649'] },
    birch: { h: [8, 12], r: 0.3, trunk: 0.03, leaf: ['#66763a', '#7f8d48', '#98a058'], bark: '#c9c6bd' },
    conifer: { h: [10, 19], r: 0.22, trunk: 0.026, leaf: ['#263a27', '#334a30', '#43593a'], needle: true },
    palm: { h: [7, 11], r: 0.36, trunk: 0.022, leaf: ['#4a6a2c', '#62823a', '#7d9a48'], palm: true },
    cactus: { h: [2.4, 4.6], r: 0.2, trunk: 0, leaf: ['#4a6338', '#5b7544', '#6d8651'], cactus: true },
    bush: { h: [0.9, 2], r: 0.62, trunk: 0, leaf: ['#55602f', '#6c7539', '#878a4a'], bush: true }
  };

  function treeAtlas(kind, d) {
    return tex.canvasTex(512, 256, g => {
      const r = Surface3D.random(kind.length * 31);
      g.clearRect(0, 0, 512, 256);
      if (d.needle || d.palm) {
        g.lineCap = 'round';
        for (let k = 0; k < (d.palm ? 1 : 3); k++) {
          const y0 = d.palm ? 128 : 60 + k * 68;
          for (let i = 0; i < 260; i++) {
            const t = r(), x = 6 + t * 240, l = d.palm ? 104 * Math.sin(Math.min(1, t * 1.25 + 0.12) * Math.PI * 0.92 + 0.16) : (1 - t * 0.72) * 46, s = r() < 0.5 ? -1 : 1;
            g.strokeStyle = d.leaf[(r() * 3) | 0]; g.lineWidth = d.palm ? 4 : 3.4;
            g.beginPath(); g.moveTo(x, y0); g.lineTo(Math.min(252, x + l * (d.palm ? 0.5 : 0.62)), y0 + s * l * (0.75 + r() * 0.35)); g.stroke();
          }
          g.strokeStyle = '#4a3b26'; g.lineWidth = 5; g.beginPath(); g.moveTo(4, y0); g.lineTo(240, y0); g.stroke();
        }
      } else for (let i = 0; i < 400; i++) {
        const a = r() * 6.283, q = Math.pow(r(), 0.62) * 116, x = 128 + Math.cos(a) * q, y = 128 + Math.sin(a) * q * 0.94, s = d.bush ? 4 + r() * 6 : 5 + r() * 7;
        g.fillStyle = d.leaf[clamp((i / 400 * 2.2 + r() * 0.9) | 0, 0, 2)]; g.globalAlpha = 1;
        g.beginPath(); g.ellipse(x, y, s, s * 0.52, r() * 6.28, 0, 6.3); g.fill();
      }
      const bark = d.bark || (d.cactus ? d.leaf[1] : '#5a4632');
      g.fillStyle = bark; g.fillRect(260, 0, 252, 256);
      for (let i = 0; i < 240; i++) { g.fillStyle = `rgba(${d.bark ? '30,28,26' : '20,14,8'},${0.12 + r() * 0.25})`; g.fillRect(262 + r() * 248, r() * 256, d.bark ? 18 + r() * 22 : 2 + r() * 4, d.bark ? 3 : 20 + r() * 50); }
    });
  }

  // height 1; every card also carries a shade value so the inside is darker
  function treeShape(kind, d) {
    const r = Surface3D.random(kind.length * 97 + 5), p = [], n = [], u = [], c = [], ix = [];
    const quad = (a, b, e, f, uv, nn, sh) => { const k = p.length / 3; p.push(...a, ...b, ...e, ...f); u.push(...uv); for (let i = 0; i < 4; i++) { n.push(...nn[i]); c.push(sh[i], sh[i], sh[i]); } ix.push(k, k + 1, k + 2, k, k + 2, k + 3); };
    const tube = (a, b, r0, r1, m = 6) => { for (let i = 0; i < m; i++) { const t = i / m * 6.283, v = (i + 1) / m * 6.283, P = (q, R, w) => [q[0] + Math.cos(w) * R, q[1], q[2] + Math.sin(w) * R], N = w => [Math.cos(w), 0, Math.sin(w)]; quad(P(a, r0, v), P(a, r0, t), P(b, r1, t), P(b, r1, v), [0.56 + i / m * 0.4, 0, 0.56 + (i + 1) / m * 0.4, 0, 0.56 + (i + 1) / m * 0.4, 1, 0.56 + i / m * 0.4, 1], [N(v), N(t), N(t), N(v)], [0.7, 0.7, 0.8, 0.8]); } };
    const L = [0.01, 0.01, 0.49, 0.01, 0.49, 0.99, 0.01, 0.99];
    if (d.cactus) { tube([0, 0, 0], [0, 0.96, 0], 0.075, 0.07, 9); tube([0, 0.96, 0], [0, 1, 0], 0.07, 0.02, 9); for (const s of [-1, 1]) { const y = s > 0 ? 0.42 : 0.55; tube([s * 0.2, y, 0], [s * 0.2, y + 0.32, 0], 0.05, 0.045, 8); tube([s * 0.2, y + 0.32, 0], [s * 0.2, y + 0.35, 0], 0.045, 0.01, 8); for (let k = 0; k < 4; k++) tube([s * (0.05 + k * 0.04), y - 0.02, 0], [s * (0.05 + k * 0.04), y + 0.07, 0], 0.045, 0.045, 6); } }
    else if (d.palm) {
      const P = t => [Math.sin(t * 1.4) * 0.07, t * 0.86, t * t * 0.04];
      for (let i = 0; i < 6; i++) tube(P(i / 6), P((i + 1) / 6), d.trunk * (1.25 - i * 0.07), d.trunk * (1.18 - i * 0.07));
      const q = P(1);
      for (let i = 0; i < 17; i++) { const a = i * 2.4, up = 0.75 - (i % 4) * 0.42, w = 0.095, ca = Math.cos(a), sa = Math.sin(a); let y = q[1], o = 0, v = up; for (let k = 0; k < 4; k++) { const o2 = o + d.r * 0.27, y2 = y + v * 0.085, U0 = 0.02 + k / 4 * 0.46, U1 = 0.02 + (k + 1) / 4 * 0.46, A = (s, oo, yy) => [q[0] + ca * oo - sa * w * s, yy - Math.abs(s) * 0.018, q[2] + sa * oo + ca * w * s], N = [ca * 0.3, 0.9, sa * 0.3], sh = 0.72 + (i % 4 === 0 ? 0.28 : 0.1); quad(A(-1, o, y), A(1, o, y), A(1, o2, y2), A(-1, o2, y2), [U0, 0.02, U0, 0.98, U1, 0.98, U1, 0.02], [N, N, N, N], [sh, sh, sh, sh]); o = o2; y = y2; v -= 0.62; } }
    } else if (d.needle) {
      tube([0, 0, 0], [0, 0.94, 0], d.trunk, 0.004);
      for (let l = 0; l < 11; l++) { const t = l / 10, y = 0.13 + t * 0.8, R = d.r * Math.pow(1 - t, 0.85) + 0.028, m = l < 8 ? 6 : 4; for (let k = 0; k < m; k++) { const a = k / m * 6.283 + l * 0.9 + r() * 0.3, ca = Math.cos(a), sa = Math.sin(a), w = R * 0.72, dr = R * (0.36 + r() * 0.2), A = (s, o, yy) => [ca * o - sa * w * s, yy, sa * o + ca * w * s], N = [ca * 0.6, 0.75, sa * 0.6]; quad(A(-0.45, 0, y + 0.028), A(0.45, 0, y + 0.028), A(1, R, y - dr), A(-1, R, y - dr), [0.01, 0.02, 0.01, 0.98, 0.49, 0.98, 0.49, 0.02], [N, N, N, N], [0.42, 0.42, 1, 1]); } }
      tube([0, 0.9, 0], [0, 1, 0], 0.012, 0.001, 4);
    } else {
      const y0 = d.bush ? 0.45 : 0.62, ry = d.bush ? 0.42 : 0.36, m = d.bush ? 12 : 44;
      if (d.trunk) { tube([0, 0, 0], [0.01, 0.5, 0], d.trunk, d.trunk * 0.6, 7); for (let k = 0; k < 4; k++) { const a = k * 1.7; tube([0.01, 0.34 + k * 0.05, 0], [Math.cos(a) * d.r * 0.5, 0.62 + k * 0.04, Math.sin(a) * d.r * 0.5], d.trunk * 0.45, d.trunk * 0.15, 4); } }
      for (let i = 0; i < m; i++) {
        const f = (i + 0.5) / m, el = Math.acos(1 - 2 * f), a = i * 2.39996, k = 0.5 + r() * 0.36, C = [Math.cos(a) * Math.sin(el) * d.r * k, y0 + Math.cos(el) * ry * k, Math.sin(a) * Math.sin(el) * d.r * k], s = (d.bush ? 0.28 : 0.15) * (0.85 + r() * 0.4), q = r() * 6.28, tilt = (r() - 0.5) * 1.2, X = [Math.cos(q) * s, 0, Math.sin(q) * s], Y = [Math.sin(tilt) * -Math.sin(q) * s, Math.cos(tilt) * s, Math.sin(tilt) * Math.cos(q) * s];
        const V = (e, g) => [0, 1, 2].map(j => C[j] + X[j] * e + Y[j] * g), N = v => { const w = [v[0] / d.r, (v[1] - y0) / ry * 0.8 + 0.35, v[2] / d.r], l = Math.hypot(...w) || 1; return w.map(z => z / l); }, S = v => clamp(0.46 + (v[1] - y0 + ry) / (2 * ry) * 0.6, 0.4, 1), c4 = [V(-1, -1), V(1, -1), V(1, 1), V(-1, 1)];
        quad(...c4, L, c4.map(N), c4.map(S));
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(u, 2)); g.setAttribute('color', new T.Float32BufferAttribute(c, 3)); g.setIndex(ix);
    return g;
  }

  // photo of a tree from the side, used for the far ones
  function treePhoto(renderer, geo, map, r) {
    const rt = new T.WebGLRenderTarget(192, 256, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }), s = new T.Scene(), c = new T.OrthographicCamera(-r, r, 1, 0, 0.1, 20), m = new T.Mesh(geo, new T.MeshBasicMaterial({ map, alphaTest: 0.4, side: T.DoubleSide, vertexColors: true }));
    c.position.z = 5; s.add(m);
    const old = renderer.getClearColor(new T.Color()), a = renderer.getClearAlpha();
    renderer.setRenderTarget(rt); renderer.setClearColor('#1c2a12', 0); renderer.clear(); renderer.render(s, c); renderer.setRenderTarget(null); renderer.setClearColor(old, a);
    m.material.dispose();
    W.extra.push(() => rt.dispose());
    return rt.texture;
  }

  function plant(list) {        // list: { kind, x, y, z, h }
    const { q, group } = W, tile = Math.max(110, W.size / 12), kinds = new Map(), M = new T.Matrix4(), Q = new T.Quaternion(), P = new T.Vector3(), S = new T.Vector3(), up = new T.Vector3(0, 1, 0), chunks = new Map(), tint = new T.Color();
    for (const t of list) {
      if (!kinds.has(t.kind)) {
        const d = TREES[t.kind], geo = treeShape(t.kind, d), map = treeAtlas(t.kind, d), R = d.r * 1.25, mat = new T.MeshStandardMaterial({ map, alphaTest: 0.42, side: T.DoubleSide, roughness: 0.9, vertexColors: true });
        mat.userData.wind = !d.cactus; mat.userData.leaf = true; mats.all.set('tree' + t.kind, tex.patch(mat, W.U));
        const cross = new T.BufferGeometry(), p = [], u = [], n = [], ix = [];
        for (const a of [0, Math.PI / 2]) { const k = p.length / 3, c = Math.cos(a) * R, s = Math.sin(a) * R; p.push(-c, 0, -s, c, 0, s, c, 1, s, -c, 1, -s); u.push(0, 0, 1, 0, 1, 1, 0, 1); for (let e = 0; e < 4; e++) n.push(0, 1, 0); ix.push(k, k + 1, k + 2, k, k + 2, k + 3); }
        cross.setAttribute('position', new T.Float32BufferAttribute(p, 3)); cross.setAttribute('uv', new T.Float32BufferAttribute(u, 2)); cross.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); cross.setIndex(ix);
        const far = new T.MeshStandardMaterial({ map: treePhoto(W.renderer, geo, map, R), alphaTest: 0.35, side: T.DoubleSide, roughness: 1 });
        far.userData.leaf = true; mats.all.set('treefar' + t.kind, tex.patch(far, W.U));
        kinds.set(t.kind, { geo, mat, cross, far, d }); W.extra.push(() => { geo.dispose(); cross.dispose(); });
      }
      const k = Math.floor(t.x / tile) + ',' + Math.floor(t.z / tile) + ',' + t.kind; let c = chunks.get(k); if (!c) chunks.set(k, c = []); c.push(t);
      const d = TREES[t.kind]; if (!d.bush) G.circle(t.x, t.z, Math.max(0.12, d.cactus ? t.h * 0.07 : d.trunk * t.h), t.y - 1, t.y + t.h);
      W.lm.shade(t.x, t.z, d.r * t.h * 1.25, d.palm || d.cactus ? 0.3 : 0.62);
    }
    const pairs = [];
    for (const [key, l] of chunks) {
      const K = kinds.get(l[0].kind), near = new T.InstancedMesh(K.geo, K.mat, l.length), far = new T.InstancedMesh(K.cross, K.far, l.length);
      l.forEach((t, i) => { Q.setFromAxisAngle(up, t.x * 7.3 + t.z); S.set(t.h * (0.88 + (t.x * 3.7 % 1 + 1) % 1 * 0.24), t.h, t.h); M.compose(P.set(t.x, t.y - 0.08, t.z), Q, S); near.setMatrixAt(i, M); far.setMatrixAt(i, M); const v = 0.82 + (Math.abs(t.x * 13.1 + t.z * 7.7) % 1) * 0.34; tint.setRGB(v, v, v * 0.96); near.setColorAt(i, tint); far.setColorAt(i, tint); });
      near.castShadow = near.receiveShadow = far.receiveShadow = true; near.computeBoundingSphere(); far.computeBoundingSphere(); near.visible = false;
      group.add(near, far); pairs.push({ near, far, s: far.boundingSphere });
    }
    let wait = 0;
    W.tick.push((dt, camera) => { if ((wait -= dt) > 0) return; wait = 0.15; for (const p of pairs) { const d = p.s.center.distanceTo(camera.position) - p.s.radius; p.near.visible = d < q.near * 0.35; p.far.visible = !p.near.visible && d < q.far * 1.6; } });
  }

  // tufts of grass around the camera, moved ahead as it drives
  function grass(colors, R = 30) {
    const N = W.q.grass; if (!N) return;
    const map = tex.canvasTex(128, 128, g => { const r = Surface3D.random(3); for (let i = 0; i < 90; i++) { const x = 20 + r() * 88, h = 45 + r() * 75; g.strokeStyle = pick(colors); g.lineWidth = 2 + r() * 2.2; g.beginPath(); g.moveTo(x, 128); g.quadraticCurveTo(x + (r() - 0.5) * 12, 128 - h * 0.6, x + (r() - 0.5) * 56, 128 - h); g.stroke(); } });
    const m = new T.MeshStandardMaterial({ map, alphaTest: 0.35, side: T.DoubleSide, roughness: 1 }); m.userData.wind = m.userData.leaf = true; mats.all.set('grass', tex.patch(m, W.U));
    const g = new T.BufferGeometry(), p = [], u = [], n = [], ix = [];
    for (const a of [0, 1.05, 2.1]) { const k = p.length / 3, c = Math.cos(a) * 0.42, s = Math.sin(a) * 0.42; p.push(-c, 0, -s, c, 0, s, c, 0.27, s, -c, 0.27, -s); u.push(0, 0, 1, 0, 1, 1, 0, 1); for (let e = 0; e < 4; e++) n.push(0, 1, 0); ix.push(k, k + 1, k + 2, k, k + 2, k + 3); }
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(u, 2)); g.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); g.setIndex(ix);
    const I = new T.InstancedMesh(g, m, N), X = new Float32Array(N), Z = new Float32Array(N), M = new T.Matrix4(), o = {}, r = Surface3D.random(8); I.frustumCulled = false; I.receiveShadow = true;
    for (let i = 0; i < N; i++) { X[i] = 1e6 + r() * 2 * R; Z[i] = 1e6 + r() * 2 * R; }
    const wrap = (v, c) => { const q = ((v - c + R) % (2 * R) + 2 * R) % (2 * R) - R + c; return q; };
    W.group.add(I);
    W.tick.push((dt, camera) => {
      const cx = camera.position.x, cz = camera.position.z; let ch = false;
      for (let i = 0; i < N; i++) {
        const x = wrap(X[i], cx), z = wrap(Z[i], cz); if (x === X[i] && z === Z[i]) continue;
        if (Math.abs(x - X[i]) < 1e-3 && Math.abs(z - Z[i]) < 1e-3) continue;
        X[i] = x; Z[i] = z; G.ground(x, z, camera.position.y + 40, o); ch = true;
        const ok = o.type === 'grass' && o.ny > 0.88 && (!o.road || Math.abs(o.road.lat) > o.road.r.hw + o.road.r.st.sh * 0.7), s = ok ? 0.65 + (i % 17) / 17 * 0.85 : 0, a = i * 1.7;
        M.makeRotationY(a).scale(new T.Vector3(s, s * (0.7 + (i % 5) * 0.13), s)).setPosition(x, ok ? o.y - 0.03 : -500, z); I.setMatrixAt(i, M);
      }
      if (ch) I.instanceMatrix.needsUpdate = true;
    });
  }

  /* ---------- rocks ---------- */

  function rocks(list, soil) {     // { x, y, z, s }
    if (!list.length) return;
    const g = new T.IcosahedronGeometry(1, 2), p = g.attributes.position, n1 = G.noise[0], n2 = G.noise[1];
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 0.72 + n1(x * 1.3 + 9, z * 1.3 + y * 1.7) * 0.5 + n2(x * 3 + y * 2, z * 3) * 0.16; p.setXYZ(i, x * k * 1.15, y * k * 0.78, z * k); }
    g.computeVertexNormals();
    const m = mats.get('rockm' + soil, () => { const s = tex.soil(soil); return tex.patch(new T.MeshStandardMaterial({ roughness: 0.95, normalMap: s.normal, map: s.map }), W.U, '', 'diffuseColor.rgb=mix(texture2D(map,vW.xz*.35).rgb,texture2D(map,vW.xy*.35).rgb,.5)*1.1;'); });
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 3, uv.getY(i) * 2);
    const tile = Math.max(120, W.size / 8), chunks = new Map(), M = new T.Matrix4(), E = new T.Euler(), Q = new T.Quaternion(), S = new T.Vector3(), P = new T.Vector3();
    for (const r of list) { const k = Math.floor(r.x / tile) + ',' + Math.floor(r.z / tile); let c = chunks.get(k); if (!c) chunks.set(k, c = []); c.push(r); if (r.s > 0.45) G.circle(r.x, r.z, r.s * 0.92, r.y - 2, r.y + r.s * 0.7); W.lm.shade(r.x, r.z, r.s * 1.8, 0.6); }
    for (const l of chunks.values()) { const I = new T.InstancedMesh(g, m, l.length); l.forEach((r, i) => { E.set(rnd() * 0.5, rnd() * 6.28, rnd() * 0.5); S.set(r.s * span(0.85, 1.2), r.s * span(0.7, 1.2), r.s); I.setMatrixAt(i, M.compose(P.set(r.x, r.y + r.s * 0.12, r.z), Q.setFromEuler(E), S)); }); I.castShadow = I.receiveShadow = true; I.computeBoundingSphere(); W.group.add(I); }
  }

  /* ---------- signs ---------- */

  const ADS = [['VOLTARA', 'ENERGY DRINK', '#0b1f3a', '#ffd23f'], ['KORVEX', 'PERFORMANCE TIRES', '#111214', '#ff5a1f'], ['TUNELAB', 'BUILD IT. DRIVE IT.', '#ff5a1f', '#ffffff'], ['NORDOIL', 'FULL SYNTHETIC', '#0d4f3c', '#f3f3ea'], ['APEX BREW', 'COFFEE FOR EARLY LAPS', '#4a2318', '#f7dcb4'], ['ZEPHYR', 'WHEELS & AERO', '#e8e8e4', '#15181c'], ['LUMA', 'NIGHT LIGHTING', '#241046', '#7ef0ff'], ['HALDEN', 'SUSPENSION', '#8c1018', '#ffffff']];
  const adMat = i => mats.get('ad' + i, () => { const [a, b, c, d] = ADS[i], map = tex.canvasTex(1024, 256, (g, w, h) => { g.fillStyle = c; g.fillRect(0, 0, w, h); g.fillStyle = d; g.globalAlpha = 0.12; g.beginPath(); g.moveTo(w * 0.7, 0); g.lineTo(w, 0); g.lineTo(w, h); g.lineTo(w * 0.55, h); g.fill(); g.globalAlpha = 1; g.textAlign = 'center'; g.font = `700 150px ${FONT}`; g.fillText(a, w / 2, 150, w * 0.92); g.font = `600 50px ${FONT}`; g.fillText(b, w / 2, 218, w * 0.9); }); return tex.patch(new T.MeshStandardMaterial({ map, roughness: 0.6, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: 0.12 }), W.U); });
  function board(mat, x, y, z, w, h, rot, post = 0, back) {     // a panel facing its own +z
    const c = Math.cos(rot), s = Math.sin(rot), P = (a, b, e) => [x + a * c + e * s, y + b, z - a * s + e * c];
    bat.quad(mat, P(-w / 2, post, 0.03), P(w / 2, post, 0.03), P(w / 2, post + h, 0.03), P(-w / 2, post + h, 0.03));
    const b = back || mats.plain('#5b6066', 0.6, 0.4);
    bat.quad(b, P(w / 2, post, 0), P(-w / 2, post, 0), P(-w / 2, post + h, 0), P(w / 2, post + h, 0));
    if (post) for (const a of w > 1.6 ? [-w * 0.36, w * 0.36] : [0]) { const p = P(a, 0, -0.05); bat.rod(b, [p[0], y - 0.6, p[2]], [p[0], y + post + h * 0.7, p[2]], w > 6 ? 0.16 : 0.045); G.circle(p[0], p[2], w > 6 ? 0.2 : 0.07, y - 1, y + post + h, w <= 6); }
  }
  const signMat = (key, draw, w = 256, h = 256) => mats.get('sign' + key, () => tex.patch(new T.MeshStandardMaterial({ map: tex.canvasTex(w, h, draw), roughness: 0.5, transparent: false, alphaTest: 0.5, emissive: '#ffffff', emissiveMap: null, emissiveIntensity: 0.02 }), W.U));
  const speedSign = v => signMat('v' + v, (g, w) => { g.clearRect(0, 0, w, w); g.fillStyle = '#c1121f'; g.beginPath(); g.arc(128, 128, 124, 0, 7); g.fill(); g.fillStyle = '#f4f4ef'; g.beginPath(); g.arc(128, 128, 96, 0, 7); g.fill(); g.fillStyle = '#111'; g.textAlign = 'center'; g.font = `700 ${v > 99 ? 104 : 128}px Arial`; g.fillText(v, 128, v > 99 ? 166 : 174); });
  const chevron = right => signMat('c' + right, (g, w, h) => { g.fillStyle = '#c1121f'; g.fillRect(0, 0, w, h); g.fillStyle = '#f4f4ef'; for (const k of [0, 1]) { const x = 40 + k * 100, d = right ? 1 : -1, X = v => 128 + d * (v - 128); g.beginPath(); g.moveTo(X(x), 30); g.lineTo(X(x + 44), 30); g.lineTo(X(x + 100), 128); g.lineTo(X(x + 44), 226); g.lineTo(X(x), 226); g.lineTo(X(x + 56), 128); g.fill(); } });
  const guide = (key, lines, bg = '#0f5fa8') => signMat('g' + key, (g, w, h) => { g.fillStyle = bg; g.fillRect(0, 0, w, h); g.strokeStyle = '#f4f4ef'; g.lineWidth = 8; g.strokeRect(12, 12, w - 24, h - 24); g.fillStyle = '#f4f4ef'; g.font = `700 74px ${FONT}`; g.textAlign = 'left'; lines.forEach((l, i) => g.fillText(l, 46, 96 + i * 82, w - 90)); }, 768, 256);

  /* ---------- houses ---------- */

  const doorMat = () => mats.plain('#4a3324', 0.6), frame = () => mats.plain('#e9e6df', 0.6);
  const winMat = () => mats.get('win', () => { const m = tex.patch(new T.MeshStandardMaterial({ color: '#1a2229', roughness: 0.08, metalness: 0.5, emissive: '#ffca7a', emissiveIntensity: 0 }), W.U); m.userData.glow = 0.9; return m; });
  const darkWin = () => mats.plain('#1a2229', 0.08, 0.5);
  const roofMat = kind => mats.get('roof' + kind, () => tex.patch(new T.MeshStandardMaterial({ map: tex.canvasTex(256, 256, g => { const c = { tile: ['#8e4630', '#a5553a', '#7c3b28'], slate: ['#3f444b', '#4b5159', '#353a40'], shingle: ['#57483c', '#65554a', '#4a3d33'] }[kind], r = Surface3D.random(4); for (let y = 0; y < 8; y++) for (let x = 0; x < 9; x++) { g.fillStyle = c[(r() * 3) | 0]; const o = y % 2 * 16; g.fillRect(x * 32 - o, y * 32, 32, 32); g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(x * 32 - o, y * 32 + 27, 32, 5); g.fillRect(x * 32 - o, y * 32, 2, 32); } }), roughness: 0.85, side: T.DoubleSide }), W.U));
  const wallMat = kind => mats.get('wall' + kind, () => tex.patch(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, map: tex.canvasTex(256, 256, g => { const r = Surface3D.random(6); g.fillStyle = '#f2f0ea'; g.fillRect(0, 0, 256, 256); if (kind === 'siding') { g.fillStyle = 'rgba(0,0,0,0.2)'; for (let y = 0; y < 256; y += 21) g.fillRect(0, y, 256, 3); } else if (kind === 'brick') { g.fillStyle = '#8d8a86'; g.fillRect(0, 0, 256, 256); for (let y = 0; y < 16; y++) for (let x = 0; x < 9; x++) { const v = 170 + r() * 70; g.fillStyle = `rgb(${v},${v * 0.92},${v * 0.86})`; g.fillRect(x * 32 - y % 2 * 16 + 1.5, y * 16 + 1.5, 29, 13); } } else for (let i = 0; i < 3000; i++) { const v = 205 + r() * 50; g.fillStyle = `rgba(${v},${v},${v - 4},0.4)`; g.fillRect(r() * 256, r() * 256, 3, 3); } }) }), W.U));
  const rgb = h => { const c = new T.Color(h); return [c.r, c.g, c.b]; };

  function house(x, y, z, rot, o = {}) {
    const w = o.w || span(8.5, 12), d = o.d || span(7, 9), fl = o.floors || (rnd() < 0.55 ? 2 : 1), h = fl * 2.8 + 0.4, col = rgb(o.color || pick(['#e9dfca', '#d9c9a9', '#cfd6d8', '#e6d3bd', '#c9b79b', '#dfe3df', '#b9c3c4'])), wm = wallMat(o.wall || pick(['siding', 'stucco', 'brick'])), rm = roofMat(o.roof || pick(['tile', 'slate', 'shingle'])), c = Math.cos(rot), s = Math.sin(rot), P = (a, b, e) => [x + a * c + e * s, y + b, z - a * s + e * c], q = span(2, 3.2);
    bat.box(wm, x, y - 1.5, z, w, h + 1.5, d, rot, 3, 'bt', null, col);
    for (const e of [-1, 1]) { bat.quad(wm, ...(e > 0 ? [P(w / 2, h, d / 2), P(w / 2, h, -d / 2), P(w / 2, h + q, 0), P(w / 2, h + q, 0)] : [P(-w / 2, h, -d / 2), P(-w / 2, h, d / 2), P(-w / 2, h + q, 0), P(-w / 2, h + q, 0)]), [0, 0, d / 3, q / 3], col);
      const ov = 0.45, l = w / 2 + 0.35; bat.quad(rm, ...(e > 0 ? [P(-l, h - ov * 0.5, d / 2 + ov), P(l, h - ov * 0.5, d / 2 + ov), P(l, h + q + 0.12, 0), P(-l, h + q + 0.12, 0)] : [P(l, h - ov * 0.5, -d / 2 - ov), P(-l, h - ov * 0.5, -d / 2 - ov), P(-l, h + q + 0.12, 0), P(l, h + q + 0.12, 0)]), [0, 0, w / 2.6, 2]); }
    const pane = (a, b, e, sx, sy, face) => { const m = rnd() < 0.4 ? winMat() : darkWin(), f = face > 0 ? 1 : -1, n = d / 2 + 0.05, F = (u, v, k) => P(a + u * f, b + v, f * (n + k)); bat.quad(frame(), F(-sx - 0.09, -sy - 0.09, 0), F(sx + 0.09, -sy - 0.09, 0), F(sx + 0.09, sy + 0.09, 0), F(-sx - 0.09, sy + 0.09, 0)); bat.quad(m, F(-sx, -sy, 0.03), F(sx, -sy, 0.03), F(sx, sy, 0.03), F(-sx, sy, 0.03)); bat.quad(frame(), F(-0.03, -sy, 0.05), F(0.03, -sy, 0.05), F(0.03, sy, 0.05), F(-0.03, sy, 0.05)); };
    for (let f = 0; f < fl; f++) for (const face of [1, -1]) { const n = Math.max(2, Math.floor(w / 2.7)); for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * w - w / 2; if (f === 0 && face > 0 && i === (n >> 1)) { const F = (u, v, k) => P(a + u, v, d / 2 + k); bat.quad(frame(), F(-0.62, 0, 0.04), F(0.62, 0, 0.04), F(0.62, 2.3, 0.04), F(-0.62, 2.3, 0.04)); bat.quad(doorMat(), F(-0.5, 0, 0.07), F(0.5, 0, 0.07), F(0.5, 2.15, 0.07), F(-0.5, 2.15, 0.07)); const p = P(a, 0, d / 2 + 0.7); bat.box(mats.plain('#9b978f', 0.9), p[0], p[1] - 0.3, p[2], 1.8, 0.42, 1.4, rot); const p2 = P(a, 2.5, d / 2 + 0.55); bat.box(rm, p2[0], p2[1], p2[2], 2, 0.12, 1.2, rot, 1, ''); } else pane(a, 1.5 + f * 2.8, 0, 0.6, 0.65, face); } }
    const ch = P(w * 0.28, 0, -d * 0.12); bat.box(wallMat('brick'), ch[0], y + h, ch[2], 0.75, q + 0.9, 0.75, rot, 2, 'b', null, rgb('#9a5f48'));
    if (o.garage !== false) { const g = P(w / 2 + 2, 0, d * 0.05); bat.box(wm, g[0], y - 1, g[2], 4, 3.9, d * 0.85, rot, 3, 'b', rm, col); const D = P(w / 2 + 2, 0.02, d * 0.475 + 0.03), k = mats.get('gdoor', () => tex.patch(new T.MeshStandardMaterial({ map: tex.canvasTex(128, 128, t => { t.fillStyle = '#e4e2dc'; t.fillRect(0, 0, 128, 128); t.fillStyle = 'rgba(0,0,0,0.28)'; for (let i = 0; i < 128; i += 26) t.fillRect(0, i, 128, 3); }), roughness: 0.6 }), W.U)); bat.quad(k, ...[[-1.4, 0], [1.4, 0], [1.4, 2.25], [-1.4, 2.25]].map(([a, b]) => [D[0] + a * c, D[1] + b, D[2] - a * s])); G.box(g[0], g[2], 4, d * 0.85, rot, y - 2, y + 3); }
    G.box(x, z, w, d, rot, y - 2, y + h); W.lm.shadeBox(x, z, w + 2.5, d + 2.5, rot, 0.55);
  }

  /* ---------- circuit ---------- */

  function circuit(o) {
    const r = G.roads[0], P = (s, lat, y = 0) => { const q = G.place(r, s, lat); return [q.x, q.y + y, q.z]; }, rot = s => { const q = G.place(r, s); return Math.atan2(-q.tz, q.tx); }, s0 = r.L * r.start, white = mats.plain('#e9e9e4', 0.65, 0, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), dark = mats.plain('#26292d', 0.6, 0.4), steel = mats.plain('#a9aeb3', 0.4, 0.8);
    const paint = (a, b, l0, l1, m = white) => { const n = Math.max(1, Math.ceil((b - a) / 3)); for (let i = 0; i < n; i++) { const u = lerp(a, b, i / n), v = lerp(a, b, (i + 1) / n); bat.quad(m, P(u, l0, 0.015), P(u, l1, 0.015), P(v, l1, 0.015), P(v, l0, 0.015)); } };
    const check = mats.get('check', () => tex.patch(new T.MeshStandardMaterial({ map: tex.canvasTex(256, 64, g => { for (let i = 0; i < 16; i++) for (let j = 0; j < 4; j++) { g.fillStyle = (i + j) % 2 ? '#101113' : '#ecece7'; g.fillRect(i * 16, j * 16, 16, 16); } }), roughness: 0.65, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), W.U));
    paint(s0 - 1, s0 + 1, -r.hw, r.hw, check);
    for (let i = 0; i < 12; i++) { const s = s0 - 9 - i * 8, l = i % 2 ? r.hw * 0.42 : -r.hw * 0.42; paint(s, s + 0.2, l - 1.2, l + 1.2); for (const e of [-1.2, 1.2]) paint(s - 1.6, s, l + e - 0.06, l + e + 0.06); }
    // gantry with start lights
    { const a = P(s0 + 4, -r.hw - 2.6), b = P(s0 + 4, r.hw + 2.6), q = rot(s0 + 4), m = P(s0 + 4, 0), y = 6.4;
      for (const p of [a, b]) { for (const e of [-0.4, 0.4]) bat.rod(steel, [p[0] + Math.cos(q) * e, p[1] - 0.5, p[2] - Math.sin(q) * e], [p[0] + Math.cos(q) * e, m[1] + y + 1.4, p[2] - Math.sin(q) * e], 0.1); G.circle(p[0], p[2], 0.5, p[1] - 1, p[1] + 8); }
      bat.box(dark, m[0], m[1] + y, m[2], 0.9, 1.5, 2 * r.hw + 6, q, 0, ''); const w2 = 2 * r.hw + 5;
      for (const e of [-1, 1]) board(adMat(2), m[0] + Math.cos(q) * 0.5 * e, m[1] + y + 0.1, m[2] - Math.sin(q) * 0.5 * e, w2 * 0.62, 1.3, q + e * Math.PI / 2);
      W.lights = []; for (let i = 0; i < 5; i++) { const mt = new T.MeshBasicMaterial({ color: '#2a0406' }); mats.all.set('start' + i, mt); W.lights.push(mt); const p = P(s0 + 3.4, (i - 2) * 0.95); bat.box(dark, p[0], m[1] + y - 0.95, p[2], 0.35, 0.95, 0.8, q, 0, ''); const g = new T.Mesh(new T.CircleGeometry(0.26, 20), mt); g.position.set(p[0] - Math.cos(q) * 0.2, m[1] + y - 0.45, p[2] + Math.sin(q) * 0.2); g.rotation.y = q - Math.PI / 2; W.group.add(g); } }
    // barriers: tires where cars leave the track, steel elsewhere; fence behind
    const tire = mats.get('tirewall', () => tex.patch(new T.MeshStandardMaterial({ map: tex.canvasTex(256, 128, g => { g.fillStyle = '#08090a'; g.fillRect(0, 0, 256, 128); for (let x = 0; x < 4; x++) for (let y = 0; y < 4; y++) { const c = x === 0 ? '#c8c8c2' : x === 2 ? '#a5161d' : '#1d1f21'; g.fillStyle = c; g.beginPath(); g.roundRect(x * 64 + 2, y * 32 + 2, 60, 28, 11); g.fill(); g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(x * 64 + 2, y * 32 + 13, 60, 5); } }), roughness: 0.9 }), W.U));
    const mesh = mats.get('fence', () => tex.patch(new T.MeshStandardMaterial({ map: tex.canvasTex(128, 128, g => { g.clearRect(0, 0, 128, 128); g.strokeStyle = '#8d9398'; g.lineWidth = 3; for (let i = -128; i < 256; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 128, 128); g.moveTo(i + 128, 0); g.lineTo(i, 128); g.stroke(); } }), alphaTest: 0.35, side: T.DoubleSide, metalness: 0.6, roughness: 0.5 }), W.U)); mesh.userData.noShadow = true;
    const kk = r.blur(r.k, Math.round(20 / r.step)), pitA = s0 - 210, pitB = s0 + 150, inPit = s => { let q = s; if (q > r.L / 2 + s0) q -= r.L; return o.pit && q > pitA && q < pitB; }, off = (i, s) => r.hw + r.st.sh + (r.style === 'speed' ? 6 : 6 + clamp(-kk[i] * s * 900, 0, 13));
    const ok = (p, y) => G.around(p[0], p[2]).every(e => Math.sqrt(e.d) > e.r.hw + 4) && Math.abs(p[1] - y) < 9, step = Math.max(2, Math.round(5 / r.step));
    const nearOther = (i, p) => { for (let k = 0; k < r.n; k += 6) { const d = Math.abs(k - i); if (Math.min(d, r.n - d) * r.step > 60 && (r.x[k] - p[0]) ** 2 + (r.z[k] - p[2]) ** 2 < (r.hw + 9) ** 2) return true; } return false; };
    for (const s of [-1, 1]) for (let i = 0; i + step < r.n; i += step) {
      if (s > 0 && inPit(i * r.step)) continue;
      const at = k => { const l = off(k, s) * s, x = r.x[k] - r.tz[k] * l, z = r.z[k] + r.tx[k] * l; return [x, G.height(x, z), z]; }, a = at(i), b = at(i + step);
      if (r.style === 'speed' || !ok(a, r.y[i]) || !ok(b, r.y[i]) || nearOther(i, a) || Math.hypot(a[0] - b[0], a[2] - b[2]) > step * r.step * 2.2) continue;
      const soft = Math.abs(kk[i]) > 0.006 && kk[i] * s < 0, up = (p, y) => [p[0], p[1] + y, p[2]], len = Math.hypot(a[0] - b[0], a[2] - b[2]);
      const face = (m, y0, y1, uv, back) => { const c = [up(a, y0), up(b, y0), up(b, y1), up(a, y1)]; bat.quad(m, ...(s < 0 !== !!back ? [c[1], c[0], c[3], c[2]] : c), uv); };
      if (soft) { face(tire, -0.4, 1.15, [0, 0, len / 2.4, 1]); face(tire, -0.4, 1.15, [0, 0, len / 2.4, 1], true); }
      else { face(steel, 0.15, 0.95, [0, 0, 1, 1]); face(steel, 0.15, 0.95, [0, 0, 1, 1], true); if (i % (step * 9) < step * 4 && len > 3) { const m = Math.floor(i / (step * 9)) % ADS.length, c = [up(a, 0.12), up(b, 0.12), up(b, 1.1), up(a, 1.1)].map(p => [p[0] + r.tz[i] * s * 0.12, p[1], p[2] - r.tx[i] * s * 0.12]), u = i % (step * 9) / step / 4; bat.quad(adMat(m), ...(s < 0 ? [c[1], c[0], c[3], c[2]] : c), s < 0 ? [0.75 - u, 0, 1 - u, 1] : [u, 0, u + 0.25, 1]); } }
      if (i % (step * 2) === 0) bat.rod(steel, up(a, -0.5), up(a, 3.4), 0.05, 0.05, 5);
      const c = [up(a, 1), up(b, 1), up(b, 3.4), up(a, 3.4)]; bat.quad(mesh, ...c, [0, 0, len / 1.4, 1.7]);
      G.wall(a[0], a[2], b[0], b[2], Math.min(a[1], b[1]) - 1, Math.max(a[1], b[1]) + 3.4, soft);
    }
    // braking boards before tight corners, sector boards, marshal posts
    for (let i = 60, last = -999; i < r.n; i++) if (Math.abs(kk[i]) > 0.011 && Math.abs(kk[r.wrap(i - 3)]) <= 0.011 && (i - last) * r.step > 170) { last = i; for (const d of [150, 100, 50]) { const s = i * r.step - d, l = r.hw + 3.4, side = kk[i] > 0 ? -1 : 1, p = P(s, l * side); board(signMat('b' + d, (g, w, h) => { g.fillStyle = '#f4f4ef'; g.fillRect(0, 0, w, h); g.fillStyle = '#111'; g.textAlign = 'center'; g.font = '700 118px Arial'; g.fillText(d, w / 2, h * 0.66); }), p[0], p[1] - 0.2, p[2], 0.9, 0.9, rot(s) - Math.PI / 2, 0.9); } }
    for (const [k, t] of [[1 / 3, 'SECTOR 2'], [2 / 3, 'SECTOR 3']]) { const s = s0 + r.L * k, p = P(s, -(r.hw + 4)); board(guide(t, [t], '#ff5a1f'), p[0], p[1] - 0.2, p[2], 3.6, 1.2, rot(s) - Math.PI / 2, 2); }
    if (o.pit) pits(r, P, rot, s0, pitA, pitB, paint, steel, dark);
    // stands: the first ones along the start, the rest at the tight corners
    const spots = [[s0 - 30, -1, 90], [s0 + 75, -1, 80]]; for (let i = 40, last = 0; i < r.n && spots.length < o.stands; i++) if (Math.abs(kk[i]) > 0.012 && (i - last) * r.step > 420 && i * r.step > 300 && !inPit(i * r.step)) { last = i; spots.push([i * r.step + 15, kk[i] > 0 ? -1 : 1, 46]); }
    for (const [s, side, l] of spots.slice(0, o.stands)) stand(r, s, side, l, off);
  }

  const crowdMat = () => mats.get('crowd', () => { const map = tex.canvasTex(1024, 128, (g, w, h) => { const r = Surface3D.random(77); g.clearRect(0, 0, w, h); for (let i = 0; i < 40; i++) { if (r() < 0.12) continue; const x = 12 + i * 25.4 + r() * 6, y = 34 + r() * 18, c = ['#c1121f', '#1d4ed8', '#f1f1ec', '#ffb703', '#22262b', '#2f855a', '#ff5a1f', '#7b8794', '#e9c9a0'][(r() * 9) | 0]; g.fillStyle = c; g.beginPath(); g.roundRect(x - 11, y + 14, 22, h - y, 8); g.fill(); g.fillStyle = ['#e8b997', '#c78f68', '#8d5a3b', '#f0cdb0'][(r() * 4) | 0]; g.beginPath(); g.arc(x, y + 3, 9, 0, 7); g.fill(); g.fillStyle = ['#2b1d14', '#5a3a1e', '#c1121f', '#d8c08a', '#111'][(r() * 5) | 0]; g.beginPath(); g.arc(x, y - 1, 9.4, Math.PI, 0); g.fill(); if (r() < 0.16) { g.fillStyle = c; g.save(); g.translate(x + 8, y + 16); g.rotate(-0.4); g.fillRect(0, -34, 6, 36); g.restore(); } } }); const m = tex.patch(new T.MeshStandardMaterial({ map, alphaTest: 0.5, side: T.DoubleSide, roughness: 0.9 }), W.U); m.userData.noShadow = true; return m; });
  function stand(r, s, side, len, off) {
    const q = G.place(r, s), lat = side * (off(q.i, side) + 7), c = G.place(r, s, lat), rot = Math.atan2(-q.tz, q.tx) + (side > 0 ? 0 : Math.PI), y = G.height(c.x, c.z), con = mats.plain('#8f9194', 0.85), seat = mats.plain('#1d4ed8', 0.5), roof = mats.plain('#d8dcdf', 0.4, 0.5), cs = Math.cos(rot), sn = Math.sin(rot), P = (a, b, e) => [c.x + a * cs + e * sn, y + b, c.z - a * sn + e * cs];
    for (const e of G.around(c.x, c.z)) if (Math.sqrt(e.d) < e.r.hw + 6) return;
    const rows = 11;
    for (let i = 0; i < rows; i++) { const z = i * 0.95, h = 1.6 + i * 0.48, p = P(0, -2, z); bat.box(con, p[0], p[1], p[2], len, h + 2, 0.96, rot, 3); const t = P(0, h, z + 0.2); bat.box(i % 3 ? seat : mats.plain('#ff5a1f', 0.5), t[0], t[1], t[2], len - 1, 0.32, 0.4, rot, 0); for (let k = -len / 2 + 0.5; k < len / 2 - 1; k += 8) { const e = Math.min(k + 8, len / 2 - 0.5), o = (i * 0.37) % 1; bat.quad(crowdMat(), P(k, h + 0.25, z + 0.1), P(e, h + 0.25, z + 0.1), P(e, h + 1.2, z + 0.1), P(k, h + 1.2, z + 0.1), [o, 0, o + (e - k) / 20, 1]); } }
    const D = rows * 0.95; for (let k = -len / 2; k <= len / 2 + 0.1; k += len / 5) { const a = P(k, 0, D), b = P(k, 11, D); bat.rod(con, a, b, 0.22); bat.rod(con, b, P(k, 10, 1), 0.14); }
    bat.quad(roof, P(-len / 2 - 1, 10, 0), P(len / 2 + 1, 10, 0), P(len / 2 + 1, 11.2, D + 1), P(-len / 2 - 1, 11.2, D + 1)); bat.quad(roof, P(len / 2 + 1, 9.95, 0), P(-len / 2 - 1, 9.95, 0), P(-len / 2 - 1, 11.15, D + 1), P(len / 2 + 1, 11.15, D + 1));
    const m = P(0, 0, D / 2); G.box(m[0], m[2], len, D + 1, rot, y - 2, y + 8); W.lm.shadeBox(m[0], m[2], len + 2, D + 3, rot, 0.6); for (const k of [-0.3, 0.3]) { const p = P(len * k, 0, -5); W.lm.lamp(p[0], p[2], 26, 0.8); }
  }

  function pits(r, P, rot, s0, a, b, paint, steel, dark) {
    const lane = r.hw + 9, con = mats.std('pitw', { color: '#c9cbcc', roughness: 0.8 }), glass = mats.plain('#16202a', 0.08, 0.7), door = mats.plain('#ff5a1f', 0.5), asp = mats.get('pitlane', () => tex.patch(new T.MeshStandardMaterial({ map: tex.roadTex('plain', 6, false), normalMap: tex.asphaltNormal(), roughness: 0.9, side: T.DoubleSide }), W.U, 'road'));
    const lat = s => { const t = Math.min(smooth(a, a + 70, s), 1 - smooth(b - 70, b, s)); return lerp(r.hw - 3, lane, t); }, n = Math.ceil((b - a) / 6), Q = (s, l, y = 0) => P(s, l, y);
    const surf = [], B = [1e9, 1e9, -1e9, -1e9]; for (let i = 0; i <= n; i++) { const p = Q(lerp(a, b, i / n), lane); B[0] = Math.min(B[0], p[0] - 25); B[1] = Math.min(B[1], p[2] - 25); B[2] = Math.max(B[2], p[0] + 25); B[3] = Math.max(B[3], p[2] + 25); }
    for (let i = 0; i < n; i++) { const u = lerp(a, b, i / n), v = lerp(a, b, (i + 1) / n), m = (u + v) / 2, wide = m > a + 75 && m < b - 75 ? 9 : 3.5; bat.quad(asp, Q(u, lat(u) - 3.5, 0.02), Q(u, lat(u) + wide, 0.02), Q(v, lat(v) + wide, 0.02), Q(v, lat(v) - 3.5, 0.02), [0, u / 12, 1, v / 12]); surf.push([m, lat(m) - 3.6, lat(m) + wide + 0.1]); }
    // the pit lane is a surface of its own for the wheels
    G.surfaces.push((x, z) => { if (x < B[0] || z < B[1] || x > B[2] || z > B[3]) return null; const q = G.along(r, x, z); let s = q.s; if (s > r.L / 2 + s0) s -= r.L; if (s < a || s > b || q.d > 40) return null; const k = surf[clamp(Math.floor((s - a) / (b - a) * n), 0, n - 1)]; if (q.lat < k[1] || q.lat > k[2]) return null; const p = G.place(r, s, q.lat); return { y: p.y + 0.02, sx: p.slope * p.tx - p.bank * p.tz, sz: p.slope * p.tz + p.bank * p.tx, type: 'asphalt' }; });
    for (let s = a + 72; s < b - 72; s += 5) { const u = Q(s, r.hw + 4.2), v = Q(s + 5, r.hw + 4.2), m = Q(s + 2.5, r.hw + 4.2); bat.box(con, m[0], m[1] - 0.3, m[2], 5, 1.35, 0.35, rot(s), 3); G.wall(u[0], u[2], v[0], v[2], u[1] - 1, u[1] + 1.2); }
    paint(a + 75, b - 75, lane + 3.4, lane + 3.52);
    const L = b - a - 160, m = (a + b) / 2, c = Q(m, lane + 16), q = rot(m), bays = Math.floor(L / 7), cs = Math.cos(q), sn = Math.sin(q), y = c[1], F = (x, h, z) => [c[0] + x * cs + z * sn, y + h, c[2] - x * sn + z * cs];
    bat.box(con, c[0], y - 2, c[2], L, 11, 12, q, 4);
    for (let i = 0; i < bays; i++) { const x = (i + 0.5) / bays * L - L / 2, open = i % 3 !== 1, z = -6.05; bat.quad(open ? mats.plain('#15171a', 0.9) : door, F(x + 2.6, 0, z), F(x - 2.6, 0, z), F(x - 2.6, 3.4, z), F(x + 2.6, 3.4, z)); if (open) { bat.quad(mats.lit('#fff3dc', 1.4), F(x + 2, 3.05, z - 0.02), F(x - 2, 3.05, z - 0.02), F(x - 2, 3.2, z - 0.02), F(x + 2, 3.2, z - 0.02)); const t = F(x + 1.7, 0, z - 0.35); bat.box(mats.plain('#b01219', 0.4, 0.3), t[0], t[1], t[2], 0.9, 1, 0.5, q); for (let k = 0; k < 3; k++) { const w = F(x - 1.6, k * 0.3, z - 0.5); bat.rod(mats.plain('#141517', 0.9), w, [w[0], w[1] + 0.27, w[2]], 0.34, 0.34, 12); } } bat.quad(glass, F(x + 3.1, 4.4, z), F(x - 3.1, 4.4, z), F(x - 3.1, 7.6, z), F(x + 3.1, 7.6, z)); board(signMat('pit' + i, (g, w, h) => { g.fillStyle = '#14181e'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffb703'; g.textAlign = 'center'; g.font = `700 200px ${FONT}`; g.fillText(i + 1, w / 2, 196); }), ...F(x, 3.55, z - 0.02), 0.75, 0.7, q + Math.PI); }
    { const t = F(0, 9, -1); bat.box(dark, t[0], t[1], t[2], L + 1, 0.35, 15, q, 0, ''); for (const [k, i] of [[-0.3, 1], [0, 2], [0.3, 0]]) board(adMat(i), ...F(L * k, 7.75, -8.6), 16, 1.2, q + Math.PI); }
    G.box(c[0], c[2], L, 12, q, y - 2, y + 10); W.lm.shadeBox(c[0], c[2], L + 3, 15, q, 0.6); for (let x = -L / 2; x <= L / 2; x += 18) { const p = F(x, 0, -10); W.lm.lamp(p[0], p[2], 17, 0.9); }
  }

  /* ---------- open land ---------- */

  function landscape(tell) {
    const { map, q } = W, land = map.land, S = land.size, cellD = Math.max(8, S / 240), nD = Math.ceil(S / cellD), D = new Float32Array(nD * nD).fill(400), R = 24;
    for (const r of G.roads) for (let i = 0; i < r.n; i += 3) if (r.up[i] !== 2) { const a = Math.floor((r.x[i] + S / 2) / cellD), b = Math.floor((r.z[i] + S / 2) / cellD); for (let v = Math.max(0, b - R); v <= Math.min(nD - 1, b + R); v++) for (let u = Math.max(0, a - R); u <= Math.min(nD - 1, a + R); u++) { const d = Math.hypot(u - a, v - b) * cellD - r.hw, k = v * nD + u; if (d < D[k]) D[k] = d; } }
    const dist = (x, z) => D[clamp(Math.floor((z + S / 2) / cellD), 0, nD - 1) * nD + clamp(Math.floor((x + S / 2) / cellD), 0, nD - 1)];
    const clear = (x, z, m) => { if (dist(x, z) > m + cellD * 1.5) return true; for (const r of G.roads) for (let i = 0; i < r.n; i += 2) if ((r.x[i] - x) ** 2 + (r.z[i] - z) ** 2 < (r.hw + m) ** 2 && !(r.up[i] && r.y[i] > G.height(x, z) + 12)) return false; for (const p of map.pads || []) if (Math.abs(x - p.x) < p.w / 2 + m && Math.abs(z - p.z) < p.d / 2 + m) return false; return true; };
    const slope = (x, z) => Math.hypot(G.height(x + 2, z) - G.height(x - 2, z), G.height(x, z + 2) - G.height(x, z - 2)) / 4, dry = (x, z) => land.water === undefined || G.height(x, z) > land.water + 1.2;
    const keep = [];       // places kept free of trees
    const free = (x, z, m) => keep.every(k => (k[0] - x) ** 2 + (k[1] - z) ** 2 > (k[2] + m) ** 2);

    if (map.circuit) { circuit(map.circuit); const r = G.roads[0]; if (map.circuit.stands) for (const [d, l] of [[-30, -34], [75, -34], [-30, 34], [-120, 34], [60, 34]]) { const p = G.place(r, r.L * r.start + d, l); keep.push([p.x, p.z, 48]); } }
    if (map.village || map.farms) {
      const r = G.roads[0], groups = map.village ? [[0.1, 9], [0.5, 10], [0.86, 9]] : [[0.12, 3], [0.33, 3], [0.55, 7], [0.78, 3], [0.93, 3]];
      for (const [f, n] of groups) for (let i = 0; i < n; i++) {
        const s = f * r.L + (i - n / 2) * 21, side = i % 2 ? 1 : -1, p = G.place(r, s, side * (r.hw + span(11, 17))), y = G.height(p.x, p.z);
        if (slope(p.x, p.z) > 0.42 || !dry(p.x, p.z) || p.up || !clear(p.x, p.z, 7) || !free(p.x, p.z, 4)) continue;
        house(p.x, y + 0.2, p.z, Math.atan2(-p.tz, p.tx) + (side > 0 ? Math.PI : 0), map.village ? { wall: 'stucco', roof: 'tile', color: pick(['#f3ead8', '#f0dcb8', '#eccfae', '#f6f2ea', '#e8c4a0']), garage: false } : { roof: pick(['tile', 'slate']) }); keep.push([p.x, p.z, 11]);
      }
      if (map.farms) {
        const bale = mats.plain('#c8a95c', 0.95), fence = mats.plain('#6b5a45', 0.9);
        for (const f of [0.2, 0.42, 0.66, 0.86]) {       // barns
          const p = G.place(r, f * r.L, r.hw + 30), y = G.height(p.x, p.z); if (slope(p.x, p.z) > 0.3 || !clear(p.x, p.z, 14)) continue;
          house(p.x, y, p.z, rnd() * 3, { w: 19, d: 11, floors: 2, wall: 'siding', color: '#8a2f24', roof: 'slate', garage: false }); keep.push([p.x, p.z, 17]);
          bat.rod(mats.plain('#b9bec2', 0.4, 0.7), [p.x + 15, y - 1, p.z], [p.x + 15, y + 11, p.z], 2.4, 2.4, 16); bat.rod(mats.plain('#9ba1a6', 0.4, 0.7), [p.x + 15, y + 11, p.z], [p.x + 15, y + 12.6, p.z], 2.4, 0.2, 16); G.circle(p.x + 15, p.z, 2.4, y - 2, y + 11);
        }
        for (let k = 0; k < 90; k++) { const x = span(-S / 2.3, S / 2.3), z = span(-S / 2.3, S / 2.3); if (dist(x, z) > 90 || !clear(x, z, 9) || slope(x, z) > 0.2 || !free(x, z, 3)) continue; const y = G.height(x, z), a = rnd() * 3; bat.rod(bale, [x - Math.cos(a) * 0.65, y + 0.72, z - Math.sin(a) * 0.65], [x + Math.cos(a) * 0.65, y + 0.72, z + Math.sin(a) * 0.65], 0.75, 0.75, 14); G.circle(x, z, 0.75, y - 1, y + 1.4, true); W.lm.shade(x, z, 1.8, 0.6); }
        for (const [a, b, side] of [[0.04, 0.1, 1], [0.24, 0.3, -1], [0.45, 0.52, 1], [0.68, 0.74, -1], [0.82, 0.86, 1]]) for (let s = a * r.L; s < b * r.L; s += 3) { const p = G.place(r, s, side * (r.hw + 4.5)), n = G.place(r, s + 3, side * (r.hw + 4.5)), y = G.height(p.x, p.z), v = G.height(n.x, n.z); bat.box(fence, p.x, y - 0.4, p.z, 0.12, 1.6, 0.12); for (const h of [0.5, 0.95]) bat.rod(fence, [p.x, y + h, p.z], [n.x, v + h, n.z], 0.045, 0.045, 4); G.wall(p.x, p.z, n.x, n.z, y - 1, y + 1.2, true); }
      }
    }
    // road signs, bend markers, viewpoints
    for (const r of G.roads) if (['road', 'highway'].includes(r.style)) {
      const turn = s => { const p = G.place(r, s); return Math.atan2(-p.tz, p.tx) - Math.PI / 2; };
      for (let s = 180, k = 0; s < r.L - 60; s += r.style === 'highway' ? 620 : 430, k++) { const p = G.place(r, s, r.hw + (r.style === 'highway' ? 3 : 2)); if (!p.up && clear(p.x, p.z, -0.5)) board(speedSign(r.style === 'highway' ? pick([100, 120, 130]) : pick([60, 70, 80])), p.x, G.height(p.x, p.z), p.z, r.style === 'highway' ? 1.1 : 0.75, r.style === 'highway' ? 1.1 : 0.75, turn(s), 1.9); }
      if (r.style === 'road') for (let i = 8, last = -99; i < r.n - 8; i++) if (Math.abs(r.k[i]) > 0.021 && !r.up[i] && (i - last) * r.step >= 9) { last = i; const side = r.k[i] > 0 ? -1 : 1, p = G.place(r, i * r.step, side * (r.hw + 1.6)), h = G.height(p.x, p.z), rot = Math.atan2(-r.tz[i], r.tx[i]) + (side > 0 ? Math.PI : 0); board(chevron(r.k[i] > 0), p.x, Math.max(h, p.y - 1), p.z, 0.75, 0.75, rot, 0.95); }
      if (r.style === 'highway') {
        const names = [['Lindau  14', 'Harbour  6'], ['Exit 12', 'Maple Hills'], ['Falkenberg  32', 'Coast  58'], ['Airport  9', 'Metro City  21']], st = mats.plain('#9aa0a5', 0.4, 0.8);
        for (let s = 420, k = 0; s < r.L - 200; s += 1150, k++) { const c = G.place(r, s); if (c.up) continue; const a = G.place(r, s, 1), b = G.place(r, s, r.hw + 1.6), rot = turn(s), y = c.y; bat.rod(st, [b.x, b.y - 1.5, b.z], [b.x, y + 8, b.z], 0.2, 0.16, 8); bat.rod(st, [b.x, y + 7.6, b.z], [a.x, y + 7.6, a.z], 0.13); G.circle(b.x, b.z, 0.25, b.y - 1, y + 7); const m = G.place(r, s, r.hw * 0.52); board(guide('h' + k, names[k % 4], '#0f6b45'), m.x, y + 5.4, m.z, 7.5, 2.5, rot); }
        for (let s = 700, k = 0; s < r.L - 100; s += 780, k++) { const side = k % 2 ? 1 : -1, p = G.place(r, s, side * (r.hw + 17)), y = G.height(p.x, p.z); if (p.up || !dry(p.x, p.z) || !clear(p.x, p.z, 8)) continue; board(adMat(k % ADS.length), p.x, y, p.z, 14, 3.5, turn(s) + (side > 0 ? 0.25 : -0.25), 6); keep.push([p.x, p.z, 9]); }
        for (let s = 0; s < r.L; s += 60) { const p = G.place(r, s); if (p.up) continue; lampPost(p.x, p.y + 0.8, p.z, Math.atan2(-p.tz, p.tx), 9, true, 24); }
      }
      if (map.id === 'alpine' || map.id === 'coast') for (const f of [0.16, 0.36, 0.52, 0.66, 0.8]) {      // viewpoints with benches
        const p = G.place(r, f * r.L), s = G.height(...['x', 'z'].map(k => G.place(r, f * r.L, 20)[k])) < G.height(...['x', 'z'].map(k => G.place(r, f * r.L, -20)[k])) ? 1 : -1, b = G.place(r, f * r.L, s * (r.hw + 4.2)), rot = Math.atan2(-p.tz, p.tx) + (s > 0 ? 0 : Math.PI); if (p.up || !clear(b.x, b.z, 1)) continue;
        const y = G.height(b.x, b.z), wd = mats.plain('#7a5a3a', 0.85); bat.box(wd, b.x, y + 0.42, b.z, 1.8, 0.07, 0.45, rot, 0, ''); for (const e of [-0.7, 0.7]) bat.box(mats.plain('#55585c', 0.6, 0.6), b.x + Math.cos(rot) * e, y - 0.3, b.z - Math.sin(rot) * e, 0.08, 0.74, 0.4, rot); board(guide('view', ['Viewpoint'], '#6b4a2a'), b.x + Math.cos(rot) * 3, y, b.z - Math.sin(rot) * 3, 1.7, 0.6, rot + Math.PI, 1.6); G.circle(b.x, b.z, 0.6, y - 1, y + 0.8);
      }
    }
    tell('Planting trees', 0.6);

    const list = [], kinds = { mixed: ['broad', 'broad', 'conifer', 'birch'], conifer: ['conifer', 'conifer', 'conifer', 'conifer', 'birch'], broad: ['broad', 'broad', 'birch', 'bush'], palm: ['palm', 'palm', 'bush', 'bush', 'broad'], cactus: ['cactus', 'bush', 'bush'] }[land.trees], n3 = G.noise[1], target = Math.min(9000, S * S * land.density / 300) * q.trees;
    for (let k = 0, tries = target * 7; k < tries && list.length < target; k++) {
      const x = span(-S / 2 + 6, S / 2 - 6), z = span(-S / 2 + 6, S / 2 - 6), d = dist(x, z), wood = n3(x * 0.006, z * 0.006);
      if (rnd() > (d < 60 ? 1 : d < 180 ? 0.65 : 0.3) * (land.density >= 1 ? smooth(0.05, 0.4, wood) : smooth(0.35, 0.65, wood) + 0.08)) continue;
      const kind = pick(kinds), D2 = TREES[kind], h = span(...D2.h), m = map.circuit ? (d < 40 ? 24 : 3) : D2.bush ? 2 : 3.2 + D2.r * h * 0.45;
      if (d < 45 && !clear(x, z, m) || slope(x, z) > (kind === 'conifer' ? 1 : 0.7) || !dry(x, z) || !free(x, z, D2.r * h * 0.6)) continue;
      const y = G.height(x, z); if (land.biome === 'alpine' && y > land.amp * 1.1) continue;
      list.push({ kind, x, y, z, h });
    }
    plant(list);
    if (['meadow', 'forest', 'dry', 'alpine', 'coast'].includes(land.biome)) grass({ meadow: ['#61703a', '#747f45', '#8c9054'], forest: ['#4e5c30', '#5f6c39', '#757a45'], dry: ['#8f8548', '#a5975a', '#bba970'], alpine: ['#6b7a45', '#7f8a50', '#979a60'], coast: ['#8b8a4b', '#a59d5c', '#bdb074'] }[land.biome]);

    const rk = [], many = map.rocks || { alpine: 420, coast: 160, desert: 170, canyon: 200, wet: 130, forest: 90 }[land.biome] || 30, soil = ['desert', 'canyon'].includes(land.biome) ? 'redrock' : 'rock';
    for (let k = 0; k < many * 9 && rk.length < many; k++) { const x = span(-S / 2 + 6, S / 2 - 6), z = span(-S / 2 + 6, S / 2 - 6), d = dist(x, z), s = Math.pow(rnd(), 2.4) * (land.biome === 'desert' ? 5 : 2.6) + 0.25; if (d > 130 && rnd() > 0.15 || !clear(x, z, s + 1) || !dry(x, z) || !free(x, z, 3)) continue; rk.push({ x, y: G.height(x, z), z, s }); }
    if (map.id === 'quarry') {          // rock garden and obstacles on the trail itself
      const r = G.roads[0]; for (const [a, b] of [[0.3, 0.36], [0.62, 0.67]]) for (let s = a * r.L; s < b * r.L; s += 1.1) for (const l of [span(-3.2, -0.4), span(0.4, 3.2)]) { const p = G.place(r, s, l); rk.push({ x: p.x, y: p.y - 0.1, z: p.z, s: span(0.16, 0.34) }); }
      G.surfaces.push(bumps(r, [[0.12, 14, 1.8, 0.3], [0.46, 12, 2.6, 0.42], [0.82, 16, 1.4, 0.2]]));
      obstacles(r, [[0.12, 14, 1.8, 0.3], [0.46, 12, 2.6, 0.42], [0.82, 16, 1.4, 0.2]]);
    }
    rocks(rk, soil);
    if (map.logs) { const bark = mats.std('log', { map: tex.canvasTex(128, 128, g => { g.fillStyle = '#4b3a29'; g.fillRect(0, 0, 128, 128); for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(20,14,8,${0.2 + Math.random() * 0.3})`; g.fillRect(Math.random() * 128, Math.random() * 128, 30, 3); } }), roughness: 1 }), r = G.roads[0]; for (let i = 0; i < map.logs; i++) { const s = (i + 0.5) / map.logs * r.L, side = i % 2 ? 1 : -1, p = G.place(r, s, side * (r.hw + span(2.4, 5))), a = rnd() * 3.14, l = span(3, 6.5), dx = Math.cos(a) * l / 2, dz = Math.sin(a) * l / 2; if (!clear(p.x + dx, p.z + dz, 1.4) || !clear(p.x - dx, p.z - dz, 1.4)) continue; const R2 = span(0.2, 0.36), y = k => G.height(p.x + dx * k, p.z + dz * k) + R2 * 0.7; bat.rod(bark, [p.x - dx, y(-1), p.z - dz], [p.x + dx, y(1), p.z + dz], R2, R2 * 0.8, 9); G.wall(p.x - dx, p.z - dz, p.x + dx, p.z + dz, y(0) - 1, y(0) + 0.5); } }
  }

  // logs laid across the trail: list of [where, how many, gap, height]
  const bumps = (r, l) => (x, z) => { const q = G.along(r, x, z); if (q.d > r.hw + 2 || Math.abs(q.lat) > r.hw - 0.3) return null; for (const [f, n, gap, h] of l) { const u = (q.s - f * r.L) / gap; if (u < 0 || u > n) continue; const k = u - Math.floor(u) - 0.5, e = Math.abs(k) * gap / h; if (e >= 1) return null; const p = G.place(r, q.s, q.lat), t = Math.sqrt(1 - e * e), up = -Math.sign(k) * e * 0.8; return { y: p.y + h * t * 0.85, sx: up * p.tx, sz: up * p.tz, type: 'dirt' }; } return null; };
  function obstacles(r, l) { const wood = mats.std('logx', { color: '#5b452f', roughness: 0.95 }); for (const [f, n, gap, h] of l) for (let i = 0; i < n; i++) { const s = f * r.L + (i + 0.5) * gap, a = G.place(r, s, -r.hw + 0.3), b = G.place(r, s, r.hw - 0.3); bat.rod(wood, [a.x, a.y - 0.02, a.z], [b.x, b.y - 0.02, b.z], h * 0.92, h * 0.92, 10); } }

  function lampPost(x, y, z, rot, h, two, r = 17) {
    const st = mats.plain('#4c5257', 0.5, 0.6), c = Math.cos(rot), s = Math.sin(rot), lit = mats.get('lamp', () => { const m = new T.MeshBasicMaterial({ color: '#fff' }); m.userData.lamp = '#ffd29a'; return m; });
    bat.rod(st, [x, y - 0.5, z], [x, y + h, z], 0.1, 0.06, 6);
    for (const e of two ? [-1, 1] : [1]) { const l = h > 6 ? 2 : 0.9, X = x + s * l * e, Z = z + c * l * e; bat.rod(st, [x, y + h - 0.1, z], [X, y + h + 0.15, Z], 0.05, 0.04, 5); bat.box(st, X, y + h + 0.1, Z, 0.28, 0.12, 0.75, rot, 0, 'b'); bat.quad(lit, [X - 0.12, y + h + 0.09, Z - 0.3], [X + 0.12, y + h + 0.09, Z - 0.3], [X + 0.12, y + h + 0.09, Z + 0.3], [X - 0.12, y + h + 0.09, Z + 0.3]); W.lm.lamp(X, Z, r, 1); }
    if (!two) G.circle(x, z, 0.12, y - 1, y + h);
  }

  /* ---------- city ---------- */

  const NAMES = ['CAFÉ LUNA', 'BAKERY', 'NOODLE BAR', 'BOOKS', 'FLORA', 'CINEMA', 'PHARMACY', 'HOTEL', 'RECORDS', 'TAILOR', 'PIZZERIA', 'MARKET', 'OPTIK', 'BARBER', 'GALLERY', 'TOYS'];
  function shopMat(k) {
    return mats.get('shop' + k, () => {
      const r = Surface3D.random(500 + k), L = []; for (let i = 0; i < 4; i++) L.push([NAMES[(k * 4 + i) % 16], ['#7c1f22', '#12453b', '#1f2f55', '#3a2a1e', '#5b1f4f', '#a45a12', '#22262b', '#0f5a73'][(r() * 8) | 0], ['#ffd9a0', '#fff1d8', '#ffc2d6', '#c9f2ff'][(r() * 4) | 0]]);
      const draw = glow => (g, w, h) => { g.fillStyle = glow ? '#000' : '#6f6a63'; g.fillRect(0, 0, w, h); L.forEach(([n, c, l], i) => { const x = i * 256; if (!glow) { g.fillStyle = c; g.fillRect(x + 6, 6, 244, 250); g.fillStyle = '#e9e4da'; } else g.fillStyle = l; g.textAlign = 'center'; g.font = `700 40px ${FONT}`; g.fillText(n, x + 128, 48, 224); const q = g.createLinearGradient(0, 70, 0, 240); q.addColorStop(0, glow ? l : '#40505a'); q.addColorStop(1, glow ? '#3a2a18' : '#1b2329'); g.fillStyle = q; g.fillRect(x + 18, 70, 150, 158); g.fillRect(x + 182, 70, 56, 180); g.fillStyle = glow ? 'rgba(0,0,0,0.75)' : '#0d1114'; for (let m = 0; m < 5; m++) g.fillRect(x + 28 + m * 28, 170 + ((m * 37 + i * 13) % 34), 18, 60); g.fillStyle = glow ? '#000' : c; g.fillRect(x + 92, 70, 5, 158); }); };
      const m = tex.patch(new T.MeshStandardMaterial({ map: tex.canvasTex(1024, 256, draw(false)), emissiveMap: tex.canvasTex(1024, 256, draw(true)), emissive: '#ffffff', emissiveIntensity: 0, roughness: 0.35 }), W.U); m.userData.glow = 1.3; return m;
    });
  }

  // front of a building: 4 x 4 windows per tile, with depth and lit rooms
  const FACE = {
    glass: { w: 14, h: 14, wall: '#59646d', pane: '#1c2c38', win: [0.93, 0.86], metal: 0.75, rough: 0.12, glow: 0.45, cool: true },
    office: { w: 14, h: 14, wall: '#a9a69d', pane: '#18222a', win: [0.72, 0.6], metal: 0.1, rough: 0.6, glow: 0.4, cool: true },
    brick: { w: 12, h: 12.8, wall: '#8d5b45', pane: '#1a2126', win: [0.42, 0.56], metal: 0, rough: 0.85, glow: 0.4, brick: true },
    old: { w: 11, h: 12.4, wall: '#ffffff', pane: '#1c2226', win: [0.34, 0.54], metal: 0, rough: 0.9, glow: 0.38, shutters: true, tint: true },
    metal: { w: 12, h: 10, wall: '#c9ced1', pane: '#20282d', win: [0, 0], metal: 0.4, rough: 0.55, glow: 0, ribs: true, tint: true }
  };
  function faceMat(kind, seed = 0) {
    return mats.get('face' + kind + seed, () => {
      const d = FACE[kind], r = Surface3D.random(seed * 71 + kind.length), H = new Float32Array(512 * 512).fill(0.6), lit = Array.from({ length: 16 }, () => r() < d.glow), warm = Array.from({ length: 16 }, () => r());
      const rects = (f) => { for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const w = 128 * d.win[0], h = 128 * d.win[1]; if (w) f(i * 128 + (128 - w) / 2, j * 128 + (128 - h) / 2 - 2, w, h, j * 4 + i); } };
      const map = tex.canvasTex(512, 512, g => {
        g.fillStyle = d.wall; g.fillRect(0, 0, 512, 512);
        if (d.brick) for (let y = 0; y < 64; y++) for (let x = 0; x < 33; x++) { const v = 0.75 + r() * 0.4; g.fillStyle = `rgb(${140 * v},${86 * v},${64 * v})`; g.fillRect(x * 16 - y % 2 * 8, y * 8 + 1, 15, 6.6); }
        else for (let i = 0; i < 5000; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},0.05)`; g.fillRect(r() * 512, r() * 512, 5, 5); }
        if (d.ribs) for (let x = 0; x < 512; x += 16) { g.fillStyle = 'rgba(0,0,0,0.2)'; g.fillRect(x, 0, 6, 512); g.fillStyle = 'rgba(255,255,255,0.2)'; g.fillRect(x + 8, 0, 4, 512); }
        else for (let i = 0; i < 26; i++) { g.fillStyle = 'rgba(30,26,20,0.05)'; g.fillRect(r() * 512, 0, 6 + r() * 20, 512); }
        rects((x, y, w, h, k) => { if (d.shutters) { g.fillStyle = ['#3f5a48', '#5a3f35', '#46566b'][seed % 3]; g.fillRect(x - w * 0.42, y, w * 0.38, h); g.fillRect(x + w * 1.04, y, w * 0.38, h); g.fillStyle = 'rgba(0,0,0,0.25)'; for (let q = 4; q < h; q += 6) { g.fillRect(x - w * 0.4, y + q, w * 0.34, 2); g.fillRect(x + w * 1.06, y + q, w * 0.34, 2); } } if (kind !== 'glass') { g.fillStyle = d.brick ? '#cdc5b6' : '#ecebe6'; g.fillRect(x - 5, y - 5, w + 10, h + 12); } const q = g.createLinearGradient(x, y, x + w, y + h); q.addColorStop(0, '#46606f'); q.addColorStop(0.5, d.pane); q.addColorStop(1, '#0e1519'); g.fillStyle = q; g.fillRect(x, y, w, h); g.fillStyle = kind === 'glass' ? '#2c353b' : '#dddbd4'; if (kind !== 'glass') { g.fillRect(x + w / 2 - 2, y, 4, h); g.fillRect(x, y + h * 0.36, w, 3); if (r() < 0.45) { g.fillStyle = 'rgba(235,228,210,0.75)'; g.fillRect(x + 2, y + 2, w * 0.24, h - 4); g.fillRect(x + w * 0.76 - 2, y + 2, w * 0.24, h - 4); } } else g.fillRect(x + w * 0.5 - 1, y, 2, h); void k; });
      });
      rects((x, y, w, h) => { for (let b = Math.max(0, y | 0); b < Math.min(512, y + h); b++) for (let a = Math.max(0, x | 0); a < Math.min(512, x + w); a++) H[(511 - b) * 512 + a] = 0.1; });
      if (d.ribs) for (let k = 0; k < H.length; k++) H[k] = 0.5 + Math.sin((k % 512) / 16 * 6.283) * 0.3;
      const m = new T.MeshStandardMaterial({ map, normalMap: Surface3D.normals(H, 512, 2.6), roughness: d.rough, metalness: d.metal, emissive: '#ffffff', emissiveIntensity: 0, vertexColors: true });
      m.normalMap.userData.keep = false;
      if (d.glow) { m.emissiveMap = tex.canvasTex(512, 512, g => { g.fillStyle = '#000'; g.fillRect(0, 0, 512, 512); rects((x, y, w, h, k) => { if (!lit[k]) return; const c = d.cool && warm[k] < 0.5 ? '190,215,240' : warm[k] < 0.75 ? '255,205,135' : '255,176,96'; const q = g.createLinearGradient(0, y, 0, y + h); q.addColorStop(0, `rgba(${c},1)`); q.addColorStop(1, `rgba(${c},0.45)`); g.fillStyle = q; g.fillRect(x, y, w, h); g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(x + w * warm[k] * 0.7, y + h * 0.55, w * 0.2, h * 0.45); }); }); m.userData.glow = 0.85; }
      return tex.patch(m, W.U);
    });
  }

  function block(kind, seed, x, z, w, d, h, y = 0, col = [1, 1, 1], roof) {      // box with windows on all sides
    const f = FACE[kind], m = faceMat(kind, seed), snap = (v, t) => Math.max(1, Math.round(v / (t / 4))) / 4, up = snap(h, f.h);
    const side = (a, b, l) => bat.quad(m, [a[0], y, a[1]], [b[0], y, b[1]], [b[0], y + h, b[1]], [a[0], y + h, a[1]], [0, 0, snap(l, f.w), up], col);
    const X0 = x - w / 2, X1 = x + w / 2, Z0 = z - d / 2, Z1 = z + d / 2;
    side([X0, Z1], [X1, Z1], w); side([X1, Z0], [X0, Z0], w); side([X1, Z1], [X1, Z0], d); side([X0, Z0], [X0, Z1], d);
    if (roof !== false) { const r = mats.plain('#4b4c4d', 0.95); bat.quad(r, [X0, y + h, Z1], [X1, y + h, Z1], [X1, y + h, Z0], [X0, y + h, Z0]); }
  }
  function parapet(x, z, w, d, y, hex, out = 0.25, h = 0.9) { const m = mats.plain(hex, 0.85); for (const s of [-1, 1]) { bat.box(m, x, y - 0.3, z + s * (d / 2), w + out * 2, h, out * 2, 0, 0, ''); bat.box(m, x + s * (w / 2), y - 0.3, z, out * 2, h, d + out * 2, 0, 0, ''); } }

  function city() {
    const { map } = W, c = map.city, { nx, nz, block: B, hw, look } = c, X = i => (i - nx / 2) * B, Z = j => (j - nz / 2) * B, EX = nx / 2 * B, EZ = nz / 2 * B, curb = 0.14, walk = look === 'old' ? 2 : look === 'suburb' ? 1.8 : 3.4, inner = B - 2 * hw, soft = look === 'suburb' ? 'grass' : 'concrete';
    G.flat = (x, z, y, o) => {
      const i = clamp(Math.round(x / B + nx / 2), 0, nx), j = clamp(Math.round(z / B + nz / 2), 0, nz), dx = Math.abs(z) < EZ + hw ? Math.abs(x - X(i)) - hw : 1e9, dz = Math.abs(x) < EX + hw ? Math.abs(z - Z(j)) - hw : 1e9, e = Math.min(dx, dz);
      o.road = null; o.mu = 1; o.rough = 0; o.deep = 0; o.nx = o.nz = 0; o.ny = 1;
      if (e <= 0) { o.y = 0; o.type = c.cobble ? 'cobble' : 'asphalt'; return o; }
      o.y = Math.min(curb, e * 0.8); o.type = e < walk ? 'concrete' : soft;
      if (e < curb / 0.8) { const l = 1 / Math.hypot(0.8, 1); o.ny = l; if (dx < dz) o.nx = -Math.sign(x - X(i)) * 0.8 * l; else o.nz = -Math.sign(z - Z(j)) * 0.8 * l; }
      for (const s of G.surfaces) { const h = s(x, z, y); if (h) { o.y = h.y; o.type = h.type; o.nx = o.nz = 0; o.ny = 1; } }
      return o;
    };
    G.limit = Math.max(EX, EZ) + hw + 40;

    /* streets */
    const st = c.cobble ? mats.cobble() : mats.road('street', hw, false), plain = c.cobble ? st : mats.get('junction', () => tex.patch(new T.MeshStandardMaterial({ map: tex.roadTex('plain', 6, false), normalMap: tex.asphaltNormal(), roughness: 0.88 }), W.U, 'road')), pave = mats.std('pave', { map: tex.canvasTex(256, 256, g => { const r = Surface3D.random(12); g.fillStyle = '#5d5b57'; g.fillRect(0, 0, 256, 256); for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) { const v = 128 + r() * 26; g.fillStyle = `rgb(${v},${v * 0.98},${v * 0.95})`; g.fillRect(a * 64 + 1.5, b * 64 + 1.5, 61, 61); } for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(20,20,20,${r() * 0.12})`; g.fillRect(r() * 256, r() * 256, 4, 3); } }), roughness: 0.9 }), kerb = mats.plain('#a5a39d', 0.85), white = mats.plain('#dcdcd6', 0.75, 0, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const flat = (m, x0, z0, x1, z1, y, uv) => bat.quad(m, [x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], uv), tile = c.cobble ? 3.2 : 12;
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
      flat(plain, X(i) - hw, Z(j) - hw, X(i) + hw, Z(j) + hw, 0, [0, 0, 2 * hw / (c.cobble ? 3.2 : 12), 2 * hw / tile]);
      const L = B - 2 * hw;
      if (i < nx) { const a = X(i) + hw, z = Z(j); bat.quad(st, [a, 0, z + hw], [a + L, 0, z + hw], [a + L, 0, z - hw], [a, 0, z - hw], c.cobble ? [0, 0, L / 3.2, hw * 2 / 3.2] : [1, 0, 1, L / 12, 0, L / 12, 0, 0]); }
      if (j < nz) { const a = Z(j) + hw, x = X(i); bat.quad(st, [x - hw, 0, a + L], [x + hw, 0, a + L], [x + hw, 0, a], [x - hw, 0, a], c.cobble ? [0, 0, hw * 2 / 3.2, L / 3.2] : [0, 0, 1, L / 12]); }
      if (!c.cobble && look !== 'suburb') for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { if (dx > 0 && i === nx || dx < 0 && i === 0 || dz > 0 && j === nz || dz < 0 && j === 0) continue; for (let k = -hw + 0.7; k < hw - 0.5; k += 1) { const u = hw + 1, x = X(i) + dx * (u + 1.4), z = Z(j) + dz * (u + 1.4); if (dx) flat(white, x - 1.4, z + k, x + 1.4, z + k + 0.5, 0.012); else flat(white, x + k, z - 1.4, x + k + 0.5, z + 1.4, 0.012); } const q = hw + 4.6; if (dx) flat(white, X(i) + dx * q - 0.2, Z(j) + (dx > 0 ? -hw + 0.4 : 0.2), X(i) + dx * q + 0.2, Z(j) + (dx > 0 ? -0.2 : hw - 0.4), 0.012); else flat(white, X(i) + (dz > 0 ? 0.2 : -hw + 0.4), Z(j) + dz * q - 0.2, X(i) + (dz > 0 ? hw - 0.4 : -0.2), Z(j) + dz * q + 0.2, 0.012); }
    }

    /* blocks */
    const lawn = look === 'suburb' ? mats.soil('grass', 'dirt', 'rock') : null, trees = [], inEdge = inner / 2;
    const lots = [];
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const cx = X(i) + B / 2, cz = Z(j) + B / 2, a = inEdge;
      bat.box(kerb, cx, 0, cz, inner, curb, inner, 0, 0, 'bt');
      if (look === 'suburb') { flat(pave, cx - a, cz - a, cx + a, cz - a + walk, curb, [0, 0, inner / 3, walk / 3]); flat(pave, cx - a, cz + a - walk, cx + a, cz + a, curb, [0, 0, inner / 3, walk / 3]); flat(pave, cx - a, cz - a + walk, cx - a + walk, cz + a - walk, curb, [0, 0, walk / 3, inner / 3]); flat(pave, cx + a - walk, cz - a + walk, cx + a, cz + a - walk, curb, [0, 0, walk / 3, inner / 3]); lots.push([cx, cz, a - walk]); }
      else flat(pave, cx - a, cz - a, cx + a, cz + a, curb, [0, 0, inner / 3, inner / 3]);
      W.lm.shadeBox(cx, cz, inner - walk * 2, inner - walk * 2, 0, look === 'suburb' ? 0 : 0.35);
      LOOK[look](cx, cz, inner, walk, i, j, trees, { nx, nz });
      // lamps, bins, benches, street trees along the pavement
      const nL = Math.max(2, Math.round((2 * a - 8) / (look === 'old' ? 20 : 27)) + 1), gap = (2 * a - 8) / (nL - 1); for (const [sx, sz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let k = -a + 4; k < a; k += gap) { const e = a - 0.7, x = cx + (sx ? sx * e : k), z = cz + (sz ? sz * e : k), rot = sx ? (sx > 0 ? Math.PI / 2 : -Math.PI / 2) : sz > 0 ? 0 : Math.PI; lampPost(x, curb, z, rot, look === 'old' ? 4.2 : 7.5, false, look === 'old' ? 12 : hw * 2.6); const t = k + gap / 2; if (look !== 'industry' && t < a - 5) { const tx = cx + (sx ? sx * (e - 0.3) : t), tz = cz + (sz ? sz * (e - 0.3) : t); if (look !== 'old' || (i + j) % 3 === 0) trees.push({ kind: look === 'suburb' ? pick(['broad', 'birch']) : 'broad', x: tx, y: curb, z: tz, h: span(5.5, 8) }); if (look !== 'suburb' && rnd() < 0.5) { const b = [tx + (sx ? 0 : 3), tz + (sx ? 3 : 0)]; bat.rod(mats.plain('#2f4a3a', 0.6, 0.3), [b[0], curb, b[1]], [b[0], 1.05, b[1]], 0.27, 0.3, 9); G.circle(b[0], b[1], 0.3, 0, 1.1, true); } } }
    }
    if (lawn) { const g = []; for (const [x, z, a] of lots) g.push(new T.PlaneGeometry(a * 2, a * 2).rotateX(-Math.PI / 2).translate(x, curb - 0.01, z)); for (const q of g) { const n = q.attributes.position.count; q.setAttribute('aMix', new T.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, k) => [0.12, 0, 1][k % 3]), 3)); const m = new T.Mesh(q, lawn); m.receiveShadow = true; W.group.add(m); } grass(['#5f7a34', '#7a9142', '#6d8a3c'], 22); }
    if (look === 'tower' || look === 'industry') signals(X, Z, nx, nz, hw);
    if (look === 'suburb' || look === 'old') for (let i = 1; i < nx; i++) for (let j = 1; j < nz; j++) if ((i + j) % 2) { board(speedSign(look === 'old' ? 30 : 50), X(i) + hw + 0.6, curb, Z(j) + hw + 1.2, 0.6, 0.6, 0, 2.1); }
    /* the edge of town */
    const far = mats.std('outer', { color: '#77766f', roughness: 0.95 }), O = Math.max(EX, EZ) * 6; flat(far, -O, -O, O, O, -0.06);
    for (const [ax, az, bx, bz] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) { const e = hw + 3.2, x0 = ax * (EX + e), z0 = az * (EZ + e), x1 = bx * (EX + e), z1 = bz * (EZ + e); G.wall(x0, z0, x1, z1, -1, 6); const L = Math.hypot(x1 - x0, z1 - z0), rot = Math.atan2(-(z1 - z0), x1 - x0), ox = (z1 - z0) / L, oz = -(x1 - x0) / L; bat.box(kerb, (x0 + x1) / 2 + ox * 0.2, 0, (z0 + z1) / 2 + oz * 0.2, L, 1, 0.4, rot, 4); for (let k = 8; k < L; k += look === 'old' ? 13 : 24) { const w = (look === 'old' ? 12 : 22) + rnd() * 2, dd = 14, h = look === 'tower' ? span(18, 70) : look === 'industry' ? span(8, 14) : span(8, 13), x = lerp(x0, x1, k / L) + ox * (4 + dd / 2), z = lerp(z0, z1, k / L) + oz * (4 + dd / 2), f = { tower: pick(['glass', 'office', 'brick']), old: 'old', suburb: 'brick', industry: 'metal' }[look], turn = Math.abs(ox) > 0.5; block(f, (rnd() * 3) | 0, x, z, turn ? dd : w, turn ? w : dd, h, 0, FACE[f].tint ? rgb(pick(['#e8d3a8', '#d9b38c', '#c9cfc4', '#e9e2d2', '#b9c6cf'])) : undefined); } }
    plant(trees);

    /* the lap */
    const pts = map.route.map(([a, b]) => [X(a), Z(b)]), n = pts.length, out = [], R = hw + 5;
    for (let i = 0; i < n; i++) { const p = pts[(i + n - 1) % n], q = pts[i], s = pts[(i + 1) % n], u = [q[0] - p[0], q[1] - p[1]], v = [s[0] - q[0], s[1] - q[1]], lu = Math.hypot(...u), lv = Math.hypot(...v), A = [q[0] - u[0] / lu * R, q[1] - u[1] / lu * R], E = [q[0] + v[0] / lv * R, q[1] + v[1] / lv * R]; const from = [p[0] + u[0] / lu * R, p[1] + u[1] / lu * R], m = Math.max(1, Math.round((lu - 2 * R) / 12)); for (let k = 0; k < m; k++) out.push([lerp(from[0], A[0], k / m), lerp(from[1], A[1], k / m)]); for (let k = 0; k <= 5; k++) { const t = k / 5; out.push([(1 - t) * (1 - t) * A[0] + 2 * t * (1 - t) * q[0] + t * t * E[0], (1 - t) * (1 - t) * A[1] + 2 * t * (1 - t) * q[1] + t * t * E[1]]); } out.pop(); }
    G.addRoad({ style: 'street', hw, closed: true, laps: 2, start: 0.03, pts: out, route: true });
    G.grid = { X, Z, nx, nz, hw, B };
  }

  const LOOK = {
    tower(cx, cz, L, walk, i, j, trees, { nx, nz }) {
      const mid = 1 - Math.min(1, Math.hypot((i + 0.5) / nx - 0.5, (j + 0.5) / nz - 0.5) * 1.7), a = L - walk * 2;
      if ((i * 7 + j * 3) % 11 === 4) {       // park
        const g = mats.soil('grass', 'gravel', 'rock'), q = new T.PlaneGeometry(a, a).rotateX(-Math.PI / 2).translate(cx, 0.16, cz); q.setAttribute('aMix', new T.Float32BufferAttribute(Array.from({ length: 12 }, (_, k) => [0.15, 0, 1][k % 3]), 3)); const m = new T.Mesh(q, g); m.receiveShadow = true; W.group.add(m);
        for (let k = 0; k < 16; k++) trees.push({ kind: pick(['broad', 'birch']), x: cx + span(-0.44, 0.44) * a, y: 0.15, z: cz + span(-0.44, 0.44) * a, h: span(7, 11) }); const wat = mats.plain('#1d4350', 0.08); bat.rod(mats.plain('#a7a49c', 0.8), [cx, 0.1, cz], [cx, 0.65, cz], 5, 5, 22); flatDisc(wat, cx, 0.6, cz, 4.7); G.circle(cx, cz, 5, 0, 1); return;
      }
      if ((i * 5 + j * 11) % 13 === 6) { parkingLot(cx, cz, a, a); return; }
      const nX = a > 50 ? 2 : 1, s = a / 2;
      for (let p = 0; p < 2; p++) for (let q = 0; q < nX; q++) {
        const w = s - 2.5, x = cx + (p - 0.5) * s, z = cz + (q - 0.5) * s, h = span(16, 34) + mid * mid * span(30, 150), f = pick(h > 60 ? ['glass', 'glass', 'office'] : ['office', 'brick', 'glass', 'brick']), base = 4.4, k = (rnd() * 3) | 0;
        shops(x, z, w, w, base, k); block(f, k, x, z, w, w, Math.min(h, 26), base); parapet(x, z, w, w, base, '#6f6f6c', 0.2, 0.5); parapet(x, z, w, w, base + Math.min(h, 26), '#8d8b86');
        G.box(x, z, w, w, 0, -1, h);
        if (h > 26) { const t = w * span(0.62, 0.8); block(f, k, x, z, t, t, h - 26, base + 26); parapet(x, z, t, t, base + h, '#6d6f70'); if (h > 100) { bat.rod(mats.plain('#8f9499', 0.4, 0.7), [x, base + h, z], [x, base + h + 22, z], 0.4, 0.06, 6); bat.box(mats.lit('#ff2a1f', 3), x, base + h + 22, z, 0.5, 0.5, 0.5, 0, 0, ''); } }
        const top = base + h, un = mats.plain('#9a9d9f', 0.6, 0.4); for (let e = 0; e < 3; e++) bat.box(un, x + span(-0.2, 0.2) * w, top, z + span(-0.2, 0.2) * w, span(1.6, 3.5), span(1, 2.4), span(1.6, 3), 0);
        if (h > 20 && h < 60 && rnd() < 0.4) { const e = pick([[0, 1, 0], [1, 0, Math.PI / 2]]); board(adGlow((rnd() * ADS.length) | 0), x + e[0] * (w / 2 + 0.3), base + 9, z + e[1] * (w / 2 + 0.3), Math.min(14, w * 0.7), 4, e[2]); }
      }
    },
    old(cx, cz, L, walk, i, j) {
      const a = L - walk * 2, d = Math.min(10.5, a * 0.3), tints = ['#ecd9ae', '#e0b98e', '#d8c4b0', '#e9e4d6', '#cdb7a0', '#d99f7c', '#b9c4b4', '#e8cf9c', '#c2cbd1'];
      if (i === 4 && j === 4) {         // the square
        const m = mats.cobble(); bat.quad(m, [cx - a / 2, 0.16, cz + a / 2], [cx + a / 2, 0.16, cz + a / 2], [cx + a / 2, 0.16, cz - a / 2], [cx - a / 2, 0.16, cz - a / 2], [0, 0, a / 3.2, a / 3.2]);
        block('old', 1, cx, cz - 6, 9, 15, 12, 0.15, rgb('#e6dcc6')); block('old', 1, cx, cz + 5.5, 7, 7, 24, 0.15, rgb('#e6dcc6'), false); const rm = roofMat('slate'), p = [[-3.9, -3.9], [3.9, -3.9], [3.9, 3.9], [-3.9, 3.9]]; for (let k = 0; k < 4; k++) { const [u, v] = p[(k + 1) % 4], [s, t] = p[k]; bat.quad(rm, [cx + u, 24.1, cz + 5.5 + v], [cx + s, 24.1, cz + 5.5 + t], [cx, 36, cz + 5.5], [cx, 36, cz + 5.5], [0, 0, 3, 5]); } G.box(cx, cz - 1.5, 9, 22, 0, -1, 20);
        bat.rod(mats.plain('#a7a49c', 0.8), [cx - 13, 0.1, cz + 11], [cx - 13, 0.75, cz + 11], 3, 3, 18); flatDisc(mats.plain('#1d4350', 0.08), cx - 13, 0.7, cz + 11, 2.7); G.circle(cx - 13, cz + 11, 3, 0, 1); for (let k = 0; k < 6; k++) { const x = cx + 9 + (k % 3) * 3.4, z = cz + 6 + (k > 2 ? 4 : 0); bat.rod(mats.plain('#8a8d90', 0.5, 0.6), [x, 0.15, z], [x, 2.4, z], 0.03); const c = mats.plain(k % 2 ? '#b01219' : '#e8dcc0', 0.9, 0, { side: T.DoubleSide }); for (let e = 0; e < 8; e++) { const A = e / 8 * 6.283, B = (e + 1) / 8 * 6.283; bat.quad(c, [x + Math.cos(B) * 1.4, 2.2, z + Math.sin(B) * 1.4], [x + Math.cos(A) * 1.4, 2.2, z + Math.sin(A) * 1.4], [x, 2.7, z], [x, 2.7, z]); } bat.rod(mats.plain('#6b4a2f', 0.7), [x + 0.5, 0.85, z], [x + 0.5, 0.9, z], 0.45, 0.45, 12); G.circle(x, z, 0.5, 0, 2, true); } return;
      }
      for (const [sx, sz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
        const run = sx ? a - d * 2 : a; for (let t = -run / 2; t < run / 2 - 3;) {
          let w = span(7.5, 12); if (run / 2 - t - w < 5) w = run / 2 - t; const m = t + w / 2, x = cx + (sx ? sx * (a / 2 - d / 2) : m), z = cz + (sz ? sz * (a / 2 - d / 2) : m), W2 = sx ? d : w, D2 = sx ? w : d, fl = 2 + ((rnd() * 2.4) | 0), h = fl * 3.1, col = rgb(pick(tints)), base = 3.6, k = (rnd() * 3) | 0, rm = roofMat('tile'), q = span(2.4, 3.8);
          shops(x, z, W2, D2, base, k, rnd() < 0.75, col); block('old', k, x, z, W2, D2, h, base, col, false); bat.box(mats.plain('#d9d3c4', 0.85), x, base - 0.12, z, W2 + 0.3, 0.24, D2 + 0.3, 0, 0, ''); bat.box(mats.plain('#d9d3c4', 0.85), x, base + h - 0.2, z, W2 + 0.5, 0.34, D2 + 0.5, 0, 0, '');
          const y = base + h + 0.1, R = (u, v, e) => sx ? [x + v * (d / 2 + 0.4), y + e, z + u * w / 2] : [x + u * w / 2, y + e, z + v * (d / 2 + 0.4)];
          for (const e of [-1, 1]) { const f = [R(-1, e, 0), R(1, e, 0), R(1, 0, q), R(-1, 0, q)]; bat.quad(rm, ...(e > 0 !== !!sx ? f : [f[1], f[0], f[3], f[2]]), [0, 0, w / 2.6, 2.2]); const g = [R(e, 1, 0), R(e, -1, 0), R(e, 0, q), R(e, 0, q)], g2 = e > 0 !== !!sx ? g : [g[1], g[0], g[2], g[3]]; bat.quad(wallMat('stucco'), ...g2, [0, 0, 2, 1], col); }
          if (rnd() < 0.7) { const f = sx || sz, dx = sx * (d / 2 - 2.2), dz = sz * (d / 2 - 2.2); bat.box(wallMat('stucco'), x + dx, y + 0.2, z + dz, sx ? 2.2 : 1.7, 1.9, sx ? 1.7 : 2.2, 0, 2, 'b', rm, col); bat.quad(rnd() < 0.5 ? winMat() : darkWin(), ...(sz ? (f > 0 ? [[x - 0.5, y + 0.6, z + dz + 1.13], [x + 0.5, y + 0.6, z + dz + 1.13], [x + 0.5, y + 1.7, z + dz + 1.13], [x - 0.5, y + 1.7, z + dz + 1.13]] : [[x + 0.5, y + 0.6, z + dz - 1.13], [x - 0.5, y + 0.6, z + dz - 1.13], [x - 0.5, y + 1.7, z + dz - 1.13], [x + 0.5, y + 1.7, z + dz - 1.13]]) : (f > 0 ? [[x + dx + 1.13, y + 0.6, z + 0.5], [x + dx + 1.13, y + 0.6, z - 0.5], [x + dx + 1.13, y + 1.7, z - 0.5], [x + dx + 1.13, y + 1.7, z + 0.5]] : [[x + dx - 1.13, y + 0.6, z - 0.5], [x + dx - 1.13, y + 0.6, z + 0.5], [x + dx - 1.13, y + 1.7, z + 0.5], [x + dx - 1.13, y + 1.7, z - 0.5]]))); }
          bat.box(wallMat('brick'), x + (sx ? 0 : w * 0.3), y + q * 0.5, z + (sx ? w * 0.3 : 0), 0.7, q * 0.5 + 0.8, 0.9, 0, 2, 'b', null, rgb('#9a5f48'));
          G.box(x, z, W2, D2, 0, -1, h + 6); t += w;
        }
      }
    },
    suburb(cx, cz, L, walk, i, j, trees) {
      const a = L / 2 - walk, drive = mats.plain('#8b8984', 0.9), hedge = mats.std('hedge', { map: tex.canvasTex(128, 128, g => { const r = Surface3D.random(2); g.fillStyle = '#2f4420'; g.fillRect(0, 0, 128, 128); for (let k = 0; k < 900; k++) { g.fillStyle = ['#3f5a28', '#54723a', '#263818'][(r() * 3) | 0]; g.beginPath(); g.ellipse(r() * 128, r() * 128, 4, 2.4, r() * 6, 0, 7); g.fill(); } }), roughness: 1 });
      for (const sz of [1, -1]) for (const k of [-1, 0, 1]) {
        const x = cx + k * a * 0.66, z = cz + sz * (a - 12.5), rot = sz > 0 ? 0 : Math.PI, w = span(8.5, 9.5), c = Math.cos(rot); house(x - c * 1.6, 0.14, z, rot, { w, d: 8 });
        const gx = x + c * (w / 2 + 0.4), z0 = cz + sz * (a - 9.2), z1 = cz + sz * (a + walk + 0.05), A = [gx - 1.6, Math.min(z0, z1), gx + 1.6, Math.max(z0, z1)]; bat.quad(drive, [A[0], 0.155, A[3]], [A[2], 0.155, A[3]], [A[2], 0.155, A[1]], [A[0], 0.155, A[1]]); G.surfaces.push((p, q) => p > A[0] && p < A[2] && q > A[1] && q < A[3] ? { y: 0.14, type: 'concrete' } : null);
        for (let e = 0; e < 1; e++) { const hx = x - c * (a * 0.33 - 0.3); bat.box(hedge, hx, 0.1, z + sz * 3, 0.7, 1.3, 13, 0, 1.4); G.box(hx, z + sz * 3, 0.7, 13, 0, 0, 1.3); }
        const mb = [gx + 2.1, cz + sz * (a - 0.4)]; bat.box(mats.plain('#e8e6e0', 0.6), mb[0], 0.1, mb[1], 0.1, 1.05, 0.1); bat.box(mats.plain('#2b3a55', 0.5, 0.3), mb[0], 1.1, mb[1], 0.26, 0.28, 0.5, 0, 0, '');
        if (rnd() < 0.75) trees.push({ kind: pick(['broad', 'birch', 'conifer']), x: x - c * 6.5, y: 0.14, z: z + sz * span(5, 7), h: span(5, 8.5) }); trees.push({ kind: 'bush', x: x - c * 3.4, y: 0.14, z: z + sz * 5.4, h: 1.1 }, { kind: pick(['broad', 'conifer']), x: x + span(-5, 5), y: 0.14, z: cz + sz * span(1, a * 0.28), h: span(7, 11) });
        if (rnd() < 0.55) W.parked.push([gx, 0.14, cz + sz * (a - 5), rot + (rnd() < 0.5 ? Math.PI / 2 : -Math.PI / 2)]);
      }
    },
    industry(cx, cz, L, walk, i, j) {
      const a = L - walk * 2, k = (i * 3 + j * 5) % 6, y = 0.14, cols = ['#8c9aa3', '#b7a98d', '#7d8f86', '#a9b2b6', '#98604a'], tank = mats.plain('#c4c8ca', 0.45, 0.5), rust = mats.plain('#7a5a45', 0.8, 0.3);
      if (k < 3) {                    // warehouse with loading doors
        const w = a * 0.9, d = a * (k ? 0.52 : 0.86), z = cz - (k ? a * 0.2 : 0), h = span(8, 13), col = rgb(pick(cols)); block('metal', k, cx, z, w, d, h, y, col); parapet(cx, z, w, d, y + h, '#5c6266', 0.15, 0.6); G.box(cx, z, w, d, 0, -1, h);
        for (let q = -w / 2 + 6; q < w / 2 - 3; q += 8.5) for (const s of k ? [1] : [1, -1]) { const zz = z + s * (d / 2 + 0.06), dr = mats.get('gdoor2', () => tex.patch(new T.MeshStandardMaterial({ map: tex.canvasTex(128, 128, t => { t.fillStyle = '#d9dcdc'; t.fillRect(0, 0, 128, 128); t.fillStyle = 'rgba(0,0,0,0.25)'; for (let e = 0; e < 128; e += 12) t.fillRect(0, e, 128, 3); }), roughness: 0.5 }), W.U)); bat.quad(dr, ...(s > 0 ? [[cx + q - 2, y, zz], [cx + q + 2, y, zz], [cx + q + 2, y + 4.4, zz], [cx + q - 2, y + 4.4, zz]] : [[cx + q + 2, y, zz], [cx + q - 2, y, zz], [cx + q - 2, y + 4.4, zz], [cx + q + 2, y + 4.4, zz]])); for (const e of [-2.4, 2.4]) { bat.rod(mats.plain('#e0b21a', 0.6), [cx + q + e, 0, zz + s * 0.9], [cx + q + e, 1.1, zz + s * 0.9], 0.1); G.circle(cx + q + e, zz + s * 0.9, 0.12, 0, 1.1); } }
        for (let q = 0; q < 5; q++) bat.box(mats.plain('#8f9598', 0.5, 0.5), cx + span(-0.4, 0.4) * w, y + h, z + span(-0.35, 0.35) * d, 2, 1.6, 2, 0);
      }
      if (k && k < 3 || k === 3) for (let q = 0; q < (k === 3 ? 26 : 9); q++) {     // container stacks
        const rows = k === 3 ? 4 : 1, x = cx - a * 0.42 + (q % 7) * 6.9 + (k === 3 ? 3 : 0), z = k === 3 ? cz - a * 0.34 + ((q / 7 | 0) % rows) * a * 0.23 : cz + a * 0.36, n = 1 + ((rnd() * (k === 3 ? 4 : 2.5)) | 0); if (x > cx + a * 0.46) continue; for (let e = 0; e < n; e++) bat.box(contMat(), x, y + e * 2.6, z, 6.06, 2.58, 2.44, 0, 0, 'b', null, rgb(pick(['#a5402d', '#1f5c8a', '#2f6b4a', '#c98a1d', '#6b6f73', '#8a2f3f', '#d9d6cc']))); G.box(x, z, 6.06, 2.44, 0, -1, n * 2.6);
      }
      if (k === 3) {                  // gantry crane
        const m = mats.plain('#d9a01a', 0.5, 0.4), H = 19, w = a * 0.42; for (const s of [-1, 1]) for (const e of [-1, 1]) { bat.rod(m, [cx + s * 5, 0, cz + e * w], [cx + s * 3, H, cz + e * w], 0.45, 0.35, 6); G.circle(cx + s * 5, cz + e * w, 0.6, 0, 8); } for (const s of [-1, 1]) bat.box(m, cx + s * 3, H, cz, 1, 1.6, w * 2 + 14, 0, 0, ''); bat.box(m, cx, H - 2.4, cz + 8, 5, 2.2, 3.5, 0, 0, ''); for (const e of [-1, 1]) bat.rod(mats.plain('#222', 0.6), [cx + e, H - 2, cz + 8], [cx + e, 9, cz + 8], 0.05, 0.05, 4); bat.box(contMat(), cx, 6.4, cz + 8, 6.06, 2.58, 2.44, 0, 0, '', null, rgb('#1f5c8a'));
      }
      if (k === 4) { for (const [u, v, R, h] of [[-0.22, -0.22, 0.2, 13], [0.24, -0.2, 0.18, 10], [-0.2, 0.25, 0.17, 15], [0.24, 0.25, 0.19, 12]]) { const x = cx + u * a, z = cz + v * a, r = R * a; bat.rod(tank, [x, 0, z], [x, h, z], r, r, 28); flatDisc(tank, x, h, z, r, r * 0.12); for (const q of [0.33, 0.66]) bat.rod(rust, [x, h * q, z], [x, h * q + 0.25, z], r + 0.06, r + 0.06, 28); G.circle(x, z, r, -1, h); W.lm.shade(x, z, r * 1.4, 0.6); } for (let q = 0; q < 4; q++) bat.rod(tank, [cx - a * 0.4, 4.5 + q * 0.7, cz + 0.8 * (q - 1.5)], [cx + a * 0.4, 4.5 + q * 0.7, cz + 0.8 * (q - 1.5)], 0.25, 0.25, 8); }
      if (k === 5) { block('brick', 1, cx - a * 0.12, cz, a * 0.62, a * 0.6, 14, y); G.box(cx - a * 0.12, cz, a * 0.62, a * 0.6, 0, -1, 14); parapet(cx - a * 0.12, cz, a * 0.62, a * 0.6, y + 14, '#6b4434', 0.25, 0.8); for (const e of [-1, 1]) { const x = cx + a * 0.33, z = cz + e * a * 0.2; bat.rod(wallC('#9a5f48'), [x, 0, z], [x, 42, z], 2.2, 1.4, 18); for (const q of [36, 39]) bat.rod(mats.plain('#d9d6cc', 0.8), [x, q, z], [x, q + 1.2, z], 1.75, 1.7, 18); G.circle(x, z, 2.2, -1, 40); W.smoke.push([x, 42, z]); } }
      for (let q = 0; q < 3; q++) if (rnd() < 0.5) W.parked.push([cx + span(-0.4, 0.4) * a, y, cz + a * 0.47, rnd() < 0.5 ? 0 : Math.PI]);
    }
  };
  const wallC = h => mats.plain(h, 0.9), contMat = () => mats.get('container', () => tex.patch(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.25, map: tex.canvasTex(256, 128, g => { g.fillStyle = '#e6e6e6'; g.fillRect(0, 0, 256, 128); for (let x = 0; x < 256; x += 12) { g.fillStyle = 'rgba(0,0,0,0.26)'; g.fillRect(x, 6, 5, 116); } g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, 0, 256, 5); g.fillRect(0, 123, 256, 5); g.fillRect(0, 0, 5, 128); g.fillRect(251, 0, 5, 128); for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(90,50,25,0.22)'; g.fillRect(Math.random() * 256, Math.random() * 128, 3, 14); } }) }), W.U));
  const adGlow = i => mats.get('adg' + i, () => { const b = adMat(i), m = b.clone(); m.emissiveIntensity = 0.2; m.userData = { glow: 1.1, base: 0.1 }; return tex.patch(m, W.U); });
  function flatDisc(m, x, y, z, r, up = 0) { for (let k = 0; k < 24; k++) { const a = k / 24 * 6.2832, b = (k + 1) / 24 * 6.2832; bat.quad(m, [x + Math.cos(b) * r, y, z + Math.sin(b) * r], [x + Math.cos(a) * r, y, z + Math.sin(a) * r], [x, y + up, z], [x, y + up, z]); } }
  function shops(x, z, w, d, h, k, on = true, col) {
    if (!on) { bat.box(wallMat('stucco'), x, 0, z, w, h, d, 0, 3, 'bt', null, col); for (const s of [-1, 1]) { bat.quad(doorMat(), ...(s > 0 ? [[x - 0.6, 0.15, z + d / 2 + 0.03], [x + 0.6, 0.15, z + d / 2 + 0.03], [x + 0.6, 2.5, z + d / 2 + 0.03], [x - 0.6, 2.5, z + d / 2 + 0.03]] : [[x + 0.6, 0.15, z - d / 2 - 0.03], [x - 0.6, 0.15, z - d / 2 - 0.03], [x - 0.6, 2.5, z - d / 2 - 0.03], [x + 0.6, 2.5, z - d / 2 - 0.03]])); } return; }
    const m = shopMat(k), o = (rnd() * 4 | 0) / 4, X0 = x - w / 2, X1 = x + w / 2, Z0 = z - d / 2, Z1 = z + d / 2, q = (a, b, l) => bat.quad(m, [a[0], 0, a[1]], [b[0], 0, b[1]], [b[0], h, b[1]], [a[0], h, a[1]], [o, 0, o + Math.max(1, Math.round(l / 4.6)) / 4, 1]);
    q([X0, Z1], [X1, Z1], w); q([X1, Z0], [X0, Z0], w); q([X1, Z1], [X1, Z0], d); q([X0, Z0], [X0, Z1], d);
    if (rnd() < 0.6) { const aw = mats.plain(pick(['#7c1f22', '#12453b', '#1f2f55', '#a45a12']), 0.9, 0, { side: T.DoubleSide }); for (const s of [-1, 1]) for (let e = -w / 2 + 2.3; e < w / 2 - 1; e += 9.2) { const zz = s > 0 ? Z1 : Z0; bat.quad(aw, [x + e - 1.9, h * 0.68, zz + s * 1.3], [x + e + 1.9, h * 0.68, zz + s * 1.3], [x + e + 1.9, h * 0.84, zz], [x + e - 1.9, h * 0.84, zz]); } }
    for (const s of [-1, 1]) for (let e = -w / 2 + 4; e < w / 2; e += 9) W.lm.lamp(x + e, s > 0 ? Z1 + 1.6 : Z0 - 1.6, 5.5, 0.55);
  }
  function parkingLot(cx, cz, w, d) { const m = mats.get('lot', () => tex.patch(new T.MeshStandardMaterial({ map: tex.roadTex('plain', 6, false), normalMap: tex.asphaltNormal(), roughness: 0.9 }), W.U, 'road')), wh = mats.plain('#dcdcd6', 0.75); bat.quad(m, [cx - w / 2, 0.15, cz + d / 2], [cx + w / 2, 0.15, cz + d / 2], [cx + w / 2, 0.15, cz - d / 2], [cx - w / 2, 0.15, cz - d / 2], [0, 0, w / 12, d / 12]); for (const z of [-d * 0.36, -d * 0.02, d * 0.33]) for (let x = -w / 2 + 3; x < w / 2 - 2; x += 2.7) { bat.quad(wh, [cx + x - 0.05, 0.165, cz + z + 2.5], [cx + x + 0.05, 0.165, cz + z + 2.5], [cx + x + 0.05, 0.165, cz + z - 2.5], [cx + x - 0.05, 0.165, cz + z - 2.5]); if (rnd() < 0.45) W.parked.push([cx + x + 1.35, 0.14, cz + z, rnd() < 0.5 ? Math.PI / 2 : -Math.PI / 2]); } }

  function signals(X, Z, nx, nz, hw) {
    const box = mats.plain('#1b1e21', 0.6), st = mats.plain('#565c61', 0.5, 0.6), M = [0, 1].map(p => ['#ff2a1f', '#ffb200', '#22e06a'].map((c, i) => { const m = new T.MeshBasicMaterial({ color: '#111' }); mats.all.set(`sig${p}${i}`, m); m.userData.on = c; return m; }));
    for (let i = 1; i < nx; i++) for (let j = 1; j < nz; j++) for (const [dx, dz, rot, p] of [[1, 1, 0, 0], [-1, -1, Math.PI, 0], [1, -1, Math.PI / 2, 1], [-1, 1, -Math.PI / 2, 1]]) {
      // stands at the near right corner for the traffic that comes towards it
      const x = X(i) + dx * (hw + 0.7), z = Z(j) + dz * (hw + 0.7), c = Math.cos(rot), s = Math.sin(rot), F = (a, y, e) => [x + a * c + e * s, y, z - a * s + e * c]; bat.rod(st, [x, 0, z], [x, 5.8, z], 0.09, 0.07); const l = hw * 0.55; bat.rod(st, [x, 5.7, z], F(-l, 5.8, 0), 0.05); G.circle(x, z, 0.12, 0, 5);
      for (const [a, y] of [[0, 2.6], [-l, 5.1]]) { const o = F(a, y, 0.12); bat.box(box, ...o, 0.36, 1.05, 0.24, rot, 0, ''); for (let k = 0; k < 3; k++) { const q = (u, v) => F(a + u * 0.12, y + 0.86 - k * 0.32 + v * 0.12, 0.25); bat.quad(M[p][k], q(-0.7, -0.7), q(0.7, -0.7), q(0.7, 0.7), q(-0.7, 0.7)); } }
    }
    W.signal = [2, 0];        // 0 red, 1 yellow, 2 green for traffic along z and along x
    let t = 0; W.tick.push(dt => { t = (t + dt) % 24; W.signal = [t < 9.5 ? 2 : t < 12 ? 1 : 0, t < 12 ? 0 : t < 21.5 ? 2 : 1]; for (const p of [0, 1]) M[p].forEach((m, k) => m.color.set(W.signal[p] === k ? m.userData.on : '#141414').multiplyScalar(W.signal[p] === k ? 2.4 : 1)); });
  }

  /* ---------- parking building ---------- */

  function deck() {
    const { w, d, floors, h } = W.map.deck, X = w / 2, Zz = d / 2, base = -1, top = base + floors - 1, con = mats.std('dconc', { map: tex.soil('concrete').map, normalMap: tex.soil('concrete').normal, normalScale: new T.Vector2(0.25, 0.25), roughness: 0.75 }), flr = mats.get('dfloor', () => tex.patch(new T.MeshStandardMaterial({ map: tex.soil('concrete').map, color: '#9b9c9c', roughness: 0.27 }), W.U, 'road')), yel = mats.plain('#e0b21a', 0.6), wh = mats.plain('#e2e2dc', 0.7), lit = mats.lit('#f4f7ff', 2.6);
    // ramps: from floor k to k + 1, on the south side going east for even k, on the north side going west for odd k
    const RL = 27, RW = 6.4, off = Zz - RW / 2 - 0.4, ramp = k => ({ z: (k & 1 ? -1 : 1) * off, dir: k & 1 ? -1 : 1 }), inRamp = (k, x, z, m = 0) => { const r = ramp(k); return k >= base && k < top && Math.abs(z - r.z) < RW / 2 + m && Math.abs(x) < RL / 2 + m; };
    G.flat = (x, z, y, o) => {
      o.road = null; o.mu = 1; o.rough = 0; o.deep = 0; o.nx = o.nz = 0; o.ny = 1; o.type = 'concrete';
      const inside = Math.abs(x) < X && Math.abs(z) < Zz;
      if (!inside) { o.y = 0; o.type = 'asphalt'; return o; }
      let b = base * h;
      for (let k = base; k <= top; k++) {
        const f = k * h;
        if (f <= y + 0.7 && f >= b && !inRamp(k - 1, x, z)) { b = f; o.nx = 0; o.ny = 1; }
        if (inRamp(k, x, z)) { const r = ramp(k), t = (x * r.dir + RL / 2) / RL, e = smooth(0, 1, t) * 0.35 + t * 0.65, f2 = f + e * h; if (f2 <= y + 0.7 && f2 >= b) { b = f2; const g = h / RL * r.dir, l = 1 / Math.hypot(g, 1); o.nx = -g * l; o.ny = l; } }
      }
      o.y = b; return o;
    };
    G.limit = 118;
    const slab = (k, x0, z0, x1, z1) => { if (x1 - x0 < 0.05 || z1 - z0 < 0.05) return; const y = k * h; bat.quad(flr, [x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], [x0 / 3, z0 / 3, x1 / 3, z1 / 3]); if (k > base) bat.quad(con, [x0, y - 0.3, z0], [x1, y - 0.3, z0], [x1, y - 0.3, z1], [x0, y - 0.3, z1], [x0 / 4, z0 / 4, x1 / 4, z1 / 4]); };
    W.bays = [];
    for (let k = base; k <= top; k++) {
      const y = k * h, r = k > base ? ramp(k - 1) : null;
      if (!r) slab(k, -X, -Zz, X, Zz); else { const z0 = r.z - RW / 2, z1 = r.z + RW / 2; slab(k, -X, -Zz, X, z0); slab(k, -X, z1, X, Zz); slab(k, -X, z0, -RL / 2, z1); slab(k, RL / 2, z0, X, z1); for (const [a, b, c2, e] of [[-RL / 2, z0, RL / 2, z0], [-RL / 2, z1, RL / 2, z1]]) { if (Math.abs(b) > Zz - 1) continue; bat.box(con, 0, y, b + (b < r.z ? -0.12 : 0.12), RL, 1, 0.24, 0, 3); G.wall(a, b, c2, e, y - h, y + 1); } const end = r.dir > 0 ? -RL / 2 : RL / 2; bat.box(con, end, y, r.z, 0.24, 1, RW, 0, 3); G.wall(end, z0, end, z1, y - 0.3, y + 1); }
      if (k < top) { const R = ramp(k), n = 10; for (let i = 0; i < n; i++) { const f = t => { const e = smooth(0, 1, t) * 0.35 + t * 0.65; return [(t - 0.5) * RL * R.dir, y + e * h + 0.004]; }, [xa, ya] = f(i / n), [xb, yb] = f((i + 1) / n), z0 = R.z - RW / 2, z1 = R.z + RW / 2, q = [[xa, ya, z1], [xb, yb, z1], [xb, yb, z0], [xa, ya, z0]]; bat.quad(flr, ...(R.dir > 0 ? q : [q[1], q[0], q[3], q[2]]), [0, 0, 1, 2]); for (const z of [z0, z1]) { const s = z === z0 ? 1 : -1; bat.quad(yel, ...(R.dir > 0 === s > 0 ? [[xa, ya, z + s * 0.1], [xb, yb, z + s * 0.1], [xb, yb + 0.35, z + s * 0.02], [xa, ya + 0.35, z + s * 0.02]] : [[xb, yb, z + s * 0.1], [xa, ya, z + s * 0.1], [xa, ya + 0.35, z + s * 0.02], [xb, yb + 0.35, z + s * 0.02]])); } } }
      // outer walls; ground floor has entrances at both short ends
      for (const [ax, az, bx, bz] of [[-X, -Zz, X, -Zz], [X, -Zz, X, Zz], [X, Zz, -X, Zz], [-X, Zz, -X, -Zz]]) { const short = ax === bx, L = Math.hypot(bx - ax, bz - az), hh = k === base ? h : 1.05, rot = short ? Math.PI / 2 : 0; const seg = (u, v) => { const l = (v - u) * L, t = (u + v) / 2, x = lerp(ax, bx, t), z = lerp(az, bz, t); bat.box(con, x, y - 0.3, z, l, hh + 0.3, 0.3, rot, 4, ''); G.wall(lerp(ax, bx, u), lerp(az, bz, u), lerp(ax, bx, v), lerp(az, bz, v), y - 0.2, y + hh); }; if (short && k === 0) { seg(0, 0.4); seg(0.6, 1); } else seg(0, 1); if (k > base && k < top) for (let u = 0; u <= 1.001; u += short ? 0.2 : 0.1) bat.box(con, lerp(ax, bx, u), y, lerp(az, bz, u), 0.5, h - 0.3, 0.5, 0, 3); }
      // bays: two double rows in the middle, columns between them
      for (const zr of [-10.2, 10.2]) for (const s of [-1, 1]) for (let i = 0; i < 40; i++) { const x = -52 + i * 2.65, z = zr + s * 2.6; if (x > 52) break; bat.quad(wh, [x - 1.35, y + 0.008, z + 2.45], [x - 1.27, y + 0.008, z + 2.45], [x - 1.27, y + 0.008, z - 2.45], [x - 1.35, y + 0.008, z - 2.45]); W.bays.push({ x, y, z, k, side: s, zr }); }
      for (const zr of [-10.2, 10.2]) for (let x = -53.3; x <= 54; x += 10.6) { if (k === top) break; bat.box(con, x, y, zr, 0.6, h - 0.3, 0.6, 0, 2); bat.box(yel, x, y, zr, 0.64, 1.1, 0.64, 0, 0, 'bt'); G.box(x, zr, 0.6, 0.6, 0, y, y + h); W.lm.shade(x, zr, 1.4, 0.35); }
      if (k < top) for (const z of [-19, 0, 19]) for (let x = -56; x <= 56; x += 8) if (!inRamp(k, x, z, 1)) bat.box(lit, x, y + h - 0.42, z, 1.5, 0.08, 0.18, 0, 0, '');
      const sg = signMat('lvl' + k, (g, s) => { g.fillStyle = '#ff5a1f'; g.fillRect(0, 0, s, s); g.fillStyle = '#fff'; g.font = `700 190px ${FONT}`; g.textAlign = 'center'; g.fillText(k < 0 ? 'U1' : k === top ? 'P' : k, 128, 196); }); for (const x of [-30, 30]) if (k < top) board(sg, x, y + 1.3, -Zz + 0.18, 1, 1, 0);
      // arrows on the lanes
      for (const [z, dir] of [[0, 1], [19, -1], [-19, -1]]) for (const x of [-40, 0, 40]) { if (inRamp(k, x, z, 3) || r && inRamp(k - 1, x, z, 3)) continue; const p = (a, b) => [x + a * dir, y + 0.01, z + b * dir]; bat.quad(wh, p(-1.2, 0.1), p(0.3, 0.1), p(0.3, -0.1), p(-1.2, -0.1)); bat.quad(wh, p(0.3, 0.45), p(1.2, 0), p(1.2, 0), p(0.3, -0.45)); }
    }
    // outside: forecourt, street, neighbours; ground around the hole for the basement
    const as = mats.get('lot', () => tex.patch(new T.MeshStandardMaterial({ map: tex.roadTex('plain', 6, false), normalMap: tex.asphaltNormal(), roughness: 0.9 }), W.U, 'road')), q = (a, b, c, e) => { for (let x = a; x < c; x += 40) for (let z = b; z < e; z += 40) { const x1 = Math.min(c, x + 40), z1 = Math.min(e, z + 40); bat.quad(as, [x, -0.004, z1], [x1, -0.004, z1], [x1, -0.004, z], [x, -0.004, z], [x / 12, z / 12, x1 / 12, z1 / 12]); } };
    q(-420, -420, 420, -Zz); q(-420, Zz, 420, 420); q(-420, -Zz, -X, Zz); q(X, -Zz, 420, Zz);
    for (const s of [-1, 1]) { for (const e of [-1, 1]) { const x = s * (X + 1.2), z = e * 7; bat.box(yel, x, 0, z, 0.35, 1.1, 0.35); G.circle(x, z, 0.25, 0, 1.1); } board(guide('park', ['CENTRAL PARKING', 'P  Entrance'], '#ff5a1f'), s * (X + 0.2), h + 0.2, 0, 10, 2.4, s * Math.PI / 2); }
    for (let k = -4; k <= 4; k++) for (const s of [-1, 1]) { const f = pick(['office', 'brick', 'glass', 'brick']), H = span(14, 46); shops(k * 27, s * 101, 25, 20, 4.4, (k + 9) % 3); block(f, (k + 9) % 3, k * 27, s * 101, 25, 20, H, 4.4); parapet(k * 27, s * 101, 25, 20, H + 4.4, '#8d8b86'); G.box(k * 27, s * 101, 25, 20, 0, -1, H); if (Math.abs(k) < 3) { block(f, (k + 8) % 3, s * 116, k * 27, 20, 25, H + 6, 0); G.box(s * 116, k * 27, 20, 25, 0, -1, H); } }
    for (let x = -100; x <= 100; x += 25) for (const s of [-1, 1]) lampPost(x, 0, s * 52, s > 0 ? Math.PI : 0, 7.5, false, 20); for (const s of [-1, 1]) for (const z of [-25, 25]) lampPost(s * 88, 0, z, s > 0 ? -Math.PI / 2 : Math.PI / 2, 7.5, false, 20);
    for (let x = -X; x <= X; x += 9) for (let z = -Zz; z <= Zz; z += 9) W.lm.lamp(x, z, 13, 0.42);
    plant(Array.from({ length: 22 }, (_, i) => ({ kind: 'broad', x: -95 + (i % 11) * 19 + 9, y: 0, z: i < 11 ? 44 : -44, h: span(5.5, 8) })));
    // bays that are taken; the rest is free for the parking challenges
    W.bays.forEach((b, i) => { b.taken = ((i * 7919) % 100) < 52 && !inRamp(b.k, b.x, b.z, 3) && !inRamp(b.k - 1, b.x, b.z, 3); if (b.taken) W.parked.push([b.x, b.y, b.z, b.side > 0 !== (i % 5 === 0) ? -Math.PI / 2 : Math.PI / 2]); });
    G.addRoad({ style: 'street', hw: 3.4, closed: true, start: 0.02, route: true, ghost: true, pts: [[-55, 0], [-20, 0], [20, 0], [55, 0], [62, 9], [55, 19], [0, 19], [-55, 19], [-61, 9]] });
  }

  /* ---------- entry ---------- */

  async function build(w, tell, pause) {
    W = w; T = w.T; mats = w.mats; bat = w.bat; G = w.G; rnd = w.rnd; tex = w.tools; w.parked = []; w.smoke = []; w.signal = null;
    tell('Building the surroundings', 0.45); await pause();
    if (w.map.kind === 'land') landscape(tell); else if (w.map.kind === 'city') city(); else deck();
    tell('Parking cars', 0.72); await pause();
    // lit windows and lamps follow the time of day
    let last = -1; const lampC = new T.Color();
    w.tick.push(() => { const n = w.U.uNight.value; if (n === last) return; last = n; for (const m of mats.all.values()) { if (m.userData.glow) m.emissiveIntensity = (m.userData.base || 0) + m.userData.glow * n; if (m.userData.lamp) m.color.copy(lampC.set(m.userData.lamp)).multiplyScalar(0.55 + 3.2 * n); } });
  }

  return { build, ADS };
})();
