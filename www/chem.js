// Pool & spa water chemistry engine.
// Pure functions, no DOM. All doses are for the full body of water.
// Chemistry notes:
//  - Chlorine products use "available chlorine" percent. Liquid chlorine/bleach is
//    trade percent (grams available Cl2 per 100 mL).
//  - pH and alkalinity use a carbonate model at 25 °C with cyanurate alkalinity
//    correction. Real water drifts (CO2 outgassing, borates, temperature), so the app
//    always tells people to add part of a pH or TA dose and retest.

export const L_PER_GAL = 3.785411784;
export const G_PER_OZ = 28.349523125;
export const ML_PER_FLOZ = 29.5735295625;
export const G_PER_LB = 453.59237;

const K1 = 10 ** -6.35;   // H2CO3* <-> HCO3-
const K2 = 10 ** -10.33;  // HCO3- <-> CO3--
const KW = 1e-14;
const CYA_PKA = 6.88;
const CYA_MW = 129.07;
const CL2_MW = 70.906;
const CACO3_MW = 100.0869;

export const PRODUCTS = {
  chlorine: {
    liquid: { label: 'Liquid chlorine', unit: 'floz', defaultPct: 10, note: 'Pool liquid chlorine (sodium hypochlorite). Check the % on the jug.' },
    bleach: { label: 'Unscented bleach', unit: 'floz', defaultPct: 6, note: 'Plain unscented bleach only. No splash-less or scented types.' },
    calhypo: { label: 'Cal-hypo shock', unit: 'oz', defaultPct: 65, note: 'Adds calcium. Pre-dissolve in a bucket of water.' },
    dichlor: { label: 'Dichlor granules', unit: 'oz', defaultPct: 56, note: 'Adds stabilizer (CYA). Common for hot tubs.' },
    trichlor: { label: 'Trichlor tabs', unit: 'oz', defaultPct: 90, note: 'Adds stabilizer (CYA) and lowers pH. Use in a floater or feeder only.' },
  },
  acid: {
    muriatic: { label: 'Muriatic acid', unit: 'floz', defaultPct: 31.45, note: 'Add slowly to the deep end with the pump running. Never add water to acid.' },
    dryacid: { label: 'Dry acid (pH down)', unit: 'oz', defaultPct: 93.2, note: 'Sodium bisulfate. Pre-dissolve if the label says to.' },
  },
  calcium: {
    dihydrate: { label: 'Calcium chloride (flake)', unit: 'oz', note: 'Dihydrate flake, often sold as "calcium increaser". Pre-dissolve; the bucket gets hot.' },
    anhydrous: { label: 'Calcium chloride (anhydrous)', unit: 'oz', note: 'Anhydrous pellets. Pre-dissolve; the bucket gets very hot.' },
  },
};

// ---------- targets ----------

export function targetsFor(body) {
  const spa = body.type === 'spa';
  const san = body.sanitizer; // 'chlorine' | 'salt' | 'bromine'
  const t = {};
  t.ph = spa ? { min: 7.2, max: 7.8, target: 7.6 } : { min: 7.2, max: 7.8, target: 7.5 };
  if (spa) t.ta = { min: 50, max: 80, target: 60 };
  else if (san === 'salt') t.ta = { min: 60, max: 90, target: 70 };
  else t.ta = { min: 60, max: 120, target: 80 };

  if (spa) t.ch = { min: 150, max: 250, target: 180 };
  else if (body.surface === 'vinyl') t.ch = { min: 150, max: 400, target: 200 };
  else if (body.surface === 'fiberglass') t.ch = { min: 220, max: 400, target: 300 };
  else t.ch = { min: 250, max: 450, target: 350 };

  if (san === 'bromine') t.cya = { min: 0, max: 0, target: 0 };
  else if (spa) t.cya = { min: 20, max: 40, target: 30 };
  else if (san === 'salt') t.cya = { min: 60, max: 80, target: 70 };
  else t.cya = { min: 30, max: 50, target: 40 };

  if (san === 'salt') t.salt = { min: Number(body.saltMin) || 2700, max: Number(body.saltMax) || 3400, target: Number(body.saltTarget) || 3200 };
  if (san === 'bromine') t.br = { min: 3, max: 5, target: 4 };

  // The owner's own preferred targets win, clamped inside the safe range.
  const o = body.targets || {};
  for (const k of ['ph', 'ta', 'ch', 'cya', 'br']) {
    const v = Number(o[k]);
    if (t[k] && o[k] !== '' && o[k] !== undefined && Number.isFinite(v)) t[k].target = Math.min(t[k].max, Math.max(t[k].min, v));
  }
  return t;
}

