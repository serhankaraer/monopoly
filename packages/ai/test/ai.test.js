import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, applyAction, autoAction } from '../../engine/src/index.js';
import { decide, generateBot, ARCHETYPES, classOf, tierOf, thinkDelayMs, pickNames, NAMES, TRAIT_KEYS } from '../src/index.js';

function lcg(seed) {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let x = Math.imul(t ^ (t >>> 15), t | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

test('arketipler: 12 adet, araliklar 1-100, sinif/seviye dagilimi', () => {
  assert.equal(ARCHETYPES.length, 12);
  const r = lcg(5);
  for (const a of ARCHETYPES) {
    for (let i = 0; i < 60; i++) {
      const b = generateBot(r, { archetype: a.name });
      assert.deepEqual(Object.keys(b.traits), TRAIT_KEYS);
      for (const k of TRAIT_KEYS) {
        assert.ok(b.traits[k] >= a.ranges[k][0] && b.traits[k] <= a.ranges[k][1], `${a.name} ${k} ${b.traits[k]}`);
        assert.ok(Number.isInteger(b.traits[k]));
      }
      assert.ok(b.avg >= 1 && b.avg <= 100);
    }
  }
  // Rastgele dagilim: azinlik (E, D) yaklasik 2/12, cogunluk C-A
  let low = 0;
  const N = 3000;
  for (let i = 0; i < N; i++) if (generateBot(r).level <= 2) low++;
  assert.ok(Math.abs(low / N - 2 / 12) < 0.04, `dusuk oran ${low / N}`);
});

test('sinif ve kademe sinirlari', () => {
  assert.equal(classOf(10).cls, 'E');
  assert.equal(classOf(30).cls, 'D');
  assert.equal(classOf(50).cls, 'C');
  assert.equal(classOf(70).cls, 'B');
  assert.equal(classOf(90).cls, 'A');
  assert.equal(tierOf(15).short, 'ÇZ');
  assert.equal(tierOf(35).short, 'Z');
  assert.equal(tierOf(55).short, 'O');
  assert.equal(tierOf(75).short, 'G');
  assert.equal(tierOf(95).short, 'ÇG');
  // seviye araligi ile uretim
  const r = lcg(9);
  for (let i = 0; i < 200; i++) {
    const b = generateBot(r, { minLevel: 2, maxLevel: 4 });
    assert.ok(b.level >= 2 && b.level <= 4);
  }
});

test('dusunme gecikmesi 2000-5000 ms', () => {
  assert.equal(thinkDelayMs({ micro: { think: 0 } }), 2000);
  assert.equal(thinkDelayMs({ micro: { think: 1 } }), 5000);
  assert.equal(thinkDelayMs({ micro: { think: 0.5 } }), 3500);
  const r = lcg(3);
  for (let i = 0; i < 500; i++) {
    const d = thinkDelayMs({ micro: { think: r() } }, r);
    assert.ok(d >= 2000 && d <= 5000, String(d));
  }
});

test('isimler: 100 benzersiz, secim tekrarsiz', () => {
  assert.equal(NAMES.length, 100);
  assert.equal(new Set(NAMES).size, 100);
  const p = pickNames(5, lcg(3), ['Ayşe']);
  assert.equal(new Set(p).size, 5);
  assert.ok(!p.includes('Ayşe'));
});

// Botlar arasi tam oyun: her karar gecerli olmali, oyun bitmeli ya da sure sinirina dayanmali.
function botGame(seed, n, settings = {}, maxSteps = 30000) {
  const rand = lcg(seed * 31 + 7);
  const traits = Array.from({ length: n }, () => generateBot(rand));
  const memos = Array.from({ length: n }, () => ({}));
  let s = createGame({ players: Array.from({ length: n }, (_, i) => ({ name: 'B' + i })), settings, seed, now: 0 });
  let now = 0;
  let steps = 0;
  let trades = 0;
  let auctions = 0;
  while (s.phase !== 'GAME_OVER' && steps++ < maxSteps) {
    now += 1500;
    const actor = s.phase === 'TRADE' ? s.trade.to : s.actor;
    let a = decide(s, actor, traits[actor], rand, memos[actor]);
    assert.ok(a, `bot hamle bulamadi: faz ${s.phase} oyuncu ${actor}`);
    let r = applyAction(s, actor, a, { now });
    if (r.error) {
      // gecersiz bot hamlesi bir hatadir
      assert.fail(`gecersiz bot hamlesi ${JSON.stringify(a)} faz ${s.phase}: ${r.error}`);
    }
    if (a.type === 'TRADE_PROPOSE') trades++;
    if (s.phase !== 'AUCTION' && r.state.phase === 'AUCTION') auctions++;
    s = r.state;
    // Sonsuz dongu onleme: cok uzun oyunda sure siniri ile bitir
    if (s.turnNo > 1500) break;
  }
  return { s, steps, trades, auctions };
}

test('botlar arasi oyun: gecersiz hamle yok, cogu oyun biter', () => {
  let over = 0;
  let trades = 0;
  let auctions = 0;
  const N = 16;
  for (let seed = 1; seed <= N; seed++) {
    const n = 2 + (seed % 5);
    const out = botGame(seed, n);
    if (out.s.phase === 'GAME_OVER') over++;
    trades += out.trades;
    auctions += out.auctions;
  }
  assert.ok(over >= N * 0.5, `biten oyun: ${over}/${N}`);
  console.log(`  [bilgi] biten ${over}/${N}, takas teklifi ${trades}, muzayede ${auctions}`);
});

test('bot oyunu: ev kurallari farkli', () => {
  const out = botGame(77, 4, { houseRules: { freeParkingJackpot: true, doubleGoLanding: true, noBuyFirstLap: true, rentInJail: false, evenBuild: false, auction: false } });
  assert.ok(out.steps > 50);
});

// ---- Ozelliklerin gozle gorulur ve sinirli etkisi (tohumlu, deterministik)
import { experiment } from '../tools/sim.js';
import { blunder, jit, norm } from '../src/model.js';

const meanOf = (xs) => xs.reduce((a, b) => a + b, 0) / (xs.length || 1);

test('istikrar: dusuk istikrar daha cok hata ve sapma uretir', () => {
  const mk = (c) => norm({ traits: { cash: 50, risk: 50, liquidation: 50, setFocus: 50, build: 50, railUtil: 50, tradeFlex: 50, blocking: 50, tactics: 50, consistency: c }, micro: { favGroup: null, tempo: 0, think: 0.5 } });
  const lo = mk(10), hi = mk(95);
  const r = lcg(11);
  let bl = 0, bh = 0, jl = 0, jh = 0;
  const N = 20000;
  for (let i = 0; i < N; i++) { if (blunder(r, lo)) bl++; if (blunder(r, hi)) bh++; jl += Math.abs(jit(r, lo)); jh += Math.abs(jit(r, hi)); }
  assert.ok(bl > 4 * bh + 50, `hata ${bl} vs ${bh}`);
  assert.ok(jl > 3 * jh, `sapma ${jl} vs ${jh}`);
  assert.ok(bl / N < 0.25, 'hata orani sinirli');
});

test('ozellikler davranisi yonlendirir, oyun sonuna etkisi sinirli kalir', { timeout: 120000 }, () => {
  // [ozellik, metrik, en az oran (yuksek/dusuk)]
  const checks = [['build', 'builds', 1.3], ['tradeFlex', 'tradesAcc', 1.5], ['risk', 'paid', 1.3], ['tactics', 'jailStay', 1.5]];
  for (const [k, metric, ratio] of checks) {
    const { lo, hi } = experiment(k, 10, 95, 40, 4, 160);
    const a = meanOf(lo.map((x) => x[metric])), b = meanOf(hi.map((x) => x[metric]));
    const ok = metric === 'jailStay' ? b - a > 1 : b > a * ratio;
    assert.ok(ok, `${k}.${metric}: ${a.toFixed(2)} -> ${b.toFixed(2)}`);
    const sa = meanOf(lo.map((x) => x.share)), sb = meanOf(hi.map((x) => x.share));
    assert.ok(Math.abs(sb - sa) < 0.25, `${k} sonuc etkisi sinirsiz: ${sa.toFixed(3)} -> ${sb.toFixed(3)}`);
  }
});
