/* ============================================================
   HOME PAGE: search + garage gallery
   ============================================================ */

const $ = id => document.getElementById(id);

const POPULAR_BRANDS = ['Toyota', 'Nissan', 'Honda', 'Mazda', 'Subaru', 'Mitsubishi', 'BMW', 'Mercedes-Benz', 'Audi',
  'Porsche', 'Volkswagen', 'Ferrari', 'Lamborghini', 'McLaren', 'Ford', 'Chevrolet', 'Dodge', 'Tesla'];

let searchToken = 0;
let searchTimer = null;
let showAllGlobal = false;
let region = getRegion();
let lastResults = null;      // what the results area shows, so it can be redrawn for another country

/* ---------- hero ---------- */

function renderHero() {
  const car = getCar(FEATURED_IDS[Math.floor(Math.random() * FEATURED_IDS.length)]);
  if (!car) return;
  const hero = $('heroCar');
  const title = escapeHtml(`${car.make} ${car.model}`);
  hero.href = carLink(car);
  hero.innerHTML = visualSlot(car, { large: true }) + `<p class="hero-caption">${title}</p>`;
  hero.querySelector('[data-vslot]').addEventListener('visual', e => {
    const { entry, badge } = e.detail;
    const credit = entry ? `3D model by ${escapeHtml(entry.author)}` : badge === 'Photo' ? 'Photo from Wikipedia' : '3D model by TuneLab';
    hero.querySelector('.hero-caption').innerHTML = `${title}${credit ? ' · ' + credit : ''} · <b>Tune it →</b>`;
  });
  hydrateVisuals(hero);
}

/* ---------- brands and country ---------- */

function renderBrands(expanded) {
  const all = [...new Set(CARS.map(c => c.make))].sort((a, b) => a.localeCompare(b));
  const list = expanded ? all : POPULAR_BRANDS;
  $('brands').innerHTML = list.map(b => `<button type="button" class="chip" data-brand="${escapeHtml(b)}">${escapeHtml(b)}</button>`).join('') +
    `<button type="button" class="chip chip-more" data-more="${expanded ? 'less' : 'more'}">${expanded ? 'Fewer brands' : `All ${all.length} brands`}</button>`;
}

function renderRegion() {
  $('regionSel').innerHTML = regionOptions(region);
}

/* ---------- cards ---------- */

function carCard(car) {
  const meta = [car.years, BODY_LABELS[car.body], (car.estimated ? '~' : '') + car.hp + ' hp'].filter(Boolean).join(' · ');
  const buy = marketLinks(car, region)[0];
  // cars only found on Sketchfab already come with a picture
  const media = car.model3d ? visualImage(car.model3d.thumb, `${car.make} ${car.model}`, '') : visualSlot(car);
  return `<article class="car-card">
      <a class="car-card-link" href="${carLink(car)}">
        <div class="car-card-media">${media}</div>
        <div class="car-card-body">
          <span class="car-make">${escapeHtml(car.make)}${car.country ? ' · ' + escapeHtml(car.country) : ''}</span>
          <h3>${escapeHtml(car.model)}</h3>
          <p>${escapeHtml(meta)}</p>
        </div>
      </a>
      <a class="car-card-buy" href="${escapeHtml(buy.url)}" target="_blank" rel="noopener noreferrer">For sale on ${escapeHtml(buy.name)} ↗</a>
    </article>`;
}

const customCta = `<div class="custom-cta">
    <div><h3>Can't find your car?</h3><p class="muted">Add any car on the planet by hand and tune it like the rest.</p></div>
    <button class="btn primary" type="button" data-custom>Create a custom car</button>
  </div>`;

function renderFeatured() {
  lastResults = null;
  const tuning = FEATURED_IDS.map(getCar).filter(Boolean);
  const dream = DREAM_IDS.map(getCar).filter(Boolean);
  $('results').innerHTML = `<div class="results-head"><h2>Popular for tuning</h2><p class="muted">Or search above. ${CARS.length} cars with detailed specs, thousands more from the global database, plus any car with a 3D model.</p></div>
    <div class="card-grid">${tuning.map(carCard).join('')}</div>
    <h3 class="sub">Dream cars</h3>
    <div class="card-grid">${dream.map(carCard).join('')}</div>${customCta}`;
  hydrateVisuals($('results'));
}

