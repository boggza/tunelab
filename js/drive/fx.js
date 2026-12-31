/* ============================================================
   DRIVE / EFFECTS: skid marks and one particle system: tire smoke,
   dust, thrown gravel and mud, spray and drops, rain splashes,
   sparks, exhaust flames and nitro, exhaust vapour, dust or leaves
   in the air, chimney smoke. Fixed pools, nothing is created while
   driving
   ============================================================ */

const DriveFx = (() => {
  const DUST = { sand: [0.76, 0.62, 0.42], dirt: [0.45, 0.34, 0.24], gravel: [0.55, 0.52, 0.47], mud: [0.2, 0.15, 0.1], grass: [0.34, 0.36, 0.2], rock: [0.5, 0.46, 0.4], water: [0.8, 0.86, 0.9] };

  function create(w) {
    const T = w.T, NQ = 1600, NP = w.q.parts, land = w.map.land;

    /* marks: one strip of quads, the oldest is overwritten */
    const mp = new Float32Array(NQ * 12), mc = new Float32Array(NQ * 16), mi = new Uint32Array(NQ * 6), mg = new T.BufferGeometry();
    for (let i = 0; i < NQ; i++) mi.set([0, 1, 2, 2, 1, 3].map(k => i * 4 + k), i * 6);
    mg.setAttribute('position', new T.BufferAttribute(mp, 3).setUsage(T.DynamicDrawUsage)); mg.setAttribute('color', new T.BufferAttribute(mc, 4).setUsage(T.DynamicDrawUsage)); mg.setIndex(new T.BufferAttribute(mi, 1));
    const marks = new T.Mesh(mg, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 }));
    marks.frustumCulled = false; marks.renderOrder = 1;
    let mq = 0; const last = [null, null, null, null];

    /* particles */
    const pp = new Float32Array(NP * 3), pc = new Float32Array(NP * 4), ps = new Float32Array(NP), pk = new Float32Array(NP), P = Array.from({ length: NP }, () => ({ life: 0, max: 1, v: [0, 0, 0] })), pg = new T.BufferGeometry();
    pg.setAttribute('position', new T.BufferAttribute(pp, 3).setUsage(T.DynamicDrawUsage)); pg.setAttribute('tint', new T.BufferAttribute(pc, 4).setUsage(T.DynamicDrawUsage)); pg.setAttribute('size', new T.BufferAttribute(ps, 1).setUsage(T.DynamicDrawUsage)); pg.setAttribute('kind', new T.BufferAttribute(pk, 1).setUsage(T.DynamicDrawUsage));      // kind: 0 smoke, 1 fire, 2 solid piece; the fraction is a random seed
    const pm = new T.ShaderMaterial({
      uniforms: { uH: { value: 700 }, uLit: { value: new T.Color(1, 1, 1) }, tNoise: w.U.tNoise }, transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor,
      vertexShader: 'attribute float size,kind;attribute vec4 tint;varying vec4 vT;varying float vK;uniform float uH;void main(){vT=tint;vK=kind;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=clamp(size*uH*projectionMatrix[1][1]*.5/max(.1,-p.z),0.,420.);}',
      fragmentShader: `varying vec4 vT;varying float vK;uniform vec3 uLit;uniform sampler2D tNoise;void main(){vec2 c=gl_PointCoord-.5;float d=length(c)*2.,k=floor(vK+.001),s=fract(vK);
        if(k<.5){float r=s*6.2832,n=texture2D(tNoise,mat2(cos(r),sin(r),-sin(r),cos(r))*c*.32+s*7.).r;float a=smoothstep(1.,.1,d+(n-.5)*1.1)*vT.a*(.6+.8*n);if(a<.004)discard;gl_FragColor=vec4(vT.rgb*uLit*(.72+.5*n-c.y*.35)*a,a);}      // billows, lighter on top
        else if(k<1.5){float a=pow(max(0.,1.-d),1.6)*vT.a;gl_FragColor=vec4(vT.rgb*a,a*.12);}
        else{float a=smoothstep(1.,.7,d)*vT.a;if(a<.01)discard;gl_FragColor=vec4(vT.rgb*uLit*a,a);}}`
    });
    const dots = new T.Points(pg, pm); dots.frustumCulled = false; dots.renderOrder = 5;
    w.scene.add(marks, dots);
    let next = 0;
    function puff(x, y, z, vx, vy, vz, c, a, s0, s1, life, kind = 0, fall = 0) { const p = P[next]; pk[next] = kind + Math.random() * 0.99; next = (next + 1) % NP; Object.assign(p, { x, y, z, c, a, s0, s1, life, fall, max: life }); p.v[0] = vx; p.v[1] = vy; p.v[2] = vz; }

    const J = s => (Math.random() - 0.5) * s;
    let chim = 0, thr = 0, bang = 0; const g = {}, many = Math.min(1, NP / 700), LEAF = [[0.42, 0.26, 0.07], [0.3, 0.3, 0.08], [0.5, 0.36, 0.1]];
    return {
      // env: { rain, covered, pops, cam }
      update(dt, car, height, wet, env) {
        const v = Math.abs(car.speed), side = [car.r[0], car.r[2]], hw = 0.1 + Math.min(0.06, car.d.hp / 9000);
        car.w.forEach((k, i) => {
          const S = DriveData.SURFACE[k.surf] || DriveData.SURFACE.asphalt, loose = !!S.loose && k.surf !== 'water', on = k.hit && k.P && (k.skid > 0.22 || loose && v > 0.6);
          if (on) {
            const a = loose ? 0.3 : Math.min(0.72, k.skid * 0.75) * (1 - wet * 0.8), q = k.P, l = last[i], A = [q[0] - side[0] * hw, q[1] + 0.012, q[2] - side[1] * hw], B = [q[0] + side[0] * hw, q[1] + 0.012, q[2] + side[1] * hw];
            if (l && Math.hypot(q[0] - l.q[0], q[2] - l.q[2]) > 1.6) last[i] = null;
            if (!last[i]) last[i] = { q: [...q], A, B, a };
            else if (Math.hypot(q[0] - l.q[0], q[2] - l.q[2]) > 0.28) {
              mp.set([...l.A, ...l.B, ...A, ...B], mq * 12); for (let c = 0; c < 4; c++) mc.set([0.012, 0.011, 0.01, c < 2 ? l.a : a], mq * 16 + c * 4);
              mq = (mq + 1) % NQ; last[i] = { q: [...q], A, B, a }; mg.attributes.position.needsUpdate = mg.attributes.color.needsUpdate = true;
            }
          } else last[i] = null;
          if (!k.hit || !k.P) return;
          const [x, y, z] = k.P, vx = car.v[0], vz = car.v[2], rate = n => Math.random() < n * dt;
          if (DUST[k.surf] && v > 3 && rate(Math.min(26, v * 0.9 + k.skid * 26))) puff(x + J(0.3), y + 0.12, z + J(0.3), vx * 0.25 + J(1.4), 0.9 + Math.random(), vz * 0.25 + J(1.4), DUST[k.surf], (k.surf === 'grass' ? 0.12 : k.surf === 'mud' ? 0.4 : 0.26) * (1 - wet * 0.5), 0.35, k.surf === 'mud' || k.surf === 'water' ? 0.8 : 2.6, k.surf === 'mud' ? 0.5 : 1.5);
          else if (!S.loose && k.skid > 0.3 && wet < 0.4 && rate(k.skid * 34)) puff(x + J(0.2), y + 0.15, z + J(0.2), vx * 0.18 + J(0.8), 0.7 + Math.random() * 0.6, vz * 0.18 + J(0.8), [0.82, 0.83, 0.86], 0.24 * k.skid, 0.4, 2.8, 1.7);
          else if (!S.loose && wet > 0.4 && v > 9 && rate(v * 0.55)) puff(x + J(0.2), y + 0.1, z + J(0.2), vx * 0.55 + J(1.2), 1 + v * 0.03, vz * 0.55 + J(1.2), [0.75, 0.79, 0.84], 0.13, 0.25, 1.7, 0.75);
          // solid pieces: gravel and mud from the wheels, drops from water
          if (DUST[k.surf] && v > 2 && rate((k.surf === 'water' ? 60 : k.surf === 'grass' ? 8 : 26) * many * Math.min(1, v / 14 + k.skid))) puff(x + J(0.25), y + 0.06, z + J(0.25), vx * 0.45 + J(3), 1.4 + Math.random() * (1.5 + v * 0.09), vz * 0.45 + J(3), k.surf === 'grass' ? [0.16, 0.2, 0.06] : DUST[k.surf].map(q => q * (k.surf === 'water' ? 1 : 0.6)), k.surf === 'water' ? 0.55 : 1, 0.03 + Math.random() * 0.04, 0.025, 0.9, 2, 9.8);
          else if (!S.loose && wet > 0.4 && v > 7 && rate(v * 1.1 * many)) puff(x + J(0.25), y + 0.05, z + J(0.25), vx * 0.6 + J(2), 0.9 + Math.random() * v * 0.06, vz * 0.6 + J(2), [0.8, 0.86, 0.92], 0.45, 0.022, 0.018, 0.6, 2, 9.8);
        });
        const d = car.d, pipeAt = s => car.at(d.box.x0 - 0.04, 0.3, s * d.W * 0.27), back = (q, u, c, a, s0, s1, life, kind) => puff(q[0], q[1], q[2], car.v[0] - car.f[0] * u + J(0.5), car.v[1] + J(0.3) + 0.1, car.v[2] - car.f[2] * u + J(0.5), c, a, s0, s1, life, kind);
        if (!d.electric) {      // flames when the throttle closes at high revs, nitro, vapour from a cold idle
          const t = car.input.throttle; if (thr > 0.6 && t < 0.15 && car.rpm > d.redline * 0.55 && Math.random() < env.pops * 0.8) bang = 0.35; thr = t < thr ? Math.max(t, thr - dt * 9) : t;
          if (bang > 0) { bang -= dt; if (Math.random() < dt * 22) for (const s of [-1, 1]) for (let i = 0; i < 4; i++) back(pipeAt(s), 2 + i * 1.6, i < 2 ? [9, 6, 3.4] : [8, 2.6, 0.5], 1, 0.16 + i * 0.05, 0.05, 0.09 + Math.random() * 0.06, 1); }
          if (d.nitro && car.input.nitro && t > 0.5 && car.nitro > 0) for (const s of [-1, 1]) for (let i = 0; i < 2; i++) back(pipeAt(s), 3 + Math.random() * 5, i ? [1.2, 3.2, 9] : [5, 6, 9], 0.9, 0.2, 0.06, 0.1, 1);
          if (v < 6 && Math.random() < dt * 9) back(pipeAt(Math.random() < 0.5 ? 1 : -1), 0.8, [0.75, 0.77, 0.8], wet > 0.2 || w.sky.night > 0.5 ? 0.12 : 0.05, 0.1, 0.7, 1.1);
        }
        const c = env.cam, G = w.G, spot = (R, ahead) => { const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * R; return [c.x + car.v[0] * ahead + Math.cos(a) * r, c.z + car.v[2] * ahead + Math.sin(a) * r]; };
        if (env.rain && !env.covered) for (let n = 150 * many * dt + Math.random(); n >= 1; n--) { const [x, z] = spot(15, 0.35); G.ground(x, z, car.p[1] + 1.5, g); if (g.y < c.y) for (let i = 0; i < 2; i++) puff(x, g.y + 0.02, z, J(0.9), 0.9 + Math.random() * 0.6, J(0.9), [0.8, 0.85, 0.92], 0.5, 0.02, 0.012, 0.22, 2, 9.8); }
        else if (land && !env.covered && !wet && Math.random() < dt * 26 * many) {      // what floats in the air of this place
          const [x, z] = spot(16, 0.8), y = c.y - 1 + Math.random() * 3.5; if (/forest|wet|alpine|meadow/.test(land.biome) && Math.random() < 0.35) puff(x, y + 1.5, z, 0.8 + J(1), -0.35, J(1), LEAF[(Math.random() * 3) | 0], 0.9, 0.05, 0.05, 4.5, 2, 0.12); else puff(x, y, z, 0.5 + J(0.6), J(0.2), J(0.6), [1, 0.94, 0.78], 0.32, 0.018, 0.018, 4, 2);
        }
        if (car.scrape > 0.15 && v > 4) for (let n = 90 * many * dt + Math.random(); n >= 1; n--) { const q = car.at(car.d.box.x0 + 0.3, 0.12, J(car.d.W)); puff(q[0], q[1], q[2], car.v[0] * 0.5 + J(3), 1 + Math.random() * 2, car.v[2] * 0.5 + J(3), [9, 4.6, 1.3], 1, 0.09, 0.03, 0.5 + Math.random() * 0.4, 1, 9.8); }
        if (w.smoke && w.smoke.length && (chim -= dt) < 0) { chim = 0.5; const s = w.smoke[(Math.random() * w.smoke.length) | 0]; puff(s[0], s[1], s[2], 1.6, 2.2, 0.5, [0.62, 0.63, 0.65], 0.2, 3, 13, 9); }
        for (let i = 0; i < NP; i++) {
          const p = P[i]; if (p.life <= 0) { ps[i] = 0; pc[i * 4 + 3] = 0; continue; }
          p.life -= dt; const t = 1 - Math.max(0, p.life) / p.max, dr = Math.exp(-dt * 1.4); p.v[0] *= dr; p.v[2] *= dr; p.v[1] = p.fall ? p.v[1] - p.fall * dt : p.v[1] * dr;
          p.x += p.v[0] * dt; p.y += p.v[1] * dt; p.z += p.v[2] * dt; pp.set([p.x, p.y, p.z], i * 3); pc.set([...p.c, p.a * (pk[i] >= 1 && p.life < 1 ? Math.min(1, (1 - t) * 3) : Math.min(1, t * 9) * (1 - t))], i * 4); ps[i] = p.s0 + (p.s1 - p.s0) * Math.sqrt(t);
        }
        pm.uniforms.uH.value = height; pm.uniforms.uLit.value.copy(w.U.uSunC.value).multiplyScalar(0.15).add(w.scene.fog.color).addScalar(env.covered ? 0.25 : 0.04);
        pg.attributes.position.needsUpdate = pg.attributes.tint.needsUpdate = pg.attributes.size.needsUpdate = pg.attributes.kind.needsUpdate = true;
      },
      clear() { mc.fill(0); mg.attributes.color.needsUpdate = true; last.fill(null); for (const p of P) p.life = 0; },
      dispose() { w.scene.remove(marks, dots); mg.dispose(); pg.dispose(); marks.material.dispose(); pm.dispose(); }
    };
  }

  return { create };
})();
