// Bot karar mantigi: decide(state, oyuncuId, bot, rand, memo) -> eylem | null
// bot: { traits, micro } (ya da yalnizca ozellik nesnesi). Her ozellik sinirli bir araliktaki davranisi etkiler.
import { SQUARES, GROUPS, BASE, PROP_SQUARES, legalActions, validate, nextLiquidation, rentFor } from '../../engine/src/index.js';
import { norm, effective, jit, blunder, roiRel, reserveOf, ownedFraction, groupList, hitProb, alive, clamp01, dangerAhead, needCash } from './model.js';
import { proposeTrade, respondTrade } from './trade.js';

function setProgress(s, pid, sq) {
  const others = groupList(sq).filter((i) => i !== sq);
  return others.length ? others.filter((i) => s.props[i].owner === pid).length / others.length : 0;
}
// Diger tum kareler tek bir rakipte mi (rakip seti tamamlamak uzere)?
function blocksOpponent(s, pid, sq) {
  const others = groupList(sq).filter((i) => i !== sq);
  const owners = new Set(others.map((i) => s.props[i].owner));
  return owners.size === 1 && !owners.has(null) && !owners.has(pid);
}
const favBonus = (P, sq) => (SQUARES[sq].type === 'street' && P.micro.favGroup === SQUARES[sq].group ? 1 : 0);

export function decide(state, pid, bot, rand = Math.random, memo = {}) {
  const legal = legalActions(state, pid);
  if (!legal.length) return null;
  const has = (t) => legal.find((a) => a.type === t);
  const P = norm(bot);
  const E = effective(P, state, memo, rand);
  const me = state.players[pid];
  const R = reserveOf(P, state, E);

  switch (state.phase) {
    case 'BUY': return decideBuy(state, pid, P, E, rand, R, has);
    case 'AUCTION': return decideAuction(state, pid, P, E, rand, R, has);
    case 'DEBT': return decideDebt(state, pid, P, rand, legal);
    case 'TRADE': return respondTrade(state, pid, P, E, rand, legal);
    case 'COMPOSE': return has('TRADE_CLOSE');
    case 'RENT': return decideRent(state, pid, P, rand, legal);
    case 'STAKE': return decideStake(state, pid, P, E, rand, R, has);
    case 'PICK': return decidePick(state, pid, legal);
    case 'ROLL':
    case 'POST': {
      if (state.phase === 'ROLL' && me.inJail) {
        const out = jailPlan(state, pid, P, rand, R, has);
        if (out) return out;
      }
      const m = manage(state, pid, P, E, rand, memo, legal, R);
      if (m) return m;
      return has('ROLL') || has('END_TURN') || null;
    }
    default:
      return null;
  }
}

// ---------------------------------------------------------------- ek kartlar
// Saklanan kira kartini kira nakdin ne kadarini yutuyorsa ona gore kullanir (nakit odakli botlar daha erken kullanir).
function decideRent(s, pid, P, rand, legal) {
  const me = s.players[pid];
  const amt = s.pending.amt;
  const ratio = amt / Math.max(1, me.cash);
  const th = Math.max(0.03, 0.11 - 0.05 * P.t.cash + jit(rand, P, 0.03));
  const free = me.held.find((h) => h.kind === 'rentFree');
  const half = me.held.find((h) => h.kind === 'rentHalf');
  const use = (c) => legal.find((a) => a.type === 'RENT_CARD' && a.id === c.id);
  if (free && ratio >= th * (half ? 1.7 : 1)) return use(free);
  if (half && ratio >= th * 0.7) return use(half);
  if (free && ratio >= th) return use(free);
  return legal.find((a) => a.type === 'RENT_PAY');
}
// Borsa: adil bahis (cift = +, tek = -); riskli botlar nakdin daha buyuk kismini yatirir, rezerv korunur.
function decideStake(s, pid, P, E, rand, R, has) {
  const me = s.players[pid];
  const frac = clamp01(0.01 + 0.14 * E.risk * (1 + 0.5 * jit(rand, P, 0.5)));
  const room = Math.max(0, me.cash - R * 0.8);
  const unit = s.settings.mult * 10;
  const amount = Math.floor(Math.min(me.cash * frac, room) / unit) * unit;
  void has;
  return { type: 'STOCK_BET', amount: Math.max(0, amount) };
}
// Renk grubu secimi: bina ruhsatinda en pahali, yikmada en az binali grup.
function decidePick(s, pid, legal) {
  const opts = legal.filter((a) => a.type === 'PICK_GROUP');
  const score = (g) => {
    const list = GROUPS[g];
    const price = list.reduce((a, i) => a + SQUARES[i].price, 0);
    const built = list.reduce((a, i) => a + s.props[i].houses * SQUARES[i].house, 0);
    return s.pending.kind === 'build' ? price : -built;
  };
  return opts.sort((a, b) => score(b.group) - score(a.group))[0] || null;
}

