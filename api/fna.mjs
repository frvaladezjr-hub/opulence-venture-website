/**
 * POST /api/fna — Financial Needs Analysis handler
 *
 * Emails the completed Financial Needs Analysis to the Opulence inbox with the
 * PDF summary and the editable data file attached.
 *
 * Uses the same environment variables as /api/discovery:
 *   RESEND_API_KEY   (required) API key from resend.com
 *   MAIL_FROM        (optional) sender; defaults to Resend's shared sender
 *   NOTIFY_TO        (optional) inbox; defaults to info@opulenceinvestments.net
 *   RESEND_TO        (optional) office addresses that always get their copy through Resend
 *
 * Document upload (same Google Apps Script as the Agent Discovery Form; see
 * api/CASE-DOCUMENTS-SETUP.md): CASE_SCRIPT_URL, CASE_SCRIPT_SECRET, CASE_EMAIL_VIA,
 * SITE_URL, CASE_LINK_DAYS. When set, each submission gets a folder in the
 * valadezassistant87@gmail.com Drive (Case Design Submissions / YYYY-MM Month) with a
 * Case Summary doc and the PDF, a row in the Case Design Tracker, and a secure upload
 * link that is shown on the received screen and emailed to the client (agent copied).
 */

import { createHmac } from 'node:crypto';
import { kv, isValidId, PENDING_KEY } from './fna-activity.mjs';
import { openShare, finishShare, isToken } from '../server/fna-share-store.mjs';
import { checklistFor } from '../case-checklists.mjs';

const FNA_AREA = 'Financial Needs Analysis';
const BIZ_AREA = 'Business Owner Documents';

const RESEND_ENDPOINT = 'https://api.resend.com/emails';
export const NAVY = '#00446a';
export const BLUE = '#0084d3';
export const BORDER = '#c9d6e2';
export const MUTED = '#4b5d6f';
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const MAX_PDF_B64 = 3_000_000;

