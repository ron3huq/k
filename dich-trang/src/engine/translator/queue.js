import { getDb, getSetting, setSetting } from '../db/index.js';
import { translateJob } from './pipeline.js';
import { ProviderError } from './providers/errors.js';
import { wordCount } from './util.js';
import { emit } from '../events.js';
import { log } from './log.js';

/**
 * PERSISTENT, RESUMABLE QUEUE
 * - Every chunk is a row in `jobs` (pending/processing/done/failed/paused/waiting_quota/waiting_auth).
 * - On startup, rows left in "processing" by a crash/power loss go back to "pending": translation resumes
 *   exactly where it stopped, nothing is re-done, nothing is lost.
 * - Within one book+language, chunks run strictly in order (each chunk receives the previous chunk's
 *   translation as context and the glossary built so far). Several books run in parallel
 *   (concurrency = user setting, no hard-coded limit).
 * - Temporary errors (429/5xx/network/timeout) are retried forever with exponential backoff capped at
 *   `maxBackoffMs` (default 5 min). Quota errors park the job in "waiting_quota" and it is re-polled
 *   periodically; auth errors wait for the user to fix the key. Jobs are never deleted because of errors.
 * - Only the rows being processed are loaded in memory.
 */

const DEFAULTS = { concurrency: 2, chunkWords: 900, maxBackoffMs: 5 * 60 * 1000, quotaPollMs: 5 * 60 * 1000, maxBadRequestAttempts: 6 };
export function queueSettings() { return { ...DEFAULTS, ...getSetting('queue', {}) }; }

const active = new Map(); // jobId -> { bookId, startedAt }
let timer = null;
let stopped = false;

export function startQueue() {
  const db = getDb();
  const n = db.prepare("UPDATE jobs SET status='pending', updated_at=datetime('now') WHERE status='processing'").run().changes;
  if (n) log(null, null, 'info', `Khôi phục ${n} đoạn đang dịch dở từ phiên trước — tiếp tục từ chỗ đã dừng`);
  stopped = false;
  if (!timer) timer = setInterval(() => { tick().catch((e) => console.error('queue tick', e)); }, 1000);
  tick().catch(() => {});
}
export function stopQueue() { stopped = true; clearInterval(timer); timer = null; }
export function activeCount() { return active.size; }

export function isGloballyPaused() { return !!getSetting('queuePaused', false); }
export function setGlobalPause(p) { setSetting('queuePaused', !!p); emit('queue', { paused: !!p }); }

// ---------- enqueue ----------
/** Splits a book into semantic chunks (paragraph boundaries, never mid-sentence, never across chapters). */
export function enqueueBook(bookId, targets = null, { onlyMissing = true } = {}) {
  const db = getDb();
  const book = db.prepare('SELECT * FROM books WHERE id=?').get(bookId);
  const tg = targets || JSON.parse(book.targets || '["vi"]');
  const { chunkWords } = queueSettings();
  let created = 0;
  const tx = db.transaction(() => {
    for (const target of tg) {
      const col = target === 'en' ? 'en' : 'vi';
      // remove unfinished jobs of this target so re-enqueue is idempotent
      db.prepare("DELETE FROM jobs WHERE book_id=? AND target=? AND kind='book' AND status!='done'").run(bookId, target);
      let seq = (db.prepare("SELECT COALESCE(MAX(seq),0) m FROM jobs WHERE book_id=? AND target=? AND kind='book'").get(bookId, target).m || 0) + 1;
      const doneIds = new Set();
      if (onlyMissing) {
        for (const r of db.prepare(`SELECT id FROM blocks WHERE book_id=? AND ${col} IS NOT NULL AND ${col}!=''`).iterate(bookId)) doneIds.add(r.id);
      }
      const chapters = db.prepare('SELECT id FROM chapters WHERE book_id=? ORDER BY idx').all(bookId);
      const ins = db.prepare("INSERT INTO jobs(book_id,chapter_id,target,seq,block_ids,status,kind) VALUES(?,?,?,?,?,'pending','book')");
      for (const ch of chapters) {
        let cur = []; let words = 0;
        const flush = () => { if (cur.length) { ins.run(bookId, ch.id, target, seq++, JSON.stringify(cur)); created++; } cur = []; words = 0; };
        for (const b of db.prepare("SELECT id, type, src FROM blocks WHERE chapter_id=? ORDER BY idx").all(ch.id)) {
          if (b.type === 'img' || b.type === 'sep' || !b.src.trim() || doneIds.has(b.id)) continue;
          const w = wordCount(b.src);
          if (cur.length && words + w > chunkWords) flush();
          cur.push(b.id); words += w;
        }
        flush();
      }
    }
    db.prepare("UPDATE books SET status=?, updated_at=datetime('now') WHERE id=?").run(created ? 'translating' : 'done', bookId);
  });
  tx();
  emit('progress', bookProgress(bookId));
  tick().catch(() => {});
  return created;
}

