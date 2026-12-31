/* ============================================================
   3D VIEWER
   Shows the car as real geometry and changes that geometry live.
     mount()   loads one car (Car3D for a real model, Body3D otherwise)
     apply()   compares the build with what is on screen and swaps only
               the parts, wheels, paint and lights that changed
     view()    camera presets, focus() moves to the part being edited
   Every part sits in a slot; a slot holds one part, so a new choice
   always removes the old one.
   ============================================================ */

const Viewer3D = (() => {
  let T = null, renderer = null, scene = null, camera = null, controls = null, box = null, ro = null;
  let token = 0, abort = null, handlers = {};
  let car = null, cfg = null, def = null, extra = {}, bg = 'showroom', bgNow = '';
  let model = null, c = null, M = null, U = null, root = null, bodyG = null, ready = false;
  let slots = {}, corners = [], stage = {}, cabin = null, cabinSig = '', inside = null, spinning = false;
  let pipe = null, lent = false;
  let raf = 0, dirty = true, move = null, last = 0, current = 'front34';

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lin = hex => new T.Color(hex);

  /* ---------- surfaces ---------- */

  const FINISH = {
    gloss: { m: 0.0, r: 0.3, c: 1, cr: 0.03 },
    metallic: { m: 0.6, r: 0.34, c: 1, cr: 0.03 },
    pearl: { m: 0.35, r: 0.3, c: 1, cr: 0.03, ir: 1 },
    satin: { m: 0.3, r: 0.46, c: 0, cr: 0.4 },
    matte: { m: 0.05, r: 0.82, c: 0, cr: 0.5 },
    chrome: { m: 1, r: 0.04, c: 0, cr: 0 },
    carbon: { m: 0.2, r: 0.42, c: 1, cr: 0.04 }
  };

  function canvas(w, h, draw) {
    const k = document.createElement('canvas');
    k.width = w; k.height = h;
    draw(k.getContext('2d'), w, h);
    const t = new T.CanvasTexture(k);
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.anisotropy = 8;
    return t;
  }

  const meshTex = () => canvas(128, 128, (g, w) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, w);
    g.strokeStyle = '#fff'; g.lineWidth = 5;
    for (let i = -8; i <= 16; i++) for (const s of [1, -1]) { g.beginPath(); g.moveTo(i * 16, 0); g.lineTo(i * 16 + s * w, w); g.stroke(); }
  });

  function drawPlate(text) {
    const k = document.createElement('canvas');
    k.width = 512; k.height = 113;
    const g = k.getContext('2d');
    g.fillStyle = '#f4f4f0'; g.fillRect(0, 0, 512, 113);
    g.strokeStyle = '#15171a'; g.lineWidth = 5; g.strokeRect(5, 5, 502, 103);
    g.fillStyle = '#15171a'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '700 82px Rajdhani, "Arial Narrow", sans-serif';
    g.fillText(text, 256, 62, 460);
    const t = new T.CanvasTexture(k);
    t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }

  function drawNumber(text) {
    const k = document.createElement('canvas');
    k.width = k.height = 256;
    const g = k.getContext('2d');
    g.fillStyle = '#fff'; g.beginPath(); g.arc(128, 128, 122, 0, 7); g.fill();
    g.fillStyle = '#0d0f12'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '700 170px Rajdhani, "Arial Narrow", sans-serif';
    g.fillText(text, 128, 138, 190);
    const t = new T.CanvasTexture(k);
    t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }

  // values shared by every body and paint shader of the car
  function uniforms() {
    return {
      uClipF: { value: new T.Vector3(1e3, 0, 0) }, uClipR: { value: new T.Vector3(-1e3, 0, 0) }, uClipW: { value: new T.Vector3(-1e3, 1e3, 0) }, uMir: { value: new T.Vector4() }, uMirZ: { value: 99 },
      uPaint: { value: new T.Color() }, uPaintOn: { value: 0 }, uCarbon: { value: 0 }, uFlake: { value: 0 },
      uLiv: { value: 0 }, uLivCol: { value: new T.Color() }, uNum: { value: null }, uNumOn: { value: 0 },
      uDim: { value: new T.Vector4() }, uLine: { value: new T.Vector4() }, uDoor: { value: new T.Vector3() }, uHood: { value: new T.Vector3() },
      uLampF: { value: new T.Vector4(0, 0, 0, 0) }, uLampR: { value: new T.Vector4(0, 0, 0, 0) }, uLampFx: { value: new T.Vector4(1, 1, 0, 0) }, uLampCol: { value: new T.Color() }, uIn: { value: new T.Vector4(9, 9, 0, 0) }, uInY: { value: 0 }, uHole: { value: [new T.Vector3(), new T.Vector3()] }
    };
  }

  const GLSL_HEAD = `
    varying vec3 vCar; varying vec3 vCarN;
    uniform vec3 uClipF, uClipR, uClipW; uniform vec4 uMir; uniform float uMirZ;
    uniform vec4 uLampF, uLampR, uLampFx, uIn; uniform vec3 uLampCol, uHole[2]; uniform float uInY; float tlIn = 0.0;`;
  const GLSL_CLIP = `
    if (uClipF.z > 0.5 && vCar.x > uClipF.x && vCar.y < uClipF.y) discard;
    if (uClipR.z > 0.5 && vCar.x < uClipR.x && vCar.y < uClipR.y) discard;
    if (uClipW.z > 0.0 && vCar.y > uClipW.y && (vCar.x < uClipW.x || vCar.x < uClipW.x + 0.3 && vCar.y > uClipW.y + 0.04 && abs(vCar.z) > uClipW.z)) discard;   // end plates reach further forward
    if (abs(vCar.z) > uMirZ && vCar.x > uMir.x && vCar.x < uMir.y && vCar.y > uMir.z && vCar.y < uMir.w) discard;`;
  // with a built cabin: leftovers of the model's own one make room, and from the driver's seat the bare shell is lined with dark trim
  const GLSL_IN = `
    if (uIn.w > 0.5 && vCar.x > uHole[0].x && vCar.x < uHole[1].x && vCar.y > uHole[0].y && vCar.y < uHole[1].y && abs(vCar.z) < uHole[1].z - max(0.0, vCar.y - uHole[0].z) * 0.9) discard;
    if (uIn.w > 1.5 && vCar.x > uIn.x && vCar.x < uIn.y + (vCar.y < uInY - 0.1 ? 0.4 : 0.0) && (abs(vCar.z) < uIn.z || vCar.y < uInY)) { tlIn = 1.0; diffuseColor.rgb = vec3(0.012); }`;
  // lamps painted into the body texture: tint that area
  const GLSL_LAMP = `
    { float az = abs(vCar.z);
      vec4 b = vCar.x > 0.0 ? uLampF : uLampR;
      float in1 = step(b.x, az) * step(az, b.y) * step(b.z, vCar.y) * step(vCar.y, b.w);
      if (in1 > 0.5) { if (vCar.x > 0.0) diffuseColor.rgb *= uLampFx.x; else diffuseColor.rgb = mix(diffuseColor.rgb * uLampFx.y, uLampCol, uLampFx.z); } }`;
  const GLSL_PAINT_HEAD = `
    uniform vec3 uPaint, uLivCol, uRef; uniform float uPaintOn, uCarbon, uFlake, uTex, uLiv, uNumOn; uniform sampler2D uNum;
    uniform vec4 uDim, uLine; uniform vec3 uDoor, uHood;
    float tlLum(vec3 c) { return dot(c, vec3(0.3, 0.59, 0.11)); }
    float tlEdge(float d) { float w = fwidth(d) + 1e-5; return smoothstep(-w, w, d); }
    float tlBand(float v, float a, float b) { return tlEdge(v - a) * tlEdge(b - v); }`;
  const GLSL_PAINT = `
    vec3 tlC = diffuseColor.rgb; float tlK = 1.0, tlShade = 1.0;
    if (uTex > 0.5) {
      float lc = tlLum(tlC), lr = tlLum(uRef);
      float ch = distance(tlC / (lc + 0.015), uRef / (lr + 0.015));
      tlK = lr < 0.03 ? 1.0 - smoothstep(0.05, 0.16, lc) : (1.0 - smoothstep(0.5, 1.1, ch)) * smoothstep(0.1, 0.4, lc / lr);
      tlShade = lr < 0.03 ? 1.0 : clamp(lc / lr, 0.0, 1.35);
    }
    vec3 tlP = mix(tlC, uPaint * tlShade, uPaintOn * tlK);
    vec3 an = abs(normalize(vCarN));
    float tlSide = step(0.62, an.z), tlTop = 1.0 - step(0.75, an.z), tlL = 0.0;
    if (uLiv > 0.5) {
      float x = (vCar.x - uDim.x) / (uDim.y - uDim.x), y = vCar.y, az = abs(vCar.z);
      if (uLiv < 1.5) tlL = tlSide * max(tlBand(y, uLine.x + 0.10, uLine.x + 0.22), tlBand(y, uLine.x + 0.045, uLine.x + 0.07));
      else if (uLiv < 2.5) tlL = tlTop * tlBand(az, 0.09, 0.33);
      else if (uLiv < 3.5) tlL = tlEdge(y - uLine.y);
      else if (uLiv < 4.5) tlL = tlEdge(uLine.x + 0.15 - y);
      else if (uLiv < 5.5) { vec2 q = floor(vec2(vCar.x, y - uLine.x) / 0.075); tlL = tlSide * tlBand(y, uLine.x + 0.075, uLine.x + 0.3) * mod(q.x + q.y, 2.0); }
      else {
        float t = uDim.y - vCar.x, v = mix(y - uLine.x, az, 1.0 - tlSide);
        float w = 0.0;
        for (int i = 0; i < 4; i++) { float f = float(i), row = 0.13 * f + 0.06 + 0.03 * sin(t * 5.0 + f * 1.7), len = 1.5 + 0.55 * sin(f * 2.4 + 1.0), th = 0.075 * (1.0 - smoothstep(0.25, len, t)) ; w = max(w, tlEdge(th - abs(v - row - 0.05 * t))); }
        tlL = max(w, tlEdge(0.42 + 0.08 * sin(v * 28.0) - t));
      }
    }
    tlP = mix(tlP, uLivCol * mix(1.0, tlShade, 0.6), tlL * tlK);
    if (uNumOn > 0.5) {
      vec2 q = vec2(9.0);
      if (tlSide > 0.5) q = vec2((vCar.x - uDoor.x) * sign(vCar.z), vCar.y - uDoor.y) / uDoor.z;
      else if (vCar.x > uHood.x - uHood.z && vCar.y > uLine.x && vCar.y < uLine.y) q = vec2(vCar.z, -(uHood.x - vCar.x) * -1.0) / uHood.z * vec2(1.0, -1.0);
      if (abs(q.x) < 0.5 && abs(q.y) < 0.5) { vec4 n = texture2D(uNum, q + 0.5); tlP = mix(tlP, n.rgb, n.a * tlK); }
    }
    if (uCarbon > 0.5) {
      vec2 p = an.y > an.x && an.y > an.z ? vCar.xz : an.z > an.x ? vCar.xy : vCar.zy;
      vec2 q = p / 0.0125, i = floor(q), f = fract(q);
      float over = step(mod(i.x + i.y, 4.0), 1.5), g = over > 0.5 ? f.x : f.y, far = clamp(fwidth(q.x) + fwidth(q.y), 0.0, 1.0);
      float v = mix((over > 0.5 ? 0.032 : 0.011) * (0.45 + 1.1 * sin(g * 3.14159)), 0.018, far);
      tlP = mix(tlP, mix(vec3(v), tlP, tlL), tlK);
    }
    if (uFlake > 0.0) {   // tiny aluminium flakes in the lacquer, gone where they would only flicker
      vec3 q = vCar * 900.0; float near = 1.0 - smoothstep(0.35, 1.3, length(fwidth(q))), h = fract(sin(dot(floor(q), vec3(12.9898, 78.233, 37.719))) * 43758.5453);
      tlP *= 1.0 + uFlake * near * (h * h * 1.6 - 0.45) * tlK;
    }
    diffuseColor.rgb = tlP;`;

  // o.paint: takes the paint color and livery; o.ref: main color of a painted texture
  function patch(mat, o = {}) {
    const own = o.paint ? { uTex: { value: o.ref ? 1 : 0 }, uRef: { value: o.ref || new T.Color(1, 1, 1) } } : {};
    const shared = U;
    mat.onBeforeCompile = s => {
      Object.assign(s.uniforms, shared, own);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCar; varying vec3 vCarN;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCar = position; vCarN = normal;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>' + GLSL_HEAD + (o.paint ? GLSL_PAINT_HEAD : ''))
        .replace('#include <color_fragment>', '#include <color_fragment>' + (o.clip === false ? '' : GLSL_CLIP) + (o.paint ? GLSL_PAINT : '') + (o.clip === false ? '' : GLSL_LAMP + (o.glass ? '' : GLSL_IN)))
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nif (tlIn > 0.5) { roughnessFactor = 0.9; metalnessFactor = 0.0; }')
        .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\nif (tlIn > 0.5) material.clearcoat = 0.0;\n#endif');
    };
    mat.customProgramCacheKey = () => 'tl' + (o.paint ? 'p' : '') + (o.glass ? 'g' : '') + (o.clip === false ? 'n' : 'c');
    return mat;
  }

  // the materials every part is made of
  function palette() {
    const std = o => new T.MeshStandardMaterial(o), two = T.DoubleSide, S = Surface3D.make, tuned = (m, o) => { for (const [k, v] of Object.entries(o)) m[k] && m[k].isColor ? m[k].set(v) : m[k] = v; return m; };
    const m = {
      paint: patch(new T.MeshPhysicalMaterial({ side: two }), { paint: true, clip: false }),
      black: tuned(S('plastic', '#101113'), { roughness: 0.5 }),
      carbon: S('carbon'),
      mesh: std({ color: '#0c0d0f', roughness: 0.5, metalness: 0.6, alphaMap: meshTex(), alphaTest: 0.5, side: two }),
      metal: std({ color: '#c9cdd2', roughness: 0.25, metalness: 1, side: two }),
      void: std({ color: '#030304', roughness: 1, side: two }),
      tip: std({ color: '#d9dde2', roughness: 0.12, metalness: 1, side: two }),
      plate: std({ color: '#ffffff', roughness: 0.5 }),
      drl: std({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: 2.2 }),
      lampFront: std({ color: '#e8ecf0', roughness: 0.1, metalness: 0.3, emissive: '#000000', side: two }),
      lampRear: std({ color: '#7a0a10', roughness: 0.2, emissive: '#ff1a2e', emissiveIntensity: 0.9, side: two }),
      flap: S('rubber', '#141518'),
      tow: std({ color: '#d4111b', roughness: 0.4, metalness: 0.2 }),
      tire: S('rubber', '#1a1b1d'),
      rubberDark: std({ color: '#08090a', roughness: 0.95, side: two }),
      whitewall: std({ color: '#e9e8e2', roughness: 0.7, side: two }),
      rim: new T.MeshPhysicalMaterial({ color: '#c9ced3', roughness: 0.28, metalness: 0.75, clearcoat: 0.6, side: two }),
      polish: std({ color: '#e6eaee', roughness: 0.08, metalness: 1, side: two }),
      disc: tuned(S('aluminum'), { color: '#8b9096', roughness: 0.55 }),
      ceramic: std({ color: '#4c4f54', roughness: 0.55, metalness: 0.4, side: two }),
      caliper: std({ color: '#55595f', roughness: 0.35, metalness: 0.2, side: two })
    };
    return m;
  }

  /* ---------- scene ---------- */

  const WORLD = {
    showroom: { top: '#10141a', hor: '#49515c', floor: '#59616c', rough: 0.4, key: '#fffaf2', keyI: 2.6, amb: 0.85, exp: 1.05, boxes: [['#ffffff', 9, 0, 6, 0, 7, 0.1, 3], ['#dfeaff', 5, 0, 2.6, 7, 9, 2.4, 0.1], ['#fff1e0', 5, 0, 2.6, -7, 9, 2.4, 0.1], ['#ffffff', 4, 8, 2.4, 0, 0.1, 2, 5]] },
    garage: { top: '#2a2724', hor: '#67645e', floor: '#77736c', rough: 0.62, key: '#fff0d8', keyI: 2.4, amb: 0.95, exp: 1.02, boxes: [['#fff3d8', 13, 0, 5, 2, 8, 0.1, 0.4], ['#fff3d8', 13, 0, 5, -2, 8, 0.1, 0.4], ['#ffd9a0', 3, 0, 2, 7, 6, 2, 0.1], ['#b9d4ff', 3, -8, 2, 0, 0.1, 2, 5]] },
    night: { top: '#04060d', hor: '#1a2340', floor: '#2a3042', rough: 0.3, key: '#c4d3ff', keyI: 1.5, amb: 0.75, exp: 1.15, boxes: [['#ff2d95', 7, 0, 2, 7, 10, 0.7, 0.1], ['#00c8ff', 7, 0, 2.4, -7, 10, 0.7, 0.1], ['#cfdcff', 6, 0, 6, 0, 6, 0.1, 1.2], ['#7c3aed', 4, 8, 2, 0, 0.1, 1, 6]] },
    track: { top: '#3d77b8', hor: '#c5d9ea', floor: '#5c6064', rough: 0.9, key: '#fff8ea', keyI: 3.4, amb: 1.0, exp: 0.92, boxes: [['#fffaf0', 30, 5, 7, 4, 1.4, 1.4, 1.4]] },
    sunset: { top: '#4a4578', hor: '#eab597', floor: '#8a8280', rough: 0.7, key: '#ffcf9f', keyI: 3.0, amb: 0.95, exp: 1.08, boxes: [['#ff9b50', 14, 8, 1.6, 4, 0.1, 1.2, 7], ['#8f7dff', 2, -8, 3, 0, 0.1, 4, 9]] }
  };

  function gradient(top, hor) {
    const a = lin(top), b = lin(hor), g = new T.SphereGeometry(40, 32, 24), p = g.attributes.position, col = new Float32Array(p.count * 3), k = new T.Color();
    for (let i = 0; i < p.count; i++) { k.copy(b).lerp(a, Math.pow(clamp(p.getY(i) / 40, 0, 1), 0.55)); col.set([k.r, k.g, k.b], i * 3); }
    g.setAttribute('color', new T.BufferAttribute(col, 3));
    return new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide, fog: false, depthWrite: false }));
  }

  function setWorld(name) {
    if (!renderer || bgNow === name) return;
    bgNow = name;
    const w = WORLD[name] || WORLD.showroom;
    for (const o of [stage.sky, stage.floor]) if (o) { scene.remove(o); o.geometry.dispose(); o.material.dispose(); }
    // reflections: a small room with light panels, blurred by PMREM
    const room = new T.Scene(), dome = gradient(w.top, w.hor);
    room.add(dome);
    const gnd = new T.Mesh(new T.CircleGeometry(38, 24).rotateX(-Math.PI / 2).translate(0, -0.6, 0), new T.MeshBasicMaterial({ color: lin(w.floor).multiplyScalar(0.45) }));
    room.add(gnd);
    const junk = [dome, gnd];
    for (const [col, I, x, y, z, a, b, d] of w.boxes) { const m = new T.Mesh(new T.BoxGeometry(a, b, d).translate(x, y, z), new T.MeshBasicMaterial({ color: lin(col).multiplyScalar(I) })); room.add(m); junk.push(m); }
    const pm = new T.PMREMGenerator(renderer), rt = pm.fromScene(room, 0.03);
    if (stage.env) stage.env.dispose();
    stage.env = rt;
    scene.environment = rt.texture;
    scene.environmentIntensity = w.amb;
    pm.dispose();
    junk.forEach(o => { o.geometry.dispose(); o.material.dispose(); });

    stage.sky = gradient(w.top, w.hor);
    stage.sky.renderOrder = -10;
    const track = name === 'track' || name === 'sunset';
    const tex = canvas(512, 512, (g, s) => {
      g.fillStyle = '#fff'; g.fillRect(0, 0, s, s);
      for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * (track ? 0.16 : 0.05)})`; g.fillRect(Math.random() * s, Math.random() * s, 2, 2); }
      if (name === 'garage') { g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 3; g.strokeRect(0, 0, s, s); }
      if (track) { g.fillStyle = 'rgba(255,255,255,1)'; g.fillRect(0, 0, s * 0.5, 0); }
    });
    tex.colorSpace = T.SRGBColorSpace;
    tex.repeat.set(20, 20);
    stage.floor = new T.Mesh(new T.CircleGeometry(38, 48).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ color: w.floor, map: tex, roughness: w.rough, metalness: 0.05 }));
    stage.floor.receiveShadow = true;
    scene.add(stage.sky, stage.floor);
    scene.fog = new T.Fog(w.hor, 9, 34);
    stage.sun.color.set(w.key);
    stage.sun.intensity = w.keyI;
    renderer.toneMappingExposure = w.exp;
    dirty = true;
  }

  async function initScene(container) {
    const L = await Car3D.lib();
    T = L.T;
    Parts3D.setThree(T);
    Surface3D.setThree(T);
    if (renderer) { if (renderer.domElement.parentNode !== container) container.appendChild(renderer.domElement); return; }
    renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });   // throws without WebGL
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    renderer.toneMapping = T.NeutralToneMapping;
    pipe = Pipeline3D.create(T, renderer, await Pipeline3D.lib());
    const el = renderer.domElement;
    el.setAttribute('role', 'img');
    el.tabIndex = 0;
    container.appendChild(el);
    scene = new T.Scene();
    camera = new T.PerspectiveCamera(32, 16 / 9, 0.03, 90);
    camera.position.set(5, 2, 5);
    controls = new L.OrbitControls(camera, el);
    Object.assign(controls, { enableDamping: true, dampingFactor: 0.08, enablePan: false, minDistance: 1.6, maxDistance: 12, maxPolarAngle: Math.PI * 0.496 });
    el.style.touchAction = 'pan-y';      // sideways turns the car, up and down still scrolls the page
    controls.addEventListener('start', () => { move = null; });
    controls.addEventListener('change', () => { dirty = true; });
    el.addEventListener('keydown', e => {
      const k = { ArrowLeft: [12, 0], ArrowRight: [-12, 0], ArrowUp: [0, -6], ArrowDown: [0, 6], '+': 'in', '=': 'in', '-': 'out' }[e.key];
      if (!k || lent) return;
      e.preventDefault();
      if (typeof k === 'string') zoom(k === 'in' ? 0.85 : 1.18);
      else if (inside) cabinMove(k[0], -k[1]);
      else turn(k[0], k[1]);
    });
    el.addEventListener('webglcontextlost', e => { e.preventDefault(); if (handlers.onError) handlers.onError('webgl'); });
    stage.sun = new T.DirectionalLight('#fff', 2);
    stage.sun.position.set(3.4, 6.5, 3.8);
    stage.sun.castShadow = true;
    stage.sun.shadow.mapSize.set(2048, 2048);
    Object.assign(stage.sun.shadow.camera, { left: -3.6, right: 3.6, top: 3.6, bottom: -3.6, near: 1, far: 16 });
    stage.sun.shadow.bias = -0.0022;   // no normalBias: thin part sheets are lit from both sides
    stage.sun.shadow.radius = 5;
    stage.fill = new T.DirectionalLight('#cfe0ff', 0.5);
    stage.fill.position.set(-4, 3, -4);
    scene.add(stage.sun, stage.fill);
    ro = new ResizeObserver(resize);
    ro.observe(container);
    box = container;
    resize();
    loop(0);
  }

  function resize() {
    if (lent || !renderer || !box) return;
    const w = box.clientWidth, h = box.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    dirty = true;
  }

  // draws only when something changed, so an idle page costs nothing
  function loop(t) {
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.05, (t - last) / 1000);
    last = t;
    if (lent || !renderer || !box || !box.clientWidth) return;
    if (move) stepMove(t);
    controls.update();
    if (spinning && ready && !inside) {
      for (const k of corners) k.spin.rotation.z -= dt * 14 * k.dir;
      stage.floor.material.map.offset.x += dt * 1.6;
      dirty = true;
    }
    if (!dirty) return;
    dirty = false;
    facing();
    pipe.render(scene, camera);
  }

  function facing() {
    if (stage.glow) for (const o of stage.glow.children) if (o.userData.face) o.visible = o.userData.on && (camera.position.x - o.position.x) * o.userData.face > 0.25;
  }

  /* ---------- camera ---------- */

  // direction from the car to the camera, x = front, z = right side
  const VIEWS = {
    front: [1, 0.13, 0], rear: [-1, 0.16, 0], left: [0, 0.1, -1], right: [0, 0.1, 1],
    front34: [0.82, 0.3, 0.86], rear34: [-0.84, 0.32, 0.86], top: [0.0001, 1, 0]
  };
  // the part being edited: view direction, where to look (car lengths from the middle, heights), zoom
  const FOCUS = {
    front: [[1, 0.2, 0.55], [0.36, 0.4], 0.62], drl: 'front', headlights: 'front', headColor: 'front', housing: 'front', drlColor: 'front', intercooler: 'front',
    rear: [[-1, 0.2, 0.5], [-0.36, 0.4], 0.62], taillights: 'rear', tips: [[-1, 0.1, 0.4], [-0.4, 0.25], 0.5], tipFinish: 'tips', exhaust: 'tips',
    skirts: [[0.12, 0.12, 1], [0, 0.3], 0.8], fenders: 'front34', hood: [[1, 0.75, 0.35], [0.25, 0.6], 0.7],
    spoiler: [[-0.9, 0.42, 0.62], [-0.32, 0.65], 0.7], roofAcc: [[0.75, 0.65, 0.8], [0, 0.8], 0.85],
    wheelStyle: [[0.32, 0.12, 1], [0.2, 0.3], 0.55], rimSize: 'wheelStyle', rimColor: 'wheelStyle', tires: 'wheelStyle', caliper: [[0.25, 0.06, 1], 'wheel', 0.3], brakes: 'caliper', rotor: 'caliper',
    wheelRear: [[-0.32, 0.12, 1], [-0.2, 0.3], 0.55], stagger: 'wheelRear', rimFinish: 'wheelStyle', mirrors: [[0.75, 0.3, 0.8], [0.08, 0.68], 0.45], canards: 'front',
    rideHeight: 'right', suspension: 'right', towhook: 'front', mudflaps: [[0.5, 0.15, 1], [0, 0.3], 0.8],
    underglow: [[0.8, 0.12, 0.95], [0, 0.3], 1], underglowColor: 'underglow', plate: 'front', tint: 'right', raceNumber: 'right'
  };

  function pose(dir, tx = 0, ty = null, zoomBy = 1) {
    const b = model.spec.box, L = b.x1 - b.x0, mid = (b.x0 + b.x1) / 2, d = new T.Vector3(...dir).normalize();
    const target = new T.Vector3(mid + tx * L, ty === null ? b.h * 0.43 : ty * b.h, 0);
    // how wide and tall the car looks from there decides the distance
    const wide = Math.abs(d.z) * L + Math.abs(d.x) * b.w * 2, tall = b.h + Math.abs(d.y) * L * 0.5;
    const v = Math.tan(camera.fov * Math.PI / 360), dist = Math.max(wide / 2 / (v * camera.aspect), tall / 2 / v) * 1.1 + Math.abs(d.x) * L * 0.42 + Math.abs(d.z) * b.w * 0.8;
    return { target, pos: target.clone().addScaledVector(d, dist * zoomBy) };
  }

  function go(to, ms = 850) {
    if (!to) return;
    if (!ms || matchMedia('(prefers-reduced-motion: reduce)').matches) { camera.position.copy(to.pos); controls.target.copy(to.target); controls.update(); dirty = true; move = null; return; }
    const s = new T.Spherical(), a = new T.Spherical().setFromVector3(camera.position.clone().sub(controls.target)), b = s.setFromVector3(to.pos.clone().sub(to.target)).clone();
    // go around the car the short way, never through it
    while (b.theta - a.theta > Math.PI) b.theta -= 2 * Math.PI;
    while (b.theta - a.theta < -Math.PI) b.theta += 2 * Math.PI;
    move = { a, b, t0: controls.target.clone(), t1: to.target, start: performance.now(), ms };
  }

  function stepMove() {
    const k = clamp((performance.now() - move.start) / move.ms, 0, 1), e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2, { a, b } = move;
    const s = new T.Spherical(a.radius + (b.radius - a.radius) * e, a.phi + (b.phi - a.phi) * e, a.theta + (b.theta - a.theta) * e);
    controls.target.lerpVectors(move.t0, move.t1, e);
    camera.position.setFromSpherical(s).add(controls.target);
    dirty = true;
    if (k >= 1) move = null;
  }

  function view(name, ms) {
    if (!ready || inside || !VIEWS[name]) return;
    current = name;
    go(pose(VIEWS[name]), ms);
  }

  function focus(key) {
    if (!ready || inside) return;
    let f = FOCUS[key];
    while (typeof f === 'string' && FOCUS[f]) f = FOCUS[f];
    if (!f) return;
    if (typeof f === 'string') return view(f);
    const w = f[1] === 'wheel', b = model.spec.box;
    const p = pose(f[0], w ? (model.spec.f.x - (b.x0 + b.x1) / 2) / (b.x1 - b.x0) : f[1][0], w ? model.spec.f.y / b.h : f[1][1], f[2]);
    if (w) { p.pos.z += b.w * 0.8; p.target.z = b.w * 0.8; }
    current = 'part';
    go(p);
  }

  function zoom(k) {
    if (!ready || inside) return;
    const d = camera.position.clone().sub(controls.target), r = clamp(d.length() * k, controls.minDistance, controls.maxDistance);
    go({ target: controls.target.clone(), pos: controls.target.clone().addScaledVector(d.normalize(), r) }, 220);
  }

  function turn(yaw, pitch) {
    const s = new T.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
    s.theta += yaw * Math.PI / 180;
    s.phi = clamp(s.phi + pitch * Math.PI / 180, 0.05, controls.maxPolarAngle);
    go({ target: controls.target.clone(), pos: new T.Vector3().setFromSpherical(s).add(controls.target) }, 200);
  }

  /* ---------- loading a car ---------- */

  function trash(o) {
    if (!o) return;
    if (o.parent) o.parent.remove(o);
    o.traverse(n => { if (n.geometry) n.geometry.dispose(); });
  }
  function trashMat(m) {
    for (const v of Object.values(m)) if (v && v.isTexture && !v.userData.keep) v.dispose();
    m.dispose();
  }

  function trashCabin() {
    if (cabin) { cabin.traverse(n => { if (n.material) trashMat(n.material); }); trash(cabin); cabin = null; }
  }

  function unload() {
    trashCabin();
    if (root) trash(root);
    if (model) for (const e of model.mats) { trashMat(e.mat); if (e.src !== e.mat) trashMat(e.src); }
    if (M) Object.values(M).forEach(trashMat);
    if (U && U.uNum.value) U.uNum.value.dispose();
    root = model = c = M = U = null;
    slots = {}; corners = []; cabinSig = ''; ready = false; inside = null;
    if (stage.glow) { trash(stage.glow); stage.glow = null; }
  }

  function destroy() {
    if (lent) giveBack();
    token++;
    if (abort) abort.abort();
    abort = null;
    if (T) unload();
  }

  /* the car is a database entry; h: { onProgress, onReady(info), onError(kind) } */
  async function mount(container, theCar, h = {}) {
    destroy();
    handlers = h;
    const my = token, ctl = abort = new AbortController();
    try {
      await initScene(container);
    } catch (e) {
      if (my === token && h.onError) h.onError(/webgl|context/i.test(String(e)) ? 'webgl' : 'network');
      return;
    }
    if (my !== token) return;
    setWorld(bg);
    car = theCar;
    const entry = Vehicles3D.find(car);
    let built = null, note = null;
    if (entry) {
      try { built = await Car3D.build(entry, car, p => { if (my === token && h.onProgress) h.onProgress(p, entry.size); }, ctl.signal); }
      catch (e) { if (my !== token) return; console.warn('3D model failed to load, using the generated body:', e); note = 'offline'; }
    }
    if (my !== token) return;
    try {
      model = built || Body3D.build(T, { ...car, id: (Vehicles3D.twin(car) || car).id });
      U = uniforms();
      M = palette();
      c = Parts3D.fit(T, model, car);
      c.on = key => Parts3D.replacesBumper(key, slots[key] && slots[key].id);
      assembleCar();
    } catch (e) {
      console.error(e);
      if (h.onError) h.onError('network');
      return;
    }
    ready = true;
    current = 'front34';
    go(pose(VIEWS.front34), 0);
    if (cfg) paintAll();
    dirty = true;
    if (h.onReady) h.onReady({ entry: note ? null : entry, note, generated: !entry || !!note });
  }

  function assembleCar() {
    const { spec } = model;
    root = new T.Group();
    bodyG = new T.Group();
    bodyG.add(model.body);
    root.add(bodyG);
    U.uDim.value.set(spec.box.x0, spec.box.x1, spec.box.h, spec.box.w);
    const sill = c.sill((spec.f.x + spec.r.x) / 2);
    U.uLine.value.set(Math.max(sill, 0.2) + 0.12, c.roof.y - Math.min(0.24, spec.box.h * 0.16), 0, 0);
    U.uDoor.value.set((spec.f.x + spec.r.x) / 2 + 0.1, sill + (spec.box.h * 0.66 - sill) * 0.55, 0.42);
    U.uHood.value.set((c.cowl + c.nose) / 2, 0, 0.42);
    U.uClipF.value.set(c.F.cx, c.F.cut, 0);
    U.uClipR.value.set(c.R.cx, c.R.cut, 0);
    U.uMir.value.set(c.mirror.x0, c.mirror.x1, c.mirror.y0, c.mirror.y1);
    if (spec.wing) U.uClipW.value.set(spec.wing[0], spec.wing[1], 0);
    if (!c.head.known) U.uLampF.value.set(c.head.z0, c.head.z1, c.head.y0, c.head.y1);
    if (!c.tail.known) U.uLampR.value.set(c.tail.z0, c.tail.z1, c.tail.y0, c.tail.y1);

    // uploads without any colors: give trim, chrome and wheels believable ones
    const grey = m => m && !m.map && !m.vertexColors && m.color && Math.min(m.color.r, m.color.g, m.color.b) > 0.45 && Math.max(m.color.r, m.color.g, m.color.b) - Math.min(m.color.r, m.color.g, m.color.b) < 0.08;
    const main = model.mats[(spec.p || [])[0]], rest = model.mats.filter(e => e !== main && e.role !== 'glass' && !(spec.p || []).includes(model.mats.indexOf(e)));
    const pale = !model.generated && !!main && rest.filter(e => grey(e.mat)).length >= rest.length * 0.6;
    model.blank = pale && grey(main.mat);
    for (const e of model.mats) {
      e.src = e.mat;
      const s = e.src;
      if (e.role === 'other' && s.color && !s.map && (pale && grey(s) || /^wire_\d{9}/.test(e.name) || /rubber|t[iy]re|^black/i.test(e.name) && s.color.r > 0.05)) {
        const shiny = /chrom|alum|metal|steel|mirror|rim|wheel/i.test(e.name) && !/tire|tyre/i.test(e.name);
        s.color.set(shiny ? '#c4c8cd' : '#17181b');
        if (s.isMeshStandardMaterial) { s.metalness = shiny ? 0.9 : 0; s.roughness = shiny ? 0.25 : 0.6; }
      }
      if (e.role === 'paint') {
        const tex = !!((s.map || s.vertexColors) && spec.tc);
        e.mat = new T.MeshPhysicalMaterial({ color: s.color.clone(), map: s.map || null, normalMap: s.normalMap || null, normalScale: s.normalScale ? s.normalScale.clone() : new T.Vector2(1, 1),
          aoMap: s.aoMap || null, vertexColors: s.vertexColors, side: s.side, transparent: s.transparent && s.opacity < 0.5, alphaTest: s.alphaTest });
        patch(e.mat, { paint: true, ref: tex ? mainColor(s) : null });
      } else {
        if (e.role === 'glass') e.mat = new T.MeshPhysicalMaterial({ side: s.side });
        else if (s.isMeshStandardMaterial && s.transparent && s.opacity > 0.9 && s.map) { s.transparent = false; s.alphaTest = 0.4; s.depthWrite = true; }   // cut-out trim, no see-through sorting trouble
        else if (!s.isMeshStandardMaterial) e.mat = new T.MeshStandardMaterial({ color: s.color ? s.color.clone() : '#888', map: s.map || null, side: s.side, transparent: s.transparent, opacity: s.opacity, vertexColors: s.vertexColors });
        else e.mat = s.clone();
        // some uploads are mirrors by accident
        if (e.role === 'other' && e.mat.metalness > 0.9 && !e.mat.metalnessMap && e.mat.roughness < 0.05) e.mat.roughness = 0.12;
        patch(e.mat, { glass: e.role === 'glass' });
      }
      for (const m of e.meshes) { m.material = e.mat; m.castShadow = m.receiveShadow = e.role !== 'glass'; }
    }

    // wheels turn, steer and lean around their own centre
    const place = [[spec.f, 1], [spec.f, -1], [spec.r, 1], [spec.r, -1]];
    corners = place.map(([w, s], i) => {
      const hub = new T.Group(), spin = new T.Group(), stock = model.wheels[i], zc = (w.z0 + w.z1) / 2;
      hub.position.set(w.x, w.y, s * zc);
      stock.position.set(-w.x, -w.y, -s * zc);
      const own = new T.Group();
      own.add(stock);
      spin.add(own);
      hub.add(spin);
      const still = new T.Group();   // the caliper steers, but does not turn
      still.add(new T.Group());
      still.children[0].position.copy(stock.position);
      hub.add(still);
      root.add(hub);
      return { w, s, dir: 1, i, hub, spin, own, still, stock, zc, made: null, brake: null, sig: '' };
    });
    wheelParts();
    contactShadow();
    scene.add(root);
  }

  // which stock wheel materials are tire and which are rim
  function wheelParts() {
    for (const e of model.mats) {
      const on = e.meshes.filter(m => corners.some(k => k.stock === m.parent));
      if (!on.length) continue;
      const m = on.find(q => !q.userData.still) || on[0], k = corners.find(q => q.stock === m.parent), p = m.geometry.attributes.position, ix = m.geometry.index, rs = [];
      for (let i = 0; i < ix.count; i += Math.max(1, Math.floor(ix.count / 900))) { const v = ix.getX(i); rs.push(Math.hypot(p.getX(v) - k.w.x, p.getY(v) - k.w.y) / k.w.r); }
      rs.sort((a, b) => a - b);
      const name = e.name || '', lum = e.src.color ? 0.3 * e.src.color.r + 0.59 * e.src.color.g + 0.11 * e.src.color.b : 1;
      const tire = /tire|tyre|rubber|pneu|shina|reifen/i.test(name) || rs[Math.floor(rs.length * 0.25)] > 0.66 && rs[rs.length - 1] > 0.95;
      const kind = /call?ip|bremss/i.test(name) || m.userData.still ? 'caliper' : /disc|disk|rotor|brake/i.test(name) ? 'disc' : tire ? 'tire' : e.src.map || lum > 0.02 || /rim|wheel|alloy|felg/i.test(name) ? 'rim' : 'dark';
      // body and wheels can share one material, so wheels get their own copy
      const mat = e.src.isMeshStandardMaterial ? e.src.clone() : new T.MeshStandardMaterial({ color: e.src.color, map: e.src.map || null, side: e.src.side });
      mat.metalness = Math.min(mat.metalness, 0.95);
      mat.side = T.DoubleSide;   // some models have their tires inside out
      const own = { uWheel: { value: new T.Vector4(0, 0, 1, 0) }, uRimCol: { value: new T.Color() }, uRimOn: { value: 0 }, uCut: { value: 9 }, uTire: { value: 9 } };
      mat.onBeforeCompile = s => {
        Object.assign(s.uniforms, own);
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCar;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCar = position;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCar; uniform vec4 uWheel; uniform vec3 uRimCol; uniform float uRimOn, uCut, uTire;')
          .replace('#include <color_fragment>', `#include <color_fragment>
            float tlR = length(vCar.xy - vec2(vCar.x > 0.0 ? uWheel.x : uWheel.y, uWheel.z));
            if (tlR > uCut) discard;
            if (uRimOn > 0.5 && tlR < uWheel.w) { float l = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)); diffuseColor.rgb = mix(diffuseColor.rgb, uRimCol * clamp(l * 2.0 + 0.25, 0.0, 1.0), smoothstep(0.02, 0.08, l)); }
            if (tlR > uTire) diffuseColor.rgb = vec3(0.009);`);
      };
      mat.customProgramCacheKey = () => 'tlw';
      own.uWheel.value.set(model.spec.f.x, model.spec.r.x, model.spec.f.y, model.spec.f.r * (kind === 'rim' ? 2 : 0));
      if (kind === 'rim' && rs[rs.length - 1] > 0.93) own.uWheel.value.w = model.spec.f.r * 0.7;   // tire and rim in one texture
      for (const w of on) { w.material = mat; w.castShadow = true; w.receiveShadow = true; if (w.userData.still) corners.find(q => q.stock === w.parent).still.children[0].add(w); }
      if (!e.src.map && lum > (kind === 'tire' ? 0.05 : rs[rs.length - 1] > 0.93 ? 0.03 : 0.2)) {   // colorless wheels: black tire, metal rim
        const inner = clamp(def.rimSize * 0.0127 / k.w.r, 0.58, 0.78) * k.w.r;
        if (kind === 'tire') { if (rs[Math.floor(rs.length * 0.1)] < 0.5) own.uTire.value = inner; else mat.color.set('#17181a'); mat.metalness = 0; mat.roughness = 0.8; }
        else if (kind === 'rim' && rs[rs.length - 1] > 0.93) own.uTire.value = inner;
        if (model.blank && kind === 'rim') { mat.color.set('#b4b9bf'); mat.metalness = 0.7; mat.roughness = 0.3; }
      }
      if (kind === 'tire') model.tireIn = Math.min(model.tireIn || 9, clamp(rs[Math.floor(rs.length * 0.04)], 0.55, 0.85));
      model.wheelMats = model.wheelMats || [];
      model.wheelMats.push({ kind, mat, own, color: mat.color.clone(), rough: mat.roughness, metal: mat.metalness });
    }
    model.wheelMats = model.wheelMats || [];
  }

  function contactShadow() {
    const b = model.spec.box, L = b.x1 - b.x0;
    const t = canvas(256, 128, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      g.filter = 'blur(11px)';
      g.fillStyle = 'rgba(0,0,0,.92)';
      g.beginPath(); g.roundRect(30, 26, w - 60, h - 52, 22); g.fill();
    });
    const m = new T.Mesh(new T.PlaneGeometry(L * 1.24, b.w * 2 * 1.5).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, opacity: 0.85 }));
    m.position.set((b.x0 + b.x1) / 2, 0.004, 0);
    m.renderOrder = -5;
    root.add(m);
    model.shadowMat = m.material;
    model.mats.push({ role: 'shadow', mat: m.material, src: m.material, meshes: [] });
  }

  /* ---------- parts ---------- */

  const SLOTS = ['front', 'rear', 'skirts', 'fenders', 'hood', 'spoiler', 'roofAcc', 'mirrors', 'canards', 'tips', 'mudflaps', 'towhook', 'plate', 'drl', 'taillights'];

  // what should be in a slot right now, or null for nothing extra on the car
  function wanted(key) {
    const v = cfg[key], ev = engineInfo(car, cfg).electric;
    if (Parts3D.conflict(car, key, v)) return null;
    switch (key) {
      case 'tips': {
        const own = !ev && v !== 'hidden' && (v !== def.tips || cfg.tipFinish !== def.tipFinish || Parts3D.replacesBumper('rear', cfg.rear) || cfg.exhaust !== 'stock' || model.generated);
        return own ? { id: v, sig: v } : null;
      }
      case 'plate': return v ? { id: v, sig: 'plate' + cfg.front + cfg.rear } : null;
      // new cars already have their own running lights in the model
      case 'drl': return v === 'strip' && (def.drl !== 'strip' || cfg.drlColor !== def.drlColor || extra.lightsOn) ? { id: v, sig: 'drl' } : null;
      case 'taillights': return v === 'led' ? { id: v, sig: v } : null;
      // splitter and race bumper come with their own
      case 'canards': return v && !['splitter', 'race'].includes(cfg.front) ? { id: 'on', sig: 'on' + cfg.front } : null;
      case 'mudflaps': case 'towhook': return v ? { id: 'on', sig: 'on' + (key === 'towhook' ? cfg.front + cfg.rear : '') } : null;
      default: return v === Parts3D.OFF[key] ? null : { id: v, sig: v };
    }
  }

  function syncSlots() {
    let changed = false;
    for (const key of SLOTS) {
      const w = wanted(key), now = slots[key];
      if ((now ? now.sig : null) === (w ? w.sig : null)) continue;
      changed = true;
      if (now) { trash(now.group); delete slots[key]; }
      if (!w) continue;
      let g = null;
      try { g = Parts3D.PART[key](c, w.id, cfg, M); } catch (e) { console.error('part failed:', key, w.id, e); }
      if (!g) continue;
      g.name = 'part:' + key;
      bodyG.add(g);
      slots[key] = { ...w, group: g };
    }
    U.uClipF.value.z = c.on('front') ? 1 : 0;
    U.uClipR.value.z = c.on('rear') ? 1 : 0;
    U.uClipW.value.z = model.spec.wing && slots.spoiler ? model.spec.box.w * 0.74 : 0;
    U.uMirZ.value = slots.mirrors && c.mirror.found ? c.mirror.z : 99;
    return changed;
  }

  /* ---------- wheels ---------- */

  function syncWheels() {
    const R = model.spec.f.r, edge = slots.fenders ? slots.fenders.group.userData.edge : { f: null, r: null };
    // new brakes replace the model's own; another color alone repaints them, unless they are a photo
    const solid = m => m.kind === 'caliper' && !m.mat.map && Math.max(m.color.r, m.color.g, m.color.b) > 0.05, bigBrake = cfg.brakes !== 'stock' || cfg.rotor !== 'stock' || cfg.caliper !== def.caliper && !model.wheelMats.some(solid), inch = s => clamp(s * 0.0127 + 0.006, R * 0.52, R * 0.87);
    const oldRim = model.tireIn || clamp(def.rimSize * 0.0127 / R, 0.55, 0.8);
    let cut = 9;
    for (const k of corners) {
      const front = k.i < 2, e = front ? edge.f : edge.r;
      const style = front || cfg.wheelRear === 'same' ? cfg.wheelStyle : cfg.wheelRear, size = cfg.rimSize + (front ? 0 : { one: 1, two: 2 }[cfg.stagger] || 0);
      const own = style === 'stock', stock = own && !model.spec.nw, changedTire = cfg.tires !== def.tires || size !== def.rimSize;
      // model without wheels: ours stand in for the factory set
      const wcfg = { ...cfg, rimSize: size, wheelStyle: own ? Body3D.wheelStyle(car) : style };
      const w0 = clamp(k.w.z1 - k.w.z0, 0.16, 0.36), z1 = e ? Math.max(k.w.z1, e - 0.012) : k.w.z1, width = clamp(w0 + (z1 - k.w.z1) * 0.7, 0.16, 0.4);
      const sig = [style, stock && !changedTire ? '' : size + cfg.tires, stock && !bigBrake ? '' : cfg.brakes + cfg.rotor, z1.toFixed(3)].join('|');
      if (k.sig !== sig) {
        k.sig = sig;
        for (const n of ['made', 'brake']) if (k[n]) { trash(k[n]); k[n] = null; }
        let rim = inch(size);
        if (!stock || changedTire) {
          const g = Parts3D.wheel(wcfg, { R: k.w.r, width, tireOnly: stock }, M);
          if (k.s < 0) g.spinning.rotation.y = Math.PI;
          k.made = g.spinning;
          k.spin.add(k.made);
          rim = g.rim;
        }
        if (!stock || bigBrake) {
          const b = Parts3D.brake(cfg, rim, width, M, k.s > 0);
          if (k.s < 0) { b.spin.rotation.y = Math.PI; b.still.rotation.y = Math.PI; }
          k.brake = new T.Group();
          k.brake.add(b.spin, b.still);
          k.hub.add(k.brake);
        }
        k.own.visible = k.still.visible = stock;
        k.own.scale.setScalar(1);
        if (stock && changedTire) k.own.scale.set(inch(size) / (oldRim * R), inch(size) / (oldRim * R), 1);
        k.still.scale.copy(k.own.scale);
        k.zc = z1 - width / 2;
        k.hub.position.z = k.s * (stock && !changedTire ? (k.w.z0 + k.w.z1) / 2 + z1 - k.w.z1 : k.zc);
      }
      if (stock && changedTire) cut = oldRim * R * 1.005;
      k.hub.rotation.x = cfg.rideHeight <= -60 ? k.s * -0.055 : 0;
    }
    const recolor = cfg.rimColor !== def.rimColor, chrome = cfg.rimFinish === 'chrome' || cfg.rimFinish === 'gloss' && cfg.rimColor.toLowerCase() === '#eef2f6';
    const [rough, metal] = chrome ? [0.05, 1] : { matte: [0.7, 0.2], brushed: [0.42, 1] }[cfg.rimFinish] || [0.28, 0.75];
    for (const m of model.wheelMats) {
      m.own.uCut.value = cut;
      m.own.uRimOn.value = recolor && m.kind === 'rim' ? 1 : 0;
      m.own.uRimCol.value.set(cfg.rimColor);
      if (m.kind === 'rim') { const f = cfg.rimFinish !== def.rimFinish; m.mat.roughness = f ? rough : m.rough; m.mat.metalness = f ? metal : m.metal; }
      if (m.kind === 'caliper' || m.kind === 'disc') m.mat.visible = !bigBrake;
      if (solid(m)) m.mat.color.copy(cfg.caliper === def.caliper ? m.color : lin(cfg.caliper));
    }
    M.rim.color.set(cfg.rimColor);
    M.rim.roughness = rough;
    M.rim.metalness = metal;
    M.rim.clearcoat = cfg.rimFinish === 'matte' ? 0 : 0.6;
    M.caliper.color.set(cfg.caliper);
    // the car's own tailpipes make room for the new ones
    for (const m of model.mats) if (m.role !== 'paint' && /exhaust|muffler|tail_?pipe|auspuff|escape/i.test(m.name)) m.mat.visible = !slots.tips && cfg.tips !== 'hidden';
  }

  /* ---------- paint, glass and lights ---------- */

  const LIVERY = ['none', 'stripe', 'dual', 'roof', 'lower', 'checker', 'flames'];
  const TIP = { chrome: ['#dfe3e8', 0.1, 1], black: ['#0e0f11', 0.3, 0.6], titanium: ['#7d6fb0', 0.22, 1], carbon: ['#1a1b1e', 0.4, 0.3] };

  // main color of a painted texture, as the shader sees it
  const mainColor = src => { const t = model.spec.tc; return new T.Color().setRGB(t[0] / 255, t[1] / 255, t[2] / 255, T.SRGBColorSpace).multiply(src.color); };

  function factoryColor() {
    const s = model.spec, e = model.mats[(s.p || [])[0]];
    if (s.tc && e && (e.src.map || e.src.vertexColors)) return mainColor(e.src);
    return e && !model.blank ? e.src.color.clone() : lin(paintColor(car, { paint: 'factory' }));
  }

  const paintHex = () => cfg.paint === 'factory' ? '#' + factoryColor().getHexString() : cfg.paint;

  function syncPaint() {
    const f = FINISH[cfg.finish] || FINISH.gloss, own = cfg.paint === 'factory', base = own ? factoryColor() : lin(cfg.paint);
    if (cfg.finish === 'chrome') base.lerp(new T.Color(1, 1, 1), 0.2);
    U.uPaint.value.copy(base);
    U.uPaintOn.value = own && !model.blank && cfg.finish !== 'chrome' ? 0 : 1;
    U.uCarbon.value = cfg.finish === 'carbon' ? 1 : 0;
    U.uFlake.value = { metallic: 0.8, pearl: 0.45 }[cfg.finish] || 0;
    U.uLiv.value = LIVERY.indexOf(cfg.livery);
    U.uLivCol.value.set(cfg.liveryColor);
    for (const m of [M.paint, ...model.mats.filter(e => e.role === 'paint').map(e => e.mat)]) {
      m.metalness = f.m; m.roughness = f.r; m.clearcoat = f.c; m.clearcoatRoughness = f.cr;
      const ir = f.ir || 0;
      if ((m.iridescence > 0) !== (ir > 0)) m.needsUpdate = true;
      m.iridescence = ir; m.iridescenceIOR = 1.6;
    }
    M.paint.color.copy(factoryColor());
    if (model.number !== cfg.raceNumber) {
      model.number = cfg.raceNumber;
      if (U.uNum.value) U.uNum.value.dispose();
      U.uNum.value = cfg.raceNumber ? drawNumber(cfg.raceNumber) : null;
      U.uNumOn.value = cfg.raceNumber ? 1 : 0;
    }
    if (model.plateText !== cfg.plate) {
      model.plateText = cfg.plate;
      if (M.plate.map) M.plate.map.dispose();
      M.plate.map = cfg.plate ? drawPlate(cfg.plate) : null;
      M.plate.needsUpdate = true;
    }
    const tip = TIP[cfg.tipFinish] || TIP.chrome;
    M.tip.color.set(tip[0]); M.tip.roughness = tip[1]; M.tip.metalness = tip[2];
  }

  function syncGlass() {
    U.uIn.value.set(Math.max(c.rw.x - 0.3, model.spec.box.x0 + 0.3), c.cowl - 0.12, c.mirror.found ? c.mirror.z : c.W, cabin ? inside ? 2 : 1 : 0);
    U.uInY.value = c.mirror.found ? c.mirror.y0 : 0;
    const l = Cabin3D.layout(c);
    U.uHole.value[0].set(l.back + 0.1, l.floor + 0.08, l.top);
    U.uHole.value[1].set(l.dash + 0.28, l.roofY - 0.1, l.side - 0.12);
    const t = cfg.tint / 100;
    for (const e of model.mats) {
      if (e.role !== 'glass') continue;
      const s = e.src, m = e.mat, clear = model.hasCabin || !!cabin;
      if (cfg.tint === def.tint && s.transparent && s.opacity < 0.9 && clear && (0.3 * s.color.r + 0.59 * s.color.g + 0.11 * s.color.b) * s.opacity < 0.12) { m.color.copy(s.color); m.opacity = s.opacity; }
      else { m.color.setScalar(0.03 * (1 - t) + 0.004); m.opacity = clear ? clamp(0.28 + t * 0.7, 0, 0.98) : 0.97; }
      if (inside) { m.color.setScalar(0.02); m.opacity = 0.06 + t * 0.6; }
      m.roughness = 0.04; m.metalness = 0; m.specularIntensity = inside ? 0.05 : 1; m.transparent = true; m.depthWrite = false; m.envMapIntensity = 1.3;
    }
  }

  const headHex = () => (cfg.headlights === 'custom' ? cfg.headColor : (findOpt('headlights', cfg.headlights) || { color: '#ffffff' }).color);

  function flare(hex, size) {
    const s = new T.Sprite(new T.SpriteMaterial({ map: stage.flareTex || (stage.flareTex = canvas(128, 128, (g, w) => {
      const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
      r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.12, 'rgba(255,255,255,.7)'); r.addColorStop(0.4, 'rgba(255,255,255,.14)'); r.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = r; g.fillRect(0, 0, w, w);
    })), color: hex, transparent: true, blending: T.AdditiveBlending, depthWrite: false, depthTest: false, fog: false }));
    s.scale.setScalar(size);
    return s;
  }

  function syncLights() {
    const on = !!extra.lightsOn, hex = headHex();
    const dark = cfg.housing === 'black', tail = cfg.taillights;
    U.uLampFx.value.set(dark ? 0.16 : 1, tail === 'smoked' ? 0.25 : 1, tail === 'clear' ? 0.6 : 0, 0);
    U.uLampCol.value.set('#c9ccd2');
    for (const e of model.mats) {
      const m = e.mat, s = e.src;
      if (e.role === 'head') m.color.copy(s.color || lin('#fff')).multiplyScalar(dark ? 0.12 : 1);
      else if (e.role === 'tail') {
        m.color.copy(s.color || lin('#a00'));
        if (tail === 'smoked') m.color.multiplyScalar(0.16);
        if (tail === 'clear') m.color.lerp(lin('#d5d8de'), 0.75);
      }
    }
    M.drl.color.set(cfg.drlColor); M.drl.emissive.set(cfg.drlColor);

    const sig = [hex, cfg.underglow && cfg.underglowColor, lent].join();
    if (stage.glowSig !== sig || !stage.glow) {
      stage.glowSig = sig;
      if (stage.glow) stage.glow.traverse(n => { if (n.material) n.material.dispose(); });
      trash(stage.glow);
      stage.glow = lampGroup(hex);
      root.add(stage.glow);
    }
    setLamps({ head: on, tail: on });
  }

  // which lamps shine: { head, tail, brake, reverse, left, right }
  function setLamps(q) {
    if (!ready && !model) return;
    const smoked = cfg.taillights === 'smoked' ? 0.4 : 1, hex = headHex(), red = q.brake ? 3.2 : q.tail ? 1.3 : 0;
    for (const e of model.mats) {
      const m = e.mat;
      if (!m.emissive) continue;
      if (e.role === 'head') { m.emissive.set(q.head ? hex : '#000'); m.emissiveIntensity = q.head ? 1.6 : 0; }
      if (e.role === 'tail') { m.emissive.set(red ? '#ff1020' : '#000'); m.emissiveIntensity = red * smoked; }
    }
    M.lampFront.emissive.set(q.head ? hex : '#000');
    M.lampFront.emissiveIntensity = 2;
    M.lampRear.emissiveIntensity = 0.5 + red * 1.4;
    if (stage.glow) for (const o of stage.glow.children) if (o.userData.lamp) {
      const k = o.userData.lamp;
      o.userData.on = k === 'tail' ? !!red : !!q[k];
      if (k === 'tail') o.scale.setScalar(q.brake ? 0.95 : 0.6);
      o.visible = o.userData.on;
    }
    dirty = true;
  }

  function lampGroup(hex) {
    const g = new T.Group(), { spec } = model, h = c.head, t = c.tail, zf = (h.z0 + h.z1) / 2, yf = (h.y0 + h.y1) / 2, zr = (t.z0 + t.z1) / 2, yr = (t.y0 + t.y1) / 2;
    const lamp = (kind, col, size, x, y, z, face) => { const a = flare(col, size); a.position.set(x, y, z); a.userData = { lamp: kind, face }; a.visible = false; g.add(a); };   // only shown from the side they shine to
    for (const s of [1, -1]) {
      const xf = (c.sm.front(zf, yf) ?? spec.box.x1 - 0.1) + 0.12, xr = (c.sm.rear(zr, yr) ?? spec.box.x0 + 0.1) - 0.1, side = s > 0 ? 'right' : 'left', zi = Math.min(h.z1 + 0.02, c.W - 0.12), zt = Math.min(t.z1, c.W - 0.12);
      lamp('head', hex, 0.9, xf, yf, s * zf, 1);
      lamp('tail', '#ff1524', 0.6, xr, yr, s * zr, -1);
      lamp(side, '#ff9a1a', 0.5, (c.sm.front(zi, yf) ?? xf - 0.2) + 0.06, yf - 0.03, s * zi, 1);
      lamp(side, '#ff9a1a', 0.5, (c.sm.rear(zt, yr) ?? xr + 0.1) - 0.06, yr, s * zt, -1);
      lamp('reverse', '#f4f7ff', 0.42, xr + 0.04, yr - 0.07, s * Math.max(0.2, t.z0), -1);
    }
    if (!lent) {     // drive mode has its own beams
      const beam = new T.SpotLight(hex, 60, 14, 0.5, 0.7, 1.6);
      beam.position.set(spec.box.x1 + 0.1, yf, 0);
      beam.target.position.set(spec.box.x1 + 6, 0, 0);
      beam.userData.lamp = 'head';
      g.add(beam, beam.target);
    }
    if (cfg.underglow) {
      const b = spec.box, L = b.x1 - b.x0, m = new T.Mesh(new T.PlaneGeometry(L * 1.45, b.w * 4.2).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: stage.poolTex || (stage.poolTex = canvas(256, 128, (q, w, h) => { q.filter = 'blur(14px)'; q.fillStyle = '#fff'; q.beginPath(); q.roundRect(40, 32, w - 80, h - 64, 14); q.fill(); q.fill(); })), color: cfg.underglowColor, transparent: true, blending: T.AdditiveBlending, depthWrite: false, opacity: 0.95 }));
      m.position.set((b.x0 + b.x1) / 2, 0.008, 0);
      g.add(m);
      for (const x of [-0.3, 0.3]) { const p = new T.PointLight(cfg.underglowColor, 5, 2.6, 1.8); p.position.set((b.x0 + b.x1) / 2 + x * L, 0.1, 0); g.add(p); }
    }
    return g;
  }

  /* ---------- cabin ---------- */

  // a good cabin in the model stays until something in it is changed, then the built one takes its place
  const ownCabin = () => model.hasCabin && !model.generated && !!Vehicles3D.cabinSide(car) && !Cabin3D.KEYS.some(k => cfg[k] !== def[k]);

  function syncCabin() {
    const need = lent || inside || (Cabin3D.KEYS.some(k => cfg[k] !== def[k]) || model.generated) ? lent || !ownCabin() : false;
    const sig = need ? Cabin3D.KEYS.map(k => cfg[k]).join('|') + (cfg.trim === 'paint' || cfg.weight === 'stripped' ? paintHex() : '') : '';
    model.cabin.visible = !need;
    if (sig === cabinSig) return;
    cabinSig = sig;
    trashCabin();
    if (!need) return;
    cabin = Cabin3D.build(T, c, cfg, { paint: paintHex(), rhd: isRhd(car, cfg) });
    bodyG.add(cabin);
  }

  function enterCabin(seat = 'driver', rhd = false) {
    if (!ready) return Promise.resolve(false);
    move = null;
    inside = { seat, rhd };
    syncCabin();
    syncGlass();
    const e = Cabin3D.eye(c, seat, ownCabin() ? Vehicles3D.cabinSide(car) > 0 : rhd);
    camera.fov = 68;
    camera.near = 0.03;
    camera.updateProjectionMatrix();
    Object.assign(controls, { enableZoom: false, minDistance: 0, maxDistance: 1, maxPolarAngle: Math.PI * 0.86, minPolarAngle: Math.PI * 0.2, rotateSpeed: -0.4 });
    stage.lamp = stage.lamp || new T.HemisphereLight('#fff6ec', '#fff1e0', 2.2);     // no point light: its reflection would hang in the windscreen
    scene.add(stage.lamp);
    scene.environmentIntensity = 1.9;
    camera.position.set(...e.pos);
    controls.target.set(e.pos[0] + e.dir[0] * 0.08, e.pos[1] + e.dir[1] * 0.08, e.pos[2] + e.dir[2] * 0.08);
    controls.update();
    dirty = true;
    return Promise.resolve(true);
  }

  function leaveCabin() {
    if (!inside) return;
    inside = null;
    camera.fov = 32;
    camera.updateProjectionMatrix();
    Object.assign(controls, { enableZoom: true, minDistance: 1.6, maxDistance: 12, maxPolarAngle: Math.PI * 0.496, minPolarAngle: 0, rotateSpeed: 1 });
    if (stage.lamp) scene.remove(stage.lamp);
    scene.environmentIntensity = (WORLD[bgNow] || WORLD.showroom).amb;
    if (!ready) return;
    syncCabin();
    syncGlass();
    current = 'front34';
    go(pose(VIEWS.front34), 0);
  }

  // turn the view (degrees) or step forward/back (meters) while inside
  function cabinMove(yaw, pitch, step = 0) {
    if (!inside) return;
    const d = controls.target.clone().sub(camera.position), s = new T.Spherical().setFromVector3(d);
    s.theta += yaw * Math.PI / 180;
    s.phi = clamp(s.phi - pitch * Math.PI / 180, 0.6, 2.6);
    const b = model.spec, p = camera.position.clone();
    if (step) { p.x += Math.sin(s.theta) * step; p.z += Math.cos(s.theta) * step; p.x = clamp(p.x, b.r.x - 0.1, b.f.x - 0.4); p.z = clamp(p.z, -b.box.w + 0.35, b.box.w - 0.35); }
    camera.position.copy(p);
    controls.target.copy(p).add(new T.Vector3().setFromSpherical(s));
    controls.update();
    dirty = true;
  }

  /* ---------- the build ---------- */

  function paintAll() {
    if (!ready || !cfg) return;
    syncSlots();
    syncWheels();
    syncPaint();
    syncCabin();
    syncGlass();
    syncLights();
    // the ride height moves the body, the wheels stay on the road
    bodyG.position.y = cfg.rideHeight / 1000;
    model.shadowMat.opacity = clamp(0.85 - cfg.rideHeight / 400, 0.5, 1);
    dirty = true;
  }

  /* ---------- drive mode borrows the renderer and the car, exactly as it stands here ---------- */

  function lend(container) {
    if (!ready || lent) return null;
    leaveCabin();
    lent = true;
    paintAll();
    syncCabin(); syncGlass();
    scene.remove(root);
    ro.disconnect();
    controls.enabled = false;
    container.appendChild(renderer.domElement);
    const rhd = isRhd(car, cfg);
    return { T, renderer, addons: null, root, body: bodyG, corners, c, car, cfg, model, M, setLamps, cabin: () => cabin, rhd, headHex: headHex(),
      cockpit: on => { const was = !!inside; if (was === on) return; inside = on ? { seat: 'driver', rhd } : null; syncGlass(); } };
  }

  function giveBack() {
    if (!lent) return;
    lent = false;
    inside = null;
    root.position.set(0, 0, 0); root.quaternion.identity();
    bodyG.position.set(0, cfg.rideHeight / 1000, 0); bodyG.rotation.set(0, 0, 0);
    for (const k of corners) { k.hub.position.set(k.w.x, k.w.y, k.hub.position.z); k.hub.rotation.set(0, 0, 0); k.sig = ''; }
    root.visible = true;
    controls.enabled = true;
    scene.add(root);
    box.appendChild(renderer.domElement);
    renderer.toneMappingExposure = (WORLD[bgNow] || WORLD.showroom).exp;
    ro.observe(box);
    resize();
    paintAll();
    view('front34', 0);
  }

  let queued = false;
  function apply(next, defaults, more = {}) {
    cfg = { ...next }; def = defaults; extra = more;
    if (!ready || queued) return;
    queued = true;
    queueMicrotask(() => { queued = false; paintAll(); });
  }

  function screenshot(w = 640, h = 360, o = {}) {
    if (!ready) return Promise.resolve(null);
    paintAll();
    const size = renderer.getSize(new T.Vector2()), pr = renderer.getPixelRatio(), asp = camera.aspect, keep = { p: camera.position.clone(), t: controls.target.clone() };
    renderer.setPixelRatio(1);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (o.view && !inside) { const p = pose(VIEWS[o.view]); camera.position.copy(p.pos); camera.lookAt(p.target); }
    facing();
    pipe.render(scene, camera);
    let out = null;
    try { out = renderer.domElement.toDataURL(o.type || 'image/jpeg', o.quality || 0.82); } catch (e) { /* blocked by the browser */ }
    renderer.setPixelRatio(pr);
    renderer.setSize(size.x, size.y, false);
    camera.aspect = asp;
    camera.updateProjectionMatrix();
    camera.position.copy(keep.p);
    controls.target.copy(keep.t);
    controls.update();
    dirty = true;
    return Promise.resolve(out);
  }

  return {
    lend, giveBack, mount, destroy, apply, screenshot, view, focus, zoom, turn, enterCabin, leaveCabin, cabinMove,
    setBackground: name => { bg = WORLD[name] ? name : 'showroom'; if (renderer) setWorld(bg); },
    setSpin: on => { spinning = !!on; dirty = true; },
    recenter: () => { if (inside) enterCabin(inside.seat, inside.rhd); else view('front34'); },
    inCabin: () => !!inside,
    isReady: () => ready,
    currentView: () => current,
    paintHex: () => ready ? paintHex() : null,
    hasGlass: () => !ready || model.mats.some(e => e.role === 'glass'),
    usesOwnCabin: () => ready && ownCabin(),
    // for tests: what is really in the scene
    debug: () => ({ slots: Object.fromEntries(Object.entries(slots).map(([k, v]) => [k, v.sig])), parts: bodyG ? bodyG.children.map(o => o.name).filter(Boolean) : [], info: renderer && { ...renderer.info.memory, calls: renderer.info.render.calls, tris: renderer.info.render.triangles }, model, c, T, U, M, scene, camera, controls, corners, cabin, box })
  };
})();
