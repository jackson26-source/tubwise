import * as C from './chem.js';
import { createShapeTool } from './shape.js';
import { MODELS, TROUBLES, FILL_STEPS } from './guides.js';

// ---------- storage ----------
const KEY = 'poolside.v1';
const blank = () => ({ bodies: [], activeId: null, tests: {} });
function load() {
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && Array.isArray(s.bodies)) return s; } catch (e) { /* ignore */ }
  return blank();
}
let state = load();
function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* storage unavailable */ } }
const active = () => state.bodies.find(b => b.id === state.activeId) || null;
const testsOf = (b) => (b && state.tests[b.id]) || [];
const uid = () => Math.random().toString(36).slice(2, 10);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const view = document.getElementById('view');
const DAY = 86400000;

// ---------- App Store review prompt ----------
// iOS decides whether the sheet appears (max 3 times a year). We only ask after a good moment.
const APP_STORE_ID = '6842198514';
function nativePlugin(name) {
  const Cap = window.Capacitor;
  if (!Cap?.isNativePlatform?.()) return null;
  try { return Cap.registerPlugin?.(name) || Cap.Plugins?.[name] || null; } catch { return null; }
}
function askForReview(minWins = 2) {
  try {
    const k = 'tubwise.review';
    const r = JSON.parse(localStorage.getItem(k) || '{}');
    r.wins = (r.wins || 0) + 1;
    const due = r.wins >= minWins && (!r.last || Date.now() - r.last > 120 * DAY);
    if (due) {
      const p = nativePlugin('InAppReview');
      if (p?.requestReview) { r.last = Date.now(); setTimeout(() => p.requestReview().catch(() => {}), 900); }
    }
    localStorage.setItem(k, JSON.stringify(r));
  } catch {}
}
function openWriteReview() { location.href = `https://apps.apple.com/app/id${APP_STORE_ID}?action=write-review`; }
const WAIT_MS = 30 * 60000;

function defaults(type = 'spa') {
  return {
    id: uid(), name: type === 'spa' ? 'Hot tub' : 'Pool', type,
    gallons: type === 'spa' ? 400 : '', surface: 'plaster',
    sanitizer: 'chlorine',
    chlorineProduct: type === 'spa' ? 'dichlor' : 'liquid',
    chlorinePct: type === 'spa' ? 56 : 10,
    acidProduct: type === 'spa' ? 'dryacid' : 'muriatic',
    acidPct: type === 'spa' ? 93.2 : 31.45,
    calciumProduct: 'dihydrate',
    bromineShock: 'mps', bromineShockPct: 6,
    soaksPerWeek: type === 'spa' ? 6 : '',
    testEveryDays: type === 'spa' ? 3 : 7,
    lastRefill: null,
    targets: {},
  };
}
// ---------- Premium (App Store subscription, StoreKit 2 via @capgo/native-purchases) ----------
// Free: one hot tub or pool, the dose calculator, the last 10 tests, all help guides.
// Premium: more than one tub or pool, every test kept, trend charts.
const PREMIUM_ID = 'dev.macless.tubwise.premium.yearly';
const TERMS_URL = 'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/';
const PRIVACY_URL = 'https://appsmack.com/tubwise/privacy.html';
const FREE_HISTORY = 10;
const isPremium = () => !!state.premium?.active;
const store = () => nativePlugin('NativePurchases');
let premiumProduct = null;
function activeSub(purchases) {
  const now = Date.now();
  return (purchases || []).find(t => t.productIdentifier === PREMIUM_ID && !t.revocationDate
    && t.isActive !== false && (!t.expirationDate || Date.parse(t.expirationDate) > now)) || null;
}
function setPremium(tx) {
  const was = isPremium();
  state.premium = tx ? { active: true, until: tx.expirationDate || null, checked: Date.now() } : { active: false, checked: Date.now() };
  save();
  return was !== isPremium();
}
async function refreshPremium() {
  const s = store(); if (!s) return false;
  try { const { purchases } = await s.getPurchases(); return setPremium(activeSub(purchases)); } catch { return false; }
}
async function loadPremiumProduct() {
  const s = store(); if (!s) return null;
  if (premiumProduct) return premiumProduct;
  try { const { products } = await s.getProducts({ productIdentifiers: [PREMIUM_ID], productType: 'subs' }); premiumProduct = products?.[0] || null; } catch { premiumProduct = null; }
  return premiumProduct;
}
// Offline: trust the last known state until its expiry date passes.
if (state.premium?.until && Date.parse(state.premium.until) < Date.now() && !store()) state.premium.active = false;

// ---------- icons ----------
const I = {
  star: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3.8 2.5 5.1 5.6.8-4 3.9.9 5.6-5-2.6-5 2.6.9-5.6-4-3.9 5.6-.8Z"/></svg>',
  chevDown: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>',
  back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5-7 7 7 7"/></svg>',
  chevRight: '<svg class="chev" viewBox="0 0 14 14" aria-hidden="true"><path d="m5 2 5 5-5 5"/></svg>',
  minus: '<svg viewBox="0 0 18 18" aria-hidden="true"><path d="M4 9h10"/></svg>',
  plus: '<svg viewBox="0 0 18 18" aria-hidden="true"><path d="M4 9h10M9 4v10"/></svg>',
  check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>',
  x: '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="m2 2 8 8M10 2l-8 8"/></svg>',
  clock: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  drop: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5c3 4 6 7.3 6 10.6A6 6 0 0 1 6 14.1C6 10.8 9 7.5 12 3.5Z"/></svg>',
  flask: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.8 3h10.4a2 2 0 0 0 1.8-3l-5-9V3"/><path d="M7.5 14h9"/></svg>',
  refill: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.3-5.6M20 4v4h-4"/></svg>',
  shield: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 5 6v5c0 4.5 3 8.3 7 10 4-1.7 7-5.5 7-10V6l-7-3Z"/><path d="m9 12 2 2 4-4"/></svg>',
  alert: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4 2.5 20h19L12 4Z"/><path d="M12 10v4M12 17.5v.01"/></svg>',
  chart: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19V5M4 19h16"/><path d="m7 15 4-4 3 3 5-6"/></svg>',
  tub: '<svg viewBox="0 0 40 40" aria-hidden="true"><rect x="5" y="16" width="30" height="16" rx="5"/><path d="M5 22c3 0 3-2 6-2s3 2 6 2 3-2 6-2 3 2 6 2 3-2 6-2"/><path d="M14 11c0-2 2-2 2-4M20 11c0-2 2-2 2-4M26 11c0-2 2-2 2-4"/></svg>',
  pool: '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M4 26c3 0 3-2 6-2s3 2 6 2 3-2 6-2 3 2 6 2 3-2 6-2 3 2 4 2"/><path d="M4 32c3 0 3-2 6-2s3 2 6 2 3-2 6-2 3 2 6 2 3-2 6-2 3 2 4 2"/><path d="M14 22V8a3 3 0 0 1 6 0M26 22V8a3 3 0 0 1 6 0M14 12h12M14 17h12"/></svg>',
  plusCircle: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  bell: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9a6 6 0 1 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9Z"/><path d="M10 20a2 2 0 0 0 4 0"/></svg>',
  sync: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3"/><path d="M18 3v4h-4M6 21v-4h4"/></svg>',
  history: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7M3 4v4h4"/><path d="M12 8v4l3 2"/></svg>',
  waves: `<svg class="waves" viewBox="0 0 800 90" preserveAspectRatio="none" aria-hidden="true">
    <g><path d="M0 40c50 0 50-14 100-14s50 14 100 14 50-14 100-14 50 14 100 14 50-14 100-14 50 14 100 14 50-14 100-14 50 14 100 14v50H0Z"/></g>
    <g><path d="M0 58c50 0 50-12 100-12s50 12 100 12 50-12 100-12 50 12 100 12 50-12 100-12 50 12 100 12 50-12 100-12 50 12 100 12v32H0Z"/></g></svg>`,
};

// ---------- test strip model ----------
// Pad colours approximate common 6-in-1 test strips. Brands differ, so the
// exact number can always be typed or nudged with the steppers.
const STRIPS = {
  fc:  { step: 0.5, max: 30, pads: [[0, '#fbf6e9'], [0.5, '#f3e3ee'], [1, '#e6c8df'], [3, '#cf98c4'], [5, '#b56ca8'], [10, '#8c3d83']] },
  br:  { step: 0.5, max: 30, pads: [[0, '#fbf6e9'], [1, '#f0dbea'], [2, '#e0bad8'], [4, '#c78bbd'], [10, '#a05699'], [20, '#782f71']] },
  ph:  { step: 0.1, min: 6, max: 9, pads: [[6.2, '#f3c64f'], [6.8, '#f0a646'], [7.2, '#ea8548'], [7.8, '#de5f4b'], [8.4, '#c63c56']] },
  ta:  { step: 10, max: 400, pads: [[0, '#e9d94a'], [40, '#bacb59'], [80, '#86b66d'], [120, '#5e9f7e'], [180, '#418684'], [240, '#2e6c80']] },
  ch:  { step: 25, max: 1500, pads: [[0, '#4b70a8'], [100, '#6a6cab'], [250, '#8a67a8'], [500, '#a6609e'], [1000, '#bd5b8c']] },
  cya: { step: 10, max: 300, pads: [[0, '#f2b47b'], [30, '#e89b7f'], [50, '#d98285'], [100, '#c66b8d'], [150, '#b05894'], [240, '#954a97']] },
  cc:  { step: 0.1, max: 10, pads: null },
  salt:{ step: 100, max: 8000, pads: null },
};
const SCALE = { fc: [0, 10], br: [0, 10], ph: [6.8, 8.2], ta: [0, 200], ch: [0, 600], cya: [0, 120], cc: [0, 2], salt: [1500, 4500] };
const SHORT = { fc: 'FC', cc: 'CC', br: 'Br', ph: 'pH', ta: 'TA', ch: 'CH', cya: 'CYA', salt: 'Salt' };
const STATUS_LABEL = { low: 'Low', ok: 'Good', high: 'High' };

