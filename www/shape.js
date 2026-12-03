// Draw-and-measure volume tool.
// The drawing gives the shape (directions of each side and any curves).
// The lengths the owner types give the size. If typed lengths don't close
// the outline, the gap is spread around the sides in proportion to their
// length (the surveyor's compass rule) and the owner is warned.

const GAL_PER_CUFT = 7.48052;
const SAMPLES = 24;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const letter = (i) => String.fromCharCode(65 + (i % 26));

// ---------- geometry ----------
const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y });
const add = (a, b) => ({ x: a.x + b.x, y: a.y + b.y });
const mul = (a, k) => ({ x: a.x * k, y: a.y * k });
const len = (a) => Math.hypot(a.x, a.y);
function signedArea(poly) {
  let s = 0;
  for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; s += a.x * b.y - b.x * a.y; }
  return s / 2;
}
function outward(a, b, orient) {
  const d = sub(b, a), l = len(d) || 1;
  return orient >= 0 ? { x: d.y / l, y: -d.x / l } : { x: -d.y / l, y: d.x / l };
}
function control(a, b, bulge, orient) {
  const mid = mul(add(a, b), 0.5);
  return add(mid, mul(outward(a, b, orient), bulge * len(sub(b, a))));
}
function quad(a, c, b, t) {
  const u = 1 - t;
  return { x: u * u * a.x + 2 * u * t * c.x + t * t * b.x, y: u * u * a.y + 2 * u * t * c.y + t * t * b.y };
}
function edgeSamples(a, b, bulge, orient) {
  if (!bulge) return [a, b];
  const c = control(a, b, bulge, orient);
  const out = [];
  for (let k = 0; k <= SAMPLES; k++) out.push(quad(a, c, b, k / SAMPLES));
  return out;
}
function edgeLength(a, b, bulge, orient) {
  const s = edgeSamples(a, b, bulge, orient);
  let L = 0; for (let k = 1; k < s.length; k++) L += len(sub(s[k], s[k - 1]));
  return L;
}
function outline(pts, bulges) {
  const orient = signedArea(pts);
  const out = [];
  pts.forEach((a, i) => { const s = edgeSamples(a, pts[(i + 1) % pts.length], bulges[i], orient); out.push(...s.slice(0, -1)); });
  return out;
}
const median = (arr) => { const s = [...arr].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

// Turns the drawing + typed lengths into real-world geometry (feet).
export function solve(pts, bulges, lens, defaultScale) {
  const n = pts.length;
  const orient = signedArea(pts);
  const edges = pts.map((a, i) => {
    const b = pts[(i + 1) % n];
    const v = sub(b, a), chord = len(v) || 1e-9;
    const curve = edgeLength(a, b, bulges[i], orient);
    return { v, chord, curve, ratio: chord / curve, typed: Number(lens[i]) > 0 ? Number(lens[i]) : null };
  });
  const ratios = edges.filter(e => e.typed).map(e => e.typed / e.curve);
  const s = ratios.length ? median(ratios) : defaultScale;
  if (!(s > 0)) return null;
  let vecs = edges.map(e => mul(e.v, ((e.typed ?? e.curve * s) * e.ratio) / e.chord));
  const gap = vecs.reduce((acc, v) => add(acc, v), { x: 0, y: 0 });
  const totalChord = vecs.reduce((acc, v) => acc + len(v), 0) || 1;
  vecs = vecs.map(v => sub(v, mul(gap, len(v) / totalChord)));
  const real = [{ x: 0, y: 0 }];
  for (let i = 0; i < n - 1; i++) real.push(add(real[i], vecs[i]));
  const rOrient = signedArea(real);
  const sides = real.map((a, i) => edgeLength(a, real[(i + 1) % n], bulges[i], rOrient));
  const perimeter = sides.reduce((x, y) => x + y, 0);
  const area = Math.abs(signedArea(outline(real, bulges)));
  return { area, perimeter, sides, gap: len(gap), gapRel: len(gap) / perimeter, scaled: ratios.length > 0 };
}

export function gallons(areaSqFt, avgDepthFt) { return areaSqFt * avgDepthFt * GAL_PER_CUFT; }

// ---------- templates ----------
function kidney(w, h) {
  // A bean: the top edge dips in, the bottom bulges out. 8 corners with fitted curves.
  const P = (t) => ({ x: (w / 2) * Math.cos(t) + w / 2, y: (h / 2) * 0.72 * Math.sin(t) - (h * 0.2) * Math.cos(2 * t) + h / 2 });
  const N = 8, ts = Array.from({ length: N }, (_, k) => -Math.PI / 2 + (k * 2 * Math.PI) / N);
  const pts = ts.map(P);
  const orient = signedArea(pts);
  const bulges = pts.map((a, i) => {
    const b = pts[(i + 1) % N];
    const tm = ts[i] + Math.PI / N;
    const m = P(tm);
    const c = sub(mul(m, 2), mul(add(a, b), 0.5));
    const mid = mul(add(a, b), 0.5);
    const o = outward(a, b, orient);
    return Math.round((((c.x - mid.x) * o.x + (c.y - mid.y) * o.y) / len(sub(b, a))) * 1000) / 1000;
  });
  return { pts, bulges };
}
export function template(name, spa) {
  const k = spa ? 0.25 : 1;
  const sc = (arr) => arr.map(([x, y]) => ({ x: x * k, y: y * k }));
  if (name === 'L') return { pts: sc([[0, 0], [32, 0], [32, 14], [16, 14], [16, 26], [0, 26]]), bulges: [0, 0, 0, 0, 0, 0] };
  if (name === 'kidney') { const t = kidney(32 * k, 18 * k); return t; }
  if (name === 'freeform') return { pts: sc([[0, 4], [14, 0], [30, 3], [34, 14], [22, 20], [6, 18]]), bulges: [0.12, 0.1, 0.15, 0.12, -0.1, 0.14] };
  return { pts: sc([[0, 0], [32, 0], [32, 16], [0, 16]]), bulges: [0, 0, 0, 0] };
}

// ---------- UI ----------
export function createShapeTool(root, opts = {}) {
  const spa = opts.type === 'spa';
  const mode = opts.mode === 'photo' ? 'photo' : 'draw';
  let tpl = opts.template || (spa ? 'rect' : 'kidney');
  let { pts, bulges } = template(tpl, spa);
  let lens = pts.map(() => null);
  let photo = null;
  let sel = null; // {type:'edge'|'pt', i}
  let view = null; // {x,y,w,h}
  let depth = spa ? { s: 3, d: 3 } : { s: 3.5, d: 6 };
  let drag = null;

  root.classList.add('shape-tool');
  root.innerHTML = `
    ${mode === 'photo' ? `<div class="st-photo-pick" data-pick>
        <label class="btn tinted st-file"><input type="file" accept="image/*" hidden>Choose a photo</label>
        <p class="foot">A screenshot of the satellite view in Apple Maps works well. Zoom in so the ${spa ? 'tub' : 'pool'} fills most of the screen.</p>
      </div>` : `<div class="seg st-tpl" role="group" aria-label="Starting shape">
        ${[['rect', 'Rectangle'], ['L', 'L-shape'], ['kidney', 'Kidney'], ['freeform', 'Freeform']].map(([v, l]) => `<button type="button" data-tpl="${v}" aria-pressed="${v === tpl}">${l}</button>`).join('')}
      </div>`}
    <div class="st-canvas" ${mode === 'photo' ? 'hidden' : ''}><svg class="st-svg" role="img" aria-label="Your ${spa ? 'hot tub' : 'pool'} outline"></svg></div>
    <div class="st-panel" aria-live="polite"></div>
    <section class="st-sides-wrap" ${mode === 'photo' ? 'hidden' : ''}><p class="st-cap">Side lengths${mode === 'photo' ? ' <span>(one is enough)</span>' : ''}</p><div class="group st-sides"></div></section>
    <div class="group st-depth">
      ${spa ? `<div class="row"><label for="st-d1">Water depth</label><span class="rv"><input id="st-d1" type="number" inputmode="decimal" data-depth="s" value="${depth.s}"><span class="suffix">ft</span></span></div>`
            : `<div class="row"><label for="st-d1">Shallow end depth</label><span class="rv"><input id="st-d1" type="number" inputmode="decimal" data-depth="s" value="${depth.s}"><span class="suffix">ft</span></span></div>
               <div class="row"><label for="st-d2">Deep end depth</label><span class="rv"><input id="st-d2" type="number" inputmode="decimal" data-depth="d" value="${depth.d}"><span class="suffix">ft</span></span></div>`}
    </div>
    <div class="st-result" aria-live="polite"></div>
  `;
  const svg = root.querySelector('.st-svg');
  const panel = root.querySelector('.st-panel');
  const result = root.querySelector('.st-result');
  const sidesEl = root.querySelector('.st-sides');

  // template buttons
  root.querySelectorAll('[data-tpl]').forEach(b => b.addEventListener('click', () => {
    tpl = b.dataset.tpl; ({ pts, bulges } = template(tpl, spa)); lens = pts.map(() => null); sel = null;
    root.querySelectorAll('[data-tpl]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    fit(); render();
  }));
  // photo
  const file = root.querySelector('input[type=file]');
  if (file) file.addEventListener('change', () => {
    const f = file.files && file.files[0]; if (!f) return;
    const r = new FileReader();
    r.onload = () => {
      const img = new Image();
      img.onload = () => {
        photo = { src: r.result, w: img.naturalWidth, h: img.naturalHeight };
        const t = template('rect', false);
        const bw = photo.w * 0.5, bh = photo.h * 0.3;
        pts = t.pts.map(p => ({ x: photo.w * 0.25 + (p.x / 32) * bw, y: photo.h * 0.35 + (p.y / 16) * bh }));
        bulges = t.bulges.slice(); lens = pts.map(() => null); sel = null;
        root.querySelector('.st-canvas').hidden = false;
        root.querySelector('.st-sides-wrap').hidden = false;
        root.querySelector('[data-pick] .btn').lastChild.textContent = 'Choose a different photo';
        fit(); render();
      };
      img.src = r.result;
    };
    r.readAsDataURL(f);
  });
  root.querySelectorAll('[data-depth]').forEach(i => i.addEventListener('input', () => { depth[i.dataset.depth] = Number(i.value); renderResult(); }));

  function fit() {
    if (mode === 'photo' && photo) { view = { x: 0, y: 0, w: photo.w, h: photo.h }; return; }
    const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
    let minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
    const w = Math.max(maxX - minX, 1), h = Math.max(maxY - minY, 1);
    const pad = Math.max(w, h) * 0.28;
    view = { x: minX - pad, y: minY - pad, w: w + 2 * pad, h: h + 2 * pad };
    // keep a pleasant aspect for the canvas (about 4:3)
    const want = 4 / 3;
    if (view.w / view.h < want) { const nw = view.h * want; view.x -= (nw - view.w) / 2; view.w = nw; }
    else { const nh = view.w / want; view.y -= (nh - view.h) / 2; view.h = nh; }
  }

  function niceStep(span) {
    const raw = span / 12, p = 10 ** Math.floor(Math.log10(raw)), f = raw / p;
    return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * p;
  }

  function current() {
    return solve(pts, bulges, lens, mode === 'draw' ? 1 : null);
  }

  function render() {
    if (!view) fit();
    const g = current();
    const u = view.w / 100; // one "unit" ~ 1% of the view width
    const orient = signedArea(pts);
    const n = pts.length;
    svg.setAttribute('viewBox', `${view.x} ${view.y} ${view.w} ${view.h}`);
    if (mode === 'photo') svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    let grid = '';
    if (mode === 'draw') {
      const st = niceStep(Math.max(view.w, view.h));
      for (let x = Math.ceil(view.x / st) * st; x < view.x + view.w; x += st) grid += `<line x1="${x}" y1="${view.y}" x2="${x}" y2="${view.y + view.h}"/>`;
      for (let y = Math.ceil(view.y / st) * st; y < view.y + view.h; y += st) grid += `<line x1="${view.x}" y1="${y}" x2="${view.x + view.w}" y2="${y}"/>`;
    }
    let d = `M${pts[0].x},${pts[0].y}`;
    pts.forEach((a, i) => {
      const b = pts[(i + 1) % n];
      d += bulges[i] ? ` Q${control(a, b, bulges[i], orient).x},${control(a, b, bulges[i], orient).y} ${b.x},${b.y}` : ` L${b.x},${b.y}`;
    });
    d += 'Z';
    const edgesSvg = pts.map((a, i) => {
      const b = pts[(i + 1) % n];
      const s = edgeSamples(a, b, bulges[i], orient);
      const pd = 'M' + s.map(p => `${p.x},${p.y}`).join(' L');
      const mid = bulges[i] ? quad(a, control(a, b, bulges[i], orient), b, 0.5) : mul(add(a, b), 0.5);
      const o = outward(a, b, orient);
      const lp = add(mid, mul(o, u * 5.5));
      const known = lens[i] ? `${fmt(lens[i])}′` : g ? `${fmt(g.sides[i])}′` : '';
      const isSel = sel && sel.type === 'edge' && sel.i === i;
      const label = known ? `${letter(i)} ${known}` : letter(i);
      const wbox = label.length * u * 2.3 + u * 3;
      return `<g class="st-edge${isSel ? ' sel' : ''}${lens[i] ? ' known' : ''}" data-edge="${i}">
        <path class="hit" d="${pd}" stroke-width="${u * 6}"/>
        ${isSel ? `<path class="selline" d="${pd}" stroke-width="${u * 1.1}"/>` : ''}
        <g class="lab" transform="translate(${lp.x},${lp.y})"><rect x="${-wbox / 2}" y="${-u * 3}" width="${wbox}" height="${u * 6}" rx="${u * 3}"/>
        <text y="${u * 1.25}" font-size="${u * 3.6}" text-anchor="middle">${esc(label)}</text></g></g>`;
    }).join('');
    const ptsSvg = pts.map((p, i) => `<g class="st-pt${sel && sel.type === 'pt' && sel.i === i ? ' sel' : ''}" data-pt="${i}">
      <circle class="hit" cx="${p.x}" cy="${p.y}" r="${u * 5.5}"/><circle class="dot" cx="${p.x}" cy="${p.y}" r="${u * 2}" stroke-width="${u * 0.8}"/></g>`).join('');
    svg.innerHTML = `
      ${photo ? `<image href="${photo.src}" x="0" y="0" width="${photo.w}" height="${photo.h}" preserveAspectRatio="none"/>` : ''}
      ${grid ? `<g class="st-grid" stroke-width="${u * 0.18}">${grid}</g>` : ''}
      <path class="st-shape" d="${d}" stroke-width="${u * 0.7}"/>
      ${edgesSvg}${ptsSvg}`;
    renderPanel(g);
    renderSides(g);
    renderResult(g);
  }

  function renderSides(g) {
    const n = pts.length;
    const focused = sidesEl.contains(document.activeElement) ? document.activeElement : null;
    if (focused && sidesEl.children.length === n) {
      sidesEl.querySelectorAll('input').forEach((inp, i) => { if (inp !== focused) { inp.value = lens[i] ?? ''; } inp.placeholder = g ? fmt(g.sides[i]) : 'measure'; });
      sidesEl.querySelectorAll('.row').forEach((r, i) => r.classList.toggle('on', !!(sel && sel.type === 'edge' && sel.i === i)));
      return;
    }
    sidesEl.innerHTML = pts.map((_, i) => `<div class="row${sel && sel.type === 'edge' && sel.i === i ? ' on' : ''}"><label for="st-side-${i}"><span class="st-letter">${letter(i)}</span>Side ${letter(i)}${bulges[i] ? ' <small>curved</small>' : ''}</label>
      <span class="rv"><input id="st-side-${i}" data-side="${i}" type="number" inputmode="decimal" value="${lens[i] ?? ''}" placeholder="${g ? fmt(g.sides[i]) : 'measure'}"><span class="suffix">ft</span></span></div>`).join('');
    sidesEl.querySelectorAll('input').forEach(inp => {
      const i = Number(inp.dataset.side);
      inp.addEventListener('focus', () => { if (!(sel && sel.type === 'edge' && sel.i === i)) { sel = { type: 'edge', i }; render(); } });
      inp.addEventListener('input', () => { lens[i] = Number(inp.value) > 0 ? Number(inp.value) : null; render(); });
    });
  }

  function fmt(v) { return v >= 100 ? Math.round(v).toString() : (Math.round(v * 10) / 10).toString(); }

  function renderPanel() {
    if (!sel) {
      panel.innerHTML = `<p class="foot st-hint">${mode === 'photo'
        ? (photo ? 'Drag the corners onto the edge of the water. Tap a side you know the length of and enter it. One side is enough.' : '')
        : 'Drag the corners to match your shape. Tap a side to enter its real length, curve it, or add a corner.'}</p>`;
      return;
    }
    if (sel.type === 'edge') {
      const i = sel.i;
      const b = bulges[i];
      const curve = b > 0.02 ? 'out' : b < -0.02 ? 'in' : 'straight';
      panel.innerHTML = `<div class="group st-edit">
        <div class="row stack"><span class="rl">Side ${letter(i)} shape</span>
          <div class="seg" role="group">${[['straight', 'Straight'], ['out', 'Curves out'], ['in', 'Curves in']].map(([v, l]) => `<button type="button" data-curve="${v}" aria-pressed="${v === curve}">${l}</button>`).join('')}</div>
          ${curve !== 'straight' ? `<input class="st-range" type="range" min="0.02" max="0.45" step="0.01" value="${Math.abs(b)}" aria-label="How much it curves">` : ''}
        </div>
        <div class="row st-actions"><button type="button" class="link" data-split>Add a corner here</button><button type="button" class="link" data-done>Done</button></div>
      </div>`;
      panel.querySelectorAll('[data-curve]').forEach(btn => btn.addEventListener('click', () => {
        const v = btn.dataset.curve;
        bulges[i] = v === 'straight' ? 0 : (v === 'out' ? 1 : -1) * (Math.abs(bulges[i]) > 0.02 ? Math.abs(bulges[i]) : 0.18);
        render();
      }));
      const rg = panel.querySelector('.st-range');
      if (rg) rg.addEventListener('input', () => { bulges[i] = Math.sign(bulges[i] || 1) * Number(rg.value); render(); });
      panel.querySelector('[data-split]').onclick = () => {
        const a = pts[i], bb = pts[(i + 1) % pts.length];
        const o = signedArea(pts);
        const m = bulges[i] ? quad(a, control(a, bb, bulges[i], o), bb, 0.5) : mul(add(a, bb), 0.5);
        const half = bulges[i] / 2;
        pts.splice(i + 1, 0, m); bulges.splice(i, 1, half, half); lens.splice(i, 1, null, null);
        sel = { type: 'pt', i: i + 1 }; render();
      };
      panel.querySelector('[data-done]').onclick = () => { sel = null; render(); };
    } else {
      const i = sel.i;
      panel.innerHTML = `<div class="group st-edit"><div class="row"><span class="rl">Corner ${i + 1}</span>
        ${pts.length > 3 ? '<button type="button" class="link st-danger" data-remove>Remove corner</button>' : ''}<button type="button" class="link" data-done>Done</button></div></div>`;
      const rm = panel.querySelector('[data-remove]');
      if (rm) rm.onclick = () => {
        // Removing corner i merges the side before it and the side after it.
        const n0 = pts.length;
        pts.splice(i, 1);
        if (i === 0) { bulges = [...bulges.slice(1, n0 - 1), 0]; lens = [...lens.slice(1, n0 - 1), null]; }
        else { bulges.splice(i - 1, 2, 0); lens.splice(i - 1, 2, null); }
        sel = null; fit(); render();
      };
      panel.querySelector('[data-done]').onclick = () => { sel = null; render(); };
    }
  }

  function renderResult(g = current()) {
    const avg = spa ? depth.s : (depth.s && depth.d ? (depth.s + depth.d) / 2 : depth.s || depth.d);
    if (!g) {
      result.innerHTML = mode === 'photo' && !photo ? '' : `<p class="st-need">Enter the real length of any side below to get gallons.</p>`;
      opts.onChange?.(null);
      return;
    }
    const gal = avg > 0 ? gallons(g.area, avg) : 0;
    const round = gal > 0 ? Math.round(gal / (gal < 2000 ? 10 : 50)) * (gal < 2000 ? 10 : 50) : 0;
    const warn = g.scaled && g.gapRel > 0.03
      ? `<p class="st-warn">Your sides don't quite add up. The outline is off by about ${fmt(g.gap)} ft. Check your measurements, or make sure the drawing's angles match.</p>` : '';
    const guess = !g.scaled && mode === 'draw'
      ? `<p class="st-need">These numbers come from the drawing. Enter real lengths for the best answer.</p>` : '';
    result.innerHTML = `${warn}${guess}
      <div class="st-out"><b>${round ? round.toLocaleString() : '–'}</b><span>US gallons</span></div>
      <p class="st-meta">${fmt(g.area)} sq ft surface · ${fmt(g.perimeter)} ft around${avg ? ` · ${fmt(avg)} ft average depth` : ''}</p>`;
    opts.onChange?.(round || null);
  }

  // ---------- pointer handling ----------
  function toSvg(e) {
    const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY;
    return p.matrixTransform(svg.getScreenCTM().inverse());
  }
  svg.addEventListener('pointerdown', (e) => {
    const pt = e.target.closest('[data-pt]');
    const ed = e.target.closest('[data-edge]');
    if (pt) {
      const i = Number(pt.dataset.pt);
      drag = { i, sx: e.clientX, sy: e.clientY, moved: false };
      svg.setPointerCapture(e.pointerId);
      e.preventDefault();
    } else if (ed) {
      sel = { type: 'edge', i: Number(ed.dataset.edge) }; render();
      setTimeout(() => root.querySelector(`#st-side-${sel.i}`)?.focus({ preventScroll: true }), 50);
    } else if (sel) { sel = null; render(); }
  });
  svg.addEventListener('pointermove', (e) => {
    if (!drag) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 4) return;
    drag.moved = true;
    const p = toSvg(e);
    const n = pts.length, prev = pts[(drag.i - 1 + n) % n], next = pts[(drag.i + 1) % n];
    const tol = view.w * 0.025;
    let x = p.x, y = p.y;
    for (const nb of [prev, next]) { if (Math.abs(x - nb.x) < tol) x = nb.x; if (Math.abs(y - nb.y) < tol) y = nb.y; }
    if (photo) { x = Math.max(0, Math.min(photo.w, x)); y = Math.max(0, Math.min(photo.h, y)); }
    pts[drag.i] = { x, y };
    render();
  });
  const end = (e) => {
    if (!drag) return;
    if (!drag.moved) sel = { type: 'pt', i: drag.i };
    drag = null;
    try { svg.releasePointerCapture(e.pointerId); } catch (_) { /* already released */ }
    render();
  };
  svg.addEventListener('pointerup', end);
  svg.addEventListener('pointercancel', end);

  if (mode === 'draw') { fit(); render(); } else renderResult(null);
  return { destroy() { root.innerHTML = ''; } };
}
