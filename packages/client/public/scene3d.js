// 3B sahne: tahta, ev/otel, pewter piyonlar, zarlar, otopark havuzu.
import * as THREE from './vendor/three.module.min.js';
import { MAKERS, makeEnv } from './tokens3d.js';
import { tileTransform, tilePoint, squareAt } from './boardart.js';
import { CameraRig } from './camera3d.js';
import { PLAYER_COLORS } from './util.js';

const S = 0.01; // 1 SVG birimi = 0.01 dunya birimi (tahta 12x12)
export const toWorld = (X, Y) => [(X - 600) * S, (Y - 600) * S];
const TOKEN_SCALE = 0.36;

// Token duracagi yerel noktalar (kare ici yuvalar)
const SLOTS = [[50, 92], [28, 78], [72, 78], [28, 112], [72, 112], [50, 62]];
const CORNER_SLOTS = [[75, 75], [45, 55], [105, 55], [45, 100], [105, 100], [75, 115]];
const JAIL_SLOTS = [[42, 50], [64, 50], [42, 72], [64, 72], [30, 40], [74, 40]];
const VISIT_SLOTS = [[22, 128], [50, 128], [78, 128], [105, 128], [130, 128], [130, 105]];

function pipTexture(n) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = '#d9c9a0'; x.fillRect(0, 0, 128, 128);
  x.strokeStyle = '#bba97e'; x.lineWidth = 6; x.strokeRect(3, 3, 122, 122);
  const P = { l: 32, m: 64, r: 96 };
  const layouts = { 1: [[m(), m()]], 2: [[P.l, P.l], [P.r, P.r]], 3: [[P.l, P.l], [P.m, P.m], [P.r, P.r]], 4: [[P.l, P.l], [P.r, P.l], [P.l, P.r], [P.r, P.r]], 5: [[P.l, P.l], [P.r, P.l], [P.m, P.m], [P.l, P.r], [P.r, P.r]], 6: [[P.l, P.l], [P.r, P.l], [P.l, P.m], [P.r, P.m], [P.l, P.r], [P.r, P.r]] };
  function m() { return 64; }
  x.fillStyle = n === 1 ? '#c2362e' : '#161616';
  for (const [px, py] of layouts[n]) { x.beginPath(); x.arc(px, py, n === 1 ? 17 : 11, 0, Math.PI * 2); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
// Piyonun ustunde duran oyuncu etiketi (oyuncu rengi + ad). active: sirasi gelen oyuncu.
function tagTexture(name, color, active) {
  const W = 360, H = 84;
  const c = document.createElement('canvas'); c.width = W; c.height = H + 22;
  const x = c.getContext('2d');
  const label = (active ? '▶ ' : '') + (name.length > 12 ? name.slice(0, 11) + '…' : name);
  x.font = `800 ${active ? 38 : 34}px Jost, Poppins, sans-serif`;
  const tw = Math.min(W - 70, x.measureText(label).width);
  const w = tw + 74, left = (W - w) / 2;
  x.fillStyle = active ? 'rgba(48,36,6,.94)' : 'rgba(14,32,24,.9)';
  x.strokeStyle = active ? '#ffe08a' : color; x.lineWidth = active ? 7 : 5;
  x.beginPath(); x.roundRect(left, 4, w, H - 8, (H - 8) / 2); x.fill(); x.stroke();
  x.fillStyle = color; x.strokeStyle = '#fff'; x.lineWidth = 3;
  x.beginPath(); x.arc(left + 34, H / 2, 17, 0, Math.PI * 2); x.fill(); x.stroke();
  x.fillStyle = '#fff'; x.textBaseline = 'middle'; x.textAlign = 'left';
  x.fillText(label, left + 62, H / 2 + 2, tw);
  // asagi bakan ok: etiketin hangi piyona ait oldugunu gosterir
  x.fillStyle = active ? '#ffe08a' : color;
  x.beginPath(); x.moveTo(W / 2 - 14, H - 6); x.lineTo(W / 2 + 14, H - 6); x.lineTo(W / 2, H + 16); x.closePath(); x.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  t.userData = { aspect: W / (H + 22) };
  return t;
}
function billTexture(color) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = color; x.fillRect(0, 0, 256, 128);
  x.strokeStyle = 'rgba(60,80,60,.7)'; x.lineWidth = 4; x.strokeRect(6, 6, 244, 116);
  x.beginPath(); x.arc(46, 64, 26, 0, 7); x.stroke();
  x.fillStyle = 'rgba(60,80,60,.8)'; x.font = '700 34px Poppins, Jost, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('₺', 46, 66);
  x.font = '700 15px Jost, sans-serif'; x.fillText('EMLAK BANKASI', 160, 36); x.fillText('MONOPOLY', 160, 100);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class Scene3D {
  constructor(container, art, opts = {}) {
    this.container = container;
    this.art = art;
    this.sig = '';
    this.tokens = new Map();
    this.houseGroups = new Map();
    this.view = null;
    this.dirty = true;
    this.running = false;
    this.last = performance.now();
    this.diceAnim = null;
    this.onTileClick = opts.onTileClick || (() => {});
    this.pulse = 0;

    const r = this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.NeutralToneMapping;
    r.toneMappingExposure = 1.0;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.domElement.className = 'gl';
    container.append(r.domElement);

    this.scene = new THREE.Scene();
    this.scene.environment = makeEnv(r);
    this.scene.environmentIntensity = 0.55;
    this.scene.background = new THREE.Color(0x0a2418);
    this.camera = new THREE.PerspectiveCamera(36, 1, 0.1, 120);
    this.rig = new CameraRig(this.camera, r.domElement, () => { this.dirty = true; });
    this.rig.onTap = (e) => this.tap(e);

    this.buildLights();
    this.buildTable();
    this.buildBoard();
    this.buildDice();
    this.buildPot();
    this.resize();
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(container);
  }

  // ---------------------------------------------------------------- kurulum
  buildLights() {
    const sc = this.scene;
    sc.add(new THREE.HemisphereLight(0xffffff, 0x4a6a58, 1.6));
    const sun = new THREE.DirectionalLight(0xfff8ec, 3.2);
    sun.position.set(-5, 10, 6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const sc2 = sun.shadow.camera; sc2.left = -7.5; sc2.right = 7.5; sc2.top = 7.5; sc2.bottom = -7.5; sc2.near = 1; sc2.far = 30;
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02; sun.shadow.radius = 3;
    sc.add(sun);
    const fill = new THREE.DirectionalLight(0xbfd8ff, 0.5); fill.position.set(6, 5, -4); sc.add(fill);
  }
  buildTable() {
    const c = document.createElement('canvas'); c.width = c.height = 512;
    const x = c.getContext('2d');
    const g = x.createRadialGradient(256, 256, 20, 256, 256, 256);
    g.addColorStop(0, '#1d5a41'); g.addColorStop(0.6, '#10382a'); g.addColorStop(1, '#07160f');
    x.fillStyle = g; x.fillRect(0, 0, 512, 512);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.CircleGeometry(60, 64), new THREE.MeshStandardMaterial({ map: t, roughness: 1, metalness: 0 }));
    m.rotation.x = -Math.PI / 2; m.position.y = -0.34; m.receiveShadow = true;
    this.scene.add(m);
  }
  buildBoard() {
    const size = this.renderer.capabilities.maxTextureSize >= 4096 && !('ontouchstart' in window) ? 4096 : 2048;
    this.texSize = size;
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.canvas.height = size;
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    this.tex.generateMipmaps = true;
    this.tex.minFilter = THREE.LinearMipmapLinearFilter;
    const top = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), new THREE.MeshStandardMaterial({ map: this.tex, color: 0x9a9a9a, emissiveMap: this.tex, emissive: 0xffffff, emissiveIntensity: 0.6, roughness: 0.9, metalness: 0 }));
    top.rotation.x = -Math.PI / 2; top.position.y = 0.002; top.receiveShadow = true; top.name = 'board';
    this.boardMesh = top;
    const slab = new THREE.Mesh(new THREE.BoxGeometry(12.5, 0.32, 12.5), new THREE.MeshStandardMaterial({ color: 0xe8ead6, roughness: 0.7 }));
    slab.position.y = -0.16; slab.receiveShadow = true; slab.castShadow = true;
    const slab2 = new THREE.Mesh(new THREE.BoxGeometry(12.9, 0.1, 12.9), new THREE.MeshStandardMaterial({ color: 0x9db8a4, roughness: 0.8 }));
    slab2.position.y = -0.37; slab2.castShadow = true; slab2.receiveShadow = true;
    this.scene.add(top, slab, slab2);
    this.houseRoot = new THREE.Group(); this.scene.add(this.houseRoot);
    this.tokenRoot = new THREE.Group(); this.scene.add(this.tokenRoot);
    // ev / otel geometrileri
    this.hm = {
      body: new THREE.MeshStandardMaterial({ color: 0x34b556, roughness: 0.45 }),
      roof: new THREE.MeshStandardMaterial({ color: 0x1d8c3c, roughness: 0.5 }),
      hbody: new THREE.MeshStandardMaterial({ color: 0xd8332a, roughness: 0.4 }),
      hroof: new THREE.MeshStandardMaterial({ color: 0x9c211a, roughness: 0.5 }),
      win: new THREE.MeshStandardMaterial({ color: 0xffe6e2, roughness: 0.3, emissive: 0x442222 }),
    };
    const prism = (w, d, h) => {
      const sh = new THREE.Shape(); sh.moveTo(-w / 2, 0); sh.lineTo(w / 2, 0); sh.lineTo(0, h); sh.closePath();
      const g = new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false }); g.translate(0, 0, -d / 2); return g;
    };
    this.hg = {
      house: new THREE.BoxGeometry(0.18, 0.13, 0.14).translate(0, 0.065, 0),
      roof: prism(0.22, 0.16, 0.085),
      hotel: new THREE.BoxGeometry(0.32, 0.15, 0.16).translate(0, 0.075, 0),
      hroof: prism(0.36, 0.18, 0.1),
      win: new THREE.BoxGeometry(0.05, 0.05, 0.005),
    };
  }
  buildDice() {
    this.dice = [0, 1].map((k) => {
      const mats = [3, 4, 1, 6, 2, 5].map((n) => new THREE.MeshStandardMaterial({ map: pipTexture(n), roughness: 0.35 }));
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.38, 0.38), mats);
      m.castShadow = true; m.position.set(-0.42 + k * 0.84, 0.19, -0.8); m.visible = false;
      this.scene.add(m);
      return m;
    });
  }
  buildPot() {
    this.pot = new THREE.Group();
    this.pot.position.set(0, 0, 1.45);
    this.scene.add(this.pot);
    this.billMats = ['#e4eaf0', '#f2bfd6', '#f6e59a', '#b8dfb8', '#a6c2ec', '#efd0ad'].map((c) => new THREE.MeshStandardMaterial({ map: billTexture(c), roughness: 0.8 }));
    this.billGeo = new THREE.BoxGeometry(1.76, 0.012, 0.92);
    this.potCount = -1;
  }

  // ---------------------------------------------------------------- boyut / dongu
  resize() {
    const w = this.container.clientWidth || 800, h = this.container.clientHeight || 600;
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = '100%'; this.renderer.domElement.style.height = '100%';
    this.camera.aspect = w / h;
    // dar ekranlarda daha uzaktan bak
    this.camera.fov = 36;
    this.rig.fitScale = w / h >= 1.3 ? 1 : Math.min(2.2, 1.3 / (w / h));
    this.camera.updateProjectionMatrix();
    this.dirty = true;
  }
  start() {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    this.renderer.setAnimationLoop((t) => this.frame(t));
  }
  stop() { this.running = false; this.renderer.setAnimationLoop(null); }
  frame(t) {
    const dt = Math.min(0.05, (t - this.last) / 1000);
    this.last = t;
    let anim = this.rig.update(dt);
    anim = this.updateTokens(dt) || anim;
    anim = this.updateDice(dt) || anim;
    this.pulse += dt;
    this.updateTags();
    // simdiki oyuncu halkasi canli kalsin
    if (this.curRing) { this.curRing.material.opacity = 0.55 + 0.35 * Math.sin(this.pulse * 4); anim = true; }
    this.renderer.render(this.scene, this.camera);
    void anim;
  }

  // ---------------------------------------------------------------- durum
  setView(view, animPos = {}, current = null) {
    this.view = view;
    this.current = current;
    const sig = JSON.stringify([view.settings.mult, view.pool, view.players.map((p) => p.name), Object.entries(view.props).map(([k, v]) => [k, v.owner, v.mortgaged, v.houses])]);
    if (sig !== this.sig) {
      this.sig = sig;
      this.art.draw(this.canvas.getContext('2d'), this.texSize, view, { houses: false, pot: false });
      this.tex.needsUpdate = true;
      this.syncHouses(view);
      this.syncPot(view);
    }
    this.syncTokens(view, animPos);
    this.dirty = true;
  }

  // ---- evler / oteller
  syncHouses(view) {
    const want = new Map();
    for (const [k, pr] of Object.entries(view.props)) if (pr.houses) want.set(Number(k), pr.houses);
    for (const [sq, g] of [...this.houseGroups]) {
      if (want.get(sq) !== g.userData.n) { this.houseRoot.remove(g); this.houseGroups.delete(sq); }
    }
    for (const [sq, n] of want) {
      if (this.houseGroups.has(sq)) continue;
      const g = this.makeHouses(sq, n);
      this.houseRoot.add(g); this.houseGroups.set(sq, g);
    }
  }
  makeHouses(sq, n) {
    const root = new THREE.Group(); root.userData.n = n;
    const m = tileTransform(sq);
    const theta = Math.atan2(-m[1], m[0]);
    const add = (geo, mat, x, y, z, ry = 0) => {
      const mesh = new THREE.Mesh(geo, mat); mesh.position.set(x, y, z); mesh.rotation.y = ry; mesh.castShadow = true; mesh.receiveShadow = true; return mesh;
    };
    const place = (lx, ly, build) => {
      const [X, Y] = tilePoint(sq, lx, ly);
      const [wx, wz] = toWorld(X, Y);
      const g = new THREE.Group(); g.position.set(wx, 0.004, wz); g.rotation.y = theta; build(g); root.add(g);
    };
    if (n === 5) {
      place(50, 19, (g) => {
        g.add(add(this.hg.hotel, this.hm.hbody, 0, 0, 0));
        g.add(add(this.hg.hroof, this.hm.hroof, 0, 0.15, 0, 0).rotateY?.(0) ?? null);
        for (const x of [-0.08, 0.08]) { const w = add(this.hg.win, this.hm.win, x, 0.1, 0.082); g.add(w); }
      });
    } else {
      for (let h = 0; h < n; h++) {
        const lx = 50 - n * 11 + h * 22 + 10;
        place(lx, 19, (g) => {
          g.add(add(this.hg.house, this.hm.body, 0, 0, 0));
          g.add(add(this.hg.roof, this.hm.roof, 0, 0.13, 0));
        });
      }
    }
    return root;
  }

  // ---- otopark havuzu
  syncPot(view) {
    const jackpot = view.settings.houseRules?.freeParkingJackpot;
    const pool = jackpot ? view.pool || 0 : 0;
    const mult = view.settings.mult;
    const n = pool > 0 ? Math.min(14, 2 + Math.floor(Math.log2(1 + pool / (mult * 20)) * 2)) : 0;
    if (n === this.potCount) return;
    this.potCount = n;
    this.pot.clear();
    for (let i = 0; i < n; i++) {
      const b = new THREE.Mesh(this.billGeo, this.billMats[i % this.billMats.length]);
      b.position.set(Math.sin(i * 2.1) * 0.07, 0.01 + i * 0.0125, Math.cos(i * 1.7) * 0.05);
      b.rotation.y = Math.sin(i * 3.7) * 0.18;
      b.castShadow = true; b.receiveShadow = true;
      this.pot.add(b);
    }
  }

  // ---- piyonlar
  slotWorld(sq, k, inJail) {
    let slots = SLOTS;
    if (sq === 10) slots = inJail ? JAIL_SLOTS : VISIT_SLOTS;
    else if (sq % 10 === 0) slots = CORNER_SLOTS;
    const [lx, ly] = slots[k % slots.length];
    const [X, Y] = tilePoint(sq, lx, ly);
    const [x, z] = toWorld(X, Y);
    return new THREE.Vector3(x, 0, z);
  }
  syncTokens(view, animPos) {
    const byTile = new Map();
    for (const p of view.players) {
      if (p.bankrupt) { this.removeToken(p.id); continue; }
      const sq = animPos[p.id] ?? p.pos;
      const key = sq === 10 ? `10:${p.inJail ? 'j' : 'v'}` : String(sq);
      if (!byTile.has(key)) byTile.set(key, []);
      byTile.get(key).push(p.id);
    }
    for (const p of view.players) {
      if (p.bankrupt) continue;
      let tk = this.tokens.get(p.id);
      if (!tk || tk.piece !== p.piece || tk.name !== p.name) {
        if (tk) this.tokenRoot.remove(tk.group);
        tk = this.makeToken(p);
        this.tokens.set(p.id, tk);
      }
      const sq = animPos[p.id] ?? p.pos;
      const key = sq === 10 ? `10:${p.inJail ? 'j' : 'v'}` : String(sq);
      const k = byTile.get(key).indexOf(p.id);
      const target = this.slotWorld(sq, k, p.inJail);
      if (!tk.target || tk.sq !== sq || tk.k !== k || tk.jail !== p.inJail) {
        const first = !tk.target;
        tk.from = tk.group.position.clone();
        tk.target = target;
        tk.sq = sq; tk.k = k; tk.jail = p.inJail;
        tk.t = first ? 1 : 0;
        if (first) tk.group.position.copy(target);
        tk.dur = animPos[p.id] != null ? 0.11 : 0.28;
        const dist = tk.from.distanceTo(target);
        tk.hop = Math.min(0.5, 0.08 + dist * 0.25);
      }
      tk.color.visible = true;
    }
    // simdiki oyuncu halkasi
    if (this.curRing) { this.curRing.parent?.remove(this.curRing); this.curRing = null; }
    const cur = this.tokens.get(this.current);
    if (cur && this.view?.phase !== 'GAME_OVER') {
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.23, 0.29, 40), new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }));
      ring.rotation.x = -Math.PI / 2; ring.position.y = 0.012;
      cur.group.add(ring); this.curRing = ring;
    }
  }
  makeToken(p) {
    const maker = MAKERS[p.piece] || MAKERS.silindir;
    const model = maker();
    model.scale.setScalar(TOKEN_SCALE);
    model.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; } });
    const group = new THREE.Group();
    // oyuncu renginde taban
    const col = new THREE.Color(PLAYER_COLORS[p.id % PLAYER_COLORS.length]);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.205, 0.026, 40), new THREE.MeshStandardMaterial({ color: col, roughness: 0.35, metalness: 0.2 }));
    base.position.y = 0.013; base.castShadow = true; base.receiveShadow = true;
    model.position.y = 0.026;
    group.add(base, model);
    const hex = PLAYER_COLORS[p.id % PLAYER_COLORS.length];
    const tags = { n: tagTexture(p.name, hex, false), a: tagTexture(p.name, hex, true) };
    const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: tags.n, transparent: true, depthTest: false, depthWrite: false }));
    tag.center.set(0.5, 0); tag.renderOrder = 30; tag.position.y = 0.5;
    group.add(tag);
    this.tokenRoot.add(group);
    return { id: p.id, piece: p.piece, name: p.name, group, model, color: base, tag, tags, active: false, target: null, from: null, t: 1, dur: 0.2, hop: 0.2, sq: -1, k: 0 };
  }
  removeToken(id) {
    const tk = this.tokens.get(id);
    if (tk) { this.tokenRoot.remove(tk.group); this.tokens.delete(id); }
  }
  // Etiketleri ekranda sabit boyutta tut; siradaki oyuncununki buyuk ve ziplayan.
  updateTags() {
    const hpx = this.container.clientHeight || 600;
    const fov = (this.camera.fov * Math.PI) / 180;
    for (const tk of this.tokens.values()) {
      const active = tk.id === this.current && this.view?.phase !== 'GAME_OVER';
      if (active !== tk.active) { tk.active = active; tk.tag.material.map = active ? tk.tags.a : tk.tags.n; tk.tag.material.needsUpdate = true; }
      const wp = tk.group.position;
      const d = this.camera.position.distanceTo(wp);
      const hh = (active ? 62 : 48) * ((2 * d * Math.tan(fov / 2)) / hpx);
      const asp = tk.tag.material.map.userData.aspect;
      tk.tag.scale.set(hh * asp, hh, 1);
      tk.tag.position.y = 0.46 + (active ? 0.05 + 0.04 * Math.sin(this.pulse * 5) : 0);
    }
    // "piyonu bul": oyuncu kartina gelince piyondan yukari isik huzmesi
    if (this.beam) {
      const left = this.beam.until - performance.now();
      if (left <= 0) { this.beam.mesh.parent?.remove(this.beam.mesh); this.beam = null; }
      else this.beam.mesh.material.opacity = 0.34 + 0.2 * Math.sin(this.pulse * 8);
    }
  }
  highlight(pid, ms = 2800) {
    if (this.beam) { this.beam.mesh.parent?.remove(this.beam.mesh); this.beam = null; }
    const tk = this.tokens.get(pid);
    if (!tk || pid == null) return;
    const col = new THREE.Color(PLAYER_COLORS[pid % PLAYER_COLORS.length]);
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 2.4, 32, 1, true), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    mesh.position.y = 1.2; mesh.renderOrder = 20;
    tk.group.add(mesh);
    this.beam = { mesh, until: performance.now() + ms };
  }
  updateTokens(dt) {
    let moving = false;
    for (const tk of this.tokens.values()) {
      if (tk.t < 1 && tk.target) {
        tk.t = Math.min(1, tk.t + dt / tk.dur);
        const e = tk.t * tk.t * (3 - 2 * tk.t);
        tk.group.position.lerpVectors(tk.from, tk.target, e);
        tk.group.position.y = Math.sin(Math.PI * tk.t) * tk.hop;
        moving = true;
      }
      // merkeze bak
      const p = tk.group.position;
      const yaw = Math.atan2(-p.x, -p.z);
      tk.model.rotation.y = yaw;
    }
    // takip kamerasi
    if (this.rig.follow && this.current != null) {
      const tk = this.tokens.get(this.current);
      if (tk) {
        const p = tk.group.position;
        // tahtanin hangi kenarinda?
        const side = Math.abs(p.x) > Math.abs(p.z) ? (p.x > 0 ? 270 : 90) : p.z < 0 ? 180 : 0;
        this.rig.followTarget = { x: p.x * 0.6, z: p.z * 0.6, yaw: side };
      }
    }
    return moving;
  }

  // ---- zar
  setDice(d) {
    if (!d) { this.dice.forEach((m) => { m.visible = false; }); return; }
    this.dice.forEach((m, i) => { m.visible = true; this.orient(m, d[i], i); });
  }
  orient(mesh, v, i = 0) {
    const q = new THREE.Quaternion();
    const E = new THREE.Euler();
    const t = { 1: [0, 0, 0], 6: [Math.PI, 0, 0], 3: [0, 0, Math.PI / 2], 4: [0, 0, -Math.PI / 2], 2: [-Math.PI / 2, 0, 0], 5: [Math.PI / 2, 0, 0] }[v] || [0, 0, 0];
    q.setFromEuler(E.set(...t));
    const yaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), i ? 0.5 : -0.35);
    mesh.quaternion.copy(yaw.multiply(q));
    mesh.position.y = 0.19;
  }
  rollDice(d) {
    this.diceAnim = { t: 0, dur: 0.9, d, spin: this.dice.map(() => new THREE.Vector3(Math.random() * 14 + 6, Math.random() * 14 + 6, Math.random() * 14 + 6)) };
    this.dice.forEach((m) => { m.visible = true; });
  }
  updateDice(dt) {
    const a = this.diceAnim;
    if (!a) return false;
    a.t += dt / a.dur;
    if (a.t >= 1) { this.diceAnim = null; this.setDice(a.d); return false; }
    this.dice.forEach((m, i) => {
      m.rotation.x += a.spin[i].x * dt; m.rotation.y += a.spin[i].y * dt; m.rotation.z += a.spin[i].z * dt;
      m.position.y = 0.19 + Math.sin(Math.PI * a.t) * 1.1;
      m.position.x = -0.42 + i * 0.84 + Math.sin(a.t * 6 + i) * 0.1 * (1 - a.t);
    });
    return true;
  }

  // ---------------------------------------------------------------- tiklama
  tap(e) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -(((e.clientY - rect.top) / rect.height) * 2 - 1));
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, this.camera);
    const hit = ray.intersectObject(this.boardMesh)[0];
    if (!hit) return;
    const X = hit.point.x * 100 + 600, Y = hit.point.z * 100 + 600;
    const sq = squareAt(X, Y);
    if (sq >= 0) this.onTileClick(sq);
  }

  dispose() {
    this.stop();
    this.ro.disconnect();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
