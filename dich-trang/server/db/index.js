import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DATA_ROOT } from '../config.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SCHEMA = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');

/**
 * Multi-profile: every profile ("tủ sách") is a separate folder with its own SQLite file and images.
 * profiles.json in DATA_ROOT lists them. There is no limit on profiles, books or rows.
 */
const PROFILES_FILE = path.join(DATA_ROOT, 'profiles.json');

export function readProfiles() {
  try {
    return JSON.parse(fs.readFileSync(PROFILES_FILE, 'utf8'));
  } catch {
    const init = { active: 'default', list: [{ id: 'default', name: 'Tủ sách của tôi' }] };
    fs.writeFileSync(PROFILES_FILE, JSON.stringify(init, null, 2));
    return init;
  }
}
export function writeProfiles(p) {
  fs.writeFileSync(PROFILES_FILE, JSON.stringify(p, null, 2));
}

let db = null;
let current = null;

export function profileDir(id = current) {
  return path.join(DATA_ROOT, 'profiles', id);
}
export function mediaDir() {
  const d = path.join(profileDir(), 'media');
  fs.mkdirSync(d, { recursive: true });
  return d;
}
export function sourcesDir() {
  const d = path.join(profileDir(), 'sources');
  fs.mkdirSync(d, { recursive: true });
  return d;
}

export function openProfile(id) {
  if (db) db.close();
  current = id;
  fs.mkdirSync(profileDir(id), { recursive: true });
  db = new Database(path.join(profileDir(id), 'library.db'));
  db.pragma('busy_timeout = 10000');
  db.exec(SCHEMA);
  migrate(db);
  return db;
}

function migrate(d) {
  // Forward-compatible column additions go here (idempotent).
  const cols = d.prepare("PRAGMA table_info(books)").all().map((c) => c.name);
  if (!cols.includes('collection')) d.exec('ALTER TABLE books ADD COLUMN collection TEXT');
}

export function getDb() {
  if (!db) openProfile(readProfiles().active);
  return db;
}
export function currentProfile() {
  getDb();
  return current;
}

export function closeDb() {
  if (db) db.close();
  db = null;
}

// ---- settings helpers ----
export function getSetting(key, fallback = null) {
  const row = getDb().prepare('SELECT value FROM settings WHERE key=?').get(key);
  if (!row) return fallback;
  try { return JSON.parse(row.value); } catch { return row.value; }
}
export function setSetting(key, value) {
  getDb().prepare('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value')
    .run(key, JSON.stringify(value));
}
