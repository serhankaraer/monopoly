// Modallar: mulk karti, takas hazirlama (60 sn), gelen teklif (60 sn), kart acilir penceresi.
import { SQUARES, GROUPS, GROUP_COLORS } from '/shared/data.js';
import { fmt } from '/shared/util.js';
import { h, parseMoney, PLAYER_COLORS } from './util.js';
import { A, act, toast, money, mult, now } from './state.js';

const $modal = () => document.getElementById('modal');
let timerEl = null;
export const ui = { trade: null };

export function closeModal(silent) {
  const m = $modal();
  m.hidden = true; m.replaceChildren(); ui.trade = null; timerEl = null;
  void silent;
}
export function openModal(content, { dismiss = true, wide = false } = {}) {
  const m = $modal();
  m.replaceChildren(h('div', { class: 'backdrop', onclick: dismiss ? () => closeModal() : null }), h('div', { class: `dialog${wide ? ' wide' : ''}` }, content));
  m.hidden = false;
}
export const isOpen = () => !$modal().hidden;

const gcol = (q) => (q.type === 'street' ? GROUP_COLORS[q.group] : '#8a8f8c');

export function propChip(sq) {
  const q = SQUARES[sq];
  return h('div', { class: 'propcard' }, h('i', { style: { background: gcol(q) } }), h('b', {}, q.name), bldTag(sq), h('span', {}, money(q.price)));
}
function bldTag(sq) {
  const n = A.st?.view?.props?.[sq]?.houses || 0;
  return n ? h('small', { class: 'bldtag' }, n === 5 ? ' 🏨' : ` 🏠×${n}`) : null;
}

// ---------------------------------------------------------------- mulk karti
export function showDeed(i) {
  const q = SQUARES[i];
  if (!['street', 'station', 'utility'].includes(q.type)) return;
  const v = A.st?.view;
  const mu = v ? v.settings.mult : 1;
  const pr = v?.props[i];
  const rows = [];
  let head;
  if (q.type === 'street') {
    head = h('div', { class: 'deed-head', style: { background: GROUP_COLORS[q.group], color: ['yellow', 'lightblue'].includes(q.group) ? '#161616' : '#fff' } }, h('small', {}, 'MÜLKİYET BELGESİ'), q.name);
    q.rent.forEach((r, k) => rows.push([k === 0 ? 'Kira' : k === 5 ? 'Otel' : `${k} ev`, fmt(r * mu)]));
    rows.push(['Set tamamsa (evsiz)', fmt(q.rent[0] * 2 * mu)], ['Ev / otel maliyeti', fmt(q.house * mu)]);
  } else if (q.type === 'station') {
    head = h('div', { class: 'deed-head grey' }, h('small', {}, 'MÜLKİYET BELGESİ'), q.name);
    [25, 50, 100, 200].forEach((r, k) => rows.push([`${k + 1} istasyon`, fmt(r * mu)]));
  } else {
    head = h('div', { class: 'deed-head grey' }, h('small', {}, 'MÜLKİYET BELGESİ'), q.name);
    rows.push(['1 kamu kuruluşu', 'zar × 4'], ['2 kamu kuruluşu', 'zar × 10'], ['Çarpan', fmt(mu)]);
  }
  rows.push(['Satın alma', fmt(q.price * mu)], ['İpotek değeri', fmt(q.price / 2 * mu)]);
  const owner = pr && pr.owner != null ? v.players[pr.owner].name : 'Sahipsiz';
  openModal(h('div', { class: 'deed' }, head, h('table', {}, rows.map(([a, b]) => h('tr', {}, h('td', {}, a), h('td', { class: 'r' }, b)))),
    h('p', { class: 'small' }, `Sahibi: ${owner}${pr?.mortgaged ? ' (ipotekli)' : ''}`), h('button', { class: 'btn', onclick: () => closeModal() }, 'Kapat')));
}

