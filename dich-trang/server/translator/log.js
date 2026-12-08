import { getDb } from '../db/index.js';
import { emit } from '../events.js';

export function log(jobId, bookId, level, message) {
  try {
    getDb().prepare('INSERT INTO job_log(job_id,book_id,level,message) VALUES(?,?,?,?)').run(jobId, bookId, level, String(message).slice(0, 2000));
    // keep the log bounded in size (not in time): trim very old rows occasionally
    if (Math.random() < 0.01) getDb().exec('DELETE FROM job_log WHERE id < (SELECT MAX(id) - 20000 FROM job_log)');
  } catch { /* logging must never crash anything */ }
  emit('log', { jobId, bookId, level, message });
  if (level === 'error') console.error(`[job ${jobId}] ${message}`);
}
