"""Public shell only. Private resource metadata is fetched after server authorization."""
def body():
    return """
<section class="agent-page" aria-labelledby="agent-title">
  <div class="container--wide agent-container">
    <div class="agent-intro">
      <div class="eyebrow">OPULENCE VENTURE GROUP · AGENT ACCESS</div>
      <h1 id="agent-title">Resources for<br>your next step.</h1>
      <p class="body-lg">One place for approved agent materials, training, and videos.</p>
    </div>
    <div id="agent-gate" class="agent-gate">
      <div class="agent-gate-heading"><span class="agent-access-tag">Agent Resources</span><h2>Enter your access code</h2>
      <p>Use the shared four-digit passcode provided by your agency leadership.</p></div>
      <form id="agent-login" novalidate>
        <label for="agent-code">Four-digit passcode</label>
        <div class="agent-code-control">
          <input id="agent-code" name="code" type="password" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" minlength="4" autocomplete="off" spellcheck="false" required aria-describedby="agent-code-help agent-login-error">
          <button id="agent-show-code" type="button" aria-label="Show passcode" aria-pressed="false">Show</button>
        </div>
        <p id="agent-code-help" class="agent-help">Access is for approved agents only. Please do not share this code outside your team.</p>
        <button class="btn btn-primary btn-block" id="agent-unlock" type="submit">Unlock Agent Resources</button>
        <p id="agent-login-error" class="agent-notice agent-error" role="alert" hidden></p>
      </form>
      <div class="agent-access-help"><h3>Need access?</h3><p>Ask your agency leader for the current code, or <a href="mailto:info@opulenceinvestments.net?subject=Agent%20Resources%20Access">contact our team</a>.</p></div>
      <noscript><p class="agent-notice agent-error">Please enable JavaScript to use the access screen.</p></noscript>
    </div>
    <section id="agent-library" class="agent-library" aria-labelledby="agent-library-title" hidden>
      <div class="agent-library-heading">
        <div><span class="agent-access-tag">Access granted</span><h2 id="agent-library-title" tabindex="-1">Your resource library</h2><p>Find the tools and training you need for your next conversation.</p></div>
        <button id="agent-signout" class="btn btn-outline" type="button">Sign out</button>
      </div>
      <div class="agent-library-tools">
        <div class="agent-search"><label for="agent-search">Search the library</label><input id="agent-search" type="search" placeholder="Search titles, topics, or descriptions" autocomplete="off"></div>
        <div class="agent-library-actions">
        <button id="fia-open" class="btn btn-primary fia-open" type="button" aria-expanded="false" aria-controls="fia-panel"><svg aria-hidden="true" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4v16h16"/><path d="M8 15l4-4 3 3 5-6"/></svg>FIA Illustration Request</button>
        <a class="btn agent-silver-btn agent-fna-open" href="financial-needs-analysis/" target="_blank" rel="noopener noreferrer"><svg aria-hidden="true" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="4" width="12" height="17" rx="2"/><path d="M9 4h6v3H9zM9 12h6M9 16h4"/></svg>Financial Needs Analysis</a>
        </div>
      </div>
      <section id="fia-panel" class="fia-panel" aria-labelledby="fia-title" hidden></section>
      <nav id="agent-category-tiles" class="agent-category-tiles" aria-label="Browse by category"><button type="button" class="agent-category-tile" data-resource-filter="video" aria-pressed="false"><img src="assets/images/agent-categories/financial-concepts.webp" alt="" width="800" height="450" decoding="async"><span class="agent-category-body"><span class="agent-category-title">Financial Concepts</span><span class="agent-category-desc">Narrated explainer videos</span><span class="agent-category-count" id="agent-category-count-video"></span></span></button><button type="button" class="agent-category-tile" data-resource-filter="material" aria-pressed="false"><img src="assets/images/agent-categories/pdf-materials.webp" alt="" width="800" height="450" decoding="async"><span class="agent-category-body"><span class="agent-category-title">PDF Materials</span><span class="agent-category-desc">Client education and agent guides</span><span class="agent-category-count" id="agent-category-count-material"></span></span></button><button type="button" class="agent-category-tile" data-resource-filter="calculator" aria-pressed="false"><img src="assets/images/agent-categories/calculators.webp" alt="" width="800" height="450" decoding="async"><span class="agent-category-body"><span class="agent-category-title">Calculators</span><span class="agent-category-desc">Planning tools for client conversations</span><span class="agent-category-count" id="agent-category-count-calculator"></span></span></button><button type="button" class="agent-category-tile" data-resource-filter="presentation" aria-pressed="false"><img src="assets/images/agent-categories/presentations.webp" alt="" width="800" height="450" decoding="async"><span class="agent-category-body"><span class="agent-category-title">Presentations</span><span class="agent-category-desc">Agent training and client decks</span><span class="agent-category-count" id="agent-category-count-presentation"></span></span></button><button type="button" class="agent-category-tile" data-resource-filter="training" aria-pressed="false"><img src="assets/images/agent-categories/closers-corner.webp" alt="" width="800" height="450" decoding="async"><span class="agent-category-body"><span class="agent-category-title">Closers Corner</span><span class="agent-category-desc">Objection responses and field guides</span><span class="agent-category-count" id="agent-category-count-training"></span></span></button></nav>
      <div id="agent-category-bar" class="agent-category-bar" hidden><button id="agent-category-back" type="button" class="btn btn-outline">&larr; All categories</button></div>
      <p id="agent-resource-count" class="agent-help" role="status" aria-live="polite"></p>
      <section id="agent-video-section" class="agent-resource-section" aria-labelledby="agent-video-title" hidden><div class="agent-resource-section-head"><h3 id="agent-video-title">Financial Concepts</h3><span id="agent-video-count" class="agent-resource-section-count"></span></div><div id="agent-video-grid" class="agent-resource-grid"></div></section>
      <section id="agent-material-section" class="agent-resource-section" aria-labelledby="agent-material-title" hidden><div class="agent-resource-section-head"><h3 id="agent-material-title">PDF Materials</h3><span id="agent-material-count" class="agent-resource-section-count"></span></div><div id="agent-material-grid" class="agent-resource-grid"></div></section>
      <section id="agent-presentation-section" class="agent-resource-section" aria-labelledby="agent-presentation-title" hidden><div class="agent-resource-section-head"><h3 id="agent-presentation-title">Presentations</h3><span id="agent-presentation-count" class="agent-resource-section-count"></span></div><p class="agent-help agent-presentation-note">Each deck opens in Google Drive. If you see Request access, ask Frank to share the deck with your Google account.</p><div id="agent-presentation-grid" class="agent-resource-grid"></div></section>
      <section id="agent-training-section" class="agent-resource-section" aria-labelledby="agent-training-title" hidden><div class="agent-resource-section-head"><h3 id="agent-training-title">Closers Corner</h3><span id="agent-training-count" class="agent-resource-section-count"></span></div><div id="agent-training-grid" class="agent-resource-grid"></div></section>
      <section id="agent-calculator-section" class="agent-resource-section" aria-labelledby="agent-calculator-title" hidden><div class="agent-resource-section-head"><h3 id="agent-calculator-title">Calculators</h3><span id="agent-calculator-count" class="agent-resource-section-count"></span></div><div id="agent-calculator-grid" class="agent-resource-grid">
<article class="agent-resource-card agent-resource-embedded agent-calc-card" data-calc-card data-calc-id="roth-conversion" data-calc-search="Roth Conversion Calculator Retirement Planning Build a ten-year Roth conversion plan that shows tax brackets, IRMAA Medicare thresholds and the long-term tax picture. calculator">
<button type="button" class="agent-thumb agent-thumb--calc has-image" aria-label="Open Roth Conversion Calculator" data-calc-open-thumb><img src="assets/images/agent-calculators/roth-conversion.webp" alt="" decoding="async" loading="lazy" width="640" height="360"></button>
<span class="agent-access-tag">Calculator · Retirement Planning</span><h3>Roth Conversion Calculator</h3><p>Build a ten-year Roth conversion plan that shows tax brackets, IRMAA Medicare thresholds and the long-term tax picture.</p>
<button type="button" class="btn btn-outline agent-load" data-calc-open>Open calculator</button>
<button type="button" class="btn btn-outline agent-media-close" data-calc-close hidden>Close</button>
<div class="agent-calc-mount" data-calc-mount hidden><p class="agent-calc-open-full"><a href="calculators/roth-conversion/index.html" target="_blank" rel="noopener">Open calculator in a full window</a></p><div data-agent-roth-mount></div></div>
</article>
<article class="agent-resource-card agent-resource-embedded agent-calc-card" data-calc-card data-calc-id="financial-independence" data-calc-search="Financial Independence Number Retirement Planning Estimate the investment balance needed to support a desired retirement income and see how a current savings plan is tracking. calculator">
<button type="button" class="agent-thumb agent-thumb--calc has-image" aria-label="Open Financial Independence Number" data-calc-open-thumb><img src="assets/images/agent-calculators/financial-independence.webp" alt="" decoding="async" loading="lazy" width="640" height="360"></button>
<span class="agent-access-tag">Calculator · Retirement Planning</span><h3>Financial Independence Number</h3><p>Estimate the investment balance needed to support a desired retirement income and see how a current savings plan is tracking.</p>
<button type="button" class="btn btn-outline agent-load" data-calc-open>Open calculator</button>
<button type="button" class="btn btn-outline agent-media-close" data-calc-close hidden>Close</button>
<div class="agent-calc-mount" data-calc-mount hidden><div class="mini-calc" data-fin-calculator>
  <p class="mini-calc-label">Estimate your Financial Independence Number</p>
  <div class="form-grid form-grid--2">
    <div class="field">
      <label for="fin-current-age">Current Age</label>
      <input type="number" id="fin-current-age" min="0" max="100" step="1" placeholder="e.g. 45" inputmode="numeric" />
    </div>
    <div class="field" data-fin-field="retirement-age">
      <label for="fin-retirement-age">Desired Retirement Age</label>
      <input type="number" id="fin-retirement-age" min="0" max="100" step="1" placeholder="e.g. 65" inputmode="numeric" />
      <small class="error">Retirement age must be greater than your current age.</small>
    </div>
    <div class="field">
      <label for="fin-income">Desired Annual Income in Retirement</label>
      <input type="number" id="fin-income" min="0" step="1000" placeholder="e.g. 100000" inputmode="numeric" />
    </div>
    <div class="field">
      <label for="fin-savings">Current Investment &amp; Retirement Savings</label>
      <input type="number" id="fin-savings" min="0" step="1000" placeholder="e.g. 250000" inputmode="numeric" />
    </div>
    <div class="field">
      <label for="fin-monthly-savings">Amount You're Currently Saving Each Month</label>
      <input type="number" id="fin-monthly-savings" min="0" step="50" placeholder="e.g. 1500" inputmode="numeric" />
    </div>
    <div class="field">
      <label for="fin-return-rate">Expected Average Annual Rate of Return (%)</label>
      <input type="number" id="fin-return-rate" min="0" max="20" step="0.1" placeholder="e.g. 6" inputmode="decimal" />
    </div>
  </div>
  <button type="button" class="btn btn-primary" style="margin-top:var(--space-6);" data-fin-calculate>Calculate My Number</button>
  <div class="mini-calc-result" data-fin-result hidden>
    <div class="mini-calc-result-grid">
      <div class="mini-calc-result-tile">
        <span class="mini-calc-result-figure" data-fin-out-number>&mdash;</span>
        <span class="mini-calc-result-caption">Your Financial Independence Number (desired income &times; 25)</span>
      </div>
      <div class="mini-calc-result-tile">
        <span class="mini-calc-result-figure" data-fin-out-projected>&mdash;</span>
        <span class="mini-calc-result-caption">Projected balance at retirement based on your current plan</span>
      </div>
      <div class="mini-calc-result-tile">
        <span class="mini-calc-result-figure" data-fin-out-progress>&mdash;</span>
        <span class="mini-calc-result-caption">Projected progress toward your number</span>
      </div>
      <div class="mini-calc-result-tile">
        <span class="mini-calc-result-figure" data-fin-out-additional>&mdash;</span>
        <span class="mini-calc-result-caption">Additional monthly savings that may help close the gap by retirement</span>
      </div>
    </div>
  </div>
  <p class="mini-calc-note">This estimate uses a common guideline (desired annual income &times; 25, based on an approximate 4% withdrawal rate) and a simplified compounding projection based on the figures you enter. It does not account for taxes, inflation, Social Security, pensions, investment fees, or market volatility, and actual results will vary based on individual circumstances. This is an educational estimate only, not individualized investment, tax, or financial advice &mdash; we recommend reviewing your specific situation with a qualified financial professional.</p>
</div></div>
</article>
<article class="agent-resource-card agent-resource-embedded agent-calc-card" data-calc-card data-calc-id="dime" data-calc-search="DIME Life Insurance Needs Life Insurance Estimate how much life insurance a client may need by adding Debt, Income, Mortgage and Education or final expenses. calculator">
<button type="button" class="agent-thumb agent-thumb--calc has-image" aria-label="Open DIME Life Insurance Needs" data-calc-open-thumb><img src="assets/images/agent-calculators/dime.webp" alt="" decoding="async" loading="lazy" width="640" height="360"></button>
<span class="agent-access-tag">Calculator · Life Insurance</span><h3>DIME Life Insurance Needs</h3><p>Estimate how much life insurance a client may need by adding Debt, Income, Mortgage and Education or final expenses.</p>
<button type="button" class="btn btn-outline agent-load" data-calc-open>Open calculator</button>
<button type="button" class="btn btn-outline agent-media-close" data-calc-close hidden>Close</button>
<div class="agent-calc-mount" data-calc-mount hidden><div class="mini-calc" data-dime-calculator>
  <p class="mini-calc-label">Estimate a potential life insurance coverage amount</p>
  <div class="form-grid form-grid--2">
    <div class="field">
      <label for="dime-debt">Outstanding Debt (not including mortgage)</label>
      <input type="number" id="dime-debt" min="0" step="500" placeholder="e.g. 25000" inputmode="numeric" />
    </div>
    <div class="field">
      <label for="dime-income">Annual Income to Replace</label>
      <input type="number" id="dime-income" min="0" step="1000" placeholder="e.g. 80000" inputmode="numeric" />
    </div>
    <div class="field">
      <label for="dime-mortgage">Remaining Mortgage Balance</label>
      <input type="number" id="dime-mortgage" min="0" step="1000" placeholder="e.g. 250000" inputmode="numeric" />
    </div>
    <div class="field">
      <label for="dime-education">Future Education Costs &amp; Final Expenses</label>
      <input type="number" id="dime-education" min="0" step="1000" placeholder="e.g. 60000" inputmode="numeric" />
    </div>
  </div>
  <div class="form-grid form-grid--2" style="margin-top:var(--space-6);align-items:start;">
    <button type="button" class="btn btn-primary" data-dime-calculate>Estimate My Coverage Need</button>
    <a class="btn btn-outline" href="https://agents.ethoslife.com/invite/5a8ff" target="_blank" rel="noopener noreferrer">Get Approved Instantly</a>
  </div>
  <div class="mini-calc-result" data-dime-result hidden>
    <div class="mini-calc-result-grid">
      <div class="mini-calc-result-tile">
        <span class="mini-calc-result-figure" data-dime-out-total>&mdash;</span>
        <span class="mini-calc-result-caption">Total estimated life insurance need (Debt + Income &times;10 + Mortgage + Education/Expenses)</span>
      </div>
    </div>
  </div>
  <p class="mini-calc-note">DIME is an educational framework that adds together your outstanding <strong>D</strong>ebt, ten times your annual <strong>I</strong>ncome, your remaining <strong>M</strong>ortgage balance, and future <strong>E</strong>ducation or final expenses to arrive at a simplified estimate. It does not account for life insurance coverage or savings you may already have, other income sources, health factors, inflation, or your broader financial plan, and actual needs vary by individual circumstances. This is an educational estimate only, not individualized insurance or financial advice &mdash; we recommend reviewing your specific situation with a qualified, licensed insurance professional.</p>
</div></div>
</article>
<article class="agent-resource-card agent-resource-embedded agent-calc-card" data-calc-card data-calc-id="rmd" data-calc-search="RMD Calculator Retirement Planning Project the starting age, first year and estimated amounts of Required Minimum Distributions from a birth year and account balance. calculator">
<button type="button" class="agent-thumb agent-thumb--calc has-image" aria-label="Open RMD Calculator" data-calc-open-thumb><img src="assets/images/agent-calculators/rmd.webp" alt="" decoding="async" loading="lazy" width="640" height="360"></button>
<span class="agent-access-tag">Calculator · Retirement Planning</span><h3>RMD Calculator</h3><p>Project the starting age, first year and estimated amounts of Required Minimum Distributions from a birth year and account balance.</p>
<button type="button" class="btn btn-outline agent-load" data-calc-open>Open calculator</button>
<button type="button" class="btn btn-outline agent-media-close" data-calc-close hidden>Close</button>
<div class="agent-calc-mount" data-calc-mount hidden><div class="rmd-projector" data-rmd-projector>
  <p class="mini-calc-label">Required Minimum Distribution Calculator</p>
  <p class="rmd-projector-desc">Estimate your future Required Minimum Distributions and see how your retirement account may grow over time based on an assumed rate of return.</p>

  <div class="form-grid form-grid--3">
    <div class="field" data-rmd-field="birthYear">
      <label for="rmd-birth-year">Birth Year</label>
      <input type="number" id="rmd-birth-year" inputmode="numeric" placeholder="e.g. 1958" min="1920" max="2015" step="1" />
      <small class="error" data-rmd-error-for="birthYear">Please enter a valid birth year.</small>
    </div>
    <div class="field" data-rmd-field="balance">
      <label for="rmd-balance-2">Current Retirement Account Balance</label>
      <input type="text" id="rmd-balance-2" inputmode="decimal" placeholder="$500,000" />
      <small class="error" data-rmd-error-for="balance">Please enter a valid, non-negative account balance.</small>
    </div>
    <div class="field" data-rmd-field="rate">
      <label for="rmd-rate">Assumed Annual Rate of Return</label>
      <div class="rmd-rate-field">
        <input type="number" id="rmd-rate" inputmode="decimal" value="7" min="-20" max="20" step="0.1" />
        <span class="rmd-rate-suffix">%</span>
      </div>
      <small class="error" data-rmd-error-for="rate">Please enter a rate of return between -20% and 20%.</small>
      <small class="rmd-inline-note">Illustrative only. Investment returns are not guaranteed.</small>
    </div>
  </div>

  <p class="rmd-inline-note" style="margin-top:var(--space-5);">For illustration purposes only &mdash; calculations are estimates and may not reflect your actual RMD.</p>

  <div class="rmd-projector-actions">
    <button type="button" class="btn btn-primary" data-rmd-calculate>Calculate My RMD Projection</button>
    <button type="button" class="btn btn-outline" data-rmd-reset>Reset Calculator</button>
  </div>

  <div class="rmd-projector-result" data-rmd-result hidden>
    <div class="mini-calc-result-grid rmd-summary-grid">
      <div class="mini-calc-result-tile">
        <span class="mini-calc-result-figure" data-rmd-out-current-age>&mdash;</span>
        <span class="mini-calc-result-caption">Current age</span>
      </div>
      <div class="mini-calc-result-tile">
        <span class="mini-calc-result-figure" data-rmd-out-start-age>&mdash;</span>
        <span class="mini-calc-result-caption">Estimated RMD starting age</span>
      </div>
      <div class="mini-calc-result-tile">
        <span class="mini-calc-result-figure" data-rmd-out-first-year>&mdash;</span>
        <span class="mini-calc-result-caption">Estimated first RMD year</span>
      </div>
      <div class="mini-calc-result-tile">
        <span class="mini-calc-result-figure" data-rmd-out-balance-at-start>&mdash;</span>
        <span class="mini-calc-result-caption">Estimated account value when RMDs begin</span>
      </div>
      <div class="mini-calc-result-tile">
        <span class="mini-calc-result-figure" data-rmd-out-first-amount>&mdash;</span>
        <span class="mini-calc-result-caption">Estimated first-year RMD</span>
      </div>
    </div>

    <div class="rmd-chart-wrap">
      <canvas data-rmd-chart height="260"></canvas>
    </div>

    <div class="rmd-table-wrap">
      <table class="rmd-table" data-rmd-table>
        <thead>
          <tr>
            <th>Year</th>
            <th>Age</th>
            <th>Beginning Balance</th>
            <th>Estimated Growth</th>
            <th>Estimated RMD</th>
            <th>Ending Balance</th>
          </tr>
        </thead>
        <tbody data-rmd-table-body></tbody>
      </table>
    </div>
  </div>

  <p class="mini-calc-note">This calculator is for educational and illustrative purposes only and does not constitute tax, legal, investment, or financial advice. Actual Required Minimum Distributions are generally based on the applicable IRS rules, life expectancy factors, and the value of retirement accounts as of December 31 of the prior year. Tax laws and RMD rules may change. Investment returns are not guaranteed, and actual results will vary. Please consult with a qualified tax, legal, financial, or investment professional regarding your individual situation. All calculations are performed in your browser &mdash; no financial information you enter here is stored or transmitted.</p>
</div></div>
</article>
<article class="agent-resource-card agent-resource-embedded agent-calc-card" data-calc-card data-calc-id="ss-quick-calc" data-calc-search="Social Security Quick Estimate Retirement Planning SSA Quick Calculator Estimate a client's Social Security retirement benefit at 62, full retirement age and 70 from date of birth and this year's earnings, using SSA's Quick Calculator method. calculator benefits claiming age">
<button type="button" class="agent-thumb agent-thumb--calc has-image" aria-label="Open Social Security Quick Estimate" data-calc-open-thumb><img src="assets/images/agent-calculators/ss-quick-calc.webp" alt="" decoding="async" loading="lazy" width="640" height="360"></button>
<span class="agent-access-tag">Calculator · Retirement Planning</span><h3>Social Security Quick Estimate</h3><p>Estimate a client&rsquo;s retirement benefit at 62, full retirement age and 70 from a birth date and this year&rsquo;s earnings, using SSA&rsquo;s Quick Calculator method.</p>
<button type="button" class="btn btn-outline agent-load" data-calc-open>Open calculator</button>
<button type="button" class="btn btn-outline agent-media-close" data-calc-close hidden>Close</button>
<div class="agent-calc-mount" data-calc-mount hidden><div class="mini-calc ssq" data-ssq-calculator>
  <p class="mini-calc-label">Social Security Quick Estimate</p>
  <p class="ssq-desc">A rough estimate of a client&rsquo;s retirement benefit. Like SSA&rsquo;s Quick Calculator, it does not access an earnings record; it estimates past earnings from the figure you enter.</p>

  <div class="ssq-form">
    <div class="field ssq-field-dob" data-ssq-field="dob">
      <label for="ssq-dob-m">Date of birth</label>
      <div class="ssq-dob">
        <input type="text" id="ssq-dob-m" maxlength="2" pattern="[0-9]*" data-ssq-digits="2" autocomplete="off" inputmode="numeric" placeholder="MM" min="1" max="12" aria-label="Birth month">
        <span aria-hidden="true">/</span>
        <input type="text" id="ssq-dob-d" maxlength="2" pattern="[0-9]*" data-ssq-digits="2" autocomplete="off" inputmode="numeric" placeholder="DD" min="1" max="31" aria-label="Birth day">
        <span aria-hidden="true">/</span>
        <input type="text" id="ssq-dob-y" maxlength="4" pattern="[0-9]*" data-ssq-digits="4" autocomplete="off" inputmode="numeric" placeholder="YYYY" min="1955" max="2010" aria-label="Birth year" class="ssq-dob-year">
      </div>
      <small class="error">Enter a valid date of birth.</small>
    </div>
    <div class="field" data-ssq-field="earnings">
      <label for="ssq-earnings">Earnings in <span data-ssq-year-label>this year</span></label>
      <input type="text" id="ssq-earnings" inputmode="decimal" placeholder="$60,000">
      <small class="ssq-hint">Must be earnings covered by Social Security. Enter 0 if retired.</small>
      <small class="error">Enter this year&rsquo;s earnings.</small>
    </div>
  </div>

  <div class="ssq-sub" data-ssq-last-wrap hidden>
    <p class="ssq-sub-title">Already retired? Enter the last year with covered earnings.</p>
    <div class="ssq-row" data-ssq-field="last">
      <div class="field"><label for="ssq-last-year">Year</label><input type="text" id="ssq-last-year" maxlength="4" pattern="[0-9]*" data-ssq-digits="4" autocomplete="off" inputmode="numeric" placeholder="2022"></div>
      <div class="field"><label for="ssq-last-earnings">Earnings that year</label><input type="text" id="ssq-last-earnings" inputmode="decimal" placeholder="$55,000"></div>
      <small class="error">Enter the last year and earnings.</small>
    </div>
  </div>

  <details class="ssq-options">
    <summary>Options: retirement date and dollars</summary>
    <div class="ssq-options-body">
      <div class="ssq-row" data-ssq-field="retire">
        <div class="field"><label for="ssq-ret-m">Planned retirement month</label><input type="text" id="ssq-ret-m" maxlength="2" pattern="[0-9]*" data-ssq-digits="2" autocomplete="off" inputmode="numeric" placeholder="MM" min="1" max="12"></div>
        <div class="field"><label for="ssq-ret-y">Year</label><input type="text" id="ssq-ret-y" maxlength="4" pattern="[0-9]*" data-ssq-digits="4" autocomplete="off" inputmode="numeric" placeholder="YYYY"></div>
        <small class="ssq-hint">The month the client stops working and benefits begin. Leave blank to compare 62, full retirement age and 70.</small>
        <small class="error">Enter a valid future month and year.</small>
      </div>
      <fieldset class="ssq-dollars">
        <legend>Show estimates in</legend>
        <label><input type="radio" name="ssq-dollars" value="today" checked> Today&rsquo;s dollars</label>
        <label><input type="radio" name="ssq-dollars" value="future"> Inflated (future) dollars</label>
      </fieldset> 
    </div>
  </details>

  <div class="rmd-projector-actions">
    <button type="button" class="btn btn-primary" data-ssq-calculate>Estimate benefits</button>
    <button type="button" class="btn btn-outline" data-ssq-reset>Reset</button>
  </div>

  <div class="ssq-result" data-ssq-result hidden>
    <div class="ssq-report">
      <div class="ssq-report-head"><h4>Estimated Social Security Benefit</h4><span class="ssq-report-date" data-ssq-report-date></span></div>
      <dl class="ssq-recap" data-ssq-recap></dl>
      <p class="ssq-report-note" data-ssq-dollars-note></p>
      <table class="ssq-report-table">
        <caption>Retirement</caption>
        <thead><tr><th scope="col">Retirement age</th><th scope="col">Monthly benefit amount</th></tr></thead>
        <tbody data-ssq-ret-body></tbody>
      </table>
      <p class="ssq-report-note">Assumes the client keeps working until benefits begin. Full retirement age: <strong data-ssq-fra></strong>. Benefit at full retirement age (PIA) is based on average indexed monthly earnings (AIME) of <strong data-ssq-aime></strong>.</p>
      <button type="button" class="btn btn-outline ssq-earnings-btn" data-ssq-earnings-toggle aria-expanded="false">See the earnings we used</button>
      <div class="ssq-earnings" data-ssq-earnings hidden>
        <p class="ssq-hint" data-ssq-table-note></p>
        <p class="ssq-hint">Type a client&rsquo;s actual earnings from their Social Security statement into any past year to refine the estimate. <button type="button" class="ssq-link" data-ssq-clear-edits>Clear my edits</button></p>
        <div class="rmd-table-wrap"><table class="rmd-table ssq-table"><thead><tr><th>Year</th><th>Age</th><th>Earnings</th><th>Taxable max</th><th>Index factor</th><th>Indexed</th></tr></thead><tbody data-ssq-table-body></tbody></table></div>
      </div>
      <table class="ssq-report-table" data-ssq-surv-table>
        <caption>Survivors <span>If the client dies this year, certain family members may qualify for these benefits:</span></caption>
        <thead><tr><th scope="col">Survivor</th><th scope="col">Monthly benefit amount</th></tr></thead>
        <tbody data-ssq-surv-body></tbody>
      </table>
      <table class="ssq-report-table" data-ssq-dis-table>
        <caption>Disability <span>If the client became disabled right now:</span></caption>
        <thead><tr><th scope="col">Benefit</th><th scope="col">Monthly benefit amount</th></tr></thead>
        <tbody data-ssq-dis-body></tbody>
      </table>
      <p class="ssq-report-note">Benefit estimates depend on the client&rsquo;s date of birth and earnings history. Because this estimate does not use an actual earnings record, figures are rough and may differ from the client&rsquo;s Social Security Statement.</p>
    </div>
  </div>

  <div class="ssq-sources">
    <p class="ssq-sources-title">Method and sources</p>
    <p>Method modeled on the <a href="https://www.ssa.gov/OACT/quickcalc/" target="_blank" rel="noopener">SSA Quick Calculator</a>, which estimates past earnings from the latest earnings, the national average wage index and a 2% relative growth factor (<a href="https://www.ssa.gov/OACT/quickcalc/faqs.html" target="_blank" rel="noopener">SSA Quick Calculator FAQ</a>). Program figures come from SSA&rsquo;s <a href="https://www.ssa.gov/oact/cola/AWI.html" target="_blank" rel="noopener">national average wage index</a>, <a href="https://www.ssa.gov/oact/cola/cbb.html" target="_blank" rel="noopener">taxable maximums</a>, <a href="https://www.ssa.gov/OACT/COLA/bendpoints.html" target="_blank" rel="noopener">PIA bend points</a>, <a href="https://www.ssa.gov/oact/cola/colaseries.html" target="_blank" rel="noopener">cost-of-living adjustments</a> and <a href="https://ssa.gov/OACT/quickcalc/early_late.html" target="_blank" rel="noopener">early and delayed retirement rules</a>. Future-dollar estimates use the <a href="https://www.ssa.gov/oact/TR/TRassum.html" target="_blank" rel="noopener">2026 Trustees Report intermediate assumptions</a>.</p>
    <p><a class="ssq-official" href="https://www.ssa.gov/OACT/quickcalc/" target="_blank" rel="noopener">Open the official SSA Quick Calculator &rarr;</a></p>
  </div>

  <p class="mini-calc-note">For educational and illustrative purposes only. This is not an official Social Security Administration estimate and is not affiliated with or endorsed by SSA. Estimates are rough: they assume the client has enough work credits, that all past work was covered by Social Security and that the client keeps working until benefits begin. Actual benefits depend on the client&rsquo;s full earnings record and future law changes. Clients can get their personal estimate at <a href="https://www.ssa.gov/myaccount/" target="_blank" rel="noopener">my Social Security</a>. All calculations run in your browser &mdash; nothing you enter is stored or transmitted.</p>
</div></div>
</article>
</div></section>
      <div id="agent-empty" class="agent-empty" hidden><span class="agent-access-tag">Library updates</span><h3 id="agent-empty-title">Your library is ready to grow.</h3><p id="agent-empty-description">Approved materials and training videos will appear here as they are added. Check back with your agency leader for the first resources.</p></div>
      <p class="agent-session-note">One sign-in opens every Agent Resources page for up to two hours. Sign out when you finish, especially on a shared computer.</p>
    </section>
    <p id="agent-session-status" class="agent-help" role="status" aria-live="polite"></p>
  </div>
</section>
<script src="agent-resources.js?v=20261229r" defer></script>
<script src="ss-quick-calc.js" defer></script>
"""


