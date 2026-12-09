/**
 * SQLite in the browser (official sqlite-wasm build), persisted in the Origin Private File System through the
 * "SAH pool" VFS: real, synchronous SQLite inside the engine worker — durable across restarts, no server needed.
 * The wrapper mimics the small subset of the better-sqlite3 API the engine uses (prepare/get/all/run/exec/transaction).
 */
import sqlite3InitModule from '@sqlite.org/sqlite-wasm';

let sqlite3 = null;
let pool = null;
export let persistent = true;

export async function initSqlite() {
  if (sqlite3) return;
  sqlite3 = await sqlite3InitModule({ print: () => {}, printErr: () => {} });
  try {
    pool = await sqlite3.installOpfsSAHPoolVfs({ name: 'dichtrang-pool', directory: '/dichtrang-db', initialCapacity: 8, clearOnInit: false });
  } catch (e) {
    // Another window already holds the library open, or OPFS is unavailable (very old browser / private mode).
    if (String(e?.message || e).match(/access handle|NoModificationAllowed|locked|InvalidState/i)) throw new Error('ALREADY_OPEN');
    persistent = false;
    pool = null;
  }
}

const norm = (args) => args.map((a) => (a === undefined ? null : typeof a === 'boolean' ? Number(a) : a));

class Statement {
  constructor(db, sql) { this.db = db; this.sql = sql; }
  _run(args, fn) {
    const st = this.db.raw.prepare(this.sql);
    try {
      if (args.length === 1 && args[0] && typeof args[0] === 'object' && !Array.isArray(args[0]) && !(args[0] instanceof Uint8Array)) {
        const o = {}; for (const [k, v] of Object.entries(args[0])) o[/^[:@$]/.test(k) ? k : `@${k}`] = v === undefined ? null : typeof v === 'boolean' ? Number(v) : v;
        st.bind(o);
      } else if (args.length) st.bind(norm(args.flat()));
      return fn(st);
    } finally { st.finalize(); }
  }
  get(...args) { return this._run(args, (st) => (st.step() ? st.get({}) : undefined)); }
  all(...args) { return this._run(args, (st) => { const out = []; while (st.step()) out.push(st.get({})); return out; }); }
  iterate(...args) { return this.all(...args)[Symbol.iterator](); }
  run(...args) {
    this._run(args, (st) => { while (st.step()) { /* drain */ } });
    return { changes: this.db.raw.changes(), lastInsertRowid: Number(this.db.raw.selectValue('SELECT last_insert_rowid()')) };
  }
}

export class Database {
  constructor(file) {
    this.file = file;
    this.raw = pool ? new pool.OpfsSAHPoolDb(file) : new sqlite3.oo1.DB(':memory:');
    this.depth = 0;
    this.raw.exec('PRAGMA foreign_keys=ON; PRAGMA journal_mode=DELETE; PRAGMA synchronous=NORMAL;');
  }
  prepare(sql) { return new Statement(this, sql); }
  exec(sql) { this.raw.exec(sql); return this; }
  pragma(s) { return this.raw.selectObjects(`PRAGMA ${s}`); }
  transaction(fn) {
    return (...args) => {
      const sp = `sp${this.depth++}`;
      this.raw.exec(this.depth === 1 ? 'BEGIN' : `SAVEPOINT ${sp}`);
      try {
        const r = fn(...args);
        this.raw.exec(this.depth === 1 ? 'COMMIT' : `RELEASE ${sp}`);
        return r;
      } catch (e) {
        try { this.raw.exec(this.depth === 1 ? 'ROLLBACK' : `ROLLBACK TO ${sp}`); } catch { /* ignore */ }
        throw e;
      } finally { this.depth--; }
    };
  }
  close() { try { this.raw.close(); } catch { /* ignore */ } }
  /** Whole database file as bytes (for backups). */
  export() { return sqlite3.capi.sqlite3_js_db_export(this.raw.pointer); }
}

export async function importDbFile(file, bytes) {
  if (pool) await pool.importDb(file, bytes);
  else throw new Error('Trình duyệt này không hỗ trợ lưu trữ bền vững (OPFS).');
}
export function deleteDbFile(file) { try { pool?.unlink(file); } catch { /* ignore */ } }