// Free chlorine range scales with stabilizer (CYA): more CYA needs more chlorine.
export function fcTargets(body, cya) {
  const c = Math.max(0, Number(cya) || 0);
  const spa = body.type === 'spa';
  let min, target;
  if (body.sanitizer === 'salt') { min = Math.max(1, 0.05 * c); target = Math.max(2, 0.07 * c); }
  else if (spa) { min = Math.max(2, 0.075 * c); target = Math.max(4, 0.115 * c); }
  else { min = Math.max(1, 0.075 * c); target = Math.max(2, 0.115 * c); }
  const shock = Math.max(10, 0.4 * c);
  const max = Math.max(target + 2, 0.4 * c);
  const pref = Number(body.targets?.fc);
  if (body.targets?.fc !== '' && body.targets?.fc !== undefined && Number.isFinite(pref)) target = Math.min(max, Math.max(min, pref));
  return { min: round1(min), target: round1(target), max: round1(max), shock: round1(shock) };
}

// ---------- hot tub helpers ----------

// Standard water replacement interval: days = gallons / (3 x bathers per day).
export function waterChangeDays(gallons, soaksPerWeek) {
  const perDay = Math.max(0.1, Number(soaksPerWeek) || 0) / 7;
  return Math.round(Number(gallons) / (3 * perDay));
}

// Approximate grams per level teaspoon for dry products (bulk density). Spoon
// measures are rough; the app shows weight too and suggests a kitchen scale.
const G_PER_TSP = {
  bakingsoda: 4.6, sodaash: 4.5, dryacid: 5.9, dichlor: 4.4, calhypo: 3.9,
  dihydrate: 4.2, anhydrous: 4.9, cya: 4.4, salt: 6.0,
};

// Kitchen measure for small doses, e.g. "about 2 tbsp". Returns '' when the dose is large.
export function kitchenMeasure(amount, productKey) {
  if (!amount) return '';
  let tsp;
  if (amount.unit === 'floz') {
    if (amount.value > 16) return '';
    tsp = amount.value * 6;
  } else {
    if (amount.value > 8 || !G_PER_TSP[productKey]) return '';
    tsp = (amount.value * G_PER_OZ) / G_PER_TSP[productKey];
  }
  const approx = amount.unit === 'floz' ? '' : 'about ';
  if (tsp < 0.2) return `${approx}a pinch`;
  if (tsp < 3) return `${approx}${fracTsp(tsp)} tsp`;
  const tbsp = tsp / 3;
  if (tbsp < 4) return `${approx}${halfRound(tbsp)} tbsp`;
  const cups = tbsp / 16;
  return `${approx}${quarterRound(cups)} cup${cups > 1.1 ? 's' : ''}`;
}
function halfRound(x) { const r = Math.round(x * 2) / 2; return r % 1 ? `${Math.floor(r) || ''}${Math.floor(r) ? ' ' : ''}½`.trim() : String(r); }
function quarterRound(x) {
  const r = Math.round(x * 4) / 4; const w = Math.floor(r); const f = r - w;
  const fs = f === 0.25 ? '¼' : f === 0.5 ? '½' : f === 0.75 ? '¾' : '';
  return `${w ? w : ''}${w && fs ? ' ' : ''}${fs}` || '¼';
}
function fracTsp(x) {
  if (x < 0.375) return '¼'; if (x < 0.625) return '½'; if (x < 0.875) return '¾';
  return halfRound(x);
}

// ---------- unit helpers ----------

