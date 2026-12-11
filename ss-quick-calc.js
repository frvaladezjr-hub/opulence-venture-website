/* Social Security Quick Estimate — Agent Resources calculator.
   Modeled on the SSA Office of the Chief Actuary "Quick Calculator" (https://www.ssa.gov/OACT/quickcalc/).
   Program data from SSA (see sources listed in the calculator card). All math runs in the browser. */
(function () {
  'use strict';

  // ---- SSA program data -------------------------------------------------------------------------
  // National average wage index, 1951-2025 (https://www.ssa.gov/oact/cola/AWI.html)
  var AWI = {1951:2799.16,1952:2973.32,1953:3139.44,1954:3155.64,1955:3301.44,1956:3532.36,1957:3641.72,1958:3673.80,1959:3855.80,1960:4007.12,
    1961:4086.76,1962:4291.40,1963:4396.64,1964:4576.32,1965:4658.72,1966:4938.36,1967:5213.44,1968:5571.76,1969:5893.76,1970:6186.24,
    1971:6497.08,1972:7133.80,1973:7580.16,1974:8030.76,1975:8630.92,1976:9226.48,1977:9779.44,1978:10556.03,1979:11479.46,1980:12513.46,
    1981:13773.10,1982:14531.34,1983:15239.24,1984:16135.07,1985:16822.51,1986:17321.82,1987:18426.51,1988:19334.04,1989:20099.55,1990:21027.98,
    1991:21811.60,1992:22935.42,1993:23132.67,1994:23753.53,1995:24705.66,1996:25913.90,1997:27426.00,1998:28861.44,1999:30469.84,2000:32154.82,
    2001:32921.92,2002:33252.09,2003:34064.95,2004:35648.55,2005:36952.94,2006:38651.41,2007:40405.48,2008:41334.97,2009:40711.61,2010:41673.83,
    2011:42979.61,2012:44321.67,2013:44888.16,2014:46481.52,2015:48098.63,2016:48642.15,2017:50321.89,2018:52145.80,2019:54099.99,2020:55628.60,
    2021:60575.07,2022:63795.13,2023:66621.80,2024:69846.57,2025:72800.33};
  var AWI_LAST = 2025;
  // Contribution and benefit base (taxable maximum), 1977-2027 (https://www.ssa.gov/oact/cola/cbb.html)
  var BASE = {1977:16500,1978:17700,1979:22900,1980:25900,1981:29700,1982:32400,1983:35700,1984:37800,1985:39600,1986:42000,1987:43800,
    1988:45000,1989:48000,1990:51300,1991:53400,1992:55500,1993:57600,1994:60600,1995:61200,1996:62700,1997:65400,1998:68400,1999:72600,
    2000:76200,2001:80400,2002:84900,2003:87000,2004:87900,2005:90000,2006:94200,2007:97500,2008:102000,2009:106800,2010:106800,2011:106800,
    2012:110100,2013:113700,2014:117000,2015:118500,2016:118500,2017:127200,2018:128400,2019:132900,2020:137700,2021:142800,2022:147000,
    2023:160200,2024:168600,2025:176100,2026:184500,2027:192300};
  var BASE_LAST = 2027;
  // COLAs effective each December (https://www.ssa.gov/oact/cola/colaseries.html)
  var COLA = {2017:2.0,2018:2.8,2019:1.6,2020:1.3,2021:5.9,2022:8.7,2023:3.2,2024:2.5,2025:2.8,2026:3.6};
  var COLA_LAST = 2026;
  // 2026 Trustees Report intermediate estimates (https://www.ssa.gov/oact/TR/TRassum.html)
  var AWI_GROWTH = {2026:4.5,2027:4.0,2028:4.2,2029:4.3,2030:4.5,2031:4.5,2032:4.4,2033:4.2,2034:3.9,2035:3.8};
  var AWI_GROWTH_ULT = 3.57, COLA_FUTURE = 2.4;

  function awi(year, future) {
    if (AWI[year]) return AWI[year];
    if (year < 1951) return AWI[1951];
    var v = AWI[AWI_LAST];
    if (!future) return v; // today's dollars: wage level held at the latest published index
    for (var y = AWI_LAST + 1; y <= year; y++) v *= 1 + (AWI_GROWTH[y] != null ? AWI_GROWTH[y] : AWI_GROWTH_ULT) / 100;
    return v;
  }
  function base(year, future) {
    if (BASE[year]) return BASE[year];
    if (year < 1977) return BASE[1977];
    if (!future) return BASE[BASE_LAST];
    return Math.max(BASE[BASE_LAST], Math.round(BASE[BASE_LAST] * awi(year - 2, true) / AWI[BASE_LAST - 2] / 300) * 300);
  }
  function cola(year, future) {
    if (COLA[year] != null) return COLA[year];
    return year > COLA_LAST && future ? COLA_FUTURE : 0;
  }
  function bendPoints(eligYear, future) {
    var ratio = awi(eligYear - 2, future) / AWI[1977];
    return [Math.round(180 * ratio), Math.round(1085 * ratio)];
  }
  function fraMonths(effBirthYear) {
    if (effBirthYear <= 1954) return 66 * 12;
    if (effBirthYear >= 1960) return 67 * 12;
    return 66 * 12 + (effBirthYear - 1954) * 2;
  }
  var floorDime = function (x) { return Math.floor(x * 10 + 1e-7) / 10; };

  // ---- Core computation ------------------------------------------------------------------------
  // p: {dob:Date, curYear, curMonth(1-12), baseYear, baseEarnings, stopIdx (month index work stops, or null),
  //     future:boolean, growth (relative growth factor, decimal), overrides:{year:earnings}}
  function buildPerson(p) {
    var eff = new Date(p.dob.getFullYear(), p.dob.getMonth(), p.dob.getDate() - 1); // age attained the day before the birthday
    var effY = eff.getFullYear(), effM = eff.getMonth();
    return {effY: effY, birthIdx: effY * 12 + effM, eligYear: effY + 62, fra: fraMonths(effY),
      earliest: 62 * 12 + (p.dob.getDate() <= 2 ? 0 : 1)};
  }

  function earningsSeries(p, person, claimIdx) {
    var start = person.effY + 22;
    var stopIdx = p.stopIdx != null ? Math.min(p.stopIdx, claimIdx) : claimIdx; // work continues until benefits start
    var stopYear = Math.floor(stopIdx / 12), stopMonth = stopIdx % 12;
    var est = {};
    est[p.baseYear] = p.baseEarnings;
    for (var y = p.baseYear - 1; y >= start; y--) {
      est[y] = est[y + 1] * (awi(y, false) / awi(y + 1, false)) / (1 + p.growth);
    }
    var rows = [];
    var lastYear = p.working ? stopYear : p.baseYear;
    for (y = start; y <= Math.max(lastYear, p.baseYear); y++) {
      var amount, kind;
      if (y <= p.baseYear) {
        amount = p.overrides[y] != null ? p.overrides[y] : Math.round(est[y]);
        kind = y === p.baseYear ? 'entered' : (p.overrides[y] != null ? 'edited' : 'estimated');
      } else {
        amount = p.baseEarnings * (p.future ? awi(y, true) / awi(p.baseYear, true) : 1);
        kind = 'projected';
      }
      if (p.working && y === stopYear && y > p.baseYear) amount = amount * stopMonth / 12;
      if (y > stopYear && p.working) amount = 0;
      rows.push({year: y, age: y - person.effY, earnings: Math.max(0, Math.round(amount)), kind: kind});
    }
    return rows;
  }

  // Core PIA computation. opts: {claimIdx, eligYear, nYears, throughYear, colaThrough}
  function piaCalc(p, person, opts) {
    var rows = earningsSeries(p, person, opts.claimIdx).filter(function (r) { return r.year <= opts.throughYear; });
    var idxYear = opts.eligYear - 2;
    rows.forEach(function (r) {
      r.cap = base(r.year, p.future);
      r.counted = Math.min(r.earnings, r.cap);
      r.factor = r.year < idxYear ? awi(idxYear, p.future) / awi(r.year, p.future) : 1;
      r.indexed = r.counted * r.factor;
      r.top = false;
    });
    var sorted = rows.slice().sort(function (a, b) { return b.indexed - a.indexed; });
    var sum = 0;
    sorted.slice(0, opts.nYears).forEach(function (r) { if (r.indexed > 0) { r.top = true; sum += r.indexed; } });
    var aime = Math.floor(sum / (opts.nYears * 12));
    var bp = bendPoints(opts.eligYear, p.future);
    var pia = floorDime(0.9 * Math.min(aime, bp[0]) + 0.32 * Math.max(0, Math.min(aime, bp[1]) - bp[0]) + 0.15 * Math.max(0, aime - bp[1]));
    var ratio = awi(opts.eligYear - 2, p.future) / AWI[1977];
    var fb = [Math.round(230 * ratio), Math.round(332 * ratio), Math.round(433 * ratio)];
    var mfb = floorDime(1.5 * Math.min(pia, fb[0]) + 2.72 * Math.max(0, Math.min(pia, fb[1]) - fb[0]) +
      1.34 * Math.max(0, Math.min(pia, fb[2]) - fb[1]) + 1.75 * Math.max(0, pia - fb[2]));
    var piaAtElig = pia;
    for (var y = opts.eligYear; y <= opts.colaThrough; y++) { var c = 1 + cola(y, p.future) / 100; pia = floorDime(pia * c); mfb = floorDime(mfb * c); }
    return {aime: aime, pia: pia, piaAtElig: piaAtElig, mfb: mfb, bend: bp, rows: rows};
  }

  function benefitAt(p, person, ageMonths) {
    var claimIdx = person.birthIdx + ageMonths;
    var claimYear = Math.floor(claimIdx / 12);
    var r = piaCalc(p, person, {claimIdx: claimIdx, eligYear: person.eligYear, nYears: 35, throughYear: 9999, colaThrough: claimYear - 1});
    var diff = ageMonths - person.fra, factor = 1;
    if (diff < 0) { var m = -diff; factor = 1 - (Math.min(m, 36) * 5 / 900) - (Math.max(0, m - 36) * 5 / 1200); }
    else if (diff > 0) { factor = 1 + Math.min(diff, 70 * 12 - person.fra) * 2 / 300; }
    r.ageMonths = ageMonths; r.claimIdx = claimIdx; r.factor = factor;
    r.monthly = Math.floor(r.pia * factor + 1e-7);
    return r;
  }

  // Survivor and disability estimates if the worker died or became disabled this year (as SSA's Quick Calculator shows).
  function eventBenefits(p, person, curYear) {
    var under62 = curYear < person.eligYear;
    var elig = under62 ? curYear : person.eligYear;
    var elapsed = Math.max(0, Math.min(curYear, person.eligYear) - (person.effY + 22));
    var calc = function (drop) {
      return piaCalc(p, person, {claimIdx: (curYear + 1) * 12, eligYear: elig, nYears: under62 ? Math.max(2, elapsed - drop) : 35,
        throughYear: curYear, colaThrough: curYear - 1});
    };
    var surv = calc(5);
    var dis = calc(Math.min(5, Math.floor(elapsed / 5)));
    return {
      child: Math.floor(surv.pia * 0.75), spouseChild: Math.floor(surv.pia * 0.75), spouseFra: Math.floor(surv.pia),
      familyMax: Math.floor(surv.mfb), disability: Math.floor(dis.pia)
    };
  }

  // ---- UI ----------------------------------------------------------------------------------------
  var MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  var money = new Intl.NumberFormat('en-US', {style: 'currency', currency: 'USD', maximumFractionDigits: 0});
  function ageLabel(m) { var y = Math.floor(m / 12), mo = m % 12; return y + (mo ? ' and ' + mo + (mo === 1 ? ' month' : ' months') : ''); }
  function dateLabel(idx) { return MONTHS[idx % 12] + ' ' + Math.floor(idx / 12); }
  function parseMoney(v) { var n = Number(String(v).replace(/[^0-9.\-]/g, '')); return Number.isFinite(n) ? n : NaN; }

  document.querySelectorAll('[data-ssq-calculator]').forEach(function (root) {
    var $ = function (s) { return root.querySelector(s); };
    var now = new Date(), curYear = now.getFullYear(), curIdx = curYear * 12 + now.getMonth();
    var overrides = {}, lastInputs = null;

    $('[data-ssq-year-label]').textContent = curYear;
    root.querySelectorAll('[data-ssq-cur-year]').forEach(function (el) { el.textContent = curYear; });

    var curEl = $('#ssq-earnings'), lastWrap = $('[data-ssq-last-wrap]');
    function toggleLast() { var v = parseMoney(curEl.value); lastWrap.hidden = !(curEl.value.trim() !== '' && v === 0); }

  // Digits-only fields with a fixed length; jump to the next date box when full.
  document.querySelectorAll('[data-ssq-digits]').forEach(function (el) {
    var max = parseInt(el.getAttribute('data-ssq-digits'), 10);
    el.addEventListener('input', function () {
      var clean = el.value.replace(/\D/g, '').slice(0, max);
      if (clean !== el.value) el.value = clean;
      if (clean.length === max && (el.id === 'ssq-dob-m' || el.id === 'ssq-dob-d' || el.id === 'ssq-ret-m')) {
        var next = { 'ssq-dob-m': 'ssq-dob-d', 'ssq-dob-d': 'ssq-dob-y', 'ssq-ret-m': 'ssq-ret-y' }[el.id];
        var n = document.getElementById(next); if (n && document.activeElement === el) n.focus();
      }
    });
  });
    curEl.addEventListener('input', toggleLast);
    [curEl, $('#ssq-last-earnings')].forEach(function (el) {
      el.addEventListener('blur', function () { var v = parseMoney(el.value); if (el.value.trim() !== '' && v >= 0) el.value = money.format(v); });
    });

    function setError(name, msg) {
      var f = root.querySelector('[data-ssq-field="' + name + '"]');
      if (!f) return;
      f.classList.toggle('has-error', !!msg);
      var e = f.querySelector('.error'); if (e && msg) e.textContent = msg;
    }

    function readInputs() {
      ['dob', 'earnings', 'last', 'retire'].forEach(function (n) { setError(n, ''); });
      var mm = +$('#ssq-dob-m').value, dd = +$('#ssq-dob-d').value, yy = +$('#ssq-dob-y').value, ok = true;
      var dob = new Date(yy, mm - 1, dd);
      if (!mm || !dd || !yy || dob.getMonth() !== mm - 1 || dob.getDate() !== dd || yy < 1955) {
        setError('dob', 'Enter a valid date of birth (month / day / year). Born 1955 or later.'); ok = false;
      } else {
        var ageNow = curYear - yy - ((now.getMonth() < mm - 1 || (now.getMonth() === mm - 1 && now.getDate() < dd)) ? 1 : 0);
        if (ageNow < 22) { setError('dob', 'The client must be at least age 22 to use this calculator.'); ok = false; }
        if (ageNow >= 70) { setError('dob', 'This estimate is for clients who have not yet reached age 70.'); ok = false; }
      }
      var e = parseMoney(curEl.value), baseYear = curYear, baseEarnings = e, working = true;
      if (curEl.value.trim() === '' || !(e >= 0)) { setError('earnings', 'Enter this year\u2019s covered earnings, or 0 if retired.'); ok = false; }
      else if (e === 0) {
        var ly = +$('#ssq-last-year').value, le = parseMoney($('#ssq-last-earnings').value);
        if (!ok || !ly || ly >= curYear || ly < yy + 22 || !(le > 0)) { setError('last', 'Enter the last year with covered earnings (after age 22) and that year\u2019s earnings.'); ok = false; }
        baseYear = ly; baseEarnings = le; working = false;
      }
      var rm = +$('#ssq-ret-m').value, ry = +$('#ssq-ret-y').value, stopIdx = null;
      if (rm || ry) {
        if (!(rm >= 1 && rm <= 12) || !(ry >= curYear) || ry * 12 + rm - 1 < curIdx) { setError('retire', 'Enter a future month (1\u201312) and year, or leave both blank.'); ok = false; }
        else stopIdx = ry * 12 + rm - 1;
      }
      if (!working) stopIdx = null;
      if (!ok) return null;
      return {dob: dob, baseYear: baseYear, baseEarnings: baseEarnings, working: working, stopIdx: stopIdx,
        future: root.querySelector('input[name="ssq-dollars"]:checked').value === 'future',
        growth: 0.02, overrides: overrides};
    }

    function scenarios(p, person) {
      var nowAge = curIdx + 1 - person.birthIdx; // earliest month benefits could start from today
      var minAge = Math.max(person.earliest, nowAge), list = [];
      if (p.stopIdx != null) {
        var a = Math.min(Math.max(p.stopIdx - person.birthIdx, minAge), 840);
        list.push({label: 'At your retirement date', age: a});
        return list;
      }
      if (minAge < person.fra) list.push({label: minAge === person.earliest ? 'Earliest (age 62)' : 'Earliest (starting next month)', age: minAge});
      list.push({label: 'Full retirement age', age: Math.max(person.fra, minAge)});
      list.push({label: 'Delayed to age 70', age: 840});
      return list;
    }

    function row(body, label, value) {
      var tr = document.createElement('tr'); tr.innerHTML = '<th scope="row"></th><td></td>';
      tr.children[0].textContent = label; tr.children[1].textContent = value; body.appendChild(tr);
    }
    function render() {
      var p = lastInputs; if (!p) return;
      var person = buildPerson(p);
      var list = scenarios(p, person).map(function (s) { var r = benefitAt(p, person, s.age); r.label = s.label; return r; });
      $('[data-ssq-report-date]').textContent = MONTHS[now.getMonth()] + ' ' + now.getDate() + ', ' + curYear;
      var recap = $('[data-ssq-recap]'); recap.innerHTML = '';
      var items = [['Date of birth', (p.dob.getMonth() + 1) + '/' + p.dob.getDate() + '/' + p.dob.getFullYear()],
        [p.working ? 'Earnings in ' + curYear : 'Last earnings (' + p.baseYear + ')', money.format(p.baseEarnings)]];
      if (p.stopIdx != null) items.push(['Retirement date', dateLabel(p.stopIdx)]);
      items.forEach(function (kv) { var d = document.createElement('div'); d.innerHTML = '<dt></dt><dd></dd>'; d.children[0].textContent = kv[0]; d.children[1].textContent = kv[1]; recap.appendChild(d); });
      $('[data-ssq-dollars-note]').textContent = p.future
        ? 'The following estimates are in inflated (future) dollars, using the 2026 Trustees Report intermediate assumptions for future wage growth and cost-of-living adjustments.'
        : 'The following estimates are in today\u2019s dollars: future wage levels and cost-of-living adjustments are held at today\u2019s values.';
      var ret = $('[data-ssq-ret-body]'); ret.innerHTML = '';
      list.forEach(function (r) { row(ret, ageLabel(r.ageMonths) + ' in ' + dateLabel(r.claimIdx), money.format(r.monthly)); });
      var fraR = benefitAt(p, person, person.fra);
      $('[data-ssq-fra]').textContent = ageLabel(person.fra);
      $('[data-ssq-aime]').textContent = money.format(fraR.aime);
      var ev = eventBenefits(p, person, curYear);
      var surv = $('[data-ssq-surv-body]'); surv.innerHTML = '';
      row(surv, 'Your child', money.format(ev.child));
      row(surv, 'Your spouse caring for your child', money.format(ev.spouseChild));
      row(surv, 'Your spouse at full retirement age', money.format(ev.spouseFra));
      row(surv, 'Family maximum', money.format(ev.familyMax));
      var ageNowMonths = curIdx - person.birthIdx;
      var recent = p.working || p.baseYear >= curYear - 5;
      $('[data-ssq-dis-table]').hidden = !(ageNowMonths < person.fra && recent);
      var dis = $('[data-ssq-dis-body]'); dis.innerHTML = '';
      row(dis, 'Your monthly benefit', money.format(ev.disability));
      renderTable(p, person, list[list.length > 1 ? list.length - 2 : 0]);
      $('[data-ssq-result]').hidden = false;
    }

    function renderTable(p, person, ref) {
      var body = $('[data-ssq-table-body]'); body.innerHTML = '';
      $('[data-ssq-table-note]').textContent = 'Earnings used for the ' + ref.label.toLowerCase() + ' estimate. Indexed to ' + (person.eligYear - 2) +
        ' wage levels (two years before the client turns 62). The 35 highest indexed years are marked.';
      ref.rows.forEach(function (r) {
        var tr = document.createElement('tr'); if (r.top) tr.className = 'is-top';
        var editable = r.year < p.baseYear;
        tr.innerHTML = '<td></td><td></td><td></td><td></td><td></td><td></td>';
        tr.children[0].textContent = r.year; tr.children[1].textContent = r.age;
        if (editable) {
          var inp = document.createElement('input'); inp.type = 'text'; inp.inputMode = 'numeric'; inp.value = money.format(r.earnings);
          inp.setAttribute('aria-label', 'Earnings for ' + r.year); inp.className = 'ssq-earn-input' + (r.kind === 'edited' ? ' is-edited' : '');
          inp.addEventListener('change', function () {
            var v = parseMoney(inp.value);
            if (inp.value.trim() === '') delete overrides[r.year]; else if (v >= 0) overrides[r.year] = Math.round(v);
            render();
          });
          tr.children[2].appendChild(inp);
        } else {
          tr.children[2].textContent = money.format(r.earnings) + (r.kind === 'projected' ? ' (projected)' : '');
        }
        tr.children[3].textContent = money.format(r.cap);
        tr.children[4].textContent = r.factor.toFixed(4);
        tr.children[5].textContent = money.format(r.indexed) + (r.top ? ' \u2713' : '');
        body.appendChild(tr);
      });
    }

    $('[data-ssq-calculate]').addEventListener('click', function () {
      var p = readInputs(); if (!p) { $('[data-ssq-result]').hidden = true; return; }
      if (lastInputs && (lastInputs.dob.getTime() !== p.dob.getTime() || lastInputs.baseYear !== p.baseYear || lastInputs.baseEarnings !== p.baseEarnings)) {
        Object.keys(overrides).forEach(function (k) { delete overrides[k]; });
      }
      lastInputs = p; render();
      $('[data-ssq-result]').scrollIntoView({block: 'nearest', behavior: 'smooth'});
    });
    root.querySelectorAll('input[name="ssq-dollars"]').forEach(function (r) { r.addEventListener('change', function () { if (lastInputs) { lastInputs.future = this.value === 'future'; render(); } }); });
    var etoggle = $('[data-ssq-earnings-toggle]');
    etoggle.addEventListener('click', function () {
      var open = $('[data-ssq-earnings]').hidden;
      $('[data-ssq-earnings]').hidden = !open; etoggle.setAttribute('aria-expanded', String(open));
      etoggle.textContent = open ? 'Hide the earnings we used' : 'See the earnings we used';
    });
    $('[data-ssq-clear-edits]').addEventListener('click', function () { Object.keys(overrides).forEach(function (k) { delete overrides[k]; }); render(); });
    $('[data-ssq-reset]').addEventListener('click', function () {
      root.querySelectorAll('input[type="text"],input[type="number"]').forEach(function (i) { i.value = ''; });
      root.querySelector('input[name="ssq-dollars"][value="today"]').checked = true;
      Object.keys(overrides).forEach(function (k) { delete overrides[k]; });
      lastInputs = null; toggleLast(); $('[data-ssq-result]').hidden = true;
      ['dob', 'earnings', 'last', 'retire'].forEach(function (n) { setError(n, ''); });
    });
  });

  // Exposed for automated checks.
  window.__ssqEngine = {buildPerson: buildPerson, benefitAt: benefitAt, bendPoints: bendPoints};
})();
