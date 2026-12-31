/* ============================================================
   RENDER 3D: surfaces and picture quality, shared by the viewer
   and by drive mode
     Surface3D   physically based materials with real relief: every
                 kind of leather, suede, plastic, metal, wood ...
                 has its own colour, roughness and normal map
     Pipeline3D  draws a scene with ambient occlusion, glow and
                 smooth edges, then tone maps it
   All textures are computed here once and shared, nothing is
   downloaded.
   ============================================================ */

const Surface3D = (() => {
  let T = null;
  const cache = new Map();
  const once = (key, make) => { if (!cache.has(key)) cache.set(key, make()); return cache.get(key); };

  // same numbers every time, so a car looks the same on every visit
  function random(seed) {
    let a = seed >>> 0;
    return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }

  // tiling noise: values on an n x n grid, smoothly blended
  function noise(n, seed) {
    const r = random(seed), g = Float32Array.from({ length: n * n }, r), s = t => t * t * (3 - 2 * t);
    return (u, v) => {
      const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y), a = s(x - i), b = s(y - j), w = k => ((k % n) + n) % n;
      const p = (p, q) => g[w(q) * n + w(p)];
      return (p(i, j) * (1 - a) + p(i + 1, j) * a) * (1 - b) + (p(i, j + 1) * (1 - a) + p(i + 1, j + 1) * a) * b;
    };
  }

  // tiling cells: distance to the nearest and second nearest point
  function cells(n, seed, jitter = 0.9) {
    const r = random(seed), px = Float32Array.from({ length: n * n }, () => 0.5 + (r() - 0.5) * jitter), py = Float32Array.from({ length: n * n }, () => 0.5 + (r() - 0.5) * jitter);
    return (u, v) => {
      const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y);
      let a = 9, b = 9;
      for (let q = -1; q < 2; q++) for (let p = -1; p < 2; p++) {
        const k = (((j + q) % n) + n) % n * n + (((i + p) % n) + n) % n, d = Math.hypot(i + p + px[k] - x, j + q + py[k] - y);
        if (d < a) { b = a; a = d; } else if (d < b) b = d;
      }
      return [a, b];
    };
  }

  const field = (w, f) => { const d = new Float32Array(w * w); for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) d[y * w + x] = f((x + 0.5) / w, (y + 0.5) / w); return d; };

  function texture(data, w, srgb) {
    const t = new T.DataTexture(data, w, w, T.RGBAFormat);
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.magFilter = T.LinearFilter;
    t.minFilter = T.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 8;
    if (srgb) t.colorSpace = T.SRGBColorSpace;
    t.userData.keep = true;       // shared: never disposed with a car
    t.needsUpdate = true;
    return t;
  }

  // relief to normal map
  function normals(h, w, k) {
    const d = new Uint8Array(w * w * 4), at = (x, y) => h[((y + w) % w) * w + (x + w) % w];
    for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) {
      const nx = (at(x - 1, y) - at(x + 1, y)) * k, ny = (at(x, y - 1) - at(x, y + 1)) * k, l = 1 / Math.hypot(nx, ny, 1), i = (y * w + x) * 4;
      d[i] = (nx * l * 0.5 + 0.5) * 255; d[i + 1] = (ny * l * 0.5 + 0.5) * 255; d[i + 2] = (l * 0.5 + 0.5) * 255; d[i + 3] = 255;
    }
    return texture(d, w);
  }

  const grey = (h, w, f, srgb) => { const d = new Uint8Array(w * w * 4); for (let i = 0; i < w * w; i++) { const v = Math.max(0, Math.min(255, f(h[i], i) * 255)); d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; } return texture(d, w, srgb); };
  const color = (w, f) => { const d = new Uint8Array(w * w * 4); for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) { const c = f((x + 0.5) / w, (y + 0.5) / w), i = (y * w + x) * 4; d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255; } return texture(d, w, true); };
  const clamp = v => Math.max(0, Math.min(1, v));

  // relief of each surface; one tile covers 10 cm of the car
  const RELIEF = {
    leather: () => { const c = cells(46, 3), f = noise(9, 5), g = noise(128, 8); return field(512, (u, v) => { const [a, b] = c(u + (f(u, v) - 0.5) * 0.012, v); return clamp((b - a) * 2.6) * 0.8 + g(u, v) * 0.12 + f(v, u) * 0.3; }); },
    plastic: () => { const c = cells(90, 11, 0.7), g = noise(170, 4); return field(512, (u, v) => clamp((c(u, v)[1] - c(u, v)[0]) * 1.5) * 0.5 + g(u, v) * 0.3); },
    suede: () => { const a = noise(200, 21), b = noise(24, 22), s = noise(110, 23); return field(512, (u, v) => a(u + b(u, v) * 0.02, v) * 0.6 + s(u, v) * 0.3 + b(v, u) * 0.1); },
    perf: () => { const l = RELIEF.leather(), n = 16; return l.map((h, i) => { const x = (i % 512) / 512 * n, y = Math.floor(i / 512) / 512 * n, o = Math.floor(y) % 2 * 0.5, d = Math.hypot((x + o) % 1 - 0.5, y % 1 - 0.5); return d < 0.17 ? -1.6 : d < 0.24 ? h * 0.4 - 0.3 : h * 0.6; }); },
    cloth: () => { const n = 40, a = noise(170, 31); return field(512, (u, v) => { const x = u * n, y = v * n, over = (Math.floor(x) + Math.floor(y)) % 2; return Math.sin((over ? x : y) % 1 * Math.PI) * 0.7 + Math.abs(Math.sin((over ? y : x) * Math.PI * 4)) * 0.16 + a(u, v) * 0.22; }); },
    carpet: () => { const a = noise(150, 41), b = noise(70, 42), c = noise(16, 43); return field(512, (u, v) => Math.pow(a(u + b(u, v) * 0.03, v), 1.4) * 1.3 + b(v, u) * 0.6 + c(u, v) * 0.3); },
    knit: () => { const n = 60, a = noise(140, 51); return field(256, (u, v) => { const x = u * n * 0.5, y = v * n * 0.5; return Math.abs(Math.sin(x * Math.PI) * Math.sin((y + (Math.floor(x) % 2) * 0.5) * Math.PI)) * 0.5 + a(u, v) * 0.35; }); },
    brushed: () => { const r = random(61), w = 512, d = new Float32Array(w * w); for (let y = 0; y < w; y++) { let v = r(); const base = r(); for (let x = 0; x < w; x++) { if (r() < 0.02) v = r(); d[y * w + x] = base * 0.7 + v * 0.3; } } return d; },
    weave: () => { const n = 32; return field(512, (u, v) => { const x = u * n, y = v * n, over = (Math.floor(x) + Math.floor(y)) % 4 < 2, t = over ? y % 1 : x % 1, q = over ? x % 1 : y % 1; return Math.sin(t * Math.PI) * 0.7 + Math.abs(Math.sin(t * Math.PI * 7)) * 0.1 + Math.sin(q * Math.PI) * 0.25; }); },
    rubber: () => { const n = 14; return field(256, (u, v) => (v * n % 1 > 0.35 ? 1 : 0)); }
  };
  const SIZE = { knit: 256, rubber: 256 };
  const relief = k => once('h' + k, RELIEF[k]);
  const nmap = (k, s) => once('n' + k, () => normals(relief(k), SIZE[k] || 512, s));

  const rings = () => { const a = noise(5, 71), b = noise(60, 72), c = noise(13, 73); return (u, v) => { const t = v * 9 + a(u * 0.5, v) * 2.6 + c(u, v) * 0.35, r = Math.abs(((t % 1) + 1) % 1 - 0.5) * 2; return clamp(r * 0.75 + b(u * 0.12, v * 3) * 0.4); }; };

  /* kind: leather, softtouch, plastic, alcantara, perforated, quilted, fabric, vinyl, carpet, headliner,
     carbon, wood, aluminum, chrome, darkmetal, piano, matte, rubber, glass                                 */
  function make(kind, hex = '#ffffff') {
    const side = T.DoubleSide, std = o => new T.MeshStandardMaterial({ side, ...o }), phy = o => new T.MeshPhysicalMaterial({ side, ...o }), n2 = v => new T.Vector2(v, v);
    const lift = (c, k) => new T.Color(c).lerp(new T.Color('#ffffff'), k);
    switch (kind) {
      case 'leather': return phy({ color: hex, roughness: 0.5, normalMap: nmap('leather', 1.7), normalScale: n2(0.55), roughnessMap: once('rleather', () => grey(relief('leather'), 512, h => 1.12 - h * 0.35)), specularIntensity: 0.8, sheen: 0.12, sheenRoughness: 0.5, sheenColor: lift(hex, 0.5) });
      case 'softtouch': return std({ color: hex, roughness: 0.78, normalMap: nmap('leather', 1.7), normalScale: n2(0.4) });
      case 'plastic': return std({ color: hex, roughness: 0.68, normalMap: nmap('plastic', 1.5), normalScale: n2(0.35) });
      case 'alcantara': return phy({ color: hex, roughness: 1, specularIntensity: 0.15, normalMap: nmap('suede', 1.2), normalScale: n2(0.35), map: once('csuede', () => grey(relief('suede'), 512, h => 0.72 + h * 0.36, true)), sheen: 1, sheenRoughness: 0.42, sheenColor: lift(hex, 0.3) });
      case 'perforated': return phy({ color: hex, roughness: 0.52, normalMap: once('nperf', () => normals(once('hperf', RELIEF.perf), 512, 1.6)), normalScale: n2(0.6), map: once('cperf', () => grey(once('hperf', RELIEF.perf), 512, h => h < -1 ? 0.05 : h < 0.02 ? 0.55 : 1, true)), specularIntensity: 0.8 });
      case 'fabric': return phy({ color: hex, roughness: 1, specularIntensity: 0.2, normalMap: nmap('cloth', 2), normalScale: n2(0.8), map: once('ccloth', () => grey(relief('cloth'), 512, h => 0.6 + h * 0.5, true)), sheen: 0.4, sheenRoughness: 0.7, sheenColor: lift(hex, 0.2) });
      case 'vinyl': return phy({ color: hex, roughness: 0.4, normalMap: nmap('leather', 1.7), normalScale: n2(0.22), clearcoat: 0.35, clearcoatRoughness: 0.35 });
      case 'carpet': return std({ color: hex, roughness: 1, normalMap: nmap('carpet', 2.4), normalScale: n2(1), map: once('ccarpet', () => grey(relief('carpet'), 512, h => 0.45 + h * 0.42, true)) });
      case 'headliner': return std({ color: hex, roughness: 1, normalMap: nmap('knit', 1.4), normalScale: n2(0.4) });
      case 'carbon': return phy({ color: '#ffffff', roughness: 0.42, metalness: 0.35, map: once('cweave', () => { const n = 32; return color(512, (u, v) => { const x = u * n, y = v * n, over = (Math.floor(x) + Math.floor(y)) % 4 < 2, q = Math.sin((over ? x : y) % 1 * Math.PI), k = (over ? 30 : 13) + q * (over ? 26 : 12) + Math.abs(Math.sin((over ? y : x) * Math.PI * 7)) * 5; return [k, k, k * 1.06]; }); }), normalMap: nmap('weave', 1.2), normalScale: n2(0.35), clearcoat: 1, clearcoatRoughness: 0.03 });
      case 'wood': return phy({ color: '#ffffff', roughness: 0.5, map: once('cwood', () => { const r = rings(); return color(512, (u, v) => { const k = r(u, v); return [58 + k * 78, 31 + k * 46, 15 + k * 25]; }); }), clearcoat: 1, clearcoatRoughness: 0.06 });
      case 'aluminum': return std({ color: '#a2a6ac', metalness: 1, roughness: 0.52, roughnessMap: once('rbrushed', () => grey(relief('brushed'), 512, h => 0.6 + h * 0.5)), normalMap: nmap('brushed', 0.5), normalScale: n2(0.25) });
      case 'chrome': return std({ color: '#dfe2e6', metalness: 1, roughness: 0.12 });
      case 'darkmetal': return std({ color: '#4a4d52', metalness: 1, roughness: 0.34 });
      case 'piano': return phy({ color: '#050506', roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.03 });
      case 'matte': return std({ color: hex === '#ffffff' ? '#1f2023' : hex, roughness: 0.85, normalMap: nmap('plastic', 1.5), normalScale: n2(0.2) });
      case 'rubber': return std({ color: hex === '#ffffff' ? '#101113' : hex, roughness: 0.92, normalMap: nmap('plastic', 1.5), normalScale: n2(0.5) });
      case 'webbing': return std({ color: hex, roughness: 0.75, normalMap: nmap('cloth', 2), normalScale: n2(0.5) });
      case 'glass': return phy({ color: '#0a0c0e', roughness: 0.03, transparent: true, opacity: 0.1, depthWrite: false, clearcoat: 1, clearcoatRoughness: 0.02 });
    }
    return std({ color: hex, roughness: 0.7 });
  }

  return { setThree: t => { T = t; }, make, once, noise, cells, field, normals, grey, color, texture, random };
})();

