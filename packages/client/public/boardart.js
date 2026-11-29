// Tahta resmi: sabit taban (SVG, tutarsiz) + dinamik katman (fiyatlar, sahip boyasi, ipotek, ev/otel, havuz).
// Hem 3B doku (4096) hem 2B gorunum ayni cizimi kullanir.
import { SQUARES, BASE } from '/shared/data.js';
import { fmt } from '/shared/util.js';
import { PLAYER_COLORS } from './util.js';

export const INK = '#161616';
const trUpper = (s) => s.replace(/i/g, 'İ').replace(/ı/g, 'I').toUpperCase();

// Kare yerel koordinatlarini (100x150 | kose 150x150) tahta koordinatina ceviren donusum
export function tileTransform(i) {
  if (i === 0) return [1, 0, 0, 1, 1050, 1050];
  if (i === 10) return [1, 0, 0, 1, 0, 1050];
  if (i === 20) return [1, 0, 0, 1, 0, 0];
  if (i === 30) return [1, 0, 0, 1, 1050, 0];
  if (i < 10) return [1, 0, 0, 1, 1050 - i * 100, 1050];
  if (i < 20) return [0, 1, -1, 0, 150, 1050 - (i - 10) * 100]; // rotate(90)
  if (i < 30) return [-1, 0, 0, -1, 150 + (i - 20) * 100, 150]; // rotate(180) + kaydirma
  return [0, -1, 1, 0, 1050, 150 + (i - 30) * 100]; // rotate(270)
}
// Yerel (lx, ly) -> tahta (x, y)
export function tilePoint(i, lx, ly) {
  if (i === 0) return [1050 + lx * 1.5, 1050 + ly];
  if (i === 10) return [lx * 1.5, 1050 + ly];
  if (i === 20) return [lx * 1.5, ly];
  if (i === 30) return [1050 + lx * 1.5, ly];
  if (i < 10) return [1050 - i * 100 + lx, 1050 + ly];
  if (i < 20) return [150 - ly, 1050 - (i - 10) * 100 + lx];
  if (i < 30) return [150 + (i - 20) * 100 - lx, 150 - ly];
  return [1050 + ly, 150 + (i - 30) * 100 - lx];
}
// Tahta koordinati -> kare indeksi (yoksa -1)
export function squareAt(x, y) {
  if (x < 0 || y < 0 || x > 1200 || y > 1200) return -1;
  const col = x < 150 ? 0 : x >= 1050 ? 10 : Math.floor((x - 150) / 100) + 1;
  const row = y < 150 ? 0 : y >= 1050 ? 10 : Math.floor((y - 150) / 100) + 1;
  if (row === 10) return col === 10 ? 0 : 10 - col; // alt sira: sagdan sola 0..10
  if (col === 0) return 10 + (10 - row); // sol sutun: alttan uste
  if (row === 0) return 20 + col; // ust sira: soldan saga
  if (col === 10) return 30 + row; // sag sutun: ustten alta
  return -1;
}

const GROUP_BAND = 34;

export class BoardArt {
  constructor() {
    this.img = null;
    this.ready = this.load();
  }
  async load() {
    try { await Promise.all([document.fonts.load('700 20px Jost'), document.fonts.load('900 20px Jost'), document.fonts.load('700 20px Poppins')]); } catch { /* */ }
    const img = new Image();
    img.src = '/assets/board-base.svg';
    await img.decode();
    this.img = img;
  }

  // ctx: hedef baglam; px: kenar uzunlugu (piksel); view: oyun gorunumu; opts: { houses, pot }
  draw(ctx, px, view, opts = {}) {
    const k = px / 1200;
    ctx.save();
    ctx.setTransform(k, 0, 0, k, 0, 0);
    ctx.clearRect(0, 0, 1200, 1200);
    if (this.img) ctx.drawImage(this.img, 0, 0, 1200, 1200);
    if (view) {
      const mult = view.settings.mult;
      for (let i = 0; i < 40; i++) this.tileLayer(ctx, i, view, mult, opts);
      this.center(ctx, view, mult, opts);
      this.cornerGo(ctx, mult);
    }
    ctx.restore();
  }

  text(ctx, str, x, y, size, weight = 700, color = INK, maxW = 0) {
    let s = size;
    ctx.font = `${weight} ${s}px Jost, Poppins, Arial, sans-serif`;
    if (maxW) {
      const w = ctx.measureText(str).width;
      if (w > maxW) { s = (size * maxW) / w; ctx.font = `${weight} ${s}px Jost, Poppins, Arial, sans-serif`; }
    }
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(str, x, y);
  }

  cornerGo(ctx, mult) {
    ctx.save();
    ctx.translate(1050 + 75, 1050 + 75);
    ctx.rotate(-Math.PI / 4);
    this.text(ctx, `${fmt(BASE.salary * mult)} MAAŞ AL`, 0, -19, 10.5, 700, INK, 96);
    ctx.restore();
  }

