// Oyun ekrani: sahne (3B/2B), ust cubuk, oyuncu kartlari, log, eylem paneli, kamera menusu, mulkler.
import { SQUARES, GROUP_COLORS, BASE } from '/shared/data.js';
import { fmt } from '/shared/util.js';
import { h, parseMoney, PLAYER_COLORS } from './util.js';
import { A, send, act, toast, store, money, mult, now } from './state.js';
import { Scene3D } from './scene3d.js';
import { View2D } from './view2d.js';
import { PRESETS } from './camera3d.js';
import { showDeed, closeModal, syncTradeModals, propChip, tradeSide } from './modals.js';
import { leaveRoom } from './app.js';
import { pieceSrc } from './lobby.js';

const RULE_BADGE = { freeParkingJackpot: 'Havuz' };
const hasWebGL = () => { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; } };

export class Game {
  constructor(root, art) {
    this.art = art;
    this.bid = '';
    this.logOpen = false;
    this.freeOpen = store.get('freeOpen') ?? (window.innerWidth > 860);
    this.panel = null; // 'camera' | 'props'
    this.follow = false;
    this.lastLog = 0;
    this.build(root);
    this.setMode(hasWebGL() ? (store.get('mode') || '3d') : '2d', true);
    this.timer = setInterval(() => this.tick(), 250);
    this.onKey = (e) => { if (e.key === 'Escape') { this.panel = null; this.syncPanels(); } };
    window.addEventListener('keydown', this.onKey);
    document.addEventListener('fullscreenchange', () => this.syncFs());
  }

  destroy() {
    clearInterval(this.timer);
    window.removeEventListener('keydown', this.onKey);
    this.s3?.dispose(); this.s2?.dispose();
    this.el.remove();
    closeModal(true);
  }

  // ------------------------------------------------------------ iskelet
  build(root) {
    const E = this.E = {
      stage: h('div', { class: 'stage' }),
      info: h('div', { class: 'topinfo' }),
      timer: h('div', { class: 'timerbox' }),
      tools: h('div', { class: 'tools' }),
      log: h('div', { class: 'logbox' }),
      players: h('div', { class: 'players' }),
      action: h('div', { class: 'action' }),
      camera: h('div', { class: 'popover cam', hidden: true }),
      props: h('div', { class: 'propspanel', hidden: true }),
      free: h('div', { class: 'freebox' }),
    };
    this.el = h('div', { class: 'game' }, E.stage, E.info, E.timer, E.tools, E.log, E.players, E.action, E.free, E.camera, E.props);
    root.append(this.el);
    this.buildTools();
    this.buildCameraMenu();
  }

  buildTools() {
    const E = this.E;
    this.b3 = h('button', { class: 'seg', onclick: () => this.setMode('3d') }, '3B');
    this.b2 = h('button', { class: 'seg', onclick: () => this.setMode('2d') }, '2B');
    this.bCam = h('button', { class: 'tbtn', title: 'Kamera', onclick: () => { this.panel = this.panel === 'camera' ? null : 'camera'; this.syncPanels(); } }, '🎥 Kamera');
    this.bFs = h('button', { class: 'tbtn', title: 'Tam ekran', onclick: () => this.toggleFs() }, '⛶');
    this.bProps = h('button', { class: 'tbtn', onclick: () => { this.panel = this.panel === 'props' ? null : 'props'; this.syncPanels(); } }, '🏠 Mülkler');
    E.tools.append(
      h('div', { class: 'segs' }, this.b3, this.b2), this.bCam, this.bProps, this.bFs,
      h('button', { class: 'tbtn', title: 'Oyundan çık', onclick: () => { if (confirm('Oyundan çıkarsan yerine bot geçer. Çıkılsın mı?')) leaveRoom(); } }, '⎋'));
  }

