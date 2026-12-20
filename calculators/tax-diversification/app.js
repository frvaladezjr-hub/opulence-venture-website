/* UI state is memory-only. Nothing is transmitted or stored by the calculator. */
(() => {
  'use strict';
  const M = window.TaxDivModel, $ = id => document.getElementById(id);
  const money = new Intl.NumberFormat('en-US', {style: 'currency', currency: 'USD', maximumFractionDigits: 0});
  const dollars = n => money.format(Math.round(n));
  const pct = n => (n * 100).toFixed(1) + '%';
  const decimal = new Intl.NumberFormat('en-US', {maximumFractionDigits: 0});
  const numeric = ['amount', 'pension', 'ss', 'state', 'basis'];
  const DEFAULTS = {amount: 50000, status: 'mfj', pension: 120000, ss: 0, state: 0, basis: 50, senior: 'no'};
  const parse = v => Number(String(v).replace(/[$,\s%]/g, ''));

  function params() {
    const p = {status: $('status').value};
    numeric.forEach(id => p[id] = parse($(id).value));
    const age = $('senior').value === 'yes' ? 65 : 60;
    p.age = age; p.spouse = age;
    return p;
  }
  function validate(p) {
    const errors = [], rules = {state: [0, 15], basis: [0, 100]};
    numeric.forEach(id => {
      const el = $(id), v = p[id], r = rules[id];
      el.removeAttribute('aria-invalid');
      const bad = !Number.isFinite(v) || v < 0 || v > 1e9 || (r && (v < r[0] || v > r[1]));
      if (bad) {
        el.setAttribute('aria-invalid', 'true');
        const name = el.labels?.[0]?.childNodes[0]?.textContent.trim() || id;
        errors.push(r ? `${name}: enter a number from ${r[0]} to ${r[1]}.` : `${name}: enter an amount from 0 to 1,000,000,000.`);
      }
    });
    $('errors').hidden = !errors.length;
    $('errors').innerHTML = errors.length ? '<ul>' + errors.map(e => `<li>${e}</li>`).join('') + '</ul>' : '';
    return !errors.length;
  }

  function update() {
    const p = params();
    if (!validate(p)) return;
    const s = M.snapshot(p), amt = p.amount;
    for (const [k, c] of Object.entries({t: s.taxable, d: s.deferred, f: s.free})) {
      $(k + '-net').textContent = dollars(c.net);
      $(k + '-tax').textContent = dollars(c.tax);
      $(k + '-rate').textContent = pct(c.rate);
      $(k + '-bar').style.width = (c.gross > 0 ? Math.max(0, c.net / c.gross) * 100 : 100) + '%';
    }
    const t = s.taxable, d = s.deferred;
    $('t-why').textContent = `Only the ${dollars(t.taxedPortion)} gain is taxable, at capital gains rates (0% at lower incomes). The ${dollars(amt - t.taxedPortion)} original investment comes back tax-free.`;
    $('d-why').textContent = `The full ${dollars(amt)} is taxed as ordinary income` +
      (d.addedSS > 1 ? `, and it makes ${dollars(d.addedSS)} more of Social Security taxable.` : '.');
    $('f-why').textContent = 'Qualified Roth distributions and properly structured policy loans are generally not taxable income.';
    $('sbs-note').innerHTML = amt > 0
      ? `<strong>The same ${dollars(amt)} withdrawal nets ${dollars(t.net)} from taxable, ${dollars(d.net)} from tax-deferred and ${dollars(s.free.net)} from tax-exempt.</strong> That is a ${dollars(s.free.net - d.net)} difference between the tax-deferred and tax-exempt accounts.`
      : 'Enter an amount withdrawn to compare the three accounts.';
  }

  function reset() {
    $('status').value = DEFAULTS.status; $('senior').value = DEFAULTS.senior;
    numeric.forEach(id => { const el = $(id); el.value = el.hasAttribute('data-money') ? decimal.format(DEFAULTS[id]) : DEFAULTS[id]; });
    update();
  }

  document.querySelectorAll('input,select').forEach(el => el.addEventListener('input', update));
  document.querySelectorAll('[data-money]').forEach(el => el.addEventListener('blur', () => {
    const v = parse(el.value); if (Number.isFinite(v)) el.value = decimal.format(v);
  }));
  $('reset').addEventListener('click', reset);
  $('calculator').addEventListener('submit', e => e.preventDefault());
  $('theme').addEventListener('click', () => {
    const dark = document.documentElement.dataset.theme !== 'dark';
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    $('theme').setAttribute('aria-label', dark ? 'Switch to light appearance' : 'Switch to dark appearance');
  });
  update();
})();
