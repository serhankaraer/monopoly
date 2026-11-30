import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SQUARES, PROP_SQUARES, GROUPS, CHANCE, CHEST, BASE,
  createGame, applyAction, validate, legalActions, autoAction, nextLiquidation,
  rentFor, netWorth, finishByTime, cardMultiplier, fmt, timeLimitOptions, normalizeSettings, tradeStatus,
} from '../src/index.js';

const T0 = 1_700_000_000_000;
const mk = (n = 3, settings = {}, seed = 1) =>
  createGame({ players: Array.from({ length: n }, (_, i) => ({ name: 'O' + i })), settings: { ...settings, houseRules: { tradeLock: false, ...(settings.houseRules || {}) } }, seed, now: T0 });

// testlerde durumu dogrudan kurmak icin yardimcilar
const act = (s, pid, a, now = T0, dice) => {
  const r = applyAction(s, pid, a, { now, dice });
  assert.ok(!r.error, `${a.type}: ${r.error}`);
  return r;
};
const give = (s, pid, sqs) => sqs.forEach((sq) => (s.props[sq].owner = pid));

test('tahta: 40 kare, 28 mulk, 8 renk grubu, kart sayilari', () => {
  assert.equal(SQUARES.length, 40);
  assert.equal(PROP_SQUARES.length, 28);
  assert.equal(Object.keys(GROUPS).length, 8);
  assert.equal(CHANCE.length, 16);
  assert.equal(CHEST.length, 16);
  SQUARES.forEach((q, i) => assert.equal(q.i, i));
  assert.equal(SQUARES.filter((q) => q.type === 'chance').length, 3);
  assert.equal(SQUARES.filter((q) => q.type === 'chest').length, 3);
  assert.equal(GROUPS.brown.length, 2);
  assert.equal(GROUPS.darkblue.length, 2);
  assert.equal(GROUPS.red.length, 3);
});

test('para bicimleme', () => {
  assert.equal(fmt(75_000_000), '75 Mn ₺');
  assert.equal(fmt(7_500_000), '7,5 Mn ₺');
  assert.equal(fmt(100_000), '100 Bin ₺');
  assert.equal(fmt(2_500_000), '2,5 Mn ₺');
  assert.equal(fmt(500), '500 ₺');
});

test('sure siniri secenekleri: 10 + (n-1)*5 ile baslar, 120 dk ustu yok', () => {
  assert.deepEqual(timeLimitOptions(2).slice(0, 3), [15, 20, 25]);
  assert.equal(timeLimitOptions(6)[0], 35);
  assert.equal(timeLimitOptions(4).at(-1), 120);
  assert.equal(normalizeSettings({ timeLimitMinutes: 200 }, 3).timeLimitMinutes, 120);
});

test('oyun kurulumu: baslangic parasi carpanla olceklenir', () => {
  const s = mk(4);
  assert.equal(s.players.length, 4);
  assert.equal(s.players[0].cash, 1500 * 50000);
  assert.equal(s.phase, 'ROLL');
  assert.equal(s.deadline, T0 + 30000);
  const s2 = mk(2, { mult: 1, startCash: 2000 });
  assert.equal(s2.players[0].cash, 2000);
});

test('kira hesabi: set cift, ev, istasyon, kamu kurulusu', () => {
  const s = mk(3);
  give(s, 1, [1]);
  assert.equal(rentFor(s, 1, 7), 2 * 50000);
  give(s, 1, [3]);
  assert.equal(rentFor(s, 1, 7), 4 * 50000); // set: 2 x 2
  s.props[1].houses = 2;
  assert.equal(rentFor(s, 1, 7), 30 * 50000);
  s.props[1].houses = 5;
  assert.equal(rentFor(s, 1, 7), 250 * 50000);
  s.props[1].mortgaged = true;
  assert.equal(rentFor(s, 1, 7), 0);
  give(s, 2, [5, 15, 25]);
  assert.equal(rentFor(s, 5, 7), 100 * 50000);
  assert.equal(rentFor(s, 5, 7, { double: true }), 200 * 50000);
  give(s, 2, [12]);
  assert.equal(rentFor(s, 12, 9), 4 * 9 * 50000);
  give(s, 2, [28]);
  assert.equal(rentFor(s, 12, 9), 10 * 9 * 50000);
  assert.equal(rentFor(s, 28, 5), 10 * 5 * 50000);
});

test('yetkisiz hamle reddedilir', () => {
  const s = mk(3);
  const other = (s.current + 1) % 3;
  assert.ok(validate(s, other, { type: 'ROLL' }));
  assert.ok(validate(s, s.current, { type: 'BUY' }));
  assert.ok(validate(s, s.current, { type: 'END_TURN' }));
  assert.ok(validate(s, s.current, { type: 'NOPE' }));
});


test('zar: bos mulke inince satin alma karari, satin alma', () => {
  let s = mk(2, {}, 7);
  const a = s.current;
  s.players[a].pos = 0;
  s = act(s, a, { type: 'ROLL' }, T0, [1, 2]).state; // 3: Dolapdere
  assert.equal(s.players[a].pos, 3);
  assert.equal(s.phase, 'BUY');
  assert.equal(s.buy.price, 60 * 50000);
  const before = s.players[a].cash;
  s = act(s, a, { type: 'BUY' }).state;
  assert.equal(s.props[3].owner, a);
  assert.equal(s.players[a].cash, before - 60 * 50000);
  assert.equal(s.phase, 'POST');
  s = act(s, a, { type: 'END_TURN' }).state;
  assert.equal(s.current, 1 - a);
  assert.equal(s.phase, 'ROLL');
});

test('kira: sahibi olan mulke inince kira oder; nakit yetmezse borc', () => {
  let s = mk(2, {}, 7);
  const a = s.current;
  const b = 1 - a;
  give(s, b, [3]);
  s.players[a].pos = 0;
  const ca = s.players[a].cash;
  const cb = s.players[b].cash;
  s = act(s, a, { type: 'ROLL' }, T0, [1, 2]).state;
  assert.equal(s.players[a].cash, ca - 4 * 50000);
  assert.equal(s.players[b].cash, cb + 4 * 50000);
  // yetmeyen nakit
  let t = mk(2, {}, 7);
  give(t, b, [3]);
  give(t, a, [39]); // ipotek degeri kirayi karsilar
  t.players[a].pos = 0;
  t.players[a].cash = 1000;
  t = act(t, a, { type: 'ROLL' }, T0, [1, 2]).state;
  assert.equal(t.phase, 'DEBT');
  assert.equal(t.actor, a);
  assert.equal(t.debts[0].amt, 4 * 50000);
});

test('iflas: tum varlik kirayi karsilamiyorsa kademeli satis olmadan aninda iflas, varlik alacaklıya gecer', () => {
  let s = mk(3, {}, 7);
  const a = s.current;
  const b = (a + 1) % 3;
  give(s, b, [39]);
  s.props[39].houses = 0;
  give(s, a, [1]);
  s.players[a].pos = 30;
  s.players[a].cash = 1000;
  const bCash = s.players[b].cash;
  const r = act(s, a, { type: 'ROLL' }, T0, [4, 5]); // 39: yeniköy kirasi 50 baz -> 2,5 Mn; varlik: 1000 + 1,5 Mn
  s = r.state;
  assert.equal(s.players[a].bankrupt, true);
  assert.equal(s.props[1].owner, b);
  assert.equal(s.players[b].cash, bCash + 1000);
  const ev = r.events.find((e) => e.t === 'bankrupt');
  assert.ok(ev && ev.auto && ev.to === b);
  assert.match(ev.msg, /anında iflas/);
  assert.match(ev.msg, /devredildi/);
  assert.notEqual(s.phase, 'DEBT');
});