export function enqueueRetranslate(bookId, chapterId, blockIds, target = 'vi', instruction = '') {
  const db = getDb();
  const r = db.prepare("INSERT INTO jobs(book_id,chapter_id,target,seq,block_ids,status,kind,extra_instruction) VALUES(?,?,?,?,?,'pending','retranslate',?)")
    .run(bookId, chapterId, target, 0, JSON.stringify(blockIds), instruction || null);
  tick().catch(() => {});
  return r.lastInsertRowid;
}

// ---------- control ----------
export function pauseBook(bookId) {
  getDb().prepare("UPDATE jobs SET status='paused' WHERE book_id=? AND status IN ('pending','waiting_quota','waiting_auth','failed')").run(bookId);
  emit('progress', bookProgress(bookId));
}
export function resumeBook(bookId) {
  getDb().prepare("UPDATE jobs SET status='pending', next_attempt_at=0 WHERE book_id=? AND status IN ('paused','waiting_quota','waiting_auth','failed')").run(bookId);
  emit('progress', bookProgress(bookId));
  tick().catch(() => {});
}
export function cancelBook(bookId) {
  getDb().prepare("DELETE FROM jobs WHERE book_id=? AND status!='done' AND status!='processing'").run(bookId);
  getDb().prepare("UPDATE books SET status='ready' WHERE id=?").run(bookId);
  emit('progress', bookProgress(bookId));
}
/** "Thử lại" button & automatic: after the user saves a key, waiting jobs resume immediately. */
export function retryWaiting() {
  const n = getDb().prepare("UPDATE jobs SET status='pending', next_attempt_at=0 WHERE status IN ('waiting_quota','waiting_auth','failed')").run().changes;
  tick().catch(() => {});
  return n;
}

// ---------- progress ----------
export function bookProgress(bookId) {
  const db = getDb();
  const rows = db.prepare("SELECT target, status, COUNT(*) c FROM jobs WHERE book_id=? AND kind='book' GROUP BY target, status").all(bookId);
  const by = {};
  for (const r of rows) { by[r.target] ??= { total: 0 }; by[r.target][r.status] = r.c; by[r.target].total += r.c; }
  for (const t of Object.keys(by)) by[t].percent = by[t].total ? Math.round(((by[t].done || 0) / by[t].total) * 1000) / 10 : 100;
  const last = db.prepare("SELECT last_error, status FROM jobs WHERE book_id=? AND status IN ('waiting_quota','waiting_auth','failed') ORDER BY updated_at DESC LIMIT 1").get(bookId);
  const book = db.prepare('SELECT status FROM books WHERE id=?').get(bookId);
  return { bookId, targets: by, status: book?.status, alert: last || null, active: [...active.values()].some((a) => a.bookId === bookId) };
}

export function queueOverview() {
  const db = getDb();
  const counts = Object.fromEntries(db.prepare('SELECT status, COUNT(*) c FROM jobs GROUP BY status').all().map((r) => [r.status, r.c]));
  const books = db.prepare("SELECT DISTINCT book_id FROM jobs WHERE status!='done'").all().map((r) => r.book_id);
  return { counts, paused: isGloballyPaused(), active: active.size, settings: queueSettings(), books: books.map(bookProgress) };
}

// ---------- worker ----------
function pickJobs(limit) {
  const db = getDb();
  const now = Date.now();
  const busyBooks = new Set([...active.values()].map((a) => `${a.bookId}:${a.target}:${a.kind}`));
  const picked = [];
  // 1) one-off re-translations (user is waiting for them in the editor) first
  for (const j of db.prepare("SELECT * FROM jobs WHERE kind='retranslate' AND status='pending' AND next_attempt_at<=? ORDER BY id LIMIT ?").all(now, limit)) {
    if (!active.has(j.id)) picked.push(j);
  }
  if (picked.length >= limit) return picked;
  // 2) the head of each book+language sequence
  const heads = db.prepare(`
    SELECT j.* FROM jobs j
    JOIN (SELECT book_id, target, MIN(seq) s FROM jobs WHERE kind='book' AND status IN ('pending','processing','paused','waiting_quota','waiting_auth') GROUP BY book_id, target) h
      ON j.book_id=h.book_id AND j.target=h.target AND j.seq=h.s AND j.kind='book'
    WHERE j.status='pending' AND j.next_attempt_at<=?
    ORDER BY j.updated_at`).all(now);
  for (const j of heads) {
    if (picked.length >= limit) break;
    const key = `${j.book_id}:${j.target}:book`;
    if (busyBooks.has(key) || active.has(j.id)) continue;
    busyBooks.add(key);
    picked.push(j);
  }
  return picked;
}

