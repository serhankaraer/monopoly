// Monopoly Türkiye — piyon modelleri (three.js r170, yalnızca çekirdek geometri)
import * as THREE from './vendor/three.module.min.js';

export const PEWTER = (o = {}) => new THREE.MeshStandardMaterial({ color: 0xd4dae1, metalness: 1, roughness: 0.26, envMapIntensity: 1.15, ...o });
const DARK = () => new THREE.MeshStandardMaterial({ color: 0x59616b, metalness: 1, roughness: 0.38, envMapIntensity: 1 });
const BLACK = () => new THREE.MeshStandardMaterial({ color: 0x20252a, metalness: 0.2, roughness: 0.4 });

const lathe = (pts, seg = 64) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);
const ell = (rx, ry, rz, mat, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 36), mat); m.scale.set(rx, ry, rz); m.position.set(x, y, z); return m;
};
const cyl = (rt, rb, h, mat, seg = 40) => new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
const cone = (r, h, mat, seg = 32) => new THREE.Mesh(new THREE.ConeGeometry(r, h, seg), mat);
const tor = (R, r, mat) => new THREE.Mesh(new THREE.TorusGeometry(R, r, 20, 64), mat);

// profil eğrisini yumuşatır (köşe yuvarlama)
function smooth(pts, n = 6) {
  const c = new THREE.SplineCurve(pts.map(([x, y]) => new THREE.Vector2(x, y)));
  return c.getPoints(pts.length * n).map((v) => [v.x, v.y]);
}

export function silindir() {
  const g = new THREE.Group(), m = PEWTER();
  g.add(new THREE.Mesh(lathe(smooth([[0, 0.02], [0.56, 0.02], [0.66, 0.045], [0.68, 0.09], [0.6, 0.12], [0.4, 0.15], [0.37, 0.2]], 3), 80), m));
  g.add(new THREE.Mesh(lathe([[0.37, 0.18], [0.365, 0.8], [0.35, 0.86], [0.3, 0.885], [0, 0.89]].map((p) => p), 80), m));
  const band = new THREE.Mesh(lathe([[0.372, 0.2], [0.382, 0.215], [0.382, 0.36], [0.372, 0.375]], 80), DARK()); g.add(band);
  const top = tor(0.33, 0.022, m); top.rotation.x = Math.PI / 2; top.position.y = 0.865; g.add(top);
  return g;
}

export function yuksuk() {
  const g = new THREE.Group(), m = PEWTER();
  g.add(new THREE.Mesh(lathe(smooth([[0.47, 0.1], [0.46, 0.2], [0.44, 0.45], [0.4, 0.66], [0.32, 0.8], [0.18, 0.88], [0.001, 0.9]], 6), 96), m));
  const rim = tor(0.47, 0.06, m); rim.rotation.x = Math.PI / 2; rim.position.y = 0.075; g.add(rim);
  const rim2 = tor(0.455, 0.028, DARK()); rim2.rotation.x = Math.PI / 2; rim2.position.y = 0.17; g.add(rim2);
  // çukurcuklar
  const dm = DARK(); const sg = new THREE.SphereGeometry(0.034, 12, 10);
  const prof = (y) => { const ys = [[0.9, 0], [0.88, .18], [0.8, .32], [0.66, .4], [0.45, .44], [0.2, .46]]; for (let i = 0; i < ys.length - 1; i++) { if (y <= ys[i][0] && y >= ys[i + 1][0]) { const t = (ys[i][0] - y) / (ys[i][0] - ys[i + 1][0]); return ys[i][1] + t * (ys[i + 1][1] - ys[i][1]); } } return 0.46; };
  [[0.78, 7], [0.68, 11], [0.58, 14], [0.48, 16], [0.38, 17], [0.28, 18]].forEach(([y, n], ri) => {
    const r = prof(y);
    for (let i = 0; i < n; i++) { const a = (i + (ri % 2) * 0.5) / n * Math.PI * 2; const d = new THREE.Mesh(sg, dm); d.position.set(Math.cos(a) * r * 0.985, y, Math.sin(a) * r * 0.985); g.add(d); }
  });
  return g;
}

export function ordek() {
  const g = new THREE.Group(), m = PEWTER(), d = DARK();
  g.add(ell(0.5, 0.36, 0.62, m, 0, 0.38, 0));
  g.add(ell(0.27, 0.12, 0.2, m, 0, 0.54, -0.52)).children.at(-1).rotation.x = -0.6;   // kuyruk
  g.add(ell(0.3, 0.27, 0.3, m, 0, 0.82, 0.34));                                         // boyun
  g.add(ell(0.3, 0.3, 0.3, m, 0, 0.98, 0.42));                                           // kafa
  const beak = ell(0.16, 0.055, 0.2, d, 0, 0.93, 0.7); g.add(beak);
  const lw = ell(0.07, 0.24, 0.34, m, -0.46, 0.42, -0.04); lw.rotation.z = 0.35; lw.rotation.y = 0.15; g.add(lw);
  const rw = ell(0.07, 0.24, 0.34, m, 0.46, 0.42, -0.04); rw.rotation.z = -0.35; rw.rotation.y = -0.15; g.add(rw);
  g.add(ell(0.045, 0.045, 0.045, BLACK(), -0.15, 1.03, 0.66)); g.add(ell(0.045, 0.045, 0.045, BLACK(), 0.15, 1.03, 0.66));
  return g;
}