/* ---------- drawing a frame ---------- */

const Pipeline3D = (() => {
  let L = null;
  // the extra passes come from the same place as three.js and are optional: without them the plain picture is shown
  function lib() {
    L = L || Promise.all(['GTAOPass', 'UnrealBloomPass', 'OutputPass'].map(n => import(`three/addons/postprocessing/${n}.js`))).then(m => Object.assign({}, ...m)).catch(() => null);
    return L;
  }

  // q: { ao, bloom, samples, aoScale, extra: a pass with render(src, main, camera, w, h) -> target }
  function create(T, renderer, addons) {
    let w = 0, h = 0, main = null, flat = null, ao = null, bloom = null, out = null, q = { ao: true, bloom: 0.25, samples: 4, aoScale: 0.5, radius: 0.35 };

    function build() {
      dispose();
      main = new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, samples: q.samples, depthTexture: new T.DepthTexture(w, h) });
      flat = new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, depthBuffer: false });
      out = new addons.OutputPass();
      out.renderToScreen = true;
      if (q.ao) {
        const a = Math.max(2, Math.round(w * q.aoScale)), b = Math.max(2, Math.round(h * q.aoScale));
        ao = new addons.GTAOPass(new T.Scene(), new T.PerspectiveCamera(), a, b);
        ao.setGBuffer(main.depthTexture, undefined);
        ao.updateGtaoMaterial({ radius: q.radius, distanceExponent: 1.4, thickness: 1, scale: 1.15, samples: 12, distanceFallOff: 1, screenSpaceRadius: false });
        ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, radiusExponent: 1, rings: 2, samples: 12 });
      }
      if (q.bloom) bloom = new addons.UnrealBloomPass(new T.Vector2(w >> 1, h >> 1), q.bloom, 0.55, 1.15);
    }

    function dispose() {
      if (main) { main.depthTexture.dispose(); main.dispose(); flat.dispose(); out.dispose(); }
      if (ao) { ao.normalRenderTarget.depthTexture.dispose(); ao.dispose(); }
      if (bloom) bloom.dispose();
      main = flat = ao = bloom = out = null;
    }

    function render(scene, camera) {
      const s = renderer.getDrawingBufferSize(new T.Vector2());
      if (!addons) { renderer.setRenderTarget(null); renderer.render(scene, camera); return; }
      if (s.x !== w || s.y !== h || !main) { w = Math.max(2, s.x); h = Math.max(2, s.y); build(); }
      const auto = renderer.autoClear;
      renderer.setRenderTarget(main);
      renderer.clear();
      renderer.render(scene, camera);
      const calls = renderer.info.render.calls, tris = renderer.info.render.triangles;
      let src = main;
      if (ao) { ao.camera = camera; ao.render(renderer, flat, main); src = flat; }
      if (q.extra) src = q.extra.render(src, main, camera, w, h);
      renderer.autoClear = false;
      if (bloom) bloom.render(renderer, null, src);     // adds the glow to src
      out.render(renderer, null, src);
      renderer.autoClear = auto;
      renderer.setRenderTarget(null);
      render.calls = calls; render.tris = tris;
    }

    return { render, dispose, set: o => { q = { ...q, ...o }; if (main) build(); }, glow: v => { if (bloom) bloom.strength = v; }, stats: () => ({ calls: render.calls, tris: render.tris }) };
  }

  return { lib, create };
})();