export function litersOf(gallons) { return gallons * L_PER_GAL; }

// ppm of available chlorine added by one unit (fl oz or oz) of product into the body.
export function fcPerUnit(product, pct, gallons) {
  const L = litersOf(gallons);
  const p = Number(pct) / 100;
  let grams;
  if (product === 'liquid' || product === 'bleach') grams = ML_PER_FLOZ * p; // trade % is g per 100 mL
  else grams = G_PER_OZ * p;
  return (grams * 1000) / L;
}

export const SIDE_EFFECTS = {
  calhypo: { ch: CACO3_MW / (2 * CL2_MW) },        // ~0.71 ppm CH per ppm FC
  dichlor: { cya: CYA_MW / (2 * CL2_MW) },        // ~0.91 ppm CYA per ppm FC
  trichlor: { cya: CYA_MW / (3 * CL2_MW) },       // ~0.61 ppm CYA per ppm FC
};

// ---------- carbonate chemistry ----------

function alphas(h) {
  const d = h * h + K1 * h + K1 * K2;
  return { a1: (K1 * h) / d, a2: (K1 * K2) / d };
}

function cyaAlkEq(cyaPpm, pH) {
  const mol = (Math.max(0, cyaPpm) / 1000) / CYA_MW;
  const f = 1 / (1 + 10 ** (CYA_PKA - pH));
  return mol * f; // eq/L
}

// total alkalinity in eq/L for a given pH, total carbonate CT (mol/L) and CYA ppm
export function totalAlkEq(pH, CT, cyaPpm) {
  const h = 10 ** -pH;
  const { a1, a2 } = alphas(h);
  return CT * (a1 + 2 * a2) + cyaAlkEq(cyaPpm, pH) + KW / h - h;
}

export function taPpmToEq(ta) { return ta / 50000; }
export function eqToTaPpm(eq) { return eq * 50000; }

// Derive total carbonate from a test.
export function carbonateFromTest(pH, taPpm, cyaPpm) {
  const h = 10 ** -pH;
  const { a1, a2 } = alphas(h);
  const carbAlk = taPpmToEq(taPpm) - cyaAlkEq(cyaPpm, pH) - (KW / h - h);
  return Math.max(0, carbAlk) / (a1 + 2 * a2);
}

// Solve for pH given CT and total alkalinity (eq/L). Alkalinity rises with pH.
export function solvePH(CT, alkEq, cyaPpm) {
  let lo = 3, hi = 11;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    if (totalAlkEq(mid, CT, cyaPpm) > alkEq) hi = mid; else lo = mid;
  }
  return (lo + hi) / 2;
}

// equivalents of H+ per unit of acid
export function acidEqPerUnit(product, pct) {
  const p = Number(pct) / 100;
  if (product === 'muriatic') {
    const density = p >= 0.25 ? 1.16 : 1.07; // 31.45% ~1.16 g/mL, 14.5% ~1.07
    return (ML_PER_FLOZ * density * p) / 36.461;
  }
  return (G_PER_OZ * p) / 120.06; // sodium bisulfate
}

const SODA_ASH_MOL_PER_OZ = G_PER_OZ / 105.99;   // Na2CO3, 2 eq alkalinity, 1 mol carbonate
const BAKING_SODA_MOL_PER_OZ = G_PER_OZ / 84.007; // NaHCO3, 1 eq alkalinity, 1 mol carbonate

// ---------- the plan ----------

/**
 * body: { type:'pool'|'spa', gallons, surface, sanitizer, chlorineProduct, chlorinePct, acidProduct, acidPct, calciumProduct }
 * test: { fc, cc, ph, ta, ch, cya, salt, br }   (any may be blank/undefined)
 * returns { steps:[...], readings:[...], warnings:[...] }
 */