export function esc(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function clean(value, max = 4000) {
  return String(value == null ? '' : value).trim().slice(0, max);
}

function cell(value) {
  return esc(clean(value) || '—').replace(/\n/g, '<br />');
}

function sectionHtml(section) {
  const title = clean(section && section.title, 200);
  const groups = Array.isArray(section && section.groups) ? section.groups.slice(0, 40) : [];
  let inner = '';
  for (const g of groups) {
    if (g && g.table && Array.isArray(g.table.body)) {
      const head = (Array.isArray(g.table.head) ? g.table.head : []).slice(0, 12);
      const body = g.table.body.slice(0, 100);
      inner += `<tr><td colspan="2" style="padding:10px 14px 4px;font:600 12px/1.4 Arial,sans-serif;color:${NAVY};">${esc(clean(g.table.title, 200))}</td></tr>
      <tr><td colspan="2" style="padding:0 14px 8px;"><table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;font:400 12px/1.5 Arial,sans-serif;color:${MUTED};">
        <tr>${head.map((h) => `<th align="left" style="padding:6px 8px;background:${NAVY};color:#fff;font-weight:600;">${esc(clean(h, 80))}</th>`).join('')}</tr>
        ${body.map((r) => `<tr>${(Array.isArray(r) ? r.slice(0, 12) : []).map((c) => `<td style="padding:6px 8px;border-bottom:1px solid ${BORDER};">${cell(c)}</td>`).join('')}</tr>`).join('')}
      </table></td></tr>`;
    } else if (g && Array.isArray(g.kv) && g.kv.length) {
      if (g.sub) inner += `<tr><td colspan="2" style="padding:10px 14px 4px;font:600 12px/1.4 Arial,sans-serif;color:${NAVY};">${esc(clean(g.sub, 200))}</td></tr>`;
      for (const pair of g.kv.slice(0, 80)) {
        if (!Array.isArray(pair)) continue;
        inner += `<tr>
          <td style="padding:7px 14px;border-bottom:1px solid ${BORDER};font:600 12px/1.5 Arial,sans-serif;color:${NAVY};vertical-align:top;width:40%;">${esc(clean(pair[0], 200))}</td>
          <td style="padding:7px 14px;border-bottom:1px solid ${BORDER};font:400 13px/1.6 Arial,sans-serif;color:${MUTED};">${cell(pair[1])}</td>
        </tr>`;
      }
    }
  }
  if (!inner) inner = `<tr><td colspan="2" style="padding:6px 14px;font:400 12px/1.5 Arial,sans-serif;color:#7c8fa0;">Nothing entered.</td></tr>`;
  return `<tr><td colspan="2" style="padding:18px 14px 6px;font:600 11px/1.4 Arial,sans-serif;letter-spacing:.11em;text-transform:uppercase;color:${BLUE};">${esc(title)}</td></tr>${inner}`;
}

function emailHtml(d, sections, folderUrl) {
  return `<!DOCTYPE html><html><body style="margin:0;padding:24px;background:#f5f8fb;">
  <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;max-width:680px;margin:0 auto;background:#ffffff;border:1px solid ${BORDER};border-radius:4px;">
    <tr><td style="padding:22px 24px;background:${NAVY};">
      <div style="font:600 10px/1.4 Arial,sans-serif;letter-spacing:.17em;text-transform:uppercase;color:#a9bdd6;">Opulence Venture Group</div>
      <div style="font:400 20px/1.3 Georgia,serif;color:#ffffff;padding-top:6px;">New Financial Needs Analysis</div>
    </td></tr>
    <tr><td style="padding:18px 24px 6px;font:400 13px/1.6 Arial,sans-serif;color:${MUTED};">
      <strong style="color:${NAVY};">${esc(d.clientName)}</strong>${d.spouse ? ` &amp; ${esc(d.spouse)}` : ''}
      &middot; ${esc(d.email)} &middot; ${esc(d.cell)}${d.agentName ? ` &middot; Agent: ${esc(d.agentName)}` : ''}
      <br />The PDF summary and the editable data file are attached.${folderUrl ? ' The PDF is also saved in the client folder in Google Drive.' : ''}
    </td></tr>
    ${folderUrl ? `<tr><td style="padding:8px 24px 0;"><a href="${esc(folderUrl)}" style="display:inline-block;background:${BLUE};color:#ffffff;text-decoration:none;font:600 13px/1 Arial,sans-serif;padding:11px 20px;border-radius:6px;">Open Client Folder</a></td></tr>` : ''}
    <tr><td style="padding:0 10px 20px;">
      <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;">
        ${sections.map(sectionHtml).join('')}
      </table>
    </td></tr>
    <tr><td style="padding:14px 24px;background:#eef3f8;font:400 11px/1.6 Arial,sans-serif;color:#7c8fa0;">
      Submitted from the Financial Needs Analysis on opulenceventuregroup.com.${d.agentEmail ? ' Reply to this message to reach the agent.' : ''}
    </td></tr>
  </table>
</body></html>`;
}

export async function resendSend(apiKey, message) {
  const r = await fetch(RESEND_ENDPOINT, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(message),
  });
  if (!r.ok) throw new Error(`Resend responded ${r.status}: ${await r.text()}`);
  return r.json().catch(() => ({}));
}

export async function callCaseScript(url, payload) {
  const r = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload),
    redirect: 'follow',
  });
  const text = await r.text();
  let data;
  try { data = JSON.parse(text); } catch { throw new Error(`Case script responded ${r.status}`); }
  if (!data.ok) throw new Error(data.error || 'Case script error');
  return data;
}

function signCaseToken(payload, secret) {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = createHmac('sha256', secret).update(body).digest('base64url');
  return `${body}.${sig}`;
}

export function siteUrl(req) {
  if (process.env.SITE_URL) return process.env.SITE_URL.replace(/\/+$/, '');
  const host = req.headers['x-forwarded-host'] || req.headers.host || 'opulenceventuregroup.com';
  const proto = req.headers['x-forwarded-proto'] || 'https';
  return `${proto}://${host}`;
}

