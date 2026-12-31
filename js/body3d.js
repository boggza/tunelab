/* ============================================================
   BODY 3D: builds a car body from its real size and layout
   Used for cars no free 3D model exists for (and when a download
   fails). It has the car's own length, width, height, wheelbase,
   roof line, lamp and grille type, and returns the same shape as
   Car3D.build, so every part, paint and light works on it.
   The builder says clearly that these are approximate models.
   ============================================================ */

const Body3D = (() => {
  // id: length width height wheelbase wheel-radius (cm), front lamps, tail lamps, extras
  // lamps: R round, RR twin round, H rectangle, D swept back, S slim, B light bar, P pop-up
  // tails: r round, rr twin round, v upright, h wide, m swept, b light bar
  // extras: box = straight-edged, ch = chrome bumpers, g0/g2 = no/large grille, sp = spare wheel, fast = fastback,
  //         mid = engine behind the seats, one = single cab, hard = hardtop, low = flat nose, kit = flared arches, est = estate rear
  const DATA = `
toyota-gr-yaris 400 181 146 256 33 D m kit
honda-cr-v 459 186 168 266 36 S v
toyota-corolla 463 178 144 270 32 S m
toyota-camry 489 184 145 283 34 S m g2
toyota-prius 460 178 143 275 34 S b fast g0
toyota-rav4 460 186 169 269 36 S h box g2
toyota-century 534 193 151 309 35 H h box g2
lexus-lfa 451 190 122 261 34 D m front
lexus-is-350 467 181 143 280 33 D m g2
nissan-patrol-y62 517 200 194 308 40 H v box g2
mitsubishi-3000gt-vr-4 456 184 128 247 32 P b g0 fast
mitsubishi-outlander 471 186 175 271 37 S h box g2
bmw-z4-m40i 432 186 130 247 34 D m g2
audi-rs-3 454 185 141 263 34 D h g2 kit
porsche-cayenne-turbo 493 198 167 290 38 D b
volkswagen-id-3 426 181 157 277 35 D m g0
opel-astra 437 186 147 268 33 S m g0
opel-corsa 406 177 143 254 32 D m
ferrari-purosangue 497 203 159 302 38 S m fast
alfa-romeo-giulia-quadrifoglio 464 187 143 282 34 D m
fiat-panda 365 164 155 230 29 H v
lancia-delta-hf-integrale 390 177 137 248 30 RR h box kit
maserati-mc20 467 197 122 270 35 D m g0
lotus-elise 373 172 112 230 29 R rr mid g0
ford-fiesta-st 407 174 147 249 32 D v g2
chevrolet-chevelle-ss-454 481 192 134 284 34 RR h ch hard
cadillac-ct5-v-blackwing 495 188 144 295 35 S v g2
buick-gnx 509 182 143 275 32 H h box
rivian-r1t 552 202 192 345 41 R b box g0 crew
lucid-air-grand-touring 498 194 141 296 36 S b g0 fast
volvo-240-estate 479 171 146 265 31 H v box ch
volvo-s60 476 185 143 287 34 S v
polestar-2 461 186 147 274 35 S b box g0 fast
saab-900-turbo 469 169 142 252 31 H h box fast
peugeot-208 406 175 143 254 32 D b
renault-megane-rs-trophy 437 187 144 267 34 D b kit
alpine-a110 418 180 125 242 32 RR b mid g0
hyundai-elantra-n 468 183 142 272 34 S b fast
hyundai-ioniq-5-n 472 194 158 300 36 S h box g0
hyundai-tucson 451 187 165 268 36 S b g2
kia-stinger-gt 483 187 140 291 34 D b fast
kia-ev6-gt 470 189 155 290 36 S b g0 fast
genesis-g70-3-3t 469 185 140 284 34 S h g2
skoda-octavia-rs 470 183 145 268 34 S m est
cupra-leon-vz 440 180 144 269 34 S b
lada-niva 374 168 164 220 34 R v box ch
byd-seal 480 188 146 292 35 S b g0 fast
byd-dolphin 429 177 157 270 33 D b g0
xiaomi-su7-max 500 196 144 300 37 D b g0 fast
tata-nano 310 150 165 223 25 D v g0
mahindra-thar 399 182 184 245 40 R v box g2 sp
rimac-nevera 475 199 121 275 35 S b g0
toyota-supra-a70 462 175 131 260 32 P h fast box
toyota-gr-corolla 441 185 146 264 33 D b kit
toyota-starlet-gt-turbo-ep82 377 160 138 230 28 H h box
toyota-2000gt 418 160 116 233 31 R rr fast ch
toyota-land-cruiser-70 460 179 194 273 39 R v box ch
toyota-fj-cruiser 467 190 181 269 39 R v box
toyota-yaris 394 175 150 256 31 D m
nissan-cefiro-a31 469 170 138 267 31 H h box
nissan-stagea-260rs 480 176 149 272 33 H h box
nissan-pulsar-gti-r 398 169 140 243 30 H h box
nissan-leaf 449 179 154 270 33 D v g0
subaru-outback 487 188 168 275 36 D h est
toyota-aristo-v300-jzs161 481 180 144 280 33 RR h
mclaren-f1 429 182 114 272 33 D rr g0
nissan-navara 526 185 184 315 38 D v g2 crew
honda-civic-type-r-ep3 414 170 143 257 31 D v
honda-civic-type-r-fd2 454 177 143 270 32 D m
honda-integra-type-r-dc5 439 173 139 257 31 D v fast
honda-crx-ef 376 168 127 230 28 H h box fast
honda-prelude-bb6 453 175 132 259 32 H h box
honda-s660 340 148 118 229 28 D v mid g0
honda-nsx-nc1 449 194 121 263 35 S h g0
honda-beat 330 140 118 228 26 R h mid g0
honda-jazz 404 169 153 253 30 D v
honda-ridgeline 534 200 180 318 38 D v g2 crew
acura-rsx-type-s 438 173 140 257 31 D v fast
acura-integra-type-s 473 190 141 274 34 S h fast
mazda-rx-3 408 160 137 231 29 RR rr box ch
mazda-mazdaspeed3 449 177 146 264 32 D v
mitsubishi-lancer-evolution-iii 431 170 142 250 31 H h box
mitsubishi-galant-vr-4 456 170 144 260 31 H h box
subaru-svx 463 177 130 261 32 S b g0 fast
lexus-is-f 466 182 142 273 33 D m
lexus-rc-f 471 185 139 273 34 S m g2
lexus-lx-600 510 199 189 285 40 S b box g2
infiniti-g35-coupe 463 182 139 285 33 D m
infiniti-g37-coupe 465 182 140 285 33 D m
suzuki-cappuccino 330 140 119 206 27 H rr
suzuki-alto-works 340 148 150 246 28 R v
daihatsu-copen 340 148 125 223 27 R r
bmw-2002-turbo 422 162 141 250 29 R rr box ch
bmw-3-0-csl-e9 466 173 137 262 32 RR h box ch
bmw-z3-m-coupe 403 174 128 246 31 D m est
mercedes-benz-sl-55-amg-r230 454 183 130 256 33 RR m
mercedes-benz-eqs-580 522 193 151 321 37 D b g0 fast
audi-rs-2-avant 451 170 139 260 32 H b box
audi-s3-8v 426 178 140 260 32 D h g2
volkswagen-up-gti 360 164 148 241 30 D v
volkswagen-jetta-gli 470 180 146 269 33 S h
volkswagen-amarok 535 191 188 327 40 S v g2 crew
porsche-944-turbo 420 174 128 240 31 P h fast g0
porsche-928-gts 452 189 128 250 33 P m fast g0
porsche-macan-gts 473 193 160 281 37 D b
opel-kadett-gsi 400 166 140 252 29 H v box
opel-astra-opc-j 447 184 148 270 34 D m
wartburg-353 422 164 149 245 31 H v box ch
ferrari-f355 425 190 117 245 32 P rr g0
ferrari-360-modena 448 192 121 260 33 D rr g0
ferrari-296-gtb 457 196 119 260 34 S h g0
ferrari-f12berlinetta 462 194 127 272 35 D r
ferrari-roma 466 197 130 267 35 S rr g2
ferrari-dino-246-gt 424 170 114 234 32 R rr mid g0
alfa-romeo-gtv6 426 166 130 240 30 RR h box fast
alfa-romeo-stelvio-quadrifoglio 470 196 168 282 38 D m
fiat-124-spider-abarth 405 174 123 231 31 D h
lancia-stratos-hf 371 175 111 218 31 P r mid g0
de-tomaso-pantera 427 183 110 251 33 P h box g0
jaguar-f-pace-svr 474 207 167 287 39 S h g2
ariel-atom-4 341 188 112 239 29 R r mid g0
tvr-griffith 389 173 120 228 31 R rr
tvr-cerbera 428 186 122 257 32 RR rr
noble-m600 436 191 112 252 33 D rr g0
bentley-bentayga 514 200 174 299 40 RR h g2
ford-escort-rs-cosworth 421 173 142 255 32 H v box kit
ford-escort-rs1600-mk1 398 157 135 240 29 R v box ch
ford-escort-rs2000-mk2 414 157 141 240 29 RR h box low
ford-focus-rs-mk2 440 184 150 264 33 D v kit
ford-puma-st 423 181 153 259 34 D m
vauxhall-lotus-carlton 477 193 144 273 33 H b box
peugeot-106-gti 369 162 137 238 28 H v
peugeot-206-gti 383 167 143 244 29 D v
peugeot-208-gti 397 174 146 254 31 D m
peugeot-306-gti-6 400 169 138 258 29 H v
renault-clio-v6 381 181 136 251 32 D v kit
renault-clio-williams 371 164 139 247 28 H v
renault-megane-rs-275-trophy-mk3 430 185 143 264 34 D m fast
citroen-saxo-vts 374 162 136 238 28 H v
bugatti-eb110 440 194 112 255 33 H r g0
seat-ibiza-cupra-6l 398 170 144 246 30 D m
seat-leon-cupra-r-mk1 418 174 145 251 31 D m
cupra-formentor-vz5 445 185 152 268 35 S b
volvo-v70-r 471 180 147 276 33 H v
volvo-p1800 440 170 128 245 33 R h ch fast
saab-9-3-aero 463 176 144 267 32 D h
ford-mustang-mach-e-gt 474 188 162 298 36 S v g0 fast
ford-maverick 507 184 174 308 36 H v box crew
ford-bronco-1966 386 174 181 234 38 R v box ch
chevrolet-bel-air-1957 508 188 154 292 36 R v ch hard fin
chevrolet-nova-ss-1970 482 184 133 282 34 R h ch
chevrolet-el-camino-ss-1970 525 192 138 295 34 RR h ch one long
chevrolet-c10-pickup-1972 490 201 178 292 38 R v box ch one
chevrolet-impala-ss-1996 543 197 142 295 35 H h
chevrolet-colorado-zr2 540 196 199 334 42 S v box g2 crew kit
dodge-neon-srt-4 443 171 142 267 32 D v
plymouth-road-runner-1969 515 194 139 295 34 RR h ch hard
plymouth-superbird 561 194 156 295 34 P h fast nose
buick-grand-national 509 182 143 275 32 H h box
oldsmobile-442-1970 516 194 134 284 34 RR v ch hard
cadillac-cts-v-2nd-gen 487 184 145 288 34 H v g2
lincoln-continental-1961 539 200 136 312 36 RR h box ch
jeep-cherokee-xj 428 172 162 258 36 H v box
hummer-h1-alpha 469 220 195 330 47 R v box g0
gmc-syclone 458 173 152 275 32 H v box one
gmc-hummer-ev 551 220 201 344 45 B v box g0 crew
tesla-roadster-2008 395 187 113 235 31 D rr mid g0
ssc-tuatara 463 200 107 268 34 D h g0
vector-w8 437 193 108 262 32 P h box g0
hyundai-genesis-coupe-3-8 463 187 139 282 33 D m
hyundai-veloster-n 426 181 140 265 33 D m fast
hyundai-i30-n 434 180 145 265 33 D m
hyundai-kona-n 422 180 157 260 34 S h kit
kia-telluride 500 199 175 290 39 H v box g2
holden-monaro-cv8 479 184 140 279 33 D m
holden-commodore-ss-ute-vf 508 190 147 301 34 D v one long
ford-falcon-xr6-turbo-fg-x 494 187 145 284 33 D m
lada-vesta-sport 442 177 148 264 32 D m
uaz-hunter 410 173 203 238 39 R v box g2 sp
moskvich-412 412 155 148 240 30 H v box ch
skoda-favorit 382 162 141 245 28 H h box
skoda-130-rs 400 172 134 240 30 RR h box ch kit g0
dacia-sandero 409 185 150 260 32 D v
zastava-yugo-45 349 154 139 215 27 R h box
proton-saga 433 169 149 247 30 D v
perodua-myvi 390 174 152 250 31 D v
mahindra-scorpio-n 466 192 186 275 39 D v box g2
nio-et7 510 199 151 306 37 S b g0 fast
zeekr-001 497 200 156 301 38 S b g0 fast`;

  let table = null;
  const find = id => {
    if (!table) table = new Map(DATA.trim().split('\n').map(l => { const [k, ...r] = l.split(' '); return [k, r]; }));
    return table.get(id);
  };

  // where things sit from tail (0) to nose (1) and how high (of the car's height)
  const TYPE = {
    //          front overhang, rear glass base, roof end, roof start, windshield base | nose, windshield base, tail heights | lean of the sides
    sedan:     { fo: 0.185, a: [0.155, 0.31, 0.56, 0.705], y: [0.5, 0.655, 0.68], lean: 0.2 },
    coupe:     { fo: 0.185, a: [0.13, 0.35, 0.535, 0.69], y: [0.5, 0.67, 0.69], lean: 0.22 },
    hatchback: { fo: 0.2, a: [0.025, 0.09, 0.575, 0.755], y: [0.5, 0.635, 0.62], lean: 0.18 },
    wagon:     { fo: 0.185, a: [0.02, 0.075, 0.57, 0.71], y: [0.5, 0.65, 0.65], lean: 0.18 },
    suv:       { fo: 0.19, a: [0.02, 0.065, 0.6, 0.745], y: [0.545, 0.625, 0.6], lean: 0.16 },
    pickup:    { fo: 0.17, a: [0.425, 0.455, 0.635, 0.755], y: [0.55, 0.625, 0.61], lean: 0.17 },
    supercar:  { fo: 0.225, a: [0.13, 0.41, 0.565, 0.785], y: [0.45, 0.61, 0.68], lean: 0.25 },
    roadster:  { fo: 0.195, a: [0.33, 0.4, 0.545, 0.68], y: [0.48, 0.63, 0.65], lean: 0.12 }
  };
  const SIZE = { hatchback: [415, 175, 146, 257], coupe: [455, 182, 137, 265], sedan: [475, 183, 145, 280], wagon: [475, 183, 148, 278], suv: [470, 189, 170, 275], pickup: [535, 192, 185, 325], supercar: [455, 196, 118, 263], roadster: [405, 174, 125, 240] };

  const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), smooth = t => t * t * (3 - 2 * t);
  const NAMES = ['paint', 'glass', 'headlight', 'taillight', 'black', 'chrome', 'well'];

  function layout(car) {
    const row = find(car.id), year = parseInt(car.years) || 2015;
    const body = TYPE[car.body] ? car.body : 'sedan', t = TYPE[body];
    const n = row ? row.slice(0, 5).map(Number) : [...SIZE[body], 0];
    const words = row ? row.slice(5) : year < 1974 ? ['R', 'h', 'box', 'ch'] : year < 1993 ? ['H', 'h', 'box'] : year < 2016 ? ['D', 'm'] : ['S', 'm'];
    const has = w => words.includes(w, 2), L = n[0] / 100, W = n[1] / 200, H = n[2] / 100, wb = n[3] / 100, R = (n[4] || clamp(H * 22, 29, 40)) / 100;
    const o = { L, W, H, wb, R, year, body, front: words[0], tail: words[1], has, box: has('box'), a: t.a.slice(), y: t.y.slice(), lean: t.lean, fo: t.fo };
    if (has('fast')) { o.a[0] = Math.min(o.a[0], body === 'suv' || body === 'wagon' ? 0.03 : 0.07); o.a[1] = body === 'suv' || body === 'wagon' || body === 'hatchback' ? 0.2 : 0.36; }
    if (has('est')) { o.a[0] = 0.03; o.a[1] = 0.1; }
    if (has('front')) { o.a = [0.12, 0.33, 0.49, 0.665]; }
    if (has('mid') && body !== 'supercar') { if (body === 'roadster') o.a = [0.4, 0.45, 0.6, 0.75]; else o.a = [0.17, 0.4, 0.56, 0.75]; o.y = [0.48, 0.64, 0.7]; o.fo = 0.215; }
    if (has('one')) o.a = has('long') ? [0.4, 0.44, 0.565, 0.69] : [0.445, 0.465, 0.6, 0.715];
    if (has('crew')) o.a = [0.375, 0.4, 0.625, 0.745];
    if (has('nose')) o.fo = 0.24;
    if (o.box) { o.lean *= 0.75; o.y[0] += 0.03; if (o.a[3] - o.a[2] > 0.13) o.a[2] += 0.02; }
    if (car.id === 'tata-nano') o.a = [0.02, 0.1, 0.66, 0.87];
    if (car.id === 'ariel-atom-4') o.y = [0.4, 0.52, 0.55];
    return o;
  }

  function build(T, car) {
    const o = layout(car), { L, W, H, R, wb, box, has } = o;
    const xf = wb / 2, x1 = xf + clamp(Math.min(o.fo * L, L - wb - R * 1.1 - 0.13), R * 1.1 + 0.1, 2), x0 = x1 - L, X = t => x0 + t * L;
    const [aR, aRT, aFT, aF] = o.a.map(X), open = o.body === 'roadster', bed = o.body === 'pickup';
    const mats = NAMES.map(name => ({ name, pos: [], nor: [], idx: [] }));
    const [PAINT, GLASS, HEAD, TAIL, BLACK, CHROME, WELL] = [0, 1, 2, 3, 4, 5, 6];

    // a surface: rows of points; cells can be left out or go to another material; mirrored to the left side on request
    function grid(nu, nv, at, mat, mirror) {
      const P = [];
      for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) P.push(at(i, j));
      const N = P.map(() => [0, 0, 0]), tris = [];
      const tri = (a, b, c, m) => {
        const p = P[a], q = P[b], r = P[c], u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], v = [r[0] - p[0], r[1] - p[1], r[2] - p[2]];
        const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
        for (const k of [a, b, c]) for (let e = 0; e < 3; e++) N[k][e] += n[e];
        if (m !== null) tris.push([a, b, c, m]);
      };
      for (let i = 0; i < nu - 1; i++) for (let j = 0; j < nv - 1; j++) {
        const a = i * nv + j, m = typeof mat === 'function' ? mat(i, j) : mat;
        tri(a, a + nv, a + 1, typeof m === 'object' && m ? m[0] : m);
        tri(a + nv, a + nv + 1, a + 1, typeof m === 'object' && m ? m[1] : m);
      }
      for (const s of mirror ? [1, -1] : [1]) {
        const at2 = new Map();
        for (const [a, b, c, m] of tris) {
          const g = mats[m], id = k => {
            const key = m * 1e6 + k; let r = at2.get(key);
            if (r === undefined) {
              at2.set(key, r = g.pos.length / 3);
              const l = Math.hypot(...N[k]) || 1;
              g.pos.push(P[k][0], P[k][1], P[k][2] * s); g.nor.push(N[k][0] / l, N[k][1] / l, N[k][2] / l * s);
            }
            return r;
          };
          if (s > 0) g.idx.push(id(a), id(b), id(c)); else g.idx.push(id(a), id(c), id(b));
        }
      }
    }

    /* ---------- lower body: one skin around the car, from the middle of the tail to the middle of the nose ---------- */

    const bottom = x => (o.body === 'suv' || bed ? 0.2 + H * 0.025 : 0.155) + 0.05 * Math.pow(clamp(Math.abs(x) - wb / 2, 0, 1) / 0.8, 2);
    const yN = o.y[0] * H, yC = o.y[1] * H, yT = o.y[2] * H;
    // height of the shoulder: tail, belt line, hood, nose
    const line = x => {
      if (x > aF) { const t = clamp((x - aF) / (x1 - aF), 0, 1); return lerp(yC, yN, box ? 0.25 * t + 0.75 * t * t * t : 0.45 * t + 0.55 * t * t * t); }
      const t = clamp((aF - x) / (aF - x0), 0, 1), fin = has('fin') ? 0.06 * smooth(clamp((t - 0.75) / 0.2, 0, 1)) : 0;
      return lerp(yC, yT, smooth(clamp(t * 1.25, 0, 1))) - (box ? 0.02 : 0.05) * Math.pow(t, 9) + fin;
    };
    // fenders rise over the wheels where the shoulder line is lower than the wheel arch
    const hump = x => { let h = 0; for (const w of [xf, -xf]) h = Math.max(h, (R * 2.1 + 0.055 - Math.min(line(w), line(w - R * 0.6), line(w + R * 0.6))) * smooth(clamp(1.45 - Math.abs(x - w) / (R * 1.1) * 0.85, 0, 1))); return h; };
    const top = x => line(x) + hump(x);
    const stubby = clamp((0.72 - (L - wb) / 2) / 0.25, 0, 1);   // tiny cars: wheels at the very ends, so squarer corners
    const nx = bed ? 11 : box ? 9 : lerp(has('low') ? 6 : 4.6, 9, stubby), nz = bed ? 4 : box ? 3.4 : lerp(2.6, 3.4, stubby), mx = (x0 + x1) / 2, half = L / 2;
    const flare = has('kit') ? 0.035 : 0.012;
    const wide = x => 1 - 0.05 * Math.pow(clamp((x - 0) / x1, 0, 1), 2) - 0.035 * Math.pow(clamp(x / x0, 0, 1), 2);
    const Wb = W - flare;
    const path = [];
    { // evenly spaced points along the rounded outline
      const raw = [];
      for (let i = 0; i <= 4000; i++) {
        const a = -Math.PI / 2 + Math.PI * i / 4000, x = mx + half * Math.sign(Math.sin(a)) * Math.pow(Math.abs(Math.sin(a)), 2 / nx), z = Wb * wide(x) * Math.pow(Math.abs(Math.cos(a)), 2 / nz);
        raw.push([x, z]);
      }
      let len = 0; const cum = [0];
      for (let i = 1; i < raw.length; i++) cum.push(len += Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]));
      const n = Math.round(len / 0.028);
      for (let i = 0, k = 0; i <= n; i++) { const d = len * i / n; while (k < raw.length - 2 && cum[k + 1] < d) k++; const f = (d - cum[k]) / (cum[k + 1] - cum[k] || 1); path.push([lerp(raw[k][0], raw[k + 1][0], f), lerp(raw[k][1], raw[k + 1][1], f)]); }
      path[0][1] = path[n][1] = 0;
    }
    const PN = path.length, norm = path.map((p, i) => { const a = path[Math.max(0, i - 1)], b = path[Math.min(PN - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return i === 0 ? [-1, 0] : i === PN - 1 ? [1, 0] : [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; });
    const edge = 0.045, rake = o.body === 'supercar' ? 0.3 : has('nose') ? 0.45 : box ? (has('low') ? 0.22 : 0.05) : 0.16, back = o.body === 'hatchback' || o.body === 'suv' || o.body === 'wagon' ? 0.06 : 0.1;
    // point on the skin: i along the outline (may be a fraction), v up (0-1), out = distance above the skin
    function skin(i, v, out = 0, round = 0) {
      const k = clamp(Math.floor(i), 0, PN - 2), f = i - k, a = path[k], b = path[k + 1];
      let x = lerp(a[0], b[0], f), z = lerp(a[1], b[1], f), n0 = lerp(norm[k][0], norm[k + 1][0], f), n1 = lerp(norm[k][1], norm[k + 1][1], f);
      const yb = bottom(x), yt = top(x), y = lerp(yb, yt - edge, v) + edge * Math.sin(round * Math.PI / 2);
      let d = 0.045 * Math.pow(clamp(1 - v / 0.3, 0, 1), 2) + (box ? 0.02 : 0.05) * Math.pow(clamp((v - 0.6) / 0.4, 0, 1), 2) + edge * (1 - Math.cos(round * Math.PI / 2));
      d += n0 * n0 * (n0 > 0 ? rake : back) * Math.pow(clamp((v - 0.42) / 0.58, 0, 1), 1.7) * Math.abs(n0);
      if (!box) d -= 0.012 * Math.exp(-Math.pow((v - 0.72) / 0.07, 2)) * (1 - n0 * n0);   // shoulder line
      for (const w of [xf, -xf]) { const q = Math.hypot(x - w, y - R) / (R * 1.1); d -= flare * n1 * clamp(1.75 - q, 0, 0.75) / 0.75; }
      return [x + n0 * (out - d), y, Math.max(0, z + n1 * (out - d))];
    }
    const ROWS = [...Array.from({ length: 19 }, (_, j) => [j / 18, 0]), [1, 0.34], [1, 0.67], [1, 1]], RN = ROWS.length;
    const Ra = R * 1.1, archY = R;
    const inArch = p => [xf, -xf].find(w => Math.hypot(p[0] - w, p[1] - archY) < Ra && p[2] > W * 0.5);
    const P0 = path.map((_, i) => ROWS.map(([v, r]) => skin(i, v, 0, r)));
    const inside = P0.map(r => r.map(p => inArch(p) !== undefined));
    // points just inside the wheel opening slide onto its rim, so the cut is round
    const snap = (i, j) => {
      const p = P0[i][j];
      if (!inside[i][j]) return p;
      const w = inArch(p), l = Math.hypot(p[0] - w, p[1] - archY) || 1;
      return [w + (p[0] - w) / l * Ra, archY + (p[1] - archY) / l * Ra, p[2]];
    };
    grid(PN, RN, snap, (i, j) => {
      const [a, b, c, d] = [inside[i][j], inside[i + 1][j], inside[i][j + 1], inside[i + 1][j + 1]];
      return [a && b && c ? null : PAINT, b && d && c ? null : PAINT];
    }, true);

    // hood, belt and boot lid
    const cabinX = x => open ? x > aR && x < aF - 0.05 : x > aR + 0.02 && x < aF - 0.02;
    const bedX = x => bed && x < aR - 0.03 && x > x0 + 0.07;
    const rimZ = path.map((_, i) => P0[i][RN - 1][2]), bz = i => Math.max(0, rimZ[i] - 0.035);
    const crown = 0.035, Zs = [1, 0, 0.8, 0.6, 0.4, 0.2, 0, -0.2, -0.4, -0.6, -0.8, 0, -1];
    const flatTop = (i, j) => {
      const p = P0[i][RN - 1], z = j === 0 ? p[2] : j === 12 ? -p[2] : j === 1 ? bz(i) : j === 11 ? -bz(i) : Zs[j] * bz(i), q = p[2] ? z / p[2] : 0;
      const end = Math.min(1, p[2] / (W * 0.7));
      return [p[0], p[1] + crown * end * (1 - q * q) * (bed && p[0] < aR ? 0 : 1) - (p[0] > 0 ? hump(p[0]) : 0) * smooth(clamp((0.97 - Math.abs(q)) / 0.3, 0, 1)), z];
    };
    grid(PN, 13, flatTop, (i, j) => { const x = P0[i][RN - 1][0]; return j > 0 && j < 11 && (cabinX(x) || bedX(x)) ? null : PAINT; });
    // underside, open above the wheels
    grid(PN, 4, (i, j) => { const p = P0[i][0], z = [p[2], Math.min(p[2], W - 0.36), -Math.min(p[2], W - 0.36), -p[2]][j]; return [p[0], p[1], z]; },
      (i, j) => j !== 1 && [xf, -xf].some(w => Math.abs(P0[i][0][0] - w) < Ra) ? null : WELL);
    // wheel wells
    for (const w of [xf, -xf]) {
      const zo = z => Math.min(W - 0.03, z);
      grid(25, 2, (i, j) => { const a = Math.PI * (1.14 - 1.28 * i / 24); return [w + Math.cos(a) * Ra * 1.005, archY + Math.sin(a) * Ra * 1.005, j ? W - 0.36 : zo(W - 0.045)]; }, WELL, true);
      grid(25, 2, (i, j) => { const a = Math.PI * (1.14 - 1.28 * i / 24); return [w + Math.cos(a) * Ra * j, archY + Math.sin(a) * Ra * j, W - 0.36]; }, WELL, true);
    }
    if (bed) { // load bed
      const a = x0 + 0.07, b = aR - 0.03, f = Math.max(R * 2 + 0.03, H * 0.42), zi = Math.min(W - 0.13, bz(idx(a) | 0) - 0.02);
      const loop = [[a, zi], [b, zi], [b, -zi], [a, -zi], [a, zi]];
      grid(5, 2, (i, j) => [loop[i][0], j ? top(loop[i][0]) : f, loop[i][1]], BLACK);
      grid(2, 2, (i, j) => [i ? b : a, f, j ? zi : -zi], BLACK);
    }

    /* ---------- glass house ---------- */

    function idx(x) { let i = PN >> 1; while (i > 0 && path[i][0] > x) i--; while (i < PN - 2 && path[i + 1][0] < x) i++; return i + clamp((x - path[i][0]) / (path[i + 1][0] - path[i][0] || 1), 0, 1); }
    const belt = x => { const i = idx(x), k = Math.floor(i), f = i - k; const a = flatTop(k, 1), b = flatTop(k + 1, 1); return [x, lerp(a[1], b[1], f) - 0.004, lerp(a[2], b[2], f)]; };
    const lean = o.lean * (W / 0.9), Hr = H - 0.035;
    const bowF = 0.09, bowR = 0.05, roofC = 0.035;
    const roofY = s => Hr - (0.05 * Math.pow(1 - s, 2.2) + 0.03 * Math.pow(s, 3)) * (box ? 0.5 : 1) - (o.a[1] < 0.3 || box ? 0 : 0.01);
    const railZ = s => { const b = belt(lerp(aR, aF, clamp(s, 0.12, 0.9)))[2]; return Math.max(0.3, Math.min(b, W * 0.95) - lean); };
    const rail = s => [lerp(aRT, aFT, s), roofY(s), railZ(s)];
    // side of the cabin: s from the rear pillar to the front pillar, q from belt to roof
    const sideAt = (s, q) => {
      const b = belt(lerp(aR, aF, s)), t = rail(s), bow = 0.022 * 4 * q * (1 - q);
      return [lerp(b[0], t[0], q), lerp(b[1], t[1], q), lerp(b[2], t[2], q) + bow];
    };
    const windF = (p, r) => { // windshield
      const e = sideAt(1, p), k = 1 - r * r;
      return [e[0] + lerp(0.16, bowF, p) * k * (o.body === 'suv' || bed ? 0.7 : 1) + 0.02 * 4 * p * (1 - p), e[1] + lerp(crown, roofC, p) * k, e[2] * r];
    };
    const windR = (p, r) => { const e = sideAt(0, p), k = 1 - r * r; return [e[0] - lerp(0.04, bowR, p) * k * (bed ? 0.3 : 1) - (box ? 0.005 : 0.025) * 4 * p * (1 - p), e[1] + lerp(crown, roofC, p) * k, e[2] * r]; };
    const cuts = (list, n) => { const r = []; for (let i = 0; i < list.length - 1; i++) { const m = Math.max(1, Math.round((list[i + 1] - list[i]) * n)); for (let k = 0; k < m; k++) r.push(lerp(list[i], list[i + 1], k / m)); } r.push(list[list.length - 1]); return r; };
    const within = (v, a, b) => v > a - 1e-6 && v < b + 1e-6;
    if (!open) {
      const len = aF - aR, twoDoor = ['coupe', 'supercar'].includes(o.body) || has('one') || o.body === 'hatchback' && L < 3.9;
      const cs = { sedan: 0.17, coupe: 0.24, hatchback: 0.12, wagon: 0.05, suv: 0.06, pickup: 0.07, supercar: 0.36 }[o.body] + (has('fast') && !twoDoor ? 0.06 : 0) - (has('hard') ? 0.04 : 0);
      const ps = has('hard') ? [] : o.body === 'supercar' || o.body === 'coupe' ? [Math.max(cs + 0.14, 0.44)] : has('one') ? [] : twoDoor ? [0.42] : o.body === 'wagon' || o.body === 'suv' && L > 4.3 && !has('fast') ? [0.27, 0.56] : [0.52];
      const pw = 0.03 / len * 2, S = cuts([0, cs, ...ps.flatMap(p => [p - pw / 2, p + pw / 2]), 0.955, 1], 30), Q = cuts([0, 0.045, 0.9, 1], 14);
      const mid = (l, i) => (l[i] + l[i + 1]) / 2;
      const isWin = s => s > cs && s < 0.955 && !ps.some(p => Math.abs(s - p) < pw / 2);
      grid(S.length, Q.length, (i, j) => sideAt(S[i], Q[j]), (i, j) => { const s = mid(S, i), q = mid(Q, j); return !within(q, 0.045, 0.9) ? (q < 0.1 ? BLACK : PAINT) : isWin(s) ? GLASS : s > cs && s < 0.955 ? BLACK : PAINT; }, true);
      const Rr = cuts([-1, -0.93, 0.93, 1], 9), Pp = cuts([0, 0.05, 0.95, 1], 12), rearGlass = has('mid') || o.body === 'supercar' ? 0.8 : 0.88;
      grid(Pp.length, Rr.length, (i, j) => windF(Pp[i], Rr[j]), (i, j) => Math.abs(mid(Rr, j)) > 0.93 ? PAINT : within(mid(Pp, i), 0.05, 0.95) ? GLASS : BLACK);
      const R2 = cuts([-1, -rearGlass, rearGlass, 1], 9), tall = aRT - aR < 0.45, P2 = cuts([0, tall ? 0.1 : 0.07, 0.93, 1], 12);
      grid(P2.length, R2.length, (i, j) => windR(P2[i], R2[j]), (i, j) => Math.abs(mid(R2, j)) > rearGlass || !within(mid(P2, i), tall ? 0.1 : 0.07, 0.93) ? PAINT : GLASS);
      const Rs = cuts([0, 1], 24), Rz = cuts([-1, 1], 9);
      grid(Rs.length, Rz.length, (i, j) => { const s = Rs[i], r = Rz[j], t = rail(s), k = 1 - r * r; return [t[0] + (bowF * s * (o.body === 'suv' || bed ? 0.7 : 1) - bowR * (1 - s) * (bed ? 0.3 : 1)) * k, t[1] + roofC * k, t[2] * r]; }, PAINT);
    } else { // windshield frame only
      const Rr = cuts([-1, -0.94, 0.94, 1], 9), Pp = cuts([0, 0.05, 0.93, 1], 12);
      grid(Pp.length, Rr.length, (i, j) => { const p = windF(Pp[i] * 0.86, Rr[j]); return p; }, (i, j) => Math.abs((Rr[j] + Rr[j + 1]) / 2) > 0.94 || !within((Pp[i] + Pp[i + 1]) / 2, 0.05, 0.93) ? BLACK : GLASS);
      if (car.id !== 'ariel-atom-4') for (const s of [-1, 1]) grid(9, 2, (i, j) => { const a = Math.PI * i / 8, q = belt(aR + 0.05); return [aR - 0.05 + j * 0.05, q[1] + Math.sin(a) * (H - q[1]) * 0.75, s * W * 0.42 + Math.cos(a) * 0.17]; }, CHROME);
    }

    /* ---------- lamps, grille, bumpers, trim: patches that follow the skin ---------- */

    // patch between outline distances a..b (metres from the middle of the nose or tail) and heights y0..y1; shape rounds the corners
    const cumL = [0]; for (let i = 1; i < PN; i++) cumL.push(cumL[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
    const step = cumL[PN - 1] / (PN - 1), vOf = (i, y) => { const x = path[Math.round(clamp(i, 0, PN - 1))][0]; return clamp((y - bottom(x)) / (top(x) - edge - bottom(x)), 0, 1); };
    function patch(end, a, b, y0, y1, mat, { out = 0.006, round = 6, skew = 0, both = true, n = 14 } = {}) {
      const at = (i, j) => {
        let u = 2 * i / n - 1, w = 2 * j / n - 1;
        // square grid to a rounded shape
        const l = Math.pow(Math.pow(Math.abs(u), round) + Math.pow(Math.abs(w), round), 1 / round) || 1, m = Math.max(Math.abs(u), Math.abs(w));
        u *= m / l; w *= m / l;
        const d = lerp(a, b, (u + 1) / 2), y = lerp(y0, y1, (w + 1) / 2) + skew * (u + 1) / 2, k = end > 0 ? PN - 1 - d / step : d / step;
        const e = Math.max(Math.abs(u), Math.abs(w));
        return skin(k, vOf(k, y), out * (e > 0.98 ? -0.6 : 1));
      };
      grid(n + 1, n + 1, at, mat, both);
    }
    const face = W * wide(x1), yNose = top(x1 - 0.1), lampY = yNose - (box ? 0.13 : 0.12) * Math.min(1, H / 1.45), lampH = 0.075 * Math.min(1.3, H / 1.4);
    const F = { // headlamps: distance from the middle, heights
      R: () => { const r = Math.min(0.1, lampH * 1.15); patch(1, face * 0.78 - r, face * 0.78 + r, lampY - r, lampY + r, CHROME, { round: 2, out: 0.004 }); patch(1, face * 0.78 - r * 0.86, face * 0.78 + r * 0.86, lampY - r * 0.86, lampY + r * 0.86, HEAD, { round: 2, out: 0.014 }); },
      RR: () => { const r = lampH * 0.95; for (const z of [0.85, 0.85 - 2.3 * r / face]) { patch(1, face * z - r, face * z + r, lampY - r, lampY + r, CHROME, { round: 2, out: 0.004 }); patch(1, face * z - r * 0.85, face * z + r * 0.85, lampY - r * 0.85, lampY + r * 0.85, HEAD, { round: 2, out: 0.013 }); } },
      H: () => patch(1, face * 0.6, face * 1.0, lampY - lampH, lampY + lampH, HEAD, { round: 14 }),
      D: () => patch(1, face * 0.6, face * 1.22, lampY - lampH * 0.75, lampY + lampH * 0.6, HEAD, { round: 3.4, skew: 0.045 }),
      S: () => patch(1, face * 0.52, face * 1.2, lampY - lampH * 0.05, lampY + lampH * 0.75, HEAD, { round: 4, skew: 0.02 }),
      B: () => patch(1, 0.02, face * 1.08, lampY - lampH * 0.4, lampY + lampH * 0.5, HEAD, { round: 14 }),
      P: () => { patch(1, face * 0.55, face * 0.95, lampY - 0.02, lampY + 0.055, BLACK, { round: 14, out: 0.003 }); patch(1, face * 0.57, face * 0.93, lampY - 0.012, lampY + 0.047, HEAD, { round: 14, out: 0.006 }); }
    };
    (F[o.front] || F.D)();
    const yTail = top(x0 + 0.1), rear = W * wide(x0), tb = o.body === 'hatchback' || o.body === 'suv' || o.body === 'wagon' || has('est'), ty = yTail - (tb ? 0.09 : 0.14), th = 0.06 * Math.min(1.3, H / 1.4);
    const B = {
      r: () => patch(-1, rear * 0.72 - th, rear * 0.72 + th, ty - th, ty + th, TAIL, { round: 2, out: 0.012 }),
      rr: () => { for (const z of [0.82, 0.82 - 2.25 * th / rear]) patch(-1, rear * z - th * 0.92, rear * z + th * 0.92, ty - th * 0.92, ty + th * 0.92, TAIL, { round: 2, out: 0.012 }); },
      v: () => patch(-1, rear * 0.84, rear * 1.1, Math.max(H * 0.38, yTail - 0.34), yTail - 0.06, TAIL, { round: 9 }),
      h: () => patch(-1, rear * 0.45, rear * 1.04, ty - th, ty + th, TAIL, { round: 14 }),
      m: () => patch(-1, rear * 0.52, rear * 1.24, ty - th * 0.9, ty + th * 0.8, TAIL, { round: 3.6, skew: 0.03 }),
      b: () => patch(-1, 0, rear * 1.18, ty - th * 0.35, ty + th * 0.45, TAIL, { round: 14 })
    };
    (B[o.tail] || B.m)();
    const b0 = bottom(x1);
    if (!has('g0')) { const g = has('g2') ? 1 : 0.62, inner = { H: 0.56, RR: 0.4, R: 0.62, S: 0.48, D: 0.5, B: 0.4, P: 0.5 }[o.front] || 0.5; patch(1, 0, face * inner, lampY - lampH * (has('g2') ? 2.6 : 1) * (box && !has('g2') ? 1 : g * 1.3), lampY + lampH * 0.8, BLACK, { round: 10, out: 0.004 }); if (has('ch') || has('g2')) for (let k = 0; k < 3; k++) patch(1, 0, face * inner * 0.96, lampY - lampH * 0.6 + k * lampH * 0.5, lampY - lampH * 0.6 + k * lampH * 0.5 + 0.008, CHROME, { round: 14, out: 0.012, n: 6 }); }
    if (!has('ch')) {
      patch(1, 0, face * 0.62, b0 + 0.05, b0 + 0.05 + (o.year > 1995 ? 0.13 : 0.08), BLACK, { round: 8, out: 0.004 });
      if (o.year > 1995) patch(1, face * 0.74, face * 1.02, b0 + 0.07, b0 + 0.17, BLACK, { round: 5, out: 0.004 });
      if (o.year > 1998) patch(-1, 0, rear * 0.7, bottom(x0) + 0.0, bottom(x0) + 0.11, BLACK, { round: 12, out: 0.004 });
    }
    if (has('ch') || box) { // bumpers stand proud of the body
      const y = has('ch') ? 0.46 * Math.min(1.25, H / 1.38) : 0.43 * Math.min(1.3, H / 1.4), h = has('ch') ? 0.055 : 0.075, m = has('ch') ? CHROME : BLACK;
      for (const [e, w] of [[1, face], [-1, rear]]) grid(41, 7, (i, j) => { const k = e > 0 ? PN - 1 - i / 40 * w * 1.22 / step : i / 40 * w * 1.22 / step, a = Math.PI * j / 6; return skin(k, vOf(k, y - Math.cos(a) * h), 0.012 + 0.05 * Math.pow(Math.sin(a), 0.4) * (i > 38 ? 0.3 : 1)); }, m, true);
    }
    // door gaps, handles, sill
    const seam = x => { const i = idx(x); grid(20, 2, (j, k) => skin(i + (k - 0.5) * 0.006 / step, 0.1 + 0.9 * j / 19, 0.0015), BLACK, true); };
    const dF = Math.min(aF - 0.1, xf - Ra - 0.06), dR = Math.max(-xf + Ra * 0.55, aR + 0.15), two = ['coupe', 'supercar', 'roadster'].includes(o.body) || has('one') || o.body === 'hatchback' && L < 3.9;
    const doors = two ? [dF, Math.max(dR, dF - 1.25)] : [dF, dF - (dF - dR) * 0.53, dR];
    if (car.id !== 'ariel-atom-4') doors.forEach(seam);
    doors.slice(1).forEach(x => { const i = idx(x + 0.17), v = 0.8; grid(9, 5, (a, b) => skin(i + (a / 8 - 0.5) * 0.16 / step, v + (b / 4 - 0.5) * 0.05, 0.004 + 0.022 * Math.sin(Math.PI * b / 4) * Math.sin(Math.PI * clamp(a / 8, 0.02, 0.98))), has('ch') ? CHROME : PAINT, true); });
    const cut = x => ({ x, i: idx(x) }), sa = cut(-xf + Ra + 0.02), sb = cut(xf - Ra - 0.02);
    if (o.year > 1980) grid(41, 3, (i, j) => skin(lerp(sa.i, sb.i, i / 40), 0.02 + j * 0.05, 0.006), BLACK, true);
    if (o.body === 'supercar' || has('mid')) { const i = idx(-xf + Ra + 0.2); grid(9, 9, (a, b) => { const v = 0.42 + 0.42 * b / 8; return skin(i + (a / 8 - 0.5) * (0.12 + 0.12 * b / 8) / step + (b / 8) * 0.1 / step, v, 0.004); }, BLACK, true); }
    // hood shut lines
    for (const z of [0.86]) grid(16, 2, (i, j) => { const k = idx(lerp(aF + 0.03, x1 - 0.22, i / 15)), a = Math.floor(k), q = flatTop(a, 1); return [q[0], q[1] + crown * (1 - z * z) * 0.9 + 0.002, q[2] * z + (j - 0.5) * 0.006]; }, BLACK, true);

    // mirrors
    { const b = belt(lerp(aR, aF, 0.9)), r = [0.055, 0.062, 0.1]; const c = [b[0] - 0.02, b[1] + 0.085, b[2] + 0.12];
      grid(13, 9, (i, j) => { const a = 2 * Math.PI * i / 12, f = Math.PI * j / 8, e = v => Math.sign(v) * Math.pow(Math.abs(v), 0.7); return [c[0] + r[0] * e(Math.cos(a) * Math.sin(f)), c[1] + r[1] * e(Math.sin(a) * Math.sin(f)), c[2] - r[2] * e(Math.cos(f))]; }, has('ch') ? CHROME : PAINT, true);
      grid(2, 2, (i, j) => [c[0] + (j ? 0.03 : -0.03), i ? c[1] - 0.03 : b[1] + 0.005, i ? c[2] - 0.05 : b[2] - 0.02], BLACK, true); }
    if (has('sp')) { const r = R * 0.95, y = 0.62 * H, lathe = [[0, 0.2], [r * 0.55, 0.2], [r * 0.6, 0.22], [r * 0.95, 0.21], [r, 0.17], [r, 0.02], [0, 0]];
      grid(33, lathe.length, (i, j) => { const a = 2 * Math.PI * i / 32; return [x0 - lathe[j][1], y + Math.sin(a) * lathe[j][0], Math.cos(a) * lathe[j][0]]; }, BLACK); }

    /* ---------- same shape as Car3D.build ---------- */

    const tw = clamp(W * 0.235, 0.17, 0.27) + (has('kit') ? 0.02 : 0), z1 = W - 0.012 - (has('kit') ? 0 : 0.006);
    const spec = { f: { x: xf, r: R, y: R, z0: z1 - tw, z1 }, r: { x: -xf, r: R, y: R, z0: z1 - tw, z1 }, box: { x0, x1, h: H, w: W }, p: [PAINT], g: [GLASS], h: [HEAD], t: [TAIL], nw: 1, drop: [] };
    const make = { paint: { color: '#8a9099' }, glass: { color: '#0a0d10' }, headlight: { color: '#dfe6ea', roughness: 0.12, metalness: 0.5 }, taillight: { color: '#8c0f14', roughness: 0.18, metalness: 0.1 }, black: { color: '#0d0e10', roughness: 0.55 }, chrome: { color: '#d8dade', roughness: 0.16, metalness: 1 }, well: { color: '#060607', roughness: 1 } };
    const body = new T.Group(), cabin = new T.Group();
    for (const g of mats) { g.pos = new Float32Array(g.pos); g.nor = new Float32Array(g.nor); g.idx = new Uint32Array(g.idx); }
    const sm = Car3D.measure(mats, spec, () => true);
    const list = mats.map((g, i) => {
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.BufferAttribute(g.pos, 3)); geo.setAttribute('normal', new T.BufferAttribute(g.nor, 3)); geo.setAttribute('uv', new T.BufferAttribute(new Float32Array(g.pos.length / 3 * 2), 2));
      geo.setIndex(new T.BufferAttribute(g.idx, 1));
      const mat = new T.MeshStandardMaterial({ side: T.DoubleSide, ...make[g.name] }), mesh = new T.Mesh(geo, mat), role = ['paint', 'glass', 'head', 'tail'][i] || 'other';
      mesh.userData.role = role;
      body.add(mesh);
      return { role, name: g.name, mat, meshes: [mesh] };
    });
    body.add(cabin);
    return { body, cabin, wheels: [0, 1, 2, 3].map(() => new T.Group()), mats: list, spec, sm, hasCabin: false, generated: true };
  }

  // wheels that suit the age of a car whose model brings none
  const wheelStyle = car => { const y = parseInt(car.years) || 2015; return y < 1975 ? 'steel' : y < 1995 ? 'multi' : '5spoke'; };

  return { build, layout, wheelStyle, known: id => !!find(id) };
})();
