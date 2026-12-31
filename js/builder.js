/* ============================================================
   BUILDER PAGE
   The stage shows a real-time 3D model of the car (viewer3d.js).
   Every visual option changes that model right away: parts are
   swapped, paint and glass are repainted, wheels are replaced.
   The interior is the same model with the camera inside.
   ============================================================ */

const TABS = [
  {
    id: 'paint', label: 'Paint', visual: true, groups: [
      { type: 'color', key: 'paint', label: 'Body color', swatches: PAINT_SWATCHES, factory: true },
      { type: 'options', key: 'finish', label: 'Finish', thumb: 'paint' },
      { type: 'options', key: 'livery', label: 'Livery' },
      { type: 'color', key: 'liveryColor', label: 'Livery color', swatches: PAINT_SWATCHES, showIf: c => c.livery !== 'none' },
      { type: 'text', key: 'raceNumber', label: 'Race number', placeholder: 'e.g. 27', maxlength: 3 },
      { type: 'text', key: 'plate', label: 'License plate', placeholder: 'TUNELAB', maxlength: 8 }
    ]
  },
  {
    id: 'body', label: 'Body kit', visual: true,
    groups: [
      { type: 'kits', label: 'Body kits', hint: 'A full kit. Swap any part of it below' },
      { type: 'presets', label: 'Style presets', hint: 'Kit, wheels, stance and cabin' },
      { type: 'options', key: 'front', label: 'Front bumper' },
      { type: 'options', key: 'skirts', label: 'Side skirts' },
      { type: 'options', key: 'rear', label: 'Rear bumper' },
      { type: 'options', key: 'fenders', label: 'Fenders' },
      { type: 'options', key: 'hood', label: 'Hood' },
      { type: 'options', key: 'spoiler', label: 'Spoiler / wing' },
      { type: 'options', key: 'mirrors', label: 'Mirrors' },
      { type: 'options', key: 'roofAcc', label: 'Roof' },
      { type: 'toggles', label: 'Extras', items: [{ key: 'canards', label: 'Bumper canards' }, { key: 'mudflaps', label: 'Mud flaps' }, { key: 'towhook', label: 'Tow hooks' }] }
    ]
  },
  {
    id: 'wheels', label: 'Wheels', visual: true,
    groups: [
      { type: 'options', key: 'wheelStyle', label: 'Rim style', thumb: 'wheel' },
      { type: 'range', key: 'rimSize', label: 'Rim size', min: 15, max: 24, step: 1, format: v => v + '"' },
      { type: 'color', key: 'rimColor', label: 'Rim color', swatches: RIM_SWATCHES },
      { type: 'options', key: 'rimFinish', label: 'Rim finish' },
      { type: 'options', key: 'wheelRear', label: 'Rear rims', thumb: 'wheel' },
      { type: 'options', key: 'stagger', label: 'Rear rim size' },
      { type: 'options', key: 'tires', label: 'Tires' }
    ]
  },
  {
    id: 'brakes', label: 'Brakes', visual: true,
    groups: [
      { type: 'options', key: 'brakes', label: 'Brake kit', thumb: 'brake' },
      { type: 'options', key: 'rotor', label: 'Brake discs', thumb: 'brake' },
      { type: 'color', key: 'caliper', label: 'Caliper color', swatches: CALIPER_SWATCHES }
    ]
  },
  {
    id: 'engine', label: 'Engine', groups: [
      { type: 'engine', key: 'engine', label: 'Engine swap' },
      { type: 'options', key: 'ecu', label: 'ECU tune' },
      { type: 'options', key: 'induction', label: 'Forced induction', combustion: true },
      { type: 'options', key: 'intercooler', label: 'Intercooler', combustion: true },
      { type: 'options', key: 'intake', label: 'Air intake', combustion: true },
      { type: 'options', key: 'exhaust', label: 'Exhaust system', combustion: true },
      { type: 'options', key: 'tips', label: 'Exhaust tips', combustion: true },
      { type: 'options', key: 'tipFinish', label: 'Tip finish', combustion: true },
      { type: 'options', key: 'nitrous', label: 'Nitrous', combustion: true },
      { type: 'options', key: 'fuel', label: 'Fuel', combustion: true }
    ]
  },
  {
    id: 'drive', label: 'Drivetrain', groups: [
      { type: 'options', key: 'trans', label: 'Gearbox' },
      { type: 'options', key: 'drive', label: 'Drive layout' },
      { type: 'options', key: 'diff', label: 'Differential' }
    ]
  },
  {
    id: 'chassis', label: 'Suspension', groups: [
      { type: 'options', key: 'suspension', label: 'Suspension' },
      { type: 'range', key: 'rideHeight', label: 'Ride height', min: -80, max: 100, step: 5, format: rideLabel },
      { type: 'options', key: 'swaybars', label: 'Anti-roll bars' }
    ]
  },
  {
    id: 'lights', label: 'Lights', visual: true,
    groups: [
      { type: 'range', key: 'tint', label: 'Window tint', min: 0, max: 95, step: 5, format: v => v + '%', disabled: () => Viewer3D.hasGlass() ? null : 'The windows of this 3D model are one piece with the body' },
      { type: 'options', key: 'headlights', label: 'Headlights', thumb: 'light' },
      { type: 'color', key: 'headColor', label: 'Headlight color', swatches: LIGHT_SWATCHES, showIf: c => c.headlights === 'custom' },
      { type: 'options', key: 'housing', label: 'Headlight housing' },
      { type: 'options', key: 'drl', label: 'Daytime running lights' },
      { type: 'color', key: 'drlColor', label: 'DRL color', swatches: LIGHT_SWATCHES, showIf: c => c.drl !== 'none' },
      { type: 'options', key: 'taillights', label: 'Taillights', thumb: 'light' },
      { type: 'toggles', label: 'Underglow', items: [{ key: 'underglow', label: 'Neon underglow' }] },
      { type: 'color', key: 'underglowColor', label: 'Underglow color', swatches: LIGHT_SWATCHES, showIf: c => c.underglow }
    ]
  },
  { id: 'base', label: 'Base car', groups: [{ type: 'base', label: 'Base car specs' }] }
];

