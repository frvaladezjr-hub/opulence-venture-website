/**
 * Opulence Case Design: Google Drive + Gmail helper.
 *
 * Runs inside the valadezassistant87@gmail.com Google account as a web app.
 * The website calls it to:
 *   createCase  - make the case folder, Case Summary doc and tracker row
 *   sendMail    - send an email from this Gmail account
 *   upload      - save one uploaded document into a case folder
 *   uploadDone  - update the tracker and notify the review team
 *
 * createCase and sendMail require the shared secret. upload and uploadDone
 * require a signed, expiring case link created by the website.
 * Settings live in Config.gs.
 */

function doGet() {
  return json_({ ok: true, service: 'opulence-case-design' });
}

function doPost(e) {
  var body;
  try {
    body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  } catch (err) {
    return json_({ ok: false, error: 'Invalid request.' });
  }
  try {
    switch (body.action) {
      case 'createCase': requireSecret_(body); return json_(createCase_(body.data || {}));
      case 'sendMail': requireSecret_(body); return json_(sendMail_(body.mail || {}));
      case 'upload': return json_(upload_(body));
      case 'uploadDone': return json_(uploadDone_(body));
      default: return json_({ ok: false, error: 'Unknown action.' });
    }
  } catch (err) {
    console.error(err && err.stack || err);
    return json_({ ok: false, error: String(err && err.message || err) });
  }
}

function json_(value) {
  return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);
}

function requireSecret_(body) {
  if (!body.secret || body.secret !== CONFIG.SECRET) throw new Error('Not authorized.');
}

function clean_(value, max) {
  return String(value == null ? '' : value).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max || 200);
}

function monthFolder_(root) {
  var tz = Session.getScriptTimeZone() || 'America/Los_Angeles';
  var name = Utilities.formatDate(new Date(), tz, 'yyyy-MM MMMM');
  var it = root.getFoldersByName(name);
  return it.hasNext() ? it.next() : root.createFolder(name);
}

function shortArea_(area) {
  return clean_(area, 80).replace(/\s*\(.*\)\s*$/, '').split(/\s*\/\s*|\s+or\s+/)[0];
}

function createCase_(d) {
  var root = DriveApp.getFolderById(CONFIG.ROOT_FOLDER_ID);
  var month = monthFolder_(root);
  var areas = (d.areas || []).map(function (a) { return clean_(a, 140); });
  var name = [clean_(d.client, 80) || 'Client', shortArea_(areas[0] || 'Case'), clean_(d.agent, 60)]
    .filter(String).join(' – ').replace(/[\\/]/g, '-');
  var folder = month.createFolder(name);

  var doc = DocumentApp.create('Case Summary – ' + (clean_(d.client, 80) || 'Client'));
  var bodyEl = doc.getBody();
  bodyEl.appendParagraph('Case Summary').setHeading(DocumentApp.ParagraphHeading.HEADING1);
  (d.summary || []).forEach(function (pair) {
    if (pair && pair[0] === '#') {
      bodyEl.appendParagraph(clean_(pair[1], 120)).setHeading(DocumentApp.ParagraphHeading.HEADING2);
      return;
    }
    var p = bodyEl.appendParagraph('');
    p.appendText(clean_(pair[0], 80) + ': ').setBold(true);
    p.appendText(String(pair[1] == null || pair[1] === '' ? '—' : pair[1]).slice(0, 4000)).setBold(false);
  });
  doc.saveAndClose();
  DriveApp.getFileById(doc.getId()).moveTo(folder);

  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var sheet = SpreadsheetApp.openById(CONFIG.SHEET_ID).getSheets()[0];
    sheet.appendRow([
      new Date(), clean_(d.client, 120), areas.join('\n'), clean_(d.agent, 120), clean_(d.agentEmail, 160),
      clean_(d.timeframe, 40), 0, '', 'New', folder.getUrl(),
    ]);
  } finally {
    lock.releaseLock();
  }
  return { ok: true, folderId: folder.getId(), folderUrl: folder.getUrl() };
}

function sendMail_(m) {
  var to = (m.to || []).map(function (x) { return clean_(x, 160); }).filter(String);
  if (!to.length) throw new Error('No recipients.');
  var options = { htmlBody: String(m.html || ''), name: clean_(m.name || 'Opulence Venture Group', 80) };
  if (m.replyTo) options.replyTo = clean_(m.replyTo, 160);
  if (m.cc && m.cc.length) options.cc = m.cc.join(',');
  MailApp.sendEmail(to.join(','), clean_(m.subject, 200), String(m.text || 'Please view this message in an email app that shows HTML.'), options);
  return { ok: true };
}

// ---- signed case links -------------------------------------------------

function b64urlNoPad_(bytes) {
  return Utilities.base64EncodeWebSafe(bytes).replace(/=+$/, '');
}

function verifyToken_(token) {
  var parts = String(token || '').split('.');
  if (parts.length !== 2) throw new Error('This upload link is not valid.');
  var expected = b64urlNoPad_(Utilities.computeHmacSha256Signature(parts[0], CONFIG.SECRET));
  if (expected !== parts[1]) throw new Error('This upload link is not valid.');
  var padded = parts[0] + '===='.slice((parts[0].length % 4) || 4);
  var payload = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(padded)).getDataAsString());
  if (!payload.f || !payload.e || Date.now() > payload.e) throw new Error('This upload link has expired. Please contact the Advance Planning Division for a new one.');
  return payload;
}

