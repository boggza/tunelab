/* ============================================================
   DRIVE / WORLD: turns a map (maps.js) and its ground (ground.js)
   into a 3D world
     materials   procedural textures, one shared set of effects:
                 wet roads, puddles, lamp light at night, contact
                 shade under trees and buildings
     Batch       collects thousands of small shapes into a few
                 meshes, cut into tiles so hidden ones are skipped
     build()     terrain, roads, tunnels, bridges, barriers, water;
                 scenery.js adds everything that stands on it
   ============================================================ */

const DriveWorld = (() => {
  const { clamp, lerp, smooth } = DriveGround;
  let T = null;

  /* ---------- textures ---------- */

  const once = (k, f) => Surface3D.once('drive-' + k, f);
  function noiseTex() {
    return once('noise', () => {
      const a = Surface3D.noise(6, 1), b = Surface3D.noise(17, 2), c = Surface3D.noise(43, 3), cr = Surface3D.cells(9, 4), g = Surface3D.noise(200, 5), g2 = Surface3D.noise(90, 6), w = 512, d = new Uint8Array(w * w * 4);
      for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) {
        const u = x / w, v = y / w, i = (y * w + x) * 4, wob = b(u, v) * 0.03, q = cr(u + wob, v + wob);
        d[i] = (a(u, v) * 0.55 + b(u, v) * 0.3 + c(u, v) * 0.15) * 255; d[i + 1] = clamp(1 - (q[1] - q[0]) * 14, 0, 1) * 255; d[i + 2] = (g(u, v) * 0.6 + g2(u, v) * 0.4) * 255; d[i + 3] = 255;
      }
      const t = Surface3D.texture(d, w); return t;
    });
  }
  // ground covers: [colour a, colour b, colour c, relief strength]
  const SOIL = {
    grass: ['#4b5830', '#626d3b', '#7e804c'], dry: ['#6f7040', '#8d8450', '#a5925c'], forest: ['#35431f', '#4a5a2a', '#5e5431'], alpine: ['#56623b', '#6d7647', '#8a885d'], coast: ['#6b7340', '#8b864f', '#a89766'],
    dirt: ['#564a3b', '#6b5e4c', '#81735f'], mud: ['#3a2c1e', '#4b3a28', '#5f4b34'], sand: ['#bd9561', '#cfa873', '#ddba86'], beach: ['#b9a57f', '#cdb98f', '#dccaa3'], canyon: ['#94694c', '#aa7c5b', '#bf9471'], gravel: ['#6d6962', '#8b867c', '#a7a196'], rock: ['#5f5c58', '#7d7973', '#9a958c'], redrock: ['#7d5440', '#966852', '#ae8168'], concrete: ['#8c8a85', '#9b9994', '#a8a6a1']
  };
  function soil(name) {
    return once('soil-' + name, () => {
      const [A, B, D] = SOIL[name].map(h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]), s = name.length * 7 + 3, a = Surface3D.noise(7, s), b = Surface3D.noise(28, s + 1), c = Surface3D.noise(120, s + 2), e = Surface3D.noise(230, s + 3), st = Surface3D.cells(name === 'gravel' ? 46 : 22, s + 4), blades = /grass|dry|forest|alpine|coast/.test(name), hard = /rock/.test(name), stones = /gravel|dirt|canyon/.test(name);
      const h = Surface3D.field(512, (u, v) => {
        let k = a(u, v) * 0.35 + b(u, v) * 0.3 + c(u, v) * 0.2 + e(u, v) * 0.15;
        if (blades) k = k * 0.6 + Math.pow(e(u + c(u, v) * 0.02, v * 0.35), 1.5) * 0.6;
        if (hard) k = Math.abs(a(u, v * 2.0) - 0.5) * 0.9 + Math.abs(b(u, v * 1.0) - 0.5) * 0.7 + c(u, v) * 0.3;
        if (stones) { const q = st(u, v); k = k * 0.7 + clamp((0.42 - q[0]) * 2, 0, 1) * (name === 'gravel' ? 0.8 : 0.35); }
        if (name === 'sand' || name === 'beach') k = 0.5 + Math.sin((v * 22 + a(u, v) * 2.4 + b(u, v) * 0.5) * Math.PI * 2) * 0.14 + e(u, v) * 0.18;
        return clamp(k, 0, 1);
      });
      const map = Surface3D.color(512, (u, v) => { const k = h[Math.min(511, v * 512 | 0) * 512 + Math.min(511, u * 512 | 0)], t = clamp(k * 1.5 - 0.2, 0, 1), m = 0.78 + k * 0.42, p = t < 0.5 ? [A, B, t * 2] : [B, D, t * 2 - 1]; return [0, 1, 2].map(i => Math.min(255, lerp(p[0][i], p[1][i], p[2]) * m)); });
      return { map, normal: Surface3D.normals(h, 512, hard ? 6 : stones ? 4 : 3) };
    });
  }

  function canvasTex(w, h, draw, o = {}) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new T.CanvasTexture(c);
    t.wrapS = t.wrapT = o.clamp ? T.ClampToEdgeWrapping : T.RepeatWrapping;
    t.anisotropy = 8; if (!o.data) t.colorSpace = T.SRGBColorSpace;
    return t;
  }

  // road surface: 12 m of road, painted across its full width
  function roadTex(style, hw, solid) {
    const W = 2 * hw, w = W > 16 ? 2048 : 1024, h = 1024, X = m => (m + hw) / W * w, Y = m => m / 12 * h;
    return canvasTex(w, h, g => {
      const base = { track: 62, speed: 74, highway: 84, street: 66, cobble: 90 }[style] || 72, r = Surface3D.random(hw * 100 | 0);
      g.fillStyle = `rgb(${base},${base},${base + 2})`; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 9000; i++) { const v = base + (r() - 0.5) * 46; g.fillStyle = `rgba(${v},${v},${v},0.5)`; g.fillRect(r() * w, r() * h, 1 + r() * 2.4, 1 + r() * 2.4); }
      const band = (x, b, a, c = '10,10,11') => { const q = g.createLinearGradient(X(x - b), 0, X(x + b), 0); q.addColorStop(0, `rgba(${c},0)`); q.addColorStop(0.5, `rgba(${c},${a})`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; g.fillRect(X(x - b), 0, X(x + b) - X(x - b), h); };
      const line = (x, b, y0 = 0, l = 12, c = 'rgba(232,232,226,0.93)') => { g.fillStyle = c; g.fillRect(X(x - b / 2), Y(y0), b / W * w, Y(l)); };
      const yellow = 'rgba(226,170,44,0.95)';
      if (style === 'track') { band(0, hw * 0.75, 0.34); band(-1.2, 0.6, 0.18); band(1.2, 0.6, 0.18); line(-hw + 0.3, 0.16); line(hw - 0.3, 0.16); }
      else if (style === 'speed') { for (const x of [-hw / 3, hw / 3]) { line(x, 0.14, 0, 4); band(x * 2, 1.4, 0.16); } band(0, 1.4, 0.16); line(-hw + 0.3, 0.2, 0, 12, yellow); line(hw - 0.3, 0.2); }
      else if (style === 'highway') { for (const s of [-1, 1]) { line(s * 1.3, 0.15, 0, 12, yellow); line(s * (hw - 2.2), 0.15); for (const l of [1, 2]) line(s * (1.3 + l * 3.5), 0.13, 1, 3); for (const l of [0, 1, 2]) for (const e of [-0.8, 0.8]) band(s * (3.05 + l * 3.5) + e, 0.45, 0.16); } }
      else if (style === 'road' || style === 'ramp') { line(-hw + 0.22, 0.12); line(hw - 0.22, 0.12); if (style === 'road') { if (solid) { line(-0.11, 0.1); line(0.11, 0.1); } else line(0, 0.12, 1, 4.5); } for (const s of [-1, 1]) for (const e of [-0.75, 0.75]) band(s * hw / 2 + e, 0.4, 0.17); }
      else if (style === 'street') { if (hw > 7) { line(-0.12, 0.11, 0, 12, yellow); line(0.12, 0.11, 0, 12, yellow); for (const s of [-1, 1]) line(s * hw * 0.42, 0.12, 1, 3); } else line(0, 0.12, 1, 4); for (const s of [-1, 1]) line(s * (hw - 2.2), 0.09, 0, 12, 'rgba(225,225,220,0.55)'); for (const s of [-1, 1]) for (const e of [-0.75, 0.75]) band(s * hw * 0.3 + e, 0.4, 0.17); g.fillStyle = 'rgba(20,20,20,0.5)'; g.fillRect(0, 0, X(-hw + 0.35), h); g.fillRect(X(hw - 0.35), 0, w, h); }
      if (style !== 'track' && style !== 'speed') {      // repairs and sealed cracks
        for (let i = 0; i < 3; i++) { const x = r() * w, y = r() * h, v = base - 16 + r() * 12; g.fillStyle = `rgba(${v},${v},${v},0.55)`; g.fillRect(x, y, w * (0.06 + r() * 0.12), h * (0.05 + r() * 0.16)); }
        g.strokeStyle = 'rgba(18,18,20,0.75)'; g.lineWidth = 3;
        for (let i = 0; i < 4; i++) { let x = r() * w, y = r() * h; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 9; k++) g.lineTo(x += (r() - 0.5) * 60, y += r() * 60); g.stroke(); }
      }
      g.globalAlpha = 0.35; for (let i = 0; i < 2600; i++) { const v = base * (0.6 + r() * 0.5); g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(r() * w, r() * h, 2, 2); }      // worn paint
    });
  }
  const cobbleTex = () => once('cobble', () => { const c = Surface3D.cells(20, 77, 0.45), n = Surface3D.noise(60, 78), h = Surface3D.field(512, (u, v) => { const [a, b] = c(u, v); return clamp((b - a) * 3.2, 0, 1) * 0.85 + n(u, v) * 0.2; }), tint = Surface3D.noise(20, 79); return { map: Surface3D.color(512, (u, v) => { const k = h[(v * 512 | 0) * 512 + (u * 512 | 0)], q = 60 + k * 62 + tint(u, v) * 26; return [q * 1.02, q * 0.98, q * 0.93]; }), normal: Surface3D.normals(h, 512, 5) }; });
  const asphaltNormal = () => once('asphalt-n', () => { const a = Surface3D.noise(180, 81), b = Surface3D.cells(70, 82); const t = Surface3D.normals(Surface3D.field(512, (u, v) => a(u, v) * 0.5 + clamp(b(u, v)[0], 0, 1) * 0.6), 512, 2.2); t.channel = 1; return t; });

  /* ---------- materials ---------- */

  /* every world material gets: position in the world, rain, lamp light, contact shade
     kind: road | soil | '' ; extra GLSL for the colour can be given                     */
  // shadow edges get softer with the distance to whatever casts them (percentage closer soft shadows)
  let soft = 0;
  const SOFT = `
    #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
    uniform float uShadowBox;
    float softShadow(sampler2D m,vec2 size,float I,float bias,float R,vec4 c){
      vec3 p=c.xyz/c.w,dx=dFdx(p),dy=dFdy(p);p.z+=bias;
      if(p.x<=0.||p.x>=1.||p.y<=0.||p.y>=1.||p.z>1.)return 1.;
      float det=dx.x*dy.y-dx.y*dy.x;vec2 g=abs(det)>1e-14?vec2(dy.y*dx.z-dx.y*dy.z,dx.x*dy.z-dy.x*dx.z)/det:vec2(0.);float gl=length(g),gm=8.*uShadowBox/419.;if(gl>gm)g*=gm/gl;      // slope of the surface as the light sees it
      float a=6.2832*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))),r=.8/uShadowBox,zb=0.,n=0.;
      for(int i=0;i<6;i++){float k=float(i),t=a+k*2.39996;vec2 o=vec2(cos(t),sin(t))*sqrt((k+.5)/6.)*r;float d=unpackRGBAToDepth(textureLod(m,p.xy+o,0.));if(d<p.z+dot(g,o)-.0004){zb+=d;n+=1.;}}
      if(n<.5)return 1.;
      r=clamp((p.z-zb/n)*419.*.04,.035,.8)/uShadowBox;float s=0.;
      for(int i=0;i<SOFT_N;i++){float k=float(i),t=a+k*2.39996;vec2 o=vec2(cos(t),sin(t))*sqrt((k+.5)/float(SOFT_N))*r;s+=step(p.z+dot(g,o)-.00012,unpackRGBAToDepth(textureLod(m,p.xy+o,0.)));}
      return mix(1.,s/float(SOFT_N),I);}
    #define getShadow softShadow
    #endif`;
  function patch(m, U, kind = '', extra = '') {
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, U, m.userData.u || {});
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vW;${kind === 'soil' ? 'attribute vec3 aMix;varying vec3 vMix;' : ''}${m.userData.wind ? 'uniform float uTime;' : ''}`)
        .replace('#include <project_vertex>', `${m.userData.wind ? 'float sw=sin(uTime*1.7+float(gl_InstanceID)*1.3+position.y)*.02*position.y;transformed.x+=sw;transformed.z+=sw*.6;' : ''}vec4 wP=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nwP=instanceMatrix*wP;\n#endif\nvW=(modelMatrix*wP).xyz;${kind === 'soil' ? 'vMix=aMix;' : ''}\n#include <project_vertex>`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW;${kind === 'soil' ? 'varying vec3 vMix;uniform sampler2D tB,tC;' : ''}uniform sampler2D tNoise,uLamp;uniform vec4 uLampBox;uniform vec3 uLampColor;uniform float uWet,uNight,uLampTop${kind === 'soil' ? ',uTime,uWater;uniform vec3 uSunD' : ''};float gPud=0.;${m.userData.rim ? DrivePost.RIM_HEAD : ''}`)
        .replace('#include <shadowmap_pars_fragment>', '#include <shadowmap_pars_fragment>' + (soft ? SOFT.replaceAll('SOFT_N', soft) : ''))
        .replace('#include <opaque_fragment>', kind === 'road' ? '#include <opaque_fragment>\ngl_FragColor.a=1.-smoothstep(.6,.06,roughnessFactor);' : m.userData.rim ? DrivePost.RIM : '#include <opaque_fragment>')
        .replace('#include <map_fragment>', kind === 'soil' ? `
          vec2 q=vW.xz;float far=smoothstep(25.,190.,length(vViewPosition));
          vec3 a=mix(texture2D(map,q*.17).rgb,texture2D(map,q*.021).rgb,far*.75),b=mix(texture2D(tB,q*.21).rgb,texture2D(tB,q*.03).rgb,far*.7);
          vec3 wn=cross(dFdx(vW),dFdy(vW));wn=abs(wn)/max(length(wn),1e-9);vec3 c=mix(texture2D(tC,vW.xy*.06).rgb,texture2D(tC,vW.zy*.06).rgb,step(wn.z,wn.x));c=mix(c,texture2D(tC,q*.05).rgb,smoothstep(.6,.9,wn.y));
          vec3 nz=texture2D(tNoise,q*.0031).rgb;float ed=texture2D(tNoise,q*.05).r-.5;
          vec3 col=mix(a,b,smoothstep(.3,.7,vMix.x+ed*.7));col=mix(col,c,smoothstep(.35,.65,vMix.y+ed*.5));
          col*=(.72+.56*nz.r)*vMix.z;diffuseColor.rgb*=col;${extra}`
          : kind === 'road' ? `#include <map_fragment>
          vec3 nz=texture2D(tNoise,vW.xz*.021).rgb,nf=texture2D(tNoise,vW.xz*.55).rgb;diffuseColor.rgb*=(.78+.42*nz.r)*(.84+.32*nf.b);gPud=smoothstep(.5,.62,nz.r);${extra}` : `#include <map_fragment>\n${extra}`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          ${kind === 'road' ? 'roughnessFactor*=.9+.2*nz.g;roughnessFactor=mix(roughnessFactor,mix(.34,.045,gPud),uWet);diffuseColor.rgb*=1.-uWet*(.36+.2*gPud);' : kind === 'soil' ? 'roughnessFactor=mix(roughnessFactor,.62,uWet);diffuseColor.rgb*=1.-uWet*.3;' : 'roughnessFactor*=1.-uWet*.3;'}`)
        .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>\n${m.userData.leaf ? 'normal*=faceDirection;' : ''}`)      // both sides of a leaf catch the light
        .replace('#include <normal_fragment_maps>', `vec3 flatN=normal;\n#include <normal_fragment_maps>\n${kind === 'road' ? 'normal=normalize(mix(normal,flatN,uWet*(.45+.5*gPud)));' : ''}`)
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          vec4 lm=texture2D(uLamp,vW.xz*uLampBox.xy+uLampBox.zw);reflectedLight.indirectDiffuse*=1.-lm.g*.62;reflectedLight.directDiffuse*=1.-lm.g*.12;
          reflectedLight.indirectDiffuse+=diffuseColor.rgb*uLampColor*lm.r*(.25+.75*lm.r)*uNight*(1.-uWet*${kind === 'road' ? '.5' : '.1'})*(1.-smoothstep(uLampTop*.5,uLampTop,vW.y));
          ${kind === 'soil' ? `if(vW.y<uWater){      // under water: light focused by the waves, and less red and green with the depth
            float dp=uWater-vW.y;vec2 c=(vW.xz+uSunD.xz/max(uSunD.y,.25)*dp)*.045;float a=texture2D(tNoise,c+uTime*vec2(.006,.004)).r,b=texture2D(tNoise,c.yx*1.31-uTime*vec2(.005,.007)).r,d=texture2D(tNoise,c*2.3+uTime*.009).r;
            float net=pow(1.-min(1.,abs(a-b)*9.),3.)+.6*pow(1.-min(1.,abs(b-d)*8.),3.);reflectedLight.directDiffuse*=1.+net*1.5*smoothstep(0.,.3,dp)*exp(-dp*.3);vec3 dim=exp(-dp*vec3(.42,.12,.09));reflectedLight.directDiffuse*=dim;reflectedLight.indirectDiffuse*=dim;}` : ''}
          ${kind === 'road' ? `if(uWet*uNight>.01){      // lamps mirrored in the wet road: follow the mirrored view up to the height of the lamps
            vec3 rv=normalize(vW-cameraPosition);float rise=max(.03,-rv.y);vec3 glow=vec3(0.);
            for(int q=0;q<3;q++){vec2 at=vW.xz+(rv.xz+(nz.rg-.5)*.05)/rise*(5.2+float(q)*1.6);float l=texture2D(uLamp,at*uLampBox.xy+uLampBox.zw).r;glow+=uLampColor*pow(l,9.);}
            reflectedLight.indirectSpecular+=glow*(.02+.98*pow(1.-rise,5.))*uWet*uNight*mix(.12,.42,gPud);}` : ''}`);
    };
    m.customProgramCacheKey = () => 'drive' + soft + !!m.userData.rim + kind + extra + !!m.userData.wind + !!m.userData.leaf;
    return m;
  }

  function materials(U) {
    const all = new Map();
    const get = (k, f) => { if (!all.has(k)) all.set(k, f()); return all.get(k); };
    const std = (k, o, kind, extra) => get(k, () => patch(new T.MeshStandardMaterial({ roughness: 0.85, ...o }), U, kind, extra));
    return {
      all, get, std, U,
      plain: (hex, rough = 0.8, metal = 0, o = {}) => std(`p${hex}${rough}${metal}${JSON.stringify(o)}`, { color: hex, roughness: rough, metalness: metal, ...o }),
      lit: (hex, k = 2) => get(`l${hex}${k}`, () => new T.MeshBasicMaterial({ color: new T.Color(hex).multiplyScalar(k), toneMapped: true })),
      soil: (a, b, c) => get(`s${a}${b}${c}`, () => { const A = soil(a), m = new T.MeshStandardMaterial({ map: A.map, normalMap: A.normal, normalScale: new T.Vector2(0.9, 0.9), roughness: 0.95 }); m.userData.u = { tB: { value: soil(b).map }, tC: { value: soil(c).map } }; return patch(m, U, 'soil'); }),
      road: (style, hw, solid) => get(`r${style}${hw}${solid}`, () => patch(new T.MeshStandardMaterial({ map: roadTex(style, hw, solid), normalMap: asphaltNormal(), normalScale: new T.Vector2(0.55, 0.55), roughness: 0.88 }), U, 'road')),
      cobble: () => get('cobble', () => { const c = cobbleTex(); return patch(new T.MeshStandardMaterial({ map: c.map, normalMap: c.normal, roughness: 0.8 }), U, 'road'); }),
      dispose() { for (const m of all.values()) { for (const k of ['map', 'normalMap', 'emissiveMap', 'roughnessMap', 'alphaMap']) if (m[k] && !m[k].userData.keep) m[k].dispose(); m.dispose(); } all.clear(); }
    };
  }

  /* ---------- many shapes, few meshes ---------- */

  class Batch {
    constructor(tile) { this.tile = tile; this.b = new Map(); }
    buf(mat, x, z) { const k = mat.uuid + ',' + Math.floor(x / this.tile) + ',' + Math.floor(z / this.tile); let b = this.b.get(k); if (!b) this.b.set(k, b = { mat, p: [], n: [], u: [], c: [], i: [] }); return b; }
    // four corners, counter-clockwise from outside; uv: [u0, v0, u1, v1] or all eight; col: tint
    quad(mat, a, b, c, d, uv = [0, 0, 1, 1], col) {
      const o = this.buf(mat, a[0], a[2]), k = o.p.length / 3, ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = 1 / (Math.hypot(nx, ny, nz) || 1); nx *= l; ny *= l; nz *= l;
      o.p.push(...a, ...b, ...c, ...d); o.u.push(...(uv.length === 8 ? uv : [uv[0], uv[1], uv[2], uv[1], uv[2], uv[3], uv[0], uv[3]])); o.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
      const [r, g, q] = col || [1, 1, 1]; for (let e = 0; e < 4; e++) { o.n.push(nx, ny, nz); o.c.push(r, g, q); }
    }
    // box standing on y: w along its own x, d along its own z; s: metres per texture tile (0 = stretch); skip: faces to leave out ('b' bottom, 't' top)
    box(mat, x, y, z, w, h, d, rot = 0, s = 0, skip = 'b', top, col) {
      const c = Math.cos(rot), n = Math.sin(rot), P = (a, b, e) => [x + a * w / 2 * c + e * d / 2 * n, y + b * h, z - a * w / 2 * n + e * d / 2 * c], U = (a, b) => s ? [0, 0, a / s, b / s] : [0, 0, 1, 1];
      this.quad(mat, P(-1, 0, 1), P(1, 0, 1), P(1, 1, 1), P(-1, 1, 1), U(w, h), col); this.quad(mat, P(1, 0, -1), P(-1, 0, -1), P(-1, 1, -1), P(1, 1, -1), U(w, h), col);
      this.quad(mat, P(1, 0, 1), P(1, 0, -1), P(1, 1, -1), P(1, 1, 1), U(d, h), col); this.quad(mat, P(-1, 0, -1), P(-1, 0, 1), P(-1, 1, 1), P(-1, 1, -1), U(d, h), col);
      if (!skip.includes('t')) this.quad(top || mat, P(-1, 1, 1), P(1, 1, 1), P(1, 1, -1), P(-1, 1, -1), U(w, d), top ? undefined : col);
      if (!skip.includes('b')) this.quad(mat, P(-1, 0, -1), P(1, 0, -1), P(1, 0, 1), P(-1, 0, 1), U(w, d), col);
    }
    // round post from a to b
    rod(mat, a, b, r0, r1 = r0, n = 6) {
      const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1, w = d.map(v => v / l), s = Math.abs(w[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], u = [w[1] * s[2] - w[2] * s[1], w[2] * s[0] - w[0] * s[2], w[0] * s[1] - w[1] * s[0]], ul = Math.hypot(...u), e = u.map(v => v / ul), f = [w[1] * e[2] - w[2] * e[1], w[2] * e[0] - w[0] * e[2], w[0] * e[1] - w[1] * e[0]];
      const P = (q, r, t) => [0, 1, 2].map(i => q[i] + (e[i] * Math.cos(t) + f[i] * Math.sin(t)) * r);
      for (let i = 0; i < n; i++) { const t = i / n * 6.2832, t2 = (i + 1) / n * 6.2832; this.quad(mat, P(a, r0, t), P(a, r0, t2), P(b, r1, t2), P(b, r1, t)); }
    }
    flush(group, shadow = true) {
      for (const o of this.b.values()) {
        const g = new T.BufferGeometry();
        g.setAttribute('position', new T.Float32BufferAttribute(o.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(o.n, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(o.u, 2)); if (o.mat.vertexColors) g.setAttribute('color', new T.Float32BufferAttribute(o.c, 3)); if (o.mat.normalMap && o.mat.normalMap.channel) g.setAttribute('uv1', new T.Float32BufferAttribute(Array.from({ length: o.p.length / 3 * 2 }, (_, k) => o.p[(k >> 1) * 3 + (k & 1 ? 2 : 0)] * 0.5), 2));
        g.setIndex(o.i);
        const m = new T.Mesh(g, o.mat);
        m.castShadow = shadow && !o.mat.transparent && !o.mat.userData.noShadow; m.receiveShadow = true;
        group.add(m);
      }
      this.b.clear();
    }
  }

  /* ---------- lamps and contact shade, painted on one map-wide picture ---------- */

  function lightMap(size, q) {
    const w = q.lamp, c = document.createElement('canvas'); c.width = c.height = w;
    const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, w, w); g.globalCompositeOperation = 'lighter';
    const X = v => (v + size / 2) / size * w, blob = (x, z, r, col) => { const R = Math.max(1.2, r / size * w), gr = g.createRadialGradient(X(x), X(z), 0, X(x), X(z), R); gr.addColorStop(0, `rgba(${col},1)`); gr.addColorStop(0.45, `rgba(${col},0.45)`); gr.addColorStop(1, `rgba(${col},0)`); g.fillStyle = gr; g.fillRect(X(x) - R, X(z) - R, R * 2, R * 2); };
    return {
      lamp: (x, z, r = 16, k = 1) => blob(x, z, r, `${255 * k | 0},0,0`),
      shade: (x, z, r = 4, k = 0.7) => blob(x, z, r, `0,${255 * k | 0},0`),
      shadeBox: (x, z, w2, d, rot, k = 0.6) => { g.save(); g.translate(X(x), X(z)); g.rotate(-rot); g.filter = `blur(${Math.max(1, 3 / size * w)}px)`; g.fillStyle = `rgba(0,${255 * k | 0},0,1)`; const s = w / size; g.fillRect(-w2 / 2 * s, -d / 2 * s, w2 * s, d * s); g.restore(); },
      at: (x, z) => { const i = clamp(X(x) | 0, 0, w - 1), j = clamp(X(z) | 0, 0, w - 1); return c.px ? c.px[(j * w + i) * 4] / 255 : 0; },
      done(U) { c.px = g.getImageData(0, 0, w, w).data; const t = new T.CanvasTexture(c); t.flipY = false; U.uLamp.value = t; U.uLampBox.value.set(1 / size, 1 / size, 0.5, 0.5); }
    };
  }

  /* ---------- the land itself ---------- */

  const COVER = { meadow: ['grass', 'dirt', 'rock'], forest: ['forest', 'dirt', 'rock'], dry: ['dry', 'dirt', 'rock'], alpine: ['alpine', 'gravel', 'rock'], coast: ['coast', 'beach', 'rock'], wet: ['forest', 'mud', 'rock'], desert: ['sand', 'canyon', 'redrock'], canyon: ['canyon', 'dirt', 'redrock'] };

  // takes the way into a tunnel out of the land: l: polygons, each a list of [x, y, z, ...] corners
  function cutMouth(l, m) {
    const d = v => (v[0] - m.x) * m.tx + (v[2] - m.z) * m.tz, lat = v => (v[0] - m.x) * -m.tz + (v[2] - m.z) * m.tx, y = v => v[1] - m.y - m.slope * d(v), e = m.r.hw + 1, R = m.r.reach;
    const zones = [[v => d(v), v => m.out - d(v), v => R - lat(v), v => R + lat(v), v => y(v) + 0.45], [v => -d(v), v => m.out + d(v), v => e - lat(v), v => e + lat(v), v => 8 - y(v)]];
    for (const zone of zones) {
      const keep = [];
      for (let f of l) {
        for (const side of zone) {
          const inn = [], out = [];
          f.forEach((v, i) => { const w = f[(i + 1) % f.length], a = side(v), b = side(w); (a >= 0 ? inn : out).push(v); if (a >= 0 !== b >= 0) { const t = a / (a - b), c = v.map((q, k) => q + (w[k] - q) * t); inn.push(c); out.push(c); } });
          if (out.length > 2) keep.push(out);
          f = inn; if (f.length < 3) break;
        }
      }
      l = keep;
    }
    return l;
  }

  function terrain(w) {
    const { G, group, mats, map } = w, { N, cell, S, H } = G, V = N + 1, land = map.land, mat = mats.soil(...COVER[land.biome]), P = Math.max(16, Math.round(N / 12)), n = G.noise[2];
    const ny = (i, j) => { const h = (a, b) => H[clamp(b, 0, N) * V + clamp(a, 0, N)], x = (h(i - 1, j) - h(i + 1, j)) / (2 * cell), z = (h(i, j - 1) - h(i, j + 1)) / (2 * cell), l = 1 / Math.hypot(x, 1, z); return [x * l, l, z * l]; };
    for (let q = 0; q < N; q += P) for (let p = 0; p < N; p += P) {
      const a = Math.min(P, N - p), b = Math.min(P, N - q), m = (a + 1) * (b + 1), pos = new Float32Array(m * 3), nor = new Float32Array(m * 3), uv = new Float32Array(m * 2), mix = new Float32Array(m * 3), idx = [];
      for (let j = 0; j <= b; j++) for (let i = 0; i <= a; i++) {
        const k = j * (a + 1) + i, x = (p + i) * cell - S / 2, z = (q + j) * cell - S / 2, h = H[(q + j) * V + p + i], v = ny(p + i, q + j), c = G.cover(x, z, h, Math.sqrt(1 - v[1] * v[1]) / v[1]), noise = n(x * 0.021, z * 0.021);
        pos.set([x, h, z], k * 3); nor.set(v, k * 3); uv.set([x * 0.17, z * 0.17], k * 2);
        const steep = Math.sqrt(1 - v[1] * v[1]) / v[1], rockAt = land.biome === 'alpine' ? 0.75 : land.biome === 'canyon' ? 0.5 : 0.95;
        mix.set([(c === 'dirt' || c === 'mud' || c === 'sand' && land.biome !== 'desert') && land.biome !== 'canyon' ? 0.9 : clamp(noise * 0.5 - 0.05, 0, 0.4), smooth(rockAt - 0.25, rockAt + 0.15, steep) + (land.biome === 'alpine' ? smooth(land.amp * 0.95, land.amp * 1.15, h) * 0.6 : 0), 0.95], k * 3);
      }
      const more = [], vtx = k => [...pos.subarray(k * 3, k * 3 + 3), ...nor.subarray(k * 3, k * 3 + 3), ...uv.subarray(k * 2, k * 2 + 2), ...mix.subarray(k * 3, k * 3 + 3)];
      for (let j = 0; j < b; j++) for (let i = 0; i < a; i++) {
        const k = j * (a + 1) + i, x = (p + i + 0.5) * cell - S / 2, z = (q + j + 0.5) * cell - S / 2, near = G.mouths.filter(m => Math.hypot(x - m.x, z - m.z) < m.out + m.r.reach + cell);
        for (const t of [[k, k + a + 1, k + 1], [k + 1, k + a + 1, k + a + 2]]) { if (near.length) more.push(...near.reduce((l, m) => cutMouth(l, m), [t.map(vtx)])); else idx.push(...t); }
      }
      const g = new T.BufferGeometry(), all = more.flat(), n0 = m, put = (arr, s, o) => { const r = new Float32Array(arr.length + all.length * s); r.set(arr); all.forEach((v, i) => { for (let e = 0; e < s; e++) r[arr.length + i * s + e] = v[o + e]; }); return new T.BufferAttribute(r, s); };
      let at = n0; for (const f of more) { for (let e = 1; e < f.length - 1; e++) idx.push(at, at + e, at + e + 1); at += f.length; }
      for (const [name, arr, s, o] of [['position', pos, 3, 0], ['normal', nor, 3, 3], ['uv', uv, 2, 6], ['aMix', mix, 3, 8]]) g.setAttribute(name, put(arr, s, o));
      g.setIndex(idx);
      const mesh = new T.Mesh(g, mat); mesh.receiveShadow = true; mesh.castShadow = !!land.ridge || !!land.dunes;
      group.add(mesh);
    }
    // far hills so the land does not end at the edge of the map
    const far = [], ring = 5, seg = 96, pos = [], mix = [], uv = [], nor = [], idx = [];
    for (let r = 0; r <= ring; r++) for (let s = 0; s <= seg; s++) {
      const a = s / seg * Math.PI * 2, c = Math.cos(a), d = Math.sin(a), edge = S / 2 / Math.max(Math.abs(c), Math.abs(d)), R = edge * [0.985, 1.06, 1.3, 1.8, 2.6, 4][r], x = c * R, z = d * R, sea = land.shore && z > S * 0.09;
      const y = r === 0 ? G.height(clamp(x, -S / 2, S / 2), clamp(z, -S / 2, S / 2)) - 1.5 : sea ? -20 : G.natural(x, z) * (land.shore ? 0.7 : 1) + (n(x * 0.0011, z * 0.0011) * (land.ridge ? 260 : land.dunes ? 40 : 120) - 20) * smooth(1, 4, r) - (r === 1 ? 2 : 0);
      far.push(y); pos.push(x, y, z); mix.push(0.2, r > 2 && land.ridge ? 0.55 : 0, 0.95); uv.push(x * 0.05, z * 0.05); nor.push(0, 1, 0);
      if (r < ring && s < seg) { const k = r * (seg + 1) + s; idx.push(k, k + 1, k + seg + 1, k + 1, k + seg + 2, k + seg + 1); }
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('aMix', new T.Float32BufferAttribute(mix, 3)); g.setIndex(idx); g.computeVertexNormals();
    const m = new T.Mesh(g, mat); m.frustumCulled = false; group.add(m);

    if (land.water !== undefined) {
      const wn = once('water-n', () => { const a = Surface3D.noise(12, 91), b = Surface3D.noise(31, 92), c = Surface3D.noise(70, 93); return Surface3D.normals(Surface3D.field(256, (u, v) => a(u, v) * 0.6 + b(u, v) * 0.3 + c(u, v) * 0.15), 256, 5); });
      const muddy = land.biome === 'wet', wm = new T.MeshStandardMaterial({ color: muddy ? '#3b2f20' : land.shore ? '#0b3f52' : '#1c3a3f', roughness: 0.08, metalness: 0, normalMap: wn, normalScale: new T.Vector2(0.5, 0.5), transparent: true });
      mats.all.set('water', wm);
      // how deep it is, for clear shallows and dark depths
      const nd = 384, dd = new Uint8Array(nd * nd * 4); for (let j = 0; j < nd; j++) for (let i = 0; i < nd; i++) dd[(j * nd + i) * 4] = clamp((land.water - G.height(((i + 0.5) / nd - 0.5) * S, ((j + 0.5) / nd - 0.5) * S)) / 8, 0, 1) * 255;
      const deep = new T.DataTexture(dd, nd, nd); deep.minFilter = deep.magFilter = T.LinearFilter; deep.needsUpdate = true; w.extra.push(() => deep.dispose()); w.U.uWater.value = land.water;
      wm.onBeforeCompile = s => { Object.assign(s.uniforms, { uTime: w.U.uTime, uSunD: w.U.uSunD, uSunC: w.U.uSunC, tNoise: w.U.tNoise, uDeep: { value: deep }, uScat: { value: new T.Color(muddy ? '#6b5326' : '#1fa08c') } });
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <project_vertex>', 'vW=(modelMatrix*vec4(transformed,1.)).xyz;\n#include <project_vertex>');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTime;uniform sampler2D uDeep,tNoise;uniform vec3 uSunD,uSunC,uScat;varying vec3 vW;')
        .replace('#include <opaque_fragment>', `{      // light that enters a wave comes out again on the other side; the water gets clearer towards the shore
          vec3 V=normalize(cameraPosition-vW),N=inverseTransformDirection(normal,viewMatrix);float dp=texture2D(uDeep,vW.xz/${S.toFixed(1)}+.5).r*8.,body=1.-exp(-dp*${muddy ? '1.6' : '.42'}),fr=pow(1.-saturate(dot(N,V)),5.);
          float th=pow(saturate(dot(V,-normalize(uSunD+N*.6))*.5+.62),4.);outgoingLight+=uScat*uSunC*(.028*saturate(dot(N,uSunD)+.3)+.1*th*(.35+saturate(1.-N.y)*9.))*(.35+.65*body);
          float fo=smoothstep(.34,.0,dp+texture2D(tNoise,vW.xz*.07+uTime*.01).r*.35-.12+sin(uTime*.8+vW.x*.05)*.05)*texture2D(tNoise,vW.xz*.31-uTime*.012).b;outgoingLight+=fo*(uSunC*.16+.05)*${muddy ? '.15' : '1.'};
          diffuseColor.a=clamp(mix(.12,.97,body)+fr*.7+fo,0.,1.);}\n#include <opaque_fragment>`).replace('#include <normal_fragment_maps>', `vec2 q=vNormalMapUv;vec3 m1=texture2D(normalMap,q+uTime*vec2(.011,.007)).xyz*2.-1.,m2=texture2D(normalMap,q*.37-uTime*vec2(.006,.009)).xyz*2.-1.;vec3 mm=normalize(vec3((m1.xy+m2.xy)*normalScale,1.));normal=normalize((viewMatrix*vec4(mm.x,mm.z*1.6,mm.y,0.)).xyz);`); };
      const W = S * (land.shore ? 6 : 1), pg = new T.PlaneGeometry(W, W).rotateX(-Math.PI / 2), pu = pg.attributes.uv; for (let i = 0; i < pu.count; i++) pu.setXY(i, pu.getX(i) * W / 14, pu.getY(i) * W / 14);
      const mw = new T.Mesh(pg, wm); mw.position.y = land.water; mw.receiveShadow = true; mw.frustumCulled = false;
      group.add(mw);
    }
  }

  /* ---------- roads ---------- */

  function ribbon(w, r, i0, i1, lats, mat, o = {}) {
    const n = lats.length, pos = [], uv = [], uv1 = [], mix = [], idx = [], hw = r.hw;
    for (let i = i0; i <= i1; i++) for (let q = 0; q < n; q++) {
      const a = lats[q], x = r.x[i] - r.tz[i] * a, z = r.z[i] + r.tx[i] * a, y = r.y[i] + a * r.bank[i] + (r.up[i] ? 0 : w.G.profile(r, a)) + (o.lift || 0);
      pos.push(x, y, z); uv.push(o.uv ? o.uv[q] : (a + hw) / (2 * hw), i * r.step / (o.len || 12)); uv1.push(x * 0.5, z * 0.5);
      if (o.mix) mix.push(...o.mix[q]);
      if (i < i1 && q < n - 1) { const k = (i - i0) * n + q; idx.push(k, k + n, k + 1, k + 1, k + n, k + n + 1); }
    }
    for (let k = 0; k < idx.length; k += 3) { const t = idx[k + 1]; idx[k + 1] = idx[k + 2]; idx[k + 2] = t; }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(o.mix ? pos.reduce((a, v, k) => (k % 3 !== 1 && a.push(v * 0.17), a), []) : uv, 2)); g.setAttribute('uv1', new T.Float32BufferAttribute(uv1, 2)); if (o.mix) g.setAttribute('aMix', new T.Float32BufferAttribute(mix, 3));
    g.setIndex(idx); g.computeVertexNormals();
    const m = new T.Mesh(g, mat); m.receiveShadow = true; w.group.add(m);
    return m;
  }

  // trails: soils, how much of the second one in the middle and at the edge, how far it spills onto the verge
  const LOOSE = { mud: { kind: ['mud', 'forest', 'rock'], mid: 0.1, edge: 0.7, verge: 0.6 }, sand: { kind: ['sand', 'canyon', 'redrock'], mid: 0.46, edge: 0.1, verge: 0.1 }, gravel: { kind: ['canyon', 'gravel', 'redrock'], mid: 0.6, edge: 0.15, verge: 0.2 } };

  function roads(w) {
    const { G, mats, map, bat } = w, biome = map.land.biome, C = COVER[biome], verge = mats.soil(...C);
    const kerb = mats.get('kerb', () => patch(new T.MeshStandardMaterial({ map: canvasTex(64, 128, g => { g.fillStyle = '#d9d9d4'; g.fillRect(0, 0, 64, 128); g.fillStyle = '#b01219'; g.fillRect(0, 0, 64, 64); g.fillStyle = 'rgba(20,20,20,0.18)'; for (let i = 0; i < 300; i++) g.fillRect(Math.random() * 64, Math.random() * 128, 3, 6); }), roughness: 0.6 }), w.U));
    const conc = mats.std('conc', { map: soil('concrete').map, normalMap: soil('concrete').normal, normalScale: new T.Vector2(0.3, 0.3), roughness: 0.9 }), steel = mats.plain('#b5babd', 0.42, 0.85, { side: T.DoubleSide }), post = mats.plain('#7e8386', 0.55, 0.7);
    for (const r of G.roads) {
      const st = r.st, loose = !!st.rut || st.type === 'gravel', chunk = Math.max(16, Math.round(150 / r.step)), R = r.reach;
      const flat = r.hw > 8 ? [-r.hw, -r.hw / 2, 0, r.hw / 2, r.hw] : [-r.hw, 0, r.hw];
      for (let a = 0; a < r.n - 1; a += chunk) {
        const b = Math.min(r.n - 1, a + chunk);
        let bend = 0; for (let i = a; i < b; i++) bend = Math.max(bend, Math.abs(r.k[i]));
        if (loose) {
          const l = [-r.hw, -1.4, -1.05, -0.82, -0.6, -0.3, 0, 0.3, 0.6, 0.82, 1.05, 1.4, r.hw], { kind, mid, edge } = LOOSE[r.style];
          const m = mats.get('loose' + r.style, () => { const m = mats.soil(...kind).clone(); m.userData.u = { tB: { value: soil(kind[1]).map }, tC: { value: soil(kind[2]).map } }; patch(m, w.U, 'soil', r.style === 'mud' ? 'gPud=smoothstep(.52,.6,nz.r+vMix.y*.35);' : ''); if (r.style === 'mud') m.roughness = 0.6; return m; });
          ribbon(w, r, a, b, l, m, { lift: 0.012, mix: l.map(q => { const u = Math.exp(-(((Math.abs(q) - 0.82) / 0.3) ** 2)); return [Math.abs(q) > r.hw - 0.1 ? edge : mid - u * 0.1, 0, 1 - u * 0.24]; }) });
        } else ribbon(w, r, a, b, flat, mats.road(r.style, r.hw, bend > 0.009));
        // verges, not on bridges and in tunnels
        for (let i = a; i < b;) {
          while (i < b && r.up[i] && !(r.up[i] === 2 && !r.up[i + 1])) i++; if (i >= b) break; let e = i + 1; while (e < b && !r.up[e]) e++;
          if (e > i) for (const s of [-1, 1]) { const l = [r.hw, r.hw + st.sh * 0.6, r.hw + st.sh, R].map(v => v * s), e0 = loose ? LOOSE[r.style].verge : 1, mx = [[0.95 * e0, 0, 0.85], [0.8 * e0, 0, 0.9], [0.35 * e0, 0, 0.95], [0.1 * e0, 0, 0.95]]; ribbon(w, r, i, e, s < 0 ? l.reverse() : l, verge, { mix: s < 0 ? mx.reverse() : mx, lift: -0.004 }); }
          i = e;
        }
      }
      if (r.style === 'track') for (const s of [-1, 1]) for (let i = 0; i < r.n - 1;) { while (i < r.n - 1 && Math.abs(r.k[i]) <= 0.0055) i++; let e = i; while (e < r.n - 1 && Math.abs(r.k[e]) > 0.0055) e++; if (e > i + 2) ribbon(w, r, i, e, (s < 0 ? [-r.hw - 1.1, -r.hw - 0.55, -r.hw + 0.02] : [r.hw - 0.02, r.hw + 0.55, r.hw + 1.1]), kerb, { lift: 0.045, uv: [0, 0.5, 1], len: 3 }); i = e + 1; }

      const P = (i, lat, y) => [r.x[i] - r.tz[i] * lat, r.y[i] + lat * r.bank[i] + y, r.z[i] + r.tx[i] * lat];
      const rail = (i, j, lat) => {      // steel barrier between two samples
        const s = Math.sign(lat), S4 = [[0.42, 0.06], [0.52, 0], [0.6, 0.05], [0.68, 0], [0.78, 0.06]];
        for (let k = 0; k < 4; k++) bat.quad(steel, P(i, lat - s * S4[k][1], S4[k][0]), P(j, lat - s * S4[k][1], S4[k][0]), P(j, lat - s * S4[k + 1][1], S4[k + 1][0]), P(i, lat - s * S4[k + 1][1], S4[k + 1][0]));
        const a = P(i, lat, 0), b = P(j, lat, 0);
        bat.box(post, a[0] - r.tz[i] * 0.09 * s, a[1] - 0.7, a[2] + r.tx[i] * 0.09 * s, 0.12, 1.42, 0.12, Math.atan2(-r.tz[i], r.tx[i]));
        G.wall(a[0], a[2], b[0], b[2], Math.min(a[1], b[1]) - 0.3, Math.max(a[1], b[1]) + 1);
      };
      const free = (x, z, y, own = 0.4) => G.around(x, z).every(e => e.r === r || Math.sqrt(e.d) > e.r.hw + own + 1 || Math.abs(e.r.y[e.i] - y) > 3);
      const { every } = r;
      for (let i = 0; i + every < r.n; i += every) {
        const j = i + every, up = r.up[i] === 2 && r.up[j] === 2 ? 2 : r.up[i] === 1 || r.up[j] === 1 ? 1 : 0;
        if (up === 1) {               // bridge: deck, parapet, piers
          for (const s of [-1, 1]) {
            const e = r.hw + 0.35;
            bat.quad(conc, ...(s > 0 ? [P(i, e + 0.3, -1.1), P(j, e + 0.3, -1.1), P(j, e + 0.3, 0.95), P(i, e + 0.3, 0.95)] : [P(j, -e - 0.3, -1.1), P(i, -e - 0.3, -1.1), P(i, -e - 0.3, 0.95), P(j, -e - 0.3, 0.95)]), [0, 0, 1, 0.5]);
            bat.quad(conc, ...(s > 0 ? [P(j, e, -0.05), P(i, e, -0.05), P(i, e, 0.95), P(j, e, 0.95)] : [P(i, -e, -0.05), P(j, -e, -0.05), P(j, -e, 0.95), P(i, -e, 0.95)]), [0, 0, 1, 0.3]);
            bat.quad(conc, ...(s > 0 ? [P(i, e, 0.95), P(i, e + 0.3, 0.95), P(j, e + 0.3, 0.95), P(j, e, 0.95)] : [P(i, -e - 0.3, 0.95), P(i, -e, 0.95), P(j, -e, 0.95), P(j, -e - 0.3, 0.95)]), [0, 0, 1, 0.1]);
            bat.quad(conc, ...(s > 0 ? [P(i, r.hw, 0), P(i, e, 0), P(j, e, 0), P(j, r.hw, 0)] : [P(i, -e, 0), P(i, -r.hw, 0), P(j, -r.hw, 0), P(j, -e, 0)]), [0, 0, 1, 0.1]);
            const a = P(i, s * e, 0), b = P(j, s * e, 0); G.wall(a[0], a[2], b[0], b[2], Math.min(a[1], b[1]) - 0.8, Math.max(a[1], b[1]) + 1.1);
          }
          const e = r.hw + 0.65; bat.quad(conc, P(i, -e, -1.1), P(j, -e, -1.1), P(j, e, -1.1), P(i, e, -1.1), [0, 0, 1, 4]);
          if (i % (every * 6) === 0) for (const s of [-0.55, 0.55]) { const p = P(i, s * r.hw, 0), g = G.height(p[0], p[2]); if (p[1] - g > 3 && free(p[0], p[2], g, 2)) { bat.box(conc, p[0], g - 3, p[2], 1.3, p[1] - g + 2, 1.3, Math.atan2(-r.tz[i], r.tx[i]), 4); G.circle(p[0], p[2], 0.8, g - 2, p[1] - 1.2); } }
          continue;
        }
        if (up === 2) {               // tunnel: walls, arched ceiling, lamps
          const e = r.hw + 0.9, arc = [[e, 0], [e, 2.6], [e * 0.93, 4.4], [e * 0.72, 5.8], [e * 0.38, 6.6], [0, 6.85]], tile = mats.std('tile', { color: '#c9ccca', roughness: 0.45, map: canvasTex(128, 128, g => { g.fillStyle = '#d8dad6'; g.fillRect(0, 0, 128, 128); g.strokeStyle = 'rgba(70,72,70,0.5)'; g.lineWidth = 2; for (let k = 0; k <= 128; k += 32) { g.strokeRect(k, -2, 32, 140); g.strokeRect(-2, k, 140, 32); } g.fillStyle = 'rgba(40,36,30,0.22)'; g.fillRect(0, 96, 128, 32); }), side: T.DoubleSide });
          for (const s of [-1, 1]) {
            for (let k = 0; k < 5; k++) { const [l0, y0] = arc[k], [l1, y1] = arc[k + 1], m = k < 1 ? tile : conc; bat.quad(m, ...(s > 0 ? [P(j, l0, y0), P(i, l0, y0), P(i, l1, y1), P(j, l1, y1)] : [P(i, -l0, y0), P(j, -l0, y0), P(j, -l1, y1), P(i, -l1, y1)]), [0, 0, 2, 1]); }
            bat.quad(conc, ...(s > 0 ? [P(i, r.hw, 0), P(i, e, 0.12), P(j, e, 0.12), P(j, r.hw, 0)] : [P(i, -e, 0.12), P(i, -r.hw, 0), P(j, -r.hw, 0), P(j, -e, 0.12)]));
            const a = P(i, s * (e - 0.15), 0), b = P(j, s * (e - 0.15), 0); G.wall(a[0], a[2], b[0], b[2], Math.min(a[1], b[1]) - 0.5, Math.max(a[1], b[1]) + 5);
            if (i % (every * 2) === 0) { const p = P(i, s * e * 0.62, 6); bat.box(mats.lit('#ffd9a0', 3.2), p[0], p[1], p[2], 1.8, 0.1, 0.35, Math.atan2(-r.tz[i], r.tx[i]), 0, ''); }
          }
          w.tunnelLamps.push(P(i, 0, 5.6));
          w.lm.lamp(r.x[i], r.z[i], r.hw * 1.6 + 5, 0.6); w.lm.shade(r.x[i], r.z[i], r.hw + 5, 0.9);
          // the wall around the opening
          for (const [m, dir] of [[i, -1], [j, 1]]) if (r.up[r.wrap(m + dir)] !== 2) {
            const W2 = r.reach + 0.3, top = 11.6, F = (l, y, d = -0.02) => { const p = P(m, l, y); return [p[0] + r.tx[m] * dir * d, p[1], p[2] + r.tz[m] * dir * d]; }, face = (a, b, c, d) => bat.quad(conc, ...((dir > 0) ? [b, a, d, c] : [a, b, c, d]), [0, 0, Math.hypot(a[0] - b[0], a[2] - b[2]) / 4, (c[1] - (a[1] + b[1]) / 2) / 4]);
            for (const s of [-1, 1]) { const g = (a, b, c, d) => s > 0 ? face(b, a, d, c) : face(a, b, c, d); g(F(-s * -W2, -2), F(-s * -e, -2), F(-s * -e, top), F(-s * -W2, top)); for (let k = 0; k < 5; k++) g(F(s * arc[k][0], arc[k][1]), F(s * arc[k + 1][0], arc[k + 1][1]), F(s * arc[k + 1][0], top), F(s * arc[k][0], top)); }
            const c0 = P(m, 0, 0), rot = Math.atan2(-r.tz[m], r.tx[m]); bat.box(conc, c0[0] + r.tx[m] * dir * 0.5, c0[1] + top - 0.4, c0[2] + r.tz[m] * dir * 0.5, 1.4, 0.9, W2 * 2 + 0.6, rot, 3, '');
            // retaining walls hold the hill beside the way in
            const mo = G.mouths.find(q => q.r === r && q.m === m), n = Math.ceil(mo.out / 1.5), side = s => Array.from({ length: n + 1 }, (_, k) => { const d = 0.05 + (mo.out - 0.05) * k / n, q = F(s * r.reach, 0, d), h = Math.max(...[0.1, 0.5].map(o => { const p = F(s * (r.reach + o), 0, d); return G.height(p[0], p[2]); })); return [q[0], Math.min(c0[1] + top, Math.max(h, c0[1] + mo.slope * d - 0.4) + 0.35), q[2]]; });
            for (const s of [-1, 1]) { const l = side(s), o = (p, k) => [p[0] - r.tz[m] * s * k, p[1], p[2] + r.tx[m] * s * k], low = p => [p[0], c0[1] - 2.5, p[2]]; for (let k = 0; k < n; k++) { const a = l[k], b = l[k + 1], f = (dir * s > 0) ? q => q : ([p, q, u, v]) => [q, p, v, u], L = 0.5; bat.quad(conc, ...f([low(b), low(a), a, b]), [0, 0, L, 2]); bat.quad(conc, ...f([low(o(a, 0.4)), low(o(b, 0.4)), o(b, 0.4), o(a, 0.4)]), [0, 0, L, 2]); bat.quad(conc, ...f([b, a, o(a, 0.4), o(b, 0.4)]), [0, 0, L, 0.2]); G.wall(a[0], a[2], b[0], b[2], c0[1] - 2, a[1]); } }
          }
          continue;
        }
        if (r.style === 'highway') {
          for (const s of [-1, 1]) { const q = P(i, s * (r.hw + 0.9), 0); if (free(q[0], q[2], q[1], 5)) rail(i, j, s * (r.hw + 0.9)); }
          const m0 = [[0.32, 0], [0.13, 0.3], [0.09, 0.85]];      // concrete divider
          for (const s of [-1, 1]) for (let k = 0; k < 2; k++) bat.quad(conc, ...(s > 0 ? [P(i, m0[k][0], m0[k][1]), P(j, m0[k][0], m0[k][1]), P(j, m0[k + 1][0], m0[k + 1][1]), P(i, m0[k + 1][0], m0[k + 1][1])] : [P(j, -m0[k][0], m0[k][1]), P(i, -m0[k][0], m0[k][1]), P(i, -m0[k + 1][0], m0[k + 1][1]), P(j, -m0[k + 1][0], m0[k + 1][1])]), [0, 0, 1, 0.2]);
          bat.quad(conc, P(i, -0.09, 0.85), P(i, 0.09, 0.85), P(j, 0.09, 0.85), P(j, -0.09, 0.85));
          const a = P(i, 0, 0), b = P(j, 0, 0); G.wall(a[0], a[2], b[0], b[2], Math.min(a[1], b[1]) - 0.2, Math.max(a[1], b[1]) + 0.95);
        } else if (r.rail || r.over || r.style === 'ramp' || r.style === 'speed') for (const s of [-1, 1]) {
          const q = P(i, s * (r.hw + 9), 0), e = P(i, s * (r.hw + 0.75), 0), drop = e[1] - G.height(q[0], q[2]);
          if ((r.style === 'speed' ? s * r.k[i] <= 0.0004 : drop > 2.6 || Math.abs(r.k[i]) > 0.02 && drop > 0.6) && free(e[0], e[2], e[1], 4)) rail(i, j, s * (r.hw + 0.75));
        }
      }
      // reflector posts
      if (['road', 'highway', 'ramp'].includes(r.style)) { const wp = mats.plain('#e8e8e4', 0.6), red = mats.plain('#1a1a1c', 0.6), refl = mats.lit('#ffb070', 0.9), gap = Math.max(1, Math.round((r.style === 'highway' ? 50 : 25) / r.step)); for (let i = 0; i < r.n; i += gap) if (!r.up[i]) for (const s of [-1, 1]) { const p = P(i, s * (r.hw + r.st.sh + (r.style === 'highway' ? 0.5 : 0.35)), -0.1); if (!free(p[0], p[2], p[1], 3)) continue; const a = Math.atan2(-r.tz[i], r.tx[i]); bat.box(wp, p[0], p[1], p[2], 0.05, 1.05, 0.12, a); bat.box(red, p[0], p[1] + 0.72, p[2], 0.055, 0.2, 0.125, a); bat.box(refl, p[0], p[1] + 0.77, p[2], 0.065, 0.1, 0.05, a); } }
    }
    for (const p of map.pads || []) {
      const a = [p.x - p.w / 2, p.y, p.z + p.d / 2], pm = mats.get('pad', () => { const q = patch(new T.MeshStandardMaterial({ map: roadTex('plain', 6, false), normalMap: asphaltNormal(), normalScale: new T.Vector2(0.5, 0.5), roughness: 0.9 }), w.U, 'road'); return q; });
      for (let x = 0; x < p.w; x += 46) bat.quad(pm, [a[0] + x, p.y, a[2]], [a[0] + Math.min(p.w, x + 46), p.y, a[2]], [a[0] + Math.min(p.w, x + 46), p.y, a[2] - p.d], [a[0] + x, p.y, a[2] - p.d], [0, 0, 4, p.d / 12]);
      if (p.rings) { const wl = mats.plain('#e8e8e2', 0.7, 0, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); for (const R of [20, 40, 60]) for (let k = 0; k < 90; k++) { const t = k / 90 * 6.2832, u = (k + 1) / 90 * 6.2832, q = (r2, v) => [p.x - 110 + Math.cos(v) * r2, p.y + 0.012, p.z + Math.sin(v) * r2]; bat.quad(wl, q(R, u), q(R, t), q(R - 0.2, t), q(R - 0.2, u)); } }
    }
  }

  /* ---------- build ---------- */

  const pause = () => new Promise(r => setTimeout(r, 0));
  const QUALITY = {
    low: { name: 'Low', shadow: 1024, shadowRange: 45, lamp: 1024, rain: 700, trees: 0.45, near: 60, far: 450, grass: 0, dpr: 0.75, ao: false, bloom: 0, samples: 0, mirror: false, soft: 0, ssr: 0, air: 0, parts: 300 },
    medium: { name: 'Medium', shadow: 2048, shadowRange: 46, lamp: 2048, rain: 1200, trees: 0.75, near: 95, far: 800, grass: 2600, dpr: 1, ao: false, bloom: 0.26, samples: 2, mirror: true, soft: 8, ssr: 18, air: 9, parts: 700 },
    high: { name: 'High', shadow: 3072, shadowRange: 60, lamp: 2048, rain: 2000, trees: 1, near: 150, far: 1300, grass: 6000, dpr: 1.5, ao: true, bloom: 0.3, samples: 4, mirror: true, soft: 14, ssr: 24, air: 12, parts: 1200 }
  };

  /* map: from maps.js; q: from QUALITY; tell(text, 0..1): progress
     -> { group, G, sky, update(dt, camera, car), dispose }            */
  async function build(three, renderer, map, q, tell) {
    T = three; Surface3D.setThree(T);
    const scene = new T.Scene(), group = new T.Group(), blank = new T.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); blank.needsUpdate = true;
    scene.add(group);
    tell('Mixing asphalt and soil', 0.08); await pause();
    const U = { tNoise: { value: noiseTex() }, uLamp: { value: blank }, uLampBox: { value: new T.Vector4(0, 0, 0, 0) }, uLampColor: { value: new T.Color(map.kind === 'deck' ? '#fff1d8' : '#ffc889').multiplyScalar(map.kind === 'deck' ? 1.1 : map.city ? { tower: 1.5, old: 1.7, suburb: 3.4, industry: 2.6 }[map.city.look] : 6) }, uLampTop: { value: map.kind === 'land' ? 1e4 : map.city && map.city.look === 'old' ? 13 : 24 }, uWet: { value: 0 }, uNight: { value: 0 }, uTime: { value: 0 }, uWater: { value: -1000 }, uShadowBox: { value: 2 * q.shadowRange }, uSunD: { value: new T.Vector3(0, 1, 0) }, uSunC: { value: new T.Color() }, uRimSky: { value: new T.Color() }, uRimSun: { value: new T.Color() } };
    soft = q.soft;
    const w = { T, renderer, map, q, group, scene, U, tunnelLamps: [], tick: [], extra: [], rnd: Surface3D.random(map.seed), tools: { patch, canvasTex, soil, once, roadTex, asphaltNormal, ribbon, noiseTex, cobbleTex } };
    w.mats = materials(U);
    tell('Shaping the land', 0.18); await pause();
    w.G = DriveGround.create(map);
    const size = w.size = map.land ? map.land.size : map.city ? Math.max(map.city.nx, map.city.nz) * map.city.block + 160 : 260;
    w.lm = lightMap(size, q);
    w.bat = new Batch(map.land ? map.land.size / 10 : 130);
    w.Batch = Batch;
    if (map.land) { terrain(w); tell('Laying the roads', 0.34); await pause(); roads(w); }
    await DriveScenery.build(w, tell, pause);
    w.bat.flush(group);
    w.lm.done(U);
    w.sky = DriveSky.create(T, renderer, scene, U, U.tNoise.value, q);
    w.sky.set(map.hour, map.weather);

    w.update = (dt, camera, car) => { U.uTime.value += dt; for (const f of w.tick) f(dt, camera, car); };
    w.dispose = () => {
      for (const f of w.extra) f();
      group.traverse(o => { if (o.isMesh || o.isLineSegments || o.isPoints) { o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); } });
      if (U.uLamp.value !== blank) U.uLamp.value.dispose(); blank.dispose();
      w.mats.dispose(); w.sky.dispose();
    };
    return w;
  }

  return { build, QUALITY, SOIL };
})();
