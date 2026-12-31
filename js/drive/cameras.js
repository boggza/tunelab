/* ============================================================
   DRIVE / CAMERAS: seven views that work for every car, placed from
   its measured shape (driver's eye, hood, wheels, size)
   ============================================================ */

const DriveCameras = (() => {
  const LIST = [['cockpit', 'Cockpit'], ['driver', 'Driver\'s eye'], ['hood', 'Hood'], ['chase', 'Third person'], ['far', 'Third person, far'], ['cinematic', 'Cinematic'], ['wheel', 'Wheel']];
  const INSIDE = ['cockpit', 'driver'];
  const { clamp, lerp } = DriveData;

  /* v: what Viewer3D.lend() gave; w: the world */
  function create(T, v, w, car) {
    const cam = new T.PerspectiveCamera(60, 16 / 9, 0.1, 9000), { c } = v, d = car.d, eye = Cabin3D.eye(c, 'driver', v.rhd), s = v.rhd ? 1 : -1;
    const P = new T.Vector3(), Q = new T.Quaternion(), A = new T.Quaternion(), E = new T.Euler(0, 0, 0, 'YXZ'), at = new T.Vector3(), g = {};
    const top = x => (c.top && c.top(x, 0)) || d.H * 0.62, hx = c.cowl + 0.22, hy = Math.max(top(hx), top(hx + 0.35), top(hx + 0.7)) + 0.2;
    const look = { x: 0, y: 0, idle: 9 }, self = { cam, look, id: 'chase', back: false, fov: 0, inside: false };
    let yaw = car.yaw, dist = 0, fixed = null, kick = 0;

    const local = (x, y, z) => v.body.localToWorld(P.set(x, y, z));
    // camera fixed to the body: turn (left +) and pitch (up +) from straight ahead
    const mount = (x, y, z, turn, pitch) => { cam.position.copy(local(x, y, z)); v.body.getWorldQuaternion(Q); cam.quaternion.copy(Q).multiply(A.setFromEuler(E.set(pitch, -Math.PI / 2 + turn, 0))); };
    const floor = (p, over) => { w.G.ground(p.x, p.z, car.p[1] + 1.5, g); if (g.y > -1e8 && p.y < g.y + over) p.y = g.y + over; if (self.roof && p.y > self.roof) p.y = self.roof; };

    self.next = () => self.set(LIST[(LIST.findIndex(l => l[0] === self.id) + 1) % LIST.length][0]);
    self.set = id => { self.id = LIST.some(l => l[0] === id) ? id : 'chase'; self.inside = INSIDE.includes(self.id); look.x = look.y = 0; fixed = null; yaw = car.yaw; v.cockpit(self.inside); return self.id; };
    self.snap = () => { yaw = car.yaw; dist = 0; fixed = null; };

    self.update = (dt, steer) => {
      v.body.updateWorldMatrix(true, false);
      const sp = car.speed, sv = Math.abs(sp), back = self.back ? Math.PI : 0, id = self.id;
      look.idle += dt; if (look.idle > 1.6 && sv > 2) { const k = Math.exp(-dt * 3); look.x *= k; look.y *= k; }
      kick += (clamp(car.acc[0] * car.f[0] + car.acc[2] * car.f[2], -12, 12) - kick) * Math.min(1, dt * 5);
      let fov = 55, near = 0.12;
      if (self.inside) {
        const deep = id === 'cockpit', [x, y, z] = eye.pos, side = clamp(car.acc[0] * car.r[0] + car.acc[2] * car.r[2], -14, 14);
        mount(x - (deep ? 0.05 : -0.06) - kick * 0.0022, y - (deep ? 0.045 : 0.035), z - side * 0.0016 - (deep ? s * 0.012 : 0), back + look.x - steer * 0.16, (deep ? -0.16 : -0.1) + look.y);
        fov = deep ? 58 : 47; near = 0.05;
      } else if (id === 'hood') { mount(hx, hy, 0, back + look.x - steer * 0.08, -0.05 + look.y); fov = 60; }
      else if (id === 'wheel') { const f = d.wheels[0], q = -s; mount(f.x - 1.7, f.y + 0.42, q * (d.W / 2 + 0.62), look.x + q * 0.3, -0.1 + look.y); fov = 55; }
      else if (id === 'cinematic') {
        const px = car.p[0], pz = car.p[2];
        if (!fixed || Math.hypot(fixed.x - px, fixed.z - pz) > fixed.far) {
          const l = Math.hypot(car.v[0], car.v[2]), fx = l > 2 ? car.v[0] / l : car.f[0], fz = l > 2 ? car.v[2] / l : car.f[2], a = clamp(l * 1.7, 9, 62), o = (Math.random() < 0.5 ? -1 : 1) * (4 + Math.random() * 5);
          fixed = new T.Vector3(px + fx * a - fz * o, car.p[1] + 0.5 + Math.random() * 2.6, pz + fz * a + fx * o); floor(fixed, 0.7); fixed.far = a * 1.35 + 6;
        }
        cam.position.copy(fixed); at.set(px, car.p[1] + 0.1, pz); cam.lookAt(at); fov = clamp(2 * Math.atan(4.4 / Math.max(4, cam.position.distanceTo(at))) * 57.3, 9, 58);
      } else {
        const l = Math.hypot(car.v[0], car.v[2]), go = l > 4 && sp > 0 ? Math.atan2(-car.v[2], car.v[0]) : car.yaw, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), aim = car.yaw + clamp(wrap(go - car.yaw), -0.7, 0.7) * 0.6;
        yaw += wrap(aim - yaw) * (1 - Math.exp(-dt * (3.2 + sv * 0.06)));
        const far = id === 'far', want = d.len * 0.5 + (far ? 6.6 : 3.7) + clamp(kick * 0.05, -0.4, 0.6) + sv * 0.012; dist = dist ? dist + (want - dist) * Math.min(1, dt * 4) : want;
        const a = yaw + back + look.x, e = (far ? 0.25 : 0.19) - look.y, R = dist;
        at.set(car.p[0] + car.f[0] * 0.4, car.p[1] - d.h + d.H * 0.72, car.p[2] + car.f[2] * 0.4);
        cam.position.set(at.x - Math.cos(a) * Math.cos(e) * R, at.y + Math.sin(e) * R, at.z + Math.sin(a) * Math.cos(e) * R); floor(cam.position, 0.55); cam.lookAt(at); fov = 52 + clamp(sv * 0.16, 0, 12);
      }
      fov = clamp(fov + (id === 'cinematic' ? 0 : self.fov) + (car.nos ? 3 : 0), 8, 100);
      if (Math.abs(cam.fov - fov) > 0.02 || cam.near !== near) { cam.fov += id === 'cinematic' ? fov - cam.fov : (fov - cam.fov) * Math.min(1, dt * 6 + 0.02); cam.near = near; cam.updateProjectionMatrix(); }
      cam.updateMatrixWorld();
    };
    self.cut = () => { cam.fov = 60; };
    return self;
  }

  return { LIST, INSIDE, create };
})();
