// Takas algoritmasi: butuncul degerleme (set tamamlama, gelir potansiyeli, engelleme, nakit/likidite,
// ipotek ucreti, Kodes karti, oyun evresi, lider cezasi) + ozelliklere bagli pazarlik.
import { SQUARES, GROUPS, STATIONS, UTILITIES, MAX_COUNTERS, validate, netWorth } from '../../engine/src/index.js';
import { NEUTRAL, norm, context, evalTrade, reserveOf, jit, blunder, alive, groupList } from './model.js';

const NP = norm(NEUTRAL);
const items = (x) => ({ cash: x?.cash || 0, props: [...(x?.props || [])], jailCards: x?.jailCards || 0, exempt: x?.exempt || 0 });
const LISTS = [...Object.values(GROUPS), STATIONS, UTILITIES];

// Karsi tarafin (ortalama bir oyuncu gibi) bu takasi nasil gorecegi.
function theirNet(s, them, me, giveToThem, getFromThem, ctx) {
  return evalTrade(s, them, me, giveToThem, getFromThem, NP, ctx, null);
}

// Rakibin kabul sinirina gore en kucuk nakit tutari (ikili arama). dir: 'pay' -> ben oderim.
function solveCash(s, me, them, give, get, ctx, cap) {
  const f = (c) => {
    const g = { ...give, cash: c };
    const r = theirNet(s, them, me, g, get, ctx);
    return r.net - -0.01 * r.outTotal; // karsi tarafin sinir degeri (orta esneklik)
  };
  if (f(cap) < 0) return null;
  let lo = 0, hi = cap;
  if (f(0) >= 0) return 0;
  for (let i = 0; i < 14; i++) {
    const mid = (lo + hi) / 2;
    if (f(mid) >= 0) hi = mid; else lo = mid;
  }
  return Math.ceil(hi);
}

// Gelen teklif karari: TRADE_ACCEPT | TRADE_REJECT | TRADE_COUNTER
export function respondTrade(s, pid, P, E, rand, legal) {
  const t = s.trade;
  const accept = legal.find((a) => a.type === 'TRADE_ACCEPT');
  const reject = legal.find((a) => a.type === 'TRADE_REJECT');
  if (!accept) return reject;
  const ctx = context(s);
  const m = ctx.m;
  const inn = items(t.give);
  const out = items(t.get);
  const r = evalTrade(s, pid, t.from, inn, out, P, ctx, E);
  const flex = P.t.tradeFlex;
  const needMargin = (0.12 - 0.26 * flex) * r.outTotal;
  let net = r.net + jit(rand, P, 0.2) * r.outTotal * 0.5 + (rand() * 2 - 1) * (1 - P.t.tactics) * 0.15 * r.outTotal; // taktik: deger olcme hassasiyeti
  // Lider cezasi: karsi tarafa buyuk fayda saglayan takas, engelleyici botlarda daha zor kabul edilir.
  const them = theirNet(s, t.from, pid, out, inn, ctx);
  if (them.net > 0) {
    const richest = alive(s).reduce((b, p) => (netWorth(s, p.id) > netWorth(s, b) ? p.id : b), alive(s)[0].id) === t.from;
    net -= them.net * (richest ? 0.08 + 0.35 * P.t.blocking : 0.03 + 0.18 * P.t.blocking);
  }
  const ok = net >= needMargin;
  if (blunder(rand, P)) return ok ? reject : accept; // dikkatsiz karar
  if (ok) return accept;

  // Karsi teklif: esnek botlar kucuk bir eksigi nakitle kapatmayi dener.
  const counters = t.counters || 0;
  const cc = legal.find((a) => a.type === 'TRADE_COUNTER');
  if (cc && flex >= 0.3 && counters < MAX_COUNTERS && rand() < (0.3 + 0.7 * flex) * 0.75 ** counters) {
    let deficit = needMargin - net;
    if (deficit > 0 && deficit <= 0.6 * Math.max(r.outTotal, 1)) {
      const give = items(t.get);
      const get = items(t.give);
      const cut = Math.min(deficit, give.cash);
      give.cash -= Math.floor(cut);
      deficit -= cut;
      if (deficit > 0) get.cash += Math.ceil(deficit * 1.02);
      const act = { type: 'TRADE_COUNTER', to: t.from, give, get };
      if (!validate(s, pid, act)) {
        const chk = evalTrade(s, pid, t.from, get, give, P, ctx, E);
        if (chk.net >= needMargin * 0.98) return act;
      }
    }
  }
  return reject;
}

