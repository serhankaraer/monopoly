// Yorungeli kamera: yon (yaw), yukseklik (elev), yakinlik (dist). Basili tut + surukle, cimdik, tekerlek.
import * as THREE from './vendor/three.module.min.js';

export const PRESETS = {
  klasik: { name: 'Klasik', yaw: 0, elev: 52, dist: 20.5 },
  kus: { name: 'Kuş bakışı', yaw: 0, elev: 88, dist: 20.5 },
  alcak: { name: 'Alçak açı', yaw: 0, elev: 24, dist: 17 },
  kose: { name: 'Köşeden', yaw: 38, elev: 42, dist: 22 },
};
const LIM = { elevMin: 12, elevMax: 89, distMin: 5.5, distMax: 34 };
const rad = (d) => (d * Math.PI) / 180;

export class CameraRig {
  constructor(camera, dom, onChange = () => {}) {
    this.camera = camera;
    this.dom = dom;
    this.onChange = onChange;
    this.goal = { yaw: 0, elev: 52, dist: 20.5, tx: 0, tz: 0 };
    this.cur = { ...this.goal };
    this.follow = false;
    this.followTarget = null; // {x, z, yaw}
    this.pointers = new Map();
    this.drag = null;
    this.pinch = null;
    this.onTap = null;
    this.apply();
    dom.style.touchAction = 'none';
    dom.addEventListener('pointerdown', (e) => this.down(e));
    dom.addEventListener('pointermove', (e) => this.move(e));
    dom.addEventListener('pointerup', (e) => this.up(e));
    dom.addEventListener('pointercancel', (e) => this.up(e, true));
    dom.addEventListener('wheel', (e) => { e.preventDefault(); this.zoom(Math.exp(e.deltaY * 0.0012)); }, { passive: false });
    dom.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  preset(key) {
    const p = PRESETS[key];
    if (!p) return;
    this.follow = false;
    Object.assign(this.goal, { yaw: p.yaw, elev: p.elev, dist: p.dist, tx: 0, tz: 0 });
    this.onChange();
  }
  reset() { this.preset('klasik'); }
  set(patch) {
    for (const k of ['yaw', 'elev', 'dist']) if (patch[k] != null) this.goal[k] = patch[k];
    this.clamp();
    this.onChange();
  }
  clamp() {
    this.goal.elev = Math.min(LIM.elevMax, Math.max(LIM.elevMin, this.goal.elev));
    this.goal.dist = Math.min(LIM.distMax, Math.max(LIM.distMin, this.goal.dist));
  }
  zoom(f) { this.goal.dist *= f; this.clamp(); this.onChange(); }
  setFollow(on) {
    this.follow = on;
    if (!on) { this.goal.tx = 0; this.goal.tz = 0; }
    this.onChange();
  }

  down(e) {
    this.dom.setPointerCapture?.(e.pointerId);
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pointers.size === 1) this.drag = { x: e.clientX, y: e.clientY, moved: false, id: e.pointerId, button: e.button };
    else if (this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()];
      this.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) };
      if (this.drag) this.drag.moved = true;
    }
  }
  move(e) {
    const p = this.pointers.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    if (this.pointers.size >= 2 && this.pinch) {
      const [a, b] = [...this.pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (this.pinch.d > 0 && d > 0) this.zoom(this.pinch.d / d);
      this.pinch.d = d;
      return;
    }
    if (!this.drag) return;
    if (!this.drag.moved && Math.hypot(e.clientX - this.drag.x, e.clientY - this.drag.y) < 6) return;
    this.drag.moved = true;
    // Yatay surukleme yonu, dikey surukleme yuksekligi degistirir
    this.goal.yaw -= dx * 0.28;
    this.goal.elev += dy * 0.22;
    this.clamp();
    this.follow = this.follow && false; // elle oynayinca takip durur
    if (this.onManual) this.onManual();
    this.onChange();
  }
  up(e, cancel) {
    this.pointers.delete(e.pointerId);
    if (this.pointers.size < 2) this.pinch = null;
    if (this.drag && this.drag.id === e.pointerId) {
      if (!this.drag.moved && !cancel && this.onTap) this.onTap(e);
      this.drag = null;
    }
  }

  // her karede cagrilir; hedefe yumusak yaklasir. true donerse hala hareket ediyor.
  update(dt) {
    const g = this.goal, c = this.cur;
    if (this.follow && this.followTarget) {
      g.tx = this.followTarget.x; g.tz = this.followTarget.z;
      if (this.followTarget.yaw != null) {
        // en kisa yoldan dondur
        let d = ((this.followTarget.yaw - g.yaw + 540) % 360) - 180;
        g.yaw += d * Math.min(1, dt * 2);
      }
    }
    const k = 1 - Math.exp(-dt * 7);
    let moving = false;
    for (const key of ['yaw', 'elev', 'dist', 'tx', 'tz']) {
      const d = g[key] - c[key];
      if (Math.abs(d) > 1e-3) { c[key] += d * k; moving = true; }
    }
    this.apply();
    return moving;
  }
  apply() {
    const c = this.cur;
    const yaw = rad(c.yaw), el = rad(c.elev);
    const r = c.dist * (this.fitScale || 1);
    this.camera.position.set(
      c.tx + Math.sin(yaw) * Math.cos(el) * r,
      Math.sin(el) * r,
      c.tz + Math.cos(yaw) * Math.cos(el) * r,
    );
    this.camera.lookAt(c.tx, 0, c.tz);
  }
}
