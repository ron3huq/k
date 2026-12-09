/**
 * Every provider throws ProviderError with a `kind` so the queue can decide what to do:
 *  - rate_limit / server / network / timeout → retry forever with exponential backoff (2s → 5 min cap)
 *  - quota  → job goes to "waiting_quota" (paused, polled periodically, resumes automatically)
 *  - auth   → job goes to "waiting_auth" (needs the user to fix the key; resumes when settings change)
 *  - refusal / bad_request → recorded; retried a few times with backoff, then left as "failed" (user can retry)
 */
export class ProviderError extends Error {
  constructor(kind, message, { status, retryAfterMs } = {}) {
    super(message);
    this.kind = kind;
    this.status = status;
    this.retryAfterMs = retryAfterMs;
  }
}

const QUOTA_PATTERNS = /(insufficient[_ ]quota|credit balance|billing|quota exceeded|exceeded your current quota|payment required|out of credits|RESOURCE_EXHAUSTED.*(billing|quota)|plan and billing)/i;

export function classifyHttp(status, bodyText = '', retryAfterHeader) {
  const retryAfterMs = retryAfterHeader ? Math.max(0, Number(retryAfterHeader) * 1000 || 0) : undefined;
  const msg = `HTTP ${status}: ${String(bodyText).slice(0, 500)}`;
  if (status === 402 || QUOTA_PATTERNS.test(bodyText)) return new ProviderError('quota', msg, { status, retryAfterMs });
  if (status === 401 || status === 403) return new ProviderError('auth', msg, { status });
  if (status === 429) return new ProviderError('rate_limit', msg, { status, retryAfterMs });
  if (status === 408) return new ProviderError('timeout', msg, { status });
  if (status >= 500) return new ProviderError('server', msg, { status, retryAfterMs });
  return new ProviderError('bad_request', msg, { status });
}

export function classifyFetchFailure(err) {
  if (err instanceof ProviderError) return err;
  if (err?.name === 'AbortError') return new ProviderError('timeout', 'Kết nối bị treo quá lâu, sẽ thử lại');
  return new ProviderError('network', `Lỗi mạng: ${err?.message || err}`);
}

/**
 * fetch with an *idle* watchdog: the request is only aborted when no bytes have arrived for `idleMs`.
 * A long but progressing response is never cut off. An aborted request is a retryable "timeout",
 * never a permanent job failure.
 */
export async function fetchWithIdle(url, options, idleMs = 10 * 60 * 1000) {
  const ctrl = new AbortController();
  let timer = setTimeout(() => ctrl.abort(), idleMs);
  const bump = () => { clearTimeout(timer); timer = setTimeout(() => ctrl.abort(), idleMs); };
  try {
    const res = await fetch(url, { ...options, signal: ctrl.signal });
    bump();
    // read body progressively so the watchdog is reset while data flows
    const reader = res.body?.getReader();
    const chunks = [];
    if (reader) {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        bump();
      }
    }
    const dec = new TextDecoder(); let text = ''; for (const c of chunks) text += dec.decode(c, { stream: true }); text += dec.decode();
    return { status: res.status, ok: res.ok, headers: res.headers, text };
  } catch (e) {
    throw classifyFetchFailure(e);
  } finally {
    clearTimeout(timer);
  }
}
