import JSZip from 'jszip';
import { getDb, profileDir, currentProfile, openProfile, readProfiles, writeProfiles, dbFile } from '../db/index.js';
import { importDbFile } from '../db/sqlite.js';
import { listFiles, writeFile } from '../storage.js';
import { stopQueue, startQueue } from '../translator/queue.js';

/** One .zip with the SQLite database, all images, source files and settings of the current bookshelf. */
export async function makeBackup() {
  const db = getDb();
  const zip = new JSZip();
  zip.file('library.db', db.export());
  const dir = profileDir();
  for (const sub of ['media', 'sources']) {
    for (const { path, file } of await listFiles(`${dir}/${sub}`)) zip.file(path.slice(dir.length + 1), file);
  }
  zip.file('manifest.json', JSON.stringify({ app: 'dich-trang', version: 2, profile: currentProfile(), createdAt: new Date().toISOString() }, null, 2));
  return zip.generateAsync({ type: 'blob', mimeType: 'application/zip', compression: 'DEFLATE', compressionOptions: { level: 6 } });
}

/** Restores a backup into a NEW bookshelf profile (never overwrites the current one). */
export async function restoreBackup(file, name) {
  let zip;
  try { zip = await JSZip.loadAsync(await file.arrayBuffer()); } catch { throw new Error('File sao lưu không hợp lệ (không phải file zip).'); }
  if (!zip.file('library.db') || !zip.file('manifest.json')) throw new Error('File sao lưu không hợp lệ.');
  const p = readProfiles();
  const id = `r${Date.now().toString(36)}`;
  const dir = profileDir(id);
  await importDbFile(dbFile(id), await zip.file('library.db').async('uint8array'));
  for (const [rel, entry] of Object.entries(zip.files)) {
    if (entry.dir || rel === 'manifest.json' || rel === 'library.db') continue;
    if (!/^(media|sources)\//.test(rel) || rel.includes('..')) continue;
    await writeFile(`${dir}/${rel}`, await entry.async('uint8array'));
  }
  p.list.push({ id, name: name || `Khôi phục ${new Date().toLocaleString('vi-VN')}` });
  writeProfiles(p);
  // source paths from the old bookshelf → this one
  stopQueue();
  const prev = currentProfile();
  const db = openProfile(id);
  for (const b of db.prepare('SELECT id, source_file FROM books WHERE source_file IS NOT NULL').all()) {
    db.prepare('UPDATE books SET source_file=? WHERE id=?').run(`${dir}/sources/${b.source_file.split('/').pop()}`, b.id);
  }
  openProfile(prev);
  startQueue();
  return id;
}