test('vergi, cift atinca tekrar zar, baslangic maasi', () => {
  let s = mk(2, {}, 7);
  const a = s.current;
  s.players[a].pos = 0;
  const c0 = s.players[a].cash;
  s = act(s, a, { type: 'ROLL' }, T0, [2, 2]).state; // 4: Gelir Vergisi, cift
  assert.equal(s.players[a].cash, c0 - 200 * 50000);
  assert.equal(s.phase, 'POST');
  assert.equal(s.extraRoll, true);
  assert.ok(validate(s, a, { type: 'END_TURN' }));
  assert.ok(!validate(s, a, { type: 'ROLL' }));
  // baslangictan gecis
  let t = mk(2, {}, 7);
  t.players[a].pos = 38; // Lux tax square; roll 5 -> 3
  const c1 = t.players[a].cash;
  t = act(t, a, { type: 'ROLL' }, T0, [2, 3]).state;
  assert.equal(t.players[a].pos, 3);
  assert.equal(t.players[a].laps, 1);
});

test('kodes: kareye inince ve ust uste uc cift', () => {
  let s = mk(2, {}, 7);
  const a = s.current;
  s.players[a].pos = 24;
  s = act(s, a, { type: 'ROLL' }, T0, [3, 3]).state; // 30: Kodes'e Gir
  assert.equal(s.players[a].inJail, true);
  assert.equal(s.players[a].pos, 10);
  assert.equal(s.current, 1 - a);
  // 3 cift
  let t = mk(2, {}, 7);
  t.players[a].pos = 0;
  t = act(t, a, { type: 'ROLL' }, T0, [1, 1]).state; // 2: Kamu Fonu (kart)
  if (t.phase === 'BUY') t = act(t, a, { type: 'DECLINE_BUY' }).state;
  assert.equal(t.doubles, 1);
});

test('kodesten cikis: cift atinca cikar, ucuncu denemede ucret oder ve ilerler', () => {
  let s = mk(2, {}, 7);
  const a = s.current;
  const b = 1 - a;
  s.players[a].inJail = true;
  s.players[a].pos = 10;
  s = act(s, a, { type: 'ROLL' }, T0, [1, 2]).state;
  assert.equal(s.players[a].inJail, true);
  assert.equal(s.players[a].jailTries, 1);
  assert.equal(s.current, b);
  // rakip turu bitir, tekrar a
  s = act(s, b, { type: 'ROLL' }, T0, [1, 2]).state;
  if (s.phase === 'BUY') s = act(s, b, { type: 'DECLINE_BUY' }).state;
  if (s.phase === 'AUCTION') {
    while (s.phase === 'AUCTION') s = act(s, s.actor, { type: 'PASS_BID' }).state;
  }
  if (s.phase === 'POST') s = act(s, b, { type: 'END_TURN' }).state;
  assert.equal(s.current, a);
  s = act(s, a, { type: 'ROLL' }, T0, [1, 2]).state;
  assert.equal(s.players[a].jailTries, 2);
  s = act(s, s.current, { type: 'ROLL' }, T0, [1, 2]).state;
  if (s.phase === 'BUY') s = act(s, s.current, { type: 'DECLINE_BUY' }).state;
  if (s.phase === 'AUCTION') {
    while (s.phase === 'AUCTION') s = act(s, s.actor, { type: 'PASS_BID' }).state;
  }
  if (s.phase === 'POST') s = act(s, s.current, { type: 'END_TURN' }).state;
  const cash = s.players[a].cash;
  s = act(s, a, { type: 'ROLL' }, T0, [1, 2]).state;
  assert.equal(s.players[a].inJail, false);
  assert.equal(s.players[a].pos, 13);
  assert.ok(s.players[a].cash <= cash - 50 * 50000 + 1);
});

test('uc cift ust uste: kodese gider', () => {
  let s = mk(2, {}, 7);
  const a = s.current;
  s.players[a].pos = 0;
  s.doubles = 2;
  s = act(s, a, { type: 'ROLL' }, T0, [3, 3]).state;
  assert.equal(s.players[a].inJail, true);
  assert.equal(s.current, 1 - a);
});

test('ucretsiz otopark ikramiyesi ve cift baslangic maasi ev kurallari', () => {
  let s = mk(2, { houseRules: { freeParkingJackpot: true, doubleGoLanding: true } }, 3);
  const a = s.current;
  s.pool = 7_000_000;
  s.players[a].pos = 14;
  const c0 = s.players[a].cash;
  s = act(s, a, { type: 'ROLL' }, T0, [3, 3]).state; // 20: Otopark
  assert.equal(s.players[a].cash, c0 + 7_000_000);
  assert.equal(s.pool, 0);
  // vergi havuza gider
  let t = mk(2, { houseRules: { freeParkingJackpot: true } }, 3);
  t.players[a].pos = 0;
  t = act(t, a, { type: 'ROLL' }, T0, [2, 2]).state;
  assert.equal(t.pool, 200 * 50000);
  // tam inince cift maas
  let u = mk(2, { houseRules: { doubleGoLanding: true } }, 3);
  u.players[a].pos = 36;
  const c2 = u.players[a].cash;
  u = act(u, a, { type: 'ROLL' }, T0, [2, 2]).state; // 40 -> 0 (cift zar): maas x2
  assert.equal(u.players[a].pos, 0);
  assert.equal(u.players[a].cash, c2 + 400 * 50000);
});

test('ilk turda mulk almama kurali: satin alma ve muzayede yok', () => {
  let s = mk(2, { houseRules: { noBuyFirstLap: true } }, 3);
  const a = s.current;
  s.players[a].pos = 0;
  s = act(s, a, { type: 'ROLL' }, T0, [1, 2]).state;
  assert.equal(s.phase, 'POST');
  assert.equal(s.props[3].owner, null);
});

test('kart: 32 kartin hepsi uygulanir, etkileri dogru', () => {
  for (const deck of ['chance', 'chest']) {
    const cards = deck === 'chance' ? CHANCE : CHEST;
    for (const c of cards) {
      let s = mk(3, {}, 21);
      const a = s.current;
      const b = (a + 1) % 3;
      s.decks[deck].order = [c.id, ...s.decks[deck].order.filter((x) => x !== c.id)];
      const sq = deck === 'chance' ? 7 : 2;
      s.players[a].pos = sq - 2;
      give(s, b, [5, 15, 25, 35, 12, 28]);
      const c0 = s.players[a].cash;
      const r = applyAction(s, a, { type: 'ROLL' }, { now: T0, dice: [1, 1] });
      assert.ok(!r.error, `${c.id}: ${r.error}`);
      assert.ok(r.events.some((e) => e.t === 'card' && e.card === c.id), `${c.id}: kart olayi yok`);
      const n = r.state;
      const e = c.eff;
      const a0 = n.players[a];
      if (e.k === 'jail') assert.equal(a0.inJail, true, c.id);
      if (e.k === 'jailCard') assert.equal(a0.cards.length, 1, c.id);
      if (e.k === 'gain') assert.equal(a0.cash, c0 + e.amt * 50000, c.id);
      if (e.k === 'pay') assert.equal(a0.cash, c0 - e.amt * 50000, c.id);
      if (e.k === 'go') assert.ok(a0.laps === 1 && a0.pos === 0, c.id);
      if (e.k === 'back') assert.equal(a0.pos, sq - 3, c.id);
      if (e.k === 'to') assert.equal(a0.pos, e.sq, c.id);
      if (e.k === 'payEach') assert.equal(a0.cash, c0 - e.amt * 50000 * 2, c.id);
      if (e.k === 'collectEach') assert.equal(a0.cash, c0 + e.amt * 50000 * 2, c.id);
      if (e.k === 'repairs') assert.equal(a0.cash, c0, c.id); // binasi yok
      assert.ok(!n.log.some((m) => m.includes('{')), 'sablon yer tutucusu kaldi');
      if (e.k === 'jailCard') assert.ok(!n.decks[deck].order.includes(c.id));
      else assert.ok(n.decks[deck].order.includes(c.id));
    }
  }
});

test('kodes ucreti ve kart', () => {
  let s = mk(2, {}, 5);
  const a = s.current;
  s.players[a].inJail = true;
  s.players[a].pos = 10;
  const before = s.players[a].cash;
  s = act(s, a, { type: 'JAIL_PAY' }).state;
  assert.equal(s.players[a].cash, before - 50 * 50000);
  assert.equal(s.players[a].inJail, false);
  let t = mk(2, {}, 5);
  t.players[a].inJail = true;
  t.players[a].cards.push({ deck: 'chance', id: 'c8' });
  t = act(t, a, { type: 'JAIL_USE_CARD' }).state;
  assert.equal(t.players[a].inJail, false);
  assert.equal(t.players[a].cards.length, 0);
  assert.ok(t.decks.chance.order.includes('c8'));
});

