// 12 arketip: ozellik basina [min, max] araligi. Bot uretilirken her ozellik kendi araligindan cekilir.
import { TRAIT_KEYS, average, classOf } from './traits.js';
import { GROUPS } from '../../engine/src/index.js';

// sira: cash, risk, liquidation, setFocus, build, railUtil, tradeFlex, blocking, tactics, consistency
const A = (name, level, ...r) => ({ name, level, ranges: Object.fromEntries(TRAIT_KEYS.map((k, i) => [k, r[i]])) });

export const ARCHETYPES = [
  A('Dağınık Çaylak', 1, [5, 18], [12, 28], [5, 18], [8, 22], [10, 25], [15, 35], [10, 25], [5, 15], [8, 20], [10, 24]),
  A('Sabırsız Harcayıcı', 2, [12, 24], [55, 75], [18, 32], [25, 42], [45, 65], [25, 45], [20, 38], [15, 30], [25, 42], [22, 38]),
  A('Temkinli Kasacı', 3, [65, 82], [18, 34], [50, 68], [35, 52], [30, 48], [45, 62], [35, 52], [30, 48], [35, 52], [55, 72]),
  A('Set Avcısı', 3, [38, 54], [48, 66], [40, 58], [68, 85], [45, 62], [22, 38], [52, 70], [45, 62], [42, 58], [45, 62]),
  A('Fırsatçı Tüccar', 3, [42, 60], [42, 60], [45, 62], [45, 62], [35, 55], [40, 58], [70, 88], [48, 66], [55, 74], [38, 55]),
  A('Kentsel Geliştirici', 4, [58, 74], [55, 72], [62, 78], [72, 86], [75, 90], [35, 52], [48, 66], [52, 68], [55, 72], [62, 78]),
  A('Blokajcı / Kapı Bekçisi', 4, [55, 72], [45, 62], [58, 74], [55, 72], [48, 66], [42, 60], [35, 54], [78, 94], [62, 78], [60, 76]),
  A('Sabit Gelirci (Altyapı)', 4, [68, 84], [35, 52], [66, 82], [42, 60], [45, 62], [80, 95], [50, 68], [48, 65], [52, 68], [66, 82]),
  A('Esnek Diplomat', 4, [60, 76], [48, 65], [64, 80], [62, 78], [58, 75], [48, 66], [82, 96], [58, 74], [65, 82], [62, 78]),
  A('Hesapçı Stratejist', 5, [76, 90], [58, 74], [78, 92], [78, 92], [74, 88], [58, 74], [68, 84], [72, 86], [78, 92], [80, 94]),
  A('Agresif Piyasa Hakimi', 5, [72, 86], [74, 88], [75, 88], [84, 98], [82, 96], [52, 70], [64, 80], [80, 94], [76, 90], [76, 90]),
  A('Uyarlanabilir Büyük Usta', 5, [78, 92], [62, 78], [80, 94], [80, 94], [76, 90], [65, 82], [78, 92], [76, 90], [84, 98], [82, 96]),
];
export const ARCHETYPE_BY_NAME = Object.fromEntries(ARCHETYPES.map((a) => [a.name, a]));

const randInt = (rand, lo, hi) => lo + Math.floor(rand() * (hi - lo + 1));
// Araligin ortasina hafif yigilan cekilis (iki tekduze rastgelenin ortalamasi).
const draw = (rand, [lo, hi]) => Math.max(lo, Math.min(hi, Math.round(lo + ((rand() + rand()) / 2) * (hi - lo))));

// Bir bot uretir. opts: { archetype (ad), minLevel, maxLevel }
export function generateBot(rand = Math.random, opts = {}) {
  let pool = ARCHETYPES;
  if (opts.archetype && ARCHETYPE_BY_NAME[opts.archetype]) pool = [ARCHETYPE_BY_NAME[opts.archetype]];
  else if (opts.minLevel != null || opts.maxLevel != null) {
    const lo = opts.minLevel ?? 1, hi = opts.maxLevel ?? 5;
    const f = ARCHETYPES.filter((a) => a.level >= lo && a.level <= hi);
    if (f.length) pool = f;
  }
  const arch = pool[randInt(rand, 0, pool.length - 1)];
  const traits = {};
  for (const k of TRAIT_KEYS) traits[k] = draw(rand, arch.ranges[k]);
  const avg = Math.round(average(traits));
  const c = classOf(avg);
  const groups = Object.keys(GROUPS);
  // Mikro sapma: favori renk grubu ve erken/gec oyun egilimi (-1 erken ... +1 gec)
  const micro = { favGroup: groups[randInt(rand, 0, groups.length - 1)], tempo: Math.round((rand() * 2 - 1) * 100) / 100, think: Math.round(rand() * 100) / 100 };
  return { archetype: arch.name, level: c.level, cls: c.cls, avg, traits, micro };
}

// Eski API uyumu: yalnizca ozellikler
export function generateTraits(rand = Math.random) {
  return generateBot(rand).traits;
}
export const botSummary = (b) => ({ archetype: b.archetype, level: b.level, cls: b.cls, avg: b.avg, traits: b.traits, micro: b.micro });