export function penguen() {
  const g = new THREE.Group(), m = PEWTER(), d = DARK(), belly = PEWTER({ color: 0xf2f4f6, roughness: 0.2 });
  g.add(ell(0.44, 0.66, 0.4, m, 0, 0.7, 0));
  g.add(ell(0.31, 0.52, 0.2, belly, 0, 0.64, 0.27));
  g.add(ell(0.28, 0.27, 0.27, m, 0, 1.3, 0.02));
  const b = cone(0.07, 0.2, d); b.rotation.x = Math.PI / 2; b.position.set(0, 1.27, 0.3); g.add(b);
  g.add(ell(0.04, 0.04, 0.04, BLACK(), -0.1, 1.34, 0.25)); g.add(ell(0.04, 0.04, 0.04, BLACK(), 0.1, 1.34, 0.25));
  const lf = ell(0.07, 0.36, 0.2, m, -0.5, 0.78, 0.02); lf.rotation.z = 0.3; g.add(lf);
  const rf = ell(0.07, 0.36, 0.2, m, 0.5, 0.78, 0.02); rf.rotation.z = -0.3; g.add(rf);
  g.add(ell(0.17, 0.05, 0.25, d, -0.2, 0.05, 0.14)); g.add(ell(0.17, 0.05, 0.25, d, 0.2, 0.05, 0.14));
  return g;
}

export function araba() {
  const g = new THREE.Group(), m = PEWTER(), d = DARK(), tire = BLACK();
  // yan profil
  const s = new THREE.Shape();
  s.moveTo(-0.95, 0.18); s.lineTo(-0.95, 0.38); s.quadraticCurveTo(-0.9, 0.46, -0.6, 0.5); s.lineTo(-0.2, 0.56); s.quadraticCurveTo(-0.1, 0.78, 0.12, 0.8);
  s.lineTo(0.34, 0.8); s.quadraticCurveTo(0.46, 0.7, 0.5, 0.56); s.lineTo(0.9, 0.48); s.quadraticCurveTo(1.04, 0.44, 1.04, 0.3); s.lineTo(1.04, 0.18); s.lineTo(-0.95, 0.18);
  const body = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.56, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.1, bevelSegments: 6, curveSegments: 24 }), m);
  body.position.z = -0.28; g.add(body);
  [[-0.58, 0.3], [0.62, 0.3]].forEach(([x, y]) => [-1, 1].forEach((sd) => {
    const w = cyl(0.27, 0.27, 0.2, tire, 40); w.rotation.x = Math.PI / 2; w.position.set(x, y, sd * 0.4); g.add(w);
    const h = cyl(0.14, 0.14, 0.22, m, 32); h.rotation.x = Math.PI / 2; h.position.set(x, y, sd * 0.4); g.add(h);
  }));
  const sp = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.05, 0.9), d); sp.position.set(-1.0, 0.72, 0); g.add(sp);
  [-0.3, 0.3].forEach((z) => { const p = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.2, 0.05), d); p.position.set(-0.98, 0.62, z); g.add(p); });
  g.rotation.y = Math.PI / 2; // burun +z yönüne baksın
  return g;
}

export function kopek() {
  const g = new THREE.Group(), m = PEWTER(), d = DARK();
  g.add(ell(0.4, 0.38, 0.72, m, 0, 0.66, -0.05));
  g.add(ell(0.34, 0.36, 0.34, m, 0, 0.76, 0.5));
  g.add(ell(0.31, 0.31, 0.31, m, 0, 1.12, 0.62));
  g.add(ell(0.17, 0.15, 0.36, m, 0, 1.02, 0.94));
  g.add(ell(0.065, 0.055, 0.055, BLACK(), 0, 1.08, 1.28));
  const ear = (x) => { const e = cone(0.12, 0.34, m, 24); e.scale.z = 0.6; e.position.set(x, 1.46, 0.52); e.rotation.z = x > 0 ? -0.22 : 0.22; return e; };
  g.add(ear(-0.2)); g.add(ear(0.2));
  g.add(ell(0.045, 0.045, 0.045, BLACK(), -0.13, 1.2, 0.88)); g.add(ell(0.045, 0.045, 0.045, BLACK(), 0.13, 1.2, 0.88));
  [[-0.22, -0.4], [0.22, -0.4], [-0.2, 0.46], [0.2, 0.46]].forEach(([x, z]) => { const l = cyl(0.11, 0.095, 0.48, m, 24); l.position.set(x, 0.25, z); g.add(l); g.add(ell(0.13, 0.06, 0.18, m, x, 0.035, z + 0.04)); });
  const tail = cyl(0.06, 0.09, 0.55, m, 20); tail.position.set(0, 1.0, -0.82); tail.rotation.x = -0.55; g.add(tail);
  return g;
}