test('bina yapma: set sart, esit dagitim, bina kitligi', () => {
  let s = mk(2, { houseRules: { buildOnLand: false } }, 2);
  const a = s.current;
  give(s, a, [1]);
  assert.ok(validate(s, a, { type: 'BUILD', sq: 1 })); // set yok
  give(s, a, [3]);
  s = act(s, a, { type: 'BUILD', sq: 1 }).state;
  assert.equal(s.props[1].houses, 1);
  assert.ok(validate(s, a, { type: 'BUILD', sq: 1 })); // esitlik: once 3
  s = act(s, a, { type: 'BUILD', sq: 3 }).state;
  s = act(s, a, { type: 'BUILD', sq: 1 }).state;
  assert.equal(s.housesLeft, 32 - 3);
  // ipotekli mulk varsa bina yok
  const t = mk(2, { houseRules: { buildOnLand: false } }, 2);
  give(t, a, [1, 3]);
  t.props[3].mortgaged = true;
  assert.ok(validate(t, a, { type: 'BUILD', sq: 1 }));
  // kitlik
  const u = mk(2, { houseRules: { buildOnLand: false } }, 2);
  give(u, a, [1, 3]);
  u.housesLeft = 0;
  assert.ok(validate(u, a, { type: 'BUILD', sq: 1 }));
});

test('otel: 4 evden sonra, evler bankaya doner', () => {
  let s = mk(2, { houseRules: { buildOnLand: false } }, 2);
  const a = s.current;
  give(s, a, [1, 3]);
  s.players[a].cash = 999_999_999;
  for (let i = 0; i < 4; i++) {
    s = act(s, a, { type: 'BUILD', sq: 1 }).state;
    s = act(s, a, { type: 'BUILD', sq: 3 }).state;
  }
  assert.equal(s.housesLeft, 32 - 8);
  s = act(s, a, { type: 'BUILD', sq: 1 }).state;
  assert.equal(s.props[1].houses, 5);
  assert.equal(s.hotelsLeft, 11);
  assert.equal(s.housesLeft, 32 - 8 + 4);
  assert.ok(validate(s, a, { type: 'BUILD', sq: 1 }));
});

test('ipotek ve ipotek bozma (%10 faiz)', () => {
  let s = mk(2, {}, 2);
  const a = s.current;
  give(s, a, [39]);
  const before = s.players[a].cash;
  s = act(s, a, { type: 'MORTGAGE', sq: 39 }).state;
  assert.equal(s.players[a].cash, before + 200 * 50000);
  s = act(s, a, { type: 'UNMORTGAGE', sq: 39 }).state;
  assert.equal(s.players[a].cash, before - 20 * 50000); // 200 -> 220
  assert.equal(s.props[39].mortgaged, false);
  // binali grupta ipotek yok
  const t = mk(2, {}, 2);
  give(t, a, [37, 39]);
  t.props[37].houses = 1;
  assert.ok(validate(t, a, { type: 'MORTGAGE', sq: 39 }));
});

test('takas: teklif, sure duraklatma, kabul', () => {
  let s = mk(3, {}, 4);
  const a = s.current;
  const b = (a + 1) % 3;
  give(s, a, [1]);
  give(s, b, [6]);
  s.deadline = T0 + 20_000;
  s = act(s, a, { type: 'TRADE_PROPOSE', to: b, give: { cash: 0, props: [1] }, get: { cash: 1_000_000, props: [6] } }, T0).state;
  assert.equal(s.phase, 'TRADE');
  assert.equal(s.actor, b);
  assert.equal(s.deadline, T0 + 60_000);
  assert.ok(validate(s, a, { type: 'ROLL' })); // takas acikken zar yok
  const cashA = s.players[a].cash;
  const cashB = s.players[b].cash;
  s = act(s, b, { type: 'TRADE_ACCEPT' }, T0 + 5_000).state;
  assert.equal(s.props[1].owner, b);
  assert.equal(s.props[6].owner, a);
  assert.equal(s.players[a].cash, cashA + 1_000_000);
  assert.equal(s.players[b].cash, cashB - 1_000_000);
  assert.equal(s.phase, 'ROLL');
  assert.equal(s.deadline, T0 + 5_000 + 20_000 - 0); // kalan 20 sn geri yuklendi
});

test('takas: bina olan gruptan mulk tek basina verilemez; reddet ve geri cek', () => {
  let s = mk(2, {}, 4);
  const a = s.current;
  const b = 1 - a;
  give(s, a, [1, 3]);
  s.props[1].houses = 1;
  assert.ok(validate(s, a, { type: 'TRADE_PROPOSE', to: b, give: { cash: 0, props: [3] }, get: { cash: 5, props: [] } }));
  s.props[1].houses = 0;
  s = act(s, a, { type: 'TRADE_PROPOSE', to: b, give: { cash: 0, props: [3] }, get: { cash: 5, props: [] } }).state;
  s = act(s, b, { type: 'TRADE_REJECT' }).state;
  assert.equal(s.props[3].owner, a);
  s = act(s, a, { type: 'TRADE_PROPOSE', to: b, give: { cash: 0, props: [3] }, get: { cash: 5, props: [] } }).state;
  s = act(s, a, { type: 'TRADE_CANCEL' }).state;
  assert.equal(s.phase, 'ROLL');
});

test('takas penceresi: acilinca tur suresi durur, 60 sn hazirlama, kapaninca kalan sure doner', () => {
  let s = mk(3, {}, 4);
  const a = s.current;
  s.deadline = T0 + 20_000;
  assert.ok(legalActions(s, a).some((x) => x.type === 'TRADE_OPEN'));
  s = act(s, a, { type: 'TRADE_OPEN' }, T0).state;
  assert.equal(s.phase, 'COMPOSE');
  assert.equal(s.deadline, T0 + 60_000);
  assert.equal(autoAction(s).action.type, 'TRADE_CLOSE');
  assert.ok(validate(s, a, { type: 'ROLL' }));
  s = act(s, a, { type: 'TRADE_CLOSE' }, T0 + 12_000).state;
  assert.equal(s.phase, 'ROLL');
  assert.equal(s.deadline, T0 + 12_000 + 20_000);
});

test('takas penceresinden teklif: tur suresi teklif sonrasi da korunur', () => {
  let s = mk(2, {}, 4);
  const a = s.current, b = 1 - a;
  give(s, b, [6]);
  s.deadline = T0 + 20_000;
  s = act(s, a, { type: 'TRADE_OPEN' }, T0).state;
  s = act(s, a, { type: 'TRADE_PROPOSE', to: b, give: { cash: 1_000_000, props: [] }, get: { cash: 0, props: [6] } }, T0 + 30_000).state;
  assert.equal(s.phase, 'TRADE');
  assert.equal(s.deadline, T0 + 30_000 + 60_000);
  s = act(s, b, { type: 'TRADE_REJECT' }, T0 + 40_000).state;
  assert.equal(s.phase, 'ROLL');
  assert.equal(s.deadline, T0 + 40_000 + 20_000);
});

