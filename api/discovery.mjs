/**
 * POST /api/discovery — Agent Discovery Form handler
 *
 * Emails the submitted case to the Advance Planning Division inbox, then sends the
 * agent a confirmation with the case summary (and the booking link for 0-3 month cases).
 *
 * Required environment variable (set in Vercel → Settings → Environment Variables):
 *   RESEND_API_KEY   API key from resend.com
 *
 * Optional environment variables:
 *   MAIL_FROM        Sender, e.g. "Opulence Venture Group <no-reply@opulenceventuregroup.com>"
 *                    Defaults to Resend's shared testing sender until the domain is verified.
 *   NOTIFY_TO        Where submissions are delivered. Defaults to info@opulenceinvestments.net.
 *   RESEND_TO        Office addresses that always receive their copy through Resend, even when
 *                    CASE_EMAIL_VIA is "gmail". Defaults to info@opulenceinvestments.net.
 *
 * Case documents (optional; see api/CASE-DOCUMENTS-SETUP.md):
 *   CASE_SCRIPT_URL     Google Apps Script web app that creates the case folder in Google Drive,
 *                       saves uploads and sends Gmail notices.
 *   CASE_SCRIPT_SECRET  Shared secret, identical to CONFIG.SECRET in the Apps Script project.
 *   CASE_EMAIL_VIA      "gmail" sends both emails from the Apps Script Gmail account;
 *                       "resend" (default when RESEND_API_KEY is set) keeps Resend.
 *   SITE_URL            Public site address for upload links. Defaults to the request host.
 *   CASE_LINK_DAYS      Days an upload link stays valid. Defaults to 30.
 */

import { createHmac } from 'node:crypto';
import { checklistFor } from '../case-checklists.mjs';

const RESEND_ENDPOINT = 'https://api.resend.com/emails';
const BOOKING_URL = 'https://calendly.com/apdivision/free-consultation';

const NAVY = '#0f1e2e';
const BLUE = '#1f5c8c';
const BORDER = '#c9d6e2';
const MUTED = '#4b5d6f';

const REQUIRED_FIELDS = [
  'agentFirst',
  'agentLast',
  'agentEmail',
  'agentPhone',
  'agentState',
  'emdFirst',
  'clientName',
  'clientType',
  'clientState',
  'stage',
  'advisor',
  'discussed',
  'priorBusiness',
  'outcome',
  'relationship',
];

