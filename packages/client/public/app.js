// Emlak Ticareti: Istanbul — istemci girisi: baglanti, ekran yonlendirme, ana sayfa.
import { h, parseMoney } from './util.js';
import { A, store, uid, toast, send, emit, sleep } from './state.js';
import { BoardArt } from './boardart.js';
import { lobbyView } from './lobby.js';
import { Game } from './hud.js';
import { closeModal, showCardPop, showBankrupt } from './modals.js';

const $root = document.getElementById('root');
export const art = new BoardArt();

// ---------------------------------------------------------------- baglanti
function connect(first) {
  A.fatal = false;
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  const ws = new WebSocket(`${proto}://${location.host}/ws`);
  A.ws = ws;
  ws.onopen = () => { A.retry = 0; setBanner(''); ws.send(JSON.stringify(first)); };
  ws.onmessage = (e) => { try { onMsg(JSON.parse(e.data)); } catch (err) { console.error(err); } };
  ws.onclose = () => {
    if (A.ws !== ws) return;
    A.ws = null;
    if (A.fatal || !A.room) return;
    setBanner('Bağlantı koptu, yeniden bağlanılıyor…');
    const delay = Math.min(5000, 600 * 2 ** A.retry++);
    setTimeout(() => { if (!A.ws && A.room && !A.fatal) connect({ type: 'join', room: A.room, name: A.name, token: A.token }); }, delay);
  };
}
function setBanner(t) {
  A.banner = t;
  let b = document.getElementById('banner');
  if (!t) { b?.remove(); return; }
  if (!b) { b = h('div', { id: 'banner' }); document.body.append(b); }
  b.textContent = t;
}
export function endSession(message) {
  A.fatal = true;
  A.room = null; A.you = null; A.st = null; A.lobby = null;
  A.game?.destroy(); A.game = null;
  store.set('room', null);
  history.replaceState(null, '', location.pathname);
  try { A.ws?.close(); } catch { /* */ }
  A.ws = null;
  setBanner('');
  A.screen = 'home';
  render();
  if (message) toast(message, 'err', 4500);
}
export function leaveRoom() { send({ type: 'leave' }); endSession(); }

function onMsg(m) {
  switch (m.type) {
    case 'joined':
      A.room = m.room; A.you = m.seat; A.host = m.host;
      store.set('room', m.room);
      history.replaceState(null, '', `?oda=${m.room}`);
      break;
    case 'host': A.host = m.host; if (A.screen === 'lobby') render(); break;
    case 'lobby':
      A.lobby = m; A.st = null; A.host = m.host === m.you; A.you = m.you;
      A.game?.destroy(); A.game = null;
      A.screen = 'lobby'; A.animPos = {}; A.animQueue = [];
      closeModal(true); render();
      break;
    case 'state': onState(m); break;
    case 'events': onEvents(m); break;
    case 'timer':
      if (A.st) {
        A.offset = m.serverNow - Date.now();
        A.st.seats = m.seats;
        if (m.deadline) A.st.deadline = m.deadline;
        A.game?.updatePlayers();
      }
      break;
    case 'error':
      if (m.fatal) endSession(m.message); else toast(m.message, 'err');
      break;
    default:
  }
}

function onState(m) {
  const prev = A.st;
  A.st = m;
  A.host = m.host === m.you;
  A.offset = m.serverNow - Date.now();
  A.timerTotal = Math.max(1000, m.deadline - m.serverNow);
  if (A.screen !== 'game' || !A.game) {
    A.screen = 'game';
    $root.replaceChildren();
    A.game = new Game($root, art);
    A.game.update(m, prev);
  } else A.game.update(m, prev);
}