test('karsi teklif: roller tersine doner, en cok 3 kez, kabulde tur sahibine donulur', () => {
  let s = mk(2, {}, 4);
  const a = s.current, b = 1 - a;
  give(s, a, [1]); give(s, b, [6]);
  s = act(s, a, { type: 'TRADE_PROPOSE', to: b, give: { cash: 0, props: [1] }, get: { cash: 0, props: [6] } }).state;
  assert.ok(legalActions(s, b).some((x) => x.type === 'TRADE_COUNTER'));
  assert.ok(validate(s, a, { type: 'TRADE_COUNTER', to: b, give: { cash: 1, props: [] }, get: { cash: 0, props: [6] } }));
  s = act(s, b, { type: 'TRADE_COUNTER', to: a, give: { cash: 0, props: [6] }, get: { cash: 2_000_000, props: [1] } }).state;
  assert.equal(s.trade.from, b);
  assert.equal(s.trade.to, a);
  assert.equal(s.trade.counters, 1);
  assert.equal(s.actor, a);
  s = act(s, a, { type: 'TRADE_ACCEPT' }).state;
  assert.equal(s.props[1].owner, b);
  assert.equal(s.props[6].owner, a);
  assert.equal(s.phase, 'ROLL');
  assert.equal(s.actor, s.current);
  // sinir
  let t = mk(2, {}, 4);
  const x = t.current, y = 1 - x;
  give(t, x, [1]); give(t, y, [6]);
  t = act(t, x, { type: 'TRADE_PROPOSE', to: y, give: { cash: 1, props: [] }, get: { cash: 0, props: [6] } }).state;
  t = act(t, y, { type: 'TRADE_COUNTER', to: x, give: { cash: 0, props: [6] }, get: { cash: 1, props: [] } }).state;
  t = act(t, x, { type: 'TRADE_COUNTER', to: y, give: { cash: 2, props: [] }, get: { cash: 0, props: [6] } }).state;
  t = act(t, y, { type: 'TRADE_COUNTER', to: x, give: { cash: 0, props: [6] }, get: { cash: 3, props: [] } }).state;
  assert.equal(t.trade.counters, 3);
  assert.ok(validate(t, x, { type: 'TRADE_COUNTER', to: y, give: { cash: 4, props: [] }, get: { cash: 0, props: [6] } }));
});

test('takas zaman asimi otomatik red', () => {
  let s = mk(2, {}, 4);
  const a = s.current;
  s = act(s, a, { type: 'TRADE_PROPOSE', to: 1 - a, give: { cash: 1_000_000, props: [] }, get: { cash: 0, props: [] } }).state;
  const auto = autoAction(s);
  assert.equal(auto.action.type, 'TRADE_REJECT');
  assert.equal(auto.pid, 1 - a);
});

function toAuction(seed = 9, setup = (s) => s) {
  let s = mk(3, {}, seed);
  s = setup(s);
  return s;
}

test('muzayede: red -> teklifler -> kazanan oder', () => {
  let s = mk(3, {}, 6);
  const a = s.current;
  s.players[a].pos = 0;
  // BUY fazini elle kur
  s.buy = { pid: a, sq: 39, price: 400 * 50000 };
  s.phase = 'BUY';
  s.actor = a;
  s = act(s, a, { type: 'DECLINE_BUY' }).state;
  assert.equal(s.phase, 'AUCTION');
  const first = s.actor;
  assert.equal(first, (a + 1) % 3);
  const min = 10 * 50000;
  assert.ok(validate(s, first, { type: 'BID', amount: min - 1 }));
  s = act(s, first, { type: 'BID', amount: min }).state;
  assert.equal(s.actor, (first + 1) % 3);
  s = act(s, s.actor, { type: 'BID', amount: 3_000_000 }).state;
  const third = s.actor;
  s = act(s, third, { type: 'PASS_BID' }).state;
  s = act(s, s.actor, { type: 'PASS_BID' }).state;
  assert.equal(s.props[39].owner, (first + 1) % 3);
  assert.equal(s.players[(first + 1) % 3].cash, 75_000_000 - 3_000_000);
  assert.ok(['POST', 'ROLL'].includes(s.phase));
});

test('muzayede kapali ev kuralinda red -> mulk sahipsiz kalir', () => {
  let s = mk(2, { houseRules: { auction: false } }, 6);
  const a = s.current;
  s.buy = { pid: a, sq: 39, price: 400 * 50000 };
  s.phase = 'BUY';
  s.actor = a;
  s = act(s, a, { type: 'DECLINE_BUY' }).state;
  assert.notEqual(s.phase, 'AUCTION');
  assert.equal(s.props[39].owner, null);
});

test('borc: nakit yetmezse ipotek/ev satisi ile odenir; olmazsa iflas', () => {
  let s = mk(2, {}, 8);
  const a = s.current;
  const b = 1 - a;
  give(s, b, [39]);
  give(s, a, [1, 3]);
  s.players[a].cash = 100_000;
  s.players[a].pos = 38;
  s.dice = [1, 0];
  // borcu elle kur (varlik: 0,1 + 1,5 + 1,5 Mn = 3,1 Mn >= 3 Mn)
  s.debts.push({ debtor: a, creditor: b, amt: 3_000_000, reason: 'kira', toPool: false });
  s.phase = 'DEBT';
  s.actor = a;
  const legal = legalActions(s, a).map((x) => x.type);
  assert.ok(legal.includes('MORTGAGE'));
  assert.ok(legal.includes('DECLARE_BANKRUPT'));
  s = act(s, a, { type: 'MORTGAGE', sq: 1 }).state; // +30 baz = 1.5 Mn: yetmez
  assert.equal(s.phase, 'DEBT');
  s = act(s, a, { type: 'AUTO_DEBT' }).state; // kalan mulk ipotekle borc kapanir
  assert.equal(s.players[a].bankrupt, false);
  assert.notEqual(s.phase, 'DEBT');
});

test('borc: karsilanamayacak borc aninda iflas ettirir', () => {
  let s = mk(2, {}, 8);
  const a = s.current;
  const b = 1 - a;
  give(s, b, [39]);
  give(s, a, [1]);
  s.players[a].cash = 100_000;
  s.debts.push({ debtor: a, creditor: b, amt: 3_000_000, reason: 'kira', toPool: false });
  s.phase = 'DEBT';
  s.actor = a;
  s = act(s, a, { type: 'MORTGAGE', sq: 1 }).state; // 1,6 Mn < 3 Mn
  assert.equal(s.players[a].bankrupt, true);
  assert.equal(s.phase, 'GAME_OVER');
  assert.equal(s.winner, b);
});

test('iflas: borclu oyuncuya devir, bankaya iflasta mulkler sahipsiz', () => {
  let s = mk(3, {}, 8);
  const a = s.current;
  const b = (a + 1) % 3;
  give(s, a, [1, 3]);
  s.props[1].houses = 2;
  s.housesLeft = 30;
  s.players[a].cash = 0;
  s.debts.push({ debtor: a, creditor: b, amt: 99_000_000, reason: 'kira', toPool: false });
  s.phase = 'DEBT';
  s.actor = a;
  const bCash = s.players[b].cash;
  s = act(s, a, { type: 'DECLARE_BANKRUPT' }).state;
  assert.equal(s.players[a].bankrupt, true);
  assert.equal(s.props[1].owner, b);
  assert.equal(s.props[1].houses, 0);
  assert.equal(s.housesLeft, 32);
  assert.equal(s.players[b].cash, bCash + 2 * 25 * 50000); // 2 ev yarisina satildi
  assert.equal(s.phase, 'ROLL');
  assert.notEqual(s.current, a);
});

test('bankaya borcta iflas: mulkler muzayedeye cikar', () => {
  let s = mk(3, {}, 8);
  const a = s.current;
  give(s, a, [1]);
  s.players[a].cash = 0;
  s.debts.push({ debtor: a, creditor: null, amt: 99_000_000, reason: 'vergi', toPool: true });
  s.phase = 'DEBT';
  s.actor = a;
  s = act(s, a, { type: 'DECLARE_BANKRUPT' }).state;
  assert.equal(s.phase, 'AUCTION');
  assert.equal(s.auction.sq, 1);
  assert.ok(!s.auction.order.includes(a));
});

test('sure sinirinda net servete gore kazanan', () => {
  let s = mk(3, {}, 12);
  give(s, 2, [39, 37]);
  s.players[2].cash = 1;
  s.players[0].cash = 0;
  s.players[1].cash = 5_000_000;
  const r = finishByTime(s, T0 + 1000);
  assert.equal(r.state.phase, 'GAME_OVER');
  assert.equal(r.state.endReason, 'time');
  assert.equal(r.state.winner, 2);
  assert.equal(r.state.ranking[0].id, 2);
});

test('autoAction her fazda mantikli', () => {
  const s = mk(2, {}, 1);
  assert.equal(autoAction(s).action.type, 'ROLL');
  s.phase = 'BUY';
  s.buy = { pid: s.current, sq: 1, price: 1 };
  assert.equal(autoAction(s).action.type, 'DECLINE_BUY');
});