const INTERIOR_TABS = [
  {
    id: 'seats', label: 'Seats', visual: true, groups: [
      { type: 'presets', label: 'Interior styles', presets: INTERIOR_PRESETS, hint: 'One click sets a whole cabin' },
      { type: 'options', key: 'seatType', label: 'Seats' },
      { type: 'options', key: 'seatMaterial', label: 'Seat material' },
      { type: 'color', key: 'seatColor', label: 'Seat color', swatches: INTERIOR_SWATCHES, factory: true },
      { type: 'color', key: 'stitchColor', label: 'Stitching', swatches: INTERIOR_SWATCHES, factory: true },
      { type: 'options', key: 'rearSeats', label: 'Rear seats', disabled: car => ['roadster', 'supercar'].includes(car.body) ? 'This car has no rear seats' : null }
    ]
  },
  {
    id: 'wheel', label: 'Wheel & dash', visual: true, groups: [
      { type: 'options', key: 'steering', label: 'Steering wheel' },
      { type: 'options', key: 'steeringMaterial', label: 'Wheel grip' },
      { type: 'color', key: 'steeringColor', label: 'Wheel color', swatches: INTERIOR_SWATCHES, factory: true },
      { type: 'options', key: 'dashMaterial', label: 'Dashboard' },
      { type: 'color', key: 'dashColor', label: 'Dashboard & door color', swatches: INTERIOR_SWATCHES, factory: true },
      { type: 'options', key: 'gauges', label: 'Gauges' },
      { type: 'options', key: 'screen', label: 'Screen' },
      { type: 'options', key: 'drivingSide', label: 'Driving side' }
    ]
  },
  {
    id: 'trim', label: 'Trim & colors', visual: true, groups: [
      { type: 'options', key: 'trim', label: 'Trim inlays' },
      { type: 'color', key: 'carpetColor', label: 'Carpet', swatches: INTERIOR_SWATCHES, factory: true },
      { type: 'color', key: 'headlinerColor', label: 'Headliner (roof lining)', swatches: INTERIOR_SWATCHES, factory: true },
      { type: 'color', key: 'beltColor', label: 'Seatbelts', swatches: INTERIOR_SWATCHES, factory: true },
      { type: 'options', key: 'knob', label: 'Shift knob' },
      { type: 'options', key: 'pedals', label: 'Pedals' }
    ]
  },
  {
    id: 'safety', label: 'Cage & safety', visual: true, groups: [
      { type: 'options', key: 'cage', label: 'Roll cage' },
      { type: 'color', key: 'cageColor', label: 'Cage color', swatches: ['#d1d5db', '#141518', '#c1121f', '#ffb703', '#1d4ed8', '#16a34a', '#f1f3f5', '#ff6b00'], showIf: c => c.cage !== 'none' },
      { type: 'options', key: 'harness', label: 'Harness' },
      { type: 'color', key: 'harnessColor', label: 'Harness color', swatches: ['#c1121f', '#1d4ed8', '#111111', '#ffb703', '#16a34a', '#f1f3f5', '#ff6b00', '#7b2cbf'], showIf: c => c.harness !== 'none' },
      { type: 'options', key: 'weight', label: 'Weight reduction' },
      { type: 'toggles', label: 'Extras', items: [{ key: 'extinguisher', label: 'Fire extinguisher' }, { key: 'gaugePod', label: 'A-pillar gauge pod' }] }
    ]
  },
  {
    id: 'cabinlights', label: 'Lights & sound', visual: true, groups: [
      { type: 'toggles', label: 'Ambient lighting', items: [{ key: 'ambient', label: 'Ambient light strips' }] },
      { type: 'color', key: 'ambientColor', label: 'Ambient color', swatches: LIGHT_SWATCHES, showIf: c => c.ambient },
      { type: 'options', key: 'sound', label: 'Sound system' }
    ]
  }
];

const ALL_GROUPS = [...TABS, ...INTERIOR_TABS].flatMap(t => t.groups);

const INTERIOR_KEYS = ['seatType', 'seatMaterial', 'seatColor', 'stitchColor', 'steering', 'steeringMaterial', 'steeringColor',
  'dashMaterial', 'dashColor', 'trim', 'gauges', 'screen', 'knob', 'pedals', 'cage', 'cageColor', 'harness', 'harnessColor',
  'rearSeats', 'weight', 'sound', 'carpetColor', 'headlinerColor', 'beltColor', 'ambient', 'ambientColor', 'gaugePod',
  'extinguisher', 'drivingSide'];
const EXTERIOR_SHOP_KEYS = [...Object.keys(SHOP).filter(k => !INTERIOR_KEYS.includes(k)), 'underglow', 'mudflaps', 'towhook', 'canards'];

// a change to one of these is easier to see with the lights on
const LIGHT_KEYS = ['headlights', 'headColor', 'housing', 'drl', 'drlColor', 'taillights'];

const state = {
  car: null, cfg: null, defaults: null,
  name: '', buildId: null, dirty: false,
  mode: 'exterior', tab: 'paint', lightsOn: false, revving: false,
  view: 'loading',          // '3d' | 'loading' | 'drawing' (only when the browser has no WebGL) | 'error'
  model: null,              // what the viewer shows: { entry, note, generated }
  cabinView: 'driver', follow: pref('tunelab.follow', true)
};

let driveFirst = new URLSearchParams(location.search).has('drive');     // builder.html?car=...&drive=1 opens the map selection

const $ = id => document.getElementById(id);
const tabsNow = () => (state.mode === 'interior' ? INTERIOR_TABS : TABS);