  buildCameraMenu() {
    const E = this.E;
    const mk = (label, min, max, key) => {
      const out = h('span', { class: 'sv' }, '');
      const inp = h('input', { type: 'range', min, max, step: 1, oninput: (e) => { this.s3?.rig.set({ [key]: Number(e.target.value) }); this.s3.rig.follow = false; this.followChk.checked = false; out.textContent = e.target.value; } });
      return { row: h('label', { class: 'crow' }, h('span', {}, label), inp, out), inp, out };
    };
    this.sl = { yaw: mk('Yön', -180, 180, 'yaw'), elev: mk('Yükseklik', 12, 89, 'elev'), dist: mk('Yakınlık (uzaklık)', 55, 340, 'dist') };
    // yakinlik kaydirgaci: dist*10
    this.sl.dist.inp.oninput = (e) => { const v = Number(e.target.value) / 10; this.s3?.rig.set({ dist: v }); this.sl.dist.out.textContent = v.toFixed(1); };
    this.followChk = h('input', { type: 'checkbox', onchange: (e) => { this.s3?.rig.setFollow(e.target.checked); } });
    E.camera.append(
      h('div', { class: 'ph' }, 'Kamera', h('button', { class: 'x', onclick: () => { this.panel = null; this.syncPanels(); } }, '✕')),
      h('div', { class: 'presets' }, Object.entries(PRESETS).map(([k, p]) => h('button', { class: 'chip', onclick: () => { this.s3?.rig.preset(k); this.followChk.checked = false; this.syncSliders(true); } }, p.name))),
      this.sl.yaw.row, this.sl.elev.row, this.sl.dist.row,
      h('label', { class: 'check' }, this.followChk, 'Sıradaki oyuncuyu takip et'),
      h('div', { class: 'hint' }, 'Tahtada basılı tutup sürükle: yatayda döndür, dikeyde yüksekliği değiştir. İki parmakla yakınlaştır / uzaklaştır, ya da fare tekerleği.'),
      h('button', { class: 'btn small', onclick: () => { this.s3?.rig.reset(); this.followChk.checked = false; this.syncSliders(true); } }, 'Sıfırla'));
  }
  syncSliders(force) {
    const r = this.s3?.rig; if (!r) return;
    const g = r.goal;
    const wrap = (a) => ((a + 540) % 360) - 180;
    if (force || this.panel === 'camera') {
      this.sl.yaw.inp.value = wrap(g.yaw); this.sl.yaw.out.textContent = Math.round(wrap(g.yaw));
      this.sl.elev.inp.value = g.elev; this.sl.elev.out.textContent = Math.round(g.elev);
      this.sl.dist.inp.value = g.dist * 10; this.sl.dist.out.textContent = g.dist.toFixed(1);
      this.followChk.checked = !!r.follow;
    }
  }
  syncPanels() {
    this.E.camera.hidden = this.panel !== 'camera';
    this.E.props.hidden = this.panel !== 'props';
    this.bCam.classList.toggle('on', this.panel === 'camera');
    this.bProps.classList.toggle('on', this.panel === 'props');
    if (this.panel === 'camera') this.syncSliders(true);
    if (this.panel === 'props') this.renderProps();
  }

  // ------------------------------------------------------------ mod (3B / 2B)
  setMode(mode, init) {
    if (mode === '3d' && !hasWebGL()) { toast('Bu cihazda 3B desteklenmiyor; 2B gösteriliyor.', 'err'); mode = '2d'; }
    A.mode = mode; store.set('mode', mode); this.el.classList.toggle('m2d', mode === '2d');
    this.b3.classList.toggle('on', mode === '3d'); this.b2.classList.toggle('on', mode === '2d');
    this.bCam.hidden = mode !== '3d';
    if (mode !== '3d' && this.panel === 'camera') this.panel = null;
    if (mode === '3d') {
      this.s2?.stop(); if (this.s2) this.s2.canvas.style.display = 'none';
      if (!this.s3) {
        this.s3 = new Scene3D(this.E.stage, this.art, { onTileClick: (i) => showDeed(i) });
        this.s3.rig.onManual = () => { this.followChk.checked = false; this.syncSliders(false); };
      }
      this.s3.renderer.domElement.style.display = '';
      this.s3.resize(); this.s3.start();
    } else {
      this.s3?.stop(); if (this.s3) this.s3.renderer.domElement.style.display = 'none';
      if (!this.s2) this.s2 = new View2D(this.E.stage, this.art, { onTileClick: (i) => showDeed(i) });
      this.s2.canvas.style.display = ''; this.s2.resize(); this.s2.start();
    }
    this.syncPanels();
    if (!init && A.st) this.refreshScene();
    else if (A.st) this.refreshScene();
  }
  get scene() { return A.mode === '3d' ? this.s3 : this.s2; }
  toggleFs() {
    if (document.fullscreenElement) document.exitFullscreen?.();
    else (document.documentElement.requestFullscreen?.() || Promise.resolve()).catch(() => toast('Tam ekran açılamadı.', 'err'));
  }
  syncFs() { this.bFs.classList.toggle('on', !!document.fullscreenElement); }

