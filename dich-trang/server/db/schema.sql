PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);

CREATE TABLE IF NOT EXISTS books (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  title_vi TEXT,
  title_en TEXT,
  author TEXT,
  kind TEXT NOT NULL DEFAULT 'translated',      -- translated | original
  edited INTEGER NOT NULL DEFAULT 0,            -- 1 once a human edited a translation
  source_lang TEXT DEFAULT 'auto',
  source_format TEXT,                           -- pdf | epub | docx | txt | md | paste | studio
  source_file TEXT,
  preset TEXT NOT NULL DEFAULT 'western',
  custom_prompt TEXT DEFAULT '',
  targets TEXT NOT NULL DEFAULT '["vi"]',       -- JSON array: vi, en
  strict_mode INTEGER NOT NULL DEFAULT 0,
  analysis TEXT,                                -- JSON: book-level context analysis (genre, setting, narrator...)
  cover_image TEXT,
  cover_color TEXT,
  collection TEXT,
  status TEXT NOT NULL DEFAULT 'importing',     -- importing | ready | translating | done | error
  import_report TEXT,                           -- JSON: warnings, unreadable pages...
  source_checksum TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_opened_at TEXT
);

CREATE TABLE IF NOT EXISTS chapters (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  book_id INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  idx INTEGER NOT NULL,
  title TEXT NOT NULL,
  title_vi TEXT,
  title_en TEXT,
  word_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_chapters_book ON chapters(book_id, idx);

-- A block is one paragraph / heading / image of a chapter. Translations are stored per block so
-- images keep their exact relative position and completeness can be verified block by block.
CREATE TABLE IF NOT EXISTS blocks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  chapter_id INTEGER NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
  book_id INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  idx INTEGER NOT NULL,
  type TEXT NOT NULL DEFAULT 'p',               -- p | h | img | sep | note
  src TEXT NOT NULL DEFAULT '',                 -- original text (or image path for img)
  vi TEXT,                                      -- current Vietnamese text (may be human-edited, light HTML)
  vi_ai TEXT,                                   -- locked original AI translation (reference)
  en TEXT,
  en_ai TEXT,
  meta TEXT,                                    -- JSON: page, bbox, width/height, caption...
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_blocks_chapter ON blocks(chapter_id, idx);
CREATE INDEX IF NOT EXISTS idx_blocks_book ON blocks(book_id);

CREATE VIRTUAL TABLE IF NOT EXISTS blocks_fts USING fts5(
  src, vi, en, content='blocks', content_rowid='id', tokenize='unicode61 remove_diacritics 2'
);
CREATE TRIGGER IF NOT EXISTS blocks_ai AFTER INSERT ON blocks BEGIN
  INSERT INTO blocks_fts(rowid, src, vi, en) VALUES (new.id, new.src, new.vi, new.en);
END;
CREATE TRIGGER IF NOT EXISTS blocks_ad AFTER DELETE ON blocks BEGIN
  INSERT INTO blocks_fts(blocks_fts, rowid, src, vi, en) VALUES('delete', old.id, old.src, old.vi, old.en);
END;
CREATE TRIGGER IF NOT EXISTS blocks_au AFTER UPDATE ON blocks BEGIN
  INSERT INTO blocks_fts(blocks_fts, rowid, src, vi, en) VALUES('delete', old.id, old.src, old.vi, old.en);
  INSERT INTO blocks_fts(rowid, src, vi, en) VALUES (new.id, new.src, new.vi, new.en);
END;

-- Persistent translation queue. One job = one semantic chunk (a run of consecutive blocks) for one target language.
CREATE TABLE IF NOT EXISTS jobs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  book_id INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  chapter_id INTEGER NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
  target TEXT NOT NULL DEFAULT 'vi',
  seq INTEGER NOT NULL,                         -- global order within the book+target
  block_ids TEXT NOT NULL,                      -- JSON array of block ids in this chunk
  status TEXT NOT NULL DEFAULT 'pending',       -- pending | processing | done | failed | paused | waiting_quota | waiting_auth | cancelled
  attempts INTEGER NOT NULL DEFAULT 0,
  next_attempt_at INTEGER NOT NULL DEFAULT 0,   -- epoch ms
  last_error TEXT,
  extra_instruction TEXT,                       -- per-chunk instruction (re-translate with "funnier"...)
  kind TEXT NOT NULL DEFAULT 'book',            -- book | retranslate
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_jobs_status ON jobs(status, next_attempt_at);
CREATE INDEX IF NOT EXISTS idx_jobs_book ON jobs(book_id, target, seq);

CREATE TABLE IF NOT EXISTS job_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  job_id INTEGER, book_id INTEGER, level TEXT, message TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Glossary & consistency engine
CREATE TABLE IF NOT EXISTS glossary (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  book_id INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  category TEXT NOT NULL DEFAULT 'term',        -- character | place | organization | item | skill | title | term
  source TEXT NOT NULL,
  vi TEXT,
  en TEXT,
  notes TEXT,                                   -- gender, age, personality, speech style...
  locked INTEGER NOT NULL DEFAULT 0,            -- user-confirmed: AI must not change it
  first_chapter INTEGER,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(book_id, category, source)
);

CREATE TABLE IF NOT EXISTS pronouns (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  book_id INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  speaker TEXT NOT NULL,
  listener TEXT NOT NULL,
  self_term TEXT NOT NULL,                      -- how speaker refers to self (tôi, ta, em...)
  address_term TEXT NOT NULL,                   -- how speaker addresses listener (anh, cậu, ngươi...)
  en_note TEXT,
  relationship TEXT,
  since_chapter INTEGER,
  locked INTEGER NOT NULL DEFAULT 0,
  history TEXT,                                 -- JSON list of earlier pairs with the chapter they changed
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(book_id, speaker, listener)
);

CREATE TABLE IF NOT EXISTS chapter_versions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  chapter_id INTEGER NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
  label TEXT,
  is_snapshot INTEGER NOT NULL DEFAULT 0,
  lang TEXT NOT NULL DEFAULT 'vi',
  content TEXT NOT NULL,                        -- JSON [{id,type,text}]
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_versions_chapter ON chapter_versions(chapter_id, id);

CREATE TABLE IF NOT EXISTS highlights (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  book_id INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  chapter_id INTEGER NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
  block_id INTEGER NOT NULL REFERENCES blocks(id) ON DELETE CASCADE,
  lang TEXT NOT NULL DEFAULT 'vi',
  text TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT 'amber',
  note TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS progress (
  book_id INTEGER PRIMARY KEY REFERENCES books(id) ON DELETE CASCADE,
  chapter_id INTEGER,
  scroll REAL NOT NULL DEFAULT 0,
  percent REAL NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS reading_days (
  day TEXT NOT NULL,
  book_id INTEGER,
  seconds INTEGER NOT NULL DEFAULT 0,
  words INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(day, book_id)
);

-- Writing Studio world bible
CREATE TABLE IF NOT EXISTS world (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  book_id INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  kind TEXT NOT NULL DEFAULT 'character',       -- character | place | event | rule | note
  name TEXT NOT NULL,
  data TEXT NOT NULL DEFAULT '{}',              -- JSON fields (age, personality, appearance, relations, when...)
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS themes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  data TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS reading_profiles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  data TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS custom_presets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  base TEXT NOT NULL DEFAULT 'western',
  instruction TEXT NOT NULL
);