function renderResults(q, local, global, models, status) {
  lastResults = { q, local, global, models, status };
  let html = `<div class="results-head"><h2>Results for “${escapeHtml(q)}”</h2></div>`;

  if (local.length) {
    html += `<h3 class="sub">Detailed specs <span class="count">${local.length}</span></h3><div class="card-grid">${local.slice(0, 48).map(carCard).join('')}</div>`;
  }

  if (status === 'loading') {
    html += `<div class="loading"><span class="spinner" aria-hidden="true"></span>Searching the global car database and 3D models…</div>`;
  } else if (status === 'error') {
    html += `<p class="note">The online databases could not be reached (are you offline?). Showing cars from the built-in list only.</p>`;
  } else {
    if (global && global.brands.length) {
      html += `<h3 class="sub">Brands matching “${escapeHtml(q)}”</h3><div class="brand-row">${global.brands.map(b => `<button type="button" class="chip" data-brand="${escapeHtml(b)}">${escapeHtml(b)}</button>`).join('')}</div>`;
    }
    if (global && global.models.length) {
      const shown = showAllGlobal ? global.models.slice(0, 300) : global.models.slice(0, 24);
      html += `<h3 class="sub">Global database <span class="count">${global.models.length}</span><span class="muted small">${escapeHtml(global.make)}${global.year ? ' · ' + global.year : ''} · specs estimated, editable in the builder</span></h3>
        <div class="card-grid">${shown.map(carCard).join('')}</div>`;
      if (global.models.length > shown.length) {
        html += `<button class="btn more-btn" type="button" data-show-all>Show all ${Math.min(300, global.models.length)} models</button>`;
      }
    } else if (global && global.make) {
      html += `<p class="note">No ${escapeHtml(global.make)} models matched in the global database. Try only the brand name, or add a year (e.g. “${escapeHtml(global.make)} 2015”).</p>`;
    }
    if (models && models.length) {
      html += `<h3 class="sub">More cars <span class="count">${models.length}</span><span class="muted small">pictures from Sketchfab · specs estimated · approximate 3D body in the builder</span></h3>
        <div class="card-grid">${models.map(carCard).join('')}</div>`;
    }
  }

  const anything = local.length || (global && (global.models.length || global.brands.length)) || (models && models.length);
  if (!anything && status !== 'loading') {
    html += `<p class="note">Nothing found for “${escapeHtml(q)}”. Try a brand name like “Toyota”, or create it as a custom car.</p>`;
  }
  $('results').innerHTML = html + customCta;
  hydrateVisuals($('results'));
}

async function runSearch(q) {
  q = q.trim();
  const token = ++searchToken;
  showAllGlobal = false;
  if (!q) { renderFeatured(); return; }
  const local = searchLocal(q);
  renderResults(q, local, null, null, 'loading');
  const skip = new Set(local.map(c => flatText(c.make + c.model.replace(/\([^)]*\)/g, ''))));
  const [g, m] = await Promise.allSettled([searchGlobal(q), searchModelCars(q, skip)]);
  if (token !== searchToken) return;
  if (g.status === 'rejected' && m.status === 'rejected') {
    renderResults(q, local, null, null, 'error');
    return;
  }
  renderResults(q, local, g.status === 'fulfilled' ? g.value : null, m.status === 'fulfilled' ? m.value : [], 'done');
}

function redrawCards() {
  if (lastResults) {
    const r = lastResults;
    renderResults(r.q, r.local, r.global, r.models, r.status);
  } else if (!$('q').value.trim()) {
    renderFeatured();
  }
  renderGallery();
}

/* ---------- garage gallery ---------- */

