import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(__dirname, '..');
dotenv.config({ path: path.join(ROOT, '.env') });

// Base data directory: everything (DB, images, backups) lives here, on the user's machine.
export const DATA_ROOT = path.resolve(
  process.env.DICHTRANG_DATA_DIR || path.join(os.homedir(), '.dich-trang')
);
export const PROMPTS_DIR = process.env.DICHTRANG_PROMPTS_DIR || path.join(ROOT, 'prompts');
export const PORT = Number(process.env.PORT || 5174);

fs.mkdirSync(DATA_ROOT, { recursive: true });

/** Keys from .env are used as defaults; keys entered in Settings (stored locally in SQLite) take precedence. */
export const ENV_KEYS = {
  anthropic: process.env.ANTHROPIC_API_KEY || '',
  openai: process.env.OPENAI_API_KEY || '',
  gemini: process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '',
  openai_compatible: process.env.OPENAI_COMPATIBLE_API_KEY || '',
};
export const ENV_URLS = {
  ollama: process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434',
  openai_compatible: process.env.OPENAI_COMPATIBLE_BASE_URL || '',
};
