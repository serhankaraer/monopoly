// Bot modeli: ozelliklerden turetilen parametreler ve bilesik (cok etkenli) mulk degerlemesi.
import { SQUARES, GROUPS, BASE, PROP_SQUARES, STATIONS, UTILITIES, netWorth } from '../../engine/src/index.js';
import { TRAIT_KEYS } from './traits.js';

export const clamp01 = (x) => Math.max(0, Math.min(1, x));

export const NEUTRAL = { traits: Object.fromEntries(TRAIT_KEYS.map((k) => [k, 50])), micro: {} };

// Ham ozellik nesnesi ya da { traits, micro } -> { t: 0..1 olcekli, micro }
export function norm(bot) {
  const b = bot && bot.traits ? bot : { traits: bot || {}, micro: {} };
  const t = {};
  for (const k of TRAIT_KEYS) t[k] = (b.traits[k] ?? 50) / 100;
  return { t, micro: { favGroup: null, tempo: 0, think: 0.5, ...(b.micro || {}) } };
}

// Istikrar: her tur ruh hali kaymasi (risk degerine eklenir) ve karar gurultusu.
export function effective(P, s, memo, rand) {
  if (memo.moodTurn !== s.turnNo) {
    memo.moodTurn = s.turnNo;
    memo.mood = (rand() * 2 - 1) * (1 - P.t.consistency);
  }
  return { ...P.t, risk: clamp01(P.t.risk + 0.35 * (memo.mood || 0)) };
}
export const jit = (rand, P, amp = 0.35) => (rand() * 2 - 1) * (1 - P.t.consistency) * amp;
// Istikrarsiz botlar ara sira bariz hata yapar (iyi karari tersine cevirir). Istikrar 10 -> ~%17, 50 -> ~%7, 90 -> ~%0,6.
export const blunder = (rand, P) => rand() < 0.2 * (1 - P.t.consistency) ** 1.5;

// Sokak getiri orani (3 evli kira / toplam maliyet), ortalamaya gore: taktikci botlar iyi getirili gruplari tercih eder.
const _roi = SQUARES.filter((q) => q.type === 'street').map((q) => q.rent[3] / (q.price + 3 * q.house));
const _roiMean = _roi.reduce((a, b) => a + b, 0) / _roi.length;
export function roiRel(sq) {
  const q = SQUARES[sq];
  return q.type === 'street' ? q.rent[3] / (q.price + 3 * q.house) / _roiMean : 1;
}

export const alive = (s) => s.players.filter((p) => !p.bankrupt);
export const ownedFraction = (s) => PROP_SQUARES.filter((i) => s.props[i].owner != null).length / PROP_SQUARES.length;

export function groupList(sq) {
  const q = SQUARES[sq];
  if (q.type === 'street') return GROUPS[q.group];
  if (q.type === 'station') return STATIONS;
  return UTILITIES;
}
export const groupPrice = (sq) => groupList(sq).reduce((a, i) => a + SQUARES[i].price, 0);

// Nakit rezervi (taban birim x carpan). Nakit ozelligi yukseltir, risk dusurur, erken/gec egilimi hafif kaydirir.
export function reserveOf(P, s, E) {
  const m = s.settings.mult;
  const early = Math.max(0, -P.micro.tempo) * (1 - ownedFraction(s));
  return (0.12 + 0.88 * P.t.cash) * 300 * m * (1.2 - 0.5 * (E ? E.risk : P.t.risk)) * (1.2 - 0.4 * P.t.liquidation) * (1 - 0.2 * early);
}

// Bir oyuncunun (varsayilan: rakipler) bir kareye inme olasiligi: 2 zar toplami dagilimi.
const PMF = [0, 0, 1, 2, 3, 4, 5, 6, 5, 4, 3, 2, 1].map((x) => x / 36);
export function hitProb(s, pid, sq, tactics) {
  const opps = alive(s).filter((p) => p.id !== pid);
  const uniform = opps.length / 40;
  let exact = 0;
  for (const o of opps) {
    const d = (sq - o.pos + 40) % 40;
    exact += d >= 2 && d <= 12 ? PMF[d] : 0;
  }
  // Taktikci: yakin vadeli gercek olasilik, taktiksiz: duz ortalama
  return (1 - tactics) * uniform + tactics * (0.55 * exact + 0.45 * uniform);
}