function pref(key, fallback) {
  try {
    const v = localStorage.getItem(key);
    return v === null ? fallback : v === '1';
  } catch (e) {
    return fallback;
  }
}

function savePref(key, on) {
  try { localStorage.setItem(key, on ? '1' : '0'); } catch (e) { /* ignore */ }
}

function rideLabel(v) {
  if (v === 0) return 'Stock';
  const word = v <= -60 ? 'Slammed' : v < 0 ? 'Lowered' : v >= 60 ? 'Lifted' : 'Raised';
  return `${word} ${v > 0 ? '+' : '−'}${Math.abs(v)} mm`;
}

/* ---------- start-up ---------- */

function init() {
  const params = new URLSearchParams(location.search);
  const hash = new URLSearchParams(location.hash.slice(1));
  let car = null, cfg = null, name = '';

  if (params.get('build')) {
    const b = Garage.get(params.get('build'));
    if (isValidBuild(b)) {
      const lb = loadBuild(b);
      car = lb.car; cfg = lb.config; name = lb.name; state.buildId = lb.id;
    }
  } else if (hash.get('share')) {
    const p = decodePayload(hash.get('share'));
    if (isValidBuild(p)) {
      const lb = loadBuild(p);
      car = lb.car; cfg = lb.config; name = String(p.name || '').slice(0, 40);
      state.dirty = true;
    }
  } else if (hash.get('car')) {
    const c = decodePayload(hash.get('car'));
    if (c && typeof c.make === 'string') car = sanitizeCar(c);
  } else if (params.get('car')) {
    const c = getCar(params.get('car'));
    if (c) car = { ...c };
  }

  if (!car) {
    $('emptyBuilder').hidden = false;
    return;
  }

  state.car = car;
  state.defaults = defaultConfig(car);
  state.cfg = cfg || { ...state.defaults };
  state.name = name || `My ${car.make} ${car.model}`;
  if (params.get('mode') === 'interior') {
    state.mode = 'interior';
    state.tab = INTERIOR_TABS[0].id;
  }
  $('builder').hidden = false;

  renderHeader();
  renderTabs();
  renderPanel();
  update();
  bindEvents();
  show3D();
  loadReference();
}

function renderHeader() {
  const c = state.car;
  $('carTitle').textContent = `${c.make} ${c.model}`;
  const meta = [c.country, c.years, BODY_LABELS[c.body], c.engine, c.drive].filter(Boolean).join(' · ');
  $('carMeta').innerHTML = escapeHtml(meta) + (c.estimated ? ' <span class="badge">specs estimated</span>' : '') + (c.custom ? ' <span class="badge">custom car</span>' : '');
  $('buildName').value = state.name;
  $('saveNewBtn').hidden = !state.buildId;
  $('saveBtn').textContent = state.buildId ? 'Save changes' : 'Save to garage';
  for (const b of document.querySelectorAll('[data-mode]')) b.setAttribute('aria-pressed', b.dataset.mode === state.mode);
  document.title = `${c.make} ${c.model}${state.mode === 'interior' ? ' interior' : ''} · TuneLab`;
}

/* ---------- the 3D car ---------- */

function show3D() {
  setView('loading');
  stageMessage('Loading 3D model…', true);
  state.model = null;
  Viewer3D.apply(state.cfg, state.defaults, viewerExtras());
  Viewer3D.mount($('layer3d'), state.car, {
    onProgress: (p, size) => stageMessage(`Loading 3D model… ${Math.round(p * 100)}%${size ? ` of ${(size / 1e6).toFixed(size < 1e7 ? 1 : 0)} MB` : ''}`, true),
    onReady: info => {
      state.model = info;
      setView('3d');
      if (info.note === 'offline') stageMessage('This car\'s 3D model could not be downloaded, so you see an approximate body.', false, true);
      else stageMessage('');
      if (state.mode === 'interior') goInside();
      keepScroll(renderPanel);   // the model's own paint color is known now
      if (driveFirst) { driveFirst = false; openDrive(); }
    },
    onError: kind => {
      if (kind === 'webgl') {
        setView('drawing');
        stageMessage('This browser can\'t show 3D (WebGL is off), so you see a drawing.');
      } else {
        setView('error');
        stageMessage('The 3D viewer could not be loaded. Check your internet connection.', false, true);
      }
    }
  });
}

// put the camera inside the car
function goInside() {
  if (Viewer3D.isReady()) Viewer3D.enterCabin(state.cabinView, isRhd(state.car, state.cfg)).then(updateTools);
}

function setMode(mode) {
  if (mode === state.mode) return;
  state.mode = mode;
  state.tab = tabsNow()[0].id;
  if (mode === 'interior') goInside();
  else Viewer3D.leaveCabin();
  const url = new URL(location.href);
  if (mode === 'interior') url.searchParams.set('mode', 'interior'); else url.searchParams.delete('mode');
  history.replaceState(null, '', url.pathname.split('/').pop() + url.search + url.hash);
  renderHeader();
  renderTabs();
  renderPanel();
  setView(state.view);
}

function setView(view) {
  state.view = view;
  const st = $('stage'), flat = view === 'drawing';
  st.classList.toggle('is-3d', !flat);
  st.classList.toggle('is-parts', flat);
  $('layer3d').hidden = flat;
  $('layerParts').hidden = !flat;
  updateTools();
  renderModelBar();
  update();
}

// which buttons under the car make sense right now
function updateTools() {
  const ready = state.view === '3d', inside = state.mode === 'interior';
  $('viewTools').hidden = $('zoomTools').hidden = !ready || inside;
  $('recenterBtn').hidden = !ready;
  $('followBtn').hidden = !ready || inside;
  $('followBtn').setAttribute('aria-pressed', state.follow);
  $('lightsBtn').hidden = inside || !(ready || state.view === 'drawing');
  $('lightsBtn').setAttribute('aria-pressed', state.lightsOn);
  $('driveBtn').hidden = !ready;
  $('spinBtn').hidden = !ready || inside;
  $('cabinTools').hidden = !(inside && ready);
  $('seatBtn').textContent = state.cabinView === 'driver' ? 'Back seat view' : 'Driver\'s seat view';
}

