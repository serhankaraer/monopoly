// Ozellik etkisi simulasyonu: tek ozellik dusuk/yuksek, digerleri 50.
// Kullanim: node packages/ai/tools/sim.js [oyunSayisi=40] [oyuncu=4] [turSiniri=400]
import { createGame, applyAction, netWorth, PROP_SQUARES, GROUPS, SQUARES } from '../../engine/src/index.js';
import { decide } from '../src/decide.js';
import { TRAIT_KEYS, TRAIT_LABELS } from '../src/traits.js';

export function lcg(seed) {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let x = Math.imul(t ^ (t >>> 15), t | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}
const mkBot = (over = {}) => ({ traits: { ...Object.fromEntries(TRAIT_KEYS.map((k) => [k, 50])), ...over }, micro: { favGroup: null, tempo: 0, think: 0.5 } });

const monopolies = (s, pid) => Object.values(GROUPS).filter((g) => g.every((i) => s.props[i].owner === pid)).length;

// Tek oyun; bots[0] incelenen oyuncu. Metrikler seat 0 icin.
export function playGame(seed, bots, turnCap = 400) {
  const n = bots.length;
  const rand = lcg(seed * 977 + 13);
  const memos = bots.map(() => ({}));
  let s = createGame({ players: bots.map((_, i) => ({ name: 'B' + i })), settings: { houseRules: { tradeLock: false } }, seed, now: 0 });
  const m = { builds: 0, props: 0, rail: 0, tradesProp: 0, tradesAcc: 0, tradesResp: 0, tradesRespAcc: 0, counters: 0, paid: 0, paidN: 0, mortgages: 0, forced: 0, buyCount: 0, declines: 0, minCash: Infinity, cashSum: 0, cashN: 0, jailStay: 0, oppMono: 0 };
  let now = 0, steps = 0;
  const snaps = {};
  const snapAt = (t) => {
    if (snaps[t] != null || s.turnNo < t) return;
    const w = s.players.map((p, i) => (p.bankrupt ? 0 : netWorth(s, i)));
    snaps[t] = w[0] / (w.reduce((a, b) => a + b, 0) || 1);
    if (t === 100) { m.mono100 = monopolies(s, 0); let o = 0; for (let i = 1; i < n; i++) o += monopolies(s, i); m.opp100 = o / (n - 1); }
  };
  while (s.phase !== 'GAME_OVER' && steps++ < 60000 && s.turnNo <= turnCap) {
    now += 1500;
    const actor = s.phase === 'TRADE' ? s.trade.to : s.actor;
    const a = decide(s, actor, bots[actor], rand, memos[actor]);
    if (!a) break;
    const before = s;
    const r = applyAction(s, actor, a, { now });
    if (r.error) throw new Error(`gecersiz ${JSON.stringify(a)} ${r.error}`);
    s = r.state;
    if (actor === 0) {
      if (a.type === 'END_TURN') { m.cashSum += s.players[0].cash; m.cashN++; }
      if (a.type === 'BUILD') m.builds++;
      if (a.type === 'MORTGAGE') { m.mortgages++; if (before.phase === 'DEBT') m.forced++; }
      if (a.type === 'BUY') m.buyCount++;
      if (a.type === 'DECLINE_BUY') m.declines++;
      if (a.type === 'TRADE_PROPOSE') m.tradesProp++;
      if (a.type === 'TRADE_ACCEPT') m.tradesRespAcc++;
      if (a.type === 'TRADE_ACCEPT' || a.type === 'TRADE_REJECT' || a.type === 'TRADE_COUNTER') m.tradesResp++;
      if (a.type === 'TRADE_COUNTER') m.counters++;
      if (a.type === 'JAIL_PAY' || a.type === 'JAIL_USE_CARD') m.jailStay--;
      if (before.phase === 'ROLL' && before.players[0].inJail && a.type === 'ROLL') m.jailStay++;
    }
    // muzayede kapanisi: bot kazandiysa odenen / liste fiyati
    if (before.phase === 'AUCTION' && s.phase !== 'AUCTION' && before.auction.highBidder === 0) {
      m.paid += before.auction.high / (SQUARES[before.auction.sq].price * before.settings.mult);
      m.paidN++;
    }
    if (before.phase === 'TRADE' && s.phase !== 'TRADE' && a.type === 'TRADE_ACCEPT' && before.trade.from === 0) m.tradesAcc++;
    if (before.phase === 'TRADE' && s.phase !== 'TRADE' && a.type === 'TRADE_ACCEPT' && before.trade.to === 0) { /* respondent kabul */ }
    snapAt(80); snapAt(100); snapAt(140);
    if (!s.players[0].bankrupt) m.minCash = Math.min(m.minCash, s.players[0].cash);
  }
  const alive = s.players.filter((p) => !p.bankrupt);
  const worth = s.players.map((p, i) => (p.bankrupt ? 0 : netWorth(s, i)));
  const total = worth.reduce((a, b) => a + b, 0) || 1;
  m.props = PROP_SQUARES.filter((i) => s.props[i].owner === 0).length;
  m.rail = [5, 15, 25, 35, 12, 28].filter((i) => s.props[i].owner === 0).length;
  m.mono = monopolies(s, 0);
  for (let i = 1; i < n; i++) m.oppMono += monopolies(s, i);
  m.oppMono /= n - 1;
  m.mono100 ??= m.mono; m.opp100 ??= m.oppMono;
  m.share = worth[0] / total;
  m.s80 = snaps[80] ?? m.share;
  m.s140 = snaps[140] ?? m.share;
  m.win = s.winner === 0 || (s.phase !== 'GAME_OVER' && worth[0] === Math.max(...worth)) ? 1 : 0;
  m.bankrupt = s.players[0].bankrupt ? 1 : 0;
  m.over = s.phase === 'GAME_OVER' ? 1 : 0;
  m.turns = s.turnNo;
  m.avgCash = m.cashN ? m.cashSum / m.cashN / (s.settings.startCash * s.settings.mult) : 0;
  m.minCashRatio = m.minCash === Infinity ? 0 : m.minCash / (s.settings.startCash * s.settings.mult);
  return m;
}

const mean = (xs) => xs.reduce((a, b) => a + b, 0) / (xs.length || 1);
const sd = (xs) => { const u = mean(xs); return Math.sqrt(mean(xs.map((x) => (x - u) ** 2))); };

export function experiment(key, lo, hi, games, players, turnCap, baseTraits = {}) {
  const run = (v) => {
    const out = [];
    for (let g = 1; g <= games; g++) {
      const bots = Array.from({ length: players }, (_, i) => (i === 0 ? mkBot({ ...baseTraits, [key]: v }) : mkBot(baseTraits)));
      out.push(playGame(g, bots, turnCap));
    }
    return out;
  };
  return { lo: run(lo), hi: run(hi) };
}

// Her ozellik icin hangi davranis metrigi izlenir
const FOCUS = {
  cash: ['avgCash', 'forced'],
  risk: ['buyCount', 'paid'],
  liquidation: ['forced', 'bankrupt'],
  setFocus: ['mono100'],
  build: ['builds'],
  railUtil: ['rail'],
  tradeFlex: ['tradesProp', 'tradesAcc'],
  blocking: ['opp100'],
  tactics: ['paid', 'jailStay'],
  consistency: ['bad'],
};

if (process.argv[1] && process.argv[1].endsWith('sim.js')) {
  const games = Number(process.argv[2] || 40);
  const players = Number(process.argv[3] || 4);
  const cap = Number(process.argv[4] || 400);
  const only = process.argv[5];
  const f = (x) => (Math.abs(x) >= 10 ? x.toFixed(1) : x.toFixed(2));
  console.log(`Oyun/ozellik: ${games}, oyuncu: ${players}, tur siniri: ${cap}  (diger ozellikler 50; dusuk=10, yuksek=95)`);
  console.log('ozellik'.padEnd(14), 'payDus', 'payYuk', 'fark ', 'kazDus', 'kazYuk', ' davranis metrikleri (dusuk -> yuksek)');
  for (const k of TRAIT_KEYS) {
    if (only && k !== only) continue;
    const { lo, hi } = experiment(k, 10, 95, games, players, cap);
    const sh = (xs) => mean(xs.map((x) => (x.s80 + x.s140 + x.share) / 3));
    const win = (xs) => mean(xs.map((x) => x.win));
    const sdOf = (xs) => sd(xs.map((x) => x.s140));
    const extra = k === 'consistency' ? `  sapma(s140): ${f(sdOf(lo))}->${f(sdOf(hi))}  bankrupt: ${f(mean(lo.map((x) => x.bankrupt)))}->${f(mean(hi.map((x) => x.bankrupt)))}` : '';
    const beh = FOCUS[k].filter((x) => x !== 'bad').map((mk) => `${mk}: ${f(mean(lo.map((x) => x[mk])))}->${f(mean(hi.map((x) => x[mk])))}`).join('  ') + extra;
    console.log(TRAIT_LABELS[k].padEnd(24).slice(0, 14), f(sh(lo)).padStart(6), f(sh(hi)).padStart(6), (sh(hi) - sh(lo) >= 0 ? '+' : '') + f(sh(hi) - sh(lo)).padStart(5), f(win(lo)).padStart(6), f(win(hi)).padStart(6), ' ', beh);
  }
}