  // ------------------------------------------------------------ guncelleme
  refreshScene() {
    const m = A.st; if (!m) return;
    this.art.ready.then(() => {
      const view = m.view;
      this.scene?.setView(view, A.animPos, view.current);
      if (A.mode === '3d' && !this.diceInit) { this.s3.setDice(view.dice); }
    });
  }
  redrawTokens() { this.refreshScene(); }
  onDice(d) { this.diceInit = true; this.scene?.rollDice?.(d); }
  onEvent(ev) { void ev; }

  update(m, prev) {
    this.refreshScene();
    if (A.mode === '3d' && this.s3 && !this.diceInit && m.view.dice) { this.s3.setDice(m.view.dice); }
    this.renderInfo(); this.updatePlayers(); this.renderLog(); this.renderAction(); this.renderFree(); this.tick();
    if (this.panel === 'props') this.renderProps();
    syncTradeModals(m);
    // sira bana gectiyse kisa bir uyari
    if (prev && prev.view.current !== m.view.current && m.view.current === m.you && m.view.phase !== 'GAME_OVER') toast('Sıra sende!', 'info', 1600);
  }

  // ------------------------------------------------------------ ust cubuk
  renderInfo() {
    const v = A.st.view;
    const cur = v.players[v.current];
    const jackpot = v.settings.houseRules.freeParkingJackpot;
    const chips = [
      ['Oda', A.room], ['Tur', v.turnNo], ['Sıra', cur?.name ?? '-'],
      ['Çarpan', `×${v.settings.mult.toLocaleString('tr')}`],
    ];
    if (jackpot) chips.push(['Havuz', fmt(v.pool || 0)]);
    if (v.settings.timeLimitMinutes) chips.push(['Süre', `${v.settings.timeLimitMinutes} dk`]);
    this.E.info.replaceChildren(...chips.map(([k, val]) => h('div', { class: 'ichip' }, h('small', {}, k), h('b', {}, val))));
  }

  tick() {
    const m = A.st; if (!m) return;
    const box = this.E.timer, v = m.view;
    if (v.phase === 'GAME_OVER' || m.seats?.[m.actor]?.bot) { box.replaceChildren(); return; } // botlar icin sure gosterilmez
    const left = Math.max(0, (m.deadline - now()) / 1000);
    const actor = v.players[m.actor];
    const phaseLabel = { COMPOSE: 'Teklif hazırlanıyor', TRADE: 'Teklif değerlendiriliyor', ROLL: '', POST: '', BUY: '', AUCTION: 'Müzayede', DEBT: 'Borç' }[v.phase] || '';
    let bar = box.querySelector('.bar > i');
    if (!bar) { box.replaceChildren(h('div', { class: 'tline' }, h('span', { class: 'who' }), h('span', { class: 'secs' })), h('div', { class: 'bar' }, h('i')), h('div', { class: 'tnote' })); bar = box.querySelector('.bar > i'); }
    box.querySelector('.who').textContent = m.actor === m.you ? 'Senin kararın' : `${actor?.name ?? ''} düşünüyor`;
    box.querySelector('.secs').textContent = `${Math.ceil(left)} sn`;
    const total = v.phase === 'COMPOSE' ? v.settings.composeSeconds * 1000 : v.phase === 'TRADE' ? v.settings.tradeSeconds * 1000 : v.settings.turnSeconds * 1000;
    bar.style.width = `${Math.min(100, (left * 1000 / total) * 100)}%`;
    box.querySelector('.tnote').textContent = (v.phase === 'COMPOSE' || v.phase === 'TRADE') ? `${phaseLabel} · tur süresi durdu` : phaseLabel;
    box.classList.toggle('low', left <= 5);
    box.classList.toggle('mine', m.actor === m.you);
  }