function stageMessage(text, busy, retry) {
  const el = $('stageMsg');
  el.hidden = !text;
  el.innerHTML = text ? `${busy ? '<span class="spinner" aria-hidden="true"></span>' : ''}<span>${escapeHtml(text)}</span>${retry ? ' <button class="btn sm" type="button" data-retry>Try again</button>' : ''}` : '';
}

const LICENSES = { by: ['CC BY 4.0', 'by/4.0'], 'by-sa': ['CC BY-SA 4.0', 'by-sa/4.0'], 'by-nc': ['CC BY-NC 4.0', 'by-nc/4.0'], 'by-nc-sa': ['CC BY-NC-SA 4.0', 'by-nc-sa/4.0'], cc0: ['CC0', 'zero/1.0'] };

// says honestly what the model is: this car, its closest relative, or a body built from its dimensions
function renderModelBar() {
  const bar = $('modelBar'), info = state.model;
  bar.hidden = !info || state.view !== '3d';
  if (bar.hidden) return;
  if (info.generated) {
    bar.innerHTML = `<div class="model-info"><b><span class="badge">approximate model</span> Built by TuneLab</b>
      <span>${info.note === 'offline' ? 'The detailed model of this car could not be downloaded.' : 'There is no freely licensed 3D model of this car, so its body is built from its real dimensions and proportions.'}</span></div>`;
    return;
  }
  const m = info.entry, [lic, path] = LICENSES[m.license] || LICENSES.by;
  bar.innerHTML = `<div class="model-info"><b>${m.note ? '<span class="badge">closest model</span> ' : ''}${escapeHtml(m.note ? 'Shown as: ' + m.note : m.name)}</b>
    <span>3D model <a href="https://sketchfab.com/3d-models/${m.uid}" target="_blank" rel="noopener">“${escapeHtml(m.name)}”</a> by ${escapeHtml(m.author)} · <a href="https://creativecommons.org/${path.startsWith('zero') ? 'publicdomain' : 'licenses'}/${path}/" target="_blank" rel="noopener license">${lic}</a> · repainted and modified here</span></div>`;
}

/* ---------- after a change made by the user ---------- */

function afterChange(key) {
  if (state.mode === 'interior' || state.view !== '3d') return;
  if (state.follow) Viewer3D.focus(key);
}

const viewerExtras = () => ({ lightsOn: state.lightsOn, paintHex: paintColor(state.car, state.cfg) });

/* ---------- live preview + stats ---------- */

function update() {
  if (state.view === 'drawing') $('layerParts').innerHTML = state.mode === 'interior' ? renderInterior(state.car, state.cfg) : renderCar(state.car, state.cfg, { lightsOn: state.lightsOn });
  Viewer3D.apply(state.cfg, state.defaults, viewerExtras());
  $('plate').textContent = state.cfg.plate || '';
  $('plate').hidden = state.view !== 'drawing' || state.mode === 'interior' || !state.cfg.plate;
  renderStats();
  renderMarket();
}

function renderStats() {
  const st = computeStats(state.car, state.cfg);
  const base = computeStats(state.car, state.defaults);
  const clamp01 = v => Math.max(0, Math.min(1, v));
  const rows = [
    { label: 'Power', v: st.hp, b: base.hp, unit: 'hp', bar: v => v / 1600, up: true },
    { label: 'Torque', v: st.tq, b: base.tq, unit: 'Nm', bar: v => v / 1800, up: true },
    { label: 'Weight', v: st.kg, b: base.kg, unit: 'kg', bar: v => v / 3200, up: false },
    { label: '0–100 km/h', v: st.zero100, b: base.zero100, unit: 's', bar: v => (11 - v) / 9.3, up: false, dec: 1 },
    { label: 'Top speed', v: st.top, b: base.top, unit: 'km/h', bar: v => v / 500, up: true },
    { label: 'Handling', v: st.handling, b: base.handling, unit: '/100', bar: v => v / 100, up: true },
    { label: 'Braking 100–0', v: st.braking, b: base.braking, unit: 'm', bar: v => (60 - v) / 33, up: false, dec: 1 },
    { label: 'Comfort', v: st.comfort, b: base.comfort, unit: '/100', bar: v => v / 100, up: true }
  ];

  let html = `<div class="rating">
      <div class="rating-num tier-${st.tier.toLowerCase()}">${st.rating}</div>
      <div><div class="rating-tier">${st.tier}</div><div class="muted small">Build rating</div></div>
      <div class="rating-cost"><b>${formatMoney(st.cost)}</b><span class="muted small">spent on parts</span></div>
    </div>`;
  html += '<div class="stat-list">';
  for (const r of rows) {
    const diff = Math.round((r.v - r.b) * (r.dec ? 10 : 1)) / (r.dec ? 10 : 1);
    const good = r.up ? diff > 0 : diff < 0;
    const delta = diff === 0 ? '' : `<em class="${good ? 'good' : 'bad'}">${diff > 0 ? '+' : '−'}${Math.abs(diff).toLocaleString('en-US')}</em>`;
    html += `<div class="stat">
        <div class="stat-top"><span>${r.label}</span><b>${r.v.toLocaleString('en-US')} <small>${r.unit}</small></b>${delta}</div>
        <div class="bar"><i style="width:${(clamp01(r.bar(r.v)) * 100).toFixed(1)}%"></i><s style="left:${(clamp01(r.bar(r.b)) * 100).toFixed(1)}%"></s></div>
      </div>`;
  }
  html += '</div>';
  html += `<p class="muted small stat-foot">${escapeHtml(st.engineName)} · ${st.drive} · ${st.hpt} hp/tonne${st.nitrous ? ` · includes +${st.nitrous} hp nitrous` : ''}</p>`;
  $('stats').innerHTML = html;

  $('hud').innerHTML = `<span class="hud-chip tier-${st.tier.toLowerCase()}">${st.tier} ${st.rating}</span><span class="hud-chip">${st.hp} hp · ${st.zero100}s</span>`;
}