function esc(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function clean(value, max = 4000) {
  return String(value == null ? '' : value).trim().slice(0, max);
}

function row(label, value) {
  return `<tr>
    <td style="padding:8px 14px;border-bottom:1px solid ${BORDER};font:600 12px/1.5 Arial,sans-serif;color:${NAVY};white-space:nowrap;vertical-align:top;">${esc(label)}</td>
    <td style="padding:8px 14px;border-bottom:1px solid ${BORDER};font:400 13px/1.6 Arial,sans-serif;color:${MUTED};">${esc(value || '—').replace(/\n/g, '<br />')}</td>
  </tr>`;
}

function sectionHeader(title) {
  return `<tr><td colspan="2" style="padding:16px 14px 6px;font:600 11px/1.4 Arial,sans-serif;letter-spacing:.11em;text-transform:uppercase;color:${BLUE};">${esc(title)}</td></tr>`;
}

function internalHtml(d, folderUrl) {
  const agent = `${d.agentFirst} ${d.agentLast}`.trim();
  const emd = `${d.emdFirst} ${d.emdLast}`.trim();
  return `<!DOCTYPE html><html><body style="margin:0;padding:24px;background:#f5f8fb;">
  <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;max-width:640px;margin:0 auto;background:#ffffff;border:1px solid ${BORDER};border-radius:4px;">
    <tr><td style="padding:22px 24px;background:${NAVY};">
      <div style="font:600 10px/1.4 Arial,sans-serif;letter-spacing:.17em;text-transform:uppercase;color:#a9bdd6;">Advance Planning Division</div>
      <div style="font:400 20px/1.3 Georgia,serif;color:#ffffff;padding-top:6px;">New Agent Discovery Form</div>
    </td></tr>
    <tr><td style="padding:18px 24px 6px;font:400 13px/1.6 Arial,sans-serif;color:${MUTED};">
      <strong style="color:${NAVY};">${esc(d.clientName)}</strong> &middot; ${esc(d.clientType)} &middot; submitted by ${esc(agent)}
    </td></tr>
    <tr><td style="padding:0 10px 20px;">
      <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;">
        ${sectionHeader('Agent')}
        ${row('Name', agent)}
        ${row('Email', d.agentEmail)}
        ${row('Phone', d.agentPhone)}
        ${row('State', d.agentState)}
        ${row('EMD', emd)}
        ${sectionHeader('Client Profile')}
        ${row('Client', d.clientName)}
        ${row('Who is the client', d.clientType)}
        ${row('State', d.clientState)}
        ${row('Net worth', d.netWorth)}
        ${row('Income range', d.income)}
        ${sectionHeader('Case Type / Area of Need')}
        ${row('Areas', (d.needs || []).join('\n'))}
        ${sectionHeader('Readiness & Engagement')}
        ${row('Stage', d.stage)}
        ${row('Advisor involved', d.advisor)}
        ${row('Timeframe', d.timeframe)}
        ${sectionHeader('Expectations')}
        ${row('Concepts discussed', d.discussed)}
        ${row('Prior GFI business', d.priorBusiness)}
        ${row('Desired outcome', d.outcome)}
        ${row('Relationship', d.relationship)}
        ${row('Additional', d.additional)}
      </table>
      ${folderUrl ? `<p style="margin:18px 14px 0;"><a href="${esc(folderUrl)}" style="display:inline-block;background:${BLUE};color:#ffffff;text-decoration:none;font:600 13px/1 Arial,sans-serif;padding:11px 20px;border-radius:6px;">Open Case Folder</a></p>` : ''}
    </td></tr>
    <tr><td style="padding:14px 24px;background:#eef3f8;font:400 11px/1.6 Arial,sans-serif;color:#7c8fa0;">
      Submitted from the Agent Discovery Form on opulenceventuregroup.com. Reply to this message to respond to the agent directly.
    </td></tr>
  </table>
</body></html>`;
}

function uploadBlock(d, upload) {
  if (!upload) return '';
  const groups = checklistFor(d.needs);
  const list = groups.map((g) => `
      <p style="margin:14px 0 4px;font:600 13px/1.5 Arial,sans-serif;color:${NAVY};">${esc(g.area)}</p>
      <table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">
        ${g.items.map((item) => `<tr><td style="padding:3px 10px 3px 0;vertical-align:top;"><div style="width:11px;height:11px;border:1px solid #8a9bb5;border-radius:2px;margin-top:3px;"></div></td><td style="padding:3px 0;font:400 13px/1.55 Arial,sans-serif;color:${MUTED};">${esc(item)}</td></tr>`).join('')}
      </table>`).join('');
  return `
      <div style="margin:22px 0 0;padding:18px 18px 8px;border:1px solid ${BORDER};border-radius:6px;background:#f7fafc;">
        <p style="margin:0 0 4px;font:600 15px/1.4 Arial,sans-serif;color:${NAVY};">Next step: upload your case documents</p>
        <p style="margin:0;font:400 13px/1.6 Arial,sans-serif;color:${MUTED};">Sending these now helps us design the case faster. Upload whatever you have; you can add more later.</p>
        ${list}
        <p style="margin:20px 0 8px;text-align:center;">
          <a href="${esc(upload.url)}" style="display:inline-block;background:${BLUE};color:#ffffff;text-decoration:none;font:600 14px/1 Arial,sans-serif;padding:13px 26px;border-radius:6px;">Upload Case Documents</a>
        </p>
        <p style="margin:0 0 10px;text-align:center;font:400 11px/1.6 Arial,sans-serif;color:#7c8fa0;">Secure link for this case only &middot; You can return to add more files &middot; Expires ${esc(upload.expires)}</p>
      </div>
      <p style="margin:16px 0 0;font:400 12px/1.6 Arial,sans-serif;color:#7c8fa0;">Please don't send client documents by replying to this email. Use the secure upload button above.</p>`;
}

function agentHtml(d, bookingUrl, upload) {
  return `<!DOCTYPE html><html><body style="margin:0;padding:24px;background:#f5f8fb;">
  <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;max-width:560px;margin:0 auto;background:#ffffff;border:1px solid ${BORDER};border-radius:4px;">
    <tr><td style="padding:24px;background:${NAVY};">
      <div style="font:600 10px/1.4 Arial,sans-serif;letter-spacing:.17em;text-transform:uppercase;color:#a9bdd6;">Advance Planning Division</div>
      <div style="font:400 21px/1.3 Georgia,serif;color:#ffffff;padding-top:6px;">We received your discovery form</div>
    </td></tr>
    <tr><td style="padding:24px;font:400 14px/1.65 Arial,sans-serif;color:${MUTED};">
      <p style="margin:0 0 14px;">${esc(d.agentFirst)} — thank you for submitting <strong style="color:${NAVY};">${esc(d.clientName)}</strong> for advanced planning review.</p>
      ${bookingUrl ? `<p style="margin:0 0 14px;">Our team will review the case details and follow up with next steps. To move faster, book your case review now:</p>
      <p style="margin:20px 0;">
        <a href="${esc(bookingUrl)}" style="display:inline-block;background:${BLUE};color:#ffffff;text-decoration:none;font:600 14px/1 Arial,sans-serif;padding:13px 24px;border-radius:6px;">Book Your Case Review</a>
      </p>` : `<p style="margin:0 0 20px;">Our team will review the case details and reach out to you with next steps.</p>`}
      <p style="margin:0 0 6px;font:600 11px/1.4 Arial,sans-serif;letter-spacing:.1em;text-transform:uppercase;color:${BLUE};">Case summary</p>
      <p style="margin:0;font:400 13px/1.7 Arial,sans-serif;">
        Client: ${esc(d.clientName)} (${esc(d.clientType)}), ${esc(d.clientState)}<br />
        Areas of need: ${esc((d.needs || []).join(', '))}<br />
        Stage: ${esc(d.stage)}${d.timeframe ? ` &middot; Timeframe: ${esc(d.timeframe)}` : ''}<br />
        Advisor involved: ${esc(d.advisor)}<br />
        Desired outcome: ${esc(d.outcome)}
      </p>${uploadBlock(d, upload)}
    </td></tr>
    <tr><td style="padding:16px 24px;background:#eef3f8;font:400 11px/1.6 Arial,sans-serif;color:#7c8fa0;">
      Opulence Venture Group provides business consulting and financial planning education and strategy coordination. Nothing in this message constitutes tax, legal, or investment advice.
    </td></tr>
  </table>
</body></html>`;
}

async function sendMail(apiKey, message) {
  const res = await fetch(RESEND_ENDPOINT, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(message),
  });
  if (!res.ok) {
    const detail = await res.text();
    throw new Error(`Resend responded ${res.status}: ${detail}`);
  }
  return res.json();
}

