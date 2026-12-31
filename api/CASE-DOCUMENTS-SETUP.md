# Case documents: Discovery Form checklist + Google Drive upload

After an agent submits the Agent Discovery Form, `api/discovery.mjs`:

1. Calls the Google Apps Script web app (`google-apps-script/Code.gs`, running in the
   valadezassistant87@gmail.com account) to create a case folder under
   **Case Design Submissions / YYYY-MM Month**, a **Case Summary** Google Doc, and a row in
   the **Case Design Tracker** sheet.
2. Sends the agent confirmation with the document checklist for the selected Areas of Need
   (`case-checklists.mjs`) and an **Upload Case Documents** button.

The button opens `case-upload.html#t=<signed link>`. The page posts each file straight to the
Apps Script web app, which checks the link's signature and expiry, saves the file in that case
folder, updates the tracker and emails the review team.

If the Apps Script is not configured or fails, the submission still goes through and the
emails go out without the upload section.

## Environment variables (Vercel)

| Name | Value |
| --- | --- |
| `CASE_SCRIPT_URL` | Apps Script web app URL (`https://script.google.com/macros/s/.../exec`) |
| `CASE_SCRIPT_SECRET` | Same value as `CONFIG.SECRET` in the Apps Script `Config.gs` |
| `CASE_EMAIL_VIA` | `gmail` to send both emails from the Apps Script Gmail account, `resend` to keep Resend |
| `CASE_LINK_DAYS` | Optional. Upload link lifetime in days (default 30) |
| `SITE_URL` | Optional. Public site address used in upload links (defaults to the request host) |

## Apps Script deployment

Deploy > New deployment > Web app, Execute as **Me**, Who has access **Anyone**.
After changing the script code, use Deploy > Manage deployments > edit > New version so the
URL stays the same.

## Financial Needs Analysis

`api/fna.mjs` uses the same Apps Script and environment variables. Each submitted FNA
creates a folder named "<Client> – Financial Needs Analysis – <Agent>" in the same month
folder, saves the FNA PDF and a Case Summary doc there, and adds a tracker row. The
received screen and a client email (agent copied) show the FNA checklist plus an
**Upload Documents** button (`case-upload.html`, link kind `fna`). Business owners also get
the Business Owner Documents list. No Apps Script change or redeploy is needed.
