/**
 * POST /api/fna-share — start a Financial Needs Analysis, let the client finish it
 *
 *   action "send" (agents only) — stores the partly completed form and emails the
 *                                 client a private link (agent copied)
 *   action "open"               — loads the form (link + last 4 digits of the cell)
 *   action "save"               — saves the client's progress
 *
 * /api/fna closes the link and erases the stored answers when the client submits.
 *
 * No new settings. Uses the Agent Resources sign-in, the Upstash storage, and the
 * same email settings as /api/fna. FNA_LINK_DAYS (optional) changes the 30-day life.
 */
import { authorizeAgent } from './agent-resources.mjs';
import { kv, isValidId } from './fna-activity.mjs';
import { esc, clean, resendSend, callCaseScript, siteUrl, EMAIL_RE, NAVY, BLUE, BORDER, MUTED } from './fna.mjs';
import { ShareError, createShare, openShare, saveShare, shareRev, removeShare, isToken } from '../server/fna-share-store.mjs';

const MAX_DATA = 400_000;
const SENDS_PER_HOUR = 40;

export const last4 = (phone) => { const n = String(phone || '').replace(/\D/g, ''); return n.length >= 10 ? n.slice(-4) : ''; };

function checkData(data) {
  if (!data || typeof data !== 'object' || !data.f || typeof data.f !== 'object' || Array.isArray(data.f) || !data.r || typeof data.r !== 'object') throw new ShareError(400, 'invalid', 'The form data is not valid.');
  if (JSON.stringify(data).length > MAX_DATA) throw new ShareError(413, 'large', 'The form is too large to save.');
  return { f: data.f, r: data.r };
}

export function inviteHtml(d) {
  const who = d.agentName ? esc(d.agentName) : 'Your advisor';
  return `<!DOCTYPE html><html><body style="margin:0;padding:24px;background:#f5f8fb;">
  <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;max-width:560px;margin:0 auto;background:#ffffff;border:1px solid ${BORDER};border-radius:4px;">
    <tr><td style="padding:24px;background:${NAVY};">
      <div style="font:600 10px/1.4 Arial,sans-serif;letter-spacing:.17em;text-transform:uppercase;color:#a9bdd6;">Opulence Venture Group</div>
      <div style="font:400 21px/1.3 Georgia,serif;color:#ffffff;padding-top:6px;">Finish your Financial Needs Analysis</div>
    </td></tr>
    <tr><td style="padding:24px;font:400 14px/1.65 Arial,sans-serif;color:${MUTED};">
      <p style="margin:0 0 14px;">Hi ${esc(d.firstName)},</p>
      <p style="margin:0 0 14px;">${who} started your Financial Needs Analysis with you. Everything you covered together is already filled in, so you only need to complete what is left.</p>
      <p style="margin:22px 0;text-align:center;"><a href="${esc(d.url)}" style="display:inline-block;background:${BLUE};color:#ffffff;text-decoration:none;font:600 14px/1 Arial,sans-serif;padding:14px 28px;border-radius:6px;">Finish My Form</a></p>
      <p style="margin:0 0 6px;font-weight:600;color:${NAVY};">How it works</p>
      <ol style="margin:0 0 14px;padding-left:20px;">
        <li style="margin-bottom:4px;">Open the form and enter the last 4 digits of your cell phone.</li>
        <li style="margin-bottom:4px;">Fill in what you can. Your answers save as you go, so you can stop and come back with this same link.</li>
        <li>Click Review &amp; Submit when you are done.</li>
      </ol>
      <p style="margin:0;font:400 12px/1.6 Arial,sans-serif;color:#7c8fa0;">This private link is for you only, so please don't forward it. It works until ${esc(d.expires)}.</p>
    </td></tr>
    <tr><td style="padding:16px 24px;background:#eef3f8;font:400 11px/1.6 Arial,sans-serif;color:#7c8fa0;">
      Opulence Venture Group provides financial planning education and strategy coordination. Nothing in this message constitutes tax, legal, or investment advice.
    </td></tr>
  </table>
</body></html>`;
}

async function sendInvite(msg) {
  const apiKey = process.env.RESEND_API_KEY, url = process.env.CASE_SCRIPT_URL, secret = process.env.CASE_SCRIPT_SECRET;
  const via = (process.env.CASE_EMAIL_VIA || (apiKey ? 'resend' : 'gmail')).toLowerCase();
  if (via === 'gmail' && url && secret) {
    return callCaseScript(url, { action: 'sendMail', secret, mail: { to: msg.to, cc: msg.cc, subject: msg.subject, html: msg.html, replyTo: msg.reply_to, name: 'Opulence Venture Group' } });
  }
  if (!apiKey) throw new Error('Email is not configured.');
  return resendSend(apiKey, { from: process.env.MAIL_FROM || 'Opulence Venture Group <onboarding@resend.dev>', ...msg, cc: msg.cc.length ? msg.cc : undefined });
}

