import * as C from './chem.js';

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
const uid = () => Math.random().toString(36).slice(2, 10);

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const view = document.getElementById('view');
const bodySelect = document.getElementById('bodySelect');

function defaults(type = 'pool') {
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
const isPremium = () => !!state.premiumPreview;
const FREE_HISTORY = 10;

// ---------- routing ----------
let tab = 'test';
let draft = null;        // body being edited in setup
let lastPlan = null;     // { test, plan }
document.querySelectorAll('.tab').forEach(b => b.addEventListener('click', () => go(b.dataset.tab)));
bodySelect.addEventListener('change', () => {
  if (bodySelect.value === '__new') {
    if (state.bodies.length >= 1 && !isPremium()) { renderSwitcher(); showPremium('Track a hot tub and a pool (or two tubs) side by side.'); return; }
    draft = defaults(state.bodies.length ? 'pool' : 'spa'); draft.isNew = true; go('setup', true); return;
  }
  state.activeId = bodySelect.value; save(); lastPlan = null; go(tab);
});

function go(t, keepDraft = false) {
  tab = t;
  if (!active() && t !== 'setup') tab = 'setup';
  if (tab === 'setup' && !keepDraft) draft = active() ? { ...active(), targets: { ...(active().targets || {}) } } : Object.assign(defaults(state.bodies.length ? 'pool' : 'spa'), { isNew: true });
  document.querySelectorAll('.tab').forEach(b => b.setAttribute('aria-current', b.dataset.tab === tab ? 'page' : 'false'));
  renderSwitcher();
  ({ test: renderTest, history: renderHistory, setup: renderSetup, plan: renderPlan })[tab]();
  window.scrollTo(0, 0);
}

function renderSwitcher() {
  bodySelect.innerHTML = state.bodies.map(b => `<option value="${esc(b.id)}"${b.id === state.activeId ? ' selected' : ''}>${esc(b.name)}</option>`).join('')
    + `<option value="__new">+ Add hot tub or pool</option>`;
  if (!state.bodies.length) bodySelect.value = '__new';
}

// ---------- setup ----------
function seg(name, value, options) {
  return `<div class="seg" role="group" data-seg="${name}">${options.map(([v, l]) => `<button type="button" data-v="${v}" aria-pressed="${String(v) === String(value)}">${l}</button>`).join('')}</div>`;
}
function selectBox(name, value, options) {
  return `<select class="input" name="${name}">${options.map(([v, l]) => `<option value="${v}"${String(v) === String(value) ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
}

function renderSetup() {
  const b = draft;
  const spa = b.type === 'spa';
  const sanOpts = spa ? [['chlorine', 'Chlorine'], ['bromine', 'Bromine']] : [['chlorine', 'Chlorine'], ['salt', 'Salt system']];
  if (!sanOpts.find(o => o[0] === b.sanitizer)) b.sanitizer = 'chlorine';
  const clOpts = Object.entries(C.PRODUCTS.chlorine).map(([k, p]) => [k, p.label]);
  const acidOpts = Object.entries(C.PRODUCTS.acid).map(([k, p]) => [k, p.label]);
  const caOpts = Object.entries(C.PRODUCTS.calcium).map(([k, p]) => [k, p.label]);
  const pctLabel = b.chlorineProduct === 'liquid' || b.chlorineProduct === 'bleach' ? 'Strength (%)' : 'Available chlorine (%)';

  view.innerHTML = `
    <div><h1>${b.isNew ? (state.bodies.length ? 'Add water' : 'Set up your water') : 'Setup'}</h1>
    <p class="sub">Doses depend on how much water you have and which products you use. Set this once.</p></div>
    <form class="card" id="setupForm" novalidate>
      <div class="field"><label for="f-name">Name</label><input id="f-name" type="text" name="name" value="${esc(b.name)}" maxlength="40" autocomplete="off"></div>
      <div class="field"><span class="lbl">Type</span>${seg('type', b.type, [['spa', 'Hot tub / spa'], ['pool', 'Pool']])}</div>
      <div class="field"><label for="f-gal">Volume (US gallons)</label>
        <input id="f-gal" type="number" inputmode="decimal" name="gallons" value="${esc(b.gallons)}" placeholder="${spa ? 'e.g. 400' : 'e.g. 15000'}">
        <details class="help"><summary>Help me work it out</summary>
          <div class="field"><span class="lbl">Shape</span>${seg('shape', b._shape || 'rect', [['rect', 'Rectangle'], ['round', 'Round'], ['oval', 'Oval']])}</div>
          <div class="grid2" style="margin-top:10px">
            ${(b._shape || 'rect') === 'round'
              ? `<div class="field"><label for="v-d">Diameter (ft)</label><input id="v-d" type="number" inputmode="decimal" data-v="d"></div>`
              : `<div class="field"><label for="v-l">Length (ft)</label><input id="v-l" type="number" inputmode="decimal" data-v="l"></div>
                 <div class="field"><label for="v-w">Width (ft)</label><input id="v-w" type="number" inputmode="decimal" data-v="w"></div>`}
            <div class="field"><label for="v-s">Shallow depth (ft)</label><input id="v-s" type="number" inputmode="decimal" data-v="s"></div>
            <div class="field"><label for="v-p">Deep depth (ft)</label><input id="v-p" type="number" inputmode="decimal" data-v="p"></div>
          </div>
          <p class="sub" id="volOut" aria-live="polite"></p>
        </details>
      </div>
      ${spa ? '' : `<div class="field"><span class="lbl">Surface</span>${seg('surface', b.surface, [['plaster', 'Plaster / pebble'], ['vinyl', 'Vinyl'], ['fiberglass', 'Fiberglass']])}</div>`}
      <div class="field"><span class="lbl">Sanitizer</span>${seg('sanitizer', b.sanitizer, sanOpts)}</div>
      ${spa ? `<div class="field"><label for="f-soaks">Soaks per week</label><input id="f-soaks" type="number" inputmode="numeric" name="soaksPerWeek" value="${esc(b.soaksPerWeek)}" placeholder="e.g. 6"><span class="hint">Add up every person, every soak. Two people three times a week is 6. Used to tell you when to change the water.</span></div>` : ''}
      <div class="field"><label for="f-every">Test every (days)</label><input id="f-every" type="number" inputmode="numeric" name="testEveryDays" value="${esc(b.testEveryDays)}"></div>
    </form>

    <form class="card" id="prodForm" novalidate>
      <h2>Your products</h2>
      ${b.sanitizer === 'bromine' ? `
      <div class="grid2">
        <div class="field"><label>Bromine shock</label>${selectBox('bromineShock', b.bromineShock || 'mps', [['mps', 'Non-chlorine shock (MPS)'], ['bleach', 'Unscented bleach'], ['liquid', 'Liquid chlorine'], ['dichlor', 'Dichlor granules']])}</div>
        ${(b.bromineShock || 'mps') === 'mps' ? '<div></div>' : `<div class="field"><label for="f-bsp">Strength (%)</label><input id="f-bsp" type="number" inputmode="decimal" name="bromineShockPct" value="${esc(b.bromineShockPct)}"></div>`}
      </div>` : `
      <div class="grid2">
        <div class="field"><label>Chlorine</label>${selectBox('chlorineProduct', b.chlorineProduct, clOpts)}</div>
        <div class="field"><label for="f-clp">${pctLabel}</label><input id="f-clp" type="number" inputmode="decimal" name="chlorinePct" value="${esc(b.chlorinePct)}"></div>
      </div>
      <p class="sub">${esc(C.PRODUCTS.chlorine[b.chlorineProduct].note)}</p>`}
      <div class="grid2">
        <div class="field"><label>pH down</label>${selectBox('acidProduct', b.acidProduct, acidOpts)}</div>
        ${b.acidProduct === 'muriatic' ? `<div class="field"><label for="f-ap">Acid strength (%)</label>${selectBox('acidPct', b.acidPct, [[31.45, '31.45%'], [14.5, '14.5%']])}</div>` : '<div></div>'}
      </div>
      <div class="field"><label>Calcium increaser</label>${selectBox('calciumProduct', b.calciumProduct, caOpts)}</div>
    </form>

    <form class="card" id="targetForm" novalidate>
      <details class="help" style="border:0;padding:0"${Object.values(b.targets || {}).some(v => v !== '' && v !== undefined) ? ' open' : ''}><summary>Your preferred targets (optional)</summary>
        <p class="sub" style="margin-bottom:10px">Leave blank to use the standard targets. Your numbers are kept inside the safe range.</p>
        <div class="grid2">${targetFields(b).map(f => `<div class="field"><label for="g-${f.k}">${f.l}</label><input id="g-${f.k}" type="number" inputmode="decimal" data-t="${f.k}" value="${esc(b.targets?.[f.k] ?? '')}" placeholder="${esc(f.d)}"></div>`).join('')}</div>
      </details>
    </form>

    <button class="btn" id="saveBody" type="button">${b.isNew ? 'Save and test water' : 'Save changes'}</button>
    ${!b.isNew && state.bodies.length ? `<button class="btn danger" id="delBody" type="button">Delete ${esc(b.name)}</button>` : ''}
    <p class="sub">TubWise gives guidance based on standard water chemistry. Always read the product label, and add chemicals one at a time.</p>
  `;

  // seg buttons
  view.querySelectorAll('[data-seg]').forEach(g => g.addEventListener('click', e => {
    const btn = e.target.closest('button'); if (!btn) return;
    readForms();
    const name = g.dataset.seg, v = btn.dataset.v;
    if (name === 'shape') { draft._shape = v; renderSetup(); view.querySelector('details.help').open = true; return; }
    if (name === 'type' && v !== draft.type) {
      const keep = { id: draft.id, isNew: draft.isNew, name: draft.name };
      draft = Object.assign(defaults(v), keep);
      if (keep.name === 'Pool' || keep.name === 'Hot tub') draft.name = v === 'spa' ? 'Hot tub' : 'Pool';
    } else draft[name] = v;
    renderSetup();
  }));
  view.querySelectorAll('select.input').forEach(s => s.addEventListener('change', () => {
    readForms();
    if (s.name === 'chlorineProduct') draft.chlorinePct = C.PRODUCTS.chlorine[s.value].defaultPct;
    if (s.name === 'acidProduct') draft.acidPct = C.PRODUCTS.acid[s.value].defaultPct;
    if (s.name === 'bromineShock' && s.value !== 'mps') draft.bromineShockPct = C.PRODUCTS.chlorine[s.value].defaultPct;
    renderSetup();
  }));
  // volume helper
  const vol = () => {
    const g = k => Number(view.querySelector(`[data-v="${k}"]`)?.value) || 0;
    const avg = (g('s') + g('p')) / 2 || g('s') || g('p');
    const shape = draft._shape || 'rect';
    let gal = 0;
    if (shape === 'round') gal = C.volumeRound(g('d'), avg);
    else if (shape === 'oval') gal = C.volumeOval(g('l'), g('w'), avg);
    else gal = C.volumeRect(g('l'), g('w'), avg);
    const out = view.querySelector('#volOut');
    if (gal > 0) {
      const r = Math.round(gal / 50) * 50;
      out.innerHTML = `About <strong>${r.toLocaleString()} gallons</strong>. <button type="button" class="btn link" id="useVol">Use this</button>`;
      out.querySelector('#useVol').onclick = () => { view.querySelector('#f-gal').value = r; readForms(); };
    } else out.textContent = '';
  };
  view.querySelectorAll('[data-v]').forEach(i => i.tagName === 'INPUT' && i.addEventListener('input', vol));

  view.querySelector('#saveBody').onclick = () => {
    readForms();
    const gal = Number(draft.gallons);
    if (!(gal > 0)) { const f = view.querySelector('#f-gal'); f.focus(); f.setCustomValidity('x'); view.querySelector('#volOut').textContent = 'Enter your volume in gallons, or work it out above.'; view.querySelector('details.help').open = true; return; }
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
    lastPlan = null; go('test');
  };
  const del = view.querySelector('#delBody');
  if (del) del.onclick = () => {
    state.bodies = state.bodies.filter(x => x.id !== draft.id);
    delete state.tests[draft.id];
    state.activeId = state.bodies[0]?.id || null; save(); go(state.activeId ? 'test' : 'setup');
  };
}

function readForms() {
  view.querySelectorAll('#setupForm input[name], #prodForm input[name], #prodForm select[name]').forEach(el => { draft[el.name] = el.value; });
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

// ---------- test ----------
function fieldsFor(b) {
  const t = C.targetsFor(b);
  const list = [];
  if (b.sanitizer === 'bromine') list.push({ k: 'br', l: 'Bromine', r: t.br });
  else { list.push({ k: 'fc', l: 'Free chlorine', r: null }); list.push({ k: 'cc', l: 'Combined chlorine', r: { min: 0, max: 0.5 }, opt: true }); }
  list.push({ k: 'ph', l: 'pH', r: t.ph, step: '0.1' });
  list.push({ k: 'ta', l: 'Alkalinity (TA)', r: t.ta });
  list.push({ k: 'ch', l: 'Calcium (CH)', r: t.ch, opt: true });
  if (b.sanitizer !== 'bromine') list.push({ k: 'cya', l: 'Stabilizer (CYA)', r: t.cya });
  if (b.sanitizer === 'salt') list.push({ k: 'salt', l: 'Salt', r: t.salt, opt: true });
  return list;
}

function renderTest() {
  const b = active();
  const prev = (state.tests[b.id] || [])[0];
  const last = lastPlan?.test || {};
  const fields = fieldsFor(b);
  const fc = C.fcTargets(b, Number(last.cya ?? prev?.cya) || C.targetsFor(b).cya.target);
  view.innerHTML = `
    ${careCard(b, prev)}
    <div><h1>Test ${esc(b.name)}</h1><p class="sub">${Number(b.gallons).toLocaleString()} gallons · ${b.type === 'spa' ? 'hot tub' : b.surface + ' pool'} · ${b.sanitizer}. Enter what you measured; leave blanks for anything you didn't test.</p></div>
    <form class="card" id="testForm" novalidate>
      <div class="grid2">
        ${fields.map(f => {
          const range = f.k === 'fc' ? `${fc.min}–${fc.max}` : f.r ? `${f.r.min}–${f.r.max}` : '';
          const v = last[f.k] ?? '';
          return `<div class="field reading"><label for="t-${f.k}">${f.l}${f.opt ? ' <span class="hint">(optional)</span>' : ''}</label>
            <input id="t-${f.k}" type="number" inputmode="decimal" step="${f.step || 'any'}" name="${f.k}" value="${esc(v)}" placeholder="${prev && prev[f.k] !== undefined && prev[f.k] !== '' ? esc(prev[f.k]) : ''}">
            <span class="range">${range ? 'Ideal ' + range + (f.k === 'ph' ? '' : ' ppm') : ''}</span></div>`;
        }).join('')}
      </div>
    </form>
    <button class="btn" id="calc" type="button">Get my dosing plan</button>
    ${prev ? `<p class="sub">Faded numbers are your last test from ${fmtDate(prev.at)}.</p>` : ''}
  `;
  const rf = view.querySelector('#refilled');
  if (rf) rf.onclick = () => { b.lastRefill = Date.now(); save(); renderTest(); };
  view.querySelector('#calc').onclick = () => {
    const test = {};
    view.querySelectorAll('#testForm input').forEach(i => { if (i.value !== '') test[i.name] = Number(i.value); });
    if (!Object.keys(test).length) { view.querySelector('input').focus(); return; }
    const plan = C.makePlan(b, test);
    test.at = Date.now();
    test.statuses = Object.fromEntries(plan.readings.map(r => [r.key, r.status]));
    (state.tests[b.id] ||= []).unshift(test);
    state.tests[b.id] = state.tests[b.id].slice(0, 200);
    save();
    lastPlan = { test, plan };
    go('plan');
  };
}

function daysFromNow(ts) { return Math.round((ts - Date.now()) / 86400000); }
function careCard(b, prev) {
  const rows = [];
  const every = Number(b.testEveryDays) || (b.type === 'spa' ? 3 : 7);
  if (prev) {
    const d = daysFromNow(prev.at + every * 86400000);
    rows.push(`<div class="care-row"><span>Next test</span><strong class="${d < 0 ? 'late' : ''}">${d > 1 ? `in ${d} days` : d === 1 ? 'tomorrow' : d === 0 ? 'today' : `${-d} day${d === -1 ? '' : 's'} late`}</strong></div>`);
  }
  if (b.type === 'spa') {
    const days = C.waterChangeDays(b.gallons, b.soaksPerWeek);
    if (b.lastRefill) {
      const d = daysFromNow(b.lastRefill + days * 86400000);
      rows.push(`<div class="care-row"><span>Change the water</span><strong class="${d < 0 ? 'late' : ''}">${d > 0 ? `in ${d} days` : d === 0 ? 'today' : `${-d} days late`}</strong></div>
        <p class="sub">Every ${days} days at ${esc(b.soaksPerWeek)} soaks a week. <button class="btn link" id="refilled" type="button">I refilled it today</button></p>`);
    } else {
      rows.push(`<div class="care-row"><span>Change the water</span><strong>every ${days} days</strong></div>
        <p class="sub">Based on ${esc(b.soaksPerWeek)} soaks a week. <button class="btn link" id="refilled" type="button">I refilled it today</button></p>`);
    }
  }
  return rows.length ? `<section class="card care" aria-label="Care schedule">${rows.join('')}</section>` : '';
}

// ---------- premium ----------
function showPremium(reason) {
  let d = document.getElementById('premium');
  if (!d) { d = document.createElement('dialog'); d.id = 'premium'; document.body.appendChild(d); }
  d.innerHTML = `
    <div class="sheet">
      <h2>TubWise Premium</h2>
      ${reason ? `<p class="sub">${esc(reason)}</p>` : ''}
      <ul class="perks">
        <li>Hot tub <em>and</em> pool, or as many as you own</li>
        <li>Full test history with trend charts</li>
        <li>Reminders to test, shock and change the water</li>
        <li>Sync across your iPhone and iPad</li>
      </ul>
      <p class="price">$9.99 a year after a 7-day free trial</p>
      <button class="btn" id="pStart" type="button">Start free trial</button>
      <p class="sub" id="pNote" aria-live="polite"></p>
      <button class="btn link" id="pClose" type="button">Not now</button>
    </div>`;
  d.querySelector('#pClose').onclick = () => d.close();
  d.querySelector('#pStart').onclick = () => {
    // App Store purchase goes here (RevenueCat). The web preview can only simulate it.
    d.querySelector('#pNote').innerHTML = 'Purchases open with the App Store release. <button class="btn link" id="pPreview" type="button">Unlock a preview on this device</button>';
    d.querySelector('#pPreview').onclick = () => { state.premiumPreview = true; save(); d.close(); go(tab); };
  };
  d.showModal();
}

function sparkline(points, range, label) {
  if (points.length < 2) return '';
  const w = 300, h = 70, pad = 6;
  const vals = points.map(p => p.v);
  const lo = Math.min(range.min, ...vals), hi = Math.max(range.max, ...vals);
  const x = i => pad + (i * (w - 2 * pad)) / (points.length - 1);
  const y = v => h - pad - ((v - lo) / (hi - lo || 1)) * (h - 2 * pad);
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ');
  const band = `<rect x="0" y="${y(range.max).toFixed(1)}" width="${w}" height="${(y(range.min) - y(range.max)).toFixed(1)}" class="band"/>`;
  const last = points[points.length - 1];
  return `<figure class="spark"><figcaption>${esc(label)} <span>${esc(last.v)}</span></figcaption>
    <svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)} trend">${band}<path d="${path}" class="line"/><circle cx="${x(points.length - 1).toFixed(1)}" cy="${y(last.v).toFixed(1)}" r="3.5" class="end"/></svg></figure>`;
}

// ---------- plan ----------
function renderPlan() {
  const b = active();
  if (!lastPlan) return go('test');
  const { plan, test } = lastPlan;
  const label = { low: 'Low', ok: 'Good', high: 'High' };
  view.innerHTML = `
    <div><h1>Your plan</h1><p class="sub">${esc(b.name)} · ${fmtDate(test.at)}</p></div>
    ${plan.warnings.map(w => `<div class="warn">${esc(w)}</div>`).join('')}
    <div class="chips">${plan.readings.map(r => `
      <div class="chip ${r.status}"><span class="k">${esc(r.label)}</span><span class="v">${esc(r.value)}</span><span class="s">${label[r.status]}</span></div>`).join('')}
    </div>
    <section class="card" aria-label="Steps">
      ${plan.steps.length ? plan.steps.map((s, i) => `
        <div class="step">
          <div class="num">${i + 1}</div>
          <div>
            <h3>${esc(s.title)}${s.half ? '<span class="badge">Add in 2 parts</span>' : ''}</h3>
            ${s.amount ? amountHtml(s) : ''}
            <p>${esc(s.detail)}</p>
            ${s.sideEffect ? `<p class="note">${esc(s.sideEffect)}</p>` : ''}
            ${s.note ? `<p class="note">${esc(s.note)}</p>` : ''}
          </div>
        </div>`).join('') : `<div class="allgood"><div class="big" aria-hidden="true">✓</div><h2>Your water is balanced</h2><p class="sub">Nothing to add. Test again in a few days${b.type === 'spa' ? ', or after heavy use' : ''}.</p></div>`}
    </section>
    ${plan.steps.length ? `<div class="safety"><strong>Before you add anything</strong>Run the pump. Add one chemical at a time, wait at least 30 minutes between them, and never mix chemicals together in a bucket. Wear gloves and eye protection with acid and shock. Retest before swimming${b.type === 'spa' ? ' or soaking' : ''}.</div>` : ''}
    <div class="row"><button class="btn secondary" id="again" type="button">Edit readings</button><button class="btn" id="done" type="button">Done</button></div>
  `;
  view.querySelector('#again').onclick = () => {
    // drop the saved entry so an edit replaces it
    const list = state.tests[b.id] || []; if (list[0] === test) { list.shift(); save(); }
    go('test');
  };
  view.querySelector('#done').onclick = () => { lastPlan = null; go('history'); };
}

function amountHtml(s) {
  const km = C.kitchenMeasure(s.amount, s.productKey);
  return km
    ? `<div class="amount">${esc(km)}<small>${esc(C.formatAmount(s.amount))} · ${esc(s.product)}</small></div>`
    : `<div class="amount">${esc(C.formatAmount(s.amount))}<small>${esc(s.product)}</small></div>`;
}

// ---------- history ----------
function fmtDate(ts) {
  const d = new Date(ts);
  return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }) + ', ' + d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}
function renderHistory() {
  const b = active();
  const all = state.tests[b.id] || [];
  const list = isPremium() ? all : all.slice(0, FREE_HISTORY);
  const names = { fc: 'FC', cc: 'CC', br: 'Br', ph: 'pH', ta: 'TA', ch: 'CH', cya: 'CYA', salt: 'Salt' };
  const t = C.targetsFor(b);
  const san = b.sanitizer === 'bromine' ? 'br' : 'fc';
  const sanRange = san === 'br' ? t.br : C.fcTargets(b, Number(all[0]?.cya) || t.cya.target);
  const series = k => all.slice(0, 20).reverse().filter(x => x[k] !== undefined).map(x => ({ v: x[k] }));
  const charts = all.length >= 2
    ? (isPremium()
      ? `<section class="card charts">${sparkline(series(san), sanRange, san === 'br' ? 'Bromine' : 'Free chlorine')}${sparkline(series('ph'), t.ph, 'pH')}${sparkline(series('ta'), t.ta, 'Alkalinity')}</section>`
      : `<button class="card lock" id="lockCharts" type="button"><strong>See your trends</strong><span class="sub">Charts of chlorine, pH and alkalinity over time come with Premium.</span></button>`)
    : '';
  view.innerHTML = `
    <div><h1>History</h1><p class="sub">${esc(b.name)} · ${all.length} test${all.length === 1 ? '' : 's'}</p></div>
    ${charts}
    <section class="card">
      ${list.length ? `<div class="hist">${list.map((t, i) => `
        <button class="item" data-i="${i}" type="button">
          <span class="when">${fmtDate(t.at)}</span>
          <span class="vals">${Object.keys(names).filter(k => t[k] !== undefined).map(k => `<span><span class="dot ${t.statuses?.[k] || 'ok'}"></span>${names[k]} ${esc(t[k])}</span>`).join('')}</span>
        </button>`).join('')}</div>` : `<p class="empty">No tests yet. Your results are saved here each time you get a plan.</p>`}
    </section>
    ${all.length > list.length ? `<button class="card lock" id="lockHist" type="button"><strong>${all.length - list.length} older tests</strong><span class="sub">Free keeps your last ${FREE_HISTORY}. Premium keeps them all.</span></button>` : ''}
    ${list.length ? '' : '<button class="btn" id="first" type="button">Test my water</button>'}
  `;
  view.querySelectorAll('.lock').forEach(el => el.onclick = () => showPremium());
  view.querySelectorAll('.item').forEach(el => el.onclick = () => {
    const t = list[Number(el.dataset.i)];
    lastPlan = { test: t, plan: C.makePlan(b, t) };
    go('plan');
  });
  const f = view.querySelector('#first'); if (f) f.onclick = () => go('test');
}

// ---------- start ----------
if (!state.activeId && state.bodies[0]) state.activeId = state.bodies[0].id;
go(active() ? 'test' : 'setup');
