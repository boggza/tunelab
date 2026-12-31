/* ============================================================
   DRIVE / LIGHT IN THE AIR AND ON THE GROUND
     create(T, renderer, w, q) -> pass for Pipeline3D (between the
     picture and its glow): reflections found on the screen (wet or
     polished ground, water) and volumetric fog with light shafts,
     lamp halos and headlight beams. Both at half resolution
     rim(root) -> undo: Fresnel edge light on the player's car
   Ground materials write how much they mirror into alpha (1: not)
   ============================================================ */

const DrivePost = (() => {
  // edge light: sky colour from everywhere, sunlight where the sun is behind the car
  const RIM_HEAD = '\nuniform vec3 uRimSky,uRimSun,uSunD;';
  const RIM = `{vec3 rv=normalize(vViewPosition);float rf=pow(1.-saturate(dot(normal,rv)),4.5)*(1.-smoothstep(.08,.45,length(fwidth(normal))));vec3 rn=inverseTransformDirection(normal,viewMatrix),rw=inverseTransformDirection(rv,viewMatrix);
    outgoingLight+=rf*(uRimSky*(.35+.65*saturate(rn.y*.5+.5))+uRimSun*saturate(dot(rn,uSunD)+.35)*pow(saturate(dot(-rw,uSunD)*.5+.5),2.));}\n#include <opaque_fragment>`;

  function rim(root, cabin, U) {
    const old = new Map();
    root.traverse(o => {
      if (!o.isMesh) return; for (let p = o; p; p = p.parent) if (p === cabin) return;
      for (const m of [].concat(o.material)) if (m.isMeshStandardMaterial && !m.transparent && !old.has(m)) {
        const a = m.onBeforeCompile, k = m.customProgramCacheKey; old.set(m, [a, k]);
        m.onBeforeCompile = (s, r) => { a.call(m, s, r); s.uniforms.uRimSky = U.uRimSky; s.uniforms.uRimSun = U.uRimSun; s.uniforms.uSunD = U.uSunD; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>' + RIM_HEAD).replace('#include <opaque_fragment>', RIM); };
        const key = k.call({ onBeforeCompile: a }); m.customProgramCacheKey = () => 'rim' + key; m.needsUpdate = true;
      }
    });
    return () => { for (const [m, [a, k]] of old) { m.onBeforeCompile = a; m.customProgramCacheKey = k; m.needsUpdate = true; } };
  }

  const HEAD = `precision highp float;varying vec2 uv0;uniform sampler2D tD,tC,tM,tNoise;uniform mat4 iP,P,cam;uniform vec2 px;uniform float uTime,uWater;
    float zAt(vec2 u){return -P[3][2]/(textureLod(tD,u,0.).r*2.-1.+P[2][2]);}
    vec3 view(vec2 u,float z){vec2 n=(u*2.-1.+vec2(P[2][0],P[2][1]))*-z;return vec3(n.x/P[0][0],n.y/P[1][1],z);}
    float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
    float isWater(vec3 w,float far){return uWater>-900.&&abs(w.y-uWater)<.015+far*far*2e-6?1.:0.;}`;

  const SSR = `
    void main(){gl_FragColor=vec4(0.);float z=zAt(uv0);if(z<-420.)return;vec3 p=view(uv0,z);vec3 w=(cam*vec4(p,1.)).xyz;float wat=isWater(w,-z),m=max(1.-textureLod(tM,uv0,0.).a,wat);if(m<.03)return;
      vec2 e=px*2.;vec3 a=view(uv0+vec2(e.x,0.),zAt(uv0+vec2(e.x,0.)))-p,a2=p-view(uv0-vec2(e.x,0.),zAt(uv0-vec2(e.x,0.))),b=view(uv0+vec2(0.,e.y),zAt(uv0+vec2(0.,e.y)))-p,b2=p-view(uv0-vec2(0.,e.y),zAt(uv0-vec2(0.,e.y)));
      if(abs(a2.z)<abs(a.z))a=a2;if(abs(b2.z)<abs(b.z))b=b2;
      vec3 up=normalize((vec4(0.,1.,0.,0.)*cam).xyz),n=normalize(cross(a,b));if(dot(n,up)<.8||wat>.5)n=up;      // ground: never mirrors sideways
      vec2 q=(textureLod(tNoise,w.xz*(wat>.5?.13:.9)+uTime*wat*vec2(.013,.009),0.).rb-.5);n=normalize(n+(mat3(transpose(mat3(cam)))*vec3(q.x,0.,q.y))*(wat>.5?.09:.018*(1.3-m)));
      vec3 v=normalize(p),r=reflect(v,n);if(r.z>.6)return;
      float t=.12+.1*ign(gl_FragCoord.xy),last=0.,hit=0.;vec2 u=uv0;
      p+=n*(.02-z*.0012);
      for(int i=0;i<STEPS;i++){vec3 s=p+r*t;if(s.z>-.05)return;vec4 c=P*vec4(s,1.);u=c.xy/c.w*.5+.5;if(any(lessThan(u,vec2(0.)))||any(greaterThan(u,vec2(1.))))return;
        float g=zAt(u)-s.z;if(g>0.){if(g<(t-last)*1.4+.35){hit=1.;break;}}last=t;t*=GROW;}
      if(hit<.5)return;
      float lo=last,hi=t;for(int i=0;i<5;i++){float k=(lo+hi)*.5;vec3 s=p+r*k;vec4 c=P*vec4(s,1.);u=c.xy/c.w*.5+.5;if(zAt(u)>s.z)hi=k;else lo=k;}
      if(textureLod(tD,u,0.).r>.99999)return;
      vec2 f=smoothstep(vec2(0.),vec2(.1,.12),u)*smoothstep(vec2(0.),vec2(.1,.06),1.-u);
      gl_FragColor=vec4(min(textureLod(tC,u,0.).rgb,vec3(6.)),f.x*f.y*(1.-smoothstep(.1,.6,r.z))*(1.-smoothstep(250.,420.,-z)));}`;

  const AIR = `uniform sampler2D tS,uLamp;uniform mat4 sm;uniform vec3 uSunD,uSunC,uAmb,uLampColor,b0,b1;uniform vec4 uLampBox;uniform float uDens,uH,uBase,uNight,uLampTop,uOut,uBeam,uFar;
    #include <packing>
    void main(){float z=zAt(uv0);vec3 p=view(uv0,z),d=mat3(cam)*normalize(p),o=cam[3].xyz;float L=min(length(p),uFar),ds=L/float(STEPS),T=1.,c=dot(d,uSunD);
      float ph=min(2.4,.35+.66*pow(1.49-1.4*c,-1.5));vec3 acc=vec3(0.);float t=ds*ign(gl_FragCoord.xy);
      for(int i=0;i<STEPS;i++){vec3 x=o+d*t;t+=ds;
        float s=uDens*exp(-max(x.y-uBase,0.)/uH)*(.55+.9*textureLod(tNoise,x.xz*.006+vec2(uTime*.0012,x.y*.02),0.).r);
        vec4 h=sm*vec4(x,1.);float lit=uOut;if(all(greaterThan(h.xyz,vec3(0.)))&&all(lessThan(h.xyz,vec3(1.))))lit=step(h.z-.0008,unpackRGBAToDepth(textureLod(tS,h.xy,0.)));
        vec3 l=uAmb+uSunC*lit*ph;
        if(uNight>.02){float g=textureLod(uLamp,x.xz*uLampBox.xy+uLampBox.zw,0.).r;l+=uLampColor*g*g*uNight*.16*(1.-smoothstep(uLampTop*.35,uLampTop,x.y));}
        if(uBeam>.0){vec3 k=x-b0;float a=length(k),q=dot(k/a,b1);l+=vec3(1.,.95,.86)*uBeam*smoothstep(.86,.985,q)/(1.+a*a*.018)*smoothstep(.2,1.5,a);}
        float e=exp(-s*ds);acc+=T*(1.-e)*l;T*=e;}
      gl_FragColor=vec4(acc,T);}`;

  const MIX = `uniform sampler2D tR,tA;uniform float uR,uA;
    void main(){vec4 s=textureLod(tC,uv0,0.);// one pixel far brighter than all around it is a stray glint: the glow would blow it up to a flashing square
      vec3 nb=max(max(textureLod(tC,uv0+vec2(px.x,0.),0.).rgb,textureLod(tC,uv0-vec2(px.x,0.),0.).rgb),max(textureLod(tC,uv0+vec2(0.,px.y),0.).rgb,textureLod(tC,uv0-vec2(0.,px.y),0.).rgb));vec3 col=min(s.rgb,min(nb*1.3+.5,vec3(60.)));if(!(col.r+col.g+col.b>=0.))col=vec3(0.);float z=zAt(uv0);
      if(uR>.5&&z>-420.){vec3 p=view(uv0,z),w=(cam*vec4(p,1.)).xyz;float wat=isWater(w,-z),m=max(1.-textureLod(tM,uv0,0.).a,wat);
        if(m>.03){float f=1.-saturate2(-normalize(mat3(cam)*p).y);f=.03+.97*f*f*f*f*f;vec2 e=px*(1.+3.*(1.-m));
          vec4 r=textureLod(tR,uv0,0.)*.36;r+=(textureLod(tR,uv0+vec2(0.,e.y*2.),0.)+textureLod(tR,uv0-vec2(0.,e.y*2.),0.))*.2+(textureLod(tR,uv0+vec2(e.x*1.5,0.),0.)+textureLod(tR,uv0-vec2(e.x*1.5,0.),0.))*.12;
          if(r.a>.01)col=mix(col,r.rgb,min(1.,r.a)*f*m);}}
      if(uA>.5){vec4 a=vec4(0.);float ws=0.;for(int i=0;i<5;i++){vec2 o=i==0?vec2(0.):vec2(i<3?-1.:1.,i==1||i==3?-1.:1.)*px*2.6;float k=1./(1.+abs(zAt(uv0+o)-z)*4./(1.-z*.05));k*=i==0?1.:.9;a+=textureLod(tA,uv0+o,0.)*k;ws+=k;}a/=ws;col=col*a.a+a.rgb;}
      gl_FragColor=vec4(col,1.);}`.replace('void main', 'float saturate2(float x){return clamp(x,0.,1.);}\n    void main');

  function create(T, renderer, w, q) {
    const V = v => ({ value: v }), U = w.U, light = w.sky.light, cam3 = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), tri = new T.BufferGeometry(); let W = 0, H = 0, half = [], out = null;
    tri.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    const base = { tD: V(null), tC: V(null), tM: V(null), tNoise: U.tNoise, iP: V(new T.Matrix4()), P: V(new T.Matrix4()), cam: V(new T.Matrix4()), px: V(new T.Vector2()), uTime: U.uTime, uWater: U.uWater };
    const air = { tS: V(null), uLamp: U.uLamp, sm: V(light.shadow.matrix), uSunD: U.uSunD, uSunC: V(new T.Color()), uAmb: V(new T.Color()), uLampColor: U.uLampColor, uLampBox: U.uLampBox, uDens: V(0), uH: V(14), uBase: V(0), uNight: U.uNight, uLampTop: V(Math.min(U.uLampTop.value, 14)), uOut: V(1), uBeam: V(0), b0: V(new T.Vector3()), b1: V(new T.Vector3()), uFar: V(110) };
    const mat = (frag, u, defines = {}) => new T.ShaderMaterial({ uniforms: { ...base, ...u }, defines, vertexShader: 'varying vec2 uv0;void main(){uv0=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: HEAD + frag, depthTest: false, depthWrite: false, blending: T.NoBlending });
    const mix = { tR: V(null), tA: V(null), uR: V(0), uA: V(1) }, mS = mat(SSR, {}, { STEPS: q.ssr, GROW: q.ssr > 20 ? '1.3' : '1.38' }), mA = mat(AIR, air, { STEPS: q.air }), mM = mat(MIX, mix), mesh = new T.Mesh(tri, mM), sc = new T.Scene(); mesh.frustumCulled = false; sc.add(mesh);
    const pass = (m, rt) => { mesh.material = m; renderer.setRenderTarget(rt); renderer.render(sc, cam3); };
    const free = () => { for (const r of half) r.dispose(); if (out) out.dispose(); half = []; out = null; };
    const s = {
      // src: the picture so far; main: the target with depth and mirror strength; returns the new picture
      render(src, main, camera, a, b) {
        if (a !== W || b !== H || !out) { free(); W = a; H = b; const o = { type: T.HalfFloatType, depthBuffer: false }; half = [0, 1].map(() => new T.WebGLRenderTarget(Math.ceil(a / 2), Math.ceil(b / 2), o)); out = new T.WebGLRenderTarget(a, b, o); }
        base.tD.value = main.depthTexture; base.tC.value = src.texture; base.tM.value = main.texture; base.iP.value.copy(camera.projectionMatrixInverse); base.P.value.copy(camera.projectionMatrix); base.cam.value.copy(camera.matrixWorld); base.px.value.set(1 / a, 1 / b);
        const mirrors = U.uWet.value > 0.02 || w.map.deck || U.uWater.value > -900, sh = light.shadow.map;
        const shadows = renderer.shadowMap.autoUpdate, clear = renderer.autoClear; renderer.shadowMap.autoUpdate = false; renderer.autoClear = false;
        mix.uR.value = mirrors ? 1 : 0; if (mirrors) pass(mS, half[0]);
        air.tS.value = sh ? sh.texture : null; if (sh) pass(mA, half[1]); mix.uA.value = sh ? 1 : 0;
        mix.tR.value = half[0].texture; mix.tA.value = half[1].texture; pass(mM, out);
        renderer.shadowMap.autoUpdate = shadows; renderer.autoClear = clear;
        return out;
      },
      // how thick the air is and what lights it; p, f: headlights position and direction (or null)
      air(y, covered, p, f, k) {
        const S = w.sky, n = S.night, W2 = { clear: 0.0006, cloudy: 0.001, fog: 0.011, rain: 0.0024 }[S.weather], low = 1 - Math.min(1, Math.max(0, S.sun.y) / 0.35);
        air.uDens.value = covered ? 0.0035 : W2 * (1 + 1.6 * low + 0.8 * n); air.uH.value = S.weather === 'fog' ? 22 : 12; air.uBase.value = y; air.uOut.value = covered ? 0 : 1;
        air.uSunC.value.copy(S.light.color).multiplyScalar(S.light.intensity * (n > 0.6 ? 0.12 : S.weather === 'fog' ? 0.34 : 0.3)); air.uAmb.value.copy(w.scene.fog.color).multiplyScalar(covered ? 0.12 : 0.8);
        U.uRimSky.value.copy(S.rim).multiplyScalar(covered ? 0.25 : 1); air.uBeam.value = p ? k : 0; if (p) { air.b0.value.copy(p); air.b1.value.copy(f); }
      },
      dispose() { free(); mS.dispose(); mA.dispose(); mM.dispose(); tri.dispose(); }
    };
    return s;
  }

  return { create, rim, RIM, RIM_HEAD };
})();