async function send(req, body, store) {
  if (!await authorizeAgent(req)) throw new ShareError(401, 'agent', 'Enter the agent access code to send this form.');
  const data = checkData(body.data);
  const f = { ...data.f };
  const d = {
    firstName: clean(f['client.firstName'], 80), lastName: clean(f['client.lastName'], 80), email: clean(f['client.email'], 160),
    agentName: clean(f['next.agent'], 120), agentEmail: clean(f['next.agentEmail'], 160),
  };
  const pin = last4(f['client.cellPhone']);
  if (!d.firstName || !d.lastName) throw new ShareError(400, 'invalid', 'Enter the client’s first and last name.');
  if (!EMAIL_RE.test(d.email) || /[,;<>]/.test(d.email)) throw new ShareError(400, 'invalid', 'Enter a valid client email.');
  if (!pin) throw new ShareError(400, 'invalid', 'Enter the client’s full cell phone number.');
  if (d.agentEmail && (!EMAIL_RE.test(d.agentEmail) || /[,;<>]/.test(d.agentEmail))) throw new ShareError(400, 'invalid', 'The agent email doesn’t look valid.');

  // Sending again replaces the earlier link, unless the client has already added to it.
  const previous = isToken(body.previous) ? body.previous : '';
  if (previous) {
    const old = await shareRev(store, previous);
    if (old.status === 'submitted') throw new ShareError(409, 'submitted', 'The client already submitted this form. Clear the form to start a new one.');
    if (old.status === 'open' && old.rev > 1) throw new ShareError(409, 'started', 'The client has already added answers using the link you sent, so it wasn’t replaced. Use that link to see their progress.');
  }
  const hourKey = `opulence:fna:v1:share-sends:${Math.floor(Date.now() / 3600000)}`;
  const sends = await store(['INCR', hourKey]);
  if (sends === 1) await store(['EXPIRE', hourKey, 3700]);
  if (sends > SENDS_PER_HOUR) throw new ShareError(429, 'limit', 'Too many forms were sent in the past hour. Please try again later.');

  // Agent notes are internal: kept aside, never shown to the client, added back on submission.
  const notes = clean(f['next.notes'], 4000);
  delete f['next.notes'];
  const days = Math.max(1, Math.min(90, Number(process.env.FNA_LINK_DAYS) || 30));
  const expiresAt = Date.now() + days * 86400000;
  const token = await createShare(store, { pin, notes, activityId: isValidId(body.activityId) ? body.activityId : '', agentName: d.agentName, expiresAt, data: { f, r: data.r } }, expiresAt);
  if (previous) await removeShare(store, previous);

  const url = `${siteUrl(req)}/financial-needs-analysis/#c=${token}`;
  const expires = new Date(expiresAt).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'America/Los_Angeles' });
  let emailed = false;
  try {
    await sendInvite({
      to: [d.email], cc: d.agentEmail && d.agentEmail.toLowerCase() !== d.email.toLowerCase() ? [d.agentEmail] : [],
      reply_to: d.agentEmail || (process.env.NOTIFY_TO || 'info@opulenceinvestments.net').split(',')[0].trim(),
      subject: `${d.firstName.replace(/\s+/g, ' ')}, pick up where we left off on your Financial Needs Analysis`, html: inviteHtml({ ...d, url, expires }),
    });
    emailed = true;
  } catch (error) { console.error('FNA client link email failed:', error.message); }
  return { ok: true, token, url, expires, emailed };
}

export default async function handler(req, res, deps = {}) {
  res.setHeader('Cache-Control', 'no-store, private');
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'Method not allowed' }); }
  const origin = req.headers.origin || '', host = req.headers['x-forwarded-host'] || req.headers.host || '';
  if (origin && host && origin.replace(/^https?:\/\//, '') !== host) return res.status(403).json({ error: 'Forbidden' });
  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { return res.status(400).json({ error: 'Invalid JSON body.' }); } }
  if (!body || typeof body !== 'object') return res.status(400).json({ error: 'Missing data.' });
  const store = deps.store || kv();
  if (!store) return res.status(503).json({ error: 'Storage is not configured.' });
  try {
    if (body.action === 'send') return res.status(200).json(await send(req, body, store));
    if (body.action === 'open') {
      const { record, rev } = await openShare(store, body.token, body.pin);
      return res.status(200).json({ ok: true, rev, data: record.data, agentName: record.agentName, activityId: record.activityId, expiresAt: record.expiresAt });
    }
    if (body.action === 'save') return res.status(200).json({ ok: true, rev: await saveShare(store, body.token, body.pin, Number(body.rev) || 0, checkData(body.data)) });
    return res.status(400).json({ error: 'Unknown action.' });
  } catch (error) {
    if (error instanceof ShareError) return res.status(error.status).json({ error: error.message, code: error.code });
    console.error('FNA share failed:', error.message);
    return res.status(503).json({ error: 'This is temporarily unavailable. Please try again.' });
  }
}