// ---------------------------------------------------------------- sans / kamu fonu
export function showCardPop(ev, v) {
  const who = v?.players[ev.pid]?.name ?? '';
  const box = document.getElementById('toasts');
  const pop = h('div', { class: `cardpop ${ev.deck}` },
    h('div', { class: 'cp-title' }, ev.deck === 'chance' ? 'ŞANS' : 'KAMU FONU'), h('div', { class: 'cp-who' }, who), h('div', { class: 'cp-text' }, ev.text));
  const pops = box.querySelectorAll('.cardpop');
  if (pops.length >= 2) pops[0].remove();
  box.append(pop);
  setTimeout(() => pop.classList.add('out'), 3800);
  setTimeout(() => pop.remove(), 4300);
}

// ---------------------------------------------------------------- iflas duyurusu
export function showBankrupt(ev, v) {
  const who = v?.players[ev.pid]?.name ?? 'Oyuncu';
  const to = ev.to != null ? v?.players[ev.to]?.name : null;
  const box = document.getElementById('toasts');
  const pop = h('div', { class: 'bankpop' },
    h('div', { class: 'bp-title' }, 'İFLAS!'),
    h('div', { class: 'bp-who' }, who),
    h('div', { class: 'bp-text' }, ev.auto
      ? `${fmt(ev.owed)} borcu, tüm varlığıyla (${fmt(ev.worth)}) bile ödenemiyor.`
      : 'İflas ilan etti.'),
    h('div', { class: 'bp-xfer' }, to
      ? `Tüm varlıkları (${fmt(ev.cash)} nakit, ${ev.props.length} mülk) ${to} oyuncusuna devredildi.`
      : `Varlıkları (${fmt(ev.cash)} nakit, ${ev.props.length} mülk) bankaya döndü.`));
  box.append(pop);
  const kill = () => { pop.classList.add('out'); setTimeout(() => pop.remove(), 500); };
  pop.addEventListener('click', kill);
  setTimeout(kill, 8000);
}

// ---------------------------------------------------------------- takas yardimcilari
function sideView(title, side) {
  const items = [];
  if (side.cash) items.push(h('div', { class: 'tcash' }, `💰 ${fmt(side.cash)}`));
  for (const sq of side.props) items.push(propChip(sq));
  if (side.jailCards) items.push(h('div', {}, `🎟️ Kodes kartı ×${side.jailCards}`));
  if (side.exempt) items.push(h('div', { class: 'texempt' }, `🛡️ ${side.exempt} tur kira muafiyeti`));
  if (!items.length) items.push(h('div', { class: 'small' }, '—'));
  return h('div', { class: 'tside' }, h('b', {}, title), items);
}
export const tradeSide = sideView;

function tickTimer() {
  if (!timerEl || !A.st) return;
  const left = Math.max(0, (A.st.deadline - now()) / 1000);
  timerEl.textContent = `${Math.ceil(left)} sn`;
  timerEl.classList.toggle('low', left <= 10);
}
setInterval(tickTimer, 250);