export function kedi() {
  const g = new THREE.Group(), m = PEWTER(), d = DARK();
  g.add(ell(0.42, 0.62, 0.4, m, 0, 0.6, 0));
  g.add(ell(0.3, 0.28, 0.3, m, 0, 1.38, 0.05));
  const ear = (x) => { const e = cone(0.11, 0.26, m, 4); e.position.set(x, 1.68, 0.02); e.rotation.y = Math.PI / 4; e.rotation.z = x > 0 ? -0.25 : 0.25; return e; };
  g.add(ear(-0.19)); g.add(ear(0.19));
  g.add(ell(0.04, 0.06, 0.04, BLACK(), -0.11, 1.42, 0.32)); g.add(ell(0.04, 0.06, 0.04, BLACK(), 0.11, 1.42, 0.32));
  g.add(ell(0.045, 0.03, 0.03, d, 0, 1.33, 0.34));
  [-0.19, 0.19].forEach((x) => { g.add(ell(0.11, 0.34, 0.11, m, x, 0.4, 0.34)); g.add(ell(0.12, 0.06, 0.16, m, x, 0.04, 0.4)); });
  const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0.3, 0.1, -0.15), new THREE.Vector3(0.7, 0.08, -0.1), new THREE.Vector3(0.78, 0.1, 0.35), new THREE.Vector3(0.62, 0.5, 0.5), new THREE.Vector3(0.52, 0.82, 0.4)]);
  g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 40, 0.075, 16), m));
  return g;
}

export function canta() {
  const g = new THREE.Group(), m = PEWTER();
  g.add(new THREE.Mesh(lathe(smooth([[0, 0.02], [0.3, 0.03], [0.5, 0.14], [0.6, 0.36], [0.55, 0.6], [0.42, 0.82], [0.22, 0.98], [0.17, 1.08]], 6), 80), m));
  const tie = tor(0.2, 0.05, DARK()); tie.rotation.x = Math.PI / 2; tie.position.y = 1.05; g.add(tie);
  g.add(new THREE.Mesh(lathe(smooth([[0.18, 1.07], [0.3, 1.2], [0.4, 1.32], [0.36, 1.36], [0.2, 1.2]], 5), 60), m));
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
  x.clearRect(0, 0, 256, 256); x.fillStyle = '#3c444d'; x.font = '900 190px Montserrat, Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('₺', 128, 138);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const dec = new THREE.Mesh(new THREE.CylinderGeometry(0.604, 0.604, 0.46, 40, 1, true, -0.55, 1.1), new THREE.MeshStandardMaterial({ map: t, transparent: true, metalness: 0.5, roughness: 0.35, depthWrite: false, side: THREE.DoubleSide }));
  dec.position.y = 0.46; g.add(dec);
  return g;
}

export const MAKERS = { silindir, yuksuk, ordek, penguen, araba, kopek, kedi, canta };

// RoomEnvironment benzeri basit stüdyo ortamı (softbox'lar)
export function makeEnv(renderer) {
  const sc = new THREE.Scene(); sc.background = new THREE.Color(0x2a3036);
  const mk = (w, h, x, y, z, i, rx = 0, ry = 0) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(i, i, i) })); m.position.set(x, y, z); m.rotation.set(rx, ry, 0); m.lookAt(0, 0, 0); sc.add(m); };
  mk(8, 6, -6, 6, 5, 9); mk(5, 8, 7, 3, 3, 5); mk(10, 3, 0, 8, -6, 6); mk(14, 14, 0, -7, 0, 1.2); mk(6, 6, -7, 1, -6, 2.5); mk(3, 10, 5, 4, -7, 7);
  const pm = new THREE.PMREMGenerator(renderer); const tex = pm.fromScene(sc, 0.02).texture; pm.dispose(); return tex;
}

export function render(canvas, name, yawDeg, elevDeg = 30, size = 480) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(size, size, false); renderer.setClearColor(0, 0); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = false;
  const scene = new THREE.Scene(); scene.environment = makeEnv(renderer);
  const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(-3, 5, 4); scene.add(key);
  const model = MAKERS[name](); model.rotation.y = THREE.MathUtils.degToRad(yawDeg); scene.add(model);
  const cam = new THREE.PerspectiveCamera(22, 1, 0.1, 60);
  const dist = 7.4, el = THREE.MathUtils.degToRad(elevDeg), cy = 0.72;
  cam.position.set(0, cy + Math.sin(el) * dist, Math.cos(el) * dist); cam.lookAt(0, cy, 0);
  renderer.render(scene, cam);
}