let ticking = false;
async function tick() {
  if (ticking || stopped) return;
  ticking = true;
  try {
    const db = getDb();
    const now = Date.now();
    const { quotaPollMs } = queueSettings();
    // periodic poll of quota-blocked jobs: let one probe through; if the API works again everything resumes
    const wq = db.prepare("SELECT id FROM jobs WHERE status='waiting_quota' AND next_attempt_at<=? LIMIT 1").get(now);
    if (wq) db.prepare("UPDATE jobs SET status='pending' WHERE id=?").run(wq.id);
    if (isGloballyPaused()) return;
    const { concurrency } = queueSettings();
    const free = Math.max(0, Number(concurrency) - active.size);
    if (!free) return;
    for (const job of pickJobs(free)) run(job);
    void quotaPollMs;
  } finally {
    ticking = false;
  }
}

async function run(job) {
  const db = getDb();
  active.set(job.id, { bookId: job.book_id, target: job.target, kind: job.kind, startedAt: Date.now() });
  db.prepare("UPDATE jobs SET status='processing', updated_at=datetime('now') WHERE id=?").run(job.id);
  emit('job', { id: job.id, bookId: job.book_id, status: 'processing' });
  try {
    const res = await translateJob(job);
    if (!getDb().prepare('SELECT 1 FROM jobs WHERE id=?').get(job.id)) return; // cancelled meanwhile
    db.prepare("UPDATE jobs SET status='done', last_error=NULL, updated_at=datetime('now') WHERE id=?").run(job.id);
    if (job.kind === 'retranslate') emit('retranslated', { jobId: job.id, bookId: job.book_id, chapterId: job.chapter_id, blockIds: JSON.parse(job.block_ids || '[]') });
    log(job.id, job.book_id, 'info', `Xong đoạn #${job.seq} (${res.translated} khối)`);
    // any success means the API works again → release jobs parked on quota
    if (db.prepare("UPDATE jobs SET status='pending', next_attempt_at=0 WHERE status='waiting_quota'").run().changes) {
      log(null, null, 'info', 'API hoạt động trở lại — tự động tiếp tục các đoạn đang chờ nạp thêm');
    }
    finishIfComplete(job.book_id);
  } catch (e) {
    handleError(job, e);
  } finally {
    active.delete(job.id);
    emit('progress', bookProgress(job.book_id));
    setImmediate(() => tick().catch(() => {}));
  }
}

