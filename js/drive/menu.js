/* ============================================================
   DRIVE / MENU: map selection, loading screen, pause, settings,
   controls and results. Opened by the DRIVE button
     DriveMenu.open({ car, cfg, name, onClose })
   ============================================================ */

const DriveMenu = (() => {
  const TIMES = [['map', 'Map default'], [6.5, 'Sunrise'], [9, 'Morning'], [13, 'Midday'], [17.4, 'Sunset'], [18.3, 'Dusk'], [23, 'Night']], SKY = [['map', 'Map default'], ['clear', 'Clear'], ['cloudy', 'Cloudy'], ['fog', 'Fog'], ['rain', 'Rain']];
  const KEY = 'tunelab.drive', DEF = { quality: 'medium', camera: 'chase', units: 'km', gearbox: 'auto', drive: 1, volume: 0.7, traffic: 0.6, flow: 0, fov: 0, abs: true, steerHelp: true, adapt: true, hud: { gauge: true, map: true, info: true, timing: true, fps: false, cockpit: false } };
  const h = s => escapeHtml(String(s)), CATS = ['Recommended', 'All', 'Racing', 'City', 'Highway', 'Mountain & country', 'Off-road'];
  let box = null, cx = null, opts = null, pick = null, s = null, token = 0;

  function load() { let o = {}; try { o = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { /* damaged or blocked: defaults */ } return { ...DEF, ...o, hud: { ...DEF.hud, ...o.hud } }; }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(opts)); } catch (e) { /* storage is blocked: settings last for this visit */ } }
  const seg = (name, list, val) => `<div class="dr-seg" role="radiogroup" data-seg="${name}">${list.map(([v, t]) => `<button type="button" role="radio" data-v="${h(v)}" aria-checked="${String(v) === String(val)}">${h(t)}</button>`).join('')}</div>`;
  const field = (label, body) => `<div class="dr-f"><span>${label}</span>${body}</div>`;
  const art = id => `assets/maps/${id}.jpg`;
  const page = html => { const e = document.createElement('div'); e.innerHTML = html; const n = e.firstElementChild; box.appendChild(n); return n; };
  const clear = q => { for (const n of box.querySelectorAll(q)) n.remove(); };

  function open(o) {
    if (box) return;
    cx = o; opts = load();
    const best = [...DriveMaps.LIST].sort((a, b) => DriveMaps.score(b, o.car) - DriveMaps.score(a, o.car));
    pick = { cat: 'Recommended', map: best[0], mode: null, laps: 2, rivals: 3, level: 0, time: 'map', sky: 'map', ranked: best };
    box = document.createElement('div'); box.className = 'dr'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Drive'); document.body.appendChild(box);
    document.documentElement.style.overflow = 'hidden'; for (const n of document.body.children) if (n !== box && !n.matches('.toast,script')) n.inert = true;
    window.addEventListener('keydown', keys); chooser();
  }
  function close() {
    token++; if (s) { const q = s; s = null; q.exit(); }
    window.removeEventListener('keydown', keys); box.remove(); box = null; document.documentElement.style.overflow = ''; for (const n of document.body.children) n.inert = false; if (cx.onClose) cx.onClose();
  }
  const keys = e => { if (e.key === 'Escape' && !s && !box.querySelector('.dr-load')) close(); };

  /* ---------- choosing a map ---------- */

  function chooser() {
    clear(':scope > *'); const st = computeStats(cx.car, cx.cfg), eng = engineInfo(cx.car, cx.cfg);
    const root = page(`<div class="dr-page">
      <header class="dr-head">${cx.shot ? `<img src="${h(cx.shot)}" alt="">` : ''}<div><h2>${h(cx.car.make)} ${h(cx.car.model)}</h2>
        <ul class="dr-spec"><li><b>${st.hp}</b> hp</li><li><b>${st.tq}</b> Nm</li><li><b>${Math.round(st.kg)}</b> kg</li><li><b>${st.zero100}</b> s to 100 km/h</li><li><b>${st.top}</b> km/h</li><li><b>${h(st.drive)}</b></li><li>${h(eng.name || cx.car.engine)}</li></ul></div>
        <button class="btn ghost" type="button" data-do="close">Back to the configurator</button></header>
      <div class="dr-pick"><section class="dr-left"><div class="dr-cats">${CATS.map(c => `<button type="button" data-cat="${h(c)}" aria-pressed="${c === pick.cat}">${h(c)}</button>`).join('')}</div><div class="dr-maps"></div></section><aside class="dr-side"></aside></div></div>`);
    const cards = () => {
      const good = new Set(pick.ranked.filter(m => DriveMaps.score(m, cx.car) >= 1).slice(0, 6)), list = pick.cat === 'Recommended' ? pick.ranked.filter(m => good.has(m)) : DriveMaps.LIST.filter(m => pick.cat === 'All' || m.cat === pick.cat);
      root.querySelector('.dr-maps').innerHTML = (list.length ? list : pick.ranked.slice(0, 4)).map(m => `<button type="button" class="dr-map" data-map="${m.id}" aria-pressed="${m === pick.map}"><img src="${art(m.id)}" alt="" loading="lazy">${good.has(m) && pick.cat !== 'Recommended' ? '<em>Recommended</em>' : ''}<div><b>${h(m.name)}</b><span>${h(m.cat)}</span></div></button>`).join('');
    };
    const side = () => {
      const m = pick.map; if (!m.modes.includes(pick.mode)) pick.mode = m.modes[0]; const md = pick.mode, rec = DriveModes.records()[`${m.id}/${md}`], closed = m.kind === 'city' || m.roads && m.roads[0].closed;
      root.querySelector('.dr-side').innerHTML = `<div><h3>${h(m.name)}</h3><p>${h(m.text)}</p></div>
        ${field('Mode', seg('mode', m.modes.map(k => [k, DriveModes.LIST[k][0]]), md))}<p>${h(DriveModes.LIST[md][1])}${rec ? ` Record: <b>${DriveModes.time(rec.t)}</b> (${h(rec.car)}).` : ''}</p>
        ${DriveModes.LEVELS[md] ? field(md === 'parking' ? 'Task' : 'Difficulty', seg('level', DriveModes.LEVELS[md].map((t, i) => [i, t]), pick.level)) : ''}
        ${(md === 'race' || md === 'trial') && closed ? field('Laps', seg('laps', [1, 2, 3, 5].map(n => [n, n]), pick.laps)) : ''}${md === 'race' ? field('Opponents', seg('rivals', [1, 2, 3, 4, 5].map(n => [n, n]), pick.rivals)) : ''}
        ${field('Time of day', seg('time', TIMES, pick.time))}${field('Weather', seg('sky', SKY, pick.sky))}
        ${(m.city || m.id === 'interstate') && md !== 'race' && md !== 'trial' ? field('Traffic', seg('traffic', [[0, 'None'], [0.3, 'Light'], [0.6, 'Normal'], [1, 'Busy']], opts.traffic)) : ''}
        ${field('Gearbox', seg('gearbox', [['auto', 'Automatic'], ['manual', 'Manual']], opts.gearbox))}${field('Graphics', seg('quality', Object.entries(DriveWorld.QUALITY).map(([k, q]) => [k, q.name]), opts.quality))}
        <button class="btn primary dr-go" type="button" data-do="go">Drive</button>`;
    };
    cards(); side();
    root.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
      if (d.do === 'close') close(); else if (d.do === 'go') go();
      else if (d.cat) { pick.cat = d.cat; for (const n of root.querySelectorAll('[data-cat]')) n.setAttribute('aria-pressed', n === b); cards(); }
      else if (d.map) { pick.map = DriveMaps.find(d.map); pick.level = 0; for (const n of root.querySelectorAll('[data-map]')) n.setAttribute('aria-pressed', n === b); side(); }
      else if (d.v !== undefined) { const k = b.parentNode.dataset.seg, v = isNaN(d.v) ? d.v : +d.v; if (k in opts) { opts[k] = v; save(); } else pick[k] = v; if (k === 'mode') pick.level = 0; side(); const n = root.querySelector(`[data-seg="${k}"] [data-v="${d.v}"]`); if (n) n.focus(); }
    });
    arrows(root); root.querySelector('[data-map][aria-pressed="true"]')?.focus({ preventScroll: true });
  }
  // radio groups move with the arrow keys
  const arrows = root => root.addEventListener('keydown', e => { const g = e.target.closest('[data-seg]'), k = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!g || !k) return; e.preventDefault(); const l = [...g.children], n = l[(l.indexOf(e.target) + k + l.length) % l.length]; n.click(); });

  /* ---------- loading ---------- */

  const touch = !!window.matchMedia && matchMedia('(pointer: coarse)').matches;
  const guide = () => touch ? '<p>Hold <b>Gas</b> or <b>Brake</b> with one thumb and steer with the other. Keep braking after you stop to reverse. Drag on the picture to look around. Camera, pause and exit are at the top; everything else is in the settings.</p>' : `<ul class="dr-keys">${DriveInput.GUIDE.map(([k, t, p]) => `<li><kbd>${h(k)}</kbd>${h(t)}${p ? `<i>${h(p)}</i>` : ''}</li>`).join('')}</ul>`;

  async function go() {
    const me = ++token, m = pick.map; if (s) { const q = s; s = null; q.exit(); }
    clear(':scope > *');
    const l = page(`<div class="dr-load" style="background-image:url('${art(m.id)}')"><div><h2>${h(m.name)}</h2><p>${h(DriveModes.LIST[pick.mode][0])} · ${h(cx.car.make)} ${h(cx.car.model)}</p></div>${guide()}<div role="status"><span class="t">Loading</span><div class="dr-bar"><i></i></div></div><div class="dr-row"><button class="btn primary" type="button" data-do="start" disabled>Loading…</button><button class="btn ghost" type="button" data-do="cancel">Cancel</button></div></div>`);
    l.querySelector('[data-do="cancel"]').onclick = () => { token++; if (Drive.session()) Drive.session().exit(); s = null; chooser(); };
    try {
      const q = await Drive.start(box, { car: cx.car, cfg: cx.cfg, mapId: m.id, mode: pick.mode, laps: pick.laps, rivals: pick.rivals, level: pick.level, hour: pick.time === 'map' ? undefined : pick.time, weather: pick.sky === 'map' ? undefined : pick.sky, opts }, (t, k) => { if (me !== token) return; l.querySelector('.t').textContent = t; l.querySelector('i:last-child').style.width = `${k * 100}%`; }, event);
      if (me !== token || !q) return;
      s = q; box.appendChild(l); const b = l.querySelector('[data-do="start"]'); b.disabled = false; b.textContent = 'Start driving'; b.focus({ preventScroll: true });
      b.onclick = () => { l.remove(); quick(); s.pause(false); if (pick.mode === 'free') s.hud.say(m.name, touch ? '' : 'K shows the controls', 3); };
    } catch (e) { if (me !== token) return; console.error(e); trouble(e); }
  }
  function trouble(e) { s = null; clear(':scope > *'); page(`<div class="dr-box"><div class="dr-card narrow" role="alert"><h2>The drive could not start</h2><p>${h(e && e.message || 'Unknown error')}</p><div class="dr-row"><button class="btn primary" type="button">Back to the maps</button></div></div></div>`).querySelector('button').onclick = chooser; }
  function quick() { clear('.dr-quick'); const q = page('<div class="dr-quick"><button type="button" data-a="camera">Camera</button><button type="button" data-a="pause">Pause</button><button type="button" data-a="exit">Exit</button></div>'); q.onclick = e => { const a = e.target.dataset.a; if (!a) return; e.target.blur(); if (a === 'camera') { opts.camera = s.cams.next(); s.hud.apply(); save(); } else if (a === 'pause') event('pause'); else event('exit'); }; }

  /* ---------- while driving ---------- */

  function event(k, d) {
    if (k === 'save') return save();
    if (k === 'error') return trouble(d);
    if (!s) return;
    if (k === 'pause' || k === 'exit' || k === 'help') { s.pause(true); clear('.dr-box'); return k === 'help' ? controls() : paused(k === 'exit'); }
    if (k === 'resume') { if (box.querySelector('.dr-load')) return; clear('.dr-box'); s.pause(false); }
    if (k === 'over') results(d);
  }
  const card = (html, narrow) => { clear('.dr-box'); const n = page(`<div class="dr-box"><div class="dr-card${narrow ? ' narrow' : ''}">${html}</div></div>`); const b = n.querySelector('button'); if (b) b.focus(); n.addEventListener('click', e => { const a = e.target.closest('[data-do]'); if (a) act[a.dataset.do](); }); return n; };
  const act = {
    resume: () => event('resume'), again: () => { clear('.dr-box'); s.restart(); }, maps: () => { const q = s; s = null; q.exit(); chooser(); }, exit: () => close(), controls: () => controls(), settings: () => settings(), menu: () => paused(),
    next: () => { pick.level++; go(); }
  };
  function paused(leave) { card(`<h2>${leave ? 'Leave the drive?' : 'Paused'}</h2><div class="dr-row" style="flex-direction:column">${leave ? '' : '<button class="btn primary" type="button" data-do="resume">Resume</button>'}${leave ? '<button class="btn primary" type="button" data-do="exit">Exit to the configurator</button><button class="btn" type="button" data-do="resume">Keep driving</button>' : '<button class="btn" type="button" data-do="again">Restart</button><button class="btn" type="button" data-do="settings">Settings</button><button class="btn" type="button" data-do="controls">Controls</button><button class="btn" type="button" data-do="maps">Change map or mode</button><button class="btn ghost" type="button" data-do="exit">Exit to the configurator</button>'}</div>`, true); }
  function controls() { card(`<h2>Controls</h2>${guide()}<div class="dr-row"><button class="btn primary" type="button" data-do="resume">Resume</button><button class="btn" type="button" data-do="menu">Back</button></div>`); }
  function results(r) {
    const more = pick.mode === 'parking' && r.good && pick.level < 4;
    card(`<h2>${h(r.title)}</h2>${r.stars ? `<div class="dr-stars" role="img" aria-label="${r.stars} of 3 stars">${'★'.repeat(r.stars)}${'☆'.repeat(3 - r.stars)}</div>` : ''}<table>${r.rows.map(q => `<tr><td>${h(q[0])}</td><td>${h(q[1])}</td></tr>`).join('')}</table><div class="dr-row">${more ? '<button class="btn primary" type="button" data-do="next">Next task</button>' : ''}<button class="btn${more ? '' : ' primary'}" type="button" data-do="again">Try again</button><button class="btn" type="button" data-do="maps">Change map or mode</button><button class="btn ghost" type="button" data-do="exit">Exit</button></div>`, true);
  }

  function settings() {
    const w = s.sky(), ck = (k, t, on) => `<label class="ck"><input type="checkbox" data-ck="${k}" ${on ? 'checked' : ''}>${t}</label>`, sl = (k, t, a, b, st, v) => `<div class="dr-f"><label for="ds_${k}">${t}</label><input id="ds_${k}" type="range" min="${a}" max="${b}" step="${st}" value="${v}" data-sl="${k}"></div>`;
    const n = card(`<h2>Settings</h2><div class="dr-set">
      ${field('Camera', seg('camera', DriveCameras.LIST, opts.camera))}${field('Driving mode', seg('drive', Drive.MODES.map((t, i) => [i, t]), opts.drive))}
      ${field('Gearbox', seg('gearbox', [['auto', 'Automatic'], ['manual', 'Manual']], opts.gearbox))}${field('Units', seg('units', [['km', 'km/h'], ['mph', 'mph']], opts.units))}
      ${field('Weather', seg('sky', SKY.slice(1), w.weather))}${field('Clock', seg('flow', [[0, 'Stands still'], [60, '1 min = 1 h'], [240, '1 min = 4 h']], opts.flow))}
      ${sl('hour', 'Time of day', 0, 24, 0.25, w.hour)}${sl('volume', 'Volume', 0, 1, 0.05, opts.volume)}${sl('fov', 'Field of view', -12, 20, 1, opts.fov)}
      <div class="dr-f"><span>Assists</span>${ck('abs', 'Anti-lock brakes', opts.abs)}${ck('steerHelp', 'Steering help at speed', opts.steerHelp)}${ck('adapt', 'Lower the resolution when the computer is too slow', opts.adapt)}</div>
      <div class="dr-f"><span>Display</span>${ck('hud.gauge', 'Speedometer', opts.hud.gauge)}${ck('hud.map', 'Minimap', opts.hud.map)}${ck('hud.info', 'Map and vehicle names', opts.hud.info)}${ck('hud.timing', 'Timing', opts.hud.timing)}${ck('hud.cockpit', 'Speedometer and map in the cockpit views', opts.hud.cockpit)}${ck('hud.fps', 'Frame rate', opts.hud.fps)}</div></div>
      <p class="muted">Graphics quality is set on the map screen, because the map has to be built again.</p><div class="dr-row"><button class="btn primary" type="button" data-do="resume">Resume</button><button class="btn" type="button" data-do="menu">Back</button></div>`);
    const used = () => { save(); s.apply(); };
    n.addEventListener('click', e => { const b = e.target.closest('[data-seg] button'); if (!b) return; const k = b.parentNode.dataset.seg, v = isNaN(b.dataset.v) ? b.dataset.v : +b.dataset.v; for (const q of b.parentNode.children) q.setAttribute('aria-checked', q === b); b.focus(); if (k === 'sky') s.weather(null, v); else { opts[k] = v; used(); } });
    n.addEventListener('input', e => { const d = e.target.dataset, v = +e.target.value; if (d.sl === 'hour') s.weather(v % 24); else if (d.sl) { opts[d.sl] = v; used(); } else if (d.ck) { const [a, b] = d.ck.split('.'); if (b) opts[a][b] = e.target.checked; else opts[a] = e.target.checked; used(); } });
    arrows(n);
  }

  return { open, active: () => !!box };
})();