  // ------------------------------------------------------------ oyuncular
  updatePlayers() {
    if (!A.st) return;
    const m = A.st, v = m.view;
    this.E.players.replaceChildren(...v.players.map((p) => {
      const st = m.seats?.[p.id] || {};
      const owned = Object.values(v.props).filter((x) => x.owner === p.id).length;
      const badges = [];
      if (p.id === m.you) badges.push(h('span', { class: 'badge you' }, 'sen'));
      if (st.human && !st.connected) badges.push(h('span', { class: 'badge off' }, st.bot ? 'bot devraldı' : 'bağlantı yok'));
      else if (st.bot && !st.human) badges.push(h('span', { class: 'badge bot' }, 'BOT'));
      if (p.inJail) badges.push(h('span', { class: 'badge jail' }, 'Kodes'));
      if (p.cards.length) badges.push(h('span', { class: 'badge card' }, `🎟️×${p.cards.length}`));
      if (p.bankrupt) badges.push(h('span', { class: 'badge off' }, 'iflas'));
      return h('div', { class: `pcard${p.id === v.current && v.phase !== 'GAME_OVER' ? ' cur' : ''}${p.bankrupt ? ' dead' : ''}`, style: { '--pc': PLAYER_COLORS[p.id % PLAYER_COLORS.length] } },
        p.piece ? h('img', { class: 'pimg', src: pieceSrc(p.piece), alt: '' }) : h('span', { class: 'dot' }),
        h('div', { class: 'pmid' }, h('div', { class: 'pname' }, p.name), h('div', { class: 'pbad' }, badges)),
        h('div', { class: 'pright' }, h('b', { class: 'pcash' }, fmt(p.cash)), h('small', {}, `🏠 ${owned}`)));
    }));
  }

  // ------------------------------------------------------------ log
  renderLog() {
    const log = A.st.view.log;
    const box = this.E.log;
    const last = log[log.length - 1] || '';
    if (!this.logOpen) {
      box.className = 'logbox';
      box.replaceChildren(h('button', { class: 'lastline', title: 'Tüm olayları göster', onclick: () => { this.logOpen = true; this.renderLog(); } }, h('span', { class: 'lg-ico' }, '📜'), h('span', { class: 'lg-txt' }, last), h('span', { class: 'lg-more' }, '▾')));
    } else {
      box.className = 'logbox open';
      const list = h('div', { class: 'loglist' }, log.map((t) => h('div', { class: 'lg' }, t)));
      box.replaceChildren(h('div', { class: 'loghead' }, 'Olaylar', h('button', { class: 'x', onclick: () => { this.logOpen = false; this.renderLog(); } }, '✕')), list);
      list.scrollTop = list.scrollHeight;
    }
  }