function handleError(job, err) {
  const db = getDb();
  const e = err instanceof ProviderError ? err : new ProviderError('server', err?.stack || String(err));
  const s = queueSettings();
  const attempts = job.attempts + 1;
  const msg = `[${e.kind}] ${e.message}`.slice(0, 1500);
  if (!db.prepare('SELECT 1 FROM jobs WHERE id=?').get(job.id)) return;
  switch (e.kind) {
    case 'quota':
      db.prepare("UPDATE jobs SET status='waiting_quota', attempts=?, last_error=?, next_attempt_at=?, updated_at=datetime('now') WHERE id=?")
        .run(attempts, msg, Date.now() + s.quotaPollMs, job.id);
      log(job.id, job.book_id, 'warn', 'Mọi key đều tạm hết lượt — app tự thử lại định kỳ và dịch tiếp, không cần làm gì. Thêm key Gemini khác trong Cài đặt để dịch nhanh hơn.');
      emit('alert', { kind: 'quota', bookId: job.book_id, message: 'Mọi key tạm hết lượt — sẽ tự dịch tiếp khi có lượt mới' });
      return;
    case 'auth':
    case 'model_gone':
      db.prepare("UPDATE jobs SET status='waiting_auth', attempts=?, last_error=?, updated_at=datetime('now') WHERE id=?").run(attempts, msg, job.id);
      log(job.id, job.book_id, 'warn', `Lỗi xác thực/cấu hình: ${e.message}`);
      emit('alert', { kind: 'auth', bookId: job.book_id, message: e.message });
      return;
    case 'too_long': {
      const ids = JSON.parse(job.block_ids);
      if (ids.length > 1) {
        const half = Math.ceil(ids.length / 2);
        const next = db.prepare("SELECT MIN(seq) s FROM jobs WHERE book_id=? AND target=? AND kind=? AND seq>?").get(job.book_id, job.target, job.kind, job.seq).s;
        const mid = next != null ? job.seq + (next - job.seq) / 2 : job.seq + 0.5;
        db.transaction(() => {
          db.prepare("UPDATE jobs SET block_ids=?, status='pending', next_attempt_at=0, updated_at=datetime('now') WHERE id=?").run(JSON.stringify(ids.slice(0, half)), job.id);
          db.prepare("INSERT INTO jobs(book_id,chapter_id,target,seq,block_ids,status,kind,extra_instruction) VALUES(?,?,?,?,?,'pending',?,?)")
            .run(job.book_id, job.chapter_id, job.target, mid, JSON.stringify(ids.slice(half)), job.kind, job.extra_instruction);
        })();
        log(job.id, job.book_id, 'info', 'Đoạn quá dài — tự chia đôi và dịch tiếp');
        return;
      }
      // single block too long: fall through to normal backoff
    }
    // eslint-disable-next-line no-fallthrough
    case 'refusal':
    case 'bad_request':
      if (attempts >= s.maxBadRequestAttempts) {
        db.prepare("UPDATE jobs SET status='failed', attempts=?, last_error=?, updated_at=datetime('now') WHERE id=?").run(attempts, msg, job.id);
        log(job.id, job.book_id, 'error', `Đoạn #${job.seq} lỗi ${attempts} lần (${e.kind}) — đánh dấu cần xử lý, KHÔNG xoá. Bấm "Thử lại" sau khi kiểm tra. ${e.message}`);
        emit('alert', { kind: 'failed', bookId: job.book_id, message: e.message });
        return;
      }
    // eslint-disable-next-line no-fallthrough
    default: {
      // rate_limit / server / network / timeout: infinite retry, exponential backoff with jitter, capped
      const base = Math.min(s.maxBackoffMs, 2000 * 2 ** Math.min(attempts - 1, 20));
      const delay = Math.max(e.retryAfterMs || 0, Math.round(base * (0.85 + Math.random() * 0.3)));
      db.prepare("UPDATE jobs SET status='pending', attempts=?, last_error=?, next_attempt_at=?, updated_at=datetime('now') WHERE id=?")
        .run(attempts, msg, Date.now() + delay, job.id);
      log(job.id, job.book_id, 'warn', `${e.kind}: thử lại sau ${Math.round(delay / 1000)}s (lần ${attempts}) — ${e.message.slice(0, 200)}`);
    }
  }
}

/** Integrity gate: a book is "done" only when every source paragraph has a translation in each target. */
export function verifyBook(bookId) {
  const db = getDb();
  const book = db.prepare('SELECT targets FROM books WHERE id=?').get(bookId);
  const res = {};
  for (const t of JSON.parse(book.targets || '["vi"]')) {
    const col = t === 'en' ? 'en' : 'vi';
    const total = db.prepare("SELECT COUNT(*) c FROM blocks WHERE book_id=? AND type IN ('p','h','note') AND TRIM(src)!=''").get(bookId).c;
    const done = db.prepare(`SELECT COUNT(*) c FROM blocks WHERE book_id=? AND type IN ('p','h','note') AND TRIM(src)!='' AND ${col} IS NOT NULL AND TRIM(${col})!=''`).get(bookId).c;
    res[t] = { total, done, missing: total - done };
  }
  return res;
}

function finishIfComplete(bookId) {
  const db = getDb();
  const left = db.prepare("SELECT COUNT(*) c FROM jobs WHERE book_id=? AND kind='book' AND status!='done'").get(bookId).c;
  if (left) return;
  const v = verifyBook(bookId);
  const missingTargets = Object.entries(v).filter(([, r]) => r.missing > 0).map(([t]) => t);
  if (missingTargets.length) {
    log(null, bookId, 'warn', `Đối chiếu số đoạn: còn thiếu ${missingTargets.map((t) => `${v[t].missing} (${t})`).join(', ')} → tự động xếp hàng dịch bổ sung`);
    enqueueBook(bookId, missingTargets, { onlyMissing: true });
    return;
  }
  db.prepare("UPDATE books SET status='done', updated_at=datetime('now') WHERE id=?").run(bookId);
  log(null, bookId, 'info', 'Hoàn tất: đã đối chiếu 100% số đoạn gốc và đoạn dịch khớp nhau.');
  emit('book_done', { bookId });
}
