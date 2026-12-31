/* ============================================================
   CAR RENDERER
   Draws any car + tuning config as a side-view SVG (car faces right).
   viewBox is 0 -10 800 320, the ground line is at y = 280.
   ============================================================ */

const GROUND = 280;

/* Body shapes. pts = outline from rear-bottom to front-bottom as [x, y, cornerRadius].
   Everything else is positioned in the same coordinates. */
const BODIES = {
  sedan: {
    R: 46, sill: 250, wheels: [200, 610], belt: 157,
    pts: [[92, 250, 10], [84, 198, 18], [100, 168, 22], [210, 160, 20], [298, 104, 44], [430, 100, 34], [532, 156, 18], [682, 170, 30], [724, 198, 18], [718, 250, 10]],
    glass: [[226, 157], [302, 111], [426, 107], [512, 155]], pillars: [372],
    doors: [258, 372, 518], handles: [330, 476],
    head: [[664, 174], [744, 184], [744, 200], [668, 190]], tail: [[60, 176], [122, 170], [122, 184], [60, 192]],
    spoiler: [104, 167], hood: [[536, 150], [692, 164], [692, 176], [536, 164]], roof: [[300, 104], [428, 100]], mirror: [520, 150]
  },
  coupe: {
    R: 46, sill: 250, wheels: [205, 610], belt: 162,
    pts: [[94, 250, 10], [86, 200, 16], [100, 176, 22], [196, 168, 26], [312, 108, 56], [408, 104, 34], [520, 160, 18], [684, 172, 30], [726, 200, 18], [720, 250, 10]],
    glass: [[230, 164], [316, 114], [404, 111], [500, 160]], pillars: [324],
    doors: [306, 512], handles: [326],
    head: [[668, 176], [746, 186], [746, 202], [672, 192]], tail: [[60, 184], [122, 178], [122, 190], [60, 196]],
    spoiler: [104, 174], hood: [[524, 154], [694, 166], [694, 178], [524, 166]], roof: [[312, 108], [408, 104]], mirror: [510, 154]
  },
  hatchback: {
    R: 43, sill: 252, wheels: [212, 586], belt: 156,
    pts: [[118, 252, 10], [108, 200, 14], [114, 148, 20], [162, 98, 30], [398, 94, 36], [502, 158, 18], [642, 174, 28], [686, 200, 16], [680, 252, 10]],
    glass: [[146, 152], [182, 105], [394, 101], [484, 156]], pillars: [318],
    doors: [318, 496], handles: [338],
    head: [[628, 178], [702, 186], [702, 202], [632, 194]], tail: [[84, 150], [126, 150], [126, 186], [84, 186]],
    spoiler: [158, 99], roofMount: true, hood: [[506, 150], [652, 166], [652, 178], [506, 164]], roof: [[178, 96], [396, 94]], mirror: [496, 152]
  },
  wagon: {
    R: 46, sill: 250, wheels: [200, 610], belt: 155,
    pts: [[92, 250, 10], [84, 198, 16], [86, 152, 16], [110, 104, 26], [432, 98, 34], [534, 156, 18], [682, 170, 30], [724, 198, 18], [718, 250, 10]],
    glass: [[106, 150], [124, 110], [428, 105], [514, 155]], pillars: [232, 372],
    doors: [258, 372, 520], handles: [330, 476],
    head: [[664, 174], [744, 184], [744, 200], [668, 190]], tail: [[60, 150], [100, 150], [100, 190], [60, 190]],
    spoiler: [108, 104], roofMount: true, hood: [[538, 150], [692, 164], [692, 176], [538, 164]], roof: [[118, 102], [430, 98]], mirror: [522, 150]
  },
  suv: {
    R: 52, sill: 242, wheels: [206, 610], belt: 127,
    pts: [[96, 242, 12], [88, 172, 16], [92, 112, 18], [116, 74, 26], [440, 70, 36], [542, 130, 20], [692, 146, 30], [730, 176, 18], [724, 242, 12]],
    glass: [[106, 124], [126, 82], [436, 78], [524, 128]], pillars: [236, 376],
    doors: [270, 376, 532], handles: [334, 486],
    head: [[676, 150], [750, 158], [750, 176], [680, 168]], tail: [[60, 112], [104, 112], [104, 160], [60, 160]],
    spoiler: [116, 74], roofMount: true, hood: [[548, 124], [702, 140], [702, 152], [548, 136]], roof: [[124, 72], [438, 70]], mirror: [530, 122]
  },
  pickup: {
    R: 54, sill: 240, wheels: [186, 610], belt: 131,
    pts: [[84, 240, 8], [82, 146, 6], [300, 146, 4], [306, 80, 18], [330, 72, 16], [446, 72, 26], [534, 132, 16], [692, 144, 26], [732, 170, 14], [728, 240, 10]],
    glass: [[318, 128], [330, 82], [440, 79], [516, 130]], pillars: [420],
    doors: [314, 420, 526], handles: [392, 500],
    head: [[676, 148], [752, 156], [752, 172], [680, 166]], tail: [[60, 152], [96, 152], [96, 196], [60, 196]],
    spoiler: [86, 146], hood: [[538, 126], [702, 138], [702, 150], [538, 138]], roof: [[332, 72], [444, 72]], mirror: [524, 124],
    bed: true
  },
  supercar: {
    R: 45, sill: 248, wheels: [206, 604], belt: 160,
    pts: [[98, 248, 10], [90, 206, 12], [100, 176, 16], [180, 164, 30], [322, 116, 60], [418, 110, 40], [548, 170, 30], [706, 204, 26], [718, 226, 8], [710, 248, 8]],
    glass: [[300, 158], [336, 122], [414, 118], [520, 168]], pillars: [],
    doors: [304, 520], handles: [],
    head: [[640, 182], [726, 196], [726, 208], [650, 196]], tail: [[60, 180], [122, 180], [122, 192], [60, 192]],
    spoiler: [104, 176], hood: [[560, 166], [716, 198], [716, 210], [560, 178]], roof: [[326, 116], [416, 110]], mirror: [520, 160],
    intake: [[236, 190], [300, 176], [300, 212], [250, 214]]
  },
  roadster: {
    R: 44, sill: 250, wheels: [206, 612], belt: 168,
    pts: [[94, 250, 10], [86, 200, 16], [102, 174, 20], [300, 166, 20], [470, 164, 12], [540, 168, 16], [688, 178, 28], [726, 204, 16], [720, 250, 10]],
    glass: null, pillars: [],
    doors: [300, 516], handles: [318],
    head: [[668, 182], [746, 192], [746, 206], [672, 198]], tail: [[60, 180], [122, 176], [122, 190], [60, 194]],
    spoiler: [104, 174], hood: [[544, 162], [696, 172], [696, 184], [544, 174]], roof: null, mirror: [512, 160],
    windshield: [[466, 166], [432, 120], [444, 117], [492, 166]]
  }
};