function candidates(s, pid, P) {
  const out = [];
  const t = P.t;
  const me = s.players[pid];
  const maxMiss = 1 + (t.setFocus > 0.55 || t.tradeFlex > 0.6 ? 1 : 0);
  for (const list of LISTS) {
    const mine = list.filter((i) => s.props[i].owner === pid);
    const missing = list.filter((i) => s.props[i].owner !== pid);
    if (!mine.length || !missing.length || missing.length > maxMiss || missing.length > list.length - 1) continue;
    const owners = new Set(missing.map((i) => s.props[i].owner));
    if (owners.size !== 1 || owners.has(null)) continue;
    const o = [...owners][0];
    if (s.players[o].bankrupt) continue;
    out.push({ kind: 'complete', to: o, get: { props: missing } });
    // Takasli teklif: rakibin eksik oldugu bir parcami verebilirim
    if (t.tradeFlex >= 0.35) {
      for (const l2 of LISTS) {
        if (l2 === list) continue;
        const miss2 = l2.filter((i) => s.props[i].owner !== o);
        const mine2 = l2.filter((i) => s.props[i].owner === pid);
        if (miss2.length === 1 && mine2.includes(miss2[0]) && l2.filter((i) => s.props[i].owner === o).length === l2.length - 1) {
          out.push({ kind: 'swap', to: o, get: { props: missing }, give: { props: [miss2[0]] } });
        }
      }
    }
  }
  // Sikismis rakipten ipotekli mulk almak (taktikci)
  if (t.tactics >= 0.45) {
    for (const o of alive(s)) {
      if (o.id === pid) continue;
      const lowCash = o.cash < 0.35 * s.settings.startCash * s.settings.mult;
      if (!lowCash) continue;
      for (const sq of Object.keys(s.props).map(Number)) {
        if (s.props[sq].owner === o.id && s.props[sq].mortgaged) out.push({ kind: 'distress', to: o.id, get: { props: [sq] } });
      }
    }
  }
  // Nakit sikismasinda artik mulk satmak (borc/ipotek yonetimi yuksek botlar ipotek yerine satar)
  if (t.liquidation > 0.4 && me.cash < reserveOf(P, s, null) * 0.5) {
    for (const sq of Object.keys(s.props).map(Number)) {
      if (s.props[sq].owner !== pid || s.props[sq].mortgaged) continue;
      const list = groupList(sq);
      if (list.filter((i) => s.props[i].owner === pid).length >= 2) continue;
      const buyers = alive(s).filter((p) => p.id !== pid && p.cash > SQUARES[sq].price * s.settings.mult);
      if (buyers.length) out.push({ kind: 'sell', to: buyers.sort((a, b) => b.cash - a.cash)[0].id, give: { props: [sq] } });
    }
  }
  return out;
}

