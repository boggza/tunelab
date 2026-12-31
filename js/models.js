/* ============================================================
   PICTURES FOR CAR CARDS
   Cars with a 3D model show a picture of that model
   (assets/cars/, rendered with the builder's own viewer). Other
   cars show a Wikipedia photo; those lookups are cached in this
   browser for a week.
   ============================================================ */

const SKETCHFAB_SEARCH = 'https://api.sketchfab.com/v3/search?type=models&categories=cars-vehicles&count=24&q=';
const WIKI_SEARCH = 'https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*&generator=search&gsrlimit=1' +
  '&prop=pageimages|info&inprop=url&piprop=thumbnail&pithumbsize=960&gsrsearch=';
const VISUAL_KEY = 'tunelab.visuals.v1';
const VISUAL_TTL = 7 * 864e5;

// names that usually mean "part of a car" or "not a real-looking car"
const NOT_A_WHOLE_CAR = /\b(engine|motor|interior|cockpit|dashboard|steering|seats?|wheels?|rims?|tires?|tyres?|brakes?|calipers?|exhaust|chassis|frame|skeleton|toy|lego|minecraft|roblox|fortnite|gta|honkai|genshin|anime|low[\s-]?poly|voxel|cartoon|chibi|stylized|cyberpunk|steampunk|sci-?fi|fantasy|wreck(ed)?|destroyed|crash(ed)?|rusty|abandoned|logo|emblem|badge|key(chain)?|diorama|scene|parking|blueprint|wip|sketch|papercraft|sculpture|statue|figurine|miniature|text|lettering|font|poster|icon)\b/;

const CAR_ICON = '<svg class="visual-icon" viewBox="0 0 64 32" aria-hidden="true"><path d="M5 23c0-4 2.5-6.5 7-7.5l8-6.5c2-1.5 4.5-2 7.5-2h9c3 0 5.2.8 7.3 2.6l6.2 5.6c5 .6 8 3.2 8 7.3V24H5z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="18" cy="24" r="4.5" fill="currentColor"/><circle cx="47" cy="24" r="4.5" fill="currentColor"/></svg>';