function buildCard(b) {
  const { car, config, shot, interiorShot } = loadBuild(b);
  const st = computeStats(car, config);
  const link = `builder.html?build=${encodeURIComponent(b.id)}`;
  const buy = marketLinks(car, region)[0];
  // the screenshot taken when the build was saved, else the car's picture
  const media = shot ? visualImage(shot, b.name, '') : visualSlot(car);
  return `<article class="build-card" data-id="${escapeHtml(b.id)}">
      <a class="build-media" href="${link}">${media}
        <span class="hud-chip tier-${st.tier.toLowerCase()}">${st.tier} ${st.rating}</span>
        ${interiorShot ? `<img class="build-inset" src="${interiorShot}" alt="Interior">` : ''}
      </a>
      <div class="build-body">
        <h3>${escapeHtml(b.name || car.make + ' ' + car.model)}</h3>
        <p class="muted small">${escapeHtml(car.make + ' ' + car.model)}${car.years ? ' · ' + escapeHtml(car.years) : ''}</p>
        <dl class="mini-stats">
          <div><dt>Power</dt><dd>${st.hp} hp</dd></div>
          <div><dt>0–100</dt><dd>${st.zero100} s</dd></div>
          <div><dt>Top</dt><dd>${st.top} km/h</dd></div>
          <div><dt>Parts</dt><dd>${formatMoney(st.cost)}</dd></div>
        </dl>
        <div class="build-actions">
          <a class="btn sm primary" href="${link}">Edit</a>
          <a class="btn sm" href="${link}&amp;mode=interior">Interior</a>
          <a class="btn sm" href="${escapeHtml(buy.url)}" target="_blank" rel="noopener noreferrer" title="Find one for sale on ${escapeHtml(buy.name)}">Buy ↗</a>
          <button class="btn sm" type="button" data-act="dup">Duplicate</button>
          <button class="btn sm ghost danger" type="button" data-act="del">Delete</button>
        </div>
      </div>
    </article>`;
}

function renderGallery() {
  const all = Garage.all().filter(isValidBuild);
  const filter = plain($('garageFilter').value.trim());
  const sort = $('garageSort').value;
  const withStats = all.map(b => {
    const lb = loadBuild(b);
    return { b, st: computeStats(lb.car, lb.config) };
  });
  const totalHp = withStats.reduce((t, x) => t + x.st.hp, 0);
  $('garageSummary').textContent = all.length
    ? `${all.length} build${all.length === 1 ? '' : 's'} · ${totalHp.toLocaleString('en-US')} hp in total`
    : 'Saved builds show up here.';

  let list = withStats.filter(({ b }) => !filter || plain(`${b.name} ${b.car.make} ${b.car.model}`).includes(filter));
  const sorters = {
    new: (x, y) => (y.b.updatedAt || 0) - (x.b.updatedAt || 0),
    hp: (x, y) => y.st.hp - x.st.hp,
    fast: (x, y) => x.st.zero100 - y.st.zero100,
    rating: (x, y) => y.st.rating - x.st.rating,
    name: (x, y) => String(x.b.name).localeCompare(String(y.b.name))
  };
  list.sort(sorters[sort] || sorters.new);

  if (!all.length) {
    $('gallery').innerHTML = `<div class="empty">
        <div class="empty-art">${CAR_ICON}</div>
        <h3>Your garage is empty</h3>
        <p class="muted">Search for a car, tune it, then press “Save to garage”. Every build you save is shown here.</p>
        <a class="btn primary" href="#search">Find a car</a>
      </div>`;
    return;
  }
  $('gallery').innerHTML = list.length
    ? list.map(x => buildCard(x.b)).join('')
    : `<p class="note">No builds match “${escapeHtml($('garageFilter').value)}”.</p>`;
  hydrateVisuals($('gallery'));
}

