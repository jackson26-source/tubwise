import assert from 'node:assert/strict';
import * as S from '../www/shape.js';
const near = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, `${m}: got ${a}, expected ${b}`);
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok', name); };

t('rectangle drawn at any size, scaled by one typed side', () => {
  const pts = [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 2 }, { x: 0, y: 2 }];
  const g = S.solve(pts, [0, 0, 0, 0], [32, null, null, null], null);
  near(g.area, 512, 0.01, 'area'); near(g.perimeter, 96, 0.01, 'perimeter');
});
t('typed sides that agree close with no gap', () => {
  const pts = [{ x: 0, y: 0 }, { x: 30, y: 0 }, { x: 30, y: 18 }, { x: 0, y: 18 }];
  const g = S.solve(pts, [0, 0, 0, 0], [32, 16, 32, 16], 1);
  near(g.area, 512, 0.01, 'area'); near(g.gap, 0, 1e-9, 'gap');
});
t('typed sides that disagree are flagged', () => {
  const pts = [{ x: 0, y: 0 }, { x: 32, y: 0 }, { x: 32, y: 16 }, { x: 0, y: 16 }];
  const g = S.solve(pts, [0, 0, 0, 0], [32, 16, 28, 16], 1);
  near(g.gap, 4, 0.01, 'gap'); assert.ok(g.gapRel > 0.03);
});
t('L-shape area', () => {
  const tpl = S.template('L', false);
  const g = S.solve(tpl.pts, tpl.bulges, tpl.pts.map(() => null), 1);
  near(g.area, 32 * 14 + 16 * 12, 0.01, 'area');
});
t('curved side adds 2/3 of the bulge triangle', () => {
  // square 10x10 whose top side bulges out with control point 5 ft above the chord (bulge 0.5)
  const pts = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }];
  const g = S.solve(pts, [0.5, 0, 0, 0], [null, null, null, null], 1);
  near(g.area, 100 + (2 / 3) * (0.5 * 10 * 5), 0.5, 'area');
});
t('kidney template is a sensible size', () => {
  const tpl = S.template('kidney', false);
  const g = S.solve(tpl.pts, tpl.bulges, tpl.pts.map(() => null), 1);
  assert.ok(g.area > 250 && g.area < 480, `kidney area ${g.area}`);
  console.log('   kidney 32x18 area', Math.round(g.area), 'sq ft');
});
t('gallons', () => near(S.gallons(512, 4.75), 18193, 2, 'gal'));
console.log(`\n${n} shape tests passed`);
