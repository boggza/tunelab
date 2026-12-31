/* ============================================================
   CAR 3D: turns any car model into a tunable car
   load()     downloads a GLB (cached, with progress)
   analyse()  finds which way it points, its size, wheels, paint, glass
              and lamps. vehicles3d.js stores the answers, so this only
              runs for cars that are not in that file yet.
   build()    puts the car in one frame (metres, x = forward, y = up,
              z = right, ground at 0), takes the wheels off the body and
              measures the body surface so parts can be fitted to it.
   ============================================================ */

const Car3D = (() => {
  const MODEL_BASE = 'https://huggingface.co/datasets/allenai/objaverse/resolve/d77892b9b88fbd7967754d6f022fe8fe2bec15a9/glbs/';
  const CACHE = 'tunelab-models-v1';
  const LENGTH = { hatchback: 4.15, coupe: 4.5, sedan: 4.75, wagon: 4.75, suv: 4.75, pickup: 5.4, supercar: 4.55, roadster: 4.1 };
  const ONE = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];
  const CELL = 0.02;       // size of one surface-map cell in metres

  let libs = null;
  // three.js is loaded with import() so the pages also work when opened as files
  function lib() {
    libs = libs || Promise.all([
      import('three'), import('three/addons/loaders/GLTFLoader.js'), import('three/addons/controls/OrbitControls.js')
    ]).then(([T, g, o]) => ({ T, GLTFLoader: g.GLTFLoader, OrbitControls: o.OrbitControls }));
    libs.catch(() => { libs = null; });
    return libs;
  }

  /* ---------- download ---------- */

  const modelUrl = v => v.url || `${MODEL_BASE}${v.dir}/${v.uid}.glb`;

  async function load(v, onProgress, signal) {
    const { GLTFLoader } = await lib();
    const url = modelUrl(v);
    let cache = null, res = null;
    try { cache = await caches.open(CACHE); res = await cache.match(url); } catch (e) { /* no cache on file:// */ }
    const cached = !!res;
    if (!res) res = await fetch(url, { signal });
    if (!res.ok) throw new Error('http ' + res.status);
    const total = v.size || Number(res.headers.get('content-length')) || 0;
    const chunks = [];
    let got = 0;
    const reader = res.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      got += value.length;
      if (total && onProgress) onProgress(Math.min(1, got / total));
    }
    const buf = await new Blob(chunks).arrayBuffer();
    if (cache && !cached) cache.put(url, new Response(buf)).catch(() => { /* storage full: just download again next time */ });
    const gltf = await new GLTFLoader().register(() => ({ name: 'KHR_materials_pbrSpecularGlossiness' })).parseAsync(buf, '');   // see specGloss
    await Promise.all([...gltf.parser.associations.keys()].filter(o => o.isMaterial).map(m => specGloss(gltf, m)));
    return gltf;
  }

  /* ---------- one flat mesh per material ---------- */

  // KHR_materials_pbrSpecularGlossiness is no longer read by three.js; its diffuse color and texture are all we need
  async function specGloss(gltf, mat) {
    const a = gltf.parser && gltf.parser.associations.get(mat);
    const def = a && a.materials !== undefined && gltf.parser.json.materials[a.materials];
    const sg = def && def.extensions && def.extensions.KHR_materials_pbrSpecularGlossiness;
    if (sg) {
      if (sg.diffuseFactor) mat.color.fromArray(sg.diffuseFactor);
      mat.metalness = 0;
      mat.roughness = 1 - (sg.glossinessFactor ?? 1);
      if (sg.diffuseTexture) {
        mat.map = await gltf.parser.getDependency('texture', sg.diffuseTexture.index);
        mat.map.colorSpace = 'srgb';
        mat.needsUpdate = true;
      }
    }
  }

  function flatten(gltf, T) {
    const root = gltf.scene;
    root.updateMatrixWorld(true);
    const groups = new Map(), v = new T.Vector3(), nm = new T.Matrix3();
    let meshId = 0;
    root.traverse(o => {
      if (!o.isMesh || !o.geometry.attributes.position) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      const mat = mats[0];
      let g = groups.get(mat);
      if (!g) groups.set(mat, g = { mat, name: mat.name || '', parts: [], nv: 0, ni: 0 });
      const geo = o.geometry;
      if (!geo.attributes.normal) geo.computeVertexNormals();
      const nv = geo.attributes.position.count, ni = geo.index ? geo.index.count : nv;
      const names = [];
      for (let p = o; p && p !== root; p = p.parent) if (p.name) names.push(p.name);
      g.parts.push({ o, geo, nv, ni, mesh: meshId++, names: names.slice(0, 3).join('/') });
      g.nv += nv;
      g.ni += ni;
    });

    const out = [];
    for (const g of groups.values()) {
      const pos = new Float32Array(g.nv * 3), nor = new Float32Array(g.nv * 3), uv = new Float32Array(g.nv * 2), idx = new Uint32Array(g.ni);
      const hasColor = g.parts.some(p => p.geo.attributes.color);
      const col = hasColor ? new Float32Array(g.nv * 3).fill(1) : null;
      const meshes = [];
      let V = 0, I = 0;
      for (const p of g.parts) {
        const a = p.geo.attributes;
        nm.getNormalMatrix(p.o.matrixWorld);
        for (let i = 0; i < p.nv; i++) {
          v.fromBufferAttribute(a.position, i);
          if (p.o.isSkinnedMesh) p.o.applyBoneTransform(i, v);
          v.applyMatrix4(p.o.matrixWorld);
          pos[(V + i) * 3] = v.x; pos[(V + i) * 3 + 1] = v.y; pos[(V + i) * 3 + 2] = v.z;
          v.fromBufferAttribute(a.normal, i).applyMatrix3(nm).normalize();
          nor[(V + i) * 3] = v.x; nor[(V + i) * 3 + 1] = v.y; nor[(V + i) * 3 + 2] = v.z;
          if (a.uv) { uv[(V + i) * 2] = a.uv.getX(i); uv[(V + i) * 2 + 1] = a.uv.getY(i); }
          if (a.color) { col[(V + i) * 3] = a.color.getX(i); col[(V + i) * 3 + 1] = a.color.getY(i); col[(V + i) * 3 + 2] = a.color.getZ(i); }
        }
        // mirrored parts have inside-out triangles
        const flip = p.o.matrixWorld.determinant() < 0;
        for (let i = 0; i < p.ni; i += 3) {
          const ix = p.geo.index;
          const x = ix ? ix.getX(i) : i, y = ix ? ix.getX(i + 1) : i + 1, z = ix ? ix.getX(i + 2) : i + 2;
          idx[I + i] = V + x; idx[I + i + 1] = V + (flip ? z : y); idx[I + i + 2] = V + (flip ? y : z);
        }
        meshes.push({ mesh: p.mesh, names: p.names, i0: I, i1: I + p.ni });
        V += p.nv;
        I += p.ni;
        p.geo.dispose();
      }
      // two-sided surfaces are lit from the side their triangles face: make that agree with the normals, or panels turn black
      if (g.mat.side === T.DoubleSide) for (let i = 0; i < idx.length; i += 3) {
        const a = idx[i] * 3, b = idx[i + 1] * 3, d = idx[i + 2] * 3;
        const u = [0, 1, 2].map(k => pos[b + k] - pos[a + k]), w = [0, 1, 2].map(k => pos[d + k] - pos[a + k]);
        const q = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
        if (q.reduce((t, n, k) => t + n * (nor[a + k] + nor[b + k] + nor[d + k]), 0) < 0) { const e = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = e; }
      }
      out.push({ mat: g.mat, name: g.name, pos, nor, uv, col, idx, meshes });
    }
    return out;
  }

  // m: 3x3 rows + offset, applied in place
  function transform(mats, m) {
    const apply = (a, n) => {
      for (let i = 0; i < a.length; i += 3) {
        const x = a[i], y = a[i + 1], z = a[i + 2];
        a[i] = m[0] * x + m[1] * y + m[2] * z + (n ? 0 : m[9]);
        a[i + 1] = m[3] * x + m[4] * y + m[5] * z + (n ? 0 : m[10]);
        a[i + 2] = m[6] * x + m[7] * y + m[8] * z + (n ? 0 : m[11]);
      }
    };
    const s = Math.cbrt(m[0] * (m[4] * m[8] - m[5] * m[7]) - m[1] * (m[3] * m[8] - m[5] * m[6]) + m[2] * (m[3] * m[7] - m[4] * m[6])) || 1;
    for (const g of mats) {
      apply(g.pos);
      apply(g.nor, true);
      if (s !== 1) for (let i = 0; i < g.nor.length; i++) g.nor[i] /= s;
    }
  }

  const mul = (a, b) => { // a after b
    const r = [];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) r.push(a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j]);
    for (let i = 0; i < 3; i++) r.push(a[i * 3] * b[9] + a[i * 3 + 1] * b[10] + a[i * 3 + 2] * b[11] + a[9 + i]);
    return r;
  };

  /* ---------- connected pieces (used to find the wheels) ---------- */

  function components(mats) {
    const comps = [];
    mats.forEach((g, gi) => {
      for (const part of g.meshes) {
        const parent = new Map(), tris = [];
        const key = new Map();
        const id = i => {
          const k = Math.round(g.pos[i * 3] * 2e3) * 73856093 ^ Math.round(g.pos[i * 3 + 1] * 2e3) * 19349663 ^ Math.round(g.pos[i * 3 + 2] * 2e3) * 83492791;
          let r = key.get(k);
          if (r === undefined) { r = key.size; key.set(k, r); parent.set(r, r); }
          return r;
        };
        const find = a => { while (parent.get(a) !== a) { parent.set(a, parent.get(parent.get(a))); a = parent.get(a); } return a; };
        const local = new Map(), lid = i => { let r = local.get(i); if (r === undefined) local.set(i, r = id(i)); return r; };
        for (let i = part.i0; i < part.i1; i += 3) {
          const a = lid(g.idx[i]), b = lid(g.idx[i + 1]), c = lid(g.idx[i + 2]);
          tris.push(a);
          const ra = find(a), rb = find(b); if (ra !== rb) parent.set(ra, rb);
          const rc = find(c), rd = find(b); if (rc !== rd) parent.set(rc, rd);
        }
        const by = new Map();
        for (let t = 0; t < tris.length; t++) {
          const r = find(tris[t]);
          let c = by.get(r);
          if (!c) by.set(r, c = newBox({ gi, mesh: part.mesh, n: 0 }));
          c.n++;
          for (let k = 0; k < 3; k++) grow(c, g.pos, g.idx[part.i0 + t * 3 + k]);
        }
        comps.push(...by.values());
      }
    });
    return comps;
  }

  const newBox = o => Object.assign(o, { x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9, z0: 1e9, z1: -1e9 });
  function grow(b, p, i) {
    const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2];
    if (x < b.x0) b.x0 = x; if (x > b.x1) b.x1 = x;
    if (y < b.y0) b.y0 = y; if (y > b.y1) b.y1 = y;
    if (z < b.z0) b.z0 = z; if (z > b.z1) b.z1 = z;
  }
  function union(list) {
    const b = newBox({});
    for (const c of list) {
      b.x0 = Math.min(b.x0, c.x0); b.x1 = Math.max(b.x1, c.x1);
      b.y0 = Math.min(b.y0, c.y0); b.y1 = Math.max(b.y1, c.y1);
      b.z0 = Math.min(b.z0, c.z0); b.z1 = Math.max(b.z1, c.z1);
    }
    return b;
  }

  // floors, walls and sky domes that came along with the car
  function dropScenery(comps) {
    let keep = comps.slice();
    for (let pass = 0; pass < 12; pass++) {
      const b = union(keep), dx = b.x1 - b.x0, dy = b.y1 - b.y0, dz = b.z1 - b.z0, foot = dx * dz;
      const bad = keep.filter(c => {
        const cx = c.x1 - c.x0, cy = c.y1 - c.y0, cz = c.z1 - c.z0;
        const flat = Math.min(cx, cy, cz) < 0.02 * Math.max(cx, cy, cz);
        return flat && c.n < 5000 && (cx * cz > 0.6 * foot && cy < 0.03 * Math.max(dx, dz) && c.y0 < b.y0 + 0.15 * dy
          || cx * cy > 0.6 * dx * dy && cz < 0.02 * dz || cz * cy > 0.6 * dz * dy && cx < 0.02 * dx);
      });
      if (!bad.length) break;
      const rest = keep.filter(c => !bad.includes(c));
      if (!rest.length) break;
      const r = union(rest);
      // a flat piece the size of the car itself can be its own floor pan; only drop what sticks out
      if ((r.x1 - r.x0) * (r.z1 - r.z0) > 0.97 * foot && r.y0 <= b.y0 + 0.01 * dy) break;
      keep = rest;
    }
    return keep;
  }

  /* ---------- work out a model nobody has measured yet ---------- */

  function yawOf(mats) {
    // the turn that gives the smallest footprint
    const pts = [];
    for (const g of mats) { const st = Math.max(1, Math.floor(g.pos.length / 3 / 4000)); for (let i = 0; i < g.pos.length / 3; i += st) if (!g.skip) pts.push(g.pos[i * 3], g.pos[i * 3 + 2]); }
    const area = a => {
      const c = Math.cos(a), s = Math.sin(a), u = [], w = [];
      for (let i = 0; i < pts.length; i += 2) { u.push(pts[i] * c - pts[i + 1] * s); w.push(pts[i] * s + pts[i + 1] * c); }
      u.sort((p, q) => p - q); w.sort((p, q) => p - q);
      const k = Math.floor(u.length * 0.005);
      return (u[u.length - 1 - k] - u[k]) * (w[w.length - 1 - k] - w[k]);
    };
    let best = 0, ba = area(0) * 0.94;
    for (let d = -45; d < 45; d += 3) { const v = area(d * Math.PI / 180); if (v < ba) { ba = v; best = d; } }
    if (best) for (let d = best - 2.5; d <= best + 2.5; d += 0.5) { const v = area(d * Math.PI / 180); if (v < ba) { ba = v; best = d; } }
    return best * Math.PI / 180;
  }

  function findWheels(comps, L) {
    // whole meshes count too: some wheels are many loose pieces
    const meshes = new Map();
    for (const c of comps) { if (!meshes.has(c.mesh)) meshes.set(c.mesh, []); meshes.get(c.mesh).push(c); }
    const cand = comps.concat([...meshes.values()].filter(l => l.length > 1).map(l => Object.assign(union(l), { n: l.reduce((a, c) => a + c.n, 0) })));
    const ground = union(comps).y0, all = union(comps), midZ = (all.z0 + all.z1) / 2;
    const round = cand.filter(c => {
      const w = c.x1 - c.x0, h = c.y1 - c.y0, d = c.z1 - c.z0;
      return c.n >= 12 && Math.abs(w - h) < 0.13 * h && h > 0.105 * L && h < 0.26 * L && d < 0.14 * L && c.y0 < ground + 0.06 * L && d > 0.012 * L;
    }).map(c => ({ ...c, cx: (c.x0 + c.x1) / 2, cy: (c.y0 + c.y1) / 2, cz: (c.z0 + c.z1) / 2, r: (c.y1 - c.y0) / 2 }))
      .filter(c => Math.abs(c.cz - midZ) > 0.08 * L);
    const midX = (all.x0 + all.x1) / 2, pick = (front, right) => {
      const l = round.filter(c => (c.cx > midX) === front && (c.cz > midZ) === right && Math.abs(c.cx - midX) > 0.16 * L);
      if (!l.length) return null;
      const big = l.reduce((a, c) => c.r > a.r ? c : a);
      const same = l.filter(c => Math.hypot(c.cx - big.cx, c.cy - big.cy) < 0.25 * big.r);
      return { x: big.cx, y: big.cy, r: big.r, z0: Math.min(...same.map(c => c.z0)), z1: Math.max(...same.map(c => c.z1)), low: big.y0 };
    };
    const w = { fr: pick(true, true), fl: pick(true, false), rr: pick(false, true), rl: pick(false, false) };
    // cars are symmetrical, so one good side is enough
    const mirror = m => m && { ...m, z0: 2 * midZ - m.z1, z1: 2 * midZ - m.z0 };
    w.fr = w.fr || mirror(w.fl); w.fl = w.fl || mirror(w.fr);
    w.rr = w.rr || mirror(w.rl); w.rl = w.rl || mirror(w.rr);
    return w.fr && w.rr ? w : null;
  }

  // wheels that are melted into the body: read them from where the tyres touch the ground
  function contactWheels(mats, b) {
    const L = b.x1 - b.x0, W = b.z1 - b.z0, mz = (b.z0 + b.z1) / 2, mx = (b.x0 + b.x1) / 2, low = [[], []];
    const p = [0, 0, 0];
    for (const g of mats) if (!g.skip) for (let i = 0; i < g.idx.length; i += 3) {
      const q = [0, 1, 2].map(k => g.idx[i + k] * 3);
      if (Math.min(...q.map(a => g.pos[a + 1])) > b.y0 + 0.035 * L) continue;
      for (let k = 0; k < 6; k++) { // corners and edge middles
        for (let c = 0; c < 3; c++) p[c] = k < 3 ? g.pos[q[k] + c] : (g.pos[q[k - 3] + c] + g.pos[q[(k - 2) % 3] + c]) / 2;
        const h = (p[1] - b.y0) / L;
        if (h < 0.035 && Math.abs(p[2] - mz) > 0.22 * W && Math.abs(p[0] - mx) > 0.16 * L) low[p[0] > mx ? 0 : 1].push([p[0], h, Math.abs(p[2] - mz)]);
      }
    }
    const mid = l => l.sort((x, y) => x - y)[l.length >> 1];
    const ends = a => a.reduce((e, v) => [Math.min(e[0], v), Math.max(e[1], v)], [1e9, -1e9]);
    const one = l => {
      const foot = l.filter(q => q[1] < 0.004);
      if (foot.length < 3) return null;
      const fx = ends(foot.map(q => q[0])), x = (fx[0] + fx[1]) / 2, rs = [];
      if (foot.some(q => Math.abs(q[0] - x) > 0.05 * L)) return null;
      for (let h = 0.006; h < 0.032; h += 0.004) {
        const c = l.filter(q => Math.abs(q[1] - h) < 0.002 && Math.abs(q[0] - x) < 0.075 * L).map(q => Math.abs(q[0] - x) / L);
        if (c.length > 1) { const w = ends(c)[1]; rs.push((w * w + h * h) / (2 * h)); }
      }
      if (rs.length < 2) return null;
      const r = Math.min(0.088, Math.max(0.062, mid(rs))) * L, near = ends(l.filter(q => Math.abs(q[0] - x) < 0.04 * L).map(q => q[2]));
      return { x, y: b.y0 + r, r, z0: Math.max(near[0], W / 2 - 0.09 * L), z1: Math.min(near[1] + 0.004 * L, W / 2), low: b.y0 };
    };
    const f = one(low[0]), r = one(low[1]);
    if (!f || !r) return null;
    const side = (w, s) => ({ ...w, z0: s > 0 ? mz + w.z0 : mz - w.z1, z1: s > 0 ? mz + w.z1 : mz - w.z0 });
    return { fr: side(f, 1), fl: side(f, -1), rr: side(r, 1), rl: side(r, -1) };
  }

  // some models come without wheels: read their place from the wheel arches
  function archWheels(mats, b) {
    const L = b.x1 - b.x0, W = b.z1 - b.z0, mz = (b.z0 + b.z1) / 2, N = 160, low = new Array(N).fill(1e9), at = u => b.x0 + (u + 0.5) / N * L;
    for (const g of mats) if (!g.skip) for (let i = 0; i < g.idx.length; i += 3) {
      const q = [0, 1, 2].map(k => g.idx[i + k] * 3), p = g.pos;
      if (q.some(a => Math.abs(p[a + 2] - mz) < 0.38 * W)) continue;
      for (let k = 0; k < 3; k++) {
        let a = q[k], c = q[(k + 1) % 3]; if (p[a] > p[c]) [a, c] = [c, a];
        for (let u = Math.max(0, Math.floor((p[a] - b.x0) / L * N)); u < N && at(u) - L / N <= p[c]; u++) {
          const t = Math.min(1, Math.max(0, (at(u) - p[a]) / (p[c] - p[a] || 1)));
          low[u] = Math.min(low[u], p[a + 1] + (p[c + 1] - p[a + 1]) * t);
        }
      }
    }
    const sill = low.slice(N * 0.36 | 0, N * 0.64 | 0).sort((x, y) => x - y)[N * 0.2 | 0];   // three quarters up, so a stray wheel does not count
    const arch = (u0, u1) => { // brakes and hubs may hang in the opening, so high stretches close together are one arch
      const runs = [];
      for (let u = u0; u < u1; u++) {
        let e = u, top = -1e9;
        while (e < u1 && low[e] > sill + 0.055 * L && low[e] < 1e8) top = Math.max(top, low[e++]);
        if (top > sill + 0.08 * L) { const p = runs[runs.length - 1]; if (p && u - p.e < 0.12 * N) { p.e = e; p.top = Math.max(p.top, top); } else runs.push({ u, e, top }); }
        u = Math.max(u, e);
      }
      const best = runs.reduce((a, q) => !a || q.e - q.u > a.e - a.u ? q : a, null);
      return best && best.e - best.u > 0.07 * N ? { x: (at(best.u) + at(best.e)) / 2 - L / N / 2, w: (best.e - best.u) / N * L, top: best.top } : null;
    };
    const r = arch(N * 0.06 | 0, N * 0.42 | 0), f = arch(N * 0.58 | 0, N * 0.94 | 0);
    if (!r || !f) return null;
    const rad = Math.min(0.077, Math.max(0.067, (r.w + f.w) / 4 / L * 0.93)) * L, low0 = Math.min(r.top, f.top) - 0.01 * L - 2 * rad;
    const one = (a, s) => ({ x: a.x, y: low0 + rad, r: rad, low: low0, z0: s > 0 ? mz + W * 0.485 - 0.05 * L : mz - W * 0.485, z1: s > 0 ? mz + W * 0.485 : mz - W * 0.485 + 0.05 * L });
    return { fr: one(f, 1), fl: one(f, -1), rr: one(r, 1), rl: one(r, -1), none: true, sill };
  }

  function analyse(mats, car, fix = {}) {
    const total = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];
    let M = total;
    const step = m => { transform(mats, m); M = mul(m, M); };
    // bring everything to roughly car size first so the tolerances make sense
    let comps = components(mats), keep = dropScenery(comps), b = union(keep);
    const size = () => [b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0];
    let s = 4.5 / Math.max(...size());
    step([s, 0, 0, 0, s, 0, 0, 0, s, 0, 0, 0]);
    comps = components(mats); keep = dropScenery(comps); b = union(keep);

    // lying on its side or nose? the width is the direction the car mirrors in, the height the smallest of the rest
    const d = size();
    if (d[1] === Math.max(...d)) { step([0, 1, 0, -1, 0, 0, 0, 0, 1, 0, 0, 0]); comps = components(mats); keep = dropScenery(comps); b = union(keep); }

    const skipMesh = new Set(comps.filter(c => !keep.includes(c)).map(c => c.gi + ':' + c.mesh));
    for (const g of mats) g.skip = g.meshes.every(m => skipMesh.has(mats.indexOf(g) + ':' + m.mesh));
    const yaw = yawOf(mats);
    if (yaw) step([Math.cos(yaw), 0, -Math.sin(yaw), 0, 1, 0, Math.sin(yaw), 0, Math.cos(yaw), 0, 0, 0]);
    comps = components(mats); keep = dropScenery(comps); b = union(keep);
    if (b.z1 - b.z0 > b.x1 - b.x0) { step([0, 0, 1, 0, 1, 0, -1, 0, 0, 0, 0, 0]); comps = components(mats); keep = dropScenery(comps); b = union(keep); }

    let wheels = findWheels(keep, b.x1 - b.x0) || contactWheels(mats, b) || archWheels(mats, b);
    const none = wheels && wheels.none;
    if (none) { // a spare set lying around under the car
      const L = b.x1 - b.x0;
      mats.forEach((g, i) => g.meshes.forEach(m => {
        const q = newBox({}); for (let k = m.i0; k < m.i1; k++) grow(q, g.pos, g.idx[k]);
        const cx = (q.x0 + q.x1) / 2;
        if (q.y0 < wheels.sill - 0.03 * L && q.x1 - q.x0 < 0.2 * L && cx > wheels.rr.x + 0.1 * L && cx < wheels.fr.x - 0.1 * L) skipMesh.add(i + ':' + m.mesh);
      }));
      b = union(keep.filter(c => !skipMesh.has(c.gi + ':' + c.mesh)));
    }
    const fixed = !wheels;
    if (!wheels) { // still usable as a body: guess, and the review decides
      const L = b.x1 - b.x0, r = 0.072 * L, z = (b.z1 - b.z0) / 2, cz = (b.z0 + b.z1) / 2;
      const at = (x, sgn) => ({ x: b.x0 + x * L, y: b.y0 + r, r, z0: sgn > 0 ? cz + z - 0.27 : cz - z + 0.03, z1: sgn > 0 ? cz + z - 0.03 : cz - z + 0.27, low: b.y0 });
      wheels = { fr: at(0.8, 1), fl: at(0.8, -1), rr: at(0.2, 1), rl: at(0.2, -1) };
    }

    for (const s of ['r', 'l']) { // one wheel measured too small: trust the other axle
      const f = wheels['f' + s], r = wheels['r' + s], big = Math.max(f.r, r.r);
      for (const w of [f, r]) if (w.r < 0.82 * big) { w.r = big; w.y = w.low + big; w.z0 = Math.min(w.z0, w.z1 - 0.045 * (b.x1 - b.x0)); }
    }

    // which end is the front: names first, then the shape of the cabin
    let vote = 0;
    const at = (re, w) => { for (const g of mats) for (const m of g.meshes) if (re.test(m.names + ' ' + g.name)) {
      let x = 0, n = 0; for (let i = m.i0; i < m.i1; i += 31) { x += g.pos[g.idx[i] * 3]; n++; }
      const c = (x / n - (b.x0 + b.x1) / 2) / (b.x1 - b.x0); if (Math.abs(c) > 0.15) vote += Math.sign(c) * w; } };
    at(/head.?l(ight|amp)|front.?(bump|light|lip|splitter|glass|window|grill)|bonnet|hood|grill|radiator|windshield|windscreen|kaput|capo\b/i, 1);
    at(/tail.?l(ight|amp)|rear.?(bump|light|glass|window|diffuser|wing)|trunk|exhaust|spoiler|diffuser|brake.?light|muffler|boot|bagajnik/i, -1);
    const votes = vote;
    const cab = cabinCentre(mats, b);
    const wb = (wheels.fr.x + wheels.rr.x) / 2;
    if (!vote) vote = (car && ['supercar', 'pickup'].includes(car.body) ? 1 : -1) * (cab - wb);
    if (fix.flip) vote = -vote;
    if (vote < 0) {
      step([-1, 0, 0, 0, 1, 0, 0, 0, -1, 0, 0, 0]);
      const f = w => ({ ...w, x: -w.x, z0: -w.z1, z1: -w.z0 });
      wheels = { fr: f(wheels.rl), fl: f(wheels.rr), rr: f(wheels.fl), rl: f(wheels.fr) };
      b = Object.assign({}, b, { x0: -b.x1, x1: -b.x0, z0: -b.z1, z1: -b.z0 });
    }

    // real size, wheels on the ground, middle of the wheelbase at 0
    const L = b.x1 - b.x0;
    s = LENGTH[car && car.body] || 4.5;
    s = (car && car.len ? car.len : s) / L;
    const cz = (wheels.fr.z1 + wheels.fl.z0 + wheels.rr.z1 + wheels.rl.z0) / 4;
    const off = [-(wheels.fr.x + wheels.rr.x) / 2 * s, -Math.min(wheels.fr.low, wheels.rr.low) * s, -cz * s];
    step([s, 0, 0, 0, s, 0, 0, 0, s, ...off]);
    const W = (p, q) => ({ x: r3((p.x + q.x) / 2 * s + off[0]), r: r3((p.r + q.r) / 2 * s), y: r3((p.y + q.y) / 2 * s + off[1]),
      z0: r3(((p.z0 - q.z1) / 2) * s), z1: r3(((p.z1 - q.z0) / 2) * s) });
    const box = { x0: r3(b.x0 * s + off[0]), x1: r3(b.x1 * s + off[0]), h: r3(b.y1 * s + off[1]), w: r3((b.z1 - b.z0) / 2 * s) };
    const drop = [];
    mats.forEach((g, i) => g.meshes.forEach((m, j) => { if (skipMesh.has(i + ':' + m.mesh)) drop.push(i + ':' + j); }));
    const spec = { m: M.map(x => +x.toPrecision(6)), f: W(wheels.fr, wheels.fl), r: W(wheels.rr, wheels.rl), box, drop, fixed, votes };
    if (none) spec.nw = 1;
    return spec;
  }

  const r3 = v => Math.round(v * 1000) / 1000;

  // where the tall part of the car sits
  function cabinCentre(mats, b) {
    const lim = b.y0 + (b.y1 - b.y0) * 0.85;
    let s = 0, n = 0;
    for (const g of mats) for (let i = 0; i < g.pos.length; i += 9) {
      const x = g.pos[i], y = g.pos[i + 1];
      if (y > lim && y <= b.y1 && x > b.x0 && x < b.x1) { s += x; n++; }
    }
    return n ? s / n : 0;
  }

  /* ---------- surface maps: how far out the body is, seen from each side ---------- */

  // each map: Float32Array of depths plus the material seen there (-1 = nothing)
  function measure(mats, spec, useTri) {
    const { box } = spec;
    const X0 = box.x0 - 0.1, NX = Math.ceil((box.x1 - box.x0 + 0.2) / CELL), W = box.w + 0.1, NZ = Math.ceil(2 * W / CELL), NY = Math.ceil((box.h + 0.1) / CELL);
    const map = (nu, nv) => ({ d: new Float32Array(nu * nv).fill(-1e9), m: new Int16Array(nu * nv).fill(-1), nu, nv });
    const maps = { side: map(NX, NY), left: map(NX, NY), front: map(NZ, NY), rear: map(NZ, NY), top: map(NX, NZ), under: map(NX, NZ) };
    const put = (mp, id, au, av, ad, bu, bv, bd, cu, cv, cd) => {
      const u0 = Math.max(0, Math.floor(Math.min(au, bu, cu))), u1 = Math.min(mp.nu - 1, Math.floor(Math.max(au, bu, cu)));
      const v0 = Math.max(0, Math.floor(Math.min(av, bv, cv))), v1 = Math.min(mp.nv - 1, Math.floor(Math.max(av, bv, cv)));
      if (u1 < u0 || v1 < v0) return;
      const den = (bv - cv) * (au - cu) + (cu - bu) * (av - cv);
      const small = u1 - u0 < 2 && v1 - v0 < 2;
      if (!small && Math.abs(den) < 1e-9) return;
      for (let v = v0; v <= v1; v++) for (let u = u0; u <= u1; u++) {
        let d;
        if (small) d = (ad + bd + cd) / 3;
        else {
          const l1 = ((bv - cv) * (u + 0.5 - cu) + (cu - bu) * (v + 0.5 - cv)) / den, l2 = ((cv - av) * (u + 0.5 - cu) + (au - cu) * (v + 0.5 - cv)) / den, l3 = 1 - l1 - l2;
          if (l1 < -0.01 || l2 < -0.01 || l3 < -0.01) continue;
          d = l1 * ad + l2 * bd + l3 * cd;
        }
        const k = v * mp.nu + u;
        if (d > mp.d[k]) { mp.d[k] = d; mp.m[k] = id; }
      }
    };
    mats.forEach((g, id) => {
      const p = g.pos, ix = g.idx;
      for (let i = 0; i < ix.length; i += 3) {
        if (!useTri(id, i)) continue;
        const a = ix[i] * 3, b = ix[i + 1] * 3, c = ix[i + 2] * 3;
        const ax = (p[a] - X0) / CELL, bx = (p[b] - X0) / CELL, cx = (p[c] - X0) / CELL;
        const ay = p[a + 1] / CELL, by = p[b + 1] / CELL, cy = p[c + 1] / CELL;
        const az = (p[a + 2] + W) / CELL, bz = (p[b + 2] + W) / CELL, cz = (p[c + 2] + W) / CELL;
        const zc = p[a + 2] + p[b + 2] + p[c + 2];
        if (zc >= 0) put(maps.side, id, ax, ay, p[a + 2], bx, by, p[b + 2], cx, cy, p[c + 2]);
        else put(maps.left, id, ax, ay, -p[a + 2], bx, by, -p[b + 2], cx, cy, -p[c + 2]);
        const xc = p[a] + p[b] + p[c];
        if (xc >= 0) put(maps.front, id, az, ay, p[a], bz, by, p[b], cz, cy, p[c]);
        else put(maps.rear, id, az, ay, -p[a], bz, by, -p[b], cz, cy, -p[c]);
        put(maps.top, id, ax, az, p[a + 1], bx, bz, p[b + 1], cx, cz, p[c + 1]);
        put(maps.under, id, ax, az, -p[a + 1], bx, bz, -p[b + 1], cx, cz, -p[c + 1]);
      }
    });
    const at = (mp, u, v) => (u < 0 || v < 0 || u >= mp.nu || v >= mp.nv) ? -1e9 : mp.d[v * mp.nu + u];
    const cx = x => Math.floor((x - X0) / CELL), cy = y => Math.floor(y / CELL), cz = z => Math.floor((z + W) / CELL);
    const none = -1e8;
    const clean = v => v > none ? v : null;
    return {
      maps, X0, W, cx, cy, cz, NX, NY, NZ,
      // outermost half-width at (x, y); null where there is no body
      side: (x, y) => clean(Math.max(at(maps.side, cx(x), cy(y)), at(maps.left, cx(x), cy(y)))),
      front: (z, y) => clean(Math.max(at(maps.front, cz(z), cy(y)), at(maps.front, cz(-z), cy(y)))),
      rear: (z, y) => { const v = Math.max(at(maps.rear, cz(z), cy(y)), at(maps.rear, cz(-z), cy(y))); return v > none ? -v : null; },
      top: (x, z) => clean(Math.max(at(maps.top, cx(x), cz(z)), at(maps.top, cx(x), cz(-z)))),
      under: (x, z) => { const v = Math.max(at(maps.under, cx(x), cz(z)), at(maps.under, cx(x), cz(-z))); return v > none ? -v : null; }
    };
  }

  /* ---------- which materials are paint, glass and lamps ---------- */

  const RE = {
    glass: /glass|vetr|vitre|steklo|window|windo|windshield|windscreen|vidr|verre|cristal|стекл|szyb|scheibe|tint/i,
    lamp: /light|lamp|faro|headl|phare|optic|blinker|indicator|signal|lens|фар/i,
    tail: /(?<!de)tail|rear.?l|brake.?l|back.?l|stop|red.?(glass|light|plastic|lamp)|lightred|red_l/i,
    notPaint: /tire|tyre|rubber|wheel|rim\b|rims|chrome|leather|interior|seat|plastic|carbon|grill|under|chassis|engine|dark|carpet|plate/i,
    paint: /paint|body|carros|lack|carbody|coat|exterior|кузов|primary|main.?col/i
  };

  function lum(c) { return 0.3 * c.r + 0.59 * c.g + 0.11 * c.b; }

  // a stock wing stands clear of the boot lid: returns [x, y], everything behind and above it goes when another spoiler is fitted
  function stockWing(mats, spec, bins) {
    const { box, r } = spec, x0 = box.x0, N = Math.ceil((r.x + 0.35 - x0) / CELL), Z = [0.25, 0.4, 0.55].flatMap(k => [k * box.w, -k * box.w]);
    const hits = Z.map(() => range2(N));
    mats.forEach((g, gi) => {
      const p = g.pos, ix = g.idx;
      for (let i = 0; i < ix.length; i += 3) {
        if (bins[gi][i / 3]) continue;
        const a = ix[i] * 3, b = ix[i + 1] * 3, c = ix[i + 2] * 3;
        if (Math.min(p[a], p[b], p[c]) > r.x + 0.35) continue;
        const den = (p[b + 2] - p[c + 2]) * (p[a] - p[c]) + (p[c] - p[b]) * (p[a + 2] - p[c + 2]);
        if (Math.abs(den) < 1e-9) continue;
        Z.forEach((z, zi) => {
          if (z < Math.min(p[a + 2], p[b + 2], p[c + 2]) || z > Math.max(p[a + 2], p[b + 2], p[c + 2])) return;
          for (let u = Math.max(0, Math.floor((Math.min(p[a], p[b], p[c]) - x0) / CELL)); u < N; u++) {
            const x = x0 + (u + 0.5) * CELL;
            if (x > Math.max(p[a], p[b], p[c])) break;
            const l1 = ((p[b + 2] - p[c + 2]) * (x - p[c]) + (p[c] - p[b]) * (z - p[c + 2])) / den, l2 = ((p[c + 2] - p[a + 2]) * (x - p[c]) + (p[a] - p[c]) * (z - p[c + 2])) / den;
            if (l1 >= 0 && l2 >= 0 && l1 + l2 <= 1) hits[zi][u].push(l1 * p[a + 1] + l2 * p[b + 1] + (1 - l1 - l2) * p[c + 1]);
          }
        });
      }
    });
    const found = [];
    for (const col of hits) for (let u = N - 2; u > 0; u--) {
      const deck = Math.max(...col[u + 1]), up = Math.max(...col[u]);
      if (!(up - deck > 0.06) || deck < box.h * 0.57) continue;
      // the lid has to carry on underneath
      if (col[u].some(y => Math.abs(y - deck) < 0.045)) { found.push([x0 + (u + 1) * CELL, deck]); break; }
    }
    if (found.length < 3) return null;
    return [r3(Math.min(Math.max(...found.map(q => q[0])) + 0.03, x0 + 0.75)), r3(Math.max(...found.map(q => q[1])) + 0.035)];
  }
  const range2 = n => Array.from({ length: n }, () => []);

  // follows the smooth surface around a window's middle until it meets the frame
  function growPanes(g, of, glass, spec) {
    const { box, f, r } = spec, H = box.h, p = g.pos, n = glass.length, N = new Float32Array(n * 3), edges = new Map(), y = 0.79 * H;
    for (let t = 0; t < n; t++) {
      const [a, b, c] = [0, 1, 2].map(k => g.idx[t * 3 + k]);
      const u = [0, 1, 2].map(k => p[b * 3 + k] - p[a * 3 + k]), v = [0, 1, 2].map(k => p[c * 3 + k] - p[a * 3 + k]);
      const m = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...m) || 1;
      for (let k = 0; k < 3; k++) N[t * 3 + k] = m[k] / l;
      if (Math.max(p[a * 3 + 1], p[b * 3 + 1], p[c * 3 + 1]) > 0.5 * H) for (const [d, e] of [[a, b], [b, c], [c, a]]) { const q = of[d], w = of[e], k = q < w ? q * 4194304 + w : w * 4194304 + q; if (!edges.has(k)) edges.set(k, []); edges.get(k).push(t); }
    }
    // the outermost triangle a straight line meets; ax = the direction we look along
    const hit = (ax, sgn, s, lo, hi) => {
      const o = ax ? 0 : 2; let best = -1, bd = -1e9;
      for (let t = 0; t < n; t++) {
        const [a, b, c] = [0, 1, 2].map(k => g.idx[t * 3 + k] * 3), y0 = p[a + 1], y1 = p[b + 1], y2 = p[c + 1];
        if (Math.min(y0, y1, y2) > y || Math.max(y0, y1, y2) < y) continue;
        const s0 = p[a + o], s1 = p[b + o], s2 = p[c + o], den = (y1 - y2) * (s0 - s2) + (s2 - s1) * (y0 - y2);
        if (Math.abs(den) < 1e-12) continue;
        const l1 = ((y1 - y2) * (s - s2) + (s2 - s1) * (y - y2)) / den, l2 = ((y2 - y0) * (s - s2) + (s0 - s2) * (y - y2)) / den, l3 = 1 - l1 - l2;
        if (l1 < 0 || l2 < 0 || l3 < 0) continue;
        const d = l1 * p[a + 2 - o] + l2 * p[b + 2 - o] + l3 * p[c + 2 - o];
        if (d > lo && d < hi && d * sgn > bd) { bd = d * sgn; best = t; }
      }
      return best;
    };
    const mid = (f.x + r.x) / 2, seeds = [];
    for (const z of [0.12, -0.12, 0.35, -0.35]) seeds.push(hit(0, 1, z, mid, f.x + 0.2), hit(0, -1, z, r.x - 1, mid));
    for (let x = r.x - 0.35; x < f.x - 0.3; x += 0.16) seeds.push(hit(1, 1, x, 0.3, 2), hit(1, -1, x, -2, -0.3));
    for (const s of seeds) {
      if (s < 0 || glass[s]) continue;
      const got = new Set([s]), todo = [s], b = newBox({});
      while (todo.length) {
        const t = todo.pop(), ids = [0, 1, 2].map(k => g.idx[t * 3 + k]);
        for (const i of ids) grow(b, p, i);
        if (b.y0 < 0.52 * H || b.y1 > 0.985 * H) break;
        for (const [d, e] of [[0, 1], [1, 2], [2, 0]]) {
          const q = of[ids[d]], w = of[ids[e]];
          for (const o of edges.get(q < w ? q * 4194304 + w : w * 4194304 + q) || []) {
            if (got.has(o)) continue;
            const dot = N[t * 3] * N[o * 3] + N[t * 3 + 1] * N[o * 3 + 1] + N[t * 3 + 2] * N[o * 3 + 2], far = N[s * 3] * N[o * 3] + N[s * 3 + 1] * N[o * 3 + 1] + N[s * 3 + 2] * N[o * 3 + 2];
            if (dot > 0.975 && far > 0.72) { got.add(o); todo.push(o); }
          }
        }
      }
      if (b.y0 > 0.52 * H && b.y1 < 0.985 * H && b.y1 - b.y0 > 0.14 && Math.max(b.x1 - b.x0, b.z1 - b.z0) > 0.25) for (const t of got) glass[t] = 1;
    }
  }

  // models in one single color: the window panes are loose pieces up high, so they can still become glass
  function splitGlass(mats, spec) {
    const { box, f, r } = spec, H = box.h, out = [];
    mats.slice().forEach((g, gi) => {
      if (!spec.p.includes(gi)) return;
      const ids = new Map(), up = [], of = new Int32Array(g.pos.length / 3);
      const find = a => { while (up[a] !== a) { up[a] = up[up[a]]; a = up[a]; } return a; };
      for (let i = 0; i < of.length; i++) {
        const k = Math.round(g.pos[i * 3] * 1e3) + ',' + Math.round(g.pos[i * 3 + 1] * 1e3) + ',' + Math.round(g.pos[i * 3 + 2] * 1e3);
        let v = ids.get(k); if (v === undefined) { ids.set(k, v = up.length); up.push(v); } of[i] = v;
      }
      for (let i = 0; i < g.idx.length; i += 3) { const a = find(of[g.idx[i]]); up[find(of[g.idx[i + 1]])] = a; up[find(of[g.idx[i + 2]])] = a; }
      const piece = new Map();
      for (let i = 0; i < of.length; i++) { const k = find(of[i]); if (!piece.has(k)) piece.set(k, newBox({})); grow(piece.get(k), g.pos, i); }
      const pane = new Set();
      for (const [k, b] of piece) if (b.y0 > 0.54 * H && b.y1 < 0.99 * H && b.y1 - b.y0 > 0.12 && Math.max(b.x1 - b.x0, b.z1 - b.z0) > 0.25 && b.x0 > r.x - 1.05 && b.x1 < f.x + 0.25 && (b.z1 - b.z0 < 0.3 || b.z1 - b.z0 > 0.7)) pane.add(k);
      const T3 = g.idx.length / 3, glass = new Uint8Array(T3);
      for (let t = 0; t < T3; t++) if (pane.has(find(of[g.idx[t * 3]]))) glass[t] = 1;
      if (!g.mat.map) growPanes(g, of, glass, spec);
      if (!glass.some(v => v)) return;
      const keep = [], move = [], meshes = [];
      for (const m of g.meshes) { const i0 = keep.length; for (let i = m.i0; i < m.i1; i++) { const t = m.i0 + Math.floor((i - m.i0) / 3) * 3; (glass[t / 3] ? move : keep).push(g.idx[i]); } meshes.push({ ...m, i0, i1: keep.length }); }
      g.idx = new Uint32Array(keep); g.meshes = meshes;
      mats.push({ mat: g.mat.clone(), name: 'glass', pos: g.pos, nor: g.nor, uv: g.uv, col: g.col, idx: new Uint32Array(move), meshes: [{ mesh: 1e6 + gi, names: '', i0: 0, i1: move.length }] });
      out.push(mats.length - 1);
    });
    return out;
  }

  function classify(mats, spec, sm, fix = {}) {
    const { maps } = sm, n = mats.length, H = spec.box.h;
    const see = mats.map(() => ({ low: 0, green: 0, hood: 0, front: 0, rear: 0, all: 0 }));
    for (const mp of [maps.side, maps.left]) for (let v = 0; v < mp.nv; v++) for (let u = 0; u < mp.nu; u++) {
      const m = mp.m[v * mp.nu + u]; if (m < 0) continue;
      const y = (v + 0.5) * CELL / H, x = sm.X0 + (u + 0.5) * CELL;
      see[m].all++;
      if (y > 0.3 && y < 0.6) see[m].low++;
      if (y > 0.7 && y < 0.92 && x < spec.f.x && x > spec.r.x - 0.3) see[m].green++;
    }
    for (let v = 0; v < maps.top.nv; v++) for (let u = 0; u < maps.top.nu; u++) { const m = maps.top.m[v * maps.top.nu + u]; if (m >= 0) { see[m].hood++; see[m].all++; } }
    for (const k of ['front', 'rear']) { const mp = maps[k]; for (let i = 0; i < mp.m.length; i++) if (mp.m[i] >= 0) { see[mp.m[i]][k]++; see[mp.m[i]].all++; } }

    // glass is a thin shell around the cabin: nearly all of it can be seen, and only up high
    const area = mats.map(g => {
      let s = 0;
      for (let i = 0; i < g.idx.length; i += 3) {
        const [a, b, c] = [0, 1, 2].map(k => g.idx[i + k] * 3), p = g.pos;
        const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
        s += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
      }
      return s;
    });
    const greenAll = see.reduce((a, s) => a + s.green, 0);
    const shell = i => see[i].green > 0.28 * greenAll && see[i].green > 4 * see[i].low && see[i].all * CELL * CELL > 0.3 * area[i] && area[i] < 12;
    const isGlass = mats.map((g, i) => see[i].low < (RE.glass.test(g.name) ? 4 : 1.2) * see[i].green + 30 && (fix.gl && fix.gl.includes(g.name) || RE.glass.test(g.name) && !RE.lamp.test(g.name) && see[i].green > 0
      || (g.mat.transparent && g.mat.opacity < 0.95 || g.mat.transmission > 0.1) && see[i].green > 0.15 * greenAll
      || shell(i) && !RE.paint.test(g.name) && !(g.mat.map && lum(g.mat.color) > 0.3 && !g.mat.transparent)));
    // paint = what covers most of the doors, hood and roof
    let best = -1, bs = 0;
    see.forEach((s, i) => {
      if (isGlass[i]) return;
      const w = (s.low + s.hood * 0.7) * (RE.paint.test(mats[i].name) ? 1.6 : 1) * (RE.notPaint.test(mats[i].name) ? 0.35 : 1);
      if (w > bs) { bs = w; best = i; }
    });
    if (fix.pn) best = mats.findIndex(g => g.name === fix.pn[0]);
    const paint = [];
    if (best >= 0) {
      const c0 = mats[best].mat.color;
      mats.forEach((g, i) => {
        if (isGlass[i]) return;
        const c = g.mat.color, near = Math.abs(c.r - c0.r) + Math.abs(c.g - c0.g) + Math.abs(c.b - c0.b) < 0.06;
        const map = g.mat.map === mats[best].mat.map;
        const blank = lum(c0) > 0.55 && !mats[best].mat.map && !RE.paint.test(g.name) && !(see[i].low > 0.12 * see[best].low && see[i].low > see[i].green);   // untextured upload where everything is white
        const metal = !blank && Math.abs((g.mat.metalness || 0) - (mats[best].mat.metalness || 0)) < 0.35;
        if (i === best || fix.pn && fix.pn.includes(g.name) || !fix.pn && see[i].all > 40 && (near && map && metal && !RE.notPaint.test(g.name) && (!/black|schwarz/i.test(g.name) || /black|schwarz/i.test(mats[best].name)) && !RE.glass.test(g.name) && !RE.lamp.test(g.name) || see[i].low + see[i].hood > 0.45 * (see[best].low + see[best].hood) && !RE.notPaint.test(g.name) && lum(c) > 0.02)) paint.push(i);
      });
      // body split over several textures: the ones with the same main color belong to the paint as well
      const t0 = !fix.pn && mats[best].mat.map && textureColor(mats, spec, sm, best);
      if (t0) mats.forEach((g, i) => {
        if (paint.includes(i) || isGlass[i] || !g.mat.map || see[i].low + see[i].hood < 0.12 * (see[best].low + see[best].hood)) return;
        const t = textureColor(mats, spec, sm, i);
        if (t && t.reduce((a, v, k) => a + Math.abs(v - t0[k]), 0) < 60) paint.push(i);
      });
    }
    paint.sort((a, b) => (b === best) - (a === best));   // main paint first
    const glass = [], head = [], tail = [];
    mats.forEach((g, i) => {
      if (paint.includes(i)) return;
      const c = g.mat.color, s = see[i];
      const red = c.r > 0.15 && c.r > 2.2 * Math.max(c.g, c.b);
      if (isGlass[i]) glass.push(i);
      else if (RE.lamp.test(g.name) || RE.tail.test(g.name)) { if (s.front > s.rear && !RE.tail.test(g.name)) head.push(i); else if (s.rear) tail.push(i); }
      else if (red && s.rear > 15 && s.rear > 3 * s.front) tail.push(i);
      else if (!g.mat.map && lum(c) < 0.08 && s.green > 0.12 * greenAll && s.green > 3 * s.low) glass.push(i);
    });
    return { p: paint, g: glass, h: head, t: tail };
  }

  // the most common color of the painted part of a texture
  function textureColor(mats, spec, sm, i) {
    const map = mats[i].mat.map, g = mats[i], bins = new Map();
    let px = null;
    if (map && map.image) {
      const c = document.createElement('canvas');
      c.width = c.height = 256;
      const x = c.getContext('2d', { willReadFrequently: true });
      x.drawImage(map.image, 0, 0, 256, 256);
      px = x.getImageData(0, 0, 256, 256).data;
    } else if (!g.col) return null;
    const n = g.col ? g.col.length / (g.pos.length / 3) : 0, srgb = q => Math.round(255 * Math.pow(Math.min(1, Math.max(0, q)), 1 / 2.2));   // painted vertices
    for (let t = 0; t < g.idx.length; t += 3) {
      const a = g.idx[t], y = g.pos[a * 3 + 1] / spec.box.h;
      const z = Math.abs(g.pos[a * 3 + 2]), up = g.nor[a * 3 + 1], sideways = Math.abs(g.nor[a * 3 + 2]);
      if (!(y > 0.35 && y < 0.62 && sideways > 0.8 && z > 0.8 * spec.box.w || up > 0.85 && y > 0.45 && y < 0.8)) continue;
      const u = ((g.uv[a * 2] % 1) + 1) % 1, v = ((g.uv[a * 2 + 1] % 1) + 1) % 1;
      const k = (Math.min(255, v * 256 | 0) * 256 + Math.min(255, u * 256 | 0)) * 4;
      const e = [0, 3, 6].map(o => g.pos[g.idx[t + 1] * 3 + (o / 3)] - g.pos[a * 3 + (o / 3)]);
      const w = Math.min(0.05, Math.hypot(...e)) + 0.002;
      const p = px ? [px[k], px[k + 1], px[k + 2]] : [0, 1, 2].map(o => srgb(g.col[a * n + o]));
      const key = (p[0] >> 4) << 8 | (p[1] >> 4) << 4 | p[2] >> 4;
      const q = bins.get(key) || [0, 0, 0, 0];
      q[0] += w; q[1] += p[0] * w; q[2] += p[1] * w; q[3] += p[2] * w;
      bins.set(key, q);
    }
    let best = null;
    for (const q of bins.values()) if (!best || q[0] > best[0]) best = q;
    return best ? [1, 2, 3].map(k => Math.round(best[k] / best[0])) : null;
  }

  /* ---------- build ---------- */

  const inWheel = (p, a, w, s) => {
    const x = p[a] - w.x, y = p[a + 1] - w.y, z = p[a + 2] * s;
    return x * x + y * y < w.r * w.r * 1.08 && z > w.z0 - 0.015 && z < w.z1 + 0.012;
  };

  function assemble(mats, spec) {
    const { T } = Car3D.L;
    transform(mats, spec.m);
    const drop = new Set(spec.drop || []);
    const cabin = { x0: spec.r.x - 0.25, x1: spec.f.x - 0.35, y0: spec.f.r * 0.9, y1: spec.box.h - 0.08, z: spec.box.w - 0.2 };
    const noCabin = new Set([...(spec.p || []), ...(spec.g || [])]);
    // which bin each triangle goes in: 0 body, 1-4 wheels (front right, front left, rear right, rear left), 5 cabin, 6 dropped
    const bins = mats.map((g, gi) => {
      const out = new Uint8Array(g.idx.length / 3);
      g.meshes.forEach((m, mi) => {
        const gone = drop.has(gi + ':' + mi);
        for (let i = m.i0; i < m.i1; i += 3) {
          const t = i / 3;
          if (gone) { out[t] = 6; continue; }
          const a = g.idx[i] * 3, b = g.idx[i + 1] * 3, c = g.idx[i + 2] * 3, p = g.pos;
          for (let w = 0; w < 4; w++) {
            const W = w < 2 ? spec.f : spec.r, s = w % 2 ? -1 : 1;
            if (inWheel(p, a, W, s) && inWheel(p, b, W, s) && inWheel(p, c, W, s)) { out[t] = w + 1; break; }
          }
          if (!out[t] && spec.p && !noCabin.has(gi)) {   // paint and glass must be known first
            let inside = true;
            for (const k of [a, b, c]) if (p[k] < cabin.x0 || p[k] > cabin.x1 || p[k + 1] < cabin.y0 || p[k + 1] > cabin.y1 || Math.abs(p[k + 2]) > cabin.z) { inside = false; break; }
            if (inside) out[t] = 5;
          }
        }
      });
      return out;
    });
    // new parts sit on the body, so the car's own wing (which they replace) is not measured
    const wing = spec.wing, onWing = (g, i) => { const p = mats[g].pos, ix = mats[g].idx, q = k => p[ix[i] * 3 + k] + p[ix[i + 1] * 3 + k] + p[ix[i + 2] * 3 + k]; return q(0) < wing[0] * 3 && q(1) > wing[1] * 3; };
    const sm = measure(mats, spec, (g, i) => bins[g][i / 3] === 0 && !(wing && onWing(g, i)));
    return { bins, sm };
  }

  function geometry(T, g, bins, bin, shared) {
    let n = 0;
    for (let t = 0; t < bins.length; t++) if (bins[t] === bin) n += 3;
    if (!n) return null;
    const idx = new Uint32Array(n);
    let k = 0;
    for (let t = 0; t < bins.length; t++) if (bins[t] === bin) { idx[k++] = g.idx[t * 3]; idx[k++] = g.idx[t * 3 + 1]; idx[k++] = g.idx[t * 3 + 2]; }
    const geo = new T.BufferGeometry();
    for (const [name, at] of Object.entries(shared)) geo.setAttribute(name, at);
    geo.setIndex(new T.BufferAttribute(idx, 1));
    return geo;
  }

  // the finished car: { body, wheels[4], cabin, mats, spec, sm }
  async function build(v, car, onProgress, signal) {
    const L = Car3D.L = await lib();
    const { T } = L;
    const gltf = await load(v, onProgress, signal);
    if (signal && signal.aborted) throw new DOMException('aborted', 'AbortError');
    const mats = flatten(gltf, T);
    let spec = v.m ? v : null;
    if (!spec) {
      const copy = mats.map(g => ({ ...g, pos: g.pos.slice(), nor: g.nor.slice() }));
      spec = Object.assign({}, v, analyse(copy, car, v));
    }
    if (spec.gs) { transform(mats, spec.m); splitGlass(mats, spec); spec = { ...spec, m: ONE }; }
    const { bins, sm } = assemble(mats, spec);
    if (!spec.p) {
      Object.assign(spec, classify(mats, spec, sm, v));
      if (v.tc) spec.tc = v.tc;

      const wing = car.body !== 'pickup' && stockWing(mats, spec, bins);
      if (wing) spec.wing = wing;
      let seen = 0, clear = 0;   // no windshield among the glass yet? then look for loose panes
      sm.maps.front.m.forEach((m, k) => { const y = Math.floor(k / sm.maps.front.nu) * CELL / spec.box.h; if (m >= 0 && y > 0.72 && y < 0.9) { seen++; if (spec.g.includes(m)) clear++; } });
      if (clear < 0.2 * seen) { const extra = splitGlass(mats, spec); if (extra.length) { spec.g = [...spec.g, ...extra]; spec.gs = 1; } }
      const tc = !spec.tc && spec.p.length ? textureColor(mats, spec, sm, spec.p[0]) : null;
      if (tc) spec.tc = tc;
      const again = assemble(mats, { ...spec, m: ONE });   // the cabin can only be split off once paint and glass are known
      return finish(T, gltf, mats, spec, again.bins, again.sm);
    }
    return finish(T, gltf, mats, spec, bins, sm);
  }


  /* ---------- wheels: find the real ones, and what turns with them ---------- */

  /* Some models stand with steered wheels, have the wheels somewhere else than measured, or have calipers and bits of the
     wheel arch in with them. Splits everything around each wheel into loose pieces, reads place and axle from the roundest
     big one (the tire), then sets the bins again: 1-4 turns, 7-10 is a caliper, 0 is body.
     Returns per wheel { n axle, c middle, tilt, flaw, r }, or null for a wheel that can't turn cleanly */
  function axles(mats, bins, spec, want = 0) {
    const near = (a, b, f) => Math.abs(a - b) <= f * Math.max(Math.abs(a), Math.abs(b)), I = [0, 1, 2];
    const key = (p, a) => (Math.round(p[a * 3] * 2e3) + 8192) * 16384 * 16384 + (Math.round(p[a * 3 + 1] * 2e3) + 8192) * 16384 + Math.round(p[a * 3 + 2] * 2e3) + 8192;
    const cell = [[0, 0], [1, 1], [2, 2], [0, 1], [0, 2], [1, 2]];
    return [0, 1, 2, 3].map(wi => {
      const W = wi < 2 ? spec.f : spec.r, s = wi % 2 ? -1 : 1, O = [W.x, W.y, s * (W.z0 + W.z1) / 2], R = W.r, big = Math.max(spec.f.r, spec.r.r, want), pieces = [];
      const zone = (p, a) => Math.abs(p[a * 3] - O[0]) < 1.45 * big && Math.abs(p[a * 3 + 1] - O[1]) < 1.45 * big && s * p[a * 3 + 2] > W.z0 - 0.35 && s * p[a * 3 + 2] < W.z1 + 0.25;
      const mine = b => b === 0 || b === 5 || b === wi + 1;
      // area, middle and spread of the surface, so that the density of the mesh does not matter
      const weigh = q => {
        const { pos: p, idx } = mats[q.gi]; q.A = 0; q.m = [0, 0, 0]; q.C = [0, 0, 0, 0, 0, 0];
        for (const t of q.tris) {
          const v = I.map(k => I.map(i => p[idx[t * 3 + k] * 3 + i] - O[i])), e = I.map(i => v[1][i] - v[0][i]), f = I.map(i => v[2][i] - v[0][i]);
          const A = Math.hypot(e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]) / 2, S = I.map(i => v[0][i] + v[1][i] + v[2][i]);
          q.A += A;
          for (let i = 0; i < 3; i++) q.m[i] += A * S[i] / 3;
          for (let n = 0; n < 6; n++) { const [i, j] = cell[n]; q.C[n] += A / 12 * (v[0][i] * v[0][j] + v[1][i] * v[1][j] + v[2][i] * v[2][j] + S[i] * S[j]); }
        }
        return q;
      };
      const sum = l => { const o = { A: 0, m: [0, 0, 0], C: [0, 0, 0, 0, 0, 0] }; for (const q of l) { o.A += q.A; for (let i = 0; i < 3; i++) o.m[i] += q.m[i]; for (let i = 0; i < 6; i++) o.C[i] += q.C[i]; } return o; };

      mats.forEach((g, gi) => {
        const B = bins[gi], p = g.pos, ids = new Map(), up = [], tris = [], edge = [], find = a => { while (up[a] !== a) a = up[a] = up[up[a]]; return a; };
        const id = a => { const k = key(p, a); let r = ids.get(k); if (r === undefined) { ids.set(k, r = up.length); up.push(r); } return r; };
        for (let t = 0; t < B.length; t++) if (mine(B[t])) {
          const n = zone(p, g.idx[t * 3]) + zone(p, g.idx[t * 3 + 1]) + zone(p, g.idx[t * 3 + 2]);
          if (n === 3) { const a = id(g.idx[t * 3]), b = id(g.idx[t * 3 + 1]), c = id(g.idx[t * 3 + 2]); tris.push(t, a); up[find(a)] = find(b); up[find(c)] = find(b); } else if (n) edge.push(t);
        }
        if (!tris.length) return;
        const by = new Map();
        for (let i = 0; i < tris.length; i += 2) { const r = find(tris[i + 1]); let q = by.get(r); if (!q) by.set(r, q = { gi, tris: [], body: false }); q.tris.push(tris[i]); }
        for (const t of edge) for (let k = 0; k < 3; k++) { const r = ids.get(key(p, g.idx[t * 3 + k])); if (r !== undefined) by.get(find(r)).body = true; }
        for (const q of by.values()) pieces.push(weigh(q));
      });

      const round = (l, limit) => {   // a wheel spreads evenly in two directions and little in the third: its axle
        const o = sum(l); if (!(o.A > 0)) return null;
        const c = o.m.map(x => x / o.A), [xx, yy, zz, xy, xz, yz] = o.C.map((x, n) => x / o.A - c[cell[n][0]] * c[cell[n][1]]), tr = xx + yy + zz;
        const M = v => [xx * v[0] + xy * v[1] + xz * v[2], xy * v[0] + yy * v[1] + yz * v[2], xz * v[0] + yz * v[1] + zz * v[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = v => { const d = Math.hypot(...v) || 1; return v.map(x => x / d); };
        let n = [0, 0, 1];
        for (let i = 0; i < 60; i++) { const q = M(n); n = unit(n.map((x, k) => tr * x - q[k])); }
        const u = unit([n[2], 0, -n[0]]), v = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]], uu = dot(u, M(u)), vv = dot(v, M(v)), uv = dot(u, M(v)), thick = dot(n, M(n));
        const ring = Math.sqrt(Math.max(0, uu + vv)), tilt = Math.acos(Math.min(1, n[2])) * 180 / Math.PI, flaw = Math.hypot(uu - vv, 2 * uv) / (uu + vv);
        return flaw < limit && thick < 0.3 * (uu + vv) && ring > 0.5 * R && ring < 1.35 * R && tilt < 60 && Math.hypot(c[0], c[1]) < 0.6 * R ? { n, c, tilt, flaw, ring, A: o.A } : null;
      };
      // first whole pieces; then, for wheels melted into the car, only what stood in the measured place
      const inner = () => pieces.map(q => weigh({ gi: q.gi, tris: q.tris.filter(t => bins[q.gi][t] === wi + 1) })).filter(q => q.A > 0);
      const byMat = l => { const m = new Map(); for (const q of l) { if (!m.has(q.gi)) m.set(q.gi, []); m.get(q.gi).push(q); } return m; };
      let ax = null;
      for (const [sets, limit] of [[() => pieces.filter(q => !q.body).map(q => [q]), 0.05], [() => inner().map(q => [q]), 0.02], [() => [...byMat(inner()).values()], 0.02], [() => [inner()], 0.02]]) {
        const l = sets().map(x => round(x, limit)).filter(Boolean), top = l.reduce((m, q) => Math.max(m, q.A), 0);
        ax = l.filter(q => q.A > top * 0.25).sort((a, b) => b.ring - a.ring)[0];
        if (ax) break;
      }
      if (!ax) return null;

      const polar = (p, k) => { const d = I.map(i => p[k * 3 + i] - O[i] - ax.c[i]), a = d[0] * ax.n[0] + d[1] * ax.n[1] + d[2] * ax.n[2]; return [a, Math.hypot(d[0] - a * ax.n[0], d[1] - a * ax.n[1], d[2] - a * ax.n[2]), d]; };
      const off = o => { const d = I.map(i => o.m[i] / (o.A || 1) - ax.c[i]), a = d[0] * ax.n[0] + d[1] * ax.n[1] + d[2] * ax.n[2]; return Math.hypot(...d.map((x, i) => x - a * ax.n[i])); };
      const span = q => {
        const { pos: p, idx } = mats[q.gi]; q.r0 = q.a0 = 9; q.r1 = 0; q.a1 = -9; q.off = off(q); q.ang = new Uint8Array(48);
        for (const t of q.tris) for (let k = 0; k < 3; k++) { const [a, r, d] = polar(p, idx[t * 3 + k]); q.r0 = Math.min(q.r0, r); q.r1 = Math.max(q.r1, r); q.a0 = Math.min(q.a0, a); q.a1 = Math.max(q.a1, a);
          const e = polar(p, idx[t * 3 + (k + 1) % 3])[2];   // along the edges, a simple tire has only 20 corners
          for (let f = 0; f < 1; f += 0.2) q.ang[Math.floor((Math.atan2(d[1] + (e[1] - d[1]) * f, d[0] + (e[0] - d[0]) * f) / Math.PI / 2 + 1) * 48) % 48] = 1; }
        q.span = q.ang.reduce((a, b) => a + b, 0) / 48;
        return q;
      };
      pieces.forEach(span);
      const full = pieces.filter(q => q.off < 0.12 * R && q.span > 0.9 && q.r1 < 1.5 * ax.ring && q.r1 > ax.ring); let tire = full.reduce((m, q) => Math.max(m, q.r1), 0) || Math.min(R, ax.ring * 1.12);
      if (tire < 0.88 * want) tire = want;   // only the rim is loose, the tire hangs on to the body
      const wide = full.filter(q => q.r1 > 0.85 * tire), a0 = wide.reduce((m, q) => Math.min(m, q.a0), wide.length ? 9 : -0.16) - 0.05, a1 = wide.reduce((m, q) => Math.max(m, q.a1), wide.length ? -9 : 0.16) + 0.05;
      const set = (q, b) => { q.to = b; for (const t of q.tris) bins[q.gi][t] = b; }, inside = q => q.r1 < 1.03 * tire && q.a0 > a0 && q.a1 < a1;
      const members = [];
      for (const q of pieces) {
        if (inside(q) && (!q.body || q.off < 0.12 * R)) { members.push(q); continue; }
        for (const t of q.tris) if (bins[q.gi][t] === wi + 1) bins[q.gi][t] = 0;   // arch, brake lines, arms
        if (!q.body && q.off > 0.2 * R) continue;
        const part = weigh({ gi: q.gi, tris: q.tris.filter(t => I.every(k => { const [a, r] = polar(mats[q.gi].pos, mats[q.gi].idx[t * 3 + k]); return r < 1.02 * tire && a > a0 && a < a1; })) });
        if (part.A > 0 && span(part).off < 0.12 * R && part.span > 0.95) members.push(part);   // a wheel that hangs on to the body
      }
      members.forEach(q => set(q, wi + 1));
      const mat = byMat(members), loose = [], named = q => /call?ip|bremss/i.test(mats[q.gi].name || '');
      for (const l of mat.values()) {   // spokes and nuts come in rings, a caliper is alone on its side
        const odd = l.filter(q => q.off >= 0.12 * R && q.span <= 0.6).sort((a, b) => a.A - b.A);
        for (let i = 0; i < odd.length;) {
          let j = i + 1; while (j < odd.length && near(odd[j].A, odd[i].A, 0.04)) j++;
          const same = odd.slice(i, j); i = j;
          if (same.length < 2 || off(sum(same)) > 0.15 * R) loose.push(...(same.length < 1000 ? same : []));
        }
      }
      const seeds = loose.filter(q => {
        if (q.r1 > 0.92 * tire) return false;
        if (named(q)) return true;
        const rest = mat.get(q.gi).filter(o => o !== q && !loose.includes(o));
        return q.r1 - q.r0 > 0.12 * R && q.span > 0.06 && q.span < 0.45 && (!rest.length || off(sum(rest)) < 0.06 * R);   // a piece of the rim would leave a hole
      });
      for (const q of loose) if (seeds.includes(q) || seeds.some(o => q.r0 > o.r0 - 0.02 && q.r1 < o.r1 + 0.02 && q.a0 > o.a0 - 0.01 && q.a1 < o.a1 + 0.01 && q.ang.every((x, i) => !x || o.ang[i]))) set(q, 7 + wi);
      ax.r = tire; ax.c = ax.c.map((x, i) => x + O[i]);
      const tread = members.filter(q => q.r1 > 0.93 * tire && !loose.includes(q)), ring = new Uint8Array(48); for (const q of tread) q.ang.forEach((x, i) => { ring[i] |= x; });
      ax.whole = ring.reduce((a, b) => a + b, 0) > 44 && tread.reduce((m, q) => Math.max(m, q.a1), -9) - tread.reduce((m, q) => Math.min(m, q.a0), 9) > 0.08; ax.z0 = s * ax.c[2] + (s > 0 ? a0 : -a1) + 0.05; ax.z1 = s * ax.c[2] + (s > 0 ? a1 : -a0) - 0.05;
      return ax;
    });
  }

  // measured places that turn out wrong are corrected and the car is cut up again; wheels beyond repair are replaced by ours
  function settle(mats, spec, bins, sm) {
    if (spec.nw) return { spec, bins, sm, ax: [] };
    const was = spec;
    let ax = axles(mats, bins, spec), want = 0;
    for (let n = 0; n < 4; n++) {
      const seen = Math.max(...ax.map(a => a && a.whole ? a.r : 0)), odd = seen > want * 1.01 && ax.some(a => !a || a.r < 0.88 * seen);   // one axle shows how big the other's tires are
      if (odd) want = seen;
      const pair = (w, a, b) => { const l = [a, b].filter(Boolean), m = k => l.reduce((t, q) => t + k(q), 0) / l.length; return l.length ? { ...w, x: m(q => q.c[0]), y: m(q => q.c[1]), r: m(q => q.r), z0: m(q => q.z0), z1: m(q => q.z1) } : w; };
      const f = pair(spec.f, ax[0], ax[1]), r = pair(spec.r, ax[2], ax[3]), far = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y), Math.abs(a.r - b.r)) > 0.012;
      if (!odd && !far(f, spec.f) && !far(r, spec.r)) break;
      const whole = ax.every(a => a && a.whole), up = whole ? -(f.y - f.r + r.y - r.r) / 2 : 0, d = Math.abs(up) > 0.008 ? up : 0;   // the tires stand on the ground
      if (d) for (const g of mats) for (let i = 1; i < g.pos.length; i += 3) g.pos[i] += d;
      spec = { ...spec, f: { ...f, y: f.y + d }, r: { ...r, y: r.y + d }, box: { ...spec.box, h: spec.box.h + d } };
      if (d && spec.wing) spec.wing = [spec.wing[0], spec.wing[1] + d];
      ({ bins, sm } = assemble(mats, { ...spec, m: ONE }));
      ax = axles(mats, bins, spec, want);
    }
    const lost = (a, i) => { const w = i < 2 ? spec.f : spec.r; return !a || !a.whole || Math.hypot(a.c[0] - w.x, a.c[1] - w.y) > 0.05; };
    if (ax.some(lost)) {
      const best = (i, now, old) => ax[i] && ax[i + 1] ? ax[i].whole && ax[i + 1].whole ? now : want ? { ...now, r: want, y: want } : old : old;
      spec = { ...spec, f: best(0, spec.f, was.f), r: best(2, spec.r, was.r), nw: 1 }; ax = [];
      const under = (p, a) => [spec.f, spec.r].some(w => Math.hypot(p[a * 3] - w.x, p[a * 3 + 1] - w.y) < w.r * 1.03 && Math.abs(p[a * 3 + 2]) > w.z0 - 0.05 && Math.abs(p[a * 3 + 2]) < w.z1 + 0.03);
      mats.forEach((g, gi) => { const B = bins[gi]; for (let t = 0; t < B.length; t++) if (B[t] > 6 || B[t] < 5 && (B[t] || [0, 1, 2].every(k => under(g.pos, g.idx[t * 3 + k])))) B[t] = 6; });
    }
    else {   // some models let one pair of wheels hang in the air
      const down = w => Math.abs(w.y - w.r) > 0.008 && Math.abs(w.y - w.r) < 0.09 ? { ...w, y: w.r } : w;
      spec = { ...spec, f: down(spec.f), r: down(spec.r) };
    }
    return { spec, bins, sm, ax };
  }

  // turns a steered or leaning wheel straight and centres it; its points are shared with the body, so it gets its own
  function straighten(T, wheels, spec, ax) {
    const ends = [[], []];
    wheels.forEach((g, i) => {
      const a = ax[i], b = ax[i ^ 1], w = i < 2 ? spec.f : spec.r;
      if (!a || !b || Math.max(a.flaw, b.flaw) > 0.02 || Math.abs(a.tilt - b.tilt) > 2) return;   // melted or broken wheels: better left alone
      if (a.tilt < 0.4 && Math.hypot(a.c[0] - w.x, a.c[1] - w.y) < 0.004) return;
      const s = i % 2 ? -1 : 1, v = new T.Vector3(), from = new T.Vector3(...a.c), to = new T.Vector3(w.x, w.y, from.z), e = [1e9, -1e9];
      const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(...a.n), new T.Vector3(0, 0, 1));
      for (const m of g.children) {
        const old = m.geometry, ix = old.index.array, at = new Map(), geo = new T.BufferGeometry();
        for (const k of ix) if (!at.has(k)) at.set(k, at.size);
        for (const [name, b] of Object.entries(old.attributes)) {
          const d = b.itemSize, arr = new Float32Array(at.size * d);
          for (const [k, n] of at) for (let t = 0; t < d; t++) arr[n * d + t] = b.array[k * d + t];
          if (name === 'position' || name === 'normal') for (let n = 0; n < arr.length; n += 3) {
            v.fromArray(arr, n);
            if (name === 'normal') v.applyQuaternion(q); else { v.sub(from).applyQuaternion(q).add(to); if (!m.userData.still) { e[0] = Math.min(e[0], s * v.z); e[1] = Math.max(e[1], s * v.z); } }
            v.toArray(arr, n);
          }
          geo.setAttribute(name, new T.BufferAttribute(arr, d));
        }
        geo.setIndex(new T.BufferAttribute(Uint32Array.from(ix, k => at.get(k)), 1));
        m.geometry = geo;
      }
      if (a.tilt >= 2) ends[i >> 1].push(e);   // a steered wheel looked wider than it is
    });
    const w = (o, l) => l.length ? { ...o, z0: l.reduce((t, e) => t + e[0], 0) / l.length, z1: l.reduce((t, e) => t + e[1], 0) / l.length } : o;
    return { ...spec, f: w(spec.f, ends[0]), r: w(spec.r, ends[1]) };
  }

  function finish(T, gltf, mats, spec, bins, sm) {
    let ax;
    ({ spec, bins, sm, ax } = settle(mats, spec, bins, sm));
    const body = new T.Group(), cabin = new T.Group(), wheels = [0, 1, 2, 3].map(() => new T.Group());
    const list = [];
    let cabinTris = 0;
    mats.forEach((g, i) => {
      const shared = { position: new T.BufferAttribute(g.pos, 3), normal: new T.BufferAttribute(g.nor, 3), uv: new T.BufferAttribute(g.uv, 2) };
      if (g.col) shared.color = new T.BufferAttribute(g.col, 3);
      g.mat.vertexColors = !!g.col;
      const role = (spec.p || []).includes(i) ? 'paint' : (spec.g || []).includes(i) ? 'glass' : (spec.h || []).includes(i) ? 'head' : (spec.t || []).includes(i) ? 'tail' : 'other';
      const entry = { role, name: g.name, mat: g.mat, meshes: [] };
      for (let b = 0; b < 11; b++) {
        const geo = b !== 6 && geometry(T, g, bins[i], b, shared);
        if (!geo) continue;
        const mesh = new T.Mesh(geo, g.mat);
        mesh.userData.role = role;
        mesh.userData.still = b > 6;
        if (b === 5) cabinTris += geo.index.count / 3;
        (b === 0 ? body : b === 5 ? cabin : wheels[b > 6 ? b - 7 : b - 1]).add(mesh);
        entry.meshes.push(mesh);
      }
      list.push(entry);
      g.idx = g.meshes = null;
    });
    body.add(cabin);
    spec = straighten(T, wheels, spec, ax);
    return { body, cabin, wheels, mats: list, spec, sm, axles: ax, hasCabin: cabinTris > 1500 };
  }

  return { lib, load, flatten, analyse, build, measure, modelUrl, CELL, L: null };
})();