// ---------------------------------------------------------------- olaylar / animasyon
function onEvents(m) {
  for (const ev of m.list) {
    if (ev.t === 'move') A.animQueue.push(ev);
    else if (ev.t === 'dice') A.game?.onDice(ev.dice);
    else if (ev.t === 'card') showCardPop(ev, A.st?.view);
    else if (ev.t === 'bankrupt') showBankrupt(ev, A.st?.view);
    A.game?.onEvent(ev);
  }
  runAnim();
}
async function runAnim() {
  if (A.animating) return;
  A.animating = true;
  while (A.animQueue.length) {
    const ev = A.animQueue.shift();
    const forward = !ev.jail && (ev.to > ev.from || ev.passed);
    A.animPos[ev.pid] = ev.from;
    A.game?.redrawTokens();
    if (forward) {
      let p = ev.from, guard = 0;
      while (p !== ev.to && guard++ < 41) {
        p = (p + 1) % 40;
        A.animPos[ev.pid] = p;
        A.game?.redrawTokens();
        await sleep(135);
      }
    } else {
      await sleep(250);
      A.animPos[ev.pid] = ev.to;
      A.game?.redrawTokens();
    }
    await sleep(160);
    if (!A.animQueue.some((e) => e.pid === ev.pid)) delete A.animPos[ev.pid];
    A.game?.redrawTokens();
  }
  A.animating = false;
}

// ---------------------------------------------------------------- ekranlar
export function render() {
  if (A.screen === 'game') return;
  $root.replaceChildren();
  if (A.screen === 'home') $root.append(homeView());
  else if (A.screen === 'lobby') $root.append(lobbyView());
}

function homeView() {
  const params = new URLSearchParams(location.search);
  const nameIn = h('input', { id: 'nick', maxlength: 16, placeholder: 'Takma adın', value: store.get('nick') || '', autocomplete: 'off' });
  const codeIn = h('input', { id: 'code', maxlength: 4, placeholder: 'ODA KODU', value: (params.get('oda') || '').toUpperCase(), autocomplete: 'off', class: 'code' });
  const go = (type) => {
    const name = nameIn.value.trim();
    if (name.length < 2) { toast('Takma ad en az 2 karakter olmalı.', 'err'); nameIn.focus(); return; }
    A.name = name; A.token = store.get('token') || uid(); store.set('token', A.token); store.set('nick', name);
    const msg = { type, name, token: A.token };
    if (type === 'join') {
      const code = codeIn.value.trim().toUpperCase();
      if (code.length !== 4) { toast('Oda kodu 4 karakter olmalı.', 'err'); codeIn.focus(); return; }
      msg.room = code;
    }
    A.fatal = false;
    connect(msg);
  };
  for (const i of [nameIn, codeIn]) i.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(codeIn.value.trim() ? 'join' : 'create'); });
  return h('div', { class: 'home' },
    h('div', { class: 'home-card' },
      h('div', { class: 'logo' }, 'MONOPOLY'),
      h('div', { class: 'logo-sub' }, 'EMLAK TİCARETİ · İSTANBUL'),
      h('p', { class: 'tag' }, 'Semtleri satın al, ev dik, rakiplerini iflasa sürükle.'),
      h('label', {}, 'Takma adın', nameIn),
      h('button', { class: 'btn primary big', onclick: () => go('create') }, 'Yeni Oda Kur'),
      h('div', { class: 'or' }, 'ya da'),
      h('div', { class: 'row' }, codeIn, h('button', { class: 'btn big', onclick: () => go('join') }, 'Odaya Katıl')),
      h('p', { class: 'small' }, '2–6 oyuncu · 3 boyutlu tahta · karakterli botlar · 30 saniye karar süresi')));
}

// ---------------------------------------------------------------- baslangic
(function boot() {
  A.token = store.get('token');
  A.name = store.get('nick') || '';
  A.mode = store.get('mode') || '3d';
  const saved = store.get('room');
  const urlRoom = new URLSearchParams(location.search).get('oda');
  if (A.token && A.name && saved && (!urlRoom || urlRoom.toUpperCase() === saved)) {
    A.room = saved;
    connect({ type: 'join', room: saved, name: A.name, token: A.token });
  }
  render();
})();
void emit; void parseMoney;
