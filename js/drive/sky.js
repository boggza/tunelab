/* ============================================================
   DRIVE / SKY: time of day and weather
     create(T, renderer, scene, U) -> set(hour, weather), update()
   One sun or moon with a shadow map that follows the car, sky light
   and reflections made from the sky itself, clouds, stars, haze,
   rain. U are the uniforms every world material shares (wetness,
   lamps at night).
   ============================================================ */

const DriveSky = (() => {
  const WEATHER = {
    clear: { name: 'Clear', cloud: 0.28, sun: 1, fog: 1, wet: 0, rain: 0 },
    cloudy: { name: 'Cloudy', cloud: 0.82, sun: 0.3, fog: 1.5, wet: 0, rain: 0 },
    fog: { name: 'Fog', cloud: 0.7, sun: 0.22, fog: 9, wet: 0.25, rain: 0 },
    rain: { name: 'Rain', cloud: 1, sun: 0.07, fog: 3, wet: 1, rain: 1 }
  };
  // sun height -> [zenith, horizon, sunlight, light power, sky power]
  const PAL = [[-0.32, '#070b17', '#121a2c', '#9db4e8', 0.4, 0.3], [-0.13, '#141f42', '#4d4560', '#9db4e8', 0.36, 0.45], [-0.02, '#2a4680', '#d98a63', '#ff8a4a', 0.6, 0.7], [0.03, '#2c4f90', '#eb9c62', '#ff8d48', 1.5, 0.75], [0.09, '#2f5fa8', '#f2b27a', '#ffa865', 2.1, 0.85], [0.28, '#2f6fc4', '#c3d6e8', '#ffe2bd', 3.5, 1], [0.9, '#2264bd', '#b4d2ec', '#fff5e6', 4.2, 1.1]];

  function create(T, renderer, scene, U, noiseTex, q) {
    const C = h => new T.Color(h), sun = new T.Vector3(), light = new T.DirectionalLight('#fff', 3), hemi = new T.HemisphereLight('#bcd3ee', '#6b6456', 0.5);
    light.castShadow = true;
    light.shadow.mapSize.set(q.shadow, q.shadow);
    const R = q.shadowRange, cam = light.shadow.camera;
    cam.left = cam.bottom = -R; cam.right = cam.top = R; cam.near = 1; cam.far = 420;
    light.shadow.bias = -0.0004; light.shadow.normalBias = 0.05;
    scene.add(light, light.target, hemi);

    const u = { zen: { value: C('#000') }, hor: { value: C('#000') }, sunC: { value: C('#000') }, sun: { value: sun }, cloud: { value: 0.3 }, night: { value: 0 }, t: { value: 0 }, tN: { value: noiseTex }, moon: { value: new T.Vector3(0.4, 0.6, -0.5).normalize() }, env: { value: 0 }, low: { value: C('#333') } };
    const mat = () => new T.ShaderMaterial({
      uniforms: u, side: T.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 d;void main(){d=normalize(position);vec4 p=projectionMatrix*vec4(mat3(modelViewMatrix)*position,1.);gl_Position=p.xyww;}',
      fragmentShader: `varying vec3 d;uniform vec3 zen,hor,sunC,sun,moon,low;uniform float cloud,night,t,env;uniform sampler2D tN;
        float h(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
        void main(){vec3 v=normalize(d);float y=max(v.y,0.);
          float s=max(dot(v,sun),0.);
          vec3 c=mix(hor,zen,pow(smoothstep(0.,.62,y),.62));
          c+=sunC*(pow(s,6.)*.12+pow(s,48.)*.22)*(1.-cloud*.75);
          if(night>.02&&v.y>0.){vec3 g=floor(v*190.);float r=h(g);vec3 f=fract(v*190.)-.5;c+=vec3(.9,.95,1.)*step(.9975,r)*smoothstep(.45,.0,length(f))*night*(1.-cloud)*1.6*(.6+.4*sin(t*3.+r*900.));
            float m=dot(v,moon);c+=vec3(.95,.97,1.)*(smoothstep(.99955,.9997,m)*2.2+pow(max(m,0.),700.)*.25)*night*(1.-cloud*.8);}
          c+=sunC*smoothstep(.99965,.99985,s)*22.*(1.-cloud*.98)*(1.-env);
          if(v.y>.015){vec2 q=v.xz/(v.y+.09);float n=texture2D(tN,q*.035+t*.0004).r*.62+texture2D(tN,q*.11-t*.0007).r*.28+texture2D(tN,q*.34).r*.1;
            float k=smoothstep(.72-cloud*.5,.86-cloud*.34,n)*smoothstep(.015,.2,v.y);float e=texture2D(tN,q*.035+sun.xz*.02+t*.0004).r;
            vec3 lit=mix(hor*.72+zen*.12,hor*.95+sunC*.32,clamp(.55+(n-e)*2.4,0.,1.));lit*=mix(1.,.62,cloud*cloud);c=mix(c,lit,k*mix(.86,.96,cloud));}
          if(v.y<0.)c=mix(hor,low,smoothstep(0.,-.12,v.y)*env);
          c=mix(c,vec3(dot(c,vec3(.34,.4,.26))),env*.58);          // light from the sky, not its colour, fills the shadows
          gl_FragColor=vec4(c,1.);}` });
    const dome = new T.Mesh(new T.SphereGeometry(1, 40, 24), mat());
    dome.frustumCulled = false; dome.renderOrder = -10;
    scene.add(dome);
    const envScene = new T.Scene(); envScene.add(new T.Mesh(dome.geometry, dome.material));
    const pm = new T.PMREMGenerator(renderer);
    let envRT = null;
    scene.fog = new T.FogExp2('#aabbcc', 0.0006);

    /* rain: short streaks in a box around the camera */
    const nR = q.rain, rp = new Float32Array(nR * 6), rnd = Surface3D.random(9), drops = Float32Array.from({ length: nR * 3 }, () => rnd());
    const rg = new T.BufferGeometry(); rg.setAttribute('position', new T.BufferAttribute(rp, 3).setUsage(T.DynamicDrawUsage));
    const rain = new T.LineSegments(rg, new T.LineBasicMaterial({ color: '#c4d2e0', transparent: true, opacity: 0.3, depthWrite: false }));
    rain.frustumCulled = false; rain.visible = false;
    scene.add(rain);

    const o = { hour: 12, weather: 'clear', night: 0, wet: 0, rain: 0, light, hemi, sun };
    const lerpPal = h => { let i = 1; while (i < PAL.length - 1 && PAL[i][0] < h) i++; const a = PAL[i - 1], b = PAL[i], t = Math.max(0, Math.min(1, (h - a[0]) / (b[0] - a[0]))); return [C(a[1]).lerp(C(b[1]), t), C(a[2]).lerp(C(b[2]), t), C(a[3]).lerp(C(b[3]), t), a[4] + (b[4] - a[4]) * t, a[5] + (b[5] - a[5]) * t]; };

    o.set = (hour, weather, haze = 1) => {
      o.hour = ((hour % 24) + 24) % 24; o.weather = weather;
      const w = WEATHER[weather], a = (o.hour - 6) / 12 * Math.PI, up = Math.sin(a);
      sun.set(Math.cos(a) * 0.86, up * 0.92, 0.42).normalize();
      const [zen, hor, sc, power, sky] = lerpPal(sun.y), grey = C('#8d99a6').multiplyScalar(Math.max(0.05, Math.min(1, sky * 0.9 - 0.12)));
      o.night = 1 - DriveGround.smooth(-0.08, 0.12, sun.y);
      const g = w.cloud > 0.5 ? (w.cloud - 0.4) * 1.35 : 0;
      zen.lerp(grey, Math.min(0.94, g)); hor.lerp(grey.clone().multiplyScalar(1.08), Math.min(0.9, g));
      u.zen.value.copy(zen); u.hor.value.copy(hor); u.sunC.value.copy(sc).multiplyScalar(Math.min(1, power * 0.5) * (0.35 + 0.65 * w.sun)); u.cloud.value = w.cloud; u.night.value = o.night;
      u.low.value.copy(hor).multiplyScalar(0.42);
      light.color.copy(sc); light.intensity = power * w.sun * (sun.y < -0.02 ? 0.8 : 1);
      o.dir = sun.y > -0.02 ? sun.clone() : u.moon.value.clone();
      if (o.dir.y < 0.1) { o.dir.y = 0.1; o.dir.normalize(); }
      hemi.color.copy(hor).lerp(zen, 0.15); hemi.groundColor.copy(hor).multiplyScalar(0.35); hemi.intensity = 0.45 + 0.75 * w.cloud;
      scene.fog.color.copy(hor); scene.fog.density = 0.00042 * w.fog * haze * (1 + o.night * 0.4);
      U.uSunD.value.copy(o.dir); U.uSunC.value.copy(light.color).multiplyScalar(light.intensity); (o.rim = o.rim || new T.Color()).copy(hor).multiplyScalar(0.16 + 0.3 * o.night); U.uRimSun.value.copy(U.uSunC.value).multiplyScalar(o.night > 0.6 ? 0.3 : 0.14);
      o.wet = w.wet; o.rain = w.rain; rain.visible = w.rain > 0;
      U.uWet.value = w.wet; U.uNight.value = Math.max(o.night, w.fog > 5 ? 0.4 : w.rain * 0.12);
      u.env.value = 1;
      const rt = pm.fromScene(envScene, 0, 0.1, 10);
      u.env.value = 0;
      scene.environment = rt.texture; scene.environmentIntensity = 1 + 0.35 * w.cloud + 1.1 * o.night;
      o.exposure = 1.2 + 0.75 * o.night + 0.35 * w.rain;
      if (envRT) envRT.dispose();
      envRT = rt;
    };

    // p: where the car is; vel: its speed; the shadow box moves in whole texels so edges do not crawl
    const right = new T.Vector3(), upv = new T.Vector3();
    o.update = (dt, camera, p, vel, covered) => {
      u.t.value += dt;
      dome.position.copy(camera.position);
      const d = o.dir, tex = 2 * R / q.shadow;
      right.set(d.z, 0, -d.x).normalize(); upv.crossVectors(d, right);
      const f = camera.getWorldDirection(new T.Vector3()), cx = p.x + f.x * R * 0.45, cz = p.z + f.z * R * 0.45, a = Math.round((cx * right.x + p.y * right.y + cz * right.z) / tex) * tex, b = Math.round((cx * upv.x + p.y * upv.y + cz * upv.z) / tex) * tex, c = cx * d.x + p.y * d.y + cz * d.z;
      light.target.position.set(right.x * a + upv.x * b + d.x * c, right.y * a + upv.y * b + d.y * c, right.z * a + upv.z * b + d.z * c);
      light.position.copy(light.target.position).addScaledVector(d, 220);
      if (rain.visible) {
        rain.material.opacity = covered ? 0 : 0.28;
        const c2 = camera.position, B = 26, sx = -vel[0] * 0.018, sz = -vel[2] * 0.018;
        for (let i = 0; i < nR; i++) {
          drops[i * 3 + 1] -= dt * 0.62; if (drops[i * 3 + 1] < 0) drops[i * 3 + 1] += 1;
          const w = (v, o2) => ((v * B * 2 - o2) % (B * 2) + B * 2) % (B * 2) - B + o2, x = w(drops[i * 3], c2.x), z = w(drops[i * 3 + 2], c2.z), y = c2.y - 6 + drops[i * 3 + 1] * 18, k = i * 6;
          rp[k] = x; rp[k + 1] = y; rp[k + 2] = z; rp[k + 3] = x + sx * 0.5 + 0.02; rp[k + 4] = y + 0.34; rp[k + 5] = z + sz * 0.5;
        }
        rg.attributes.position.needsUpdate = true;
      }
    };
    o.horizon = () => u.hor.value;
    o.dispose = () => { pm.dispose(); if (envRT) envRT.dispose(); dome.geometry.dispose(); dome.material.dispose(); rg.dispose(); rain.material.dispose(); light.shadow.dispose(); };
    return o;
  }

  return { create, WEATHER };
})();