// ---------------------------------------------------------------- satin alma
function decideBuy(s, pid, P, E, rand, R, has) {
  const { sq, price } = s.buy;
  const q = SQUARES[sq];
  const me = s.players[pid];
  const stage = ownedFraction(s);
  const prog = setProgress(s, pid, sq);
  const completes = q.type !== 'utility' && prog === 1 && groupList(sq).length > 1;
  let d = 0.58 + 0.35 * (E.risk - 0.5); // risk istahi
  if (q.type === 'street') {
    if (completes) d += 0.5 * (0.2 + P.t.setFocus);
    else if (prog > 0) d += 0.6 * P.t.setFocus * prog + 0.02;
    else d += 0.2 * (P.t.setFocus - 0.5);
    d += 0.35 * P.t.tactics * (roiRel(sq) - 1);
  } else {
    d += 0.8 * (P.t.railUtil - 0.5) + (q.type === 'station' && prog > 0 ? 0.2 * P.t.setFocus * prog : 0);
  }
  if (blocksOpponent(s, pid, sq)) d += 1.1 * P.t.blocking;
  d += 0.08 * favBonus(P, sq);
  d += (1 - stage) * 0.12 + 0.1 * (P.micro.tempo < 0 ? -P.micro.tempo * (1 - stage) : P.micro.tempo * stage);
  const after = me.cash - price;
  const Rn = needCash(P, s, pid, R);
  if (after < Rn) d -= ((Rn - after) / Math.max(Rn, 1)) * (0.35 + 0.7 * P.t.cash) * (completes ? 0.4 : 1);
  d += jit(rand, P);
  if (blunder(rand, P)) d = 1 - d;
  return d > 0.5 && has('BUY') ? has('BUY') : has('DECLINE_BUY');
}

// ---------------------------------------------------------------- muzayede
function decideAuction(s, pid, P, E, rand, R, has) {
  const au = s.auction;
  const q = SQUARES[au.sq];
  const m = s.settings.mult;
  const me = s.players[pid];
  const price = q.price * m;
  const inc = BASE.auctionInc * m;
  const prog = setProgress(s, pid, au.sq);
  let max = price * (0.6 + 0.5 * E.risk); // risk: asiri teklif egilimi
  if (q.type === 'street') {
    if (prog === 1) max *= 1 + 0.6 * (0.2 + P.t.setFocus) * 1.4;
    else if (prog > 0) max *= 1 + 0.5 * P.t.setFocus * prog;
    max *= 1 + 0.3 * P.t.tactics * (roiRel(au.sq) - 1);
  } else {
    max *= 0.45 + 1.1 * P.t.railUtil;
  }
  if (blocksOpponent(s, pid, au.sq)) max *= 1 + 0.6 * P.t.blocking;
  max *= 1 + 0.08 * favBonus(P, au.sq);
  max *= 1 + jit(rand, P, 0.3);
  const cap = me.cash - (prog === 1 ? R * 0.1 : needCash(P, s, pid, R * (0.35 + 0.4 * P.t.cash)));
  max = Math.floor(Math.min(max, cap));
  const bid = has('BID');
  if (bid && max >= bid.min) {
    let amount;
    // Taktikci: gerekli en kucuk artisla yukselir ve rakibin nakdini hesaba katar; taktiksiz buyuk adim atar.
    if (blunder(rand, P)) {
      amount = max; // atilgan: tek hamlede tavana cikar
    } else if (rand() < P.t.tactics * 0.9) {
      amount = bid.min;
    } else {
      const step = Math.max(inc, Math.round(((max - (au.high || 0)) * (0.3 + 0.5 * (1 - P.t.tactics))) / inc) * inc);
      amount = Math.min(max, (au.high || 0) + step);
    }
    amount = Math.max(bid.min, Math.min(max, amount));
    if (!validate(s, pid, { type: 'BID', amount })) return { type: 'BID', amount };
  }
  return has('PASS_BID') || null;
}

