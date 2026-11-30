// Lobi: koltuklar, piyon secimi, bot arketip/seviye/ozellik gorunumu, toplu bot, ayarlar ve ev kurallari.
import { fmt } from '/shared/util.js';
import { TRAIT_KEYS, TRAIT_LABELS, TRAIT_GROUPS, GROUP_LABELS, TIERS, tierOf, CLASSES } from '/shared/traits.js';
import { h, parseMoney, PLAYER_COLORS } from './util.js';
import { A, send, toast } from './state.js';
import { leaveRoom } from './app.js';

const RULE_LABELS = {
  auction: 'Satın alınmayan mülk müzayedeye çıksın',
  evenBuild: 'Eşit yapılaşma zorunlu (evler dengeli dağıtılır)',
  rentInJail: 'Kodes\'tekiler de kira toplayabilsin',
  freeParkingJackpot: 'Vergi ve cezalar Ücretsiz Otopark\'ta birikir, oraya inen alır',
  doubleGoLanding: 'Başlangıç\'a tam inene çifte maaş',
  noBuyFirstLap: 'İlk turda mülk satın alınamaz',
  tradeLock: 'Mülklerin %70\'i satın alınana (ya da bir renk seti tamamlanana) kadar takas kapalı',
  buildOnLand: 'Yalnızca ayak bastığın renk grubuna bina yapılır, her arsaya tur başına en fazla bir ev/otel',
  cardMult: 'Şans/Kamu Fonu kart tutarları, tahtadaki en yüksek bina seviyesiyle çarpılır (ev yok ×1, 1 ev ×1,5, 2 ev ×2 … otel ×3,5)',
  rentExempt: 'Takasa kira muafiyeti (en fazla 5 tur) eklenebilir',
  extraCards: 'Ek Şans ve Kamu Fonu kartları (her desteye 16 ek kart; kira kartı, borsa, bina ruhsatı, servet vergisi…)',
};
const BANDS = [
  { label: 'Çok zayıf – Orta', min: 1, max: 3 },
  { label: 'Zayıf – Güçlü', min: 2, max: 4 },
  { label: 'Orta – Çok güçlü', min: 3, max: 5 },
];
export const levelName = (l) => TIERS[l - 1].name;
export const pieceSrc = (id) => `/assets/tokens/tok-${id}-hero.png`;

let openSeat = null; // genisletilmis bot satiri
let pickerSeat = null; // piyon secici acik koltuk
let addChoice = 'rastgele';

function meter(level) {
  return h('span', { class: `meter l${level}`, title: levelName(level) }, [1, 2, 3, 4, 5].map((i) => h('i', { class: i <= level ? 'on' : '' })));
}

function traitPanel(bot) {
  const groups = Object.entries(TRAIT_GROUPS).map(([g, keys]) => h('div', { class: 'tgroup' },
    h('div', { class: 'tg-title' }, GROUP_LABELS[g]),
    keys.map((k) => {
      const v = bot.traits[k], t = tierOf(v);
      return h('div', { class: `trait t${t.level}` },
        h('span', { class: 'tn' }, TRAIT_LABELS[k]),
        h('span', { class: 'tb' }, h('i', { style: { width: `${v}%` } })),
        h('span', { class: 'tv' }, v),
        h('span', { class: 'tt', title: t.name }, t.short));
    })));
  return h('div', { class: 'traits' }, groups);
}

function piecePicker(L, seat) {
  const taken = new Set(L.seats.filter((s) => s.seat !== seat.seat && s.piece).map((s) => s.piece));
  return h('div', { class: 'picker' }, L.pieces.map((p) => h('button', {
    class: `pk${p.id === seat.piece ? ' sel' : ''}`, disabled: taken.has(p.id), title: p.name,
    onclick: () => {
      pickerSeat = null;
      if (seat.kind === 'human') send({ type: 'piece.set', piece: p.id });
      else send({ type: 'seat.set', seat: seat.seat, kind: 'bot', piece: p.id, keep: true });
    },
  }, h('img', { src: pieceSrc(p.id), alt: p.name }), h('small', {}, p.name))));
}

