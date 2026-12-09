import SCHEMA from './schema.sql?raw';
import { Database } from './sqlite.js';
import { readFile, writeFile } from '../storage.js';

/**
 * Multi-profile: every profile ("tủ sách") has its own SQLite file and its own media folder.
 * The profile list lives in profiles.json (cached in memory, loaded once at start-up).
 */
let profiles = null;
export async function loadProfiles() {
  try { const f = await readFile('profiles.json'); profiles = f ? JSON.parse(await f.text()) : null; } catch { profiles = null; }
  if (!profiles?.list?.length) { profiles = { active: 'default', list: [{ id: 'default', name: 'Tủ sách của tôi' }] }; await writeFile('profiles.json', JSON.stringify(profiles)); }
  return profiles;
}
export function readProfiles() { return JSON.parse(JSON.stringify(profiles)); }
export function writeProfiles(p) { profiles = p; writeFile('profiles.json', JSON.stringify(p)).catch(() => {}); }

let db = null;
let current = null;

export const profileDir = (id = current) => `profiles/${id}`;
export const mediaDir = () => `${profileDir()}/media`;
export const sourcesDir = () => `${profileDir()}/sources`;
export const dbFile = (id) => `/profile-${id}.db`;

export function openProfile(id) {
  if (db) db.close();
  current = id;
  db = new Database(dbFile(id));
  db.exec(SCHEMA);
  migrate(db);
  return db;
}

function migrate(d) {
  const cols = d.prepare('PRAGMA table_info(books)').all().map((c) => c.name);
  if (!cols.includes('collection')) d.exec('ALTER TABLE books ADD COLUMN collection TEXT');
  for (const [c, t] of [['tags', 'TEXT'], ['summary', 'TEXT'], ['favorite', 'INTEGER NOT NULL DEFAULT 0'], ['rating', 'INTEGER NOT NULL DEFAULT 0'], ['artist', 'TEXT'], ['status_label', 'TEXT'], ['origin', 'TEXT'], ['translator', 'TEXT'], ['source_note', 'TEXT'], ['alt_title', 'TEXT'], ['merge_into', 'INTEGER'], ['merge_volume', 'TEXT']]) {
    if (!cols.includes(c)) d.exec(`ALTER TABLE books ADD COLUMN ${c} ${t}`);
  }
  const ccols = d.prepare('PRAGMA table_info(chapters)').all().map((c) => c.name);
  if (!ccols.includes('volume')) d.exec('ALTER TABLE chapters ADD COLUMN volume TEXT');
}

export function getDb() {
  if (!db) openProfile(profiles?.active || 'default');
  return db;
}
export function currentProfile() { getDb(); return current; }
export function closeDb() { if (db) db.close(); db = null; }

export function getSetting(key, fallback = null) {
  const row = getDb().prepare('SELECT value FROM settings WHERE key=?').get(key);
  if (!row) return fallback;
  try { return JSON.parse(row.value); } catch { return row.value; }
}
export function setSetting(key, value) {
  getDb().prepare('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(key, JSON.stringify(value));
}