const fmtNum = (k, v) => k === 'ph' ? Number(v).toFixed(1) : String(Math.round(Number(v) * 10) / 10);
const unitOf = (k) => (k === 'ph' ? '' : 'ppm');

function rangeBar(k, value, range) {
  let [lo, hi] = SCALE[k] || [0, 100];
  if (k === 'fc') hi = Math.max(10, (range?.max || 0) * 1.5);
  const pct = (v) => Math.max(0, Math.min(100, ((v - lo) / (hi - lo)) * 100));
  const band = range ? `<span class="band" style="left:${pct(range.min)}%;width:${Math.max(2, pct(range.max) - pct(range.min))}%"></span>` : '';
  const st = range ? C.status(Number(value), range) : 'ok';
  return `<div class="rbar" aria-hidden="true">${band}<span class="mark ${st}" style="left:${pct(Number(value))}%"></span></div>`;
}

function uniqReadings(readings) {
  const seen = new Set();
  return readings.filter(r => (seen.has(r.key) ? false : seen.add(r.key)));
}

// ---------- routing ----------
let screen = 'today';
let draft = null;            // body being edited
let current = null;          // { test, plan, from }
let testDraft = {};          // values being entered on the test screen
let troubleId = null;        // open troubleshooter topic

document.querySelectorAll('.tab').forEach(b => b.addEventListener('click', () => go(b.dataset.tab)));

function go(s, opts = {}) {
  if (!active() && s !== 'onboard') s = 'onboard';
  if (s === 'setup' && !opts.keepDraft) draft = clone(active());
  if (s === 'onboard' && !opts.keepDraft) draft = Object.assign(defaults('spa'), { isNew: true });
  const changed = s !== screen;
  screen = s;
  document.body.dataset.screen = s;
  document.querySelectorAll('.tab').forEach(b => b.setAttribute('aria-current', b.dataset.tab === s ? 'page' : 'false'));
  ({ today: renderToday, test: renderTest, plan: renderPlan, history: renderHistory, setup: renderSetup, onboard: renderSetup, trouble: renderTrouble, fill: renderFill })[s]();
  if (!opts.keepScroll) window.scrollTo(0, 0);
  if (changed) for (const el of view.children) el.classList.add('rise');
}

// It's an app, not a web page: no pinch or double-tap zoom.
document.addEventListener('gesturestart', (e) => e.preventDefault(), { passive: false });
document.addEventListener('gesturechange', (e) => e.preventDefault(), { passive: false });
document.addEventListener('dblclick', (e) => e.preventDefault(), { passive: false });

// Number boxes: tapping one selects what's in it, so typing replaces the number
// and backspace clears it. iOS otherwise drops the cursor at the start, where
// backspace does nothing. A second tap on a focused box leaves the cursor alone.
function selectAllIn(el) {
  const len = (el.value || '').length;
  try { el.setSelectionRange(0, len); } catch (e) { try { el.select(); } catch (e2) { /* ignore */ } }
}
document.addEventListener('focusin', (e) => {
  const el = e.target;
  if (!(el instanceof HTMLInputElement) || el.inputMode !== 'decimal' || !el.value) return;
  el.dataset.fresh = '1';
  selectAllIn(el);
  setTimeout(() => { if (document.activeElement === el) selectAllIn(el); }, 0);
});
// iOS moves the cursor on the mouseup that follows focus; keep the selection for that first tap.
document.addEventListener('mouseup', (e) => {
  const el = e.target;
  if (el instanceof HTMLInputElement && el.dataset.fresh) { e.preventDefault(); delete el.dataset.fresh; selectAllIn(el); }
}, { passive: false });
document.addEventListener('focusout', (e) => { if (e.target instanceof HTMLInputElement) delete e.target.dataset.fresh; });
const clone = (b) => b ? { ...b, targets: { ...(b.targets || {}) } } : null;

// ---------- sheets ----------
function sheet(html, mount) {
  const d = document.createElement('dialog');
  d.className = 'sheet';
  d.innerHTML = `<div class="sheet-in"><div class="grabber" aria-hidden="true"></div>${html}</div>`;
  document.body.appendChild(d);
  d.addEventListener('close', () => d.remove());
  d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
  d.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => d.close()));
  if (mount) mount(d);
  d.showModal();
  return d;
}
const sheetHead = (title) => `<div class="sheet-head"><h2>${esc(title)}</h2><button class="xbtn" type="button" data-close aria-label="Close">${I.x}</button></div>`;

function switcherSheet() {
  sheet(`${sheetHead('Your water')}
    <div class="group">
      ${state.bodies.map(b => `<button class="opt-row" type="button" data-id="${esc(b.id)}">
        <span class="ic">${b.type === 'spa' ? I.drop : I.drop}</span>
        <span><span class="t">${esc(b.name)}</span><span class="d">${Number(b.gallons).toLocaleString()} gal · ${b.type === 'spa' ? 'hot tub' : 'pool'} · ${esc(b.sanitizer)}</span></span>
        ${b.id === state.activeId ? `<svg class="tick" viewBox="0 0 24 24" aria-label="Selected"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>` : '<span></span>'}
      </button>`).join('')}
      <button class="opt-row" type="button" data-id="__new">
        <span class="ic">${I.plusCircle}</span>
        <span><span class="t">Add a hot tub or pool</span>${isPremium() ? '' : '<span class="d">Premium</span>'}</span><span></span>
      </button>
    </div>`, (d) => {
    d.querySelectorAll('[data-id]').forEach(btn => btn.addEventListener('click', () => {
      const id = btn.dataset.id;
      d.close();
      if (id === '__new') {
        if (!isPremium()) { premiumSheet('Track a hot tub and a pool, or two tubs, side by side.'); return; }
        draft = Object.assign(defaults('pool'), { isNew: true });
        go('setup', { keepDraft: true });
        return;
      }
      state.activeId = id; save(); current = null; testDraft = {}; go(screen === 'setup' ? 'setup' : screen === 'history' ? 'history' : 'today');
    }));
  });
}

function premiumSheet(reason) {
  sheet(`
    <div class="premium-hero"><h2>TubWise Premium</h2><p>${esc(reason || 'Everything you need to keep the water right all year.')}</p></div>
    <ul class="perks group">
      <li>${I.drop}<span>Hot tub <em>and</em> pool, or as many as you own</span></li>
      <li>${I.history}<span>Every test kept, not just the last ${FREE_HISTORY}</span></li>
      <li>${I.chart}<span>Trend charts for chlorine, pH and alkalinity</span></li>
    </ul>
    <button class="btn" id="pStart" type="button">Start 7-day free trial</button>
    <p class="price" id="pPrice">Then <b>$9.99 a year</b>. Cancel anytime in Settings.</p>
    <p class="foot" id="pNote" aria-live="polite" style="text-align:center"></p>
    <button class="btn plain" id="pRestore" type="button">Restore purchases</button>
    <p class="foot legal">TubWise Premium is a yearly auto-renewing subscription. The free trial is for new subscribers. Payment is charged to your Apple ID when the trial ends, and the subscription renews each year unless you cancel at least 24 hours before the end of the period. Manage or cancel in Settings &gt; Apple ID &gt; Subscriptions.<br><a href="${TERMS_URL}" target="_blank" rel="noopener">Terms of Use</a> · <a href="${PRIVACY_URL}" target="_blank" rel="noopener">Privacy Policy</a></p>
    <button class="btn plain" type="button" data-close>Not now</button>`, (d) => {
    const note = d.querySelector('#pNote');
    const start = d.querySelector('#pStart');
    const done = () => { d.close(); toast('Premium is on. Thanks for supporting TubWise!'); go(screen, { keepDraft: true, keepScroll: true }); };
    loadPremiumProduct().then(p => {
      if (!p) return;
      const trial = p.introductoryPrice && p.introductoryPrice.price === 0;
      start.textContent = trial ? 'Start 7-day free trial' : `Subscribe for ${p.priceString} a year`;
      d.querySelector('#pPrice').innerHTML = trial ? `Then <b>${esc(p.priceString)} a year</b>. Cancel anytime in Settings.` : `<b>${esc(p.priceString)} a year</b>. Cancel anytime in Settings.`;
    });
    start.onclick = async () => {
      const s = store();
      if (!s) { note.textContent = 'Subscriptions work in the TubWise iPhone app.'; return; }
      start.disabled = true; note.textContent = '';
      try {
        const tx = await s.purchaseProduct({ productIdentifier: PREMIUM_ID, productType: 'subs' });
        setPremium(activeSub([tx]) || (tx?.productIdentifier === PREMIUM_ID ? tx : null));
        if (!isPremium()) await refreshPremium();
        if (isPremium()) done(); else note.textContent = 'The purchase is pending. Premium turns on as soon as Apple confirms it.';
      } catch (e) {
        const m = String(e?.message || e || '');
        note.textContent = /cancel/i.test(m) ? '' : 'The App Store could not finish the purchase. Please try again.';
      } finally { start.disabled = false; }
    };
    d.querySelector('#pRestore').onclick = async () => {
      const s = store();
      if (!s) { note.textContent = 'Restore works in the TubWise iPhone app.'; return; }
      note.textContent = 'Checking the App Store…';
      try { await s.restorePurchases(); } catch {}
      await refreshPremium();
      if (isPremium()) done(); else note.textContent = 'No active TubWise Premium subscription found for this Apple ID.';
    };
  });
}