export function context(s) {
  const stage = ownedFraction(s);
  return { m: s.settings.mult, nOpp: Math.max(1, alive(s).length - 1), H: 10 + 22 * (1 - stage * 0.7), stage };
}

// Sahiplik haritasi: own(sq) -> oyuncu | null
export const ownNow = (s) => (sq) => s.props[sq].owner;
export function ownAfter(s, moves) {
  // moves: Map sq -> yeni sahip
  return (sq) => (moves.has(sq) ? moves.get(sq) : s.props[sq].owner);
}

// Bir oyuncunun portfoy degeri (mulkler, set bonusu, gelir potansiyeli, engelleme degeri).
export function portfolioValue(s, who, own, P, ctx) {
  const { m, nOpp, H } = ctx;
  const t = P.t;
  let total = 0;
  for (const sq of PROP_SQUARES) {
    if (own(sq) !== who) continue;
    const q = SQUARES[sq];
    const pr = s.props[sq];
    const list = groupList(sq);
    const L = list.length;
    const cnt = list.filter((i) => own(i) === who).length;
    const mort = pr.mortgaged ? 0.6 : 1;
    let v = q.price * m * 0.8 * (pr.mortgaged ? 0.65 : 1);
    if (q.type === 'street' && pr.houses > 0) v += q.house * pr.houses * m * 0.85; // uzerindeki binalarin degeri
    let income = 0;
    if (q.type === 'street') {
      const full = cnt === L;
      const buildPot = 2 + Math.floor(t.build * 2);
      const rent = full ? q.rent[Math.max(pr.houses, buildPot)] : pr.houses > 0 ? q.rent[pr.houses] : q.rent[0];
      income = (nOpp / 40) * rent * m * H * mort * (1 + 0.4 * t.tactics * (roiRel(sq) - 1));
      const fav = P.micro.favGroup === q.group ? 1.15 : 1;
      const groupBonus = groupPrice(sq) * m * (0.55 + 0.95 * t.setFocus) * fav;
      const bonusGroup = full ? groupBonus : groupBonus * 0.28 * (cnt / L) ** 2;
      v += bonusGroup / cnt;
    } else if (q.type === 'station') {
      const per = 25 * 2 ** (cnt - 1);
      income = (nOpp / 40) * per * m * H * mort;
      v *= 0.6 + 0.8 * t.railUtil;
      income *= 0.6 + 0.8 * t.railUtil;
    } else {
      const per = (cnt === 2 ? 10 : 4) * 7;
      income = (nOpp / 40) * per * m * H * mort;
      v *= 0.6 + 0.8 * t.railUtil;
      income *= 0.6 + 0.8 * t.railUtil;
    }
    v += income;
    // Engelleme: bu parca rakibin tamamlamak uzere oldugu setin son parcasi mi?
    const opps = alive(s).filter((p) => p.id !== who);
    for (const o of opps) {
      const oc = list.filter((i) => own(i) === o.id).length;
      if (oc === L - 1 && cnt === 1) {
        const weight = q.type === 'street' ? 1 : 0.5;
        v += groupPrice(sq) * m * (0.35 + 0.9 * t.blocking) * 0.55 * weight;
        break;
      }
    }
    total += v;
  }
  return total;
}

export const jailCardValue = (P, m) => 50 * m * (0.5 + 0.8 * P.t.tactics);

function mortgageFee(s, props) {
  const m = s.settings.mult;
  return props.reduce((sum, sq) => sum + (s.props[sq].mortgaged ? Math.ceil(SQUARES[sq].price / 2 / 10) * m : 0), 0);
}