  // ------------------------------------------------------------ eylem paneli
  renderAction() {
    const box = this.E.action;
    const a = document.activeElement; const keepId = a && a.id; const sel = a && a.selectionStart != null ? [a.selectionStart, a.selectionEnd] : null;
    this.buildAction(box);
    if (keepId) { const n = document.getElementById(keepId); if (n) { n.focus(); if (sel && n.setSelectionRange) try { n.setSelectionRange(...sel); } catch { /* */ } } }
  }
  buildAction(box) {
    const m = A.st, v = m.view, me = m.you;
    const L = m.legal;
    const hasL = (t) => L.find((x) => x.type === t);
    const btn = (label, action, cls = 'primary', extra = {}) => h('button', { class: `btn ${cls}`, onclick: () => (typeof action === 'function' ? action() : act(action)), ...extra }, label);
    const name = (i) => v.players[i]?.name ?? '';
    const meP = v.players[me];
    box.replaceChildren();
    box.className = 'action';
    if (v.phase === 'GAME_OVER') { box.classList.add('big'); return box.append(this.gameOver()); }
    const mine = v.current === me;
    const note = (t) => box.append(h('p', { class: 'note' }, t));
    if (meP.bankrupt) note('İflas ettin. Oyunu izlemeye devam edebilirsin.');
    if (v.phase === 'ROLL' || v.phase === 'POST') {
      if (!mine) return note(`Sıra ${name(v.current)} oyuncusunda.`);
      const row = h('div', { class: 'btns' });
      if (v.phase === 'ROLL' && meP.inJail) box.append(h('p', { class: 'note' }, `Kodes'tesin (${meP.jailTries}/3 deneme). Çift atarak çık ya da kefalet öde.`));
      if (v.phase === 'POST' && v.extraRoll) box.append(h('p', { class: 'note' }, 'Çift attın, bir kez daha zar atabilirsin.'));
      if (hasL('ROLL')) row.append(btn(v.phase === 'POST' ? 'Tekrar Zar At' : '🎲 Zar At', { type: 'ROLL' }));
      if (hasL('JAIL_PAY')) row.append(btn(`Kefalet Öde (${money(BASE.jailFee)})`, { type: 'JAIL_PAY' }, ''));
      if (hasL('JAIL_USE_CARD')) row.append(btn('Kodes Kartını Kullan', { type: 'JAIL_USE_CARD' }, ''));
      if (hasL('END_TURN')) row.append(btn('Turu Bitir', { type: 'END_TURN' }, v.extraRoll ? '' : 'primary'));
      if (hasL('TRADE_OPEN')) row.append(btn('🤝 Takas', { type: 'TRADE_OPEN' }, ''));
      else if (v.tradeInfo?.locked) row.append(h('button', { class: 'btn', disabled: true, title: 'Takas, mülklerin %70\'i satın alınınca ya da bir renk seti tamamlanınca açılır.' }, '🤝 Takas'));
      box.append(row);
      if (v.tradeInfo?.locked) box.append(h('p', { class: 'small tlock' }, `Takas kapalı: ${v.tradeInfo.owned}/${v.tradeInfo.need} mülk satın alındı. Bir renk seti tamamlanırsa da açılır.`));
    } else if (v.phase === 'BUY') {
      const sq = v.buy.sq;
      if (m.actor !== me) return note(`${name(m.actor)}, ${SQUARES[sq].name} mülkünü alıp almayacağına karar veriyor.`);
      box.append(h('h4', {}, 'Boş mülke geldin'), propChip(sq),
        h('p', { class: 'small' }, v.settings.houseRules.auction ? 'Vazgeçersen mülk herkese müzayedeyle açılır.' : 'Vazgeçersen mülk sahipsiz kalır.'),
        h('div', { class: 'btns' }, hasL('BUY') ? btn(`Satın Al (${fmt(v.buy.price)})`, { type: 'BUY' }) : h('span', { class: 'note' }, 'Nakdin yetmiyor.'), btn('Vazgeç', { type: 'DECLINE_BUY' }, '')));
    } else if (v.phase === 'AUCTION') {
      const au = v.auction;
      const bid = hasL('BID');
      box.append(h('h4', {}, 'Müzayede'), propChip(au.sq),
        h('p', { class: 'hi' }, au.highBidder == null ? 'Henüz teklif yok.' : `En yüksek teklif: ${fmt(au.high)} — ${name(au.highBidder)}`),
        h('div', { class: 'chips' }, au.order.map((id) => h('span', { class: `chip${au.active.includes(id) ? '' : ' out'}${id === m.actor ? ' now' : ''}`, style: { borderColor: PLAYER_COLORS[id] } }, name(id)))));
      if (m.actor === me && bid) {
        const inc = 10 * mult();
        if (!this.bid || parseMoney(this.bid) < bid.min) this.bid = String(bid.min);
        const inp = h('input', { id: 'bidin', class: 'num', value: this.bid, inputmode: 'decimal', oninput: (e) => { this.bid = e.target.value; } });
        const bump = (n) => { const cur = Math.max(bid.min, parseMoney(this.bid) || bid.min); this.bid = String(Math.min(bid.max, cur + n)); inp.value = this.bid; };
        const submit = () => {
          const amount = /^\d+$/.test(String(this.bid).trim()) ? Number(this.bid) : parseMoney(this.bid);
          if (!(amount >= bid.min)) return toast(`En az ${fmt(bid.min)} teklif etmelisin.`, 'err');
          if (amount > bid.max) return toast('Nakdinden fazla teklif veremezsin.', 'err');
          act({ type: 'BID', amount });
        };
        inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
        box.append(h('div', { class: 'bidrow' }, inp, btn('Teklif Ver', submit)),
          h('div', { class: 'btns' }, btn(`+${fmt(inc)}`, () => bump(inc), ''), btn(`+${fmt(inc * 5)}`, () => bump(inc * 5), ''), btn(`+${fmt(inc * 20)}`, () => bump(inc * 20), ''), btn('Çekil', { type: 'PASS_BID' }, 'danger')));
      } else if (m.actor === me) box.append(h('div', { class: 'btns' }, btn('Çekil', { type: 'PASS_BID' }, 'danger')));
      else note(`Sıra ${name(m.actor)} oyuncusunda.`);
    } else if (v.phase === 'DEBT') {
      const d = v.debts[0];
      box.append(h('h4', {}, 'Borç'), h('p', { class: 'hi' }, `${name(d.debtor)} → ${d.creditor == null ? 'Banka' : name(d.creditor)}: ${fmt(d.amt)}`, h('small', {}, `  ${d.reason || ''}`)));
      if (m.actor === me) box.append(h('p', { class: 'note' }, 'Nakdin yetmiyor. Mülkler panelinden bina sat / ipotek et ya da otomatik çözdür.'),
        h('div', { class: 'btns' }, btn('Otomatik Çöz', { type: 'AUTO_DEBT' }), btn('İflas Et', () => { if (confirm('İflas etmek istediğine emin misin?')) act({ type: 'DECLARE_BANKRUPT' }); }, 'danger'), btn('🏠 Mülkler', () => { this.panel = 'props'; this.syncPanels(); }, '')));
      else note(`${name(d.debtor)} borcunu ödemeye çalışıyor…`);
    } else if (v.phase === 'COMPOSE') {
      if (m.actor === me) { note('Takas teklifi hazırlıyorsun…'); box.append(h('div', { class: 'btns' }, btn('Pencereyi Kapat', { type: 'TRADE_CLOSE' }, ''))); }
      else note(`${name(m.actor)} takas teklifi hazırlıyor… (süre durdu)`);
    } else if (v.phase === 'TRADE') {
      const t = v.trade;
      box.append(h('h4', {}, 'Takas Teklifi'), h('p', { class: 'small' }, `${name(t.from)} → ${name(t.to)}`),
        h('div', { class: 'trade2 mini' }, tradeSide(`${name(t.from)} veriyor`, t.give), tradeSide(`${name(t.to)} veriyor`, t.get)));
      if (me === t.to) box.append(h('p', { class: 'note' }, 'Teklif penceresini kapattıysan aşağıdan yeniden aç.'), h('div', { class: 'btns' }, btn('Teklifi Aç', () => syncTradeModals(A.st), ''), btn('Reddet', { type: 'TRADE_REJECT' }, 'danger')));
      else if (me === t.from) box.append(h('div', { class: 'btns' }, btn('Teklifi Geri Çek', { type: 'TRADE_CANCEL' }, '')));
      else note('Teklif değerlendiriliyor… (tur süresi durdu)');
    }
  }