// ---------------------------------------------------------------- takas hazirlama (COMPOSE ya da karsi teklif)
// mode: 'new' (COMPOSE fazi) | 'counter' (gelen teklife karsi)
export function openComposer(mode, preset) {
  const m = A.st, v = m.view, me = m.you;
  const others = v.players.filter((p) => p.id !== me && !p.bankrupt);
  if (!others.length) return;
  const T = ui.trade = {
    mode,
    to: preset?.to ?? others[0].id,
    give: new Set(preset?.give?.props || []), get: new Set(preset?.get?.props || []),
    giveCash: preset?.give?.cash ? String(preset.give.cash) : '', getCash: preset?.get?.cash ? String(preset.get.cash) : '',
    giveCards: preset?.give?.jailCards || 0, getCards: preset?.get?.jailCards || 0,
    giveEx: preset?.give?.exempt || 0, getEx: preset?.get?.exempt || 0,
  };
  drawComposer();
}
export function drawComposer() {
  const m = A.st, v = m.view, me = m.you, T = ui.trade;
  if (!T) return;
  const others = v.players.filter((p) => p.id !== me && !p.bankrupt);
  const list = (pid, set) => {
    const sqs = Object.keys(v.props).map(Number).filter((i) => v.props[i].owner === pid).sort((a, b) => a - b);
    if (!sqs.length) return h('div', { class: 'small' }, 'Mülk yok');
    return h('div', { class: 'tlist' }, sqs.map((sq) => {
      const q = SQUARES[sq];
      const built = q.type === 'street' && GROUPS[q.group].some((i) => v.props[i].houses > 0);
      return h('label', { class: 'tp', title: built ? 'Bu renk grubunda bina var; grubun tüm mülkleri birlikte, binalarıyla devredilir.' : '' },
        h('input', { type: 'checkbox', checked: set.has(sq), onchange: (e) => {
          const on = e.target.checked;
          for (const i of built ? GROUPS[q.group] : [sq]) on ? set.add(i) : set.delete(i);
          if (built) drawComposer();
        } }),
        h('i', { style: { background: gcol(q) } }), q.name, bldTag(sq), v.props[sq].mortgaged ? h('small', {}, ' (ipotekli)') : '');
    }));
  };
  const myCards = v.players[me].cards.length, theirCards = v.players[T.to].cards.length;
  const cardSel = (n, key) => (n ? h('label', { class: 'small' }, 'Kodes kartı ', h('select', { onchange: (e) => { T[key] = Number(e.target.value); } }, Array.from({ length: n + 1 }, (_, k) => h('option', { value: k, selected: T[key] === k }, k)))) : null);
  const counter = T.mode === 'counter';
  const exSel = (key, label) => (v.settings.houseRules.rentExempt
    ? h('label', { class: 'small texsel' }, '🛡️ ', label, ' ', h('select', { onchange: (e) => { T[key] = Number(e.target.value); } },
      Array.from({ length: 6 }, (_, k) => h('option', { value: k, selected: T[key] === k }, k === 0 ? 'yok' : `${k} tur`))))
    : null);
  timerEl = h('span', { class: 'mtimer' }, '');
  const content = h('div', { class: 'tradebuilder' },
    h('div', { class: 'mhead' }, h('h3', {}, counter ? 'Karşı Teklif' : 'Takas Teklifi'), timerEl),
    h('p', { class: 'small' }, counter ? 'Teklif değerlendirme süresi akıyor; karşı teklif 60 sn’lik yeni bir süreyle karşı tarafa gider.' : 'Teklif hazırlama süresi 60 sn. Bu sürede tur süren durur.'),
    counter ? h('div', { class: 'with' }, `Kimle: ${v.players[T.to].name}`) : h('label', {}, 'Kimle? ', h('select', { onchange: (e) => { T.to = Number(e.target.value); T.get = new Set(); T.getCards = 0; drawComposer(); } },
      others.map((p) => h('option', { value: p.id, selected: p.id === T.to }, p.name)))),
    h('div', { class: 'trade2' },
      h('div', { class: 'tside' }, h('b', {}, 'Sen verirsin'), list(me, T.give),
        h('label', { class: 'small' }, 'Nakit ', h('input', { class: 'num', placeholder: 'ör. 2,5 (Mn)', value: T.giveCash, oninput: (e) => { T.giveCash = e.target.value; } })), cardSel(myCards, 'giveCards'), exSel('giveEx', 'Karşı taraf, mülklerime kira ödemesin:')),
      h('div', { class: 'tside' }, h('b', {}, 'Sen alırsın'), list(T.to, T.get),
        h('label', { class: 'small' }, 'Nakit ', h('input', { class: 'num', placeholder: 'ör. 500 Bin', value: T.getCash, oninput: (e) => { T.getCash = e.target.value; } })), cardSel(theirCards, 'getCards'), exSel('getEx', 'Ben, onun mülklerine kira ödemeyeyim:'))),
    h('p', { class: 'small' }, 'İpotekli mülk alan, ipotek değerinin %10’unu işlem bedeli olarak öder.'),
    h('div', { class: 'btns' },
      h('button', { class: 'btn primary', onclick: () => submitComposer() }, counter ? 'Karşı Teklifi Gönder' : 'Teklifi Gönder'),
      h('button', { class: 'btn', onclick: () => cancelComposer() }, counter ? 'Vazgeç' : 'Vazgeç (süre devam eder)')));
  const keep = ui.trade;
  openModal(content, { dismiss: false, wide: true });
  ui.trade = keep;
  tickTimer();
}
export function parseCash(s) {
  const t = String(s ?? '').trim();
  if (!t) return 0;
  if (/^\d+([.,]\d+)?$/.test(t)) { // birimsiz sayi: ceker carpanla ise 'Mn' say, degilse oldugu gibi
    const v = parseFloat(t.replace(',', '.'));
    return v < 1000 && mult() >= 1000 ? Math.round(v * 1e6) : Math.round(v);
  }
  return parseMoney(t);
}
function submitComposer() {
  const T = ui.trade;
  const gc = parseCash(T.giveCash), tc = parseCash(T.getCash);
  if (Number.isNaN(gc) || Number.isNaN(tc) || gc < 0 || tc < 0) { toast('Nakit tutarı anlaşılamadı. Örnek: 2,5 Mn', 'err'); return; }
  const give = { cash: gc, props: [...T.give], jailCards: T.giveCards, exempt: T.giveEx || 0 };
  const get = { cash: tc, props: [...T.get], jailCards: T.getCards, exempt: T.getEx || 0 };
  if (!give.cash && !give.props.length && !give.jailCards && !give.exempt && !get.cash && !get.props.length && !get.jailCards && !get.exempt) { toast('Teklif boş.', 'err'); return; }
  act({ type: T.mode === 'counter' ? 'TRADE_COUNTER' : 'TRADE_PROPOSE', to: T.to, give, get });
}
function cancelComposer() {
  const T = ui.trade;
  if (T?.mode === 'counter') { closeModal(); showIncoming(); } else { act({ type: 'TRADE_CLOSE' }); closeModal(); }
}

