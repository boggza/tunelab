/* ============================================================
   DRIVE / INPUT: keyboard, mouse, game controller and touch become
   throttle, brake and steering between 0 and 1
   ============================================================ */

const DriveInput = (() => {
  const { clamp } = DriveData;
  const HELD = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', Space: 'hand', ShiftLeft: 'nitro', ShiftRight: 'nitro', KeyH: 'horn', KeyB: 'behind' };
  const PRESS = { KeyE: 'gearUp', KeyQ: 'gearDown', KeyC: 'camera', KeyL: 'lights', KeyZ: 'sigLeft', KeyX: 'sigRight', KeyR: 'reset', KeyT: 'gearbox', KeyM: 'driveMode', KeyU: 'hud', KeyP: 'pause', Escape: 'pause', KeyK: 'help' };
  const PAD = { 5: 'gearUp', 4: 'gearDown', 3: 'camera', 2: 'reset', 9: 'pause', 8: 'driveMode', 12: 'lights', 14: 'sigLeft', 15: 'sigRight' };
  // shown in the guide; the same list for every car
  const GUIDE = [['W / ↑', 'Accelerate', 'RT'], ['S / ↓', 'Brake, then reverse', 'LT'], ['A D / ← →', 'Steer', 'Left stick'], ['Space', 'Handbrake', 'A'], ['E / Q', 'Gear up / down', 'RB / LB'], ['T', 'Automatic or manual gearbox', ''], ['M', 'Comfort, Sport, Track', 'View'], ['Shift', 'Nitrous, if fitted', 'B'], ['C', 'Next camera', 'Y'], ['Drag the mouse', 'Look around', 'Right stick'], ['B', 'Look behind', 'Press right stick'], ['L', 'Lights: auto, low, high, off', 'D-pad up'], ['Z / X', 'Turn signals', 'D-pad left / right'], ['H', 'Horn', 'Press left stick'], ['R', 'Back on the road', 'X'], ['U', 'Hide the display', ''], ['K', 'Show this list', ''], ['P / Esc', 'Pause and settings', 'Menu']];

  // host gets the mouse and touch; act(name) runs for single presses; look(dx, dy)
  function create(host, act, look) {
    const on = {}, touch = {}, was = {}; let live = true, st = 0, thr = 0, brk = 0, still = 0, drag = null, padOn = false;
    const busy = e => e.target && e.target.closest && e.target.closest('input,select,textarea,button,[role=slider]') && live === false;
    const down = e => {
      if (busy(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      const h = HELD[e.code], p = PRESS[e.code]; if (!h && !p) return;
      if (!live && p !== 'pause') return;
      e.preventDefault(); e.stopPropagation(); if (h) on[h] = true; else if (!e.repeat) act(p);
    }, up = e => { const h = HELD[e.code]; if (h) on[h] = false; }, clear = () => { for (const k in on) on[k] = false; for (const k in touch) touch[k] = false; };
    const pd = e => { if (e.button === 0 && live) { drag = [e.clientX, e.clientY]; host.setPointerCapture(e.pointerId); } }, pmv = e => { if (!drag) return; look(e.clientX - drag[0], e.clientY - drag[1]); drag = [e.clientX, e.clientY]; }, pu = () => { drag = null; };
    window.addEventListener('keydown', down, true); window.addEventListener('keyup', up, true); window.addEventListener('blur', clear); host.addEventListener('pointerdown', pd); host.addEventListener('pointermove', pmv); host.addEventListener('pointerup', pu); host.addEventListener('pointercancel', pu);

    let pads = null;
    if (window.matchMedia && matchMedia('(pointer: coarse)').matches) {      // phones and tablets
      pads = document.createElement('div'); pads.className = 'dr-touch'; pads.innerHTML = [['left', '◀'], ['right', '▶'], ['down', 'Brake'], ['up', 'Gas']].map(([k, t]) => `<button type="button" data-k="${k}">${t}</button>`).join('');
      const set = v => e => { const b = e.target.closest('[data-k]'); if (b) { touch[b.dataset.k] = v; e.preventDefault(); } }; pads.addEventListener('pointerdown', set(true)); for (const n of ['pointerup', 'pointercancel', 'pointerleave']) pads.addEventListener(n, set(false), true); pads.addEventListener('contextmenu', e => e.preventDefault());
      host.parentNode.appendChild(pads);
    }
    const has = k => on[k] || touch[k];

    return {
      GUIDE, clear, is: k => !!has(k) || !!was['h_' + k],
      live(v) { live = v; if (!v) clear(); if (pads) pads.hidden = !v; },
      // o: { curve } how early the throttle opens
      read(dt, car, o) {
        const i = car.input, v = Math.abs(car.speed); let S = (has('right') ? 1 : 0) - (has('left') ? 1 : 0), U = has('up') ? 1 : 0, D = has('down') ? 1 : 0, hand = has('hand') ? 1 : 0, nitro = has('nitro') ? 1 : 0, analog = false;
        const p = [...(navigator.getGamepads ? navigator.getGamepads() : [])].find(q => q && q.connected && q.mapping === 'standard'); padOn = !!p;
        if (p) {
          const b = k => p.buttons[k] ? p.buttons[k].value : 0, dz = x => Math.abs(x) < 0.09 ? 0 : Math.sign(x) * (Math.abs(x) - 0.09) / 0.91, a = dz(p.axes[0] || 0); if (a) { S = Math.sign(a) * Math.pow(Math.abs(a), 1.4); analog = true; }
          U = Math.max(U, b(7)); D = Math.max(D, b(6)); if (b(0) > 0.5) hand = 1; if (b(1) > 0.5) nitro = 1; was.h_horn = b(10) > 0.5; was.h_behind = b(11) > 0.5;
          for (const k in PAD) { const q = b(k) > 0.5; if (q && !was[k]) act(PAD[k]); was[k] = q; } const lx = dz(p.axes[2] || 0), ly = dz(p.axes[3] || 0); if (lx || ly) look(lx * dt * 700, ly * dt * 420);
        } else was.h_horn = was.h_behind = false;
        const rate = analog ? 12 : S === 0 ? 5.5 : S * st < 0 ? 7.5 : 3.1 / (1 + v * 0.018); st += clamp(S - st, -rate * dt, rate * dt);
        // automatic gearbox: braking at a standstill selects reverse, the throttle drives forward again
        const rev = car.gear < 0;
        if (car.auto) { if (!rev && D > 0.3 && !U && car.speed < 0.5) { still += dt; if (still > 0.15) { car.shiftTo(-1); still = 0; } } else if (rev && U > 0.3 && car.speed > -0.6) { car.shiftTo(1); still = 0; } else still = 0; }
        const swap = rev && car.auto, T = Math.pow(swap ? D : U, o.curve || 1), B = swap ? U : D; thr += clamp(T - thr, -9 * dt, 5.5 * dt); brk += clamp(B - brk, -11 * dt, 6 * dt);
        i.throttle = thr; i.brake = brk; i.steer = clamp(st, -1, 1); i.hand = hand; i.nitro = nitro;
        if (!T && !B && v < 0.4) i.brake = 0.5;      // holds the car on a slope
      },
      zero() { st = thr = brk = 0; }, pad: () => padOn,
      dispose() { window.removeEventListener('keydown', down, true); window.removeEventListener('keyup', up, true); window.removeEventListener('blur', clear); if (pads) pads.remove(); }
    };
  }

  return { create, GUIDE };
})();