const flatText = s => plain(s).replace(/[^a-z0-9]/g, '');
const safeUrl = u => (typeof u === 'string' && /^https:\/\/[^\s"'<>]+$/.test(u) ? u.slice(0, 400) : '');

/* ---------- search results from Sketchfab (cars only found there) ---------- */

function pickThumb(images, minWidth) {
  const list = (images || []).filter(i => i && safeUrl(i.url)).sort((a, b) => a.width - b.width);
  return safeUrl((list.find(i => i.width >= minWidth) || list[list.length - 1] || {}).url);
}

function slimModel(m) {
  const user = m.user || {};
  return {
    uid: m.uid,
    name: String(m.name || '').slice(0, 120),
    author: String(user.displayName || user.username || '').slice(0, 60),
    authorUrl: safeUrl(user.profileUrl) || (user.username ? `https://sketchfab.com/${encodeURIComponent(user.username)}` : ''),
    viewerUrl: safeUrl(m.viewerUrl) || `https://sketchfab.com/3d-models/${m.uid}`,
    thumb: pickThumb(m.thumbnails && m.thumbnails.images, 600),
    thumbLarge: pickThumb(m.thumbnails && m.thumbnails.images, 1200),
    license: m.license && m.license.label ? String(m.license.label).slice(0, 60) : ''
  };
}

async function searchSketchfab(q) {
  const res = await fetch(SKETCHFAB_SEARCH + encodeURIComponent(q));
  if (!res.ok) throw new Error('sketchfab ' + res.status);
  return (await res.json()).results || [];
}

async function findPhoto(car) {
  const q = `${car.make} ${car.model.replace(/[()]/g, ' ')}`.replace(/\s+/g, ' ').trim();
  const res = await fetch(WIKI_SEARCH + encodeURIComponent(q));
  const data = await res.json();
  const page = Object.values((data.query && data.query.pages) || {})[0];
  if (!page || !page.thumbnail || !safeUrl(page.thumbnail.source)) return null;
  return { src: safeUrl(page.thumbnail.source), title: String(page.title || '').slice(0, 120), page: safeUrl(page.fullurl) };
}

/* ---------- cache + request queue ---------- */

let _visuals = null;
function visualCache() {
  if (!_visuals) {
    try { _visuals = JSON.parse(localStorage.getItem(VISUAL_KEY)) || {}; } catch (e) { _visuals = {}; }
  }
  return _visuals;
}

function rememberVisual(key, value) {
  const all = visualCache();
  all[key] = value;
  const keys = Object.keys(all);
  if (keys.length > 200) keys.sort((a, b) => all[a].t - all[b].t).slice(0, keys.length - 200).forEach(k => delete all[k]);
  try { localStorage.setItem(VISUAL_KEY, JSON.stringify(all)); } catch (e) { /* storage full: keep it in memory only */ }
}

const _queue = [];
let _running = 0;
function enqueue(task) {
  return new Promise((resolve, reject) => {
    _queue.push({ task, resolve, reject });
    pumpQueue();
  });
}
function pumpQueue() {
  while (_running < 3 && _queue.length) {
    const job = _queue.shift();
    _running++;
    job.task().then(job.resolve, job.reject).finally(() => { _running--; pumpQueue(); });
  }
}

const _inflight = new Map();

// work() resolves to { value, ok }; failed lookups (offline etc.) are not remembered
function cachedLookup(key, work) {
  const hit = visualCache()[key];
  if (hit && Date.now() - hit.t < VISUAL_TTL) return Promise.resolve(hit);
  if (_inflight.has(key)) return _inflight.get(key);
  const p = enqueue(async () => {
    const { value, ok } = await work();
    const v = { t: Date.now(), ...value };
    if (ok) rememberVisual(key, v);
    return v;
  }).finally(() => _inflight.delete(key));
  _inflight.set(key, p);
  return p;
}

const carKey = car => car.id || slugify(car.make + ' ' + car.model);

/* Resolves to { photo: {...} | null } */
function getPhoto(car) {
  return cachedLookup(`photo|${carKey(car)}`, async () => {
    try { return { value: { photo: await findPhoto(car) }, ok: true }; } catch (e) { return { value: { photo: null }, ok: false }; }
  });
}

/* ---------- picture slots for cards ---------- */

let _slotSeq = 0;
const _slotCars = new Map();
let _slotObserver = null;

function visualSlot(car, opts = {}) {
  const id = 's' + (++_slotSeq);
  _slotCars.set(id, car);
  return `<div class="visual${opts.large ? ' visual-large' : ''}" data-vslot="${id}"${opts.large ? ' data-large="1"' : ''}>${CAR_ICON}</div>`;
}

function visualImage(src, alt, badge) {
  return `<div class="visual" data-state="done"><img src="${escapeHtml(src)}" alt="${escapeHtml(alt)}" loading="lazy" decoding="async">${badge ? `<span class="visual-badge">${badge}</span>` : ''}</div>`;
}

function hydrateVisuals(root) {
  const slots = [...root.querySelectorAll('[data-vslot]:not([data-state])')];
  if (!('IntersectionObserver' in window)) { slots.forEach(fillSlot); return; }
  if (!_slotObserver) {
    _slotObserver = new IntersectionObserver(entries => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        _slotObserver.unobserve(e.target);
        fillSlot(e.target);
      }
    }, { rootMargin: '300px' });
  }
  for (const el of slots) {
    el.dataset.state = 'waiting';
    _slotObserver.observe(el);
  }
}

function fillSlot(el) {
  const car = _slotCars.get(el.dataset.vslot);
  if (!car) return;
  el.dataset.state = 'loading';
  const twin = Vehicles3D.twin(car);
  const entry = twin && Vehicles3D.find(car);
  const found = twin ? Promise.resolve({ src: `assets/cars/${twin.id}.webp`, badge: !entry ? 'Approximate 3D' : entry.note ? 'Closest 3D' : '3D model', entry })
    : getPhoto(car).then(v => ({ src: v.photo ? v.photo.src : '', badge: 'Photo' }));
  found.then(v => {
    el.dispatchEvent(new CustomEvent('visual', { detail: v }));
    if (!v.src) { el.dataset.state = 'empty'; return; }
    const img = new Image();
    img.alt = `${car.make} ${car.model}`;
    img.decoding = 'async';
    img.onload = () => { el.dataset.state = 'done'; };
    img.onerror = () => { el.dataset.state = 'empty'; img.remove(); };
    img.src = v.src;
    el.appendChild(img);
    el.insertAdjacentHTML('beforeend', `<span class="visual-badge">${v.badge}</span>`);
  }, () => { el.dataset.state = 'empty'; });
}
