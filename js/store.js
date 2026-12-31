/* ============================================================
   GARAGE STORAGE + SHARING HELPERS
   Builds are saved in this browser (localStorage).
   Share links carry the whole build inside the URL.
   ============================================================ */

const Garage = {
  KEY: 'tunelab.garage.v1',

  all() {
    try {
      const list = JSON.parse(localStorage.getItem(this.KEY));
      return Array.isArray(list) ? list : [];
    } catch (e) {
      return [];
    }
  },

  saveAll(list) {
    const data = JSON.stringify(list);
    try {
      localStorage.setItem(this.KEY, data);
      return true;
    } catch (e) {
      // storage full: the picture lookup cache can be rebuilt, so drop it and try again
      try {
        localStorage.removeItem('tunelab.visuals.v1');
        localStorage.setItem(this.KEY, data);
        return true;
      } catch (e2) {
        return false;
      }
    }
  },

  get(id) {
    return this.all().find(b => b.id === id) || null;
  },

  upsert(build) {
    const list = this.all();
    const i = list.findIndex(b => b.id === build.id);
    build.updatedAt = Date.now();
    if (i >= 0) list[i] = { ...list[i], ...build };
    else list.unshift({ ...build, createdAt: build.updatedAt });
    return this.saveAll(list);
  },

  remove(id) {
    return this.saveAll(this.all().filter(b => b.id !== id));
  },

  newId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }
};

function isValidBuild(b) {
  return !!(b && typeof b === 'object' && b.car && typeof b.car.make === 'string' && typeof b.car.model === 'string' &&
    BODY_LABELS[b.car.body] && b.config && typeof b.config === 'object');
}

/* Builds can arrive from share links and imported files, so every value is checked
   before it goes anywhere near the SVG. */
const HEX = /^#[0-9a-f]{6}$/i;

function sanitizeCar(c) {
  const num = (v, min, max, d) => { const n = Number(v); return isFinite(n) ? Math.max(min, Math.min(max, Math.round(n))) : d; };
  const str = (v, n) => String(v ?? '').slice(0, n);
  return {
    id: str(c.id || slugify(c.make + ' ' + c.model), 120),
    make: str(c.make, 60) || 'Unknown',
    model: str(c.model, 80) || 'Car',
    years: str(c.years, 20),
    body: BODY_LABELS[c.body] ? c.body : 'sedan',
    hp: num(c.hp, 10, 5000, 150),
    tq: num(c.tq, 10, 6000, 200),
    kg: num(c.kg, 300, 6000, 1400),
    drive: ['FWD', 'RWD', 'AWD'].includes(c.drive) ? c.drive : 'RWD',
    engine: str(c.engine, 60) || '2.0L I4',
    country: str(c.country, 40),
    estimated: !!c.estimated,
    custom: !!c.custom
  };
}

function sanitizeConfig(cfg, defaults) {
  const out = { ...defaults };
  for (const key of Object.keys(defaults)) {
    if (!(key in cfg)) continue;
    const v = cfg[key], d = defaults[key];
    if (FACTORY_COLOR_KEYS.includes(key)) out[key] = v === 'factory' || HEX.test(v) ? v : d;
    else if (typeof d === 'boolean') out[key] = !!v;
    else if (typeof d === 'number') out[key] = isFinite(Number(v)) ? Number(v) : d;
    else if (HEX.test(d)) out[key] = HEX.test(v) ? v : d;
    else if (key === 'engine') out[key] = ENGINES.some(e => e.id === v) ? v : d;
    else if (key === 'drive') out[key] = ['stock', 'FWD', 'RWD', 'AWD'].includes(v) ? v : d;
    else if (PARTS[key]) out[key] = PARTS[key].some(o => o.id === v) ? v : d;
    else out[key] = String(v ?? '').slice(0, 10);
  }
  out.rimSize = Math.max(15, Math.min(24, Math.round(out.rimSize)));
  out.rideHeight = Math.max(-80, Math.min(100, out.rideHeight));
  out.tint = Math.max(0, Math.min(95, out.tint));
  return out;
}

// builds saved before the interior designer had one "interior" option
function migrateConfig(c) {
  if (!c || typeof c !== 'object' || !c.interior || c.seatType) return c || {};
  const old = {
    seats: { seatType: 'bucket' },
    stripped: { weight: 'stripped' },
    cage: { cage: 'full' },
    race: { seatType: 'bucket', cage: 'full', weight: 'stripped' }
  };
  return { ...c, ...(old[c.interior] || {}) };
}

// a screenshot of the 3D model, taken when the build was saved
function sanitizeShot(s) {
  return typeof s === 'string' && s.length < 400000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(s) ? s : null;
}

// before the 3D engine every car had a default rim style; now that default means the car's own wheels
const BUILD_REV = 2;
function migrateWheels(b, cfg, car) {
  if (b.rev >= 2) return cfg;
  const y = carStartYear(car);
  return cfg.wheelStyle === (y < 1975 ? 'steel' : y < 1995 ? 'multi' : '5spoke') ? { ...cfg, wheelStyle: 'stock' } : cfg;
}

function loadBuild(b) {
  const car = sanitizeCar(b.car);
  return {
    ...b, car,
    config: sanitizeConfig(migrateWheels(b, migrateConfig(b.config), car), defaultConfig(car)),
    shot: sanitizeShot(b.shot),
    interiorShot: sanitizeShot(b.interiorShot)
  };
}

/* URL-safe base64 for unicode JSON */
function encodePayload(obj) {
  const bytes = new TextEncoder().encode(JSON.stringify(obj));
  let bin = '';
  bytes.forEach(b => { bin += String.fromCharCode(b); });
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decodePayload(str) {
  try {
    const b64 = str.replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(b64 + '==='.slice((b64.length + 3) % 4));
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0))));
  } catch (e) {
    return null;
  }
}

function carLink(car) {
  return getCar(car.id) && !car.estimated && !car.custom
    ? `builder.html?car=${encodeURIComponent(car.id)}`
    : `builder.html#car=${encodePayload(car)}`;
}

function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

let _toastTimer;
function toast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(_toastTimer);
  _toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}