// ---------------------------------------------------------------- borc
function lossOf(s, a, P, pid) {
  const q = SQUARES[a.sq];
  const pr = s.props[a.sq];
  if (a.type === 'MORTGAGE') {
    const raised = (q.price / 2) * s.settings.mult;
    const list = groupList(a.sq);
    const full = list.every((i) => s.props[i].owner === pid);
    const rent = rentFor(s, a.sq, 7) || q.price * 0.05 * s.settings.mult;
    return (rent * (full ? 3 : 1) + (full ? q.price * s.settings.mult : 0)) / raised;
  }
  const raised = (q.house / 2) * s.settings.mult;
  const delta = (q.rent[pr.houses] - q.rent[pr.houses - 1]) * s.settings.mult;
  return delta / raised;
}
function decideDebt(s, pid, P, rand, legal) {
  const opts = legal.filter((a) => a.type === 'MORTGAGE' || a.type === 'SELL_BUILDING');
  if (!opts.length) return legal.find((a) => a.type === 'DECLARE_BANKRUPT');
  const skill = 0.2 + 0.8 * P.t.liquidation;
  if (!blunder(rand, P) && rand() < skill) {
    // En az gelir kaybettiren, en cok nakit yaratan hamle
    return opts.map((a) => ({ a, l: lossOf(s, a, P, pid) })).sort((x, y) => x.l - y.l)[0].a;
  }
  // Panik: rastgele; ipotekte en pahali mulku secme egilimi (set bozabilir)
  const worst = opts.map((a) => ({ a, l: lossOf(s, a, P, pid) })).sort((x, y) => y.l - x.l)[0].a;
  return rand() < 0.6 ? worst : opts[Math.floor(rand() * opts.length)];
}

// ---------------------------------------------------------------- hapis
function jailPlan(s, pid, P, rand, R, has) {
  const frac = ownedFraction(s);
  const opps = alive(s).filter((p) => p.id !== pid);
  // Rakiplerin gelistirdigi kiralarin toplam riski
  let danger = 0;
  for (const i of PROP_SQUARES) {
    const o = s.props[i].owner;
    if (o != null && o !== pid && !s.props[i].mortgaged) danger += rentFor(s, i, 7) * hitProb(s, pid, i, 0);
  }
  const risky = danger > 6 * s.settings.mult * (opps.length / 3);
  // Taktikci bilgiyle karar verir: tapu bos -> cik; rakipler gelistirmis -> icerde kal. Taktiksiz: yazi tura.
  const informed = rand() < 0.25 + 0.75 * P.t.tactics;
  const wantsOut = informed ? (frac < 0.6 ? true : !risky) : rand() < 0.5;
  if (!wantsOut) return null;
  if (has('JAIL_USE_CARD')) return has('JAIL_USE_CARD');
  const fee = BASE.jailFee * s.settings.mult;
  if (has('JAIL_PAY') && s.players[pid].cash - fee >= R * 0.5) return has('JAIL_PAY');
  return null;
}