function exportGarage() {
  const data = JSON.stringify({ app: 'tunelab', version: 1, builds: Garage.all() }, null, 2);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
  a.download = 'tunelab-garage.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function importGarage(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(reader.result);
      const incoming = (Array.isArray(parsed) ? parsed : parsed.builds || []).filter(isValidBuild);
      if (!incoming.length) throw new Error('empty');
      const list = Garage.all();
      for (const b of incoming) {
        const clean = { ...loadBuild(b), id: typeof b.id === 'string' ? b.id.slice(0, 40) : Garage.newId() };
        clean.name = String(b.name || '').slice(0, 40);
        const i = list.findIndex(x => x.id === clean.id);
        if (i >= 0) list[i] = clean; else list.unshift(clean);
      }
      Garage.saveAll(list);
      renderGallery();
      toast(`Imported ${incoming.length} build${incoming.length === 1 ? '' : 's'}`);
    } catch (e) {
      toast('That file is not a TuneLab garage export');
    }
  };
  reader.readAsText(file);
}

/* ---------- custom car ---------- */

function openCustom() {
  const sel = $('customBody');
  if (!sel.options.length) sel.innerHTML = Object.entries(BODY_LABELS).map(([v, l]) => `<option value="${v}">${l}</option>`).join('');
  const q = $('q').value.trim();
  if (q) {
    const [make, ...rest] = q.split(/\s+/);
    $('customForm').make.value = make;
    $('customForm').model.value = rest.join(' ');
  }
  $('customDialog').showModal();
}

/* ---------- events ---------- */

function bind() {
  $('searchForm').addEventListener('submit', e => {
    e.preventDefault();
    clearTimeout(searchTimer);
    runSearch($('q').value);
    $('results').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  $('q').addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => runSearch($('q').value), 350);
  });

  $('regionSel').addEventListener('change', e => {
    region = e.target.value;
    setRegion(region);
    redrawCards();
  });

  document.addEventListener('click', e => {
    const brand = e.target.closest('[data-brand]');
    if (brand) {
      $('q').value = brand.dataset.brand;
      runSearch(brand.dataset.brand);
      $('results').scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    const more = e.target.closest('[data-more]');
    if (more) { renderBrands(more.dataset.more === 'more'); return; }
    if (e.target.closest('[data-custom]')) { openCustom(); return; }
    if (e.target.closest('[data-show-all]') && lastResults) {
      showAllGlobal = true;
      redrawCards();
    }
  });

  $('gallery').addEventListener('click', e => {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const id = btn.closest('.build-card').dataset.id;
    const b = Garage.get(id);
    if (!b) return;
    if (btn.dataset.act === 'del') {
      if (!confirm(`Delete “${b.name}” from your garage?`)) return;
      Garage.remove(id);
      toast('Build deleted');
    } else {
      Garage.upsert({ ...b, id: Garage.newId(), name: `${b.name} (copy)`, createdAt: undefined });
      toast('Build duplicated');
    }
    renderGallery();
  });

  $('garageFilter').addEventListener('input', renderGallery);
  $('garageSort').addEventListener('change', renderGallery);
  $('exportBtn').addEventListener('click', exportGarage);
  $('importFile').addEventListener('change', e => {
    if (e.target.files[0]) importGarage(e.target.files[0]);
    e.target.value = '';
  });

  $('customDialog').addEventListener('close', () => {
    if ($('customDialog').returnValue !== 'create') return;
    const f = new FormData($('customForm'));
    const car = sanitizeCar({
      id: 'custom-' + slugify(f.get('make') + ' ' + f.get('model')) + '-' + Date.now().toString(36),
      make: f.get('make').trim(), model: f.get('model').trim(), years: f.get('years').trim(),
      body: f.get('body'), hp: f.get('hp'), tq: f.get('tq'), kg: f.get('kg'),
      drive: f.get('drive'), engine: f.get('engine').trim(), custom: true
    });
    location.href = carLink(car);
  });

  // refresh the gallery if a build was saved in another tab
  window.addEventListener('storage', e => { if (e.key === Garage.KEY) renderGallery(); });
}

renderHero();
renderBrands(false);
renderRegion();
renderFeatured();
renderGallery();
bind();
