/**
 * Nordia Stall D96 – optional local server for the iPad kiosk (../kiosk).
 * The kiosk also works on its own from GitHub Pages; this server adds a local
 * SQLite copy of every lead and the team page (/kiosk/admin.html).
 * Zero dependencies (Node 22.5+ for node:sqlite).
 *
 *   node kiosk-server/server.mjs     -> http://0.0.0.0:8096/kiosk/
 *
 * Env vars (all optional):
 *   PORT=8096
 *   ADMIN_PIN=1234         PIN for /admin.html (default: random, saved in kiosk-server/data/admin-pin.txt)
 *   SHEET_SYNC=0           turn off forwarding leads to the Google Sheet in ../config.js
 *   SHEET_ENDPOINT=https://script.google.com/...   override the sheet endpoint
 *   DATA_DIR=...           where leads.db / leads.jsonl live (default kiosk-server/data)
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const KIOSK = path.join(ROOT, 'kiosk');
const DATA = path.resolve(process.env.DATA_DIR || path.join(HERE, 'data'));
const PORT = Number(process.env.PORT || 8096);
fs.mkdirSync(DATA, { recursive: true });

/* ---------- admin PIN ---------- */
const pinFile = path.join(DATA, 'admin-pin.txt');
let ADMIN_PIN = String(process.env.ADMIN_PIN || '').trim();
if (!ADMIN_PIN) {
  try { ADMIN_PIN = fs.readFileSync(pinFile, 'utf8').trim(); } catch { /* first run */ }
  if (!ADMIN_PIN) { ADMIN_PIN = String(crypto.randomInt(100000, 999999)); fs.writeFileSync(pinFile, ADMIN_PIN + '\n'); }
}

/* ---------- Google Sheet endpoint (same one the public site uses) ---------- */
function sheetEndpoint() {
  if (process.env.SHEET_SYNC === '0') return '';
  if (process.env.SHEET_ENDPOINT) return process.env.SHEET_ENDPOINT;
  try {
    const m = fs.readFileSync(path.join(ROOT, 'config.js'), 'utf8').match(/formEndpoint:\s*"(https:\/\/script\.google\.com\/[^"]+)"/);
    return m ? m[1] : '';
  } catch { return ''; }
}
const SHEET = sheetEndpoint();

