/* ============================================================
   SEARCH
   1) the detailed car database (cars.js) - instant
   2) the global NHTSA vPIC database - thousands of makes & models
      https://vpic.nhtsa.dot.gov/api/
   3) any car somebody uploaded to Sketchfab - rare, import-only
      and old cars that the other two don't know
   ============================================================ */

const NHTSA = 'https://vpic.nhtsa.dot.gov/api/vehicles';

const MAKE_ALIASES = {
  vw: 'volkswagen', chevy: 'chevrolet', merc: 'mercedes-benz', mercedes: 'mercedes-benz', benz: 'mercedes-benz',
  mb: 'mercedes-benz', lambo: 'lamborghini', alfa: 'alfa romeo', beemer: 'bmw', bimmer: 'bmw', caddy: 'cadillac',
  rolls: 'rolls-royce', aston: 'aston martin', landrover: 'land rover', skoda: 'škoda', citroen: 'citroën'
};

function normalizeQuery(q) {
  const parts = String(q).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim().split(/\s+/).filter(Boolean);
  if (parts.length && MAKE_ALIASES[parts[0]]) parts[0] = MAKE_ALIASES[parts[0]];
  return parts.join(' ').normalize('NFD').replace(/[̀-ͯ]/g, '');
}

// "gtr" should find "GT-R", "mx5" should find "MX-5"
function matchesAll(hay, tokens) {
  const compact = hay.replace(/[^a-z0-9]/g, '');
  return tokens.every(t => hay.includes(t) || compact.includes(t.replace(/[^a-z0-9]/g, '')));
}

function searchLocal(q) {
  const tokens = normalizeQuery(q).split(' ').filter(Boolean);
  if (!tokens.length) return [];
  return CARS.filter(car =>
    matchesAll(plain(`${car.make} ${car.model} ${car.years} ${car.country} ${car.body} ${BODY_LABELS[car.body]} ${car.engine} ${car.drive}`), tokens));
}

/* ---------- global database ---------- */

let _makes = null;
const _modelCache = new Map();

function prettyMake(name) {
  const local = CARS.find(c => plain(c.make) === plain(name));
  if (local) return local.make;
  return name.toLowerCase().split(' ').map(w =>
    w.length <= 3 ? w.toUpperCase() : w.replace(/(^|-)([a-z])/g, (m, p, ch) => p + ch.toUpperCase())
  ).join(' ');
}

async function getGlobalMakes() {
  if (_makes) return _makes;
  try {
    const cached = JSON.parse(localStorage.getItem('tunelab.makes.v1'));
    if (cached && Date.now() - cached.t < 7 * 864e5 && cached.list.length) return (_makes = cached.list);
  } catch (e) { /* no cache */ }

  const types = ['car', 'mpv'];
  const results = await Promise.allSettled(types.map(t =>
    fetch(`${NHTSA}/GetMakesForVehicleType/${t}?format=json`).then(r => r.json())));
  const names = new Map();
  for (const r of results) {
    if (r.status !== 'fulfilled') continue;
    for (const m of r.value.Results || []) {
      const name = String(m.MakeName || '').trim();
      if (name) names.set(name.toLowerCase(), name);
    }
  }
  // make sure every brand from the detailed list is searchable too
  for (const c of CARS) if (!names.has(plain(c.make))) names.set(plain(c.make), c.make);
  if (names.size <= new Set(CARS.map(c => c.make)).size) throw new Error('offline');

  _makes = [...names.values()].map(n => ({ name: n, label: prettyMake(n) }));
  try { localStorage.setItem('tunelab.makes.v1', JSON.stringify({ t: Date.now(), list: _makes })); } catch (e) { /* full */ }
  return _makes;
}

async function getModels(make, year) {
  const key = make + '|' + (year || '');
  if (_modelCache.has(key)) return _modelCache.get(key);
  const types = ['car', 'mpv', 'truck'];
  const results = await Promise.allSettled(types.map(t =>
    fetch(`${NHTSA}/GetModelsForMakeYear/make/${encodeURIComponent(make)}/${year ? 'modelyear/' + year + '/' : ''}vehicletype/${t}?format=json`)
      .then(r => r.json()).then(j => ({ type: t, list: j.Results || [] }))));
  const seen = new Map();
  for (const r of results) {
    if (r.status !== 'fulfilled') continue;
    for (const m of r.value.list) {
      const model = String(m.Model_Name || '').trim();
      const k = model.toLowerCase();
      if (model && !seen.has(k)) seen.set(k, { model, type: r.value.type });
    }
  }
  const models = [...seen.values()].sort((a, b) => a.model.localeCompare(b.model, undefined, { numeric: true }));
  _modelCache.set(key, models);
  return models;
}

/* Returns { make, year, models: [car objects], brands: [labels] } */
async function searchGlobal(q) {
  const norm = normalizeQuery(q);
  const yearMatch = norm.match(/\b(19[2-9]\d|20[0-4]\d)\b/);
  const year = yearMatch ? yearMatch[1] : null;
  const text = norm.replace(/\b(19[2-9]\d|20[0-4]\d)\b/, ' ').replace(/\s+/g, ' ').trim();
  if (!text) return { models: [], brands: [] };

  const makes = await getGlobalMakes();
  let best = null;
  for (const m of makes) {
    const ml = plain(m.name);
    if ((text === ml || text.startsWith(ml + ' ')) && (!best || ml.length > plain(best.name).length)) best = m;
  }

  if (!best) {
    const starts = makes.filter(m => plain(m.name).startsWith(text));
    const contains = makes.filter(m => !plain(m.name).startsWith(text) && plain(m.name).includes(text));
    return { models: [], brands: [...starts, ...contains].slice(0, 18).map(m => m.label) };
  }

  const rest = text.slice(plain(best.name).length).trim();
  const tokens = rest.split(' ').filter(Boolean);
  const models = (await getModels(best.name, year))
    .filter(m => matchesAll(plain(m.model), tokens))
    .map(m => estimateCar(best.label, m.model, m.type, year));
  return { make: best.label, year, models, brands: [] };
}

