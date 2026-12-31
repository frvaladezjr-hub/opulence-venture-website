import { checklistFor } from './case-checklists.mjs';

const $ = (sel) => document.querySelector(sel);
const MAX = 25 * 1024 * 1024;
const OK_EXT = /\.(pdf|png|jpe?g|heic|gif|webp|tiff?|docx?|xlsx?|csv|txt|pptx?)$/i;
// Production posts straight to the Google Apps Script web app named in the signed link.
// Private previews route through the preview proxy instead.
const forwarded = '__PORT_8010__';

function readToken() {
  const hash = new URLSearchParams(location.hash.slice(1));
  const query = new URLSearchParams(location.search);
  return hash.get('t') || query.get('t') || '';
}

function decode(token) {
  const part = token.split('.')[0] || '';
  const b64 = part.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((part.length + 3) % 4);
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes));
}

function message(title, text) {
  const box = $('[data-cu-message]');
  box.innerHTML = '';
  const h = document.createElement('h2'); h.textContent = title;
  const p = document.createElement('p'); p.textContent = text;
  box.append(h, p);
  box.hidden = false;
}

function sizeLabel(n) {
  return n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
}

const token = readToken();
let payload = null;
try { payload = token ? decode(token) : null; } catch { payload = null; }

if (!payload || !payload.f || !payload.u) {
  message('This upload link is incomplete', 'Please use the upload button in your confirmation email. If it still does not work, contact Opulence Venture Group.');
} else if (Date.now() > payload.e) {
  message('This upload link has expired', 'Upload links stay active for a limited time to protect client documents. Contact the Advance Planning Division and we will send a new one.');
} else {
  start(payload);
}