// ---------- today ----------
function statusSummary(plan) {
  const rs = uniqReadings(plan.readings);
  const off = rs.filter(r => r.status !== 'ok');
  return { rs, off };
}
function toast(msg) {
  document.querySelector('.toast')?.remove();
  const t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = msg;
  document.body.appendChild(t);
  requestAnimationFrame(() => t.classList.add('show'));
  setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 300); }, 2600);
}
function relDays(d) {
  if (d > 1) return `in ${d} days`;
  if (d === 1) return 'tomorrow';
  if (d === 0) return 'today';
  return `${-d} day${d === -1 ? '' : 's'} late`;
}
function fmtWhen(ts) {
  const d = new Date(ts), now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  const y = new Date(now); y.setDate(now.getDate() - 1);
  const time = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  if (sameDay) return `Today, ${time}`;
  if (d.toDateString() === y.toDateString()) return `Yesterday, ${time}`;
  return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }) + `, ${time}`;
}

function renderToday() {
  const b = active();
  const tests = testsOf(b);
  const last = tests[0];
  const plan = last ? C.makePlan(b, last) : null;
  const sum = plan ? statusSummary(plan) : null;
  const doneCount = last ? Object.keys(last.done || {}).length : 0;
  const pending = plan && plan.steps.length && doneCount < plan.steps.length;
  const today = new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });

  let hero;
  if (!last) {
    hero = `<section class="hero" aria-label="Water status">${I.waves}
      <div><p class="hero-k">No tests yet</p><p class="hero-h">Let's check your water</p>
      <p class="hero-s">Dip a test strip, match the colours, and get exact doses for your ${b.type === 'spa' ? 'tub' : 'pool'}.</p></div>
      <div class="hero-actions"><button class="btn" id="goTest" type="button">Test water</button></div></section>`;
  } else {
    const ok = sum.off.length === 0;
    const head = ok ? 'Water is balanced' : pending ? `${plan.steps.length - doneCount} step${plan.steps.length - doneCount === 1 ? '' : 's'} to do` : `${sum.off.length} reading${sum.off.length === 1 ? '' : 's'} off`;
    hero = `<section class="hero" aria-label="Water status">${I.waves}
      <div class="hero-top"><div><p class="hero-k">Last test · ${esc(fmtWhen(last.at))}</p><p class="hero-h">${head}</p>
        ${pending && doneCount ? `<p class="hero-s">${doneCount} of ${plan.steps.length} done</p>` : ''}</div>
        <span class="hero-badge">${ok ? I.check : I.flask}</span></div>
      <div class="hero-dots">${sum.rs.map(r => `<span class="hdot ${r.status}"><i></i>${SHORT[r.key] || esc(r.label)} ${esc(fmtNum(r.key, r.value))}</span>`).join('')}</div>
      <div class="hero-actions">
        ${pending ? `<button class="btn" id="goPlan" type="button">Continue plan</button><button class="btn ghost" id="goTest" type="button">New test</button>`
                  : `<button class="btn" id="goTest" type="button">Test water</button>`}
      </div></section>`;
  }

  view.innerHTML = `
    <header class="lt"><p class="eyebrow">${esc(today)}</p>
      <h1><button class="title-switch" id="switch" type="button" aria-haspopup="dialog">${esc(b.name)}${I.chevDown}</button></h1></header>
    ${hero}
    ${careTiles(b, last)}
    <section class="sec" aria-label="Help">
      <div class="sec-head"><h2>Help</h2></div>
      <div class="group">
        <button class="opt-row" type="button" id="goTrouble"><span class="ic">${I.alert}</span><span><span class="t">Something wrong with the water?</span><span class="d">Cloudy, foamy, smelly, itchy and more</span></span>${I.chevRight}</button>
        ${b.type === 'spa' ? `<button class="opt-row" type="button" id="goFill"><span class="ic">${I.refill}</span><span><span class="t">Drain and refill guide</span><span class="d">${fillProgressText(b)}</span></span>${I.chevRight}</button>` : ''}
      </div>
    </section>
    ${last ? `<section class="sec" aria-label="Readings">
      <div class="sec-head"><h2>Readings</h2><button class="link" id="seeHist" type="button">History</button></div>
      <div class="group">${sum.rs.map(r => readingRow(r)).join('')}</div>
      <p class="foot">The green band is the ideal range for your ${b.type === 'spa' ? 'hot tub' : 'pool'}.</p>
    </section>` : ''}
  `;
  view.querySelector('#switch').onclick = switcherSheet;
  view.querySelector('#goTest').onclick = () => { testDraft = {}; go('test'); };
  const gp = view.querySelector('#goPlan'); if (gp) gp.onclick = () => { current = { test: last, plan, from: 'today' }; go('plan'); };
  const sh = view.querySelector('#seeHist'); if (sh) sh.onclick = () => go('history');
  view.querySelector('#goTrouble').onclick = () => { troubleId = null; go('trouble'); };
  const gf = view.querySelector('#goFill'); if (gf) gf.onclick = () => go('fill');
  const rf = view.querySelector('#refilled'); if (rf) rf.onclick = () => {
    b.prevRefill = b.lastRefill || null; b.lastRefill = Date.now(); save(); go('today', { keepScroll: true });
    toast(`Water change reset. Next one in ${C.waterChangeDays(b.gallons, b.soaksPerWeek)} days.`);
  };
  const ur = view.querySelector('#undoRefill'); if (ur) ur.onclick = () => {
    if (b.prevRefill) b.lastRefill = b.prevRefill; else delete b.lastRefill;
    delete b.prevRefill; save(); go('today', { keepScroll: true }); toast('Undone');
  };
}

function readingRow(r) {
  const u = unitOf(r.key);
  return `<div class="rrow"><span class="name">${esc(r.label)}</span>
    <span class="val">${esc(fmtNum(r.key, r.value))}${u ? `<small>${u}</small>` : ''}<span class="pill ${r.status}">${STATUS_LABEL[r.status]}</span></span>
    ${rangeBar(r.key, r.value, r.range)}
    <span class="scale"><span>Ideal ${esc(r.range.min)}–${esc(r.range.max)}${u ? ' ' + u : ''}</span><span>Target ${esc(r.range.target ?? '')}</span></span></div>`;
}

function careTiles(b, last) {
  const every = Number(b.testEveryDays) || (b.type === 'spa' ? 3 : 7);
  const tiles = [];
  if (last) {
    const due = last.at + every * DAY;
    const d = Math.round((due - Date.now()) / DAY);
    const frac = Math.min(1, Math.max(0, (Date.now() - last.at) / (every * DAY)));
    tiles.push(`<div class="tile"><span class="k">${I.flask}Next test</span><span class="v ${d < 0 ? 'late' : ''}">${relDays(d)}</span>
      <span class="s">Every ${every} days</span><span class="meter"><i class="${d < 0 ? 'late' : ''}" style="width:${Math.round(frac * 100)}%"></i></span></div>`);
  } else {
    tiles.push(`<div class="tile"><span class="k">${I.flask}Testing</span><span class="v">Every ${every} days</span><span class="s">Change this in Setup.</span></div>`);
  }
  if (b.type === 'spa') {
    const days = C.waterChangeDays(b.gallons, b.soaksPerWeek);
    if (b.lastRefill) {
      const d = Math.round((b.lastRefill + days * DAY - Date.now()) / DAY);
      const frac = Math.min(1, Math.max(0, (Date.now() - b.lastRefill) / (days * DAY)));
      tiles.push(`<div class="tile"><span class="k">${I.refill}Water change</span><span class="v ${d < 0 ? 'late' : ''}">${relDays(d)}</span>
        <span class="s">Every ${days} days at ${esc(b.soaksPerWeek)} soaks a week</span>
        <span class="meter"><i class="${d < 0 ? 'late' : ''}" style="width:${Math.round(frac * 100)}%"></i></span>
        ${Date.now() - b.lastRefill < DAY && b.prevRefill !== undefined
          ? `<span class="refilled-done">${I.check}Refilled today</span><button class="link" id="undoRefill" type="button">Undo</button>`
          : `<button class="link" id="refilled" type="button">I refilled it</button>`}</div>`);
    } else {
      tiles.push(`<div class="tile"><span class="k">${I.refill}Water change</span><span class="v">Every ${days} days</span>
        <span class="s">At ${esc(b.soaksPerWeek)} soaks a week</span><button class="link" id="refilled" type="button" style="margin-top:auto">I refilled it today</button></div>`);
    }
  } else if (tiles.length === 1) {
    tiles.push(`<div class="tile"><span class="k">${I.drop}Your pool</span><span class="v">${Number(b.gallons).toLocaleString()}</span><span class="s">gallons · ${esc(b.surface)} · ${esc(b.sanitizer)}</span></div>`);
  }
  return `<section class="tiles" aria-label="Care schedule">${tiles.join('')}</section>`;
}

