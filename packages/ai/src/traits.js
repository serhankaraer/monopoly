// Bot karakter ozellikleri: 10 ozellik, 3 grup, 1-100 olcegi, 5 kademe.
// Kaynak: "Monopoly Bot Tasarimi: Karakter Ozellikleri, Siniflar ve Arketipler".

export const TRAIT_KEYS = ['cash', 'risk', 'liquidation', 'setFocus', 'build', 'railUtil', 'tradeFlex', 'blocking', 'tactics', 'consistency'];

export const TRAIT_LABELS = {
  cash: 'Nakit likidite',
  risk: 'Risk iştahı',
  liquidation: 'Borç / ipotek yönetimi',
  setFocus: 'Set odağı',
  build: 'İnşaat hızı',
  railUtil: 'Demiryolu & kurum',
  tradeFlex: 'Takas esnekliği',
  blocking: 'Engelleme',
  tactics: 'Taktikçilik',
  consistency: 'İstikrar',
};

export const TRAIT_GROUPS = { A: ['cash', 'risk', 'liquidation'], B: ['setFocus', 'build', 'railUtil'], C: ['tradeFlex', 'blocking', 'tactics', 'consistency'] };
export const GROUP_LABELS = { A: 'Ekonomi ve risk', B: 'Portföy ve alan', C: 'Pazarlık ve taktik' };

// 5 kademe
export const TIERS = [
  { level: 1, name: 'Çok zayıf', short: 'ÇZ', min: 1, max: 20 },
  { level: 2, name: 'Zayıf', short: 'Z', min: 21, max: 40 },
  { level: 3, name: 'Orta', short: 'O', min: 41, max: 60 },
  { level: 4, name: 'Güçlü', short: 'G', min: 61, max: 80 },
  { level: 5, name: 'Çok güçlü', short: 'ÇG', min: 81, max: 100 },
];
export const tierOf = (v) => TIERS.find((t) => v <= t.max) || TIERS[4];

// Genel sinif (ortalamaya gore)
export const CLASSES = [
  { cls: 'E', name: 'Acemi / Çaylak', level: 1, min: 1, max: 25 },
  { cls: 'D', name: 'Amatör / Düzensiz', level: 2, min: 26, max: 42 },
  { cls: 'C', name: 'Standart / Kulüp oyuncusu', level: 3, min: 43, max: 62 },
  { cls: 'B', name: 'Uzman / Stratejist', level: 4, min: 63, max: 78 },
  { cls: 'A', name: 'Büyük usta / Meta', level: 5, min: 79, max: 100 },
];
export function classOf(avg) {
  const a = Math.round(avg);
  return CLASSES.find((c) => a <= c.max) || CLASSES[4];
}
export const average = (traits) => TRAIT_KEYS.reduce((s, k) => s + traits[k], 0) / TRAIT_KEYS.length;

// Dusunme gecikmesi 2-5 sn: botun gizli mikro parametresi (think) taban sureyi belirler,
// her hamlede kucuk bir sapma eklenir (rand verilirse). Arayuzde gosterilmez.
export const THINK_MIN_MS = 2000, THINK_MAX_MS = 5000;
export function thinkDelayMs(bot, rand) {
  const th = Math.min(1, Math.max(0, bot?.micro?.think ?? 0.5));
  const base = THINK_MIN_MS + th * (THINK_MAX_MS - THINK_MIN_MS);
  const jitter = rand ? (rand() * 2 - 1) * 600 : 0;
  return Math.round(Math.min(THINK_MAX_MS, Math.max(THINK_MIN_MS, base + jitter)));
}