// payer'in, owner'in mulklerinde N tur kira odememesinin yaklasik degeri (tur basina beklenen kira).
function exemptValue(s, payer, owner, turns, ctx) {
  if (!turns) return 0;
  let sum = 0;
  for (const sq of Object.keys(s.props).map(Number)) {
    const pr = s.props[sq];
    if (pr.owner === owner && !pr.mortgaged) sum += rentForSq(s, sq);
  }
  void payer; void ctx;
  return turns * (sum / 40) * 1.1;
}

// "me" icin takas net degeri. inn: bana gelenler, out: benden gidenler.
export function evalTrade(s, me, other, inn, out, P, ctx, E) {
  const m = ctx.m;
  const moves = new Map();
  for (const sq of inn.props || []) moves.set(sq, me);
  for (const sq of out.props || []) moves.set(sq, other);
  const before = portfolioValue(s, me, ownNow(s), P, ctx);
  const after = portfolioValue(s, me, ownAfter(s, moves), P, ctx);
  const fee = mortgageFee(s, inn.props || []);
  const cashIn = inn.cash || 0;
  const cashOut = (out.cash || 0) + fee;
  const mePl = s.players[me];
  const R = reserveOf(P, s, E);
  const pen = (c) => Math.max(0, R - c) * (0.3 + 0.9 * P.t.cash);
  const liq = pen(mePl.cash) - pen(mePl.cash + cashIn - cashOut);
  const jail = ((inn.jailCards || 0) - (out.jailCards || 0)) * jailCardValue(P, m);
  // Kira muafiyeti: inn.exempt -> ben rakibin mulklerinde, out.exempt -> rakip benim mulklerimde kira odemez.
  const exemptVal = exemptValue(s, me, other, inn.exempt || 0, ctx) - exemptValue(s, other, me, out.exempt || 0, ctx);
  const propDelta = after - before;
  const outTotal = Math.max(0, before - portfolioValue(s, me, ownAfter(s, new Map([...moves].filter(([, o]) => o !== me))), P, ctx)) + cashOut + Math.max(0, -jail) + exemptValue(s, other, me, out.exempt || 0, ctx);
  const net = propDelta + cashIn - cashOut + liq + jail + exemptVal;
  return { net, outTotal, propDelta };
}

// Rakibin (veya benim) net degerlenme sirasi: en zengin oyuncu mu?
export function isLeader(s, pid) {
  const best = alive(s).reduce((b, p) => (netWorth(s, p.id) > netWorth(s, b) ? p.id : b), alive(s)[0].id);
  return best === pid;
}
export { BASE };

// Onumdeki 12 kare icindeki en yuksek rakip kirasi (taktikci botlar nakdi buna gore planlar).
export function dangerAhead(s, pid) {
  const me = s.players[pid];
  let danger = 0;
  for (let d = 2; d <= 12; d++) {
    const sq = (me.pos + d) % 40;
    const pr = s.props[sq];
    if (pr && pr.owner != null && pr.owner !== pid && !pr.mortgaged) danger = Math.max(danger, rentForSq(s, sq));
  }
  return danger;
}
function rentForSq(s, sq) {
  const q = SQUARES[sq];
  const pr = s.props[sq];
  const m = s.settings.mult;
  if (q.type === 'street') {
    const full = GROUPS[q.group].every((i) => s.props[i].owner === pr.owner);
    return (pr.houses > 0 ? q.rent[pr.houses] : q.rent[0] * (full ? 2 : 1)) * m;
  }
  if (q.type === 'station') return 25 * 2 ** (STATIONS.filter((i) => s.props[i].owner === pr.owner).length - 1) * m;
  return 7 * (UTILITIES.every((i) => s.props[i].owner === pr.owner) ? 10 : 4) * m;
}

// Gerekli nakit tamponu: sabit rezerv; taktikci gercek riske (onundeki en yuksek kira) gore ayirir.
export function needCash(P, s, pid, flat) {
  const t = P.t.tactics;
  return (1 - t) * flat + t * Math.max(0.35 * flat, dangerAhead(s, pid) * 1.05);
}