// ---------- test ----------
function fieldsFor(b) {
  const t = C.targetsFor(b);
  const list = [];
  if (b.sanitizer === 'bromine') list.push({ k: 'br', l: 'Bromine', r: t.br });
  else list.push({ k: 'fc', l: 'Free chlorine', r: null });
  list.push({ k: 'ph', l: 'pH', r: t.ph });
  list.push({ k: 'ta', l: 'Total alkalinity', r: t.ta });
  if (b.sanitizer !== 'bromine') list.push({ k: 'cya', l: 'Stabilizer (CYA)', r: t.cya });
  list.push({ k: 'ch', l: 'Calcium hardness', r: t.ch, opt: true });
  if (b.sanitizer === 'salt') list.push({ k: 'salt', l: 'Salt', r: t.salt, opt: true });
  if (b.sanitizer !== 'bromine') list.push({ k: 'cc', l: 'Combined chlorine', r: { min: 0, max: 0.5, target: 0 }, opt: true });
  return list;
}

function rangeFor(b, f) {
  if (f.k !== 'fc') return f.r;
  const cya = Number(testDraft.cya ?? '') || Number(testsOf(b)[0]?.cya) || C.targetsFor(b).cya.target;
  return C.fcTargets(b, cya);
}

function renderTest() {
  const b = active();
  const prev = testsOf(b)[0];
  const fields = fieldsFor(b);
  view.innerHTML = `
    <header class="nav"><button class="back" id="back" type="button">${I.back}Today</button><span class="nav-title">Test water</span><span></span></header>
    <div class="summary"><h1>${esc(b.name)}</h1>
      <p>Tap the colour that matches each pad on your strip, or type the number. Skip anything you didn't test.</p></div>
    <form class="group" id="testForm" novalidate onsubmit="return false">
      ${fields.map(f => readingBlock(b, f, prev)).join('')}
    </form>
    <p class="foot">Strip colours vary by brand. If yours look different, go by the chart on your bottle and use + and −.</p>
    <div class="actionbar"><div class="actionbar-inner">
      <button class="btn" id="calc" type="button">Get dosing plan</button>
      <p class="meta" id="count" aria-live="polite"></p></div></div>
  `;
  view.querySelector('#back').onclick = () => go('today');
  fields.forEach(f => wireReading(b, f));
  updateCount(fields);
  view.querySelector('#calc').onclick = () => {
    const test = {};
    for (const f of fields) { const v = testDraft[f.k]; if (v !== undefined && v !== '' && Number.isFinite(Number(v))) test[f.k] = Number(v); }
    if (!Object.keys(test).length) { view.querySelector('.r-num input').focus(); return; }
    const plan = C.makePlan(b, test);
    test.at = Date.now();
    test.statuses = Object.fromEntries(plan.readings.map(r => [r.key, r.status]));
    test.done = {};
    (state.tests[b.id] ||= []).unshift(test);
    state.tests[b.id] = state.tests[b.id].slice(0, 200);
    save();
    testDraft = {};
    current = { test, plan, from: 'today' };
    go('plan');
    if (!plan.steps.length) askForReview();
  };
}

function readingBlock(b, f, prev) {
  const s = STRIPS[f.k];
  const r = rangeFor(b, f);
  const v = testDraft[f.k] ?? '';
  const u = unitOf(f.k);
  const ph = prev && prev[f.k] !== undefined ? fmtNum(f.k, prev[f.k]) : '–';
  return `<section class="reading" data-k="${f.k}">
    <div class="r-head"><span class="r-label" id="lbl-${f.k}">${esc(f.l)}${f.opt ? '<span class="opt">optional</span>' : ''}</span>
      <span class="r-ideal" data-ideal>${idealText(f.k, v, r)}</span></div>
    <div class="r-value">
      <button class="stepper" type="button" data-d="-1" aria-label="Lower ${esc(f.l)}">${I.minus}</button>
      <label class="r-num"><input type="text" inputmode="decimal" autocomplete="off" aria-labelledby="lbl-${f.k}" name="${f.k}" value="${esc(v === '' ? '' : fmtNum(f.k, v))}" placeholder="${esc(ph)}">${u ? `<span class="unit">${u}</span>` : ''}</label>
      <button class="stepper" type="button" data-d="1" aria-label="Raise ${esc(f.l)}">${I.plus}</button>
    </div>
    ${s.pads ? `<div class="strip" role="group" aria-label="${esc(f.l)} strip colours">${s.pads.map(([pv, col]) => `<button type="button" class="pad${r && pv >= r.min && pv <= r.max ? ' ideal' : ''}" data-v="${pv}" style="--c:${col}" aria-pressed="${v !== '' && Number(v) === pv}" aria-label="${fmtNum(f.k, pv)}${u ? ' ' + u : ''}"><span class="sw"></span><span class="pv">${fmtNum(f.k, pv)}</span></button>`).join('')}</div>` : ''}
  </section>`;
}

function idealText(k, v, r) {
  if (!r) return '';
  const u = unitOf(k);
  if (v === '' || v === undefined || !Number.isFinite(Number(v))) return `Ideal ${r.min}–${r.max}${u ? ' ' + u : ''}`;
  const st = C.status(Number(v), r);
  return `<span class="pill ${st}">${STATUS_LABEL[st]}</span>`;
}

function wireReading(b, f) {
  const sec = view.querySelector(`.reading[data-k="${f.k}"]`);
  const input = sec.querySelector('input');
  const s = STRIPS[f.k];
  const fit = () => { input.style.width = `${Math.max(1.4, (input.value || input.placeholder || '').length * 0.62 + 0.6)}em`; };
  fit();
  const refresh = () => {
    const v = testDraft[f.k];
    fit();
    sec.querySelector('[data-ideal]').innerHTML = idealText(f.k, v ?? '', rangeFor(b, f));
    sec.querySelectorAll('.pad').forEach(p => p.setAttribute('aria-pressed', String(v !== undefined && v !== '' && Number(v) === Number(p.dataset.v))));
    if (f.k === 'cya') { // chlorine target depends on stabilizer
      const fc = fieldsFor(b).find(x => x.k === 'fc');
      const fsec = view.querySelector('.reading[data-k="fc"]');
      if (fc && fsec) {
        const rr = rangeFor(b, fc);
        fsec.querySelector('[data-ideal]').innerHTML = idealText('fc', testDraft.fc ?? '', rr);
        fsec.querySelectorAll('.pad').forEach(p => p.classList.toggle('ideal', Number(p.dataset.v) >= rr.min && Number(p.dataset.v) <= rr.max));
      }
    }
    updateCount(fieldsFor(b));
  };
  const setVal = (n) => {
    if (n === '') { delete testDraft[f.k]; input.value = ''; refresh(); return; }
    const lo = s.min ?? 0, hi = s.max ?? 99999;
    n = Math.max(lo, Math.min(hi, Math.round(n / s.step) * s.step));
    n = Math.round(n * 100) / 100;
    testDraft[f.k] = n; input.value = fmtNum(f.k, n); refresh();
  };
  input.addEventListener('input', () => {
    const raw = input.value.replace(',', '.').trim();
    if (raw === '') { delete testDraft[f.k]; refresh(); return; }
    const n = Number(raw);
    if (Number.isFinite(n)) { testDraft[f.k] = n; refresh(); }
  });
  input.addEventListener('blur', () => { if (testDraft[f.k] !== undefined) setVal(Number(testDraft[f.k])); });
  sec.querySelectorAll('.stepper').forEach(btn => btn.addEventListener('click', () => {
    const cur = testDraft[f.k];
    const r = rangeFor(b, f);
    if (cur === undefined || cur === '') {
      const prev = testsOf(b)[0]?.[f.k];
      setVal(prev !== undefined ? Number(prev) : (r?.target ?? (s.pads ? s.pads[0][0] : 0)));
    } else setVal(Number(cur) + Number(btn.dataset.d) * s.step);
  }));
  sec.querySelectorAll('.pad').forEach(p => p.addEventListener('click', () => {
    const pv = Number(p.dataset.v);
    if (testDraft[f.k] !== undefined && Number(testDraft[f.k]) === pv) setVal('');
    else setVal(pv);
  }));
}

function updateCount(fields) {
  const n = fields.filter(f => testDraft[f.k] !== undefined && testDraft[f.k] !== '').length;
  const el = view.querySelector('#count');
  if (el) el.textContent = n ? `${n} of ${fields.length} readings entered` : 'Enter at least one reading';
  const btn = view.querySelector('#calc');
  if (btn) btn.disabled = n === 0;
}