def item_body():
    """Shell for a single resource on its own page. The item is chosen by ?id= after sign-in."""
    full=body()
    gate=full[full.index('    <div id="agent-gate"'):full.index('    <section id="agent-library"')]
    return """
<section class="agent-page agent-item-page" aria-labelledby="agent-title">
  <div class="container--wide agent-container">
    <div class="agent-intro">
      <div class="eyebrow">OPULENCE VENTURE GROUP · AGENT ACCESS</div>
      <h1 id="agent-title">Agent Resources</h1>
    </div>
""" + gate + """    <section id="agent-item" class="agent-library agent-item" aria-label="Resource" hidden>
      <div class="agent-item-bar">
        <a id="agent-item-back" class="btn btn-outline" href="agent-resources.html">&larr; Back to library</a>
        <button id="agent-signout" class="btn btn-outline" type="button">Sign out</button>
      </div>
      <div id="agent-item-mount" class="agent-item-mount"></div>
      <p class="agent-session-note">One sign-in opens every Agent Resources page for up to two hours. Sign out when you finish, especially on a shared computer.</p>
    </section>
    <p id="agent-session-status" class="agent-help" role="status" aria-live="polite"></p>
  </div>
</section>
<script src="agent-resources.js?v=20261229r" defer></script>
"""
