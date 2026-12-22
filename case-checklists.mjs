// Suggested case documents for each Area of Need on the Agent Discovery Form.
// Used by the agent confirmation email (api/discovery.mjs) and the upload page
// (case-upload.html). Keys must match the form's checkbox values exactly.
export const CASE_CHECKLISTS = {
  'Business Succession or Exit Planning': [
    'Operating agreement, partnership agreement or bylaws',
    'Any existing buy-sell agreement',
    'Last 2–3 years of business tax returns',
    'Ownership breakdown (who owns what percentage)',
    'Current life or disability policies on the owners',
  ],
  'Business Valuation': [
    'Last 3 years of business tax returns',
    'Profit and loss statements and balance sheets, plus year-to-date',
    'Any prior valuation or appraisal',
    'Loan and debt statements',
    'List of major assets, equipment and real estate',
  ],
  'Estate Planning & Wealth Transfer': [
    'Current will or trust documents',
    'List of assets and net worth',
    'Life insurance policies and beneficiary designations',
    'Real estate holdings',
    'Most recent personal tax return',
  ],
  'Tax Reduction / Tax Deferral Strategies': [
    'Last 2 years of personal tax returns',
    'Business tax returns, if the client owns a business',
    'W-2, 1099 or K-1 forms',
    'Current retirement plan statements',
  ],
  'Retirement Income Optimization': [
    '401(k), IRA and pension statements',
    'Social Security statement from ssa.gov',
    'Annuity and life insurance statements',
    'Estimated monthly expenses in retirement',
    'Most recent tax return',
  ],
  'Premium Financing / Large Life Insurance Cases': [
    'Personal financial statement showing net worth',
    'Last 2 years of personal and business tax returns',
    'Bank and brokerage statements showing liquidity',
    'Statements for any policies already in force',
    'Any prior underwriting information',
  ],
  'Executive Benefits or Key Person Planning': [
    'List of key employees with roles, ages and pay',
    'Business financial statements',
    'Existing bonus, deferred compensation or benefit plan documents',
    'Current key-person policies',
  ],
  'Prime Corporate Services (Entity Creation, Estate Planning, Corporate Credit, Tax Services)': [
    'Entity documents, such as articles and the EIN letter',
    'Recent business and personal tax returns',
    'Existing estate documents',
    'Current business credit lines, if credit help is needed',
  ],
  // Financial Needs Analysis (client intake): not a Discovery Form checkbox.
  'Financial Needs Analysis': [
    'Most recent personal tax return (last 1–2 years)',
    'Recent pay stubs or other proof of income',
    'Bank, brokerage and investment account statements',
    '401(k), IRA, Roth IRA and pension statements',
    'Current life, disability and long-term care insurance policies',
    'Social Security statement from ssa.gov',
    'Mortgage and loan statements',
    'Will or trust documents, if any',
  ],
  'Business Owner Documents': [
    'Last 2 years of business tax returns',
    'Operating agreement, partnership agreement or bylaws',
    'Any existing buy-sell agreement',
  ],
  'Preventative Care Benefits Program (FICA Tax Reduction)': [
    'Employee census: headcount, wages and ages',
    'Recent payroll report and the name of the payroll provider',
    'Summary of current health benefits',
    'Most recent quarterly payroll tax form (Form 941)',
  ],
};

// Combined checklist for the selected areas, in form order, without duplicates.
export function checklistFor(areas) {
  const seen = new Set();
  const groups = [];
  for (const area of areas || []) {
    const items = (CASE_CHECKLISTS[area] || []).filter((item) => {
      const key = item.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    if (items.length) groups.push({ area, items });
  }
  return groups;
}
