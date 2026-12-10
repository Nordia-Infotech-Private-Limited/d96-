/**
 * Nordia Stall D96: saves every landing page / Loss Check submission to this
 * Google Sheet AND emails the team a notification.
 *
 * 1. Put your email address(es) below (comma-separated for several people).
 * 2. Run testSetup once (select it at the top > Run) and approve the permissions.
 * 3. Deploy > New deployment > Type: Web app
 *    Execute as: Me    Who has access: Anyone    > Deploy
 * 4. Copy the Web app URL into formEndpoint in config.js.
 *
 * Excel copy any time: File > Download > Microsoft Excel (.xlsx)
 */
const NOTIFY_EMAIL = 'naveen@nordia.in, sanjay@nordia.in';// <- change this; e.g. 'sales@nordia.in, owner@nordia.in'
const SHEET_NAME = 'Leads';

const COLUMNS = [
  ['createdAt', 'Date and time'], ['source', 'Source'], ['name', 'Name'], ['role', 'Designation'],
  ['phone', 'Mobile'], ['email', 'Email'], ['company', 'Company'], ['interests', 'Interested in'],
  ['nextStep', 'Next step'], ['score', 'Loss Check score'], ['mainProblem', 'Main problem'],
  ['problems', 'All problems'], ['notes', 'Notes'], ['answers', 'Answers (Q1-Q10)']
];

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const d = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (!d.name || !d.company || !d.phone) return out({ ok: false, error: 'missing fields' });

    // 1. Save to the sheet
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sh = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
    if (sh.getLastRow() === 0) {
      sh.appendRow(COLUMNS.map(c => c[1]));
      sh.getRange(1, 1, 1, COLUMNS.length).setFontWeight('bold').setBackground('#fde3d3');
      sh.setFrozenRows(1);
    }
    sh.appendRow(COLUMNS.map(([k]) => {
      if (k === 'createdAt') return new Date(d.createdAt || Date.now());
      if (k === 'answers') return Object.entries(d.answers || {}).map(([q, a]) => q + ':' + a).join(' ');
      if (k === 'score') return d.score == null ? '' : Number(d.score);
      return clean(d[k]);
    }));

    // 2. Email the team (a mail problem never blocks saving)
    try { notify(d); } catch (mailErr) { console.error(mailErr); }

    return out({ ok: true });
  } catch (err) {
    return out({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function notify(d) {
  if (!NOTIFY_EMAIL || NOTIFY_EMAIL.indexOf('@') < 0) return;
  const subject = 'New Stall D96 enquiry: ' + clean(d.company) + ' (' + clean(d.name) + ')';
  const lines = [
    ['Name', clean(d.name) + (d.role ? ' (' + clean(d.role) + ')' : '')],
    ['Company', d.company], ['Mobile', d.phone], ['Email', d.email],
    ['Interested in', d.interests], ['Next step', d.nextStep],
    ['Loss Check score', d.score == null || d.score === '' ? '' : d.score + ' / 100'],
    ['Main problem', d.mainProblem], ['All problems', d.problems], ['Notes', d.notes],
    ['Source', d.source]
  ].filter(([, v]) => v !== undefined && v !== null && String(v).trim() !== '');
  const html = '<h2 style="font-family:Arial;color:#c2410c">New enquiry from the Stall D96 page</h2>' +
    '<table style="font-family:Arial;font-size:14px;border-collapse:collapse">' +
    lines.map(([k, v]) => '<tr><td style="padding:6px 12px 6px 0;color:#555;vertical-align:top"><b>' + k +
      '</b></td><td style="padding:6px 0">' + esc(clean(v)) + '</td></tr>').join('') +
    '</table><p style="font-family:Arial;font-size:13px;color:#777">Saved to the "' + SHEET_NAME +
    '" sheet: ' + SpreadsheetApp.getActiveSpreadsheet().getUrl() + '</p>';
  const text = lines.map(([k, v]) => k + ': ' + clean(v)).join('\n');
  const mail = { to: NOTIFY_EMAIL, subject: subject, body: text, htmlBody: html };
  if (d.email && /^\S+@\S+\.\S+$/.test(d.email)) mail.replyTo = clean(d.email);
  MailApp.sendEmail(mail);
}

/** Run once from the editor: approves permissions, adds a test row and sends a test email. Delete the test row after. */
function testSetup() {
  doPost({ postData: { contents: JSON.stringify({
    createdAt: Date.now(), source: 'Test', name: 'Test Visitor', company: 'Test Foundry',
    phone: '9800000000', nextStep: 'Call me', score: 40, mainProblem: 'Your actual cost per kg is not known'
  }) } });
}

function doGet() { return out({ ok: true, message: 'Nordia D96 endpoint is running' }); }
function clean(v) { return String(v == null ? '' : v).slice(0, 1000); }
function esc(v) { return String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function out(obj) { return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON); }
