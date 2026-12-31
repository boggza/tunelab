/* ============================================================
   INTERIOR DRAWING
   A cockpit view from the back seat: dashboard, gauges, screen,
   steering wheel, shifter, front seats, belts and roll cage.
   Shown when a 3D model has no cabin, and as the parts preview for
   things a real 3D model can't show (seat shape, wheel shape, cage...).
   viewBox is 0 0 800 450.
   ============================================================ */

const RHD_COUNTRIES = ['Japan', 'UK', 'Australia', 'India', 'Malaysia'];

// interior colors left on "factory" still need a color for the drawing
function interiorColor(car, cfg, key) {
  if (cfg[key] !== 'factory') return cfg[key];
  const lux = LUXURY_MAKES.includes(plain(car.make));
  return {
    seatColor: lux ? '#3b2a20' : '#1f2023', stitchColor: '#5a5d63', dashColor: '#1c1d20', steeringColor: '#141518',
    carpetColor: '#1d1e21', headlinerColor: '#2b2c30', beltColor: '#141518'
  }[key] || '#1f2023';
}

function isRhd(car, cfg) {
  return cfg.drivingSide === 'rhd' || (cfg.drivingSide === 'auto' && RHD_COUNTRIES.includes(car.country));
}

let _interiorCount = 0;