/* ---------- buy the car and the parts for real ---------- */

function renderMarket() {
  const code = getRegion();
  const links = marketLinks(state.car, code);
  const inside = state.mode === 'interior';
  const parts = shopLinks(state.car, state.cfg, state.defaults, inside ? INTERIOR_KEYS : EXTERIOR_SHOP_KEYS, code);
  const link = l => `<a class="market-link" href="${escapeHtml(l.url)}" target="_blank" rel="noopener noreferrer"><b>${escapeHtml(l.name)} ↗</b><span>${escapeHtml(l.how)}</span></a>`;
  $('market').innerHTML = `<div class="market-head">
      <h3>Buy one for real</h3>
      <label class="market-region"><span class="sr-only">Country</span><select id="marketRegion" class="text-in">${regionOptions(code)}</select></label>
    </div>
    <p class="muted small">Searches for “${escapeHtml(marketQuery(state.car))}” for sale in ${escapeHtml(COUNTRY_NAME[code])}. The listings open on the marketplace sites.</p>
    <div class="market-links">${links.map(link).join('')}</div>
    <h3 class="market-sub">Shop your ${inside ? 'interior ' : ''}parts</h3>
    ${parts.length
      ? `<div class="market-links">${parts.map(link).join('')}</div>`
      : `<p class="muted small">Pick some ${inside ? 'interior ' : ''}parts and a link to buy each one shows up here.</p>`}`;
}

/* ---------- tabs and panel ---------- */

function renderTabs() {
  $('tabs').innerHTML = tabsNow().map(t =>
    `<button type="button" role="tab" class="tab ${t.id === state.tab ? 'on' : ''}" aria-selected="${t.id === state.tab}" data-tab="${t.id}">${t.label}</button>`
  ).join('');
}

function renderPanel() {
  const tab = tabsNow().find(t => t.id === state.tab) || tabsNow()[0];
  state.tab = tab.id;
  $('panel').innerHTML = tab.groups.map(groupHTML).join('');
}

// why a part can't go on this car, or null
const partConflict = (key, id) => Parts3D.conflict(state.car, key, id);

function groupHTML(g) {
  const { car, cfg } = state;
  if (g.showIf && !g.showIf(cfg, car)) return '';
  let disabled = g.disabled ? g.disabled(car, cfg) : null;
  if (g.combustion && engineInfo(car, cfg).electric) disabled = 'Not used on electric motors';

  let inner = '';
  switch (g.type) {
    case 'options': inner = optionsHTML(g, disabled); break;
    case 'engine': inner = engineHTML(); break;
    case 'color': inner = colorHTML(g); break;
    case 'range': inner = rangeHTML(g, disabled); break;
    case 'text':
      inner = `<input class="text-in" type="text" data-key="${g.key}" maxlength="${g.maxlength}" placeholder="${escapeHtml(g.placeholder)}" value="${escapeHtml(cfg[g.key])}">`;
      break;
    case 'toggles':
      inner = '<div class="toggles">' + g.items.map(it =>
        `<label class="switch"><input type="checkbox" data-key="${it.key}" ${cfg[it.key] ? 'checked' : ''}><span class="knob"></span>${it.label}</label>`
      ).join('') + '</div>';
      break;
    case 'kits': inner = kitsHTML(); break;
    case 'presets':
      inner = '<div class="presets">' + (g.presets || PRESETS).map(p => `<button type="button" class="preset" data-preset="${p.id}">${p.name}</button>`).join('') + '</div>';
      break;
    case 'base': inner = baseHTML(); break;
  }
  const hint = disabled || g.hint;
  return `<section class="group ${disabled ? 'is-disabled' : ''}">
      <div class="group-head"><h3>${g.label}</h3>${hint ? `<span class="hint">${escapeHtml(hint)}</span>` : ''}</div>
      ${inner}
    </section>`;
}

function describe(o, isStock) {
  const bits = [];
  if (o.desc) bits.push(o.desc);
  if (o.power) bits.push(`+${Math.round(o.power * 100)}% power`);
  if (o.hpAdd) bits.push(`+${o.hpAdd} hp`);
  if (o.grip && o.grip !== 1) bits.push(`${o.grip > 1 ? '+' : '−'}${Math.round(Math.abs(o.grip - 1) * 100)}% grip`);
  if (o.downforce) bits.push(`+${o.downforce} downforce`);
  if (o.handling && !o.grip) bits.push(`${o.handling > 0 ? '+' : '−'}${Math.abs(o.handling)} handling`);
  if (o.comfort) bits.push(`${o.comfort > 0 ? '+' : '−'}${Math.abs(o.comfort)} comfort`);
  if (o.brake) bits.push(`−${Math.round((1 - o.brake) * 100)}% stopping`);
  if (o.accel && o.accel < 1) bits.push(`−${Math.round((1 - o.accel) * 100)}% 0–100`);
  if (o.kg) bits.push(`${o.kg > 0 ? '+' : '−'}${Math.abs(o.kg)} kg`);
  bits.push(isStock ? 'stock' : o.price ? formatMoney(o.price) : 'free');
  return bits.join(' · ');
}

function optionList(key) {
  if (key === 'drive') {
    return PARTS.drive.map(o => o.id === 'stock' ? { ...o, name: `Stock (${state.car.drive})` } : o)
      .filter(o => o.id === 'stock' || o.id !== state.car.drive);
  }
  if (key === 'drivingSide') {
    return PARTS.drivingSide.map(o => o.id === 'auto' ? { ...o, name: `Like the real car (${RHD_COUNTRIES.includes(state.car.country) ? 'right' : 'left'})` } : o);
  }
  return PARTS[key];
}