/* ---------- database ---------- */
const db = new DatabaseSync(path.join(DATA, 'leads.db'));
db.exec(`PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS leads(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  uid TEXT UNIQUE NOT NULL,
  created_at TEXT NOT NULL,
  source TEXT, name TEXT, role TEXT, phone TEXT, email TEXT, company TEXT, city TEXT,
  interests TEXT, next_step TEXT, score INTEGER, main_problem TEXT, problems TEXT,
  notes TEXT, answers TEXT,
  synced INTEGER NOT NULL DEFAULT 0, sync_error TEXT
);`);
const insertLead = db.prepare(`INSERT OR IGNORE INTO leads
  (uid,created_at,source,name,role,phone,email,company,city,interests,next_step,score,main_problem,problems,notes,answers,synced)
  VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
const backup = path.join(DATA, 'leads.jsonl');

const FIELDS = ['source', 'name', 'role', 'phone', 'email', 'company', 'city', 'interests', 'nextStep', 'mainProblem', 'problems', 'notes'];
const clean = (v, n = 500) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n);

function validate(b) {
  const r = {};
  for (const k of FIELDS) r[k] = clean(b[k], k === 'problems' || k === 'notes' ? 1500 : 300);
  r.uid = /^[a-zA-Z0-9-]{8,64}$/.test(String(b.uid || '')) ? b.uid : crypto.randomUUID();
  const t = Number(b.createdAt);
  r.createdAt = new Date(Number.isFinite(t) && t > 1.6e12 && t < Date.now() + 864e5 ? t : Date.now()).toISOString();
  r.score = b.score === null || b.score === '' || b.score === undefined ? null : Math.max(0, Math.min(100, Math.round(Number(b.score)) || 0));
  const ans = b.answers && typeof b.answers === 'object' ? b.answers : {};
  r.answers = Object.entries(ans).slice(0, 20).map(([q, a]) => clean(q, 6) + ':' + clean(a, 2)).join(' ');
  const miss = [];
  if (!r.name) miss.push('name');
  if (!r.company) miss.push('company');
  if (!/^\+?[\d\s-]{8,}$/.test(r.phone)) miss.push('phone');
  if (r.email && !/^\S+@\S+\.\S+$/.test(r.email)) miss.push('email');
  return { r, miss };
}

/* ---------- sheet sync worker ---------- */
let syncing = false;
async function syncSheet() {
  if (!SHEET || syncing) return;
  syncing = true;
  try {
    const rows = db.prepare('SELECT * FROM leads WHERE synced=0 ORDER BY id LIMIT 20').all();
    for (const l of rows) {
      const body = {
        createdAt: Date.parse(l.created_at), source: l.source, name: l.name, role: l.role, phone: l.phone,
        email: l.email, company: l.company, interests: l.interests, nextStep: l.next_step, score: l.score,
        mainProblem: l.main_problem, problems: l.problems,
        notes: [l.city ? 'City: ' + l.city : '', l.notes].filter(Boolean).join(' | '),
        answers: Object.fromEntries(String(l.answers || '').split(' ').filter(Boolean).map(p => p.split(':')))
      };
      try {
        const res = await fetch(SHEET, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body), signal: AbortSignal.timeout(20000) });
        const j = await res.json().catch(() => ({}));
        if (j.ok === true) db.prepare('UPDATE leads SET synced=1, sync_error=NULL WHERE id=?').run(l.id);
        else { db.prepare('UPDATE leads SET sync_error=? WHERE id=?').run(clean(j.error || 'HTTP ' + res.status, 200), l.id); break; }
      } catch (e) {
        db.prepare('UPDATE leads SET sync_error=? WHERE id=?').run(clean(e.message, 200), l.id);
        break; // offline – try again next round
      }
    }
  } finally { syncing = false; }
}
if (SHEET) setInterval(syncSheet, 30000).unref();

/* ---------- helpers ---------- */
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };
// Only these files from the repo root are exposed (shared with the public site).
// Same URL layout as GitHub Pages: /kiosk/* plus these repo-root files the kiosk reads with ../
const SHARED = Object.fromEntries(['questions.js', 'config.js', 'foundry-floor.webp'].map(f => ['/' + f, path.join(ROOT, f)]));
const SEC = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'SAMEORIGIN' };

function send(res, code, body, type = 'application/json; charset=utf-8', extra = {}) {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store', ...SEC, ...extra });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}
function readBody(req, limit = 32 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > limit) { reject(new Error('too large')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}
const fails = new Map(); // ip -> {n, until}
function checkPin(req) {
  const ip = req.socket.remoteAddress || '?';
  const f = fails.get(ip);
  if (f && f.until > Date.now()) return 'locked';
  const given = Buffer.from(String(req.headers['x-admin-pin'] || ''));
  const want = Buffer.from(ADMIN_PIN);
  const ok = given.length === want.length && crypto.timingSafeEqual(given, want);
  if (ok) { fails.delete(ip); return 'ok'; }
  const n = (f?.n || 0) + 1;
  fails.set(ip, { n, until: n >= 5 ? Date.now() + 60000 : 0 });
  return 'bad';
}
const csvCell = (v, k) => {
  let s = String(v ?? '');
  // phone numbers: force Excel to keep them as text (no "+91" formula, no 9.19E+11)
  if (k === 'phone' && /^\+?[\d\s-]{6,}$/.test(s)) return '"=""' + s + '"""';
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // stop spreadsheet formula injection
  return '"' + s.replace(/"/g, '""') + '"';
};

/* ---------- server ---------- */
// Last-resort guards: one bad request must never take the kiosk server down.
process.on('unhandledRejection', e => console.error('[unhandled]', e));
process.on('uncaughtException', e => console.error('[uncaught]', e));

const server = http.createServer(async (req, res) => {
  let p;
  try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); }
  catch { return send(res, 400, 'Bad request', 'text/plain'); }
  try {
    if (p === '/api/leads' && req.method === 'POST') {
      let b;
      try { b = JSON.parse(await readBody(req)); } catch { return send(res, 400, { ok: false, error: 'bad json' }); }
      const { r, miss } = validate(b || {});
      if (miss.length) return send(res, 422, { ok: false, error: 'missing ' + miss.join(', ') });
      const info = insertLead.run(r.uid, r.createdAt, r.source, r.name, r.role, r.phone, r.email, r.company, r.city,
        r.interests, r.nextStep, r.score, r.mainProblem, r.problems, r.notes, r.answers, SHEET ? 0 : 1);
      if (info.changes) {
        fs.appendFile(backup, JSON.stringify(r) + '\n', () => {});
        console.log(`[lead] ${r.createdAt}  ${r.name} · ${r.company} · ${r.phone} · ${r.source}${r.score != null ? ' · score ' + r.score : ''}`);
        syncSheet();
      }
      return send(res, 200, { ok: true });
    }
    if (p === '/api/stats' && req.method === 'GET') {
      const today = new Date(); today.setHours(0, 0, 0, 0);
      const total = db.prepare('SELECT COUNT(*) n FROM leads').get().n;
      const todayN = db.prepare('SELECT COUNT(*) n FROM leads WHERE created_at >= ?').get(today.toISOString()).n;
      return send(res, 200, { total, today: todayN });
    }
    if ((p === '/api/leads' || p === '/api/leads.csv') && req.method === 'GET') {
      const pin = checkPin(req);
      if (pin !== 'ok') return send(res, pin === 'locked' ? 429 : 401, { ok: false, error: pin === 'locked' ? 'Too many tries. Wait a minute.' : 'Wrong PIN' });
      const rows = db.prepare('SELECT * FROM leads ORDER BY id DESC').all();
      if (p === '/api/leads.csv') {
        const cols = [['created_at', 'Date and time'], ['source', 'Source'], ['name', 'Name'], ['role', 'Designation'], ['phone', 'Mobile'], ['email', 'Email'], ['company', 'Company'], ['city', 'City'], ['interests', 'Interested in'], ['next_step', 'Next step'], ['score', 'Score'], ['main_problem', 'Main problem'], ['problems', 'All problems'], ['notes', 'Notes'], ['answers', 'Answers']];
        const csv = '﻿' + [cols.map(c => csvCell(c[1])).join(','), ...rows.map(l => cols.map(([k]) => csvCell(k === 'created_at' ? new Date(l[k]).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) : l[k], k)).join(','))].join('\r\n');
        return send(res, 200, csv, 'text/csv; charset=utf-8', { 'Content-Disposition': 'attachment; filename="d96-kiosk-leads.csv"' });
      }
      const pending = rows.filter(r => !r.synced).length;
      return send(res, 200, { ok: true, sheet: SHEET ? 'on' : 'off', pending, leads: rows });
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, { ok: false });

    /* static files */
    if (p === '/' || p === '/kiosk') { res.writeHead(302, { Location: '/kiosk/', ...SEC }); return res.end(); }
    let file;
    if (SHARED[p]) file = SHARED[p];
    else if (p.startsWith('/kiosk/')) {
      const rel = p.endsWith('/') ? p + 'index.html' : p;
      file = path.resolve(KIOSK, '.' + rel.slice('/kiosk'.length));
      if (!file.startsWith(KIOSK + path.sep)) return send(res, 403, 'Forbidden', 'text/plain');
    } else return send(res, 404, 'Not found', 'text/plain');
    fs.stat(file, (err, st) => {
      if (err || !st.isFile()) return send(res, 404, 'Not found', 'text/plain');
      const ext = path.extname(file).toLowerCase();
      const cache = ext === '.woff2' || ext === '.webp' ? 'public, max-age=86400' : 'no-cache';
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Content-Length': st.size, 'Cache-Control': cache, ...SEC });
      if (req.method === 'HEAD') return res.end();
      fs.createReadStream(file).pipe(res);
    });
  } catch (e) {
    console.error(e);
    send(res, 500, { ok: false, error: 'server error' });
  }
});

server.listen(PORT, '0.0.0.0', () => {
  const ips = Object.values(os.networkInterfaces()).flat().filter(i => i && i.family === 'IPv4' && !i.internal).map(i => i.address);
  console.log('\n  Nordia D96 kiosk is running');
  console.log(`  Kiosk:  http://localhost:${PORT}/kiosk/` + ips.map(ip => `\n          http://${ip}:${PORT}/kiosk/`).join(''));
  console.log(`  Admin:  http://localhost:${PORT}/kiosk/admin.html   PIN: ${ADMIN_PIN}`);
  console.log(`  Data:   ${path.join(DATA, 'leads.db')}  (+ leads.jsonl backup)`);
  console.log(`  Google Sheet sync: ${SHEET ? 'ON' : 'OFF'}\n`);
  if (SHEET) syncSheet();
});
