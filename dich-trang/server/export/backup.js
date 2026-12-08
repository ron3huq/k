import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';
import { getDb, profileDir, currentProfile, openProfile, readProfiles, writeProfiles } from '../db/index.js';
import { stopQueue, startQueue } from '../translator/queue.js';

/** One .zip with the SQLite database (consistent online backup), all images, source files and settings. */
export async function makeBackup() {
  const db = getDb();
  const dir = profileDir();
  const tmp = path.join(dir, `backup-${Date.now()}.db`);
  await db.backup(tmp);
  const zip = new JSZip();
  zip.file('library.db', fs.readFileSync(tmp));
  fs.rmSync(tmp);
  const addDir = (abs, rel) => {
    if (!fs.existsSync(abs)) return;
    for (const f of fs.readdirSync(abs, { withFileTypes: true })) {
      if (f.isDirectory()) addDir(path.join(abs, f.name), `${rel}/${f.name}`);
      else zip.file(`${rel}/${f.name}`, fs.createReadStream(path.join(abs, f.name)));
    }
  };
  addDir(path.join(dir, 'media'), 'media');
  addDir(path.join(dir, 'sources'), 'sources');
  zip.file('manifest.json', JSON.stringify({ app: 'dich-trang', version: 1, profile: currentProfile(), createdAt: new Date().toISOString() }, null, 2));
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: { level: 6 } });
}

/** Restores a backup into a NEW bookshelf profile (never overwrites the current one silently). */
export async function restoreBackup(file, name) {
  const zip = await JSZip.loadAsync(fs.readFileSync(file));
  if (!zip.file('library.db') || !zip.file('manifest.json')) throw new Error('File sao lưu không hợp lệ.');
  const p = readProfiles();
  const id = `r${Date.now().toString(36)}`;
  p.list.push({ id, name: name || `Khôi phục ${new Date().toLocaleString('vi-VN')}` });
  writeProfiles(p);
  const dir = profileDir(id);
  fs.mkdirSync(dir, { recursive: true });
  for (const [rel, entry] of Object.entries(zip.files)) {
    if (entry.dir || rel === 'manifest.json') continue;
    const safe = path.normalize(rel).replace(/^(\.\.(\/|\\|$))+/, '');
    const out = path.join(dir, safe);
    if (!out.startsWith(dir)) continue;
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, await entry.async('nodebuffer'));
  }
  // absolute source paths from the old machine → point to the restored sources folder
  stopQueue();
  const prev = currentProfile();
  const db = openProfile(id);
  for (const b of db.prepare('SELECT id, source_file FROM books WHERE source_file IS NOT NULL').all()) {
    db.prepare('UPDATE books SET source_file=? WHERE id=?').run(path.join(dir, 'sources', path.basename(b.source_file)), b.id);
  }
  openProfile(prev);
  startQueue();
  return id;
}