/* ---------- cars found through their 3D models ---------- */

// brands that 3D model names start with, beyond the ones in cars.js
const EXTRA_MAKES = ['Abarth', 'AMC', 'Apollo', 'Austin', 'BAC', 'Bizzarrini', 'Chery', 'DS', 'DeSoto', 'Eunos', 'Fisker',
  'Geely', 'Ginetta', 'Gumpert', 'Jensen', 'Karma', 'Lynk & Co', 'Maybach', 'Mercury', 'MG', 'Mitsuoka', 'Morgan', 'Morris',
  'Mosler', 'Packard', 'Radical', 'Rover', 'Saleen', 'Scion', 'Smart', 'Spyker', 'SsangYong', 'Studebaker', 'Triumph',
  'W Motors', 'Wiesmann', 'XPeng', 'ZAZ', 'Zenvo', 'Yugo'];
const NAME_ALIASES = {
  vw: 'Volkswagen', chevy: 'Chevrolet', mercedes: 'Mercedes-Benz', benz: 'Mercedes-Benz', merc: 'Mercedes-Benz',
  mb: 'Mercedes-Benz', lambo: 'Lamborghini', alfa: 'Alfa Romeo', skoda: 'Škoda', citroen: 'Citroën', seat: 'SEAT'
};
// words in model names that are about the file, not the car
const NAME_JUNK = /\b(free|freebie|low[\s-]?poly|high[\s-]?poly|game[\s-]?ready|rigged|animated|pbr|fbx|obj|blend(er)?|3d\s*model|download(able)?|sketchfab|realistic|detailed|wip\d*)\b/gi;

let _knownMakes = null, _modelWordMake = null;
function knownMakes() {
  if (!_knownMakes) {
    const all = new Map();
    for (const name of [...CARS.map(c => c.make), ...EXTRA_MAKES, ...(_makes || []).map(m => m.label)]) all.set(plain(name), name);
    _knownMakes = [...all.values()].sort((a, b) => b.length - a.length);   // longest first: "Alfa Romeo" before "Alfa"
    // the first word of a model name can give away the brand ("Supra MK4" -> Toyota)
    const owners = new Map();
    for (const c of CARS) {
      const w = plain(c.model).split(/[\s(]/)[0];
      if (w.length < 3 || /^\d+$/.test(w)) continue;
      owners.set(w, owners.has(w) && owners.get(w) !== c.make ? null : c.make);
    }
    _modelWordMake = owners;
  }
  return _knownMakes;
}

// "1999 Nissan Skyline GT-R (R34) R3" -> a car with make, model, year and that exact 3D model
function carFromModel(m) {
  const name = String(m.name || '').replace(/[_|•·]+/g, ' ');
  const year = (name.match(/\b(19[2-9]\d|20[0-4]\d)\b/) || [])[1] || '';
  const rest = name.replace(/\b(19[2-9]\d|20[0-4]\d)\b/g, ' ').replace(NAME_JUNK, ' ').replace(/\s+/g, ' ').replace(/^[\s\-–:]+/, '').trim();
  const low = plain(rest);
  let make = knownMakes().find(mk => low === plain(mk) || low.startsWith(plain(mk) + ' '));
  let model = make ? rest.slice(make.length) : '';
  if (!make) {
    const first = low.split(' ')[0];
    if (NAME_ALIASES[first]) { make = NAME_ALIASES[first]; model = rest.slice(first.length); }
    else if (_modelWordMake.get(first)) { make = _modelWordMake.get(first); model = rest; }
  }
  model = model.replace(/^[\s\-–:]+|[\s\-–:|,.]+$/g, '').trim().slice(0, 60);
  if (!make || !model) return null;
  const car = estimateCar(make, model, 'car', year);
  car.id = 'sf-' + m.uid;
  car.model3d = slimModel(m);
  return car.model3d.thumb ? car : null;
}

/* Cars whose 3D model matches the search. skip = Set of flatText(make + model) already shown */
async function searchModelCars(q, skip) {
  const norm = normalizeQuery(q);
  const tokens = norm.split(' ').filter(Boolean);
  if (norm.replace(/[^a-z0-9]/g, '').length < 2) return [];
  const found = [], seen = new Set();
  // popular uploads first: they are usually the complete, good-looking ones
  const list = (await searchSketchfab(norm)).sort((a, b) => (b.likeCount || 0) - (a.likeCount || 0));
  for (const m of list) {
    if (!/^[a-f0-9]{32}$/.test(m.uid) || m.isAgeRestricted || NOT_A_WHOLE_CAR.test(plain(m.name || '')) || (m.faceCount && m.faceCount < 8000)) continue;
    if (!matchesAll(plain(`${m.name} ${(m.tags || []).map(t => t.name).join(' ')}`), tokens)) continue;
    const car = carFromModel(m);
    if (!car) continue;
    const key = flatText(car.make + car.model);
    if (seen.has(key) || skip.has(key)) continue;
    seen.add(key);
    found.push(car);
  }
  return found.slice(0, 12);
}