function kitsHTML() {
  const { car, cfg, defaults } = state;
  return '<div class="opts opts-kits">' + BODY_KITS.map(k => {
    const on = Object.entries(k.set).every(([key, v]) => cfg[key] === v || partConflict(key, v));
    const price = Object.entries(k.set).reduce((sum, [key, v]) => sum + (v === defaults[key] || partConflict(key, v) ? 0 : (findOpt(key, v) || {}).price || 0), 0);
    return `<button type="button" class="opt ${on ? 'on' : ''}" data-kit="${k.id}" aria-pressed="${on}">
        <span class="opt-name">${escapeHtml(k.name)}</span>
        <span class="opt-desc">${escapeHtml(k.desc)} · ${price ? formatMoney(price) : 'stock'}</span>
      </button>`;
  }).join('') + '</div>';
}

function optionsHTML(g, disabled) {
  const { cfg, defaults } = state;
  return `<div class="opts ${g.thumb ? 'opts-thumb' : ''}">` + optionList(g.key).map(o => {
    const on = o.id === cfg[g.key];
    const isStock = o.id === defaults[g.key];
    const no = on ? null : partConflict(g.key, o.id);
    let thumb = '';
    if (g.thumb === 'wheel') thumb = wheelIcon(o.id === 'same' ? cfg.wheelStyle : o.id, cfg.rimColor);
    else if (g.thumb === 'brake') thumb = brakeIcon({ ...cfg, [g.key]: o.id });
    else if (g.thumb === 'paint') thumb = `<i class="swatch" style="background:${paintCss(Viewer3D.paintHex() || paintColor(state.car, cfg), o.id)}"></i>`;
    else if (g.thumb === 'light') thumb = `<i class="dot" style="background:${o.color || cfg.headColor};color:${o.color || cfg.headColor}"></i>`;
    return `<button type="button" class="opt ${on ? 'on' : ''}" data-key="${g.key}" data-val="${o.id}" aria-pressed="${on}" ${disabled || no ? 'disabled' : ''}>
        ${thumb ? `<span class="opt-thumb">${thumb}</span>` : ''}
        <span class="opt-name">${escapeHtml(o.name)}</span>
        <span class="opt-desc${no ? ' opt-no' : ''}">${escapeHtml(no || describe(o, isStock))}</span>
      </button>`;
  }).join('') + '</div>';
}

function engineHTML() {
  const { car, cfg } = state;
  return '<div class="opts">' + ENGINES.map(e => {
    const on = e.id === cfg.engine;
    const name = e.id === 'stock' ? `Stock: ${car.engine}` : e.name;
    const hp = e.id === 'stock' ? car.hp : e.hp, tq = e.id === 'stock' ? car.tq : e.tq;
    const extra = e.id === 'stock' ? 'stock' : `${e.kg > 0 ? '+' : '−'}${Math.abs(e.kg)} kg · ${formatMoney(e.price)}`;
    return `<button type="button" class="opt ${on ? 'on' : ''}" data-key="engine" data-val="${e.id}" aria-pressed="${on}">
        <span class="opt-name">${escapeHtml(name)}</span>
        <span class="opt-desc">${hp} hp · ${tq} Nm · ${extra}</span>
      </button>`;
  }).join('') + '</div>';
}

function colorHTML(g) {
  const cur = String(state.cfg[g.key]).toLowerCase();
  const picker = g.key === 'paint' ? Viewer3D.paintHex() || paintColor(state.car, state.cfg)
    : FACTORY_COLOR_KEYS.includes(g.key) ? interiorColor(state.car, state.cfg, g.key) : cur;
  const factory = g.factory
    ? `<button type="button" class="sw sw-factory ${cur === 'factory' ? 'on' : ''}" data-key="${g.key}" data-val="factory" title="Factory color (the 3D model's own color)" aria-label="Factory color">F</button>`
    : '';
  return '<div class="swatches">' + factory + g.swatches.map(c =>
    `<button type="button" class="sw ${c.toLowerCase() === cur ? 'on' : ''}" style="background:${c}" data-key="${g.key}" data-val="${c}" aria-label="Color ${c}"></button>`
  ).join('') +
    `<label class="sw sw-pick" title="Pick any color"><input type="color" data-key="${g.key}" value="${picker}" aria-label="Custom color"></label></div>`;
}

function rangeHTML(g, disabled) {
  const v = state.cfg[g.key];
  return `<div class="range"><input type="range" data-key="${g.key}" min="${g.min}" max="${g.max}" step="${g.step}" value="${v}" aria-label="${g.label}" ${disabled ? 'disabled' : ''}><output>${g.format(v)}</output></div>`;
}

function baseHTML() {
  const c = state.car;
  const opt = (list, cur) => list.map(([v, l]) => `<option value="${v}" ${v === cur ? 'selected' : ''}>${l}</option>`).join('');
  return `${c.estimated ? '<p class="note">This car comes from a global database or a 3D model, so its specs are estimated from the body type. Change them below to match the real car.</p>' : '<p class="note">Change the factory specs if your car is a different trim or year.</p>'}
    <div class="base-grid">
      <label>Body style<select data-base="body">${opt(Object.entries(BODY_LABELS), c.body)}</select></label>
      <label>Year(s)<input class="text-in" type="text" data-base="years" maxlength="20" value="${escapeHtml(c.years)}"></label>
      <label>Power (hp)<input class="text-in" type="number" data-base="hp" min="10" max="5000" value="${c.hp}"></label>
      <label>Torque (Nm)<input class="text-in" type="number" data-base="tq" min="10" max="6000" value="${c.tq}"></label>
      <label>Weight (kg)<input class="text-in" type="number" data-base="kg" min="300" max="6000" value="${c.kg}"></label>
      <label>Drivetrain<select data-base="drive">${opt([['FWD', 'FWD'], ['RWD', 'RWD'], ['AWD', 'AWD / 4WD']], c.drive)}</select></label>
      <label class="wide">Engine<input class="text-in" type="text" data-base="engine" maxlength="60" value="${escapeHtml(c.engine)}" placeholder="e.g. 2.0L I4 Turbo, 5.0L V8, Electric"></label>
    </div>
    <a class="btn" href="index.html#search">Pick a different car</a>`;
}

