// 2B gorunum: ayni tahta cizimi (BoardArt) + piyon resimleri ve zarlar, tek <canvas> uzerinde.
import { tilePoint, squareAt } from './boardart.js';
import { PLAYER_COLORS } from './util.js';

const SLOTS = [[50, 92], [28, 78], [72, 78], [28, 112], [72, 112], [50, 62]];
const CORNER_SLOTS = [[75, 75], [45, 55], [105, 55], [45, 100], [105, 100], [75, 115]];
const JAIL_SLOTS = [[42, 50], [64, 50], [42, 72], [64, 72], [30, 40], [74, 40]];
const VISIT_SLOTS = [[22, 128], [50, 128], [78, 128], [105, 128], [130, 128], [130, 105]];
const PIPS = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] };

export class View2D {
  constructor(container, art, opts = {}) {
    this.container = container;
    this.art = art;
    this.onTileClick = opts.onTileClick || (() => {});
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'flat';
    container.append(this.canvas);
    this.bg = document.createElement('canvas');
    this.imgs = {};
    this.sig = '';
    this.view = null;
    this.animPos = {};
    this.current = null;
    this.rollT = null;
    this.running = false;
    this.px = 0;
    this.canvas.addEventListener('click', (e) => {
      const r = this.canvas.getBoundingClientRect();
      const x = ((e.clientX - r.left) / r.width) * 1200, y = ((e.clientY - r.top) / r.height) * 1200;
      const sq = squareAt(x, y);
      if (sq >= 0) this.onTileClick(sq);
    });
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(container);
    this.resize();
  }
  resize() {
    const cs = getComputedStyle(this.container);
    const w = (this.container.clientWidth || 600) - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const h = (this.container.clientHeight || 600) - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    const side = Math.max(200, Math.floor(Math.min(w, h) - 12));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.px = Math.floor(side * dpr);
    this.canvas.width = this.canvas.height = this.px;
    this.canvas.style.width = this.canvas.style.height = `${side}px`;
    this.bg.width = this.bg.height = this.px;
    this.sig = '';
    this.draw(true);
  }
  start() { this.running = true; this.draw(true); const loop = () => { if (!this.running) return; this.draw(false); this.raf = requestAnimationFrame(loop); }; this.raf = requestAnimationFrame(loop); }
  stop() { this.running = false; cancelAnimationFrame(this.raf); }
  sprite(piece) {
    if (!this.imgs[piece]) { const im = new Image(); im.src = `/assets/tokens/tok-${piece}-hero.png`; this.imgs[piece] = im; }
    return this.imgs[piece];
  }
  setView(view, animPos = {}, current = null) {
    this.view = view; this.animPos = animPos; this.current = current;
    this.draw(true);
  }
  setDice() {}
  rollDice() { this.rollT = performance.now(); }
  draw(force) {
    const v = this.view;
    const ctx = this.canvas.getContext('2d');
    if (!v || !this.art.img) { return; }
    const sig = JSON.stringify([this.px, v.settings.mult, v.pool, v.players.map((p) => p.name), Object.entries(v.props).map(([k, o]) => [k, o.owner, o.mortgaged, o.houses])]);
    if (sig !== this.sig) {
      this.sig = sig;
      this.art.draw(this.bg.getContext('2d'), this.px, v, { houses: true, pot: true });
    }
    const k = this.px / 1200;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.bg, 0, 0);
    ctx.setTransform(k, 0, 0, k, 0, 0);
    this.dice(ctx, v);
    this.tokens(ctx, v);
    void force;
  }
  dice(ctx, v) {
    if (!v.dice) return;
    const rolling = this.rollT && performance.now() - this.rollT < 700;
    for (let i = 0; i < 2; i++) {
      const val = rolling ? 1 + Math.floor(Math.random() * 6) : v.dice[i];
      const cx = 540 + i * 120, cy = 520, s = 78;
      ctx.save();
      ctx.translate(cx, cy + (rolling ? -Math.abs(Math.sin((performance.now() - this.rollT) / 90)) * 22 : 0));
      ctx.rotate(rolling ? (performance.now() - this.rollT) / 220 + i : i ? 0.12 : -0.1);
      ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.roundRect(-s / 2 + 5, -s / 2 + 7, s, s, 12); ctx.fill();
      ctx.fillStyle = '#dccda5'; ctx.strokeStyle = '#3a2f1c'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.roundRect(-s / 2, -s / 2, s, s, 12); ctx.fill(); ctx.stroke();
      ctx.fillStyle = val === 1 ? '#c2362e' : '#161616';
      for (const [px, py] of PIPS[val]) { ctx.beginPath(); ctx.arc(px * 21, py * 21, val === 1 ? 11 : 7.5, 0, 7); ctx.fill(); }
      ctx.restore();
    }
  }
  highlight(pid, ms = 2800) { this.hl = pid == null ? null : { pid, until: performance.now() + ms }; }
  // Piyonun ustunde oyuncu etiketi
  tag(ctx, p, col, active) {
    const name = p.name.length > 12 ? `${p.name.slice(0, 11)}…` : p.name;
    ctx.font = `800 ${active ? 21 : 18}px Jost, sans-serif`;
    const tw = ctx.measureText((active ? '▶ ' : '') + name).width;
    const w = tw + 36, h = active ? 30 : 26, y = -46 - (active ? 4 + 3 * Math.sin(performance.now() / 180) : 0);
    ctx.fillStyle = active ? 'rgba(48,36,6,.94)' : 'rgba(14,32,24,.9)'; ctx.strokeStyle = active ? '#ffe08a' : col; ctx.lineWidth = active ? 3.5 : 2.5;
    ctx.beginPath(); ctx.roundRect(-w / 2, y - h, w, h, h / 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = col; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(-w / 2 + 16, y - h / 2, 7, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    ctx.fillText((active ? '▶ ' : '') + name, -w / 2 + 28, y - h / 2 + 1);
    ctx.fillStyle = active ? '#ffe08a' : col;
    ctx.beginPath(); ctx.moveTo(-6, y); ctx.lineTo(6, y); ctx.lineTo(0, y + 9); ctx.closePath(); ctx.fill();
  }
  slot(sq, k, inJail) {
    let slots = SLOTS;
    if (sq === 10) slots = inJail ? JAIL_SLOTS : VISIT_SLOTS;
    else if (sq % 10 === 0) slots = CORNER_SLOTS;
    const [lx, ly] = slots[k % slots.length];
    return tilePoint(sq, lx, ly);
  }
  tokens(ctx, v) {
    const byTile = new Map();
    for (const p of v.players) {
      if (p.bankrupt) continue;
      const sq = this.animPos[p.id] ?? p.pos;
      const key = sq === 10 ? `10:${p.inJail}` : sq;
      if (!byTile.has(key)) byTile.set(key, []);
      byTile.get(key).push(p);
    }
    for (const [key, list] of byTile) {
      list.forEach((p, k) => {
        const sq = this.animPos[p.id] ?? p.pos;
        const [x, y] = this.slot(sq, k, p.inJail);
        const col = PLAYER_COLORS[p.id % PLAYER_COLORS.length];
        const cur = p.id === this.current && v.phase !== 'GAME_OVER';
        ctx.save();
        ctx.translate(x, y);
        ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath(); ctx.ellipse(1, 13, 15, 5.5, 0, 0, 7); ctx.fill();
        ctx.fillStyle = col; ctx.strokeStyle = cur ? '#ffe08a' : '#161616'; ctx.lineWidth = cur ? 4 : 2;
        ctx.beginPath(); ctx.ellipse(0, 11, 14.5, 5.5, 0, 0, 7); ctx.fill(); ctx.stroke();
        const im = this.sprite(p.piece || 'silindir');
        if (im.complete && im.naturalWidth) {
          const h = 36, w = (im.naturalWidth / im.naturalHeight) * h;
          ctx.drawImage(im, -w / 2, 11 - h + 4, w, h);
        }
        if (this.hl && this.hl.pid === p.id && performance.now() < this.hl.until) {
          ctx.strokeStyle = col; ctx.lineWidth = 5; ctx.globalAlpha = 0.5 + 0.4 * Math.sin(performance.now() / 110);
          ctx.beginPath(); ctx.arc(0, -6, 34 + 4 * Math.sin(performance.now() / 160), 0, 7); ctx.stroke(); ctx.globalAlpha = 1;
        }
        this.tag(ctx, p, col, cur);
        ctx.restore();
        void key;
      });
    }
  }
  dispose() { this.stop(); this.ro.disconnect(); this.canvas.remove(); }
}