// Flattens the form's review sections into label/value pairs for the Case Summary doc.
function caseSummary(d, sections) {
  const out = [['#', 'Client'], ['Client', d.clientName], ['Spouse / partner', d.spouse], ['Email', d.email], ['Cell phone', d.cell],
    ['Agent', d.agentName], ['Agent email', d.agentEmail]];
  for (const sec of sections) {
    out.push(['#', clean(sec && sec.title, 120) || 'Section']);
    for (const g of (Array.isArray(sec && sec.groups) ? sec.groups.slice(0, 40) : [])) {
      if (g && g.table && Array.isArray(g.table.body)) {
        const head = (Array.isArray(g.table.head) ? g.table.head : []).map((h) => clean(h, 60));
        g.table.body.slice(0, 60).forEach((r, i) => {
          const cells = (Array.isArray(r) ? r : []).map((c, j) => `${head[j] ? head[j] + ': ' : ''}${clean(c, 300) || '—'}`);
          out.push([`${clean(g.table.title, 60) || 'Row'} ${i + 1}`, cells.join(' · ')]);
        });
      } else if (g && Array.isArray(g.kv)) {
        for (const pair of g.kv.slice(0, 80)) if (Array.isArray(pair)) out.push([clean(pair[0], 80), clean(pair[1], 2000)]);
      }
    }
  }
  return out.slice(0, 600);
}