let _renderCount = 0;

/* ---------- color helpers ---------- */

function hexToRgb(hex) {
  let h = String(hex || '#888').replace('#', '');
  if (h.length === 3) h = h.split('').map(c => c + c).join('');
  const n = parseInt(h, 16);
  return isNaN(n) ? [136, 136, 136] : [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function rgbToHex(r, g, b) {
  return '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
}
function mix(a, b, t) {
  const x = hexToRgb(a), y = hexToRgb(b);
  return rgbToHex(x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t);
}
function shiftHue(hex, deg) {
  let [r, g, b] = hexToRgb(hex).map(v => v / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h *= 60;
  }
  h = (h + deg + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2;
  const [r1, g1, b1] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return rgbToHex((r1 + m) * 255, (g1 + m) * 255, (b1 + m) * 255);
}

function paintStops(c, finish) {
  switch (finish) {
    case 'matte': return [[0, mix(c, '#fff', 0.06)], [1, mix(c, '#000', 0.25)]];
    case 'satin': return [[0, mix(c, '#fff', 0.2)], [0.5, c], [1, mix(c, '#000', 0.35)]];
    case 'metallic': return [[0, mix(c, '#fff', 0.55)], [0.28, mix(c, '#fff', 0.15)], [0.5, c], [0.53, mix(c, '#000', 0.25)], [0.8, mix(c, '#000', 0.35)], [1, mix(c, '#000', 0.6)]];
    case 'pearl': return [[0, mix(shiftHue(c, 14), '#fff', 0.6)], [0.35, mix(shiftHue(c, 7), '#fff', 0.2)], [0.55, c], [0.58, mix(shiftHue(c, -12), '#000', 0.15)], [1, mix(shiftHue(c, -18), '#000', 0.5)]];
    case 'chrome': return [[0, mix(c, '#fff', 0.85)], [0.22, mix(c, '#000', 0.45)], [0.45, mix(c, '#fff', 0.75)], [0.5, mix(c, '#000', 0.7)], [0.75, mix(c, '#fff', 0.3)], [1, mix(c, '#000', 0.5)]];
    case 'carbon': return [[0, '#3a3c40'], [0.5, '#1f2023'], [1, '#0c0c0d']];
    default: return [[0, mix(c, '#fff', 0.4)], [0.3, mix(c, '#fff', 0.12)], [0.52, c], [0.54, mix(c, '#000', 0.15)], [1, mix(c, '#000', 0.5)]];
  }
}

// CSS version of a paint, used for option swatches
function paintCss(c, finish) {
  if (finish === 'carbon') return 'repeating-linear-gradient(45deg,#1b1c1f 0 3px,#2c2e32 3px 6px)';
  return 'linear-gradient(180deg,' + paintStops(c, finish).map(s => `${s[1]} ${s[0] * 100}%`).join(',') + ')';
}

/* ---------- geometry helpers ---------- */

const f1 = n => Math.round(n * 10) / 10;
const pts = list => list.map(p => f1(p[0]) + ',' + f1(p[1])).join(' ');

function roundedPath(points) {
  let d = `M${f1(points[0][0])},${f1(points[0][1])}`;
  for (let i = 1; i < points.length - 1; i++) {
    const [x, y, r = 0] = points[i], p = points[i - 1], n = points[i + 1];
    if (!r) { d += ` L${x},${y}`; continue; }
    const d1 = Math.hypot(p[0] - x, p[1] - y), d2 = Math.hypot(n[0] - x, n[1] - y);
    const l1 = Math.min(r, d1 / 2), l2 = Math.min(r, d2 / 2);
    d += ` L${f1(x + (p[0] - x) / d1 * l1)},${f1(y + (p[1] - y) / d1 * l1)}`;
    d += ` Q${x},${y} ${f1(x + (n[0] - x) / d2 * l2)},${f1(y + (n[1] - y) / d2 * l2)}`;
  }
  const last = points[points.length - 1];
  return d + ` L${f1(last[0])},${f1(last[1])}`;
}

function archDx(B, a) {
  const cy = GROUND - B.R;
  return Math.sqrt(Math.max(0, a * a - (B.sill - cy) ** 2));
}

function bodyPath(B) {
  const a = B.R + 7, s = B.sill, [rw, fw] = B.wheels, dx = archDx(B, a);
  return roundedPath([[rw - dx, s], ...B.pts, [fw + dx, s]]) +
    ` A${a},${a} 0 1 0 ${f1(fw - dx)},${s} L${f1(rw + dx)},${s} A${a},${a} 0 1 0 ${f1(rw - dx)},${s} Z`;
}

function arcSeg(r1, r2, a1, a2) {
  const p = (r, a) => f1(r * Math.cos(a * Math.PI / 180)) + ',' + f1(r * Math.sin(a * Math.PI / 180));
  return `M${p(r2, a1)} A${r2},${r2} 0 0 1 ${p(r2, a2)} L${p(r1, a2)} A${r1},${r1} 0 0 0 ${p(r1, a1)} Z`;
}

/* ---------- wheels ---------- */

function rimRatio(size) {
  return Math.min(0.86, 0.56 + (size - 15) * 0.037);
}

function rotN(n, inner) {
  let s = '';
  for (let i = 0; i < n; i++) s += `<g transform="rotate(${f1(i * 360 / n)})">${inner}</g>`;
  return s;
}

// Spokes centred on 0,0 with rim radius r
function spokesSVG(style, r, c) {
  const dark = mix(c, '#000', 0.4), light = mix(c, '#fff', 0.35);
  let s = `<circle r="${f1(r * 0.95)}" fill="none" stroke="#0e0f11" stroke-width="${f1(r * 0.1)}"/>`;
  const st = `stroke="${dark}" stroke-width="0.8"`;
  switch (style) {
    case 'steel':
      s += `<circle r="${f1(r * 0.96)}" fill="${c}" stroke="${dark}" stroke-width="2"/>`;
      s += rotN(6, `<circle cy="${f1(-r * 0.6)}" r="${f1(r * 0.12)}" fill="#1a1b1e"/>`);
      s += `<circle r="${f1(r * 0.38)}" fill="${light}" stroke="${dark}"/>`;
      break;
    case 'multi':
      s += rotN(10, `<path d="M${f1(-r * 0.04)},${f1(-r * 0.2)} L${f1(r * 0.04)},${f1(-r * 0.2)} L${f1(r * 0.075)},${f1(-r * 0.93)} L${f1(-r * 0.075)},${f1(-r * 0.93)}Z" fill="${c}" ${st}/>`);
      break;
    case 'mesh': {
      const a = 26 * Math.PI / 180, ex = f1(r * 0.92 * Math.sin(a)), ey = f1(-r * 0.92 * Math.cos(a));
      s += rotN(12, `<path d="M0,${f1(-r * 0.26)} L${ex},${ey} M0,${f1(-r * 0.26)} L${-ex},${ey}" stroke="${c}" stroke-width="${f1(r * 0.055)}" stroke-linecap="round"/>`);
      s += `<circle r="${f1(r * 0.28)}" fill="none" stroke="${c}" stroke-width="${f1(r * 0.06)}"/>`;
      break;
    }
    case 'dish':
      s += `<circle r="${f1(r * 0.85)}" fill="none" stroke="${light}" stroke-width="${f1(r * 0.28)}"/>`;
      s += rotN(6, `<path d="M${f1(-r * 0.07)},${f1(-r * 0.18)} L${f1(r * 0.07)},${f1(-r * 0.18)} L${f1(r * 0.1)},${f1(-r * 0.72)} L${f1(-r * 0.1)},${f1(-r * 0.72)}Z" fill="${c}" ${st}/>`);
      break;
    case 'turbine':
      s += rotN(14, `<path d="M0,${f1(-r * 0.24)} Q${f1(r * 0.26)},${f1(-r * 0.56)} ${f1(r * 0.14)},${f1(-r * 0.94)} L${f1(r * 0.03)},${f1(-r * 0.94)} Q${f1(r * 0.12)},${f1(-r * 0.58)} ${f1(-r * 0.07)},${f1(-r * 0.24)}Z" fill="${c}" ${st}/>`);
      break;
    case 'ysplit':
      s += rotN(5, `<path d="M${f1(-r * 0.05)},${f1(-r * 0.2)} L${f1(r * 0.03)},${f1(-r * 0.2)} L${f1(r * 0.22)},${f1(-r * 0.93)} L${f1(r * 0.11)},${f1(-r * 0.93)}Z M${f1(r * 0.05)},${f1(-r * 0.2)} L${f1(-r * 0.03)},${f1(-r * 0.2)} L${f1(-r * 0.22)},${f1(-r * 0.93)} L${f1(-r * 0.11)},${f1(-r * 0.93)}Z" fill="${c}" ${st}/>`);
      break;
    default: // 5-spoke
      s += rotN(5, `<path d="M${f1(-r * 0.13)},${f1(-r * 0.2)} L${f1(r * 0.13)},${f1(-r * 0.2)} L${f1(r * 0.24)},${f1(-r * 0.93)} L${f1(-r * 0.24)},${f1(-r * 0.93)}Z" fill="${c}" ${st}/>`);
  }
  if (style !== 'steel' && style !== 'dish') s += `<circle r="${f1(r - 1.5)}" fill="none" stroke="${light}" stroke-width="3"/>`;
  if (style !== 'steel') {
    s += `<circle r="${f1(r * 0.22)}" fill="${c}" stroke="${dark}"/>`;
    s += rotN(5, `<circle cy="${f1(-r * 0.13)}" r="${f1(r * 0.03)}" fill="${dark}"/>`);
  }
  s += `<circle r="${f1(r * 0.07)}" fill="${dark}"/>`;
  return s;
}

// disc and caliper of the chosen brakes
function brakeIcon(cfg) {
  const k = BRAKE_KIT[cfg.brakes] || BRAKE_KIT.stock, look = cfg.rotor === 'stock' ? k.rotor : cfg.rotor, r = 46 * k.size / 0.88, dark = '#26282c';
  let s = `<circle r="${f1(r)}" fill="${cfg.brakes === 'ceramic' ? '#55585e' : '#9aa0a7'}"${look === 'wave' ? ` stroke="var(--card, #17181b)" stroke-width="5" stroke-dasharray="${f1(r * 0.35)} ${f1(r * 0.35)}"` : ''}/><circle r="${f1(r * 0.5)}" fill="#33363b"/><circle r="${f1(r * 0.14)}" fill="#0c0d0f"/>`;
  if (look === 'drilled' || look === 'both') s += rotN(16, `<circle cy="${f1(-r * 0.66)}" r="1.7" fill="${dark}"/><circle cx="${f1(r * 0.14)}" cy="${f1(-r * 0.82)}" r="1.7" fill="${dark}"/>`);
  if (look === 'slotted' || look === 'both') s += rotN(8, `<path d="M${f1(r * 0.1)},${f1(-r * 0.58)} L${f1(-r * 0.1)},${f1(-r * 0.92)}" stroke="${dark}" stroke-width="2.4"/>`);
  return `<svg viewBox="-50 -50 100 100" aria-hidden="true">${s}<path d="${arcSeg(r * 0.6, r + 3, 180 - k.span * 57, 180 + k.span * 57)}" fill="${cfg.caliper}" stroke="#00000066"/></svg>`;
}

function wheelSVG(cx, cy, R, cfg) {
  const rimR = R * rimRatio(cfg.rimSize);
  const big = (BRAKE_KIT[cfg.brakes] || BRAKE_KIT.stock).size > 0.8;
  const discR = rimR * (big ? 0.9 : 0.78);
  let s = `<g transform="translate(${f1(cx)},${f1(cy)})">`;
  s += `<circle r="${R}" fill="#121214"/>`;
  s += `<circle r="${f1((R + rimR) / 2)}" fill="none" stroke="#1d1e21" stroke-width="${f1(R - rimR - 2)}"/>`;
  if (cfg.tires === 'offroad') s += `<circle r="${R - 2}" fill="none" stroke="#050505" stroke-width="5" stroke-dasharray="7 5"/>`;
  if (cfg.tires === 'whitewall') s += `<circle r="${f1(rimR + (R - rimR) * 0.45)}" fill="none" stroke="#efefea" stroke-width="${f1((R - rimR) * 0.38)}"/>`;
  if (cfg.tires === 'semislick' || cfg.tires === 'sport') {
    s += `<circle r="${f1((R + rimR) / 2)}" fill="none" stroke="${cfg.tires === 'semislick' ? '#e8c400' : '#d9d9d9'}" stroke-width="1.6" stroke-dasharray="16 46" opacity=".8"/>`;
  }
  s += `<circle r="${f1(discR)}" fill="${cfg.brakes === 'ceramic' ? '#4a4c50' : '#8a8f96'}" stroke="#55585e" stroke-width="1.5"/>`;
  s += `<circle r="${f1(discR * 0.45)}" fill="#3b3d41"/>`;
  s += `<path d="${arcSeg(rimR * 0.42, discR + 3, 200, big ? 262 : 248)}" fill="${cfg.caliper}" stroke="${mix(cfg.caliper, '#000', 0.4)}"/>`;
  s += `<g class="spin">${spokesSVG(cfg.wheelStyle, rimR, cfg.rimColor)}</g>`;
  return s + '</g>';
}

// Small standalone wheel for option buttons
function wheelIcon(style, color) {
  return `<svg viewBox="-50 -50 100 100" aria-hidden="true"><circle r="48" fill="#121214"/><circle r="36" fill="#7f848b"/>${spokesSVG(style, 36, color)}</svg>`;
}

/* ---------- the car ---------- */

function renderCar(car, cfg, opts = {}) {
  const B = BODIES[car.body] || BODIES.sedan;
  const id = 'c' + (++_renderCount);
  const s = B.sill, a = B.R + 7, dx = archDx(B, a);
  const [rw, fw] = B.wheels;
  const xs = B.pts.map(p => p[0]);
  const rearX = Math.min(...xs), noseX = Math.max(...xs);
  const rb = B.pts[0], fb = B.pts[B.pts.length - 1];
  const topY = Math.min(...B.pts.map(p => p[1]));
  const lift = Math.max(-80, Math.min(100, Number(cfg.rideHeight) || 0)) * 0.2;
  const tireR = B.R + (cfg.tires === 'offroad' ? 4 : 0);
  const ev = engineInfo(car, cfg).electric;
  const lightsOn = !!opts.lightsOn;
  const body = bodyPath(B);
  const paint = paintColor(car, cfg);
  const edge = mix(paint, '#000', 0.55);
  const bodyFill = cfg.finish === 'carbon' ? `url(#${id}cf)` : `url(#${id}p)`;
  const carbon = `url(#${id}cf)`;

  const headOpt = findOpt('headlights', cfg.headlights) || PARTS.headlights[0];
  const headColor = cfg.headlights === 'custom' ? cfg.headColor : headOpt.color;
  const tailColor = (findOpt('taillights', cfg.taillights) || PARTS.taillights[0]).color;
  const tint = Math.max(0, Math.min(95, Number(cfg.tint) || 0)) / 100;

  // ---------- defs ----------
  let defs = `<linearGradient id="${id}p" gradientUnits="userSpaceOnUse" x1="0" y1="${topY}" x2="0" y2="${s}">` +
    paintStops(paint, cfg.finish).map(st => `<stop offset="${st[0]}" stop-color="${st[1]}"/>`).join('') + '</linearGradient>';
  defs += `<pattern id="${id}cf" width="6" height="6" patternUnits="userSpaceOnUse"><rect width="6" height="6" fill="#1b1c1f"/><rect width="3" height="3" fill="#2c2e32"/><rect x="3" y="3" width="3" height="3" fill="#2c2e32"/></pattern>`;
  defs += `<linearGradient id="${id}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${mix('#a8c8e0', '#06090c', tint * 0.9 + 0.05)}"/><stop offset=".5" stop-color="${mix('#3d5468', '#06090c', tint * 0.9 + 0.05)}"/><stop offset="1" stop-color="${mix('#1b2836', '#06090c', tint * 0.9 + 0.05)}"/></linearGradient>`;
  defs += `<linearGradient id="${id}chr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f4f6f8"/><stop offset=".5" stop-color="#9aa1a9"/><stop offset="1" stop-color="#e3e7eb"/></linearGradient>`;
  defs += `<linearGradient id="${id}ti" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#d9c27a"/><stop offset=".5" stop-color="#7a4fbf"/><stop offset="1" stop-color="#3b6fd9"/></linearGradient>`;
  defs += `<linearGradient id="${id}beam" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${headColor}" stop-opacity=".55"/><stop offset="1" stop-color="${headColor}" stop-opacity="0"/></linearGradient>`;
  defs += `<radialGradient id="${id}fl" cx="1" cy=".5" r="1"><stop offset="0" stop-color="#fff7c2"/><stop offset=".35" stop-color="#ffb300"/><stop offset=".75" stop-color="#ff4d00"/><stop offset="1" stop-color="#ff4d00" stop-opacity="0"/></radialGradient>`;
  defs += `<filter id="${id}blur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="7"/></filter>`;
  defs += `<filter id="${id}soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3"/></filter>`;
  defs += `<clipPath id="${id}clip"><path d="${body}"/></clipPath>`;

  let out = '';

  // ---------- headlight beam, shadow, underglow ----------
  const hc = centroid(B.head);
  if (lightsOn) {
    out += `<polygon points="${pts([[hc[0], hc[1] - 6 - lift], [820, hc[1] - 60 - lift], [820, hc[1] + 80 - lift], [hc[0], hc[1] + 6 - lift]])}" fill="url(#${id}beam)"/>`;
  }
  out += `<ellipse cx="${(rearX + noseX) / 2}" cy="${GROUND + 2}" rx="${(noseX - rearX) / 2 + 14}" ry="9" fill="#000" opacity=".55" filter="url(#${id}soft)"/>`;
  if (cfg.underglow) {
    out += `<ellipse cx="${(rearX + noseX) / 2}" cy="${GROUND - 2}" rx="${(noseX - rearX) / 2 - 10}" ry="13" fill="${cfg.underglowColor}" opacity=".85" filter="url(#${id}blur)"/>`;
  }

  // ---------- wheel wells, then wheels ----------
  let wells = '';
  for (const wx of B.wheels) wells += `<path d="M${f1(wx + dx)},${s} A${a},${a} 0 1 0 ${f1(wx - dx)},${s} Z" fill="#070708"/>`;
  out += `<g class="shake"><g transform="translate(0,${f1(-lift)})">${wells}</g></g>`;
  for (const wx of B.wheels) out += wheelSVG(wx, GROUND - tireR, tireR, cfg);

  // ---------- body ----------
  let g = '';

  // seats behind a roadster's windscreen
  if (car.body === 'roadster') {
    g += `<rect x="330" y="134" width="20" height="40" rx="8" fill="#17181b"/><path d="M432,160 Q446,140 460,160" stroke="#17181b" stroke-width="5" fill="none"/>`;
  }

  g += `<path d="${body}" fill="${bodyFill}"/>`;
  if (cfg.finish === 'carbon') g += `<path d="${body}" fill="url(#${id}p)" opacity=".35"/>`;

  // things painted onto the body (clipped to its shape)
  let c = '';
  c += liverySVG(B, cfg, s, rearX, noseX);
  if (B.glass) {
    c += `<polygon points="${pts(B.glass)}" fill="url(#${id}g)" stroke="${trimColor(carStartYear(car))}" stroke-width="2.5" stroke-linejoin="round"/>`;
    if (tint < 0.8) {
      const gx = B.glass[1][0], gy = B.glass[1][1];
      c += `<polygon points="${pts([[gx + 30, gy], [gx + 60, gy], [gx + 10, B.belt], [gx - 20, B.belt]])}" fill="#fff" opacity="${f1(0.14 * (1 - tint))}"/>`;
    }
    for (const px of B.pillars) c += `<line x1="${px}" y1="${B.glass[1][1] - 6}" x2="${px - 2}" y2="${B.belt + 2}" stroke="#101114" stroke-width="7"/>`;
  }
  if (B.intake) c += `<polygon points="${pts(B.intake)}" fill="#0b0b0c"/><path d="M246,196 L298,186 M248,204 L298,196" stroke="#2a2b2e" stroke-width="2"/>`;
  if (B.bed) c += `<line x1="90" y1="152" x2="296" y2="152" stroke="#000" stroke-opacity=".35" stroke-width="2"/><line x1="98" y1="148" x2="98" y2="${s - 8}" stroke="#000" stroke-opacity=".3" stroke-width="1.4"/>`;
  // shoulder crease + reflection
  c += `<path d="M${rearX},${B.belt + 22} L${noseX},${B.belt + 26}" stroke="#000" stroke-opacity=".18" stroke-width="2"/>`;
  if (['gloss', 'metallic', 'pearl', 'chrome'].includes(cfg.finish)) {
    c += `<path d="M${rearX + 30},${B.belt + 14} L${noseX - 40},${B.belt + 18}" stroke="#fff" stroke-opacity=".22" stroke-width="5" stroke-linecap="round"/>`;
  }
  for (const d of B.doors) c += `<path d="M${d},${B.belt + 2} Q${d + 3},${(B.belt + s) / 2} ${d - 2},${s - 5}" stroke="#000" stroke-opacity=".45" stroke-width="1.4" fill="none"/>`;
  for (const h of B.handles) c += `<rect x="${h}" y="${B.belt + 14}" width="18" height="4" rx="2" fill="${mix(paint, '#000', 0.45)}"/>`;
  // hood
  if (cfg.hood === 'carbon' || cfg.hood === 'carbonvent') c += `<polygon points="${pts(B.hood)}" fill="${carbon}"/>`;
  if (cfg.hood === 'vented' || cfg.hood === 'carbonvent') {
    for (const t of [0.35, 0.58]) {
      const vx = B.hood[0][0] + (B.hood[1][0] - B.hood[0][0]) * t, vy = B.hood[0][1] + (B.hood[1][1] - B.hood[0][1]) * t + 4;
      c += `<path d="M${f1(vx - 14)},${f1(vy)} L${f1(vx + 14)},${f1(vy + 3)} L${f1(vx + 14)},${f1(vy + 7)} L${f1(vx - 14)},${f1(vy + 4)}Z" fill="#0b0b0c"/>`;
    }
  }
  // lights
  const lensOff = mix(headColor, '#4a4f57', 0.55);
  c += `<polygon points="${pts(B.head)}" fill="${lightsOn ? headColor : lensOff}" stroke="${cfg.housing === 'black' ? '#0d0d0f' : '#cfd6dd'}" stroke-width="3"/>`;
  c += `<circle cx="${f1(hc[0] + 8)}" cy="${f1(hc[1])}" r="4" fill="${lightsOn ? '#fff' : mix(headColor, '#fff', 0.3)}"/>`;
  if (cfg.drl === 'strip') c += `<line x1="${B.head[0][0]}" y1="${B.head[0][1] + 3}" x2="${B.head[1][0]}" y2="${B.head[1][1] + 3}" stroke="${cfg.drlColor}" stroke-width="2.5"/>`;
  c += `<polygon points="${pts(B.tail)}" fill="${lightsOn ? mix(tailColor, '#fff', 0.15) : tailColor}" stroke="#2a0a0c" stroke-width="1.5"/>`;
  if (cfg.taillights === 'led') c += `<line x1="${B.tail[0][0]}" y1="${f1(centroid(B.tail)[1])}" x2="${B.tail[1][0]}" y2="${f1(centroid(B.tail)[1])}" stroke="#ffd0d6" stroke-width="2"/>`;
  // race number on the door
  if (cfg.raceNumber) {
    const nx = B.doors.length > 1 ? (B.doors[B.doors.length - 2] + B.doors[B.doors.length - 1]) / 2 : (rw + fw) / 2;
    const ny = B.belt + (s - B.belt) * 0.48;
    c += `<circle cx="${nx}" cy="${f1(ny)}" r="19" fill="#fff" stroke="#111" stroke-width="2"/>`;
    c += `<text x="${nx}" y="${f1(ny + 7)}" text-anchor="middle" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="20" fill="#111">${escapeXml(String(cfg.raceNumber).slice(0, 3))}</text>`;
  }
  g += `<g clip-path="url(#${id}clip)">${c}</g>`;
  g += `<path d="${body}" fill="none" stroke="${edge}" stroke-width="1.5" stroke-linejoin="round"/>`;

  if (B.windshield) {
    g += `<polygon points="${pts(B.windshield)}" fill="url(#${id}g)" opacity=".85" stroke="#15161a" stroke-width="2.5" stroke-linejoin="round"/>`;
  }

  // mirror
  const [mx, my] = B.mirror;
  g += `<path d="M${mx - 2},${my + 4} L${mx + 2},${my - 6} Q${mx + 10},${my - 10} ${mx + 18},${my - 6} L${mx + 18},${my + 2} Q${mx + 8},${my + 5} ${mx - 2},${my + 4}Z" fill="${bodyFill}" stroke="${edge}"/>`;

  // ---------- body kit ----------
  const archR = fw + dx, archL = rw - dx;
  if (cfg.front === 'lip') {
    g += `<polygon points="${pts([[archR + 8, s - 1], [fb[0] + 2, s - 2], [fb[0] + 10, s + 4], [archR + 14, s + 4]])}" fill="#141518"/>`;
  } else if (cfg.front === 'splitter') {
    g += `<polygon points="${pts([[archR + 4, s - 2], [fb[0] + 4, s - 3], [noseX + 14, s + 1], [noseX + 12, s + 6], [archR + 10, s + 6]])}" fill="${carbon}" stroke="#000" stroke-width=".8"/>`;
    for (const cy of [s - 34, s - 20]) g += `<polygon points="${pts([[noseX - 24, cy + 3], [noseX + 4, cy - 5], [noseX + 6, cy - 1], [noseX - 22, cy + 6]])}" fill="${carbon}" stroke="#000" stroke-width=".6"/>`;
  }
  const sk1 = rw + dx + 4, sk2 = fw - dx - 4;
  if (cfg.skirts === 'sport') {
    g += `<rect x="${f1(sk1)}" y="${s - 5}" width="${f1(sk2 - sk1)}" height="9" rx="3" fill="#141518"/>`;
  } else if (cfg.skirts === 'carbon') {
    g += `<polygon points="${pts([[sk1, s - 7], [sk2, s - 7], [sk2, s + 3], [sk2 - 20, s + 9], [sk1 + 20, s + 9], [sk1, s + 3]])}" fill="${carbon}" stroke="#000" stroke-width=".8"/>`;
  }
  if (cfg.rear === 'diffuser' || cfg.rear === 'race') {
    const deep = cfg.rear === 'race';
    g += `<polygon points="${pts([[rb[0] + 4, s - 3], [archL - 6, s - 3], [archL - 6, s + 3], [rb[0] - (deep ? 10 : 2), s + (deep ? 12 : 7)], [rb[0] - (deep ? 6 : 0), s - 3]])}" fill="${deep ? carbon : '#141518'}" stroke="#000" stroke-width=".8"/>`;
    for (let i = 1; i <= 3; i++) {
      const x = rb[0] + i * (archL - rb[0] - 6) / 4;
      g += `<line x1="${f1(x)}" y1="${s}" x2="${f1(x - 4)}" y2="${s + (deep ? 10 : 6)}" stroke="#2c2e32" stroke-width="2"/>`;
    }
  }
  if (cfg.fenders === 'wide') {
    for (const wx of B.wheels) {
      const o = a + 12, dxo = Math.sqrt(o * o - (s - (GROUND - B.R)) ** 2), cyA = GROUND - B.R;
      g += `<path d="M${f1(wx - dxo)},${s} A${o},${o} 0 1 1 ${f1(wx + dxo)},${s} L${f1(wx + dx)},${s} A${a},${a} 0 1 0 ${f1(wx - dx)},${s} Z" fill="${bodyFill}" stroke="${edge}" stroke-width="1.5"/>`;
      for (let ang = 200; ang <= 340; ang += 28) {
        const rr = a + 6, ra = ang * Math.PI / 180;
        g += `<circle cx="${f1(wx + rr * Math.cos(ra))}" cy="${f1(cyA + rr * Math.sin(ra))}" r="1.6" fill="#cfd3d8"/>`;
      }
    }
  }

  // spoiler / wing
  g += spoilerSVG(cfg.spoiler, B.spoiler[0], B.spoiler[1], bodyFill, edge, carbon);

  // roof accessory
  if (B.roof && cfg.roofAcc && cfg.roofAcc !== 'none') {
    const [[x1, y1], [x2, y2]] = B.roof;
    if (cfg.roofAcc === 'rack') {
      g += `<path d="M${x1 + 12},${y1 - 6} L${x2 - 12},${y2 - 6}" stroke="#141518" stroke-width="4" stroke-linecap="round"/>`;
      for (const px of [x1 + 18, (x1 + x2) / 2, x2 - 18]) g += `<rect x="${f1(px - 3)}" y="${f1((y1 + y2) / 2 - 7)}" width="6" height="7" fill="#141518"/>`;
    } else if (cfg.roofAcc === 'box') {
      g += `<path d="M${x1 + 30},${y1 - 3} Q${x1 + 34},${y1 - 24} ${x1 + 70},${y1 - 24} L${x2 - 40},${y2 - 22} Q${x2 - 24},${y2 - 20} ${x2 - 24},${y2 - 3} Z" fill="#1d1f23" stroke="#000"/>`;
    } else if (cfg.roofAcc === 'lightbar') {
      g += `<rect x="${x2 - 70}" y="${y2 - 14}" width="62" height="10" rx="3" fill="#141518"/>`;
      for (let i = 0; i < 5; i++) g += `<circle cx="${x2 - 63 + i * 12}" cy="${y2 - 9}" r="3.4" fill="${lightsOn ? '#fffbe6' : '#8a8f96'}"/>`;
      if (lightsOn) g += `<rect x="${x2 - 74}" y="${y2 - 20}" width="70" height="22" rx="10" fill="#fff6d5" opacity=".7" filter="url(#${id}blur)"/>`;
    } else if (cfg.roofAcc === 'scoop') {
      g += `<path d="M${x2 - 64},${y2 + 1} L${x2 - 52},${y2 - 9} L${x2 - 14},${y2 - 9} L${x2 - 8},${y2 + 1}Z" fill="${bodyFill}" stroke="${edge}"/><rect x="${x2 - 16}" y="${y2 - 8}" width="6" height="7" fill="#0b0b0c"/>`;
    }
  }

  // exhaust
  const tipFill = { chrome: `url(#${id}chr)`, black: '#1a1a1c', titanium: `url(#${id}ti)`, carbon }[cfg.tipFinish] || `url(#${id}chr)`;
  let flame = '';
  if (!ev && cfg.tips !== 'hidden') {
    if (cfg.tips === 'side') {
      for (const tx of [archL + dx * 2 + 16, archL + dx * 2 + 32]) {
        g += `<ellipse cx="${f1(tx)}" cy="${s - 2}" rx="6" ry="5" fill="${tipFill}" stroke="#333"/><ellipse cx="${f1(tx)}" cy="${s - 2}" rx="3.5" ry="3" fill="#050505"/>`;
        flame += `<path class="flame" d="M${f1(tx - 5)},${s} Q${f1(tx - 10)},${s + 18} ${f1(tx)},${s + 30} Q${f1(tx + 10)},${s + 18} ${f1(tx + 5)},${s}Z" fill="url(#${id}fl)"/>`;
      }
    } else {
      const tx = rb[0] - 8, ty = s - 6;
      const rows = cfg.tips === 'quad' ? [ty - 4, ty + 5] : [ty];
      const h = cfg.tips === 'dual' ? 9 : 7;
      for (const y of rows) {
        g += `<rect x="${tx}" y="${f1(y - h / 2)}" width="18" height="${h}" rx="${h / 2}" fill="${tipFill}" stroke="#333" stroke-width=".8"/><ellipse cx="${tx + 1}" cy="${f1(y)}" rx="2.2" ry="${f1(h / 2 - 1)}" fill="#050505"/>`;
        flame += `<path class="flame" d="M${tx},${f1(y - 4)} Q${tx - 18},${f1(y - 12)} ${tx - 38},${f1(y)} Q${tx - 18},${f1(y + 10)} ${tx},${f1(y + 4)}Z" fill="url(#${id}fl)"/>`;
      }
    }
  }

  // mud flaps and tow hook
  if (cfg.mudflaps) {
    for (const wx of B.wheels) {
      const x = wx - tireR - 9;
      g += `<rect x="${f1(x)}" y="${s - 6}" width="6" height="${f1(GROUND + lift - 10 - (s - 6))}" rx="1" fill="#141518"/><rect x="${f1(x + 1)}" y="${f1(GROUND + lift - 22)}" width="4" height="6" fill="#d9d9d9"/>`;
    }
  }
  if (cfg.towhook) {
    g += `<rect x="${noseX - 6}" y="${s - 16}" width="14" height="5" rx="2" fill="#e11d2a"/><rect x="${rearX - 8}" y="${s - 22}" width="12" height="5" rx="2" fill="#e11d2a"/>`;
  }

  // glows
  if (lightsOn) {
    g += `<ellipse cx="${f1(hc[0] + 10)}" cy="${f1(hc[1])}" rx="26" ry="11" fill="${headColor}" opacity=".9" filter="url(#${id}blur)"/>`;
    const tc = centroid(B.tail);
    g += `<ellipse cx="${f1(tc[0] + 20)}" cy="${f1(tc[1])}" rx="18" ry="9" fill="#ff1a2e" opacity=".75" filter="url(#${id}blur)"/>`;
  }
  if (cfg.drl === 'strip') {
    g += `<line x1="${B.head[0][0]}" y1="${B.head[0][1] + 3}" x2="${Math.min(B.head[1][0], noseX - 6)}" y2="${B.head[1][1] + 3}" stroke="${cfg.drlColor}" stroke-width="4" opacity=".6" filter="url(#${id}soft)"/>`;
  }

  out += `<g class="shake"><g transform="translate(0,${f1(-lift)})">${g}${flame}</g></g>`;

  const label = escapeXml(`${car.make} ${car.model}`);
  return `<svg class="car-svg" viewBox="0 -10 800 320" role="img" aria-label="${label}" xmlns="http://www.w3.org/2000/svg"><defs>${defs}</defs>${out}</svg>`;
}

function centroid(list) {
  return [list.reduce((t, p) => t + p[0], 0) / list.length, list.reduce((t, p) => t + p[1], 0) / list.length];
}

// chrome window trim on classics, black on modern cars
function trimColor(year) {
  return year < 1990 ? '#d0d4d8' : '#101114';
}

function liverySVG(B, cfg, s, rearX, noseX) {
  const col = cfg.liveryColor || '#ffffff';
  const w = 840;
  switch (cfg.livery) {
    case 'stripe': return `<rect x="0" y="${B.belt + 26}" width="${w}" height="9" fill="${col}"/>`;
    case 'dual': return `<rect x="0" y="${B.belt + 24}" width="${w}" height="5" fill="${col}"/><rect x="0" y="${B.belt + 33}" width="${w}" height="5" fill="${col}"/>`;
    case 'roof': return `<rect x="0" y="-20" width="${w}" height="${B.belt + 19}" fill="${col}"/>`;
    case 'lower': return `<rect x="0" y="${s - 28}" width="${w}" height="60" fill="${col}"/>`;
    case 'checker': {
      let r = '';
      const y = B.belt + 26;
      for (let x = rearX - 10, i = 0; x < noseX + 10; x += 8, i++) {
        r += `<rect x="${x}" y="${y + (i % 2) * 8}" width="8" height="8" fill="${col}"/>`;
      }
      return r + `<rect x="0" y="${y - 2}" width="${w}" height="2" fill="${col}"/><rect x="0" y="${y + 16}" width="${w}" height="2" fill="${col}"/>`;
    }
    case 'flames': {
      const x0 = noseX - 10, mid = B.belt + (s - B.belt) * 0.45;
      const tongues = [[-26, 210], [-12, 280], [2, 240], [16, 300], [28, 190]];
      let d = '';
      for (const [dy, len] of tongues) {
        const y = mid + dy;
        d += `M${x0},${f1(y - 8)} Q${f1(x0 - len * 0.45)},${f1(y - 20)} ${f1(x0 - len)},${f1(y)} Q${f1(x0 - len * 0.5)},${f1(y - 2)} ${x0},${f1(y + 8)} Z `;
      }
      return `<path d="${d}" fill="${col}" stroke="${mix(col, '#000', 0.35)}" stroke-width="1.2"/>`;
    }
    default: return '';
  }
}

function spoilerSVG(type, ax, ay, fill, edge, carbon) {
  const wingEdge = 'stroke="#5a606a" stroke-width="1"';
  switch (type) {
    case 'lip':
      return `<polygon points="${pts([[ax - 4, ay - 6], [ax + 30, ay - 1], [ax + 30, ay + 2], [ax - 2, ay + 2]])}" fill="${fill}" stroke="${edge}"/>`;
    case 'ducktail':
      return `<polygon points="${pts([[ax - 6, ay - 15], [ax + 4, ay - 14], [ax + 48, ay - 3], [ax + 48, ay + 3], [ax, ay + 3]])}" fill="${fill}" stroke="${edge}"/>`;
    case 'gt':
      return `<rect x="${ax + 26}" y="${ay - 40}" width="6" height="40" fill="#141518" ${wingEdge}/>` +
        `<path d="M${ax - 18},${ay - 40} Q${ax + 20},${ay - 54} ${ax + 64},${ay - 45} L${ax + 64},${ay - 40} Q${ax + 20},${ay - 45} ${ax - 18},${ay - 35}Z" fill="${carbon}" ${wingEdge}/>` +
        `<polygon points="${pts([[ax - 24, ay - 58], [ax + 6, ay - 58], [ax + 8, ay - 30], [ax - 22, ay - 32]])}" fill="${carbon}" ${wingEdge}/>`;
    case 'swan':
      return `<path d="M${ax + 36},${ay} Q${ax + 42},${ay - 30} ${ax + 24},${ay - 52}" stroke="#2a2d32" stroke-width="5" fill="none"/>` +
        `<path d="M${ax - 20},${ay - 46} Q${ax + 18},${ay - 58} ${ax + 64},${ay - 50} L${ax + 64},${ay - 45} Q${ax + 18},${ay - 51} ${ax - 20},${ay - 41}Z" fill="${carbon}" ${wingEdge}/>` +
        `<polygon points="${pts([[ax - 26, ay - 62], [ax + 4, ay - 62], [ax + 6, ay - 36], [ax - 24, ay - 38]])}" fill="${carbon}" ${wingEdge}/>`;
    default:
      return '';
  }
}

function escapeXml(s) {
  return String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}
