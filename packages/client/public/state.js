// Ortak istemci durumu ve yardimcilar.
import { fmt } from '/shared/util.js';
import { h } from './util.js';

export const A = {
  ws: null, token: null, name: '', room: null, you: null, host: false,
  screen: 'home', lobby: null, st: null, offset: 0, timerTotal: 30000,
  animPos: {}, animQueue: [], animating: false,
  retry: 0, fatal: false, banner: '',
  mode: '3d', game: null,
};
export const bus = new EventTarget();
export const emit = (type, detail) => bus.dispatchEvent(new CustomEvent(type, { detail }));
export const on = (type, fn) => bus.addEventListener(type, (e) => fn(e.detail));

export const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* */ } },
};
export function uid() {
  const a = new Uint8Array(12);
  crypto.getRandomValues(a);
  return [...a].map((x) => x.toString(16).padStart(2, '0')).join('');
}
export function toast(text, kind = 'info', ms = 3200) {
  const box = document.getElementById('toasts');
  const t = h('div', { class: `toast ${kind}` }, text);
  box.append(t);
  setTimeout(() => t.remove(), ms);
}
export function send(o) { if (A.ws && A.ws.readyState === 1) A.ws.send(JSON.stringify(o)); }
export function act(action) { send({ type: 'act', action }); }
export const mult = () => A.st?.view.settings.mult ?? A.lobby?.settings.mult ?? 1;
export const money = (base) => fmt(base * mult());
export const now = () => Date.now() + A.offset;
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