  gameOver() {
    const v = A.st.view;
    const w = v.players[v.winner];
    return h('div', { class: 'gameover' },
      h('h3', {}, '🏆 Oyun bitti'), h('p', { class: 'win' }, w ? `Kazanan: ${w.name}` : ''),
      v.endReason === 'time' ? h('p', { class: 'small' }, 'Süre doldu; net servete göre sıralandı.') : null,
      v.ranking ? h('ol', {}, v.ranking.map((r) => h('li', {}, `${v.players[r.id].name} — ${fmt(r.worth)}`))) : null,
      h('div', { class: 'btns' },
        A.host ? h('button', { class: 'btn primary', onclick: () => send({ type: 'rematch' }) }, 'Yeniden Oyna (Lobiye Dön)') : h('span', { class: 'small' }, 'Oda sahibi yeniden başlatabilir.'),
        h('button', { class: 'btn', onclick: leaveRoom }, 'Odadan Çık')));
  }

  // ------------------------------------------------------------ sahipsiz mulkler (sagda)
  renderFree() {
    const m = A.st; if (!m) return;
    const v = m.view, box = this.E.free;
    const free = Object.keys(v.props).map(Number).filter((i) => v.props[i].owner == null).sort((a, b) => a - b);
    const sig = `${this.freeOpen}|${v.settings.mult}|${free.join(',')}`;
    if (sig === this.freeSig) return;
    this.freeSig = sig;
    const head = h('button', { class: 'freehead', onclick: () => { this.freeOpen = !this.freeOpen; store.set('freeOpen', this.freeOpen); this.freeSig = ''; this.renderFree(); } },
      h('span', {}, 'Satın alınmamış'), h('b', {}, `${free.length}`), h('span', { class: 'fchev' }, this.freeOpen ? '▾' : '▸'));
    box.hidden = !free.length;
    if (!this.freeOpen) return box.replaceChildren(head);
    const groups = new Map();
    for (const sq of free) {
      const q = SQUARES[sq];
      const key = q.type === 'street' ? `g${q.group}` : q.type;
      if (!groups.has(key)) groups.set(key, { color: q.type === 'street' ? GROUP_COLORS[q.group] : q.type === 'station' ? '#3a3f45' : '#8a8f96', items: [] });
      groups.get(key).items.push(sq);
    }
    box.replaceChildren(head, h('div', { class: 'freelist' }, [...groups.values()].map((g) =>
      h('div', { class: 'fgrp', style: { '--gc': g.color } }, g.items.map((sq) =>
        h('button', { class: 'frow', title: 'Tapuyu göster', onclick: () => showDeed(sq) }, h('span', { class: 'fn' }, SQUARES[sq].name), h('span', { class: 'fp' }, money(SQUARES[sq].price))))))));
  }