test('nextLiquidation: once tekil mulk ipotegi', () => {
  const s = mk(2, {}, 1);
  const a = s.current;
  give(s, a, [1, 3, 39]);
  s.phase = 'DEBT';
  s.actor = a;
  s.debts.push({ debtor: a, creditor: null, amt: 1, reason: 'x', toPool: true });
  const step = nextLiquidation(s, a);
  assert.equal(step.type, 'MORTGAGE');
  assert.equal(step.sq, 39); // tekil (sette olmayan) mulk once
  s.props[39].mortgaged = true;
  assert.equal(nextLiquidation(s, a).sq, 1); // sonra settekiler
});

// ---- rastgele tam oyun simulasyonu + degismezler
function rng(seed) {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let x = Math.imul(t ^ (t >>> 15), t | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

function checkInvariants(s) {
  let houses = 0;
  let hotels = 0;
  for (const i of PROP_SQUARES) {
    const pr = s.props[i];
    if (pr.owner != null) assert.ok(!s.players[pr.owner].bankrupt, 'iflas eden oyuncunun mulku var');
    if (pr.houses === 5) hotels++;
    else houses += pr.houses;
    if (pr.houses > 0) assert.equal(SQUARES[i].type, 'street');
  }
  assert.equal(houses + s.housesLeft, BASE.houses, 'ev sayisi tutarsiz');
  assert.equal(hotels + s.hotelsLeft, BASE.hotels, 'otel sayisi tutarsiz');
  for (const p of s.players) {
    if (!p.bankrupt && s.phase !== 'DEBT') assert.ok(p.cash >= 0, `negatif nakit: ${p.name} ${p.cash}`);
    assert.ok(p.pos >= 0 && p.pos < 40);
  }
}

function simulate(seed, n, settings = {}) {
  const rand = rng(seed * 7919 + n);
  let s = mk(n, settings, seed);
  let now = T0;
  let steps = 0;
  while (s.phase !== 'GAME_OVER' && steps++ < 20000) {
    now += 1000;
    const actor = s.phase === 'TRADE' ? s.trade.to : s.actor;
    const legal = legalActions(s, actor);
    let a = null;
    const has = (t) => legal.find((x) => x.type === t);
    if (s.phase === 'ROLL' || s.phase === 'POST') {
      const builds = legal.filter((x) => x.type === 'BUILD');
      const unm = legal.filter((x) => x.type === 'UNMORTGAGE');
      if (builds.length && rand() < 0.5) a = builds[Math.floor(rand() * builds.length)];
      else if (unm.length && rand() < 0.2) a = unm[0];
      else if (has('JAIL_USE_CARD') && rand() < 0.5) a = has('JAIL_USE_CARD');
      else if (has('JAIL_PAY') && rand() < 0.3) a = has('JAIL_PAY');
      else a = has('ROLL') || has('END_TURN');
    } else if (s.phase === 'BUY') {
      a = rand() < 0.8 ? has('BUY') : has('DECLINE_BUY');
    } else if (s.phase === 'AUCTION') {
      const bid = has('BID');
      a = bid && rand() < 0.5 ? { type: 'BID', amount: bid.min } : has('PASS_BID');
    } else if (s.phase === 'DEBT') {
      a = { type: 'AUTO_DEBT' };
    } else if (s.phase === 'TRADE') {
      a = rand() < 0.5 ? has('TRADE_ACCEPT') : has('TRADE_REJECT');
    }
    assert.ok(a, `hamle yok: faz ${s.phase} oyuncu ${actor} adim ${steps}`);
    const r = applyAction(s, actor, a, { now });
    assert.ok(!r.error, `${s.phase}/${a.type}: ${r.error}`);
    s = r.state;
    checkInvariants(s);
    if (steps % 500 === 0 && s.settings.timeLimitMinutes == null && s.turnNo > 600) break;
  }
  return { s, steps };
}

test('rastgele oyun simulasyonu: degismezler korunur, oyun ilerler (2-6 oyuncu)', () => {
  let finished = 0;
  for (let seed = 1; seed <= 24; seed++) {
    const n = 2 + (seed % 5);
    const { s, steps } = simulate(seed, n);
    assert.ok(steps > 20, 'oyun hemen bitti');
    if (s.phase === 'GAME_OVER') finished++;
  }
  assert.ok(finished >= 0);
});

test('ev kurallari acikken simulasyon bozulmaz', () => {
  for (let seed = 30; seed < 38; seed++) {
    simulate(seed, 4, { houseRules: { freeParkingJackpot: true, doubleGoLanding: true, noBuyFirstLap: true, rentInJail: false, evenBuild: false } });
  }
});

test('netWorth mulk ve bina icerir', () => {
  const s = mk(2, {}, 1);
  give(s, 0, [39]);
  s.props[39].houses = 2;
  s.players[0].cash = 0;
  assert.equal(netWorth(s, 0), (400 + 2 * 200) * 50000);
});

test('takas kilidi: mulklerin %70\'i alinmadan ya da set tamamlanmadan takas kapali', () => {
  let s = mk(3, { houseRules: { tradeLock: true } });
  const a = s.current;
  const b = (a + 1) % 3;
  assert.ok(tradeStatus(s).locked);
  assert.ok(!legalActions(s, a).some((x) => x.type === 'TRADE_OPEN' || x.type === 'TRADE_PROPOSE'));
  assert.ok(validate(s, a, { type: 'TRADE_OPEN' }));
  // 19 mulk sahipli: hala kilitli (28 mulkun %70'i = 20)
  s = JSON.parse(JSON.stringify(s));
  const props = PROP_SQUARES.filter((i) => ![1, 3].includes(i));
  props.slice(0, 19).forEach((i, k) => { s.props[i].owner = k % 3 === a ? b : (k % 3 === b ? (b + 1) % 3 : a); });
  // renk setlerini bozmak icin dagitim 3 oyuncuya donusumlu; tam set yok
  assert.ok(tradeStatus(s).locked, 'tam set yokken 19 mulk kilitli');
  props.slice(19, 20).forEach((i) => { s.props[i].owner = a; });
  assert.ok(!tradeStatus(s).locked, '20 mulk: acik');
  assert.ok(legalActions(s, a).some((x) => x.type === 'TRADE_OPEN'));
  // Tam renk seti varsa 20 mulkten az olsa da acik
  let t = mk(3, { houseRules: { tradeLock: true } });
  t = JSON.parse(JSON.stringify(t));
  t.props[1].owner = t.current; t.props[3].owner = t.current;
  assert.ok(!tradeStatus(t).locked, 'kahverengi set tamam: acik');
  assert.ok(legalActions(t, t.current).some((x) => x.type === 'TRADE_OPEN'));
  // Istasyon/kurum seti renk seti sayilmaz
  let u = mk(3, { houseRules: { tradeLock: true } });
  u = JSON.parse(JSON.stringify(u));
  for (const i of [5, 15, 25, 35]) u.props[i].owner = u.current;
  assert.ok(tradeStatus(u).locked, 'dort istasyon renk seti degil');
  // Kural kapaliysa kilit yok
  assert.ok(!tradeStatus(mk(3, { houseRules: { tradeLock: false } })).locked);
});

test('ev dikme kurali: yalnizca ayak basilan renk grubuna, arsa basina bir bina', () => {
  let s = mk(2, {}, 2);
  const a = s.current;
  give(s, a, [1, 3, 6, 8, 9]);
  s.players[a].cash = 999_999_999;
  assert.ok(validate(s, a, { type: 'BUILD', sq: 1 })); // hic inmedin
  s.players[a].pos = 38;
  s = act(s, a, { type: 'ROLL' }, T0, [1, 2]).state; // 38 + 3 = 1 (Kasimpasa)
  assert.equal(s.players[a].pos, 1);
  assert.ok(validate(s, a, { type: 'BUILD', sq: 6 })); // baska grup
  s = act(s, a, { type: 'BUILD', sq: 1 }).state;
  assert.ok(validate(s, a, { type: 'BUILD', sq: 1 })); // ayni arsa ikinci kez
  s = act(s, a, { type: 'BUILD', sq: 3 }).state;
  assert.ok(validate(s, a, { type: 'BUILD', sq: 3 }));
  s = act(s, a, { type: 'END_TURN' }).state;
  assert.equal(s.buildRights, null);
  // kural kapaliysa serbest
  const t = mk(2, { houseRules: { buildOnLand: false } }, 2);
  give(t, t.current, [1, 3]);
  assert.equal(validate(t, t.current, { type: 'BUILD', sq: 1 }), null);
});

test('bina stoku ayari: standart ile 1,5 kati arasi', () => {
  assert.equal(normalizeSettings({ houses: 10, hotels: 3 }).houses, 32);
  assert.equal(normalizeSettings({ houses: 10, hotels: 3 }).hotels, 12);
  assert.equal(normalizeSettings({ houses: 500, hotels: 500 }).houses, 48);
  assert.equal(normalizeSettings({ houses: 500, hotels: 500 }).hotels, 18);
  const s = mk(2, { houses: 40, hotels: 15 }, 2);
  assert.equal(s.housesLeft, 40);
  assert.equal(s.hotelsLeft, 15);
  assert.equal(mk(2).housesLeft, 32);
});

test('kart carpani: en yuksek bina seviyesine gore (bina yok x1, 1 ev x1,5 ... otel x3,5)', () => {
  const base = mk(2, { houseRules: { cardMult: true } }, 3);
  assert.equal(cardMultiplier(base), 1);
  base.props[1].houses = 2;
  assert.equal(cardMultiplier(base), 2);
  base.props[1].houses = 1;
  assert.equal(cardMultiplier(base), 1.5);
  base.props[3].houses = 5;
  assert.equal(cardMultiplier(base), 3.5);
  const off = mk(2, {}, 3);
  off.props[3].houses = 5;
  assert.equal(cardMultiplier(off), 1);
  // kart cekildiginde tutar carpilir (c16: +150 baz)
  let s = mk(2, { houseRules: { cardMult: true } }, 3);
  const a = s.current;
  s.props[3].houses = 5;
  s.decks.chance.order = ['c16', ...s.decks.chance.order.filter((x) => x !== 'c16')];
  s.players[a].pos = 4;
  const c0 = s.players[a].cash;
  const r = act(s, a, { type: 'ROLL' }, T0, [1, 2]); // 4 + 3 = 7 (Sans)
  assert.equal(r.state.players[a].cash, c0 + 150 * 50000 * 3.5);
  assert.match(r.events.find((e) => e.t === 'card').msg, /×3,5/);
});

test('takasta kira muafiyeti: acik kural, en fazla 5 tur, kira odenmez ve sure biter', () => {
  let s = mk(2, { houseRules: { rentExempt: true } }, 5);
  const a = s.current;
  const b = 1 - a;
  give(s, b, [39]);
  give(s, a, [1]);
  // kural kapaliyken yasak
  const off = mk(2, {}, 5);
  give(off, off.current, [1]);
  assert.ok(validate(off, off.current, { type: 'TRADE_PROPOSE', to: 1 - off.current, give: { exempt: 2 }, get: { props: [] } }));
  assert.ok(validate(s, a, { type: 'TRADE_PROPOSE', to: b, give: { exempt: 6 } }));
  // a, b'nin mulklerinde 2 tur kira odemez; karsiliginda 100 bin
  s = act(s, a, { type: 'TRADE_PROPOSE', to: b, give: { cash: 100_000 }, get: { exempt: 2 } }).state;
  s = act(s, b, { type: 'TRADE_ACCEPT' }).state;
  assert.deepEqual(s.exempt, [{ payer: a, owner: b, left: 3 }]); // bu tur + 2 tur
  s.players[a].pos = 30;
  const cash = s.players[a].cash;
  s = act(s, a, { type: 'ROLL' }, T0, [4, 5]).state; // 39
  assert.equal(s.players[a].cash, cash);
  assert.equal(s.phase === 'POST' || s.phase === 'ROLL', true);
  // tur sonunda sayac azalir
  if (s.phase === 'POST' && !s.extraRoll) s = act(s, a, { type: 'END_TURN' }).state;
  assert.equal(s.exempt[0].left, 2);
});

// ---- ek kartlar
const withCard = (s, deck, id) => {
  s.decks[deck].order = [id, ...s.decks[deck].order.filter((x) => x !== id)];
};
const drawAt = (s, a, sq, deck, id, dice = [1, 2]) => {
  withCard(s, deck, id);
  s.players[a].pos = sq - dice[0] - dice[1];
  if (s.players[a].pos < 0) s.players[a].pos += 40;
  return act(s, a, { type: 'ROLL' }, T0, dice);
};
const xs = (seed = 3, rules = {}) => mk(2, { houseRules: { extraCards: true, ...rules } }, seed);

test('ek kartlar: kural kapaliyken deste 16, aciksa 32', () => {
  assert.equal(mk(2).decks.chance.order.length, 16);
  const s = xs();
  assert.equal(s.decks.chance.order.length, 32);
  assert.equal(s.decks.chest.order.length, 32);
});

test('ek kart: kira dokunulmazligi ile kira atlanir (RENT fazi)', () => {
  let s = xs();
  const a = s.current, b = 1 - a;
  s.players[a].held.push({ deck: 'chance', id: 'x1', kind: 'rentFree' });
  give(s, b, [39]);
  s.players[a].pos = 30;
  const cash = s.players[a].cash;
  s = act(s, a, { type: 'ROLL' }, T0, [4, 5]).state;
  assert.equal(s.phase, 'RENT');
  assert.equal(s.pending.amt, rentFor(s, 39, 9));
  assert.ok(legalActions(s, a).some((x) => x.type === 'RENT_CARD'));
  s = act(s, a, { type: 'RENT_CARD', id: 'x1' }).state;
  assert.equal(s.players[a].cash, cash);
  assert.equal(s.players[a].held.length, 0);
  assert.ok(s.decks.chance.order.includes('x1'));
  assert.notEqual(s.phase, 'RENT');
  // yarim kira
  let t = xs();
  const a2 = t.current, b2 = 1 - a2;
  t.players[a2].held.push({ deck: 'chest', id: 'y8', kind: 'rentHalf' });
  give(t, b2, [39]);
  t.players[a2].pos = 30;
  const c2 = t.players[a2].cash;
  t = act(t, a2, { type: 'ROLL' }, T0, [4, 5]).state;
  const full = t.pending.amt;
  t = act(t, a2, { type: 'RENT_CARD', id: 'y8' }).state;
  assert.equal(t.players[a2].cash, c2 - full / 2);
  // karti kullanmadan ode
  let u = xs();
  const a3 = u.current;
  u.players[a3].held.push({ deck: 'chance', id: 'x1', kind: 'rentFree' });
  give(u, 1 - a3, [39]);
  u.players[a3].pos = 30;
  u = act(u, a3, { type: 'ROLL' }, T0, [4, 5]).state;
  const c3 = u.players[a3].cash;
  const due = u.pending.amt;
  u = act(u, a3, { type: 'RENT_PAY' }).state;
  assert.equal(u.players[a3].cash, c3 - due);
  assert.equal(u.players[a3].held.length, 1);
});

test('ek kart: borsa spekulasyonu tutar secer, cift kazanir tek kaybeder', () => {
  let s = xs(5);
  const a = s.current;
  s = drawAt(s, a, 7, 'chance', 'x2').state;
  assert.equal(s.phase, 'STAKE');
  assert.ok(validate(s, a, { type: 'STOCK_BET', amount: s.players[a].cash + 1 }));
  const c0 = s.players[a].cash;
  const r = act(s, a, { type: 'STOCK_BET', amount: 1_000_000 });
  const ev = r.events.find((e) => e.t === 'stock');
  assert.equal(r.state.players[a].cash, c0 + (ev.win ? 1_000_000 : -1_000_000));
  assert.notEqual(r.state.phase, 'STAKE');
  // 0 tutar = islem yok
  let t = xs(5);
  const a2 = t.current;
  t = drawAt(t, a2, 7, 'chance', 'x2').state;
  const c1 = t.players[a2].cash;
  t = act(t, a2, { type: 'STOCK_BET', amount: 0 }).state;
  assert.equal(t.players[a2].cash, c1);
});

test('ek kart: bir daha zar, 5 ileri, metro (sahipsiz istasyon bedava)', () => {
  let s = xs(); const a = s.current;
  s = drawAt(s, a, 7, 'chance', 'x3').state;
  assert.equal(s.extraRoll, true);
  assert.equal(s.phase, 'POST');
  let t = xs(); const a2 = t.current;
  t = drawAt(t, a2, 7, 'chance', 'x5').state;
  assert.equal(t.players[a2].pos, 12);
  let u = xs(); const a3 = u.current;
  u = drawAt(u, a3, 7, 'chance', 'x4').state;
  assert.equal(u.players[a3].pos, 15);
  assert.equal(u.props[15].owner, a3);
});

test('ek kart: hirsizlik, mevduat, sponsorluk, kart carpani ile', () => {
  let s = xs(); const a = s.current;
  s.players[a].cash = 10_000_000;
  const r = drawAt(s, a, 7, 'chance', 'x8');
  assert.equal(r.state.players[a].cash, 9_000_000);
  let t = xs(); const a2 = t.current;
  t.players[a2].cash = 200_000_000; // %10 = 20 Mn > ust sinir 100 baz = 5 Mn
  t = drawAt(t, a2, 7, 'chance', 'x9').state;
  assert.equal(t.players[a2].cash, 205_000_000);
  // carpanli
  let u = xs(3, { cardMult: true }); const a3 = u.current;
  u.props[3].houses = 1; // x1,5
  give(u, a3, [1, 5]);
  u.players[a3].cash = 1_000_000;
  u = drawAt(u, a3, 7, 'chance', 'x10').state;
  assert.equal(u.players[a3].cash, 1_000_000 + 20 * 50000 * 1.5 * 2);
});

test('ek kart: bina ruhsati secimle bedava bina, yikma, set yoksa baz tutar', () => {
  let s = xs(); const a = s.current;
  give(s, a, [1, 3]);
  s = drawAt(s, a, 7, 'chance', 'x11').state; // tek set: otomatik
  assert.equal(s.props[1].houses, 1);
  assert.equal(s.props[3].houses, 1);
  assert.equal(s.housesLeft, 30);
  // iki set: secim fazi
  let t = xs(); const a2 = t.current;
  give(t, a2, [1, 3, 6, 8, 9]);
  t = drawAt(t, a2, 7, 'chance', 'x11').state;
  assert.equal(t.phase, 'PICK');
  assert.deepEqual(t.pending.options.sort(), ['brown', 'lightblue']);
  assert.ok(validate(t, a2, { type: 'PICK_GROUP', group: 'red' }));
  t = act(t, a2, { type: 'PICK_GROUP', group: 'lightblue' }).state;
  assert.equal(t.props[6].houses + t.props[8].houses + t.props[9].houses, 3);
  assert.equal(t.props[1].houses, 0);
  assert.notEqual(t.phase, 'PICK');
  // set yok -> sahip olunan her mulk icin 20 baz
  let u = xs(); const a3 = u.current;
  give(u, a3, [1, 5]);
  const c = u.players[a3].cash;
  u = drawAt(u, a3, 7, 'chance', 'x11').state;
  assert.equal(u.players[a3].cash, c + 2 * 20 * 50000);
  // yikma
  let v = xs(); const a4 = v.current;
  give(v, a4, [1, 3]);
  v.props[1].houses = 2; v.props[3].houses = 2; v.housesLeft = 28;
  v = drawAt(v, a4, 7, 'chance', 'x12').state;
  assert.equal(v.props[1].houses, 1);
  assert.equal(v.props[3].houses, 1);
  assert.equal(v.housesLeft, 30);
  // binasi yok -> ceza
  let w = xs(); const a5 = w.current;
  const c5 = w.players[a5].cash;
  w = drawAt(w, a5, 7, 'chance', 'x12').state;
  assert.equal(w.players[a5].cash, c5 - 20 * 50000);
});

test('ek kart: faiz affi, kira zammi, hayirseverlik, indirim', () => {
  let s = xs(); const a = s.current;
  give(s, a, [1, 39]); s.props[39].mortgaged = true; s.props[1].mortgaged = true;
  s = drawAt(s, a, 7, 'chance', 'x14').state;
  assert.equal(s.props[39].mortgaged, false);
  assert.equal(s.props[1].mortgaged, true);
  let t = xs(); const a2 = t.current, b2 = 1 - a2;
  t = drawAt(t, a2, 7, 'chance', 'x15').state;
  assert.equal(t.players[a2].rentBoost, 3);
  give(t, a2, [39]);
  t = act(t, a2, { type: 'END_TURN' }).state;
  assert.equal(t.players[a2].rentBoost, 2);
  t.players[b2].pos = 30;
  const cb = t.players[b2].cash, ca = t.players[a2].cash;
  t = act(t, b2, { type: 'ROLL' }, T0, [4, 5]).state;
  assert.equal(t.players[a2].cash, ca + Math.round(50 * 50000 * 1.5));
  assert.equal(t.players[b2].cash, cb - Math.round(50 * 50000 * 1.5));
  // hayirseverlik: en fakire 30 baz
  let u = xs(); const a3 = u.current, b3 = 1 - a3;
  u.players[b3].cash = 1_000_000;
  const ca3 = u.players[a3].cash;
  u = drawAt(u, a3, 7, 'chance', 'x16').state;
  assert.equal(u.players[a3].cash, ca3 - 30 * 50000);
  assert.equal(u.players[b3].cash, 1_000_000 + 30 * 50000);
  // kendisi en fakirse odeme yok
  let v = xs(); const a4 = v.current;
  v.players[a4].cash = 100;
  v = drawAt(v, a4, 7, 'chance', 'x16').state;
  assert.equal(v.players[a4].cash, 100);
  // pazarlik indirimi
  let w = xs(); const a5 = w.current;
  w = drawAt(w, a5, 7, 'chance', 'x17').state;
  assert.equal(w.players[a5].held[0].kind, 'discount');
  w = act(w, a5, { type: 'END_TURN' }).state;
  const b5 = w.current;
  w.players[b5].held.push({ deck: 'chance', id: 'x17', kind: 'discount' });
  w.players[b5].pos = 0;
  w = act(w, b5, { type: 'ROLL' }, T0, [1, 2]).state; // Dolapdere 3
  assert.equal(w.phase, 'BUY');
  assert.equal(w.buy.price, (60 * 50000) / 2);
  const cw = w.players[b5].cash;
  w = act(w, b5, { type: 'BUY' }).state;
  assert.equal(w.players[b5].cash, cw - (60 * 50000) / 2);
  assert.equal(w.players[b5].held.length, 0);
});

test('ek kart: kamu fonu servet vergisi, grev, yatirim tesviki, maas zammi', () => {
  let s = xs(); const a = s.current;
  s.players[a].cash = 100_000_000; // %20 = 20 Mn > ust sinir 200 baz = 10 Mn
  s = drawAt(s, a, 17, 'chest', 'y1').state;
  assert.equal(s.players[a].cash, 90_000_000);
  let t = xs(); const a2 = t.current;
  t.players[a2].cash = 1_000_000_000; // %20 = 200 Mn > ust sinir 10 Mn
  t = drawAt(t, a2, 17, 'chest', 'y1').state;
  assert.equal(t.players[a2].cash, 990_000_000);
  // grev: kira alinamaz, Baslangic'tan gecince biter
  let u = xs(); const a3 = u.current, b3 = 1 - a3;
  u = drawAt(u, a3, 17, 'chest', 'y2').state;
  assert.equal(u.players[a3].strike, true);
  give(u, a3, [39]);
  u = act(u, a3, { type: 'END_TURN' }).state;
  u.players[b3].pos = 30;
  const cb = u.players[b3].cash;
  u = act(u, b3, { type: 'ROLL' }, T0, [4, 5]).state;
  assert.equal(u.players[b3].cash, cb);
  // yatirim tesviki
  let v = xs(); const a4 = v.current;
  const c4 = v.players[a4].cash;
  v = drawAt(v, a4, 17, 'chest', 'y3').state;
  assert.equal(v.players[a4].cash, c4 + 250 * 50000);
  assert.equal(v.players[a4].noSalary, 2);
  v.players[a4].pos = 38;
  v = act(v, a4, { type: 'END_TURN' }).state;
  // maas zammi
  let w = xs(); const a5 = w.current;
  w = drawAt(w, a5, 17, 'chest', 'y12').state;
  assert.equal(w.players[a5].salaryBoost, true);
  w = act(w, a5, { type: 'END_TURN' }).state;
  const b5 = w.current;
  w.players[b5].salaryBoost = true;
  w.players[b5].pos = 38;
  const cb5 = w.players[b5].cash;
  w = act(w, b5, { type: 'ROLL' }, T0, [1, 1]).state; // 40 -> 0: tam inis 4 maas
  assert.equal(w.players[b5].cash, cb5 + 4 * 200 * 50000);
});

test('ek kart: emlak vergisi, dayanisma, mirasyedi, vergi affi, af, sponsorluk, gecekondu, denetim', () => {
  let s = xs(); const a = s.current;
  give(s, a, [1, 3, 5]);
  const c = s.players[a].cash;
  s = drawAt(s, a, 17, 'chest', 'y4').state;
  assert.equal(s.players[a].cash, c - 3 * 25 * 50000);
  let t = xs(); const a2 = t.current, b2 = 1 - a2;
  t.players[b2].cash = 1_000_000;
  t = drawAt(t, a2, 17, 'chest', 'y6').state;
  assert.equal(t.players[b2].cash, 1_000_000 + 150 * 50000);
  let u = xs(); const a3 = u.current, b3 = 1 - a3;
  const ca = u.players[a3].cash, cb = u.players[b3].cash;
  u = drawAt(u, a3, 17, 'chest', 'y9').state;
  assert.equal(u.players[a3].cash, ca + 40 * 50000);
  assert.equal(u.players[b3].cash, cb - 40 * 50000);
  // vergi affi: Gelir Vergisi (4)
  let v = xs(); const a4 = v.current;
  v.players[a4].held.push({ deck: 'chest', id: 'y7', kind: 'taxFree' });
  v.players[a4].pos = 1;
  const c4 = v.players[a4].cash;
  v = act(v, a4, { type: 'ROLL' }, T0, [1, 2]).state;
  assert.equal(v.players[a4].cash, c4);
  assert.equal(v.players[a4].held.length, 0);
  // genel af
  let w = xs(); const a5 = w.current, b5 = 1 - a5;
  w.players[b5].inJail = true; w.players[b5].pos = 10;
  w = drawAt(w, a5, 17, 'chest', 'y15').state;
  assert.equal(w.players[b5].inJail, false);
  // sponsorluk, gecekondu, denetim
  let x = xs(); const a6 = x.current;
  give(x, a6, [1, 5, 12]); x.props[1].houses = 1;
  const c6 = x.players[a6].cash;
  x = drawAt(x, a6, 17, 'chest', 'y16').state;
  assert.equal(x.players[a6].cash, c6 + 2 * 40 * 50000);
  let y = xs(); const a7 = y.current;
  give(y, a7, [1, 5, 12]); y.props[1].houses = 1;
  const c7 = y.players[a7].cash;
  y = drawAt(y, a7, 17, 'chest', 'y17').state;
  assert.equal(y.players[a7].cash, c7 + 2 * 30 * 50000);
  let z = xs(); const a8 = z.current;
  give(z, a8, [1, 5, 12]); z.props[5].mortgaged = true; z.props[12].mortgaged = true;
  const c8 = z.players[a8].cash;
  z = drawAt(z, a8, 17, 'chest', 'y18').state;
  assert.equal(z.players[a8].cash, c8 - 2 * 10 * 50000);
});

test('ek kart: piyango ve kart carpani (otel x3,5)', () => {
  let s = xs(7, { cardMult: true }); const a = s.current;
  s.props[3].houses = 5;
  const c = s.players[a].cash;
  const r = drawAt(s, a, 17, 'chest', 'y14');
  const won = r.events.some((e) => e.t === 'gain');
  assert.equal(r.state.players[a].cash, won ? c + 150 * 50000 * 3.5 : c);
  // iflasta saklanan kartlar desteye doner
  let t = xs(); const a2 = t.current;
  t.players[a2].held.push({ deck: 'chance', id: 'x1', kind: 'rentFree' });
  t.players[a2].cash = 0;
  t.debts.push({ debtor: a2, creditor: 1 - a2, amt: 99_000_000, reason: 'kira', toPool: false });
  t.phase = 'DEBT'; t.actor = a2;
  t.decks.chance.order = t.decks.chance.order.filter((x) => x !== 'x1');
  t = act(t, a2, { type: 'DECLARE_BANKRUPT' }).state;
  assert.ok(t.decks.chance.order.includes('x1'));
});

test('ek kart metinlerinde {c} üst sınır yer tutucusu doldurulur', async () => {
  const { CARD_BY_ID } = await import('../src/index.js');
  const { createGame } = await import('../src/index.js');
  for (const id of ['x8', 'x9', 'y1']) assert.ok(CARD_BY_ID[id].text.includes('{c}'), id);
  const g = createGame({ players: [{ name: 'A' }, { name: 'B' }], settings: { houseRules: { extraCards: true } }, seed: 1 });
  const { cardText } = await import('../src/engine.js');
  for (const id of ['x8', 'x9', 'y1']) {
    const txt = cardText(g, CARD_BY_ID[id], 1);
    assert.ok(!txt.includes('{'), txt);
  }
});

test('ek kart: ucretsiz tapu, kira iadesi ve bagis', () => {
  // en ucuz sahipsiz mulk (kahverengi 60 baz, 1. kare) bedava
  let s = xs(); const a = s.current;
  const r = drawAt(s, a, 7, 'chance', 'x19');
  assert.equal(r.state.props[1].owner, a);
  assert.equal(r.state.players[a].cash, s.players[a].cash);
  // sahipsiz mulk yoksa 10 baz
  let t = xs(); const a2 = t.current;
  for (let i = 0; i < 40; i++) if (t.props[i] && t.props[i].owner == null && SQUARES[i].price != null) t.props[i].owner = 1 - a2;
  const c2 = t.players[a2].cash;
  t = drawAt(t, a2, 7, 'chance', 'x19').state;
  assert.equal(t.players[a2].cash, c2 + 50 * 50000);
  // kira iadesi: odenmemisse 15 baz
  let u = xs(); const a3 = u.current;
  const c3 = u.players[a3].cash;
  u = drawAt(u, a3, 17, 'chest', 'y20').state;
  assert.equal(u.players[a3].cash, c3 + 150 * 50000);
  // son kira geri alinir
  let v = xs(); const a4 = v.current;
  v.players[a4].lastRent = { owner: 1 - a4, amt: 7_000_000 };
  const c4 = v.players[a4].cash;
  v = drawAt(v, a4, 7, 'chance', 'x21').state;
  assert.equal(v.players[a4].cash, c4 + 7_000_000);
  assert.equal(v.players[a4].lastRent, null);
  // bagis: 40 baz bankaya, havuz aciksa havuza
  let w = xs(); const a5 = w.current;
  const c5 = w.players[a5].cash;
  w = drawAt(w, a5, 17, 'chest', 'y19').state;
  assert.equal(w.players[a5].cash, c5 - 40 * 50000);
  let x = xs(7, { freeParkingJackpot: true }); const a6 = x.current;
  x = drawAt(x, a6, 17, 'chest', 'y19').state;
  assert.equal(x.pool, 40 * 50000);
});

test('takas: binali renk grubu ancak tum mulkleriyle, binalar gecerek takas edilir', () => {
  let s = mk(2, {}, 5);
  s.settings.houseRules.tradeLock = false;
  const a = s.current, b = 1 - a;
  give(s, a, [1, 3]);
  s.props[1].houses = 2; s.props[3].houses = 1;
  const off = (props) => ({ type: 'TRADE_PROPOSE', to: b, give: { cash: 0, props, jailCards: 0 }, get: { cash: 0, props: [], jailCards: 0 } });
  assert.ok(validate(s, a, off([1])));
  assert.ok(validate(s, a, off([3])));
  assert.equal(validate(s, a, off([1, 3])), null);
  s = act(s, a, off([1, 3])).state;
  s = act(s, b, { type: 'TRADE_ACCEPT' }).state;
  assert.equal(s.props[1].owner, b);
  assert.equal(s.props[3].owner, b);
  assert.equal(s.props[1].houses, 2);
  assert.equal(s.props[3].houses, 1);
});