function seatRow(seat, L, host) {
  const you = seat.seat === L.you;
  const canPick = seat.kind === 'human' ? you : (seat.kind === 'bot' && host);
  const pbtn = seat.piece
    ? h('button', { class: 'piece', disabled: !canPick, title: 'Piyon seç', onclick: () => { pickerSeat = pickerSeat === seat.seat ? null : seat.seat; rerender(); } },
      h('img', { src: pieceSrc(seat.piece), alt: '' }))
    : h('span', { class: 'piece empty' });
  const dot = h('span', { class: 'dot', style: { background: PLAYER_COLORS[seat.seat] } });
  let body, actions = null, extra = null;
  if (seat.kind === 'human') {
    body = h('div', { class: 'sbody' }, h('span', { class: 'sname' }, seat.name, you ? h('em', {}, ' (sen)') : '', seat.seat === L.host ? h('span', { class: 'badge' }, 'oda sahibi') : ''));
  } else if (seat.kind === 'bot') {
    const b = seat.bot;
    const open = openSeat === seat.seat;
    body = h('div', { class: 'sbody bot' },
      h('div', { class: 'line1' }, h('span', { class: 'sname' }, seat.name, h('span', { class: 'badge bot' }, 'BOT')), h('span', { class: 'arch' }, b.archetype)),
      h('div', { class: 'line2' },
        h('span', { class: `cls c${b.cls}`, title: CLASSES.find((c) => c.cls === b.cls).name }, `Sınıf ${b.cls}`),
        meter(b.level), h('span', { class: 'lvl' }, levelName(b.level)), h('span', { class: 'avg' }, `ort. ${b.avg}`)));
    extra = open ? traitPanel(b) : null;
    actions = h('span', { class: 'sact' },
      h('button', { class: 'btn small', onclick: () => { openSeat = open ? null : seat.seat; rerender(); } }, open ? 'Özellikleri gizle' : 'Özellikler'),
      host ? [h('button', { class: 'btn small', title: 'Aynı arketipten yeni bot', onclick: () => send({ type: 'seat.set', seat: seat.seat, kind: 'bot', archetype: b.archetype }) }, 'Yenile'),
        h('button', { class: 'btn small danger', onclick: () => send({ type: 'seat.set', seat: seat.seat, kind: 'open' }) }, 'Kaldır')] : null);
  } else {
    body = h('div', { class: 'sbody' }, h('span', { class: 'sname empty' }, 'Boş koltuk (başlarken rastgele bot oturur)'));
    if (host) {
      const sel = h('select', { onchange: (e) => { addChoice = e.target.value; } },
        h('option', { value: 'rastgele' }, 'Rastgele'),
        h('optgroup', { label: 'Seviye' }, [1, 2, 3, 4, 5].map((l) => h('option', { value: `L${l}`, selected: addChoice === `L${l}` }, `${l} · ${levelName(l)}`))),
        h('optgroup', { label: 'Arketip' }, L.archetypes.map((a) => h('option', { value: `A:${a.name}`, selected: addChoice === `A:${a.name}` }, `${a.name} (${levelName(a.level)})`))));
      sel.value = addChoice;
      actions = h('span', { class: 'sact' }, sel, h('button', { class: 'btn small primary', onclick: () => {
        const msg = { type: 'seat.set', seat: seat.seat, kind: 'bot' };
        if (addChoice.startsWith('L')) { msg.minLevel = msg.maxLevel = Number(addChoice.slice(1)); } else if (addChoice.startsWith('A:')) msg.archetype = addChoice.slice(2);
        send(msg);
      } }, 'Bot ekle'));
    }
  }
  return h('div', { class: `seat${seat.kind === 'bot' ? ' isbot' : ''}` },
    h('div', { class: 'srow' }, dot, pbtn, body, actions),
    pickerSeat === seat.seat ? piecePicker(L, seat) : null, extra);
}

function rerender() {
  const root = document.getElementById('root');
  if (A.screen !== 'lobby') return;
  const y = document.querySelector('.lobby')?.scrollTop ?? 0;
  root.replaceChildren(lobbyView());
  const lb = document.querySelector('.lobby'); if (lb) lb.scrollTop = y;
}