  // ------------------------------------------------------------ mulkler paneli
  renderProps() {
    const box = this.E.props;
    const m = A.st; if (!m) return;
    const v = m.view;
    const sqs = Object.keys(v.props).map(Number).filter((i) => v.props[i].owner === m.you).sort((a, b) => a - b);
    const Ls = new Set(m.legal.map((x) => (x.sq != null ? `${x.type}:${x.sq}` : x.type)));
    box.replaceChildren(h('div', { class: 'ph' }, 'Mülklerim', h('button', { class: 'x', onclick: () => { this.panel = null; this.syncPanels(); } }, '✕')));
    if (!sqs.length) return box.append(h('p', { class: 'small' }, 'Henüz mülkün yok.'));
    for (const sq of sqs) {
      const q = SQUARES[sq], pr = v.props[sq];
      const col = q.type === 'street' ? GROUP_COLORS[q.group] : '#777';
      const status = pr.mortgaged ? 'ipotekli' : pr.houses === 5 ? 'otel' : pr.houses ? `${pr.houses} ev` : '';
      const b = [];
      const add = (type, label, title, cls = '') => { if (Ls.has(`${type}:${sq}`)) b.push(h('button', { class: `mini ${cls}`, title, onclick: () => act({ type, sq }) }, label)); };
      if (q.type === 'street') { add('BUILD', '＋', `${pr.houses === 4 ? 'Otel' : 'Ev'} yap (${money(q.house)})`); add('SELL_BUILDING', '－', `Binayı sat (+${money(q.house / 2)})`); }
      add('MORTGAGE', 'İpotek', `İpotek et (+${money(q.price / 2)})`);
      add('UNMORTGAGE', 'Kaldır', `İpoteği kaldır (−${money(Math.ceil(q.price / 2 * 1.1))})`);
      box.append(h('div', { class: `myprop${pr.mortgaged ? ' mort' : ''}` }, h('i', { style: { background: col } }),
        h('span', { class: 'mpn', onclick: () => showDeed(sq) }, q.name), h('small', {}, status), h('span', { class: 'mpb' }, b)));
    }
  }
}
void RULE_BADGE;