// ---------- plan ----------
function renderPlan() {
  const b = active();
  if (!current) return go('today');
  const { plan, test } = current;
  test.done ||= {};
  const steps = plan.steps;
  const doneN = steps.filter((_, i) => test.done[i]).length;
  const rs = uniqReadings(plan.readings);
  const lastDoneAt = Math.max(0, ...Object.values(test.done));
  const nextIdx = steps.findIndex((_, i) => !test.done[i]);
  const waitLeft = lastDoneAt ? lastDoneAt + WAIT_MS - Date.now() : 0;
  const backLabel = current.from === 'history' ? 'History' : 'Today';

  const head = steps.length
    ? `<div class="summary"><p class="eyebrow">${esc(fmtWhen(test.at))}</p>
        <h1>${doneN === steps.length ? 'All done' : `${steps.length} step${steps.length === 1 ? '' : 's'} to balance`}</h1>
        <p>${doneN === steps.length ? 'Retest in a few hours to check the result.' : 'Do them in order. Tick each one off as you add it.'}</p>
        <div class="progress" aria-label="${doneN} of ${steps.length} done">${steps.map((_, i) => `<i class="${test.done[i] ? 'on' : ''}"></i>`).join('')}</div></div>`
    : `<div class="balanced"><span class="ring">${I.check}</span><h2>Your water is balanced</h2>
        <p>Nothing to add. Test again ${b.type === 'spa' ? 'in a few days, or after a busy soak' : 'in a few days'}.</p></div>`;

  view.innerHTML = `
    <header class="nav"><button class="back" id="back" type="button">${I.back}${backLabel}</button><span class="nav-title">Dosing plan</span><span></span></header>
    ${head}
    ${plan.warnings.map(w => `<div class="callout warn">${I.alert}<span>${esc(w)}</span></div>`).join('')}
    ${steps.length ? `<section class="sec" aria-label="Steps">${steps.map((s, i) => stepCard(s, i, test, i === nextIdx && waitLeft > 0 ? waitLeft : 0)).join('')}</section>
      <div class="callout">${I.shield}<span><strong>Safety</strong>Pump running, cover open. One chemical at a time, 30 minutes apart. Never mix chemicals in a bucket. Gloves and eye protection for acid and shock.</span></div>` : ''}
    <section class="sec" aria-label="Readings">
      <div class="sec-head"><h2>Readings</h2></div>
      <div class="group">${rs.map(r => readingRow(r)).join('')}</div>
    </section>
    <div class="actionbar"><div class="actionbar-inner">
      ${current.from === 'history' ? `<button class="btn" id="done" type="button">Done</button>`
        : `<div style="display:flex;gap:10px"><button class="btn tinted" id="edit" type="button">Edit readings</button><button class="btn" id="done" type="button">Done</button></div>`}
    </div></div>
  `;
  view.querySelector('#back').onclick = () => go(current.from === 'history' ? 'history' : 'today');
  view.querySelector('#done').onclick = () => { const f = current.from; current = null; go(f === 'history' ? 'history' : 'today'); };
  const ed = view.querySelector('#edit');
  if (ed) ed.onclick = () => {
    const list = state.tests[b.id] || [];
    if (list[0] === test) { list.shift(); save(); }
    testDraft = {};
    for (const k of Object.keys(STRIPS)) if (test[k] !== undefined) testDraft[k] = test[k];
    go('test');
  };
  view.querySelectorAll('.check').forEach(c => c.addEventListener('click', () => {
    const i = Number(c.dataset.i);
    if (test.done[i]) delete test.done[i]; else test.done[i] = Date.now();
    save();
    const finished = current?.plan?.steps?.length && current.plan.steps.every((_, j) => test.done[j]);
    go('plan', { keepScroll: true });
    if (finished) askForReview();
  }));
}

function stepCard(s, i, test, waitLeft) {
  const done = !!test.done[i];
  const km = s.amount ? C.kitchenMeasure(s.amount, s.productKey) : '';
  const dose = s.amount
    ? `<div class="dose"><b>${esc(km || C.formatAmount(s.amount))}</b><span>${km ? esc(C.formatAmount(s.amount)) + ' · ' : ''}${esc(s.product)}</span></div>` : '';
  const readyAt = new Date(Date.now() + waitLeft).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  return `<article class="step${done ? ' done' : ''}">
    <button class="check" type="button" data-i="${i}" aria-pressed="${done}" aria-label="${done ? 'Mark not added' : 'Mark added'}: ${esc(s.title)}">${I.check}</button>
    <div class="s-title"><span>${esc(s.title)}</span>${s.half ? '<span class="pill info">In 2 parts</span>' : ''}</div>
    ${waitLeft > 0 && !done ? `<div class="wait">${I.clock}Wait until ${esc(readyAt)} so the last one can mix in</div>` : ''}
    ${done ? `<div class="donestamp">Added at ${esc(new Date(test.done[i]).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }))}</div>` : ''}
    <div class="body detail-wrap">
      ${dose}
      <p>${esc(s.detail)}</p>
      ${s.sideEffect ? `<p class="note">${esc(s.sideEffect)}</p>` : ''}
      ${s.note ? `<p class="note">${esc(s.note)}</p>` : ''}
    </div>
  </article>`;
}

// ---------- troubleshooter ----------
const TI = {
  cloud: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 18a4 4 0 0 1-.6-8A6 6 0 0 1 18 9.5a4.3 4.3 0 0 1-.5 8.5Z"/></svg>',
  foam: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="8" cy="14" r="4"/><circle cx="15.5" cy="10" r="3.5"/><circle cx="16" cy="17" r="2.5"/></svg>',
  nose: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9c3-2 5 2 8 0s5-2 8 0M4 14c3-2 5 2 8 0s5-2 8 0"/></svg>',
  flake: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9"/></svg>',
};
const tIcon = (k) => TI[k] || I[k] || I.drop;

function renderTrouble() {
  const b = active();
  const t = TROUBLES.find(x => x.id === troubleId);
  if (!t) {
    view.innerHTML = `
      <header class="nav"><button class="back" id="back" type="button">${I.back}Today</button><span class="nav-title">Water problems</span><span></span></header>
      <div class="summary"><h1>What's going on?</h1><p>Pick what you're seeing. You'll get the likely cause and how to fix it.</p></div>
      <div class="group">${TROUBLES.map(x => `<button class="opt-row" type="button" data-t="${x.id}"><span class="ic">${tIcon(x.icon)}</span><span><span class="t">${esc(x.title)}</span></span>${I.chevRight}</button>`).join('')}</div>`;
    view.querySelector('#back').onclick = () => go('today');
    view.querySelectorAll('[data-t]').forEach(el => el.onclick = () => { troubleId = el.dataset.t; go('trouble'); });
    return;
  }
  const last = testsOf(b)[0];
  const recent = last && Date.now() - last.at < 2 * DAY ? uniqReadings(C.makePlan(b, last).readings) : null;
  const off = recent ? recent.filter(r => r.status !== 'ok') : [];
  view.innerHTML = `
    <header class="nav"><button class="back" id="back" type="button">${I.back}Problems</button><span class="nav-title">Water problem</span><span></span></header>
    <div class="summary"><h1>${esc(t.title)}</h1><p>${esc(t.what)}</p></div>
    ${t.medical ? `<div class="callout warn">${I.alert}<span><strong>Health first</strong>A rash or skin infection needs a doctor or pharmacist. TubWise helps with the water, not with treatment.</span></div>` : ''}
    ${recent ? `<section class="sec"><div class="sec-head"><h2>Your last test</h2></div>
      ${off.length ? `<div class="group">${off.map(r => readingRow(r)).join('')}</div><p class="foot">These were out of range ${esc(fmtWhen(last.at).toLowerCase())}. Start there.</p>`
        : `<p class="foot">Everything was in range ${esc(fmtWhen(last.at).toLowerCase())}. Test again now, since things may have changed.</p>`}</section>`
      : `<div class="callout">${I.flask}<span><strong>Test first</strong>Check ${esc(t.check.join(', ').toLowerCase())}. Most of these problems start with one reading being off.</span></div>`}
    <section class="sec"><div class="sec-head"><h2>How to fix it</h2></div>
      <ol class="group steps-list">${t.fix.map(f => `<li>${esc(f)}</li>`).join('')}</ol></section>
    <div class="actionbar"><div class="actionbar-inner"><div style="display:flex;gap:10px">
      ${t.cta.map((c, i) => `<button class="btn${i ? ' tinted' : ''}" type="button" data-cta="${c}">${c === 'test' ? 'Test water' : 'Refill guide'}</button>`).join('')}
    </div></div></div>`;
  view.querySelector('#back').onclick = () => { troubleId = null; go('trouble'); };
  view.querySelectorAll('[data-cta]').forEach(el => el.onclick = () => { if (el.dataset.cta === 'test') { testDraft = {}; go('test'); } else go('fill'); });
  if (b.type !== 'spa') view.querySelectorAll('[data-cta="fill"]').forEach(el => el.remove());
}