function start(p) {
  if (p.k === 'fna') {
    // Financial Needs Analysis link: client-facing wording.
    const h1 = document.querySelector('.page-header-content h1');
    if (h1) h1.textContent = 'Upload Your Documents';
    const eyebrow = document.querySelector('.page-header-content .eyebrow');
    if (eyebrow) eyebrow.textContent = 'Financial Needs Analysis';
    const lead = document.querySelector('.page-header-content p');
    if (lead) lead.textContent = 'Send your documents straight to the Opulence Venture Group team\'s secure client folder.';
    const crumb = document.querySelector('.breadcrumb span:last-child');
    if (crumb) crumb.textContent = 'Upload Your Documents';
    document.title = 'Upload Your Documents | Opulence Venture Group';
    const rowLabel = (sel) => { const el = document.querySelector(sel); return el && el.closest('.cu-case-row').querySelector('span'); };
    const agentLabel = rowLabel('[data-cu-agent]'); if (agentLabel) agentLabel.textContent = p.a && p.a !== p.c ? 'Agent' : 'Submitted by';
    const areasLabel = rowLabel('[data-cu-areas]'); if (areasLabel) areasLabel.textContent = 'Form';
  }
  const endpoint = forwarded.startsWith('__') ? p.u : new URL(forwarded + '/api/case-script', document.baseURI).href;
  $('[data-cu-client]').textContent = p.c || '—';
  $('[data-cu-agent]').textContent = p.a || '—';
  $('[data-cu-areas]').textContent = p.k === 'fna' ? 'Financial Needs Analysis' : (p.n || []).map((a) => a.replace(/\s*\(.*\)\s*$/, '')).join(', ') || '—';
  $('[data-cu-expires]').textContent = new Date(p.e).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });

  const list = $('[data-cu-checklist]');
  for (const g of checklistFor(p.n)) {
    const wrap = document.createElement('div'); wrap.className = 'cu-group';
    const h = document.createElement('h3'); h.textContent = g.area === 'Financial Needs Analysis' ? 'Helpful documents' : g.area.replace(/\s*\(.*\)\s*$/, '');
    const ul = document.createElement('ul');
    for (const item of g.items) { const li = document.createElement('li'); li.textContent = item; ul.append(li); }
    wrap.append(h, ul); list.append(wrap);
  }
  $('[data-cu-app]').hidden = false;

  let files = [];
  const input = $('[data-cu-input]');
  const drop = $('[data-cu-drop]');
  const ul = $('[data-cu-files]');
  const submit = $('[data-cu-submit]');
  const status = $('[data-cu-status]');
  let busy = false;

  function render() {
    ul.innerHTML = '';
    files.forEach((entry, i) => {
      const li = document.createElement('li');
      const name = document.createElement('span'); name.className = 'cu-name'; name.textContent = entry.file.name;
      const size = document.createElement('span'); size.className = 'cu-size'; size.textContent = sizeLabel(entry.file.size);
      li.append(name, size);
      if (entry.state) {
        const st = document.createElement('span'); st.className = 'cu-state'; st.dataset.s = entry.state;
        st.textContent = { uploading: 'Uploading…', done: 'Uploaded', error: entry.error || 'Failed' }[entry.state];
        li.append(st);
      }
      if (!busy && entry.state !== 'done') {
        const rm = document.createElement('button'); rm.type = 'button'; rm.setAttribute('aria-label', `Remove ${entry.file.name}`); rm.textContent = '×';
        rm.addEventListener('click', () => { files.splice(i, 1); render(); });
        li.append(rm);
      }
      ul.append(li);
    });
    submit.disabled = busy || !files.some((f) => f.state !== 'done');
  }

  function add(list) {
    const skipped = [];
    for (const file of list) {
      if (!OK_EXT.test(file.name)) { skipped.push(`${file.name} (file type not accepted)`); continue; }
      if (file.size > MAX) { skipped.push(`${file.name} (over 25 MB)`); continue; }
      if (files.some((f) => f.file.name === file.name && f.file.size === file.size)) continue;
      files.push({ file, state: '' });
    }
    status.textContent = skipped.length ? `Not added: ${skipped.join(', ')}.` : '';
    render();
  }

  input.addEventListener('change', () => { add(input.files); input.value = ''; });
  ['dragenter', 'dragover'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.dataset.over = 'true'; }));
  ['dragleave', 'drop'].forEach((t) => drop.addEventListener(t, () => { drop.dataset.over = 'false'; }));
  drop.addEventListener('drop', (e) => { e.preventDefault(); add(e.dataTransfer.files); });

  const toBase64 = (file) => new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1] || '');
    r.onerror = () => reject(new Error('Could not read the file.'));
    r.readAsDataURL(file);
  });

  async function post(body) {
    const res = await fetch(endpoint, { method: 'POST', body: JSON.stringify(body), redirect: 'follow' });
    const data = await res.json().catch(() => ({ ok: false, error: 'Unexpected response.' }));
    if (!data.ok) throw new Error(data.error || 'Upload failed.');
    return data;
  }

  submit.addEventListener('click', async () => {
    busy = true; render();
    const uploaded = [];
    for (const entry of files) {
      if (entry.state === 'done') continue;
      entry.state = 'uploading'; render();
      status.textContent = `Uploading ${entry.file.name}…`;
      try {
        const data = await toBase64(entry.file);
        await post({ action: 'upload', token, name: entry.file.name, mimeType: entry.file.type, data });
        entry.state = 'done'; uploaded.push(entry.file.name);
      } catch (err) {
        entry.state = 'error'; entry.error = err.message;
      }
      render();
    }
    if (uploaded.length) {
      try { await post({ action: 'uploadDone', token, files: uploaded, note: $('[data-cu-note]').value }); } catch { /* files are saved even if the notice fails */ }
    }
    busy = false;
    const failed = files.filter((f) => f.state === 'error').length;
    if (uploaded.length && !failed) {
      $('[data-cu-app]').hidden = true;
      $('[data-cu-done-text]').textContent = `${uploaded.length} file${uploaded.length === 1 ? '' : 's'} saved to the ${p.c} ${p.k === 'fna' ? 'client' : 'case'} folder. ${p.k === 'fna' ? 'The Opulence Venture Group team' : 'The Advanced Planning team'} has been notified.`;
      $('[data-cu-done]').hidden = false;
      status.textContent = '';
    } else {
      status.textContent = failed ? `${failed} file${failed === 1 ? '' : 's'} did not upload. You can try again.` : '';
      files.forEach((f) => { if (f.state === 'error') f.state = ''; });
    }
    render();
  });

  $('[data-cu-more]').addEventListener('click', () => {
    files = []; $('[data-cu-note]').value = ''; render();
    $('[data-cu-done]').hidden = true; $('[data-cu-app]').hidden = false;
  });
}