// ---------------------------------------------------------------- gelen teklif
export function showIncoming() {
  const m = A.st, v = m.view, t = v.trade;
  if (!t || t.to !== m.you) return;
  const name = (i) => v.players[i].name;
  timerEl = h('span', { class: 'mtimer' }, '');
  const content = h('div', { class: 'offer' },
    h('div', { class: 'mhead' }, h('h3', {}, `${name(t.from)} sana takas teklif ediyor`), timerEl),
    h('p', { class: 'small' }, `Değerlendirme süresi 60 sn; bu sürede tur süresi durur.${t.counters ? ` (Karşı teklif ${t.counters}/3)` : ''}`),
    h('div', { class: 'trade2' }, sideView(`${name(t.from)} veriyor`, t.give), sideView('Sen verirsin', t.get)),
    h('div', { class: 'btns' },
      h('button', { class: 'btn primary', onclick: () => act({ type: 'TRADE_ACCEPT' }) }, 'Kabul Et'),
      t.counters < 3 ? h('button', { class: 'btn', onclick: () => openComposer('counter', { to: t.from, give: t.get, get: t.give }) }, 'Karşı Teklif') : null,
      h('button', { class: 'btn danger', onclick: () => act({ type: 'TRADE_REJECT' }) }, 'Reddet')));
  openModal(content, { dismiss: false });
  tickTimer();
}

// Duruma gore modallari senkronla: COMPOSE (benim), TRADE (bana gelen)
export function syncTradeModals(m) {
  const v = m.view;
  if (v.phase === 'COMPOSE' && m.actor === m.you) {
    if (!ui.trade || ui.trade.mode !== 'new') openComposer('new');
  } else if (v.phase === 'TRADE' && v.trade.to === m.you) {
    if (!(ui.trade && ui.trade.mode === 'counter')) showIncoming();
  } else if (ui.trade || timerEl) {
    closeModal();
  }
}