// ---------- drain and refill guide ----------
function fillState(b) { state.fill ||= {}; return (state.fill[b.id] ||= { done: {} }); }
function fillProgressText(b) {
  const f = (state.fill || {})[b.id];
  const n = f ? Object.keys(f.done || {}).length : 0;
  if (n && n < FILL_STEPS.length) return `${n} of ${FILL_STEPS.length} steps done`;
  return 'Step by step, with startup chemistry';
}
function renderFill() {
  const b = active();
  const f = fillState(b);
  const n = Object.keys(f.done).length;
  const all = n === FILL_STEPS.length;
  const days = C.waterChangeDays(b.gallons, b.soaksPerWeek);
  view.innerHTML = `
    <header class="nav"><button class="back" id="back" type="button">${I.back}Today</button><span class="nav-title">Drain and refill</span><span></span></header>
    <div class="summary"><h1>${all ? 'Fresh water' : 'Drain and refill'}</h1>
      <p>${all ? 'All done. Your water change countdown has been reset.' : `Change the water about every ${days} days at your usage. Tick off each step as you go.`}</p>
      <div class="progress" aria-label="${n} of ${FILL_STEPS.length} done">${FILL_STEPS.map(s => `<i class="${f.done[s.id] ? 'on' : ''}"></i>`).join('')}</div></div>
    <section class="sec">${FILL_STEPS.map((s, i) => `
      <article class="step${f.done[s.id] ? ' done' : ''}">
        <button class="check" type="button" data-s="${s.id}" aria-pressed="${!!f.done[s.id]}" aria-label="${f.done[s.id] ? 'Mark not done' : 'Mark done'}: ${esc(s.title)}">${I.check}</button>
        <div class="s-title"><span>${i + 1}. ${esc(s.title)}</span></div>
        <div class="body detail-wrap"><p>${esc(s.body)}</p>
          ${s.action === 'test' ? `<button class="btn tinted" type="button" data-test style="width:auto;align-self:flex-start;min-height:40px">Test water</button>` : ''}</div>
      </article>`).join('')}</section>
    ${n ? `<button class="btn plain" id="resetFill" type="button">Start over</button>` : ''}`;
  view.querySelector('#back').onclick = () => go('today');
  view.querySelectorAll('[data-test]').forEach(el => el.onclick = () => { testDraft = {}; go('test'); });
  view.querySelectorAll('.check[data-s]').forEach(c => c.addEventListener('click', () => {
    const id = c.dataset.s;
    if (f.done[id]) delete f.done[id]; else f.done[id] = Date.now();
    if (id === 'refill' && f.done[id]) b.lastRefill = Date.now();
    if (Object.keys(f.done).length === FILL_STEPS.length) b.lastRefill = b.lastRefill || Date.now();
    save(); go('fill', { keepScroll: true });
  }));
  const rs = view.querySelector('#resetFill'); if (rs) rs.onclick = () => { f.done = {}; save(); go('fill'); };
}

// ---------- history ----------
function sparkline(points, range, label, unit) {
  if (points.length < 2) return '';
  const w = 300, h = 64, pad = 5;
  const vals = points.map(p => p.v);
  const lo = Math.min(range.min, ...vals), hi = Math.max(range.max, ...vals);
  const x = i => pad + (i * (w - 2 * pad)) / (points.length - 1);
  const y = v => h - pad - ((v - lo) / (hi - lo || 1)) * (h - 2 * pad);
  const pts = points.map((p, i) => [x(i), y(p.v)]);
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  const area = `${line} L${pts[pts.length - 1][0].toFixed(1)},${h} L${pts[0][0].toFixed(1)},${h} Z`;
  const last = points[points.length - 1];
  return `<figure class="spark"><figcaption>${esc(label)} <b>${esc(last.v)}${unit ? ' <small style="font-size:12px;font-weight:500;color:var(--ink-3)">' + unit + '</small>' : ''}</b></figcaption>
    <svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" role="img" aria-label="${esc(label)} over your last ${points.length} tests">
      <rect x="0" y="${y(range.max).toFixed(1)}" width="${w}" height="${Math.max(1, y(range.min) - y(range.max)).toFixed(1)}" class="band"/>
      <path d="${area}" class="area"/><path d="${line}" class="line"/>
      <circle cx="${pts[pts.length - 1][0].toFixed(1)}" cy="${pts[pts.length - 1][1].toFixed(1)}" r="4" class="end"/></svg></figure>`;
}

function renderHistory() {
  const b = active();
  const all = testsOf(b);
  const list = isPremium() ? all : all.slice(0, FREE_HISTORY);
  const t = C.targetsFor(b);
  const san = b.sanitizer === 'bromine' ? 'br' : 'fc';
  const sanRange = san === 'br' ? t.br : C.fcTargets(b, Number(all[0]?.cya) || t.cya.target);
  const series = k => all.slice(0, 20).reverse().filter(x => x[k] !== undefined).map(x => ({ v: x[k] }));

  const charts = all.length >= 2
    ? (isPremium()
      ? `<section class="sec"><div class="sec-head"><h2>Trends</h2></div><div class="group charts">
          ${sparkline(series(san), sanRange, san === 'br' ? 'Bromine' : 'Free chlorine', 'ppm')}${sparkline(series('ph'), t.ph, 'pH', '')}${sparkline(series('ta'), t.ta, 'Total alkalinity', 'ppm')}</div></section>`
      : `<button class="lockcard" id="lockCharts" type="button"><span class="ic">${I.chart}</span><span><strong>See your trends</strong><span>Chlorine, pH and alkalinity over time, with Premium.</span></span>${I.chevRight}</button>`)
    : '';

  // group by month
  let rows = '', month = '';
  list.forEach((x, i) => {
    const m = new Date(x.at).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    if (m !== month) { if (month) rows += '</div>'; rows += `<p class="month">${esc(m)}</p><div class="group">`; month = m; }
    const st = x.statuses || {};
    const off = Object.values(st).filter(v => v !== 'ok').length;
    rows += `<button class="hrow" type="button" data-i="${i}">
      <span class="when">${esc(fmtWhen(x.at))}</span>
      <span class="pill ${off ? 'low' : 'ok'}">${off ? `${off} off` : 'Balanced'}</span>${I.chevRight}
      <span class="vals">${Object.keys(SHORT).filter(k => x[k] !== undefined).map(k => `<span>${SHORT[k]} <b class="${st[k] || 'ok'}">${esc(fmtNum(k, x[k]))}</b></span>`).join('')}</span>
    </button>`;
  });
  if (month) rows += '</div>';

  view.innerHTML = `
    <header class="lt"><p class="eyebrow">${esc(b.name)}</p><h1>History</h1></header>
    ${list.length ? '' : `<div class="empty"><h2>No tests yet</h2><p>Every test you log is saved here, with the plan it gave you.</p><button class="btn" id="first" type="button">Test water</button></div>`}
    ${charts}
    ${list.length ? `<section class="sec" aria-label="Tests">${rows}</section>` : ''}
    ${all.length > list.length ? `<button class="lockcard" id="lockHist" type="button"><span class="ic">${I.history}</span><span><strong>${all.length - list.length} older test${all.length - list.length === 1 ? '' : 's'}</strong><span>Free keeps your last ${FREE_HISTORY}. Premium keeps them all.</span></span>${I.chevRight}</button>` : ''}
  `;
  view.querySelectorAll('.lockcard').forEach(el => el.onclick = () => premiumSheet());
  view.querySelectorAll('.hrow').forEach(el => el.onclick = () => {
    const x = list[Number(el.dataset.i)];
    current = { test: x, plan: C.makePlan(b, x), from: 'history' };
    go('plan');
  });
  const f = view.querySelector('#first'); if (f) f.onclick = () => { testDraft = {}; go('test'); };
}