// ---------------------------------------------------------------- yonetim
function ownsFullGroup(s, pid, sq) {
  return SQUARES[sq].type === 'street' && GROUPS[SQUARES[sq].group].every((i) => s.props[i].owner === pid);
}
function manage(s, pid, P, E, rand, memo, legal, R) {
  const m = s.settings.mult;
  const me = s.players[pid];
  const t = P.t;

  // 1) Nakit cok azsa tekil mulku ipotek et (esik: borc/ipotek yonetimi).
  const line = (0.02 + 0.1 * (1 - t.liquidation)) * 100 * m;
  if (me.cash < line) {
    const single = legal
      .filter((a) => a.type === 'MORTGAGE' && !ownsFullGroup(s, pid, a.sq))
      .sort((x, y) => SQUARES[x.sq].price - SQUARES[y.sq].price);
    if (single.length) return single[0];
  }

  // 2) Ipotek bozma: yuksek borc yonetimi hizli ve getirisi en yuksek once; dusuk olan cok nakit bekler.
  const unm = legal.filter((a) => a.type === 'UNMORTGAGE');
  if (unm.length) {
    const yieldOf = (sq) => rentFor({ ...s, props: { ...s.props, [sq]: { ...s.props[sq], mortgaged: false } } }, sq, 7);
    const ordered = unm.sort((x, y) => (t.liquidation > 0.5 ? yieldOf(y.sq) - yieldOf(x.sq) : SQUARES[y.sq].price - SQUARES[x.sq].price));
    for (const a of ordered) {
      const cost = Math.ceil((SQUARES[a.sq].price / 2) * 1.1) * m;
      const wantLeft = R * (1.9 - 1.2 * t.liquidation);
      if (me.cash - cost >= wantLeft) return a;
    }
  }

  // 3) Bina: hiz, tur basina adet ve kalan nakit esigi insaat hizina bagli; taktikci getiri/rakip konumuna bakar.
  if (memo.buildTurn !== s.turnNo) { memo.buildTurn = s.turnNo; memo.built = 0; memo.passBuild = rand() < 0.4 - 0.25 * t.build; }
  const cap = 1 + Math.round(t.build * 2);
  const builds = legal.filter((a) => a.type === 'BUILD');
  if (builds.length && memo.built < cap && !memo.passBuild) {
    // Taktikci nakdi gercek riske (onundeki en yuksek kira) gore ayirir; digerleri sabit tampon tutar.
    const flat = R * (1 - 0.4 * t.build);
    const need = needCash(P, s, pid, flat);
    const ranked = builds
      .map((a) => {
        const q = SQUARES[a.sq];
        const h = s.props[a.sq].houses;
        const hit = hitProb(s, pid, a.sq, t.tactics);
        return { a, cost: q.house * m, gain: ((q.rent[h + 1] - q.rent[h]) * hit) / q.house };
      })
      .filter((x) => me.cash - x.cost >= need)
      .sort((x, y) => y.gain - x.gain);
    if (ranked.length) { memo.built++; return ranked[0].a; }
  }
  // Kaldirac: riskli ve insaat odakli botlar tekil mulku ipotekleyip bina parasi cikarir.
  if (!builds.length && !memo.passBuild && (0.7 * t.liquidation + 0.3 * E.risk) * t.build >= 0.35 && memo.built < cap) {
    const full = PROP_SQUARES.some((i) => ownsFullGroup(s, pid, i) && s.props[i].houses < 5 && !s.props[i].mortgaged);
    if (full) {
      const single = legal
        .filter((a) => a.type === 'MORTGAGE' && !ownsFullGroup(s, pid, a.sq))
        .sort((x, y) => SQUARES[x.sq].price - SQUARES[y.sq].price);
      if (single.length && me.cash < 200 * m && memo.lev !== s.turnNo) { memo.lev = s.turnNo; return single[0]; }
    }
  }

  // 4) Takas teklifi
  if (legal.some((a) => a.type === 'TRADE_PROPOSE') && me.cash >= 0 && memo.tradeTurn !== s.turnNo) {
    const tr = proposeTrade(s, pid, P, E, rand, memo);
    if (tr) { memo.tradeTurn = s.turnNo; return tr; }
  }
  return null;
}

export { clamp01 };