var ALLOWED_EXT_ = /\.(pdf|png|jpe?g|heic|gif|webp|tiff?|docx?|xlsx?|csv|txt|pptx?)$/i;

function upload_(body) {
  var p = verifyToken_(body.token);
  var name = clean_(body.name, 180).replace(/[\\/]/g, '-');
  if (!name || !ALLOWED_EXT_.test(name)) throw new Error('That file type is not accepted.');
  var bytes = Utilities.base64Decode(String(body.data || ''));
  if (!bytes.length) throw new Error('The file was empty.');
  if (bytes.length > 25 * 1024 * 1024) throw new Error('Files must be 25 MB or smaller.');
  var folder = DriveApp.getFolderById(p.f);
  var file = folder.createFile(Utilities.newBlob(bytes, clean_(body.mimeType, 120) || 'application/octet-stream', name));
  return { ok: true, id: file.getId(), name: file.getName() };
}

function esc_(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function uploadDone_(body) {
  var p = verifyToken_(body.token);
  var files = (body.files || []).map(function (f) { return clean_(f, 180); }).filter(String).slice(0, 50);
  if (!files.length) return { ok: true };
  var folder = DriveApp.getFolderById(p.f);
  var note = clean_(body.note, 2000);

  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var sheet = SpreadsheetApp.openById(CONFIG.SHEET_ID).getSheets()[0];
    var hit = sheet.createTextFinder(p.f).matchEntireCell(false).findNext();
    if (hit) {
      var r = hit.getRow();
      var count = Number(sheet.getRange(r, 7).getValue()) || 0;
      sheet.getRange(r, 7, 1, 2).setValues([[count + files.length, new Date()]]);
      var status = sheet.getRange(r, 9);
      if (status.getValue() === 'New' || status.getValue() === '') status.setValue('Documents received');
    }
  } finally {
    lock.releaseLock();
  }

  var list = files.map(function (f) { return '<li style="margin:0 0 4px;">' + esc_(f) + '</li>'; }).join('');
  var html = '<div style="font:14px/1.6 Arial,sans-serif;color:#4b5d6f;max-width:560px;">' +
    '<div style="background:#0f1e2e;color:#fff;padding:18px 22px;border-radius:4px 4px 0 0;">' +
    '<div style="font:600 10px/1.4 Arial,sans-serif;letter-spacing:.17em;text-transform:uppercase;color:#a9bdd6;">Advance Planning Division</div>' +
    '<div style="font:400 20px/1.3 Georgia,serif;padding-top:6px;">Case documents uploaded</div></div>' +
    '<div style="border:1px solid #c9d6e2;border-top:0;padding:20px 22px;border-radius:0 0 4px 4px;">' +
    '<p style="margin:0 0 12px;"><strong style="color:#0f1e2e;">' + esc_(p.a) + '</strong> uploaded ' + files.length +
    ' file' + (files.length === 1 ? '' : 's') + ' for <strong style="color:#0f1e2e;">' + esc_(p.c) + '</strong>.</p>' +
    '<p style="margin:0 0 6px;">Areas of need: ' + esc_((p.n || []).join(', ')) + '</p>' +
    '<ul style="margin:10px 0 14px;padding-left:20px;">' + list + '</ul>' +
    (note ? '<p style="margin:0 0 14px;"><strong style="color:#0f1e2e;">Agent note:</strong> ' + esc_(note) + '</p>' : '') +
    '<p style="margin:18px 0;"><a href="' + esc_(folder.getUrl()) + '" style="display:inline-block;background:#1f5c8c;color:#fff;text-decoration:none;font:600 14px/1 Arial,sans-serif;padding:12px 22px;border-radius:6px;">Open Case Folder</a></p>' +
    '<p style="margin:0;font-size:12px;color:#7c8fa0;">The folder opens only for people it is shared with. Tracker: ' +
    '<a href="https://docs.google.com/spreadsheets/d/' + CONFIG.SHEET_ID + '/edit" style="color:#1f5c8c;">Case Design Tracker</a></p>' +
    '</div></div>';
  MailApp.sendEmail(CONFIG.TEAM_EMAILS.join(','), 'Case documents uploaded: ' + clean_(p.c, 100) + ' (' + files.length + ' file' + (files.length === 1 ? '' : 's') + ')',
    'Documents were uploaded for ' + p.c + '. Open the case folder: ' + folder.getUrl(),
    { htmlBody: html, name: 'Opulence Case Design', replyTo: p.m || undefined });
  return { ok: true };
}

/** Run once from the editor to approve Drive, Sheets, Docs and Gmail access. */
function authorize() {
  DriveApp.getFolderById(CONFIG.ROOT_FOLDER_ID).getName();
  SpreadsheetApp.openById(CONFIG.SHEET_ID).getName();
  MailApp.getRemainingDailyQuota();
}