export function lobbyView() {
  const L = A.lobby;
  const host = A.host;
  const link = `${location.origin}/?oda=${L.room}`;
  const s = L.settings;
  const set = (patch) => send({ type: 'lobby.set', ...patch });
  const timeSel = h('select', { disabled: !host, onchange: (e) => set({ settings: { timeLimitMinutes: e.target.value === '' ? null : Number(e.target.value) } }) },
    h('option', { value: '' }, 'Süresiz (tek oyuncu kalana kadar)'),
    L.timeOptions.map((m) => h('option', { value: m, selected: s.timeLimitMinutes === m }, `${m} dakika`)));
  if (s.timeLimitMinutes == null) timeSel.value = '';
  const multIn = h('input', { type: 'text', value: s.mult.toLocaleString('tr'), disabled: !host, inputmode: 'numeric', class: 'num',
    onchange: (e) => { const n = parseMoney(e.target.value); if (n >= 1) set({ settings: { mult: n } }); else e.target.value = s.mult.toLocaleString('tr'); } });
  const nBots = L.seats.filter((x) => x.kind === 'bot').length;
  return h('div', { class: 'lobby' },
    h('div', { class: 'lobby-card' },
      h('div', { class: 'lobby-head' },
        h('div', {}, h('div', { class: 'small' }, 'Oda kodu'), h('div', { class: 'roomcode' }, L.room)),
        h('button', { class: 'btn', onclick: async () => { try { await navigator.clipboard.writeText(link); toast('Davet bağlantısı kopyalandı.'); } catch { toast(link); } } }, 'Davet Bağlantısını Kopyala')),
      h('h3', {}, 'Oyuncular ve botlar'),
      h('div', { class: 'seats' }, L.seats.map((seat) => seatRow(seat, L, host))),
      host ? h('div', { class: 'bulk' },
        h('span', { class: 'small' }, 'Boş koltukları botlarla doldur:'),
        BANDS.map((b) => h('button', { class: 'btn small', onclick: () => send({ type: 'bots.fill', minLevel: b.min, maxLevel: b.max }) }, b.label)),
        nBots ? h('button', { class: 'btn small', onclick: () => send({ type: 'bots.fill', minLevel: 1, maxLevel: 5, replace: true }) }, 'Tüm botları yenile') : null) : null,
      h('h3', {}, 'Ayarlar', host ? '' : h('span', { class: 'small' }, '  (yalnızca oda sahibi değiştirir)')),
      h('div', { class: 'form' },
        h('label', {}, 'Oyuncu sayısı', h('select', { disabled: !host, onchange: (e) => set({ playerCount: Number(e.target.value) }) },
          [2, 3, 4, 5, 6].map((n) => h('option', { value: n, selected: n === L.playerCount }, `${n} oyuncu`)))),
        h('label', {}, 'Başlangıç parası (baz)', h('select', { disabled: !host, onchange: (e) => set({ settings: { startCash: Number(e.target.value) } }) },
          L.cashOptions.map((c) => h('option', { value: c, selected: c === s.startCash }, `${c.toLocaleString('tr')} → ${fmt(c * s.mult)}`)))),
        h('label', {}, 'Para çarpanı', multIn, h('span', { class: 'small' }, `Orijinal tutarlar × ${s.mult.toLocaleString('tr')} (Başlangıç maaşı ${fmt(200 * s.mult)})`)),
        h('label', {}, 'Oyun süresi', timeSel)),
      h('h3', {}, 'Bina stoku'),
      h('div', { class: 'form' },
        h('label', {}, 'Ev sayısı (standart 32)', h('input', { type: 'number', class: 'num', min: 32, max: 48, step: 1, value: s.houses, disabled: !host,
          onchange: (e) => { const n = Math.min(48, Math.max(32, Math.round(Number(e.target.value) || 32))); e.target.value = n; set({ settings: { houses: n } }); } }), h('span', { class: 'small' }, '32 – 48')),
        h('label', {}, 'Otel sayısı (standart 12)', h('input', { type: 'number', class: 'num', min: 12, max: 18, step: 1, value: s.hotels, disabled: !host,
          onchange: (e) => { const n = Math.min(18, Math.max(12, Math.round(Number(e.target.value) || 12))); e.target.value = n; set({ settings: { hotels: n } }); } }), h('span', { class: 'small' }, '12 – 18'))),
      h('h3', {}, 'Ev kuralları'),
      h('div', { class: 'rules' }, Object.entries(RULE_LABELS).map(([k, label]) =>
        h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: !!s.houseRules[k], disabled: !host, onchange: (e) => set({ settings: { houseRules: { [k]: e.target.checked } } }) }), label))),
      h('p', { class: 'small' }, 'Karar süresi 30 sn · takas teklifi hazırlama 60 sn · gelen teklifi değerlendirme 60 sn (bu sürelerde tur süresi durur).'),
      h('div', { class: 'lobby-foot' },
        h('button', { class: 'btn', onclick: leaveRoom }, 'Odadan Çık'),
        host ? h('button', { class: 'btn primary big', onclick: () => send({ type: 'start' }) }, 'Oyunu Başlat') : h('span', { class: 'small' }, 'Oda sahibinin başlatması bekleniyor…'))));
}
void TRAIT_KEYS;