/* ---------- changes ---------- */

function setValue(key, value) {
  touch(key, value);
  keepScroll(renderPanel);
  // the driving side moves the driver's-seat camera
  if (key === 'drivingSide' && Viewer3D.inCabin()) goInside();
}

function touch(key, value) {
  state.cfg[key] = value;
  state.dirty = true;
  if (LIGHT_KEYS.includes(key)) { state.lightsOn = true; updateTools(); }
  update();
  afterChange(key);
}

function keepScroll(fn) {
  const y = window.scrollY, py = $('panel').scrollTop;
  fn();
  window.scrollTo(0, y);
  $('panel').scrollTop = py;
}

function applyPreset(id) {
  const p = [...PRESETS, ...INTERIOR_PRESETS].find(x => x.id === id);
  if (!p) return;
  if (p.stock) for (const k of INTERIOR_KEYS) state.cfg[k] = state.defaults[k];
  else setParts(p.set);
  state.dirty = true;
  update();
  keepScroll(renderPanel);
  toast(`${p.name} ${INTERIOR_PRESETS.includes(p) ? 'interior' : 'preset'} applied`);
  if (state.mode === 'exterior') Viewer3D.view('front34');
}

// puts on a list of parts, leaving out what this car can't take
function setParts(set) {
  const no = [];
  for (const [key, v] of Object.entries(set)) {
    const why = partConflict(key, v);
    if (!why) state.cfg[key] = v;
    else { state.cfg[key] = state.defaults[key]; no.push(`${findOpt(key, v).name}: ${why.toLowerCase()}`); }
  }
  return no;
}

function applyKit(id) {
  const kit = BODY_KITS.find(k => k.id === id);
  if (!kit) return;
  const no = setParts(kit.set);
  state.dirty = true;
  update();
  keepScroll(renderPanel);
  toast(no.length ? `${kit.name} fitted without ${no.join(', ')}` : kit.id === 'factory' ? 'Back to the factory body' : `${kit.name} fitted`);
  if (state.follow) Viewer3D.view('front34');
}

function bindEvents() {
  $('tabs').addEventListener('click', e => {
    const b = e.target.closest('[data-tab]');
    if (!b) return;
    state.tab = b.dataset.tab;
    renderTabs();
    renderPanel();
  });

  for (const b of document.querySelectorAll('[data-mode]')) b.addEventListener('click', () => setMode(b.dataset.mode));

  const panel = $('panel');
  panel.addEventListener('click', e => {
    const opt = e.target.closest('button[data-key]');
    if (opt && !opt.disabled) {
      setValue(opt.dataset.key, opt.dataset.val);
      return;
    }
    const pre = e.target.closest('[data-preset]');
    if (pre) { applyPreset(pre.dataset.preset); return; }
    const kit = e.target.closest('[data-kit]');
    if (kit) applyKit(kit.dataset.kit);
  });

  panel.addEventListener('input', e => {
    const el = e.target;
    if (el.dataset.base) return;
    const key = el.dataset.key;
    if (!key) return;
    if (el.type === 'range') {
      el.nextElementSibling.textContent = ALL_GROUPS.find(x => x.key === key).format(Number(el.value));
      touch(key, Number(el.value));
    } else if (el.type === 'color') {
      touch(key, el.value);
    } else if (el.type === 'text') {
      touch(key, el.value.trim().toUpperCase().slice(0, Number(el.maxLength) || 10));
    }
  });

  panel.addEventListener('change', e => {
    const el = e.target;
    if (el.type === 'checkbox' && el.dataset.key) {
      setValue(el.dataset.key, el.checked);
    } else if (el.type === 'color') {
      keepScroll(renderPanel); // refresh swatch highlight + thumbnails
    } else if (el.dataset.base) {
      const f = el.dataset.base;
      const v = ['hp', 'tq', 'kg'].includes(f) ? Number(el.value) : el.value;
      const next = sanitizeCar({ ...state.car, [f]: v });
      state.car = next;
      state.defaults = defaultConfig(next);
      state.dirty = true;
      renderHeader();
      update();
      keepScroll(renderPanel);
      if (f === 'body' && state.model && state.model.generated) show3D();   // a built body follows the body style
    }
  });

  $('stageMsg').addEventListener('click', e => { if (e.target.closest('[data-retry]')) show3D(); });
  $('viewTools').addEventListener('click', e => {
    const b = e.target.closest('[data-view]');
    if (b) Viewer3D.view(b.dataset.view);
  });
  $('zoomTools').addEventListener('click', e => {
    const b = e.target.closest('[data-zoom]');
    if (b) Viewer3D.zoom(Number(b.dataset.zoom));
  });

  // looking around inside the cabin
  $('cabinTools').addEventListener('click', e => {
    const b = e.target.closest('[data-look]');
    if (b) {
      const [yaw, pitch, step] = b.dataset.look.split(',').map(Number);
      Viewer3D.cabinMove(yaw, pitch, step);
    }
  });
  $('seatBtn').addEventListener('click', () => {
    state.cabinView = state.cabinView === 'driver' ? 'back' : 'driver';
    goInside();
  });

  $('market').addEventListener('change', e => {
    if (e.target.id !== 'marketRegion') return;
    setRegion(e.target.value);
    renderMarket();
  });

  $('buildName').addEventListener('input', e => {
    state.name = e.target.value;
    state.dirty = true;
  });

  $('saveBtn').addEventListener('click', () => save(false));
  $('saveNewBtn').addEventListener('click', () => save(true));
  $('shareBtn').addEventListener('click', share);
  $('resetBtn').addEventListener('click', () => {
    if (!confirm(state.mode === 'interior' ? 'Reset the interior back to stock?' : 'Reset every part back to stock?')) return;
    if (state.mode === 'interior') for (const k of INTERIOR_KEYS) state.cfg[k] = state.defaults[k];
    else state.cfg = { ...state.defaults };
    state.dirty = true;
    update();
    renderPanel();
    if (state.mode === 'exterior') Viewer3D.view('front34');
  });

  $('recenterBtn').addEventListener('click', () => Viewer3D.recenter());

  $('followBtn').addEventListener('click', () => {
    state.follow = !state.follow;
    savePref('tunelab.follow', state.follow);
    updateTools();
  });

  $('lightsBtn').addEventListener('click', () => {
    state.lightsOn = !state.lightsOn;
    updateTools();
    update();
  });

  $('driveBtn').addEventListener('click', openDrive);

  $('spinBtn').addEventListener('click', e => {
    const on = e.currentTarget.getAttribute('aria-pressed') !== 'true';
    e.currentTarget.setAttribute('aria-pressed', on);
    Viewer3D.setSpin(on);
  });

  $('revBtn').addEventListener('click', rev);

  $('bgSel').addEventListener('change', e => {
    $('stage').dataset.bg = e.target.value;
    Viewer3D.setBackground(e.target.value);
    try { localStorage.setItem('tunelab.bg', e.target.value); } catch (err) { /* ignore */ }
  });
  try {
    const bg = localStorage.getItem('tunelab.bg');
    if ([...$('bgSel').options].some(o => o.value === bg)) { $('bgSel').value = bg; $('stage').dataset.bg = bg; Viewer3D.setBackground(bg); }
  } catch (err) { /* ignore */ }

  window.addEventListener('beforeunload', e => {
    if (state.dirty) { e.preventDefault(); e.returnValue = ''; }
  });
}