// ---------- setup ----------
function segHtml(name, value, options) {
  return `<div class="seg" role="group" data-seg="${name}">${options.map(([v, l]) => `<button type="button" data-v="${v}" aria-pressed="${String(v) === String(value)}">${esc(l)}</button>`).join('')}</div>`;
}
function selectHtml(name, value, options, id) {
  return `<select name="${name}" id="${id || 's-' + name}">${options.map(([v, l]) => `<option value="${v}"${String(v) === String(value) ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
}
function miniStep(name, value, label) {
  return `<div class="mini-step" data-mini="${name}"><button type="button" data-d="-1" aria-label="Fewer ${esc(label)}">${I.minus}</button><output aria-live="polite">${esc(value)}</output><button type="button" data-d="1" aria-label="More ${esc(label)}">${I.plus}</button></div>`;
}

function renderSetup() {
  const b = draft;
  const onboard = screen === 'onboard';
  const spa = b.type === 'spa';
  const sanOpts = spa ? [['chlorine', 'Chlorine'], ['bromine', 'Bromine']] : [['chlorine', 'Chlorine'], ['salt', 'Salt system']];
  if (!sanOpts.find(o => o[0] === b.sanitizer)) b.sanitizer = 'chlorine';
  const clOpts = Object.entries(C.PRODUCTS.chlorine).map(([k, p]) => [k, p.label]);
  const acidOpts = Object.entries(C.PRODUCTS.acid).map(([k, p]) => [k, p.label]);
  const caOpts = Object.entries(C.PRODUCTS.calcium).map(([k, p]) => [k, p.label]);
  const hasTargets = Object.values(b.targets || {}).some(v => v !== '' && v !== undefined);

  view.innerHTML = `
    ${onboard
      ? `<header class="lt"><p class="eyebrow">Welcome to TubWise</p><h1>What are we looking after?</h1></header>`
      : b.isNew
        ? `<header class="nav"><button class="back" id="cancel" type="button">${I.back}Back</button><span class="nav-title">Add water</span><span></span></header>`
        : `<header class="lt"><p class="eyebrow">Setup</p><h1><button class="title-switch" id="switch" type="button" aria-haspopup="dialog">${esc(b.name)}${I.chevDown}</button></h1></header>`}

    ${onboard || b.isNew ? `<div class="typepick" data-seg="type">
      <button type="button" data-v="spa" aria-pressed="${spa}">${I.tub}<strong>Hot tub or spa</strong><span>Small volume, hot water, fast changes</span></button>
      <button type="button" data-v="pool" aria-pressed="${!spa}">${I.pool}<strong>Pool</strong><span>Plaster, vinyl or fiberglass</span></button>
    </div>` : ''}

    <section class="sec"><div class="sec-head"><h2>Water</h2></div>
      <form class="group" id="setupForm" novalidate onsubmit="return false">
        <div class="row"><label for="f-name">Name</label><input id="f-name" type="text" name="name" value="${esc(b.name)}" maxlength="40" autocomplete="off"></div>
        <div class="row"><label for="f-gal">Volume</label><span class="rv"><input id="f-gal" type="number" inputmode="decimal" name="gallons" value="${esc(b.gallons)}" placeholder="${spa ? '400' : '15000'}"><span class="suffix">gal</span></span></div>
        <div class="row btnrow"><button class="link" type="button" id="calcVol">${spa ? 'Not sure? Pick your model or measure it' : 'Not sure? Work out the volume'}</button></div>
        ${!onboard && !b.isNew ? `<div class="row stack"><span class="rl">Type</span>${segHtml('type', b.type, [['spa', 'Hot tub'], ['pool', 'Pool']])}</div>` : ''}
        ${spa ? '' : `<div class="row"><label for="s-surface">Surface</label>${selectHtml('surface', b.surface, [['plaster', 'Plaster or pebble'], ['vinyl', 'Vinyl'], ['fiberglass', 'Fiberglass']])}</div>`}
        <div class="row stack"><span class="rl">Sanitizer</span>${segHtml('sanitizer', b.sanitizer, sanOpts)}</div>
      </form>
    </section>

    <section class="sec"><div class="sec-head"><h2>Routine</h2></div>
      <div class="group">
        <div class="row"><span class="rl">Test every</span>${miniStep('testEveryDays', b.testEveryDays, 'days')}<span class="suffix">days</span></div>
        ${spa ? `<div class="row"><span class="rl">Soaks a week</span>${miniStep('soaksPerWeek', b.soaksPerWeek || 6, 'soaks')}</div>` : ''}
      </div>
      ${spa ? '<p class="foot">Count every person, every soak. Two people three times a week is 6. This sets when to change the water.</p>' : ''}
    </section>

    <section class="sec"><div class="sec-head"><h2>Your products</h2></div>
      <form class="group" id="prodForm" novalidate onsubmit="return false">
        ${b.sanitizer === 'bromine' ? `
          <div class="row"><label for="s-bromineShock">Bromine boost</label>${selectHtml('bromineShock', b.bromineShock || 'mps', [['mps', 'Non-chlorine shock'], ['bleach', 'Unscented bleach'], ['liquid', 'Liquid chlorine'], ['dichlor', 'Dichlor granules']])}</div>
          ${(b.bromineShock || 'mps') === 'mps' ? '' : `<div class="row"><label for="f-bsp">Strength</label><span class="rv"><input id="f-bsp" type="number" inputmode="decimal" name="bromineShockPct" value="${esc(b.bromineShockPct)}"><span class="suffix">%</span></span></div>`}`
        : `
          <div class="row"><label for="s-chlorineProduct">Chlorine</label>${selectHtml('chlorineProduct', b.chlorineProduct, clOpts)}</div>
          <div class="row"><label for="f-clp">Strength</label><span class="rv"><input id="f-clp" type="number" inputmode="decimal" name="chlorinePct" value="${esc(b.chlorinePct)}"><span class="suffix">%</span></span></div>`}
        <div class="row"><label for="s-acidProduct">pH down</label>${selectHtml('acidProduct', b.acidProduct, acidOpts)}</div>
        ${b.acidProduct === 'muriatic' ? `<div class="row"><label for="s-acidPct">Acid strength</label>${selectHtml('acidPct', b.acidPct, [[31.45, '31.45%'], [14.5, '14.5%']])}</div>` : ''}
        <div class="row"><label for="s-calciumProduct">Calcium up</label>${selectHtml('calciumProduct', b.calciumProduct, caOpts)}</div>
      </form>
      ${b.sanitizer === 'bromine' ? '' : `<p class="foot">${esc(C.PRODUCTS.chlorine[b.chlorineProduct].note)}</p>`}
    </section>

    ${onboard ? '' : `<section class="sec"><div class="sec-head"><h2>Preferred targets</h2><button class="link" type="button" id="tgToggle">${hasTargets ? 'Hide' : 'Customize'}</button></div>
      <form class="group" id="targetForm" novalidate onsubmit="return false" ${hasTargets ? '' : 'hidden'}>
        ${targetFields(b).map(f => `<div class="row"><label for="g-${f.k}">${esc(f.l)}</label><span class="rv"><input id="g-${f.k}" type="number" inputmode="decimal" data-t="${f.k}" value="${esc(b.targets?.[f.k] ?? '')}" placeholder="${esc(f.d)}">${f.k === 'ph' ? '' : '<span class="suffix">ppm</span>'}</span></div>`).join('')}
      </form>
      <p class="foot">Leave blank for the standard targets. Your numbers are kept inside the safe range.</p></section>`}

    ${!onboard && !b.isNew ? `<section class="sec"><div class="group"><button class="opt-row" type="button" id="premiumRow"><span class="ic">${I.drop}</span><span><span class="t">TubWise Premium</span><span class="d">${isPremium() ? 'Active. Manage or cancel your subscription' : 'More tubs and pools, every test, trend charts'}</span></span>${I.chevRight}</button></div></section>` : ''}
    ${!onboard && !b.isNew ? `<section class="sec"><div class="group"><button class="opt-row" type="button" id="rateApp"><span class="ic">${I.star}</span><span><span class="t">Enjoying TubWise?</span><span class="d">Leave a quick rating on the App Store</span></span>${I.chevRight}</button></div></section>` : ''}
    ${!onboard && !b.isNew ? `<button class="btn danger" id="delBody" type="button">Delete ${esc(b.name)}</button>` : ''}
    <p class="foot">TubWise gives guidance based on standard water chemistry. Always read the product label and add one chemical at a time.</p>

    ${onboard || b.isNew || isDirty() ? `<div class="actionbar"><div class="actionbar-inner">
      <button class="btn" id="saveBody" type="button">${onboard || b.isNew ? 'Save and continue' : 'Save changes'}</button>
      <p class="meta" id="saveMsg" aria-live="polite"></p></div></div>` : ''}
  `;
  document.body.dataset.screen = onboard || b.isNew ? 'onboard' : 'setup';
  if (!onboard && !b.isNew && isDirty()) view.style.paddingBottom = 'calc(170px + var(--safe-b))'; else view.style.paddingBottom = '';

  const sw = view.querySelector('#switch'); if (sw) sw.onclick = switcherSheet;
  const rate = view.querySelector('#rateApp'); if (rate) rate.onclick = openWriteReview;
  const prem = view.querySelector('#premiumRow');
  if (prem) prem.onclick = () => {
    if (!isPremium()) { premiumSheet(); return; }
    const s = store(); if (s?.manageSubscriptions) s.manageSubscriptions().catch(() => { location.href = 'https://apps.apple.com/account/subscriptions'; });
    else location.href = 'https://apps.apple.com/account/subscriptions';
  };
  const cancel = view.querySelector('#cancel'); if (cancel) cancel.onclick = () => go('today');

  view.querySelectorAll('[data-seg]').forEach(g => g.addEventListener('click', (e) => {
    const btn = e.target.closest('button'); if (!btn) return;
    readForms();
    const name = g.dataset.seg, v = btn.dataset.v;
    if (name === 'type' && v !== draft.type) {
      const keep = { id: draft.id, isNew: draft.isNew, name: draft.name };
      draft = Object.assign(defaults(v), keep);
      if (keep.name === 'Pool' || keep.name === 'Hot tub') draft.name = v === 'spa' ? 'Hot tub' : 'Pool';
    } else draft[name] = v;
    renderSetup();
  }));
  view.querySelectorAll('select').forEach(s => s.addEventListener('change', () => {
    readForms();
    if (s.name === 'chlorineProduct') draft.chlorinePct = C.PRODUCTS.chlorine[s.value].defaultPct;
    if (s.name === 'acidProduct') draft.acidPct = C.PRODUCTS.acid[s.value].defaultPct;
    if (s.name === 'bromineShock' && s.value !== 'mps') draft.bromineShockPct = C.PRODUCTS.chlorine[s.value].defaultPct;
    renderSetup();
  }));
  view.querySelectorAll('input').forEach(i => i.addEventListener('change', () => { readForms(); if (!onboard && !draft.isNew) renderSetupKeepFocus(); }));
  view.querySelectorAll('[data-mini]').forEach(m => m.querySelectorAll('button').forEach(btn => btn.addEventListener('click', () => {
    readForms();
    const k = m.dataset.mini;
    const lim = k === 'testEveryDays' ? [1, 30] : [1, 60];
    draft[k] = Math.max(lim[0], Math.min(lim[1], (Number(draft[k]) || (k === 'soaksPerWeek' ? 6 : 3)) + Number(btn.dataset.d)));
    renderSetup();
  })));
  const tg = view.querySelector('#tgToggle');
  if (tg) tg.onclick = () => { const f = view.querySelector('#targetForm'); f.hidden = !f.hidden; tg.textContent = f.hidden ? 'Customize' : 'Hide'; };
  view.querySelector('#calcVol').onclick = () => { readForms(); volumeSheet(); };

  const sb = view.querySelector('#saveBody');
  if (sb) sb.onclick = () => {
    readForms();
    const gal = Number(draft.gallons);
    if (!(gal > 0)) {
      const f = view.querySelector('#f-gal'); f.focus();
      view.querySelector('#saveMsg').textContent = 'Add your volume in gallons first, or work it out.';
      return;
    }
    const { isNew, _shape, ...clean } = draft;
    clean.name = (clean.name || '').trim() || (clean.type === 'spa' ? 'Hot tub' : 'Pool');
    clean.gallons = gal;
    clean.chlorinePct = Number(clean.chlorinePct) || C.PRODUCTS.chlorine[clean.chlorineProduct].defaultPct;
    clean.acidPct = Number(clean.acidPct) || C.PRODUCTS.acid[clean.acidProduct].defaultPct;
    clean.testEveryDays = Number(clean.testEveryDays) || (clean.type === 'spa' ? 3 : 7);
    clean.soaksPerWeek = clean.type === 'spa' ? (Number(clean.soaksPerWeek) || 6) : '';
    const i = state.bodies.findIndex(x => x.id === clean.id);
    if (i >= 0) state.bodies[i] = clean; else state.bodies.push(clean);
    state.activeId = clean.id; save();
    current = null;
    view.style.paddingBottom = '';
    go(isNew ? 'today' : 'setup');
  };
  const del = view.querySelector('#delBody');
  if (del) del.onclick = () => {
    if (!confirmInline(del, `Tap again to delete ${draft.name} and its history`)) return;
    state.bodies = state.bodies.filter(x => x.id !== draft.id);
    delete state.tests[draft.id];
    state.activeId = state.bodies[0]?.id || null; save();
    view.style.paddingBottom = '';
    go(state.activeId ? 'today' : 'onboard');
  };
}

function renderSetupKeepFocus() {
  const id = document.activeElement?.id;
  renderSetup();
  if (id) document.getElementById(id)?.focus();
}

function confirmInline(btn, msg) {
  if (btn.dataset.armed) return true;
  btn.dataset.armed = '1'; btn.textContent = msg;
  setTimeout(() => { if (btn.isConnected) { delete btn.dataset.armed; btn.textContent = `Delete ${draft.name}`; } }, 4000);
  return false;
}

function isDirty() {
  if (!draft || draft.isNew) return false;
  const a = active(); if (!a) return false;
  const norm = (o) => JSON.stringify(Object.keys(o).filter(k => !k.startsWith('_') && k !== 'isNew').sort().map(k => [k, k === 'targets' ? JSON.stringify(Object.fromEntries(Object.entries(o.targets || {}).filter(([, v]) => v !== '' && v !== undefined))) : String(o[k] ?? '')]));
  return norm(a) !== norm(draft);
}

function readForms() {
  view.querySelectorAll('#setupForm input[name], #prodForm input[name], #setupForm select[name], #prodForm select[name]').forEach(el => { draft[el.name] = el.value; });
  draft.targets = draft.targets || {};
  view.querySelectorAll('#targetForm [data-t]').forEach(el => { draft.targets[el.dataset.t] = el.value; });
}
function targetFields(b) {
  const t = C.targetsFor({ ...b, targets: {} });
  const f = [];
  if (b.sanitizer === 'bromine') f.push({ k: 'br', l: 'Bromine', d: t.br.target });
  else f.push({ k: 'fc', l: 'Free chlorine', d: C.fcTargets({ ...b, targets: {} }, t.cya.target).target });
  f.push({ k: 'ph', l: 'pH', d: t.ph.target }, { k: 'ta', l: 'Alkalinity', d: t.ta.target }, { k: 'ch', l: 'Calcium', d: t.ch.target });
  if (b.sanitizer !== 'bromine') f.push({ k: 'cya', l: 'Stabilizer', d: t.cya.target });
  return f;
}

function volumeSheet() {
  const spa = draft.type === 'spa';
  let shape = draft._shape || (spa ? 'model' : 'rect');
  let mode = shape === 'model' ? 'model' : ['rect', 'round', 'oval'].includes(shape) ? 'measure' : shape;
  const modelList = () => MODELS.map(g => `<section class="sec"><p class="st-cap">${esc(g.group)}</p>
      <div class="group">${g.items.map((m, i) => `<button class="opt-row model-row" type="button" data-gal="${m.gal}">
        <span><span class="t">${esc(m.name)}</span><span class="d">${esc(m.sub)}</span></span>
        <span class="model-gal">${g.note ? '≈' : ''}${m.gal}<small>gal</small></span>${I.chevRight}</button>`).join('')}</div>
      ${g.note ? `<p class="foot">${esc(g.note)}</p>` : ''}</section>`).join('');
  const body = () => `${sheetHead(spa ? 'How much water?' : 'Work out the volume')}
    ${segHtml('mode', mode, [...(spa ? [['model', 'Pick model']] : []), ['measure', 'Measure'], ['draw', 'Draw it'], ['photo', 'Photo']])}
    ${mode === 'model' ? modelList() + '<p class="foot">Not listed? Use Measure, Draw it or Photo.</p>'
    : mode === 'measure' ? `${segHtml('shape', ['rect', 'round', 'oval'].includes(shape) ? shape : 'rect', [['rect', 'Rectangle'], ['round', 'Round'], ['oval', 'Oval']])}
    <div class="group">
      ${shape === 'round'
        ? `<div class="row"><label for="v-d">Diameter</label><span class="rv"><input id="v-d" type="number" inputmode="decimal" data-v="d" placeholder="0"><span class="suffix">ft</span></span></div>`
        : `<div class="row"><label for="v-l">Length</label><span class="rv"><input id="v-l" type="number" inputmode="decimal" data-v="l" placeholder="0"><span class="suffix">ft</span></span></div>
           <div class="row"><label for="v-w">Width</label><span class="rv"><input id="v-w" type="number" inputmode="decimal" data-v="w" placeholder="0"><span class="suffix">ft</span></span></div>`}
      <div class="row"><label for="v-s">${spa ? 'Water depth' : 'Water depth, shallow'}</label><span class="rv"><input id="v-s" type="number" inputmode="decimal" data-v="s" placeholder="0"><span class="suffix">ft</span></span></div>
      ${spa ? '' : `<div class="row"><label for="v-p">Water depth, deep</label><span class="rv"><input id="v-p" type="number" inputmode="decimal" data-v="p" placeholder="0"><span class="suffix">ft</span></span></div>`}
    </div>
    <p class="foot">${spa ? 'Measure inside the shell. The label or manual is more accurate if you have it.' : 'Measure the water, not the deck. One depth is fine if the floor is flat.'}</p>
    <div class="vol-out" aria-live="polite"><b id="volNum">–</b><span>US gallons</span></div>`
    : `<div id="shapeTool"></div>`}
    ${mode === 'model' ? '' : '<button class="btn" id="useVol" type="button" disabled>Use this volume</button>'}`;
  sheet(body(), function mount(d) {
    let gal = 0;
    const wire = () => {
      const rerender = () => {
        d.querySelector('.sheet-in').innerHTML = '<div class="grabber" aria-hidden="true"></div>' + body();
        d.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => d.close()));
        wire();
      };
      d.querySelector('[data-seg="mode"]').addEventListener('click', (e) => {
        const btn = e.target.closest('button'); if (!btn) return;
        mode = btn.dataset.v;
        shape = mode === 'measure' ? (['rect', 'round', 'oval'].includes(shape) ? shape : 'rect') : mode;
        draft._shape = shape; rerender();
      });
      const shapeSeg = d.querySelector('[data-seg="shape"]');
      if (shapeSeg) shapeSeg.addEventListener('click', (e) => {
        const btn = e.target.closest('button'); if (!btn) return;
        shape = btn.dataset.v; draft._shape = shape; rerender();
      });
      d.querySelectorAll('.model-row').forEach(r => r.addEventListener('click', () => { draft.gallons = Number(r.dataset.gal); d.close(); renderSetup(); }));
      const use = d.querySelector('#useVol');
      if (!use) return;
      use.disabled = true; gal = 0;
      const host = d.querySelector('#shapeTool');
      if (host) {
        createShapeTool(host, { mode: shape === 'photo' ? 'photo' : 'draw', type: draft.type, onChange: (g) => { gal = g || 0; use.disabled = !gal; } });
      } else {
        const calc = () => {
          const g = k => Number(d.querySelector(`[data-v="${k}"]`)?.value) || 0;
          const avg = (g('s') && g('p')) ? (g('s') + g('p')) / 2 : (g('s') || g('p'));
          const raw = shape === 'round' ? C.volumeRound(g('d'), avg) : shape === 'oval' ? C.volumeOval(g('l'), g('w'), avg) : C.volumeRect(g('l'), g('w'), avg);
          const r = raw > 0 ? Math.round(raw / (raw < 2000 ? 10 : 50)) * (raw < 2000 ? 10 : 50) : 0;
          d.querySelector('#volNum').textContent = r ? r.toLocaleString() : '–';
          use.disabled = !r; gal = r;
        };
        d.querySelectorAll('input[data-v]').forEach(i => i.addEventListener('input', calc));
      }
      use.onclick = () => { draft.gallons = gal; d.close(); renderSetup(); };
    };
    wire();
  });
}

// ---------- start ----------
if (!state.activeId && state.bodies[0]) state.activeId = state.bodies[0].id;
go(active() ? 'today' : 'onboard');
// Check the subscription on launch and whenever the app comes back to the front.
const recheck = () => refreshPremium().then(changed => { if (changed && screen !== 'onboard') go(screen, { keepDraft: true, keepScroll: true }); });
recheck();
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') recheck(); });