async function callCaseScript(url, payload) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload),
    redirect: 'follow',
  });
  const text = await res.text();
  let data;
  try { data = JSON.parse(text); } catch { throw new Error(`Case script responded ${res.status}`); }
  if (!data.ok) throw new Error(data.error || 'Case script error');
  return data;
}

export function signCaseToken(payload, secret) {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = createHmac('sha256', secret).update(body).digest('base64url');
  return `${body}.${sig}`;
}

function siteUrl(req) {
  if (process.env.SITE_URL) return process.env.SITE_URL.replace(/\/+$/, '');
  const host = req.headers['x-forwarded-host'] || req.headers.host || 'opulenceventuregroup.com';
  const proto = req.headers['x-forwarded-proto'] || 'https';
  return `${proto}://${host}`;
}

function caseSummary(d) {
  const agent = `${d.agentFirst} ${d.agentLast}`.trim();
  return [
    ['#', 'Agent'], ['Name', agent], ['Email', d.agentEmail], ['Phone', d.agentPhone], ['State', d.agentState],
    ['EMD', `${d.emdFirst} ${d.emdLast}`.trim()],
    ['#', 'Client Profile'], ['Client', d.clientName], ['Who is the client', d.clientType], ['State', d.clientState],
    ['Net worth', d.netWorth], ['Income range', d.income],
    ['#', 'Case Type / Area of Need'], ['Areas', d.needs.join(', ')],
    ['#', 'Readiness & Engagement'], ['Stage', d.stage], ['Advisor involved', d.advisor], ['Timeframe', d.timeframe],
    ['#', 'Expectations'], ['Concepts discussed', d.discussed], ['Prior GFI business', d.priorBusiness],
    ['Desired outcome', d.outcome], ['Relationship', d.relationship], ['Additional', d.additional],
  ];
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const apiKey = process.env.RESEND_API_KEY;
  const scriptUrl = process.env.CASE_SCRIPT_URL;
  const scriptSecret = process.env.CASE_SCRIPT_SECRET;
  const caseScript = scriptUrl && scriptSecret;
  const via = (process.env.CASE_EMAIL_VIA || (apiKey ? 'resend' : 'gmail')).toLowerCase();
  const useGmail = via === 'gmail' && caseScript;
  if (!apiKey && !useGmail) {
    return res.status(503).json({ error: 'Email delivery is not configured yet.' });
  }

  const from = process.env.MAIL_FROM || 'Opulence Venture Group <onboarding@resend.dev>';
  const notifyTo = process.env.NOTIFY_TO || 'info@opulenceinvestments.net';
  let body = req.body;
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch { return res.status(400).json({ error: 'Invalid JSON body.' }); }
  }
  if (!body || typeof body !== 'object') {
    return res.status(400).json({ error: 'Missing submission data.' });
  }

  const d = {
    agentFirst: clean(body.agentFirst, 80),
    agentLast: clean(body.agentLast, 80),
    agentEmail: clean(body.agentEmail, 160),
    agentPhone: clean(body.agentPhone, 40),
    agentState: clean(body.agentState, 80),
    emdFirst: clean(body.emdFirst, 80),
    emdLast: clean(body.emdLast, 80),
    clientName: clean(body.clientName, 120),
    clientType: clean(body.clientType, 60),
    clientState: clean(body.clientState, 80),
    netWorth: clean(body.netWorth, 40),
    income: clean(body.income, 40),
    needs: Array.isArray(body.needs) ? body.needs.slice(0, 12).map((n) => clean(n, 120)) : [],
    stage: clean(body.stage, 80),
    advisor: clean(body.advisor, 20),
    timeframe: clean(body.timeframe, 40),
    discussed: clean(body.discussed, 20),
    priorBusiness: clean(body.priorBusiness),
    outcome: clean(body.outcome),
    relationship: clean(body.relationship),
    additional: clean(body.additional),
  };

  const missing = REQUIRED_FIELDS.filter((field) => !d[field]);
  if (missing.length || d.needs.length === 0) {
    return res.status(400).json({
      error: 'Some required answers are missing.',
      missing: d.needs.length === 0 ? [...missing, 'needs'] : missing,
    });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(d.agentEmail)) {
    return res.status(400).json({ error: 'Please provide a valid agent email address.' });
  }

  // Case folder + secure upload link. A failure here never blocks the submission;
  // the emails simply go out without the upload section.
  let folderUrl = '';
  let upload = null;
  if (caseScript) {
    try {
      const agent = `${d.agentFirst} ${d.agentLast}`.trim();
      const created = await callCaseScript(scriptUrl, {
        action: 'createCase',
        secret: scriptSecret,
        data: { client: d.clientName, areas: d.needs, agent, agentEmail: d.agentEmail, timeframe: d.timeframe, summary: caseSummary(d) },
      });
      folderUrl = created.folderUrl || '';
      const days = Math.max(1, Math.min(90, Number(process.env.CASE_LINK_DAYS) || 30));
      const expiresAt = Date.now() + days * 86400000;
      const token = signCaseToken({ f: created.folderId, c: d.clientName, a: agent, m: d.agentEmail, n: d.needs, e: expiresAt, u: scriptUrl }, scriptSecret);
      upload = {
        url: `${siteUrl(req)}/case-upload.html#t=${token}`,
        expires: new Date(expiresAt).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'America/Los_Angeles' }),
      };
    } catch (error) {
      console.error('Case folder setup failed:', error.message);
    }
  }

  const deliver = async (message) => {
    if (useGmail) {
      return callCaseScript(scriptUrl, {
        action: 'sendMail',
        secret: scriptSecret,
        mail: { to: message.to, subject: message.subject, html: message.html, replyTo: message.reply_to, name: 'Opulence Venture Group' },
      });
    }
    return sendMail(apiKey, { from, ...message });
  };

  // Office copy. Addresses listed in RESEND_TO (default info@opulenceinvestments.net)
  // always go through Resend, which that inbox accepts; the rest use the normal route.
  const officeAll = notifyTo.split(',').map((x) => x.trim()).filter(Boolean);
  const resendOnly = useGmail && apiKey
    ? (process.env.RESEND_TO || 'info@opulenceinvestments.net').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean)
    : [];
  const officeResend = officeAll.filter((x) => resendOnly.includes(x.toLowerCase()));
  const officeOther = officeAll.filter((x) => !resendOnly.includes(x.toLowerCase()));
  const officeMsg = {
    reply_to: d.agentEmail,
    subject: `Advanced Planning Discovery — ${d.clientName} (${d.clientType})`,
    html: internalHtml(d, folderUrl),
  };
  const officeSends = [];
  if (officeResend.length) officeSends.push(sendMail(apiKey, { from, to: officeResend, ...officeMsg }));
  if (officeOther.length) officeSends.push(deliver({ to: officeOther, ...officeMsg }));
  const officeResults = await Promise.allSettled(officeSends);
  officeResults.filter((r) => r.status === 'rejected')
    .forEach((r) => console.error('Discovery notification failed:', r.reason && r.reason.message));
  if (!officeResults.some((r) => r.status === 'fulfilled')) {
    return res.status(502).json({ error: 'Submission could not be delivered.' });
  }

  let confirmationEmail = true;
  try {
    await deliver({
      to: [d.agentEmail],
      reply_to: notifyTo.split(',')[0].trim(),
      subject: `We received your discovery form — ${d.clientName}`,
      html: agentHtml(d, d.timeframe === '0-3 Months' ? BOOKING_URL : '', upload),
    });
  } catch (error) {
    confirmationEmail = false;
    console.error('Discovery agent confirmation failed:', error.message);
  }

  return res.status(200).json({ ok: true, confirmationEmail, uploadLink: Boolean(upload) });
}