// drive this exact build: the same car model, parts, paint and cabin go to the drive mode
async function openDrive() {
  if (DriveMenu.active() || !Viewer3D.isReady()) return;
  $('spinBtn').setAttribute('aria-pressed', false);
  Viewer3D.setSpin(false);
  const shot = await Viewer3D.screenshot(384, 216, { view: 'front34' });
  DriveMenu.open({ car: state.car, cfg: { ...state.cfg }, shot, onClose: () => { if (state.mode === 'interior') goInside(); $('driveBtn').focus(); } });
}

function rev() {
  if (state.revving) return;
  const eng = engineInfo(state.car, state.cfg);
  const cfg = state.cfg;
  let ms = 2200;
  try {
    ms = DriveAudio.rev(state.car, cfg);
  } catch (err) { /* audio not available - still animate */ }
  state.revving = true;
  const stage = $('stage');
  stage.classList.add('revving');
  const loud = !eng.electric && (cfg.exhaust === 'straight' || cfg.exhaust === 'valved' || cfg.nitrous !== 'none' || cfg.ecu === 's3');
  if (loud) {
    setTimeout(() => stage.classList.add('pops'), 950);
    setTimeout(() => stage.classList.remove('pops'), 1800);
  }
  setTimeout(() => {
    stage.classList.remove('revving');
    state.revving = false;
  }, ms);
}

async function save(asNew) {
  if (!state.buildId || asNew) state.buildId = Garage.newId();
  const name = state.name.trim() || `My ${state.car.make} ${state.car.model}`;
  const btn = $('saveBtn');
  btn.disabled = true;
  // a picture of the real 3D model (or its cabin), exactly as it looks now
  let shot = null;
  if (Viewer3D.isReady()) shot = await Viewer3D.screenshot(640, 360, { view: 'front34' });
  const build = { id: state.buildId, rev: BUILD_REV, name, car: state.car, config: state.cfg };
  const shotKey = state.mode === 'interior' ? 'interiorShot' : 'shot';
  build[shotKey] = shot;            // the other picture stays as it was
  let ok = Garage.upsert(build);
  if (!ok && shot) {
    build[shotKey] = null;
    ok = Garage.upsert(build);
    if (ok) toast('Saved, but without a picture: browser storage is full');
  } else if (ok) {
    toast(asNew ? 'Saved as a new build' : 'Saved to your garage');
  }
  btn.disabled = false;
  if (!ok) {
    toast('Could not save: browser storage is full or blocked');
    return;
  }
  state.dirty = false;
  history.replaceState(null, '', `builder.html?build=${state.buildId}${state.mode === 'interior' ? '&mode=interior' : ''}`);
  renderHeader();
  keepScroll(renderPanel);
}

async function share() {
  const payload = encodePayload({ rev: BUILD_REV, name: state.name, car: state.car, config: state.cfg });
  const url = location.href.split(/[?#]/)[0] + (state.mode === 'interior' ? '?mode=interior' : '') + '#share=' + payload;
  try {
    await navigator.clipboard.writeText(url);
    toast('Share link copied to clipboard');
  } catch (e) {
    prompt('Copy this link to share your build:', url);
  }
}

/* ---------- real-world photo under the stats ---------- */

async function loadReference() {
  let p = null;
  try { p = await findPhoto(state.car); } catch (e) { /* offline */ }
  if (!p) return;
  const fig = $('ref');
  fig.innerHTML = `<img src="${escapeHtml(p.src)}" alt="${escapeHtml(p.title)}" loading="lazy">
    <figcaption>Real-world photo · ${p.page ? `<a href="${escapeHtml(p.page)}" target="_blank" rel="noopener">${escapeHtml(p.title)} on Wikipedia</a>` : 'Wikipedia'}</figcaption>`;
  fig.hidden = false;
}

init();