  tileLayer(ctx, i, view, mult, opts) {
    const q = SQUARES[i];
    const m = tileTransform(i);
    ctx.save();
    ctx.transform(m[0], m[1], m[2], m[3], m[4], m[5]);
    const pr = view.props[i];
    if (q.type === 'tax') {
      this.text(ctx, `${fmt(q.amount * mult)} ÖDE`, 50, 138, 11.5, 700, INK, 90);
    } else if (pr) {
      const owner = pr.owner != null ? view.players[pr.owner] : null;
      if (owner) {
        ctx.fillStyle = PLAYER_COLORS[owner.id % PLAYER_COLORS.length];
        ctx.fillRect(0, 112, 100, 38);
        ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.strokeRect(0, 112, 100, 38);
        this.text(ctx, trUpper(owner.name), 50, 137, 14, 700, '#fff', 86);
      } else {
        this.text(ctx, fmt(q.price * mult), 50, 138, 14.5, 700, INK, 90);
      }
      if (opts.houses && q.type === 'street' && pr.houses) this.houses(ctx, pr.houses);
      if (pr.mortgaged) this.mortgage(ctx);
    }
    ctx.restore();
  }

  mortgage(ctx) {
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, 100, 150); ctx.clip();
    ctx.fillStyle = 'rgba(30,30,30,.42)'; ctx.fillRect(0, 0, 100, 150);
    ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 5;
    for (let x = -150; x < 150; x += 16) { ctx.beginPath(); ctx.moveTo(x, 150); ctx.lineTo(x + 150, 0); ctx.stroke(); }
    ctx.translate(50, 78); ctx.rotate(-0.35);
    ctx.fillStyle = '#b3201a'; ctx.fillRect(-46, -13, 92, 26);
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.strokeRect(-46, -13, 92, 26);
    this.text(ctx, 'İPOTEKLİ', 0, 7, 17, 900, '#fff', 84);
    ctx.restore();
  }

  houses(ctx, n) {
    const edge = (path) => { ctx.strokeStyle = INK; ctx.lineWidth = 1.3; ctx.stroke(path); };
    if (n === 5) {
      ctx.fillStyle = '#d8332a'; ctx.fillRect(34, 11, 32, 17); ctx.strokeStyle = INK; ctx.lineWidth = 1.5; ctx.strokeRect(34, 11, 32, 17);
      const roof = new Path2D('M32 12 L50 3.5 L68 12 Z'); ctx.fillStyle = '#a8231c'; ctx.fill(roof); edge(roof);
      ctx.fillStyle = '#ffe6e2'; ctx.fillRect(40, 16, 5, 5); ctx.fillRect(55, 16, 5, 5);
      return;
    }
    for (let h = 0; h < n; h++) {
      const x = 50 - n * 11 + h * 22 + 1;
      ctx.fillStyle = '#34b556'; ctx.fillRect(x, 12, 18, 14); ctx.strokeStyle = INK; ctx.lineWidth = 1.4; ctx.strokeRect(x, 12, 18, 14);
      const roof = new Path2D(`M${x - 2} 13 L${x + 9} 5 L${x + 20} 13 Z`); ctx.fillStyle = '#1d8c3c'; ctx.fill(roof); edge(roof);
    }
  }

  // Orta alan: serbest park havuzu etiketi; 2B'de banknot yigini da cizilir.
  center(ctx, view, mult, opts) {
    const pool = view.pool || 0;
    const jackpot = view.settings.houseRules?.freeParkingJackpot;
    if (opts.pot) this.potBills(ctx, pool, mult);
    const label = jackpot ? (pool > 0 ? fmt(pool) : '0 ₺') : '';
    if (jackpot) {
      ctx.save();
      ctx.fillStyle = '#17402e'; const w = 250, h = 58, x = 600 - w / 2, y = 925;
      ctx.beginPath(); ctx.roundRect(x, y, w, h, 14); ctx.fill();
      ctx.strokeStyle = '#e8c35a'; ctx.lineWidth = 3; ctx.stroke();
      this.text(ctx, 'OTOPARK HAVUZU', 600, y + 20, 15, 700, '#bfe3cc', 220);
      this.text(ctx, label, 600, y + 47, 27, 900, '#ffe08a', 230);
      ctx.restore();
    }
  }

  potBills(ctx, pool, mult) {
    if (pool <= 0) return;
    const notes = [['#e4eaf0', 1], ['#f2bfd6', 5], ['#f6e59a', 10], ['#b8dfb8', 20], ['#a6c2ec', 50], ['#efd0ad', 100], ['#f3b487', 500]];
    const count = Math.min(6, 1 + Math.floor(Math.log10(1 + pool / (mult * 5))));
    for (let k = 0; k < count; k++) {
      const [col, base] = notes[Math.min(notes.length - 1, 2 + k % 5)];
      ctx.save(); ctx.translate(600 + (k - 2) * 6, 780 - k * 12); ctx.rotate([-0.12, 0.09, -0.05, 0.07, -0.09, 0.04][k]);
      ctx.fillStyle = col; ctx.strokeStyle = '#4a5a4a'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.roundRect(-88, -46, 176, 92, 6); ctx.fill(); ctx.stroke();
      this.text(ctx, fmt(base * mult), 0, 7, 21, 700, '#2b3a2b', 150);
      ctx.restore();
    }
  }
}
