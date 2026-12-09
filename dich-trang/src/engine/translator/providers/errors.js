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

/** The provider's own error text, without the JSON wrapping. */
function detail(bodyText) {
  try { const j = JSON.parse(bodyText); const m = j.error?.message || j.message || j.detail || (typeof j.error === 'string' ? j.error : ''); if (m) return String(m).slice(0, 220); } catch { /* not JSON */ }
  return String(bodyText || '').replace(/\s+/g, ' ').slice(0, 220);
}

export function classifyHttp(status, bodyText = '', retryAfterHeader) {
  const retryAfterMs = retryAfterHeader ? Math.max(0, Number(retryAfterHeader) * 1000 || 0) : undefined;
  const d = detail(bodyText);
  if (status === 402 || QUOTA_PATTERNS.test(bodyText)) return new ProviderError('quota', `Tài khoản này hết lượt hoặc cần nạp tiền. App sẽ dùng key/AI khác nếu có. (${d})`, { status, retryAfterMs });
  if (status === 401 || status === 403) return new ProviderError('auth', `Key không đúng, đã bị xoá, hoặc không có quyền. Hãy kiểm tra lại key. (${d})`, { status });
  if (status === 429) return new ProviderError('rate_limit', `Tạm hết lượt miễn phí — app tự chờ rồi dịch tiếp. (${d})`, { status, retryAfterMs });
  if (status === 404) return new ProviderError('model_gone', `Mẫu AI này không còn hoặc không có với key này. (${d})`, { status });
  if (status === 408) return new ProviderError('timeout', 'Máy chủ AI phản hồi quá lâu, sẽ thử lại.', { status });
  if (status >= 500) return new ProviderError('server', `Máy chủ AI đang lỗi tạm thời, sẽ thử lại. (${d})`, { status, retryAfterMs });
  return new ProviderError('bad_request', `AI từ chối yêu cầu: ${d}`, { status });
}

export function classifyFetchFailure(err) {
  if (err instanceof ProviderError) return err;
  if (err?.name === 'AbortError') return new ProviderError('timeout', 'Kết nối bị treo quá lâu, sẽ thử lại');
  return new ProviderError('network', `Không kết nối được tới máy chủ AI (mạng yếu hoặc bị chặn). Sẽ thử lại. (${err?.message || err})`);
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