function renderInterior(car, cfg) {
  const id = 'in' + (++_interiorCount);
  const col = key => interiorColor(car, cfg, key);
  const seat = col('seatColor'), stitch = col('stitchColor'), dash = col('dashColor'), grip = col('steeringColor');
  const roof = col('headlinerColor'), belt = col('beltColor');
  const paint = paintColor(car, cfg);
  const stripped = cfg.weight === 'stripped';
  const carpet = stripped ? '#3a3c40' : col('carpetColor');
  const rhd = isRhd(car, cfg);
  const wx = rhd ? 550 : 250, wy = 262;
  const electric = engineInfo(car, cfg).electric;
  const carbon = `url(#${id}cf)`;

  // ---------- defs ----------
  let s = `<defs>
    <linearGradient id="${id}sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8fb4d3"/><stop offset="1" stop-color="#e3ecf3"/></linearGradient>
    <pattern id="${id}cf" width="6" height="6" patternUnits="userSpaceOnUse"><rect width="6" height="6" fill="#1b1c1f"/><rect width="3" height="3" fill="#2e3034"/><rect x="3" y="3" width="3" height="3" fill="#2e3034"/></pattern>
    <linearGradient id="${id}wood" x1="0" y1="0" x2="1" y2="0.3"><stop offset="0" stop-color="#8a5a34"/><stop offset=".45" stop-color="#5a3520"/><stop offset=".7" stop-color="#7a4a2a"/><stop offset="1" stop-color="#4a2a18"/></linearGradient>
    <linearGradient id="${id}alu" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#eef0f3"/><stop offset=".5" stop-color="#9ca3af"/><stop offset="1" stop-color="#d1d5db"/></linearGradient>
    <linearGradient id="${id}ti" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#d9c27a"/><stop offset=".5" stop-color="#7a4fbf"/><stop offset="1" stop-color="#3b6fd9"/></linearGradient>
    <linearGradient id="${id}seat" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${mix(seat, '#fff', cfg.seatMaterial === 'vinyl' ? 0.35 : 0.18)}"/><stop offset=".45" stop-color="${seat}"/><stop offset="1" stop-color="${mix(seat, '#000', 0.45)}"/></linearGradient>
    <linearGradient id="${id}dash" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${mix(dash, '#fff', 0.12)}"/><stop offset="1" stop-color="${mix(dash, '#000', 0.35)}"/></linearGradient>
    <pattern id="${id}fab" width="5" height="5" patternUnits="userSpaceOnUse"><rect width="5" height="5" fill="${seat}"/><rect width="2" height="2" fill="${mix(seat, '#fff', 0.12)}"/><rect x="3" y="3" width="1" height="1" fill="${mix(seat, '#000', 0.3)}"/></pattern>
    <pattern id="${id}quilt" width="20" height="20" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0H20M0 0V20" stroke="${stitch}" stroke-width="1.4" stroke-dasharray="3 2" fill="none"/></pattern>
    <filter id="${id}glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="4"/></filter>
  </defs>`;

  // ---------- outside, roof, pillars ----------
  s += `<rect width="800" height="270" fill="url(#${id}sky)"/>`;
  s += `<polygon points="0,270 340,196 460,196 800,270" fill="#4b4f55"/><path d="M400,200 L398,214 M396,222 L392,244" stroke="#e5e7eb" stroke-width="3"/>`;
  s += `<path d="M0,0 H800 V36 Q400,66 0,36 Z" fill="${stripped ? mix(paint, '#000', 0.35) : roof}"/>`;
  const pillar = mix(dash, '#000', 0.2);
  s += `<polygon points="0,30 95,40 205,218 0,268" fill="${pillar}"/><polygon points="800,30 705,40 595,218 800,268" fill="${pillar}"/>`;
  s += `<line x1="400" y1="30" x2="400" y2="50" stroke="#141518" stroke-width="5"/><rect x="362" y="48" width="76" height="20" rx="8" fill="#141518"/><rect x="368" y="52" width="64" height="12" rx="5" fill="#5b7184"/>`;
  if (cfg.gaugePod) {
    for (const t of [0.55, 0.7, 0.85]) {
      const x = 95 + 110 * t, y = 40 + 175 * t, gx = rhd ? 800 - x : x;
      s += `<circle cx="${gx}" cy="${y}" r="11" fill="#0b0c0e" stroke="#4b5563" stroke-width="2"/><line x1="${gx}" y1="${y}" x2="${gx + 6}" y2="${y - 5}" stroke="#ff6b00" stroke-width="2"/>`;
    }
  }

  // ---------- floor and doors ----------
  s += `<rect y="330" width="800" height="120" fill="${carpet}"/>`;
  const door = stripped ? mix(paint, '#000', 0.2) : mix(dash, '#fff', 0.08);
  s += `<polygon points="0,262 58,258 72,450 0,450" fill="${door}"/><polygon points="800,262 742,258 728,450 800,450" fill="${door}"/>`;
  if (!stripped) s += `<rect x="0" y="330" width="62" height="16" rx="4" fill="${mix(dash, '#000', 0.3)}"/><rect x="738" y="330" width="62" height="16" rx="4" fill="${mix(dash, '#000', 0.3)}"/>`;

  // ---------- dashboard ----------
  const dashFill = cfg.dashMaterial === 'carbon' ? carbon : cfg.dashMaterial === 'alcantara' ? dash : `url(#${id}dash)`;
  s += `<path d="M0,250 C120,204 260,198 400,198 C540,198 680,204 800,250 L800,332 L0,332 Z" fill="${dashFill}"/>`;
  s += `<path d="M30,240 C150,206 270,202 400,202 C530,202 650,206 770,240" fill="none" stroke="#fff" stroke-opacity=".08" stroke-width="3"/>`;
  if (cfg.dashMaterial === 'leather' || cfg.dashMaterial === 'alcantara') {
    s += `<path d="M30,248 C150,214 270,210 400,210 C530,210 650,214 770,248" fill="none" stroke="${stitch}" stroke-width="1.6" stroke-dasharray="5 4"/>`;
  }
  const trimFill = { piano: '#0b0b0c', carbon, aluminum: `url(#${id}alu)`, wood: `url(#${id}wood)`, matte: '#2a2b2e', paint }[cfg.trim] || mix(dash, '#fff', 0.14);
  s += `<path d="M40,274 C200,262 600,262 760,274 L760,288 C600,276 200,276 40,288 Z" fill="${trimFill}"/>`;
  if (cfg.trim === 'piano') s += `<path d="M80,272 C240,264 560,264 720,272" stroke="#fff" stroke-opacity=".25" stroke-width="2" fill="none"/>`;
  if (cfg.ambient) {
    const glowLine = `M40,293 C200,281 600,281 760,293`;
    s += `<path d="${glowLine}" stroke="${cfg.ambientColor}" stroke-width="9" fill="none" opacity=".7" filter="url(#${id}glow)"/><path d="${glowLine}" stroke="${cfg.ambientColor}" stroke-width="2.5" fill="none"/>`;
    s += `<path d="M8,300 L64,298 M792,300 L736,298" stroke="${cfg.ambientColor}" stroke-width="3"/>`;
  }
  // vents
  for (const vx of [347, 405]) {
    s += `<rect x="${vx}" y="236" width="48" height="22" rx="6" fill="#0b0c0e"/>`;
    for (let i = 1; i < 4; i++) s += `<line x1="${vx + 4}" y1="${236 + i * 5.5}" x2="${vx + 44}" y2="${236 + i * 5.5}" stroke="#3a3c40" stroke-width="1.5"/>`;
  }
  for (const vx of [rhd ? 380 + 300 : 64, rhd ? 64 : 680]) s += `<rect x="${vx}" y="252" width="54" height="18" rx="6" fill="#0b0c0e"/>`;

  // screen
  if (cfg.screen === 'touch' || cfg.screen === 'big') {
    const big = cfg.screen === 'big';
    const [x, y, w, h] = big ? [316, 136, 168, 72] : [338, 156, 124, 50];
    s += `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="7" fill="#05070a" stroke="#2a2d32" stroke-width="2"/>`;
    s += `<path d="M${x + 10},${y + h - 12} Q${x + w * 0.4},${y + 10} ${x + w - 40},${y + h * 0.55}" stroke="#38bdf8" stroke-width="3" fill="none"/>`;
    for (let i = 0; i < 3; i++) s += `<rect x="${x + w - 30}" y="${y + 8 + i * (h - 16) / 3}" width="20" height="${(h - 16) / 3 - 4}" rx="3" fill="${['#22c55e', '#f59e0b', '#a855f7'][i]}" opacity=".85"/>`;
  } else if (cfg.screen === 'radio') {
    s += `<rect x="362" y="296" width="76" height="24" rx="4" fill="#141518" stroke="#3a3c40"/><rect x="380" y="302" width="40" height="10" fill="#38bdf8" opacity=".7"/><circle cx="371" cy="308" r="5" fill="#9ca3af"/><circle cx="429" cy="308" r="5" fill="#9ca3af"/>`;
  }

  // gauges, behind the wheel
  s += `<path d="M${wx - 100},228 Q${wx},188 ${wx + 100},228 L${wx + 92},240 Q${wx},214 ${wx - 92},240 Z" fill="#0a0b0d"/>`;
  s += `<rect x="${wx - 88}" y="206" width="176" height="34" rx="10" fill="#07080a"/>`;
  if (cfg.gauges === 'digital') {
    s += `<rect x="${wx - 82}" y="208" width="164" height="30" rx="7" fill="#0a1626"/><path d="M${wx - 60},234 A26 26 0 0 1 ${wx - 12},228" stroke="#38bdf8" stroke-width="4" fill="none"/><text x="${wx + 30}" y="230" fill="#e5e7eb" font-family="Arial" font-size="15" font-weight="700" text-anchor="middle">88</text>`;
  } else if (cfg.gauges === 'race') {
    for (let i = 0; i < 10; i++) s += `<circle cx="${wx - 63 + i * 14}" cy="212" r="4" fill="${i < 4 ? '#22c55e' : i < 7 ? '#facc15' : '#ef4444'}"/>`;
    s += `<rect x="${wx - 70}" y="218" width="140" height="20" rx="3" fill="#0f172a"/><text x="${wx}" y="235" fill="#facc15" font-family="Arial Black, Arial" font-size="16" font-weight="900" text-anchor="middle">3</text>`;
  } else {
    const retro = cfg.gauges === 'retro';
    for (const gx of [wx - 38, wx + 38]) {
      s += `<circle cx="${gx}" cy="223" r="17" fill="${retro ? '#efe6d2' : '#111214'}" stroke="${retro ? '#d1d5db' : '#3a3c40'}" stroke-width="${retro ? 3 : 2}"/>`;
      s += `<line x1="${gx}" y1="223" x2="${gx - 10}" y2="215" stroke="#ef4444" stroke-width="2"/>`;
    }
  }

  // ---------- steering wheel ----------
  s += `<rect x="${wx - 16}" y="${wy + 10}" width="32" height="120" fill="#0b0c0e"/>`;
  if (cfg.trans === 'dct') {
    for (const dx of [-52, 52]) s += `<path d="M${wx + dx - 8},${wy - 34} L${wx + dx + 8},${wy - 34} L${wx + dx + 6},${wy + 4} L${wx + dx - 6},${wy + 4} Z" fill="url(#${id}alu)"/>`;
  }
  const rim = cfg.steeringMaterial === 'carbon' ? carbon : cfg.steeringMaterial === 'wood' ? `url(#${id}wood)` : grip;
  const hub = mix(grip, '#000', 0.25);
  const spokes = (color, holes) => {
    let t = `<rect x="${wx - 80}" y="${wy - 7}" width="56" height="16" rx="6" fill="${color}"/><rect x="${wx + 24}" y="${wy - 7}" width="56" height="16" rx="6" fill="${color}"/>` +
      `<rect x="${wx - 10}" y="${wy + 18}" width="20" height="58" rx="6" fill="${color}"/>`;
    if (holes) for (const hx of [-66, -46, 46, 66]) t += `<circle cx="${wx + hx}" cy="${wy + 1}" r="4" fill="#0b0c0e"/>`;
    return t;
  };
  switch (cfg.steering) {
    case 'sport':
      s += spokes(hub);
      s += `<path d="M${wx - 72},${wy + 50} A86 86 0 1 1 ${wx + 72},${wy + 50} Z" fill="none" stroke="${rim}" stroke-width="15" stroke-linejoin="round"/>`;
      s += `<rect x="${wx - 5}" y="${wy - 93}" width="10" height="14" fill="${cfg.stitchColor === 'factory' ? '#c1121f' : stitch}"/>`;
      break;
    case 'deepdish':
      s += `<circle cx="${wx}" cy="${wy + 8}" r="66" fill="none" stroke="#0b0c0e" stroke-width="4"/>`;
      s += spokes('url(#' + id + 'alu)', true);
      s += `<circle cx="${wx}" cy="${wy}" r="76" fill="none" stroke="${rim}" stroke-width="11"/>`;
      s += `<circle cx="${wx}" cy="${wy}" r="22" fill="#111214" stroke="#9ca3af" stroke-width="2"/>`;
      break;
    case 'race':
      s += `<path d="M${wx - 90},${wy - 40} Q${wx - 90},${wy - 62} ${wx - 60},${wy - 62} L${wx + 60},${wy - 62} Q${wx + 90},${wy - 62} ${wx + 90},${wy - 40} L${wx + 90},${wy + 40} Q${wx + 90},${wy + 62} ${wx + 60},${wy + 62} L${wx - 60},${wy + 62} Q${wx - 90},${wy + 62} ${wx - 90},${wy + 40} Z" fill="none" stroke="${rim}" stroke-width="15"/>`;
      s += `<rect x="${wx - 76}" y="${wy - 26}" width="152" height="56" rx="12" fill="#141518"/>`;
      ['#ef4444', '#facc15', '#3b82f6', '#22c55e'].forEach((c, i) => { s += `<circle cx="${wx + (i < 2 ? -60 : 60)}" cy="${wy + (i % 2 ? 14 : -10)}" r="6" fill="${c}"/>`; });
      s += `<rect x="${wx - 28}" y="${wy - 14}" width="56" height="24" rx="3" fill="#0f172a"/><text x="${wx}" y="${wy + 4}" fill="#22c55e" font-family="Arial" font-size="12" font-weight="700" text-anchor="middle">1:42.3</text>`;
      break;
    case 'yoke':
      s += spokes(hub);
      s += `<path d="M${wx - 88},${wy - 34} L${wx - 88},${wy + 28} Q${wx - 88},${wy + 60} ${wx - 56},${wy + 60} L${wx + 56},${wy + 60} Q${wx + 88},${wy + 60} ${wx + 88},${wy + 28} L${wx + 88},${wy - 34}" fill="none" stroke="${rim}" stroke-width="17" stroke-linecap="round"/>`;
      break;
    default:
      s += spokes(hub);
      s += `<circle cx="${wx}" cy="${wy}" r="86" fill="none" stroke="${rim}" stroke-width="13"/>`;
  }
  if (cfg.steering !== 'race' && cfg.steering !== 'deepdish') {
    s += `<rect x="${wx - 30}" y="${wy - 22}" width="60" height="48" rx="14" fill="${hub}"/><circle cx="${wx}" cy="${wy + 2}" r="6" fill="#9ca3af"/>`;
  }
  if (cfg.steeringMaterial === 'leather' || cfg.steeringMaterial === 'alcantara') {
    s += `<circle cx="${wx}" cy="${wy}" r="80" fill="none" stroke="${stitch}" stroke-width="1.2" stroke-dasharray="3 5" opacity="${cfg.steering === 'stock' ? 1 : 0}"/>`;
  }

  // ---------- center console + shifter ----------
  s += `<polygon points="330,330 470,330 505,450 295,450" fill="${mix(dash, '#000', 0.25)}"/>`;
  for (let i = 0; i < 4; i++) s += `<rect x="${352 + i * 26}" y="340" width="18" height="8" rx="2" fill="#0b0c0e"/>`;
  const knob = { aluminum: `url(#${id}alu)`, titanium: `url(#${id}ti)`, leather: '#2a1d16', wood: `url(#${id}wood)`, crystal: '#bae6fd' }[cfg.knob] || '#141518';
  if (cfg.trans === 'seq') {
    s += `<ellipse cx="400" cy="402" rx="22" ry="8" fill="#0b0c0e"/><rect x="396" y="330" width="8" height="72" rx="3" fill="url(#${id}alu)"/><rect x="386" y="318" width="28" height="18" rx="6" fill="${knob}"/>`;
  } else if (cfg.trans === 'dct' || electric) {
    s += `<rect x="382" y="376" width="36" height="22" rx="6" fill="${knob}" stroke="#3a3c40"/><text x="400" y="391" fill="#e5e7eb" font-family="Arial" font-size="8" text-anchor="middle">P R N D</text>`;
  } else {
    s += `<ellipse cx="400" cy="402" rx="24" ry="9" fill="#0b0c0e"/><rect x="397" y="358" width="6" height="44" fill="#6b7280"/>`;
    s += `<circle cx="400" cy="354" r="13" fill="${knob}" stroke="#0b0c0e" stroke-width="1.5"${cfg.knob === 'crystal' ? ' opacity=".85"' : ''}/>`;
    if (cfg.knob === 'crystal') s += `<circle cx="396" cy="350" r="4" fill="#fff" opacity=".8"/>`;
  }
  if (cfg.extinguisher) {
    s += `<rect x="386" y="410" width="28" height="44" rx="8" fill="#d11a2a"/><rect x="392" y="404" width="16" height="9" rx="2" fill="#111214"/><rect x="386" y="424" width="28" height="6" fill="#f8f9fa"/>`;
  }

  // ---------- front seats ----------
  for (const cx of [150, 650]) s += seatSVG(cx, cfg, { id, seat, stitch, belt, carbon, rhd });

  // ---------- roll cage, in front of everything ----------
  const tube = (x1, y1, x2, y2) =>
    `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#000" stroke-opacity=".45" stroke-width="17" stroke-linecap="round"/>` +
    `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${cfg.cageColor}" stroke-width="13" stroke-linecap="round"/>` +
    `<line x1="${x1 - 3}" y1="${y1 - 2}" x2="${x2 - 3}" y2="${y2 - 2}" stroke="#fff" stroke-opacity=".35" stroke-width="3" stroke-linecap="round"/>`;
  if (cfg.cage === 'full') s += tube(95, 46, 210, 232) + tube(705, 46, 590, 232) + tube(95, 46, 705, 46) + tube(52, 300, 150, 252) + tube(748, 300, 650, 252);
  if (cfg.cage !== 'none') s += tube(52, 450, 52, 78) + tube(748, 450, 748, 78) + tube(52, 78, 748, 78) + tube(52, 424, 748, 424);
  else if (cfg.harness !== 'none') s += `<line x1="70" y1="428" x2="730" y2="428" stroke="#3a3c40" stroke-width="12" stroke-linecap="round"/>`;

  return `<svg class="car-svg interior-svg" viewBox="0 0 800 450" role="img" aria-label="${escapeXml(`Interior of the ${car.make} ${car.model}`)}" xmlns="http://www.w3.org/2000/svg">${s}</svg>`;
}

