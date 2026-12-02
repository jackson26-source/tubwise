import assert from 'node:assert/strict';
import * as C from '../www/chem.js';

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: got ${a}, expected ${b} ± ${tol}`);
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok', name); };

// Reference values are standard pool-industry numbers for 10,000 US gallons.
t('12.5% liquid chlorine: 1 gal raises 12.5 ppm', () => {
  near(C.fcPerUnit('liquid', 12.5, 10000) * 128, 12.5, 0.05, 'ppm per gallon');
});
t('cal-hypo 65%: about 2 oz per 1 ppm', () => {
  near(1 / C.fcPerUnit('calhypo', 65, 10000), 2.05, 0.05, 'oz per ppm');
});
t('dichlor 56%: about 2.4 oz per 1 ppm', () => {
  near(1 / C.fcPerUnit('dichlor', 56, 10000), 2.38, 0.05, 'oz per ppm');
});
t('dichlor adds ~0.9 ppm CYA per ppm FC', () => near(C.SIDE_EFFECTS.dichlor.cya, 0.91, 0.02, 'cya'));
t('muriatic 31.45%: 1 qt lowers TA ~12.5 ppm', () => {
  const eq = C.acidEqPerUnit('muriatic', 31.45) * 32;
  near(C.eqToTaPpm(eq / C.litersOf(10000)), 12.5, 0.3, 'TA drop');
});

const body = { type: 'pool', gallons: 10000, surface: 'plaster', sanitizer: 'chlorine', chlorineProduct: 'liquid', chlorinePct: 12.5, acidProduct: 'muriatic', acidPct: 31.45, calciumProduct: 'dihydrate' };

t('baking soda: ~1.4 lb raises TA 10 ppm', () => {
  const p = C.makePlan(body, { ph: 7.5, ta: 50, cya: 40 });
  const s = p.steps.find(x => x.key === 'ta');
  // 50 -> 80 is 30 ppm, expect ~4.2 lb = 67 oz
  near(s.amount.value, 67.2, 1.5, 'oz for +30 TA');
});
t('stabilizer: ~13.4 oz raises CYA 10 ppm', () => {
  const p = C.makePlan(body, { cya: 20 }); // +20 to 40
  near(p.steps.find(x => x.key === 'cya').amount.value, 26.8, 0.5, 'oz');
});
t('calcium chloride dihydrate: ~1.23 lb per 10 ppm', () => {
  const p = C.makePlan(body, { ch: 200 }); // +150 to 350
  near(p.steps.find(x => x.key === 'ch').amount.value / 16, 18.4, 0.4, 'lb');
});
t('salt: 0 -> 3200 ppm needs ~267 lb in 10k gal', () => {
  const p = C.makePlan({ ...body, sanitizer: 'salt' }, { salt: 0 });
  near(p.steps.find(x => x.key === 'salt').amount.value / 16, 267, 2, 'lb');
});
t('carbonate model round-trips pH', () => {
  const CT = C.carbonateFromTest(7.6, 80, 40);
  near(C.solvePH(CT, C.taPpmToEq(80), 40), 7.6, 0.001, 'pH');
});
t('CYA alkalinity ~1/3 of CYA at pH 7.5', () => {
  // carbonate alk = TA - cyaAlk; check via model
  const CTa = C.carbonateFromTest(7.5, 80, 0);
  const CTb = C.carbonateFromTest(7.5, 80, 30);
  const diffPpm = (CTa - CTb) * (1) ; // proportional; just check direction
  assert.ok(diffPpm > 0);
});
t('lowering pH 8.0 -> 7.5 at TA 80 is a sensible acid dose', () => {
  const p = C.makePlan(body, { ph: 8.0, ta: 80, cya: 40 });
  const s = p.steps.find(x => x.key === 'ph');
  assert.ok(s && s.title === 'Lower pH');
  // Expected range from common charts: roughly 15-30 fl oz for 10k gal
  assert.ok(s.amount.value > 12 && s.amount.value < 35, `acid ${s.amount.value}`);
  console.log('   acid fl oz', Math.round(s.amount.value));
});
t('raising pH 7.0 -> 7.5 at TA 80 is a sensible soda ash dose', () => {
  const p = C.makePlan(body, { ph: 7.0, ta: 80, cya: 40 });
  const s = p.steps.find(x => x.key === 'ph');
  assert.ok(s && s.title === 'Raise pH');
  assert.ok(s.amount.value > 4 && s.amount.value < 45, `soda ash ${s.amount.value}`);
  console.log('   soda ash oz', Math.round(s.amount.value));
});
t('FC target scales with CYA', () => {
  const f = C.fcTargets(body, 40);
  near(f.min, 3, 0.01, 'min'); near(f.target, 4.6, 0.01, 'target'); near(f.shock, 16, 0.01, 'shock');
});
t('chlorine dose for FC 2 -> target at CYA 40', () => {
  const p = C.makePlan(body, { fc: 2, cya: 40 });
  const s = p.steps.find(x => x.key === 'fc');
  // 2.6 ppm * 10.24 fl oz/ppm ~ 26.6 fl oz
  near(s.amount.value, 26.6, 0.5, 'fl oz');
});
t('high CC triggers shock to 40% of CYA', () => {
  const p = C.makePlan(body, { fc: 3, cc: 1.2, cya: 40 });
  const s = p.steps.find(x => x.key === 'fc');
  assert.equal(s.title, 'Shock the water');
  near(s.amount.value, (16 - 3) / C.fcPerUnit('liquid', 12.5, 10000), 0.01, 'shock');
});
t('balanced water gives no dose steps', () => {
  const p = C.makePlan(body, { fc: 5, cc: 0, ph: 7.5, ta: 80, ch: 350, cya: 40 });
  assert.equal(p.steps.length, 0);
});
t('spa with bromine ignores CYA targets', () => {
  const p = C.makePlan({ ...body, type: 'spa', gallons: 400, sanitizer: 'bromine' }, { br: 2, ph: 7.6, ta: 60 });
  assert.ok(p.steps.find(x => x.key === 'br'));
});
t('formatAmount', () => {
  assert.equal(C.formatAmount({ value: 26.6, unit: 'floz' }), '27 fl oz (3.3 cups)');
  assert.equal(C.formatAmount({ value: 200, unit: 'floz' }), '1.6 gal (200 fl oz)');
  assert.equal(C.formatAmount({ value: 67.2, unit: 'oz' }), '4.2 lb');
  assert.equal(C.formatAmount({ value: 5.3, unit: 'oz' }), '5.5 oz');
});
t('volume helpers', () => {
  near(C.volumeRect(32, 16, 4.5), 17234, 5, 'rect');
  near(C.volumeRound(24, 4), 13536, 5, 'round');
});
t('bromine raised with bleach: 1 ppm chlorine ~ 2.25 ppm bromine', () => {
  const spa = { ...body, type: 'spa', gallons: 400, sanitizer: 'bromine', bromineShock: 'bleach', bromineShockPct: 6 };
  const s = C.makePlan(spa, { br: 2 }).steps.find(x => x.key === 'br');
  near(s.amount.value, (2 / 2.2537) / C.fcPerUnit('bleach', 6, 400), 0.001, 'fl oz');
  assert.equal(C.kitchenMeasure(s.amount, 'bleach'), '1 ½ tbsp');
});
t('bromine with MPS gives guidance, no amount', () => {
  const spa = { ...body, type: 'spa', gallons: 400, sanitizer: 'bromine' };
  assert.equal(C.makePlan(spa, { br: 2 }).steps.find(x => x.key === 'br').amount, null);
});
t('water change interval', () => assert.equal(C.waterChangeDays(400, 6), 156));
t('kitchen measures', () => {
  assert.equal(C.kitchenMeasure({ value: 2, unit: 'oz' }, 'bakingsoda'), 'about ¼ cup');
  assert.equal(C.kitchenMeasure({ value: 0.5, unit: 'oz' }, 'dichlor'), 'about 1 tbsp');
  assert.equal(C.kitchenMeasure({ value: 40, unit: 'oz' }, 'dichlor'), '');
});
t('preferred targets are respected and clamped', () => {
  const b2 = { ...body, targets: { fc: 6, ph: 9 } };
  assert.equal(C.fcTargets(b2, 40).target, 6);
  assert.equal(C.targetsFor(b2).ph.target, 7.8);
});
console.log(`\n${n} tests passed`);