// Bir adayi fiyatlandir; gecerli ve kendime yararliysa teklif dondur.
function priceCandidate(s, pid, P, E, cand, ctx, rand) {
  const m = ctx.m;
  const me = s.players[pid];
  const them = cand.to;
  const flex = P.t.tradeFlex;
  const R = reserveOf(P, s, E);
  const feasible = Math.max(0, me.cash - R * (cand.kind === 'complete' ? 0.15 : 0.35));
  let give = items(cand.give);
  const get = items(cand.get);
  if (cand.kind === 'sell') {
    // Satis: alicinin degerine yakin nakit iste
    const them0 = theirNet(s, them, pid, { cash: 0, props: [], jailCards: 0 }, give, ctx);
    void them0;
    const buyer = s.players[them];
    let lo = 0, hi = Math.min(buyer.cash, SQUARES[give.props[0]].price * m * 1.6);
    const f = (c) => { const r = theirNet(s, them, pid, give, { cash: c, props: [], jailCards: 0 }, ctx); return r.net - -0.01 * r.outTotal; };
    if (f(0) < 0) return null;
    for (let i = 0; i < 14; i++) { const mid = (lo + hi) / 2; if (f(mid) >= 0) lo = mid; else hi = mid; }
    const ask = Math.floor(lo * (1.0 - 0.1 * flex));
    const act = { type: 'TRADE_PROPOSE', to: them, give, get: { cash: ask, props: [], jailCards: 0 } };
    if (ask <= 0 || validate(s, pid, act)) return null;
    return act;
  }
  const solve = (g) => solveCash(s, pid, them, g, get, ctx, Math.min(feasible + 1, s.players[pid].cash));
  let cash = solve(give);
  // Nakit yetmezse esnek botlar paketle: kendi artik mulkunu ekler
  if ((cash == null || cash > feasible) && flex >= 0.35) {
    const sweets = Object.keys(s.props).map(Number).filter((sq) => {
      if (s.props[sq].owner !== pid || give.props.includes(sq) || get.props.includes(sq)) return false;
      const list = groupList(sq);
      return list.filter((i) => s.props[i].owner === pid).length < 2;
    });
    for (const sw of sweets) {
      const g2 = { ...give, props: [...give.props, sw] };
      const c2 = solve(g2);
      if (c2 != null && c2 <= feasible) { give = g2; cash = c2; break; }
    }
  }
  if (cash == null) return null;
  cash = Math.round(cash * (0.82 + 0.36 * flex) * (1 + (1 - P.t.tactics) * 0.25)); // taktiksiz bot gereginden fazla oder
  if (cash > feasible) cash = Math.floor(feasible);
  give = { ...give, cash };
  const act = { type: 'TRADE_PROPOSE', to: them, give, get };
  if (validate(s, pid, act)) return null;
  const mine = evalTrade(s, pid, them, get, give, P, ctx, E);
  if (mine.net < 0.04 * Math.max(mine.outTotal, 1)) return null;
  // Kendi lehime olsa da rakibin kabul edebilecegi bir teklif mi?
  const th = theirNet(s, them, pid, give, get, ctx);
  if (th.net < -0.25 * th.outTotal && flex > 0.5) return null;
  return act;
}

export function proposeTrade(s, pid, P, E, rand, memo) {
  const t = P.t;
  memo.tried ||= {};
  const p = 0.04 + 0.45 * t.tradeFlex ** 1.2 + 0.2 * t.setFocus;
  if (rand() > p) return null;
  const ctx = context(s);
  const cands = candidates(s, pid, P).filter((c) => {
    const key = `${c.to}:${c.kind}:${(c.get?.props || []).join(',')}:${(c.give?.props || []).join(',')}`;
    return !(memo.tried[key] != null && s.turnNo - memo.tried[key] < 12);
  });
  const prio = { complete: 0, swap: 1, distress: 2, sell: 3 };
  cands.sort((a, b) => prio[a.kind] - prio[b.kind]);
  for (const c of cands.slice(0, 6)) {
    const key = `${c.to}:${c.kind}:${(c.get?.props || []).join(',')}:${(c.give?.props || []).join(',')}`;
    memo.tried[key] = s.turnNo;
    const act = priceCandidate(s, pid, P, E, c, ctx, rand);
    if (act) return act;
  }
  return null;
}