export function makePlan(body, test) {
  const gallons = Number(body.gallons);
  const L = litersOf(gallons);
  const t = targetsFor(body);
  const num = (v) => (v === '' || v === null || v === undefined || Number.isNaN(Number(v)) ? null : Number(v));
  const r = {
    fc: num(test.fc), cc: num(test.cc), ph: num(test.ph), ta: num(test.ta),
    ch: num(test.ch), cya: num(test.cya), salt: num(test.salt), br: num(test.br),
  };
  const steps = [];
  const readings = [];
  const warnings = [];
  if (!(gallons > 0)) return { steps, readings, warnings: ['Set your water volume first.'] };

  const cyaForFc = body.sanitizer === 'bromine' ? 0 : (r.cya ?? t.cya.target);
  const fct = fcTargets(body, cyaForFc);

  // --- sanitizer ---
  if (body.sanitizer === 'bromine') {
    if (r.br !== null) {
      const st = status(r.br, t.br);
      readings.push({ key: 'br', label: 'Bromine', value: r.br, unit: 'ppm', range: t.br, status: st });
      if (st === 'low') {
        const shockKey = body.bromineShock || 'mps';
        if (shockKey === 'mps') {
          steps.push({ key: 'br', title: 'Raise bromine', amount: null,
            detail: `Bromine is ${r.br} ppm. Aim for ${t.br.target} ppm. Add non-chlorine shock (MPS) at the label dose to turn the bromide already in the water back into bromine, and check that your floater or feeder isn't empty. Retest in an hour.`,
            note: 'If bromine stays low after shocking, the bromide reserve may be used up (common after a refill). Add sodium bromide per its label.' });
        } else {
          // Chlorine oxidises bromide to bromine: 1 ppm chlorine gives about 2.25 ppm bromine.
          const fcNeeded = (t.br.target - r.br) / (159.808 / CL2_MW);
          const pct = Number(body.bromineShockPct) || PRODUCTS.chlorine[shockKey].defaultPct;
          const units = fcNeeded / fcPerUnit(shockKey, pct, gallons);
          const prod = PRODUCTS.chlorine[shockKey];
          steps.push({ key: 'br', title: 'Raise bromine', product: prod.label, productKey: shockKey, amount: { value: units, unit: prod.unit },
            detail: `Bromine is ${r.br} ppm. Aim for ${t.br.target} ppm. Chlorine turns the bromide already in your water into bromine. Add this with the jets on and the cover open, then retest in an hour.`,
            note: shockKey === 'dichlor' ? 'Dichlor adds stabilizer, which bromine tubs don\'t need. Unscented bleach is a cleaner choice.' : 'Needs a bromide reserve in the water. After a refill, add sodium bromide per its label first.' });
        }
      }
      if (st === 'high') steps.push({ key: 'br', title: 'Let bromine drop', detail: `Bromine is ${r.br} ppm, above ${t.br.max}. Leave the cover off and skip adding bromine until it is back to ${t.br.max} or lower. Don't soak until then.`, amount: null });
    }
  } else if (r.fc !== null) {
    const ccHigh = r.cc !== null && r.cc > 0.5;
    const fcRange = { min: fct.min, max: fct.max, target: fct.target };
    const st = r.fc < fct.min ? 'low' : r.fc > fct.max ? 'high' : 'ok';
    readings.push({ key: 'fc', label: 'Free chlorine', value: r.fc, unit: 'ppm', range: fcRange, status: st });
    const goal = ccHigh ? fct.shock : (r.fc < fct.target ? fct.target : null);
    if (goal !== null && goal > r.fc) {
      const per = fcPerUnit(body.chlorineProduct, body.chlorinePct, gallons);
      const units = (goal - r.fc) / per;
      const prod = PRODUCTS.chlorine[body.chlorineProduct];
      const step = {
        key: 'fc',
        title: ccHigh ? 'Shock the water' : 'Raise free chlorine',
        product: prod.label,
        productKey: body.chlorineProduct,
        amount: { value: units, unit: prod.unit },
        detail: ccHigh
          ? `Combined chlorine is ${r.cc} ppm (should be 0.5 or less), which means the chlorine is used up fighting contaminants. Raise free chlorine to ${fct.shock} ppm and hold it there, retesting and topping up every few hours, until combined chlorine is 0.5 or less.`
          : `Free chlorine is ${r.fc} ppm. With stabilizer at ${cyaForFc} ppm, aim for ${fct.target} ppm (never below ${fct.min}).`,
        note: prod.note,
      };
      const side = SIDE_EFFECTS[body.chlorineProduct];
      if (side) {
        const added = goal - r.fc;
        if (side.ch) step.sideEffect = `Also raises calcium hardness about ${round0(added * side.ch)} ppm.`;
        if (side.cya) step.sideEffect = `Also raises stabilizer (CYA) about ${round0(added * side.cya)} ppm.`;
      }
      steps.push(step);
    } else if (st === 'high') {
      steps.push({ key: 'fc', title: 'Let chlorine drop', detail: `Free chlorine is ${r.fc} ppm, above ${fct.max}. Stop adding chlorine and let sunlight bring it down. Don't swim until it is ${fct.max} ppm or lower.`, amount: null });
    }
    if (r.cc !== null) readings.push({ key: 'cc', label: 'Combined chlorine', value: r.cc, unit: 'ppm', range: { min: 0, max: 0.5, target: 0 }, status: r.cc > 0.5 ? 'high' : 'ok' });
  }

  // --- alkalinity and pH (carbonate model) ---
  const cyaNow = r.cya ?? 0;
  if (r.ph !== null && r.ta !== null) {
    let CT = carbonateFromTest(r.ph, r.ta, cyaNow);
    let alk = taPpmToEq(r.ta);
    let ph = r.ph;
    let ta = r.ta;
    readings.push({ key: 'ta', label: 'Total alkalinity', value: r.ta, unit: 'ppm', range: t.ta, status: status(r.ta, t.ta) });
    readings.push({ key: 'ph', label: 'pH', value: r.ph.toFixed(1), unit: '', range: t.ph, status: status(r.ph, t.ph) });

    // 1. TA low -> baking soda first
    if (ta < t.ta.min) {
      const addEq = taPpmToEq(t.ta.target - ta);
      const molPerL = addEq; // 1 eq per mol
      const oz = (molPerL * L) / BAKING_SODA_MOL_PER_OZ;
      CT += molPerL; alk += addEq; ta = t.ta.target;
      ph = solvePH(CT, alk, cyaNow);
      steps.push({ key: 'ta', title: 'Raise alkalinity', product: 'Baking soda', productKey: 'bakingsoda', amount: { value: oz, unit: 'oz' },
        detail: `Alkalinity is ${r.ta} ppm. Raise it to ${t.ta.target} ppm. Broadcast over the surface with the pump on. This nudges pH up to about ${ph.toFixed(1)}.`,
        note: 'Plain sodium bicarbonate (baking soda or "alkalinity increaser").' });
    }

    // 2. pH
    if (ph > t.ph.max || (ph > t.ph.target + 0.15 && ta > t.ta.max)) {
      const needEq = alk - totalAlkEq(t.ph.target, CT, cyaNow);
      if (needEq > 0) {
        const prod = PRODUCTS.acid[body.acidProduct];
        const units = (needEq * L) / acidEqPerUnit(body.acidProduct, body.acidPct);
        const newTa = round0(eqToTaPpm(alk - needEq));
        steps.push({ key: 'ph', title: 'Lower pH', product: prod.label, productKey: body.acidProduct, amount: { value: units, unit: prod.unit }, half: true,
          detail: `pH is ${ph.toFixed(1)}. Bring it to ${t.ph.target}. Add about half of this, circulate 30 minutes, retest, then add the rest if needed. Alkalinity will drop to about ${newTa} ppm.`,
          note: prod.note });
        alk -= needEq; ph = t.ph.target; ta = newTa;
      }
    } else if (ph < t.ph.min) {
      // soda ash: solve s (mol/L) so that pH reaches target
      let lo = 0, hi = 0.01;
      for (let i = 0; i < 80; i++) {
        const mid = (lo + hi) / 2;
        const p = solvePH(CT + mid, alk + 2 * mid, cyaNow);
        if (p > t.ph.target) hi = mid; else lo = mid;
      }
      const s = (lo + hi) / 2;
      const oz = (s * L) / SODA_ASH_MOL_PER_OZ;
      const newTa = round0(eqToTaPpm(alk + 2 * s));
      steps.push({ key: 'ph', title: 'Raise pH', product: 'Soda ash', productKey: 'sodaash', amount: { value: oz, unit: 'oz' }, half: true,
        detail: `pH is ${ph.toFixed(1)}. Bring it to ${t.ph.target}. Add about half, circulate 30 minutes, retest, then add more if needed. Alkalinity will rise to about ${newTa} ppm.`,
        note: 'Sodium carbonate (soda ash or "pH increaser"). Pre-dissolve to avoid clouding.' });
      CT += s; alk += 2 * s; ph = t.ph.target; ta = newTa;
    }

    // 3. TA high: acid + aeration process
    if (ta > t.ta.max) {
      steps.push({ key: 'ta', title: 'Bring alkalinity down', amount: null,
        detail: `Alkalinity is ${round0(ta)} ppm, above ${t.ta.max}. Lower pH to 7.2 with acid, then aerate (fountains, jets, or a hose aimed at the surface) to let pH rise again without raising alkalinity. Repeat over a few days until alkalinity is near ${t.ta.target} ppm.` });
    }
  } else if (r.ph !== null) {
    readings.push({ key: 'ph', label: 'pH', value: r.ph.toFixed(1), unit: '', range: t.ph, status: status(r.ph, t.ph) });
    warnings.push('Add a total alkalinity reading to get pH doses. pH chemicals depend on alkalinity.');
  } else if (r.ta !== null) {
    readings.push({ key: 'ta', label: 'Total alkalinity', value: r.ta, unit: 'ppm', range: t.ta, status: status(r.ta, t.ta) });
    if (r.ta < t.ta.min) {
      const oz = (taPpmToEq(t.ta.target - r.ta) * L) / BAKING_SODA_MOL_PER_OZ;
      steps.push({ key: 'ta', title: 'Raise alkalinity', product: 'Baking soda', productKey: 'bakingsoda', amount: { value: oz, unit: 'oz' }, detail: `Alkalinity is ${r.ta} ppm. Raise it to ${t.ta.target} ppm.`, note: 'Add a pH reading too, so the app can check the effect on pH.' });
    }
  }

  // --- calcium hardness ---
  if (r.ch !== null) {
    const st = status(r.ch, t.ch);
    readings.push({ key: 'ch', label: 'Calcium hardness', value: r.ch, unit: 'ppm', range: t.ch, status: st });
    if (st === 'low') {
      const prod = PRODUCTS.calcium[body.calciumProduct];
      const molCaPerOz = body.calciumProduct === 'anhydrous' ? (G_PER_OZ * 0.94) / 110.98 : G_PER_OZ / 147.01;
      const ppmPerOz = (molCaPerOz * CACO3_MW * 1000) / L;
      const oz = (t.ch.target - r.ch) / ppmPerOz;
      steps.push({ key: 'ch', title: 'Raise calcium hardness', product: prod.label, productKey: body.calciumProduct, amount: { value: oz, unit: 'oz' },
        detail: `Calcium is ${r.ch} ppm. Raise it to ${t.ch.target} ppm.`, note: prod.note });
    } else if (st === 'high') {
      const pct = Math.min(100, Math.round((1 - t.ch.target / r.ch) * 100));
      steps.push({ key: 'ch', title: 'Calcium is high', amount: null,
        detail: `Calcium is ${r.ch} ppm. There's no chemical that removes it. Replacing about ${pct}% of the water with fresh fill water brings it to ${t.ch.target} ppm (if your fill water is low in calcium). Keep pH on the low side until then to avoid scale.` });
    }
  }

  // --- stabilizer ---
  if (r.cya !== null && body.sanitizer !== 'bromine') {
    const st = status(r.cya, t.cya);
    readings.push({ key: 'cya', label: 'Stabilizer (CYA)', value: r.cya, unit: 'ppm', range: t.cya, status: st });
    if (st === 'low') {
      const ppmPerOz = (G_PER_OZ * 1000) / L;
      const oz = (t.cya.target - r.cya) / ppmPerOz;
      steps.push({ key: 'cya', title: 'Raise stabilizer', product: 'Cyanuric acid (stabilizer)', productKey: 'cya', amount: { value: oz, unit: 'oz' },
        detail: `Stabilizer is ${r.cya} ppm. Raise it to ${t.cya.target} ppm. It protects chlorine from sunlight.`,
        note: 'Put it in a sock in the skimmer basket or a bucket in front of a return. It dissolves over 1 to 3 days; don\'t backwash until then. Retest a week later.' });
    } else if (st === 'high') {
      const pct = Math.min(100, Math.round((1 - t.cya.target / r.cya) * 100));
      steps.push({ key: 'cya', title: 'Stabilizer is high', amount: null,
        detail: `Stabilizer is ${r.cya} ppm. Only dilution lowers it: replace about ${pct}% of the water to reach ${t.cya.target} ppm. Until then, keep free chlorine at ${fcTargets(body, r.cya).target} ppm or more.` });
    }
  } else if (r.cya !== null && body.sanitizer === 'bromine' && r.cya > 0) {
    warnings.push('Bromine does not need stabilizer (CYA). If you switched from chlorine, a partial drain will help.');
  }

  // --- salt ---
  if (body.sanitizer === 'salt' && r.salt !== null) {
    const st = status(r.salt, t.salt);
    readings.push({ key: 'salt', label: 'Salt', value: r.salt, unit: 'ppm', range: t.salt, status: st });
    if (st === 'low') {
      const lb = (t.salt.target - r.salt) / ((G_PER_LB * 1000) / L);
      steps.push({ key: 'salt', title: 'Add salt', product: 'Pool salt', productKey: 'salt', amount: { value: lb * 16, unit: 'oz' },
        detail: `Salt is ${r.salt} ppm. Raise it to ${t.salt.target} ppm. Turn the generator off, brush the salt around until it dissolves, then turn it back on after 24 hours.`,
        note: 'Use pure pool-grade salt (99%+ sodium chloride), no anti-caking additives.' });
    } else if (st === 'high') {
      steps.push({ key: 'salt', title: 'Salt is high', amount: null, detail: `Salt is ${r.salt} ppm, above ${t.salt.max}. Replace some water with fresh fill water to bring it down. Check your generator's range.` });
    }
  }

  return { steps, readings, warnings, fc: fct, targets: t };
}