// one front seat seen from behind, with its belts or harness
function seatSVG(cx, cfg, k) {
  const { id, seat, stitch, belt, carbon } = k;
  const shell = cfg.seatType === 'bucket' || cfg.seatType === 'carbonshell';
  const fill = cfg.seatMaterial === 'fabric' ? `url(#${id}fab)` : cfg.seatMaterial === 'alcantara' ? seat : `url(#${id}seat)`;
  const dark = mix(seat, '#000', 0.35);
  let s = '';
  if (shell) {
    const outer = `M${cx - 92},460 L${cx - 96},372 Q${cx - 100},336 ${cx - 64},330 L${cx - 52},300 Q${cx},286 ${cx + 52},300 L${cx + 64},330 Q${cx + 100},336 ${cx + 96},372 L${cx + 92},460 Z`;
    s += `<path d="${outer}" fill="${cfg.seatType === 'carbonshell' ? carbon : dark}" stroke="#000" stroke-opacity=".5" stroke-width="2"/>`;
    const pad = `M${cx - 60},460 L${cx - 64},382 Q${cx - 62},352 ${cx - 40},346 L${cx + 40},346 Q${cx + 62},352 ${cx + 64},382 L${cx + 60},460 Z`;
    s += `<path d="${pad}" fill="${fill}"/>`;
    if (cfg.seatMaterial === 'quilted') s += `<path d="${pad}" fill="url(#${id}quilt)"/>`;
    s += `<path d="${pad}" fill="none" stroke="${stitch}" stroke-width="1.4" stroke-dasharray="4 3"/>`;
    s += `<rect x="${cx - 34}" y="314" width="14" height="24" rx="5" fill="#050505"/><rect x="${cx + 20}" y="314" width="14" height="24" rx="5" fill="#050505"/>`;
  } else {
    const wide = cfg.seatType === 'comfort' ? 10 : 0;
    s += `<rect x="${cx - 38 - wide / 2}" y="${314 - wide}" width="${76 + wide}" height="${40 + wide}" rx="14" fill="${fill}" stroke="#000" stroke-opacity=".4"/>`;
    s += `<line x1="${cx - 18}" y1="354" x2="${cx - 18}" y2="360" stroke="#6b7280" stroke-width="3"/><line x1="${cx + 18}" y1="354" x2="${cx + 18}" y2="360" stroke="#6b7280" stroke-width="3"/>`;
    const back = `M${cx - 80 - wide},372 Q${cx - 84 - wide},358 ${cx - 64},356 L${cx + 64},356 Q${cx + 84 + wide},358 ${cx + 80 + wide},372 L${cx + 104 + wide},460 L${cx - 104 - wide},460 Z`;
    s += `<path d="${back}" fill="${fill}" stroke="#000" stroke-opacity=".45" stroke-width="2"/>`;
    if (cfg.seatMaterial === 'quilted') s += `<path d="${back}" fill="url(#${id}quilt)"/>`;
    if (cfg.seatType === 'sport') {
      s += `<path d="M${cx - 80},372 Q${cx - 102},384 ${cx - 104},460 L${cx - 82},460 Q${cx - 80},392 ${cx - 62},374 Z" fill="${dark}"/>`;
      s += `<path d="M${cx + 80},372 Q${cx + 102},384 ${cx + 104},460 L${cx + 82},460 Q${cx + 80},392 ${cx + 62},374 Z" fill="${dark}"/>`;
    }
    s += `<path d="M${cx - 66},370 L${cx - 86},456 M${cx + 66},370 L${cx + 86},456 M${cx - 58},366 L${cx + 58},366" stroke="${stitch}" stroke-width="1.4" stroke-dasharray="4 3" fill="none"/>`;
  }
  if (cfg.harness !== 'none') {
    const top = shell ? 326 : 360;
    for (const dx of [-27, 27]) {
      s += `<line x1="${cx + dx}" y1="${top}" x2="${cx + dx * 1.45}" y2="450" stroke="${cfg.harnessColor}" stroke-width="12"/>`;
      s += `<line x1="${cx + dx}" y1="${top}" x2="${cx + dx * 1.45}" y2="450" stroke="#000" stroke-opacity=".25" stroke-width="12" stroke-dasharray="1 6"/>`;
    }
  } else {
    // a normal seatbelt from the B-pillar over the shoulder
    const outer = cx < 400 ? 24 : 776, shoulder = cx < 400 ? cx - 70 : cx + 70;
    s += `<line x1="${outer}" y1="214" x2="${shoulder}" y2="368" stroke="${belt}" stroke-width="9" stroke-linecap="round"/>`;
  }
  return s;
}
