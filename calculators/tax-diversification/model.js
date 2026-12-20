/* Tax Diversification calculation engine. Runs entirely in the browser; nothing is stored or sent. */
(function (root) {
  'use strict';
  const YEAR = 2027;
  // IRS Rev. Proc. 2026-35 (tax year 2027).
  const TAX = {
    mfj: {deduction: 33200, additional: 1700, limits: [25600, 104050, 218250, 416650, 529100, 793650], cg: [102100, 633600], niit: 250000, ss: [32000, 44000], senior: 150000},
    single: {deduction: 16600, additional: 2100, limits: [12800, 52025, 109125, 208325, 264550, 661375], cg: [51050, 563200], niit: 200000, ss: [25000, 34000], senior: 75000}
  };
  const RATES = [10, 12, 22, 24, 32, 35, 37];
  const SENIOR = 6000; // Temporary senior deduction, tax years 2025-2028, per person age 65+.
  const DIVISORS = {72:27.4,73:26.5,74:25.5,75:24.6,76:23.7,77:22.9,78:22,79:21.1,80:20.2,81:19.4,82:18.5,83:17.7,84:16.8,85:16,86:15.2,87:14.4,88:13.7,89:12.9,90:12.2,91:11.5,92:10.8,93:10.1,94:9.5,95:8.9,96:8.4,97:7.8,98:7.3,99:6.8,100:6.4,101:6,102:5.6,103:5.2,104:4.9,105:4.6,106:4.3,107:4.1,108:3.9,109:3.7,110:3.5,111:3.4,112:3.3,113:3.1,114:3,115:2.9,116:2.8,117:2.7,118:2.5,119:2.3,120:2};

  const defaults = {
    status: 'mfj', age: 65, spouse: 63, ss: 48000, ssAge: 67, pension: 0, state: 5,
    amount: 50000, basis: 50,
    deferred: 900000, taxable: 200000, free: 150000,
    need: 90000, growth: 5, inflation: 2.5, endAge: 95, bracket: 22
  };

  function ordinaryTax(income, t) {
    let tax = 0, lower = 0;
    for (let i = 0; i < RATES.length; i++) {
      const upper = i < t.limits.length ? t.limits[i] : Infinity;
      if (income > lower) tax += (Math.min(income, upper) - lower) * RATES[i] / 100;
      lower = upper;
    }
    return tax;
  }
  function marginalRate(income, t) {
    for (let i = 0; i < t.limits.length; i++) if (income < t.limits[i]) return RATES[i];
    return 37;
  }
  function taxableSocialSecurity(ss, otherIncome, t) {
    if (ss <= 0) return 0;
    const provisional = otherIncome + ss / 2, [b1, b2] = t.ss;
    if (provisional <= b1) return 0;
    if (provisional <= b2) return Math.min(0.5 * (provisional - b1), 0.5 * ss);
    return Math.min(0.85 * ss, 0.85 * (provisional - b2) + Math.min(0.5 * ss, 0.5 * (b2 - b1)));
  }

  /* One tax year.
     ordinary: pension + tax-deferred withdrawals; gains: realized long-term gains; ss: gross benefits.
     ages: [client, spouse or null]. scale: inflation index applied to brackets in projection years. */
  function taxYear(p, ordinary, gains, ss, ages, scale = 1) {
    const base = TAX[p.status];
    const t = {
      limits: base.limits.map(v => v * scale), cg: base.cg.map(v => v * scale),
      deduction: base.deduction * scale, additional: base.additional * scale,
      niit: base.niit, ss: base.ss, senior: base.senior
    };
    const taxableSS = taxableSocialSecurity(ss, ordinary + gains, t);
    const agi = ordinary + gains + taxableSS;
    const seniors = ages.filter(a => a !== null && a >= 65).length;
    const seniorDeduction = Math.max(0, SENIOR * seniors - 0.06 * Math.max(0, agi - t.senior));
    const deduction = t.deduction + t.additional * seniors + seniorDeduction;
    const taxable = Math.max(0, agi - deduction);
    const ordinaryTaxable = Math.max(0, taxable - gains);
    const gainTaxable = taxable - ordinaryTaxable;
    let federal = ordinaryTax(ordinaryTaxable, t);
    // Long-term gains stack on top of ordinary taxable income.
    const zeroRoom = Math.max(0, t.cg[0] - ordinaryTaxable);
    const at0 = Math.min(gainTaxable, zeroRoom);
    const fifteenRoom = Math.max(0, t.cg[1] - Math.max(ordinaryTaxable, t.cg[0]));
    const at15 = Math.min(gainTaxable - at0, fifteenRoom);
    const at20 = gainTaxable - at0 - at15;
    federal += at15 * 0.15 + at20 * 0.20;
    const niit = 0.038 * Math.min(gains, Math.max(0, agi - t.niit));
    federal += niit;
    // Simplified flat state tax on pension, deferred withdrawals and gains; Social Security excluded.
    const state = (ordinary + gains) * p.state / 100;
    return {federal, state, total: federal + state, taxableSS, agi, taxable, ordinaryTaxable, deduction, niit,
      bracket: marginalRate(ordinaryTaxable, t), limits: t.limits};
  }

  function agesAt(p, offset) {
    return [p.age + offset, p.status === 'mfj' ? p.spouse + offset : null];
  }
  function ssAt(p, offset, scale) {
    return p.age + offset >= p.ssAge ? p.ss * scale : 0;
  }

  /* Same gross distribution, three tax treatments, first year of retirement. */
  function snapshot(p) {
    // A typical retirement year: Social Security and other income already flowing, in today's dollars.
    const ages = agesAt(p, 0), ss = p.ss;
    const base = taxYear(p, p.pension, 0, ss, ages);
    const amt = p.amount;
    const deferredTax = taxYear(p, p.pension + amt, 0, ss, ages);
    const gain = amt * (1 - p.basis / 100);
    const taxableTax = taxYear(p, p.pension, gain, ss, ages);
    function card(after, extra) {
      const tax = after.total - base.total;
      return Object.assign({gross: amt, tax, federal: after.federal - base.federal, state: after.state - base.state,
        net: amt - tax, rate: amt > 0 ? tax / amt : 0,
        addedSS: after.taxableSS - base.taxableSS, bracket: after.bracket}, extra);
    }
    return {
      base,
      deferred: card(deferredTax, {taxedPortion: amt}),
      taxable: card(taxableTax, {taxedPortion: gain}),
      free: {gross: amt, tax: 0, federal: 0, state: 0, net: amt, rate: 0, addedSS: 0, taxedPortion: 0, bracket: base.bracket}
    };
  }

  function rmdAge(p) {
    const birth = YEAR - p.age;
    return birth >= 1960 ? 75 : 73;
  }

  /* Solve for the extra withdrawal x (0..max) from a source so net cash meets need. */
  function solve(netFor, need, max) {
    if (netFor(0) >= need) return 0;
    if (netFor(max) < need) return max;
    let lo = 0, hi = max;
    for (let i = 0; i < 60; i++) {
      const mid = (lo + hi) / 2;
      if (netFor(mid) >= need) hi = mid; else lo = mid;
    }
    return hi;
  }

  /* strategy: 'all-deferred' | 'conventional' | 'diversified' */
  function project(p, strategy) {
    let D = p.deferred, T = p.taxable, F = p.free;
    let basis = p.taxable * p.basis / 100;
    if (strategy === 'all-deferred') { D = p.deferred + p.taxable + p.free; T = 0; F = 0; basis = 0; }
    const rows = [];
    let lifetimeTax = 0, delivered = 0, depletedAge = null, totalShort = 0;
    const years = Math.max(1, p.endAge - p.age + 1);
    const g = p.growth / 100, inf = p.inflation / 100;
    for (let i = 0; i < years; i++) {
      const age = p.age + i, scale = Math.pow(1 + inf, i), ages = agesAt(p, i);
      const ss = ssAt(p, i, scale), pension = p.pension * scale, need = p.need * scale;
      const start = {D, T, F};
      const rmd = age >= rmdAge(p) ? D / (DIVISORS[Math.min(age, 120)] || 2) : 0;
      let wD = Math.min(rmd, D), wT = 0, wF = 0;
      const gainRatio = T > 0 ? Math.max(0, 1 - basis / T) : 0;
      const calc = (d, tx, f) => {
        const tax = taxYear(p, pension + d, tx * gainRatio, ss, ages, scale);
        return {tax, net: pension + ss + d + tx + f - tax.total};
      };
      const order = strategy === 'conventional' ? ['T', 'D', 'F'] : strategy === 'all-deferred' ? ['D'] : ['Dbracket', 'T', 'F', 'D'];
      for (const src of order) {
        if (calc(wD, wT, wF).net >= need) break;
        if (src === 'D' || src === 'Dbracket') {
          let cap = D - wD;
          if (src === 'Dbracket') {
            // Room left before ordinary taxable income passes the top of the target bracket.
            const ceiling = TAX[p.status].limits[RATES.indexOf(p.bracket)] * scale;
            cap = solve(x => taxYear(p, pension + wD + x, 0, ss, ages, scale).ordinaryTaxable, ceiling, cap);
          }
          wD += solve(x => calc(wD + x, wT, wF).net, need, Math.max(0, cap));
        } else if (src === 'T') {
          wT += solve(x => calc(wD, wT + x, wF).net, need, Math.max(0, T - wT));
        } else {
          wF += solve(x => calc(wD, wT, wF + x).net, need, Math.max(0, F - wF));
        }
      }
      const result = calc(wD, wT, wF);
      let net = result.net, reinvest = 0;
      if (net > need + 0.5) { reinvest = net - need; net = need; }
      const short = Math.max(0, need - net);
      if (short > 1 && depletedAge === null) depletedAge = age;
      totalShort += short;
      // Withdrawals at the start of the year, then growth on what remains.
      if (T > 0 && wT > 0) basis -= basis * (wT / T);
      D -= wD; T -= wT; F -= wF;
      T += reinvest; basis += reinvest;
      D = Math.max(0, D) * (1 + g); T = Math.max(0, T) * (1 + g); F = Math.max(0, F) * (1 + g);
      lifetimeTax += result.tax.total; delivered += net;
      rows.push({year: YEAR + i, age, ss, taxableSS: result.tax.taxableSS, pension, rmd, wD, wT, wF, gain: wT * gainRatio,
        federal: result.tax.federal, state: result.tax.state, tax: result.tax.total, net, need, short, reinvest,
        bracket: result.tax.bracket, start, end: {D, T, F}, total: D + T + F});
    }
    const last = rows[rows.length - 1];
    return {strategy, rows, lifetimeTax, delivered, depletedAge, totalShort,
      ending: last.end, endingTotal: last.total,
      effective: (delivered + lifetimeTax) > 0 ? lifetimeTax / (delivered + lifetimeTax) : 0};
  }

  function run(p) {
    return {
      snapshot: snapshot(p),
      plans: {
        'all-deferred': project(p, 'all-deferred'),
        conventional: project(p, 'conventional'),
        diversified: project(p, 'diversified')
      }
    };
  }

  const api = {YEAR, TAX, RATES, SENIOR, defaults, taxYear, snapshot, project, run, rmdAge, taxableSocialSecurity};
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.TaxDivModel = api;
})(typeof window !== 'undefined' ? window : globalThis);