function uploadEmailHtml(d, upload) {
  const groups = checklistFor(upload.areas);
  const list = groups.map((g) => `
      <p style="margin:14px 0 4px;font:600 13px/1.5 Arial,sans-serif;color:${NAVY};">${esc(g.area === FNA_AREA ? 'Helpful documents' : g.area)}</p>
      <table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">
        ${g.items.map((item) => `<tr><td style="padding:3px 10px 3px 0;vertical-align:top;"><div style="width:11px;height:11px;border:1px solid #8a9bb5;border-radius:2px;margin-top:3px;"></div></td><td style="padding:3px 0;font:400 13px/1.55 Arial,sans-serif;color:${MUTED};">${esc(item)}</td></tr>`).join('')}
      </table>`).join('');
  return `<!DOCTYPE html><html><body style="margin:0;padding:24px;background:#f5f8fb;">
  <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;max-width:560px;margin:0 auto;background:#ffffff;border:1px solid ${BORDER};border-radius:4px;">
    <tr><td style="padding:24px;background:${NAVY};">
      <div style="font:600 10px/1.4 Arial,sans-serif;letter-spacing:.17em;text-transform:uppercase;color:#a9bdd6;">Opulence Venture Group</div>
      <div style="font:400 21px/1.3 Georgia,serif;color:#ffffff;padding-top:6px;">We received your Financial Needs Analysis</div>
    </td></tr>
    <tr><td style="padding:24px;font:400 14px/1.65 Arial,sans-serif;color:${MUTED};">
      <p style="margin:0 0 14px;">${esc(d.firstName)}, thank you for completing your Financial Needs Analysis. Our team will review it and follow up about next steps.</p>
      <div style="margin:18px 0 0;padding:18px 18px 8px;border:1px solid ${BORDER};border-radius:6px;background:#f7fafc;">
        <p style="margin:0 0 4px;font:600 15px/1.4 Arial,sans-serif;color:${NAVY};">Next step: upload your documents</p>
        <p style="margin:0;font:400 13px/1.6 Arial,sans-serif;color:${MUTED};">Sending these helps us prepare your plan. Upload whatever you have; you can add more later.</p>
        ${list}
        <p style="margin:20px 0 8px;text-align:center;">
          <a href="${esc(upload.url)}" style="display:inline-block;background:${BLUE};color:#ffffff;text-decoration:none;font:600 14px/1 Arial,sans-serif;padding:13px 26px;border-radius:6px;">Upload Documents</a>
        </p>
        <p style="margin:0 0 10px;text-align:center;font:400 11px/1.6 Arial,sans-serif;color:#7c8fa0;">Secure link for your file only &middot; You can return to add more &middot; Expires ${esc(upload.expires)}</p>
      </div>
      <p style="margin:16px 0 0;font:400 12px/1.6 Arial,sans-serif;color:#7c8fa0;">Please don't send financial documents by replying to this email. Use the secure upload button above.</p>
    </td></tr>
    <tr><td style="padding:16px 24px;background:#eef3f8;font:400 11px/1.6 Arial,sans-serif;color:#7c8fa0;">
      Opulence Venture Group provides financial planning education and strategy coordination. Nothing in this message constitutes tax, legal, or investment advice.
    </td></tr>
  </table>
</body></html>`;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }
  const apiKey = process.env.RESEND_API_KEY;
  const scriptUrl = process.env.CASE_SCRIPT_URL;
  const scriptSecret = process.env.CASE_SCRIPT_SECRET;
  const caseScript = Boolean(scriptUrl && scriptSecret);
  const via = (process.env.CASE_EMAIL_VIA || (apiKey ? 'resend' : 'gmail')).toLowerCase();
  const useGmail = via === 'gmail' && caseScript;
  if (!apiKey && !useGmail) return res.status(503).json({ error: 'Email delivery is not configured yet.' });

  let body = req.body;
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch { return res.status(400).json({ error: 'Invalid JSON body.' }); }
  }
  if (!body || typeof body !== 'object') return res.status(400).json({ error: 'Missing submission data.' });
  if (clean(body.company)) return res.status(200).json({ ok: true }); // honeypot

  const client = body.client || {};
  const agent = body.agent || {};
  const d = {
    firstName: clean(client.firstName, 80),
    lastName: clean(client.lastName, 80),
    email: clean(client.email, 160),
    cell: clean(client.cell, 40),
    spouse: clean(body.spouse, 160),
    agentName: clean(agent.name, 120),
    agentEmail: clean(agent.email, 160),
  };
  d.clientName = `${d.firstName} ${d.lastName}`.trim();

  const missing = ['firstName', 'lastName', 'email', 'cell'].filter((k) => !d[k]);
  if (missing.length) return res.status(400).json({ error: 'Some required answers are missing.', missing });
  if (!EMAIL_RE.test(d.email)) return res.status(400).json({ error: 'Please provide a valid client email address.' });

  const sections = Array.isArray(body.sections) ? body.sections.slice(0, 12) : [];

  // Finished by the client from an agent's link: add the agent's private notes back in.
  // A storage problem here never blocks the submission.
  let shareToken = '';
  if (body.share && isToken(body.share.token)) {
    try {
      const { record } = await openShare(kv(), body.share.token, body.share.pin);
      shareToken = body.share.token;
      if (record.notes) {
        sections.push({ title: 'Agent Notes (Not Shown To Client)', groups: [{ kv: [['Agent notes', record.notes]] }] });
        if (body.data && body.data.data && body.data.data.f) body.data.data.f['next.notes'] = record.notes;
      }
    } catch (error) {
      if (error.code === 'submitted') return res.status(409).json({ error: error.message, code: 'submitted' });
      console.error('FNA shared form lookup failed:', error.message);
    }
  }
  const fileBase = clean(body.fileBase, 120).replace(/[^A-Za-z0-9-]/g, '') || 'Opulence-FNA';
  const attachments = [];
  const pdf = typeof body.pdf === 'string' ? body.pdf.replace(/\s/g, '') : '';
  if (pdf && pdf.length <= MAX_PDF_B64 && /^[A-Za-z0-9+/=]+$/.test(pdf)) {
    attachments.push({ filename: `${fileBase}.pdf`, content: pdf });
  }
  if (body.data && typeof body.data === 'object') {
    const json = JSON.stringify(body.data, null, 2);
    if (json.length <= 1_000_000) attachments.push({ filename: `${fileBase}.json`, content: Buffer.from(json, 'utf8').toString('base64') });
  }

  const businessOwner = body.businessOwner === true;
  const areas = businessOwner ? [FNA_AREA, BIZ_AREA] : [FNA_AREA];

  // Client folder in Google Drive + secure upload link. A failure here never blocks
  // the submission; the office email still goes out with the attachments.
  let folderUrl = '';
  let upload = null;
  if (caseScript) {
    try {
      const created = await callCaseScript(scriptUrl, {
        action: 'createCase',
        secret: scriptSecret,
        data: { client: d.clientName, areas: [FNA_AREA], agent: d.agentName, agentEmail: d.agentEmail, timeframe: '', summary: caseSummary(d, sections) },
      });
      folderUrl = created.folderUrl || '';
      const days = Math.max(1, Math.min(90, Number(process.env.CASE_LINK_DAYS) || 30));
      const expiresAt = Date.now() + days * 86400000;
      const token = signCaseToken({ k: 'fna', f: created.folderId, c: d.clientName, a: d.agentName || d.clientName, m: d.email, n: areas, e: expiresAt, u: scriptUrl }, scriptSecret);
      upload = {
        url: `${siteUrl(req)}/case-upload.html#t=${token}`,
        expires: new Date(expiresAt).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'America/Los_Angeles' }),
        areas,
      };
      if (pdf && attachments[0] && attachments[0].filename.endsWith('.pdf')) {
        try {
          await callCaseScript(scriptUrl, { action: 'upload', token, name: `${fileBase}.pdf`, mimeType: 'application/pdf', data: pdf });
        } catch (error) { console.error('FNA PDF save to Drive failed:', error.message); }
      }
    } catch (error) {
      console.error('FNA folder setup failed:', error.message);
    }
  }

  const from = process.env.MAIL_FROM || 'Opulence Venture Group <onboarding@resend.dev>';
  const notifyTo = process.env.NOTIFY_TO || 'info@opulenceinvestments.net';
  const gmailSend = (m) => callCaseScript(scriptUrl, {
    action: 'sendMail',
    secret: scriptSecret,
    mail: { to: m.to, cc: m.cc, subject: m.subject, html: m.html, replyTo: m.reply_to, name: 'Opulence Venture Group' },
  });

  // Office copy. Addresses in RESEND_TO (default info@opulenceinvestments.net) always go
  // through Resend with the PDF and data file attached; the rest (the assistant Gmail)
  // follow CASE_EMAIL_VIA, matching the Agent Discovery Form.
  const officeAll = notifyTo.split(',').map((x) => x.trim()).filter(Boolean);
  const resendOnly = useGmail && apiKey
    ? (process.env.RESEND_TO || 'info@opulenceinvestments.net').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean)
    : [];
  const officeResend = useGmail ? officeAll.filter((x) => resendOnly.includes(x.toLowerCase())) : officeAll;
  const officeOther = useGmail ? officeAll.filter((x) => !resendOnly.includes(x.toLowerCase())) : [];
  const officeMsg = {
    subject: `Financial Needs Analysis — ${d.clientName}${d.agentName ? ` (Agent: ${d.agentName})` : ''}`,
    html: emailHtml(d, sections, folderUrl),
  };
  if (d.agentEmail && EMAIL_RE.test(d.agentEmail)) officeMsg.reply_to = d.agentEmail;
  const officeSends = [];
  if (officeResend.length) officeSends.push(resendSend(apiKey, { from, to: officeResend, ...officeMsg, attachments }));
  if (officeOther.length) officeSends.push(gmailSend({ to: officeOther, ...officeMsg }));
  const officeResults = await Promise.allSettled(officeSends);
  officeResults.filter((r) => r.status === 'rejected')
    .forEach((r) => console.error('FNA notification failed:', r.reason && r.reason.message));
  if (!officeResults.some((r) => r.status === 'fulfilled')) {
    return res.status(502).json({ error: 'Submission could not be delivered.' });
  }

  if (shareToken) {
    try { await finishShare(kv(), shareToken); }
    catch (error) { console.error('FNA shared form cleanup failed:', error.message); }
  }

  // Client confirmation with the document checklist and upload button (agent copied).
  let confirmationEmail = false;
  if (upload) {
    const msg = {
      to: [d.email],
      cc: d.agentEmail && EMAIL_RE.test(d.agentEmail) && d.agentEmail.toLowerCase() !== d.email.toLowerCase() ? [d.agentEmail] : [],
      reply_to: officeAll[0],
      subject: 'We received your Financial Needs Analysis — next step: upload your documents',
      html: uploadEmailHtml(d, upload),
    };
    try {
      if (useGmail) await gmailSend(msg);
      else await resendSend(apiKey, { from, ...msg, cc: msg.cc.length ? msg.cc : undefined });
      confirmationEmail = true;
    } catch (error) {
      console.error('FNA client confirmation failed:', error.message);
    }
  }

  // Submitted, so take this client off tonight's "still in progress" summary.
  if (isValidId(body.activityId)) {
    try { const store = kv(); if (store) await store(['HDEL', PENDING_KEY, String(body.activityId)]); }
    catch (error) { console.error('FNA summary cleanup failed:', error.message); }
  }
  return res.status(200).json({
    ok: true,
    confirmationEmail,
    upload: upload ? { url: upload.url, expires: upload.expires, checklist: checklistFor(upload.areas) } : null,
  });
}
