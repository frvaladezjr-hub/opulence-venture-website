/* UI state is memory-only. Nothing is transmitted or stored by the calculator. */
(() => {
  'use strict';
  const M = window.TaxDivModel, $ = id => document.getElementById(id);
  const money = new Intl.NumberFormat('en-US', {style: 'currency', currency: 'USD', maximumFractionDigits: 0});
  const dollars = n => money.format(Math.round(n));
  const pct = n => (n * 100).toFixed(1) + '%';
  const decimal = new Intl.NumberFormat('en-US', {maximumFractionDigits: 0});
  const short = n => n >= 1e6 ? '$' + (n / 1e6).toFixed(n >= 1e7 ? 0 : 1) + 'M' : n >= 1e3 ? '$' + Math.round(n / 1e3) + 'K' : '$' + Math.round(n);
  const numeric = ['age', 'spouse', 'state', 'ss', 'ssAge', 'pension', 'amount', 'basis', 'deferred', 'taxable', 'free', 'need', 'growth', 'inflation', 'endAge', 'bracket'];
  const PLANS = ['all-deferred', 'conventional', 'diversified'];
  const NAMES = {'all-deferred': 'All tax-deferred', conventional: 'Conventional order', diversified: 'Tax-diversified blend'};
  const CLASS = {'all-deferred': 'all', conventional: 'conv', diversified: 'div'};
  let view = 'diversified', last = null;

  const parse = v => Number(String(v).replace(/[$,\s%]/g, ''));
  function params() {
    const p = {status: $('status').value};
    numeric.forEach(id => p[id] = parse($(id).value));
    if (p.status === 'single') p.spouse = p.age;
    return p;
  }
  function validate(p) {
    const errors = [];
    const rules = {age: [50, 90], spouse: [40, 100], state: [0, 15], ssAge: [62, 70], basis: [0, 100], growth: [0, 12], inflation: [0, 8]};
    document.querySelectorAll('input').forEach(el => el.removeAttribute('aria-invalid'));
    numeric.forEach(id => {
      const el = $(id); if (el.closest('[hidden]')) return;
      const v = p[id], r = rules[id];
      let bad = !Number.isFinite(v) || v < 0 || v > 1e9;
      if (!bad && r && (v < r[0] || v > r[1])) bad = true;
      if (bad) {
        el.setAttribute('aria-invalid', 'true');
        const name = el.labels?.[0]?.childNodes[0]?.textContent.trim() || id;
        errors.push(r ? `${name}: enter a number from ${r[0]} to ${r[1]}.` : `${name}: enter an amount from 0 to 1,000,000,000.`);
      }
    });
    if (!errors.length && p.endAge <= p.age) errors.push('Plan through age must be later than age at retirement.');
    $('errors').hidden = !errors.length;
    $('errors').innerHTML = errors.length ? '<ul>' + errors.map(e => `<li>${e}</li>`).join('') + '</ul>' : '';
    return !errors.length;
  }

  function renderSnapshot(s, p) {
    const map = {d: s.deferred, t: s.taxable, f: s.free};
    for (const [k, c] of Object.entries(map)) {
      $(k + '-net').textContent = dollars(c.net);
      $(k + '-fed').textContent = dollars(c.federal);
      $(k + '-state').textContent = dollars(c.state);
      $(k + '-rate').textContent = pct(c.rate);
      $(k + '-bar').style.width = (c.gross > 0 ? Math.max(0, c.net / c.gross) * 100 : 100) + '%';
    }
    const d = s.deferred, t = s.taxable;
    $('d-why').textContent = `The full ${dollars(p.amount)} is taxed as ordinary income` +
      (d.addedSS > 1 ? `, and it makes ${dollars(d.addedSS)} more of your Social Security taxable.` : '.');
    $('t-why').textContent = `Only the ${dollars(t.taxedPortion)} gain counts as income, at capital gains rates (0% for lower incomes); the ${dollars(p.amount - t.taxedPortion)} cost basis comes back tax-free` +
      (t.addedSS > 1 ? `. The gain makes ${dollars(t.addedSS)} more of Social Security taxable.` : '.');
    $('f-why').textContent = 'Qualified Roth distributions and properly structured policy loans generally are not taxable income, so they do not raise your bracket or the tax on Social Security.';
    const gap = s.free.net - d.net;
    $('sbs-note').innerHTML = gap > 1
      ? `<strong>The same ${dollars(p.amount)} withdrawal nets ${dollars(d.net)} from tax-deferred, ${dollars(t.net)} from taxable and ${dollars(s.free.net)} from tax-free.</strong> Having all three lets you choose which dollars to spend each year. To net ${dollars(p.amount)} from tax-deferred alone, you would need to withdraw about ${dollars(p.amount / Math.max(0.01, 1 - d.rate))}.`
      : `<strong>At this income level, the ${dollars(p.amount)} withdrawal is taxed little or not at all from any source.</strong> Try a larger amount or more Social Security to see how the treatments separate.`;
  }

  function renderPlans(plans, p) {
    let best = null;
    PLANS.forEach(k => {
      const r = plans[k];
      $('tax-' + k).textContent = dollars(r.lifetimeTax);
      $('eff-' + k).textContent = pct(r.effective);
      $('last-' + k).textContent = r.depletedAge === null ? `Through age ${p.endAge}` : `Runs short at ${r.depletedAge}`;
      $('end-' + k).textContent = dollars(r.endingTotal);
      const score = r.depletedAge === null ? r.lifetimeTax - r.endingTotal * 1e-9 : Infinity;
      if (best === null || score < best.score) best = {k, score};
    });
    document.querySelectorAll('.td-strategy').forEach(el => {
      const on = best && el.dataset.plan === best.k && best.score !== Infinity;
      el.classList.toggle('is-best', on);
      el.querySelector('h3 .td-best')?.remove();
      if (on) el.querySelector('h3').insertAdjacentHTML('beforeend', '<span class="td-best">Lowest tax</span>');
    });
    $('blend-desc').textContent = `Your mix: draw tax-deferred up to the top of the ${p.bracket}% bracket, then taxable, then tax-free`;
    drawChart($('balance-chart'), plans, p, r => r.total);
    drawChart($('tax-chart'), plans, p, r => r.tax);
    observations(plans, p);
    renderTable(plans[view]);
  }

  function observations(plans, p) {
    const a = plans['all-deferred'], c = plans.conventional, d = plans.diversified, out = [];
    const saved = a.lifetimeTax - d.lifetimeTax;
    if (saved > 1) out.push(`Holding the same savings across all three tax treatments and blending withdrawals lowers estimated lifetime taxes by <strong>${dollars(saved)}</strong> compared with keeping everything tax-deferred.`);
    else out.push('With these inputs, the blended plan does not lower lifetime taxes compared with keeping everything tax-deferred.');
    const vsConv = c.lifetimeTax - d.lifetimeTax;
    if (Math.abs(vsConv) > 1) out.push(vsConv > 0
      ? `Using the low brackets every year saves about ${dollars(vsConv)} compared with the conventional order of spending taxable money first, which tends to leave a larger tax-deferred balance and larger RMDs later.`
      : `Here the conventional order costs ${dollars(-vsConv)} less in tax than the ${p.bracket}% blend. Try a lower bracket target in the blend.`);
    const rmdAge = M.rmdAge(p), firstRmd = a.rows.find(r => r.age === rmdAge);
    if (firstRmd && firstRmd.rmd > 0) out.push(`With everything tax-deferred, the first Required Minimum Distribution at age ${rmdAge} is about ${dollars(firstRmd.rmd)}, required whether or not the income is needed.`);
    const torpedo = Math.max(...a.rows.map(r => r.ss > 0 ? r.taxableSS / r.ss : 0));
    if (torpedo > 0.5) out.push(`In the all tax-deferred plan, up to ${Math.round(torpedo * 100)}% of Social Security becomes taxable because every withdrawal counts toward provisional income.`);
    PLANS.forEach(k => { if (plans[k].depletedAge !== null) out.push(`${NAMES[k]}: savings run short of the income goal starting at age ${plans[k].depletedAge}.`); });
    $('observations').innerHTML = out.map(t => `<p>${t}</p>`).join('');
  }

  function drawChart(el, plans, p, pick) {
    const W = Math.max(300, el.clientWidth || 600), H = el.clientHeight || 260;
    const pad = {l: 56, r: 12, t: 10, b: 28};
    const rows = plans.diversified.rows, n = rows.length;
    let max = 0;
    PLANS.forEach(k => plans[k].rows.forEach(r => max = Math.max(max, pick(r))));
    max = max > 0 ? max * 1.08 : 1;
    const x = i => pad.l + (n > 1 ? i / (n - 1) : 0) * (W - pad.l - pad.r);
    const y = v => pad.t + (1 - v / max) * (H - pad.t - pad.b);
    let svg = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">`;
    for (let g = 0; g <= 4; g++) {
      const v = max * g / 4, yy = y(v);
      svg += `<line class="grid" x1="${pad.l}" x2="${W - pad.r}" y1="${yy}" y2="${yy}"/><text x="${pad.l - 8}" y="${yy + 4}" text-anchor="end">${short(v)}</text>`;
    }
    const step = n > 24 ? 5 : n > 12 ? 2 : 1;
    rows.forEach((r, i) => { if (r.age % step === 0 || i === 0) svg += `<text x="${x(i)}" y="${H - 8}" text-anchor="middle">${r.age}</text>`; });
    PLANS.forEach(k => {
      const pts = plans[k].rows.map((r, i) => `${x(i).toFixed(1)},${y(pick(r)).toFixed(1)}`).join(' ');
      svg += `<polyline class="line ${CLASS[k]}" points="${pts}"/>`;
    });
    el.innerHTML = svg + '</svg>';
  }

  function renderTable(plan) {
    document.querySelectorAll('[data-view]').forEach(b => b.setAttribute('aria-pressed', b.dataset.view === view));
    $('schedule-body').innerHTML = plan.rows.map(r => `<tr class="${r.short > 1 ? 'short' : ''}"><td>${r.year}</td><td>${r.age}</td><td>${dollars(r.ss)}</td><td>${dollars(r.taxableSS)}</td><td>${dollars(r.wD)}</td><td>${dollars(r.rmd)}</td><td>${dollars(r.wT)}</td><td>${dollars(r.wF)}</td><td>${dollars(r.federal)}</td><td>${dollars(r.state)}</td><td>${r.bracket}%</td><td>${dollars(r.net)}</td><td>${dollars(r.end.D)}</td><td>${dollars(r.end.T)}</td><td>${dollars(r.end.F)}</td></tr>`).join('');
    const sum = f => plan.rows.reduce((a, r) => a + f(r), 0);
    $('schedule-foot').innerHTML = `<tr><td colspan="4">Totals</td><td>${dollars(sum(r => r.wD))}</td><td>${dollars(sum(r => r.rmd))}</td><td>${dollars(sum(r => r.wT))}</td><td>${dollars(sum(r => r.wF))}</td><td>${dollars(sum(r => r.federal))}</td><td>${dollars(sum(r => r.state))}</td><td></td><td>${dollars(plan.delivered)}</td><td colspan="3"></td></tr>`;
  }

  function renderReference(p) {
    const t = M.TAX[p.status];
    let lower = 0;
    $('brackets-body').innerHTML = M.RATES.map((r, i) => {
      const upper = t.limits[i];
      const row = `<tr><td>${r}%</td><td>${upper ? `${dollars(lower)} – ${dollars(upper)}` : `Over ${dollars(lower)}`}</td></tr>`;
      lower = upper; return row;
    }).join('');
    $('cg-body').innerHTML = `<tr><td>0%</td><td>Up to ${dollars(t.cg[0])}</td></tr><tr><td>15%</td><td>${dollars(t.cg[0])} – ${dollars(t.cg[1])}</td></tr><tr><td>20%</td><td>Over ${dollars(t.cg[1])}</td></tr><tr><td>+3.8%</td><td>NIIT on gains when MAGI is over ${dollars(t.niit)}</td></tr>`;
    $('ss-body').innerHTML = `<tr><td>0% taxable</td><td>Up to ${dollars(t.ss[0])}</td></tr><tr><td>50% taxable</td><td>${dollars(t.ss[0])} – ${dollars(t.ss[1])}</td></tr><tr><td>85% taxable</td><td>Over ${dollars(t.ss[1])}</td></tr>`;
    $('deduction').textContent = `${dollars(t.deduction)} standard, plus ${dollars(t.additional)} and up to ${dollars(M.SENIOR)} per person age 65 or older`;
    $('reference-status').textContent = p.status === 'mfj' ? 'Married Filing Jointly' : 'Single';
  }

  function update() {
    $('spouse-field').hidden = $('status').value === 'single';
    const p = params();
    renderReference(p);
    if (!validate(p)) return;
    last = M.run(p);
    renderSnapshot(last.snapshot, p);
    renderPlans(last.plans, p);
  }

  function reset() {
    const d = M.defaults;
    $('status').value = d.status;
    numeric.forEach(id => { const el = $(id); el.value = el.hasAttribute('data-money') ? decimal.format(d[id]) : d[id]; });
    update();
  }

  document.querySelectorAll('input,select').forEach(el => el.addEventListener('input', update));
  document.querySelectorAll('[data-money]').forEach(el => el.addEventListener('blur', () => {
    const v = parse(el.value); if (Number.isFinite(v)) el.value = decimal.format(v);
  }));
  document.querySelectorAll('[data-view]').forEach(b => b.addEventListener('click', () => {
    view = b.dataset.view; if (last) renderTable(last.plans[view]);
  }));
  $('reset').addEventListener('click', reset);
  $('calculator').addEventListener('submit', e => e.preventDefault());
  $('theme').addEventListener('click', () => {
    const dark = document.documentElement.dataset.theme !== 'dark';
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    $('theme').setAttribute('aria-label', dark ? 'Switch to light appearance' : 'Switch to dark appearance');
  });
  let resizeTimer;
  window.addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(() => { if (last) { drawChart($('balance-chart'), last.plans, params(), r => r.total); drawChart($('tax-chart'), last.plans, params(), r => r.tax); } }, 100); });
  if (window.matchMedia?.('(prefers-color-scheme: dark)').matches && new URLSearchParams(location.search).get('embed') !== '1') document.documentElement.dataset.theme = 'dark';
  update();
})();