export function status(v, range) {
  if (v < range.min) return 'low';
  if (v > range.max) return 'high';
  return 'ok';
}

export function round0(x) { return Math.round(x); }
export function round1(x) { return Math.round(x * 10) / 10; }

// Human-friendly amounts.
export function formatAmount(amount) {
  if (!amount) return '';
  const v = amount.value;
  if (amount.unit === 'floz') {
    if (v < 1) return `${round1(v)} fl oz`;
    if (v < 16) return `${Math.round(v * 2) / 2} fl oz`;
    if (v < 128) {
      const cups = v / 8;
      return `${Math.round(v)} fl oz (${round1(cups)} cups)`;
    }
    return `${round1(v / 128)} gal (${Math.round(v)} fl oz)`;
  }
  // weight
  if (v < 0.1) return `${Math.max(1, Math.round(v * G_PER_OZ))} g`;
  if (v < 1) return `${round1(v)} oz`;
  if (v < 16) return `${Math.round(v * 2) / 2} oz`;
  const lb = v / 16;
  return `${lb < 10 ? round1(lb) : Math.round(lb)} lb`;
}

// Volume helpers (US gallons)
export function volumeRect(lengthFt, widthFt, avgDepthFt) { return lengthFt * widthFt * avgDepthFt * 7.48052; }
export function volumeRound(diameterFt, avgDepthFt) { return Math.PI * (diameterFt / 2) ** 2 * avgDepthFt * 7.48052; }
export function volumeOval(lengthFt, widthFt, avgDepthFt) { return Math.PI * (lengthFt / 2) * (widthFt / 2) * avgDepthFt * 7.48052; }
