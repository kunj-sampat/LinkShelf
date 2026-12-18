import type { LinkHealth } from '@/types/linkshelf';
import { isCheckableHttpUrl } from '@/lib/url';

export interface CheckLinkOptions {
  timeoutMs?: number;
  signal?: AbortSignal;
}

/**
 * Checks whether an HTTP(S) URL is reachable from the extension context.
 * Uses HEAD first and falls back to GET on 405/501/403 so servers that disallow
 * HEAD are verified accurately. Distinguishes 401/403/429 (restricted/protected)
 * from true broken links (404/410/5xx/network errors).
 */
export async function checkLinkHealth(
  url: string,
  options: CheckLinkOptions = {}
): Promise<LinkHealth> {
  const checkedAt = Date.now();

  if (!isCheckableHttpUrl(url)) {
    return {
      status: 'skipped',
      checkedAt,
      error: 'Non-HTTP(S) URL cannot be checked remotely',
    };
  }

  const timeoutMs = options.timeoutMs ?? 9000;

  const attemptFetch = async (method: 'HEAD' | 'GET'): Promise<Response> => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    const onParentAbort = () => controller.abort();
    options.signal?.addEventListener('abort', onParentAbort, { once: true });

    try {
      return await fetch(url, {
        method,
        redirect: 'follow',
        cache: 'no-store',
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeoutId);
      options.signal?.removeEventListener('abort', onParentAbort);
    }
  };

  try {
    let response = await attemptFetch('HEAD');

    if (response.status === 405 || response.status === 501 || response.status === 403) {
      try {
        response = await attemptFetch('GET');
      } catch (getErr) {
        if (options.signal?.aborted) throw getErr;
        // Keep the HEAD response status if GET fails unexpectedly
      }
    }

    const code = response.status;

    if (code >= 200 && code < 400) {
      return {
        status: 'healthy',
        statusCode: code,
        checkedAt,
      };
    }

    if (code === 401 || code === 403 || code === 429) {
      return {
        status: 'restricted',
        statusCode: code,
        checkedAt,
        error: `Access restricted or rate-limited (HTTP ${code})`,
      };
    }

    return {
      status: 'broken',
      statusCode: code,
      checkedAt,
      error: `HTTP ${code} ${response.statusText || 'Error'}`.trim(),
    };
  } catch (err) {
    if (options.signal?.aborted) {
      throw err;
    }
    const message =
      err instanceof Error && err.name === 'AbortError'
        ? `Request timed out after ${Math.round(timeoutMs / 1000)}s`
        : err instanceof Error
          ? err.message
          : 'Network error';

    return {
      status: 'broken',
      checkedAt,
      error: message,
    };
  }
}

/**
 * Checks multiple URLs with bounded concurrency and progress callback.
 */
export async function checkLinksBatch<T extends { id: string; url: string }>(
  items: T[],
  onResult: (id: string, health: LinkHealth, completed: number, total: number) => void,
  options: { concurrency?: number; timeoutMs?: number; signal?: AbortSignal } = {}
): Promise<void> {
  const concurrency = Math.max(1, options.concurrency ?? 4);
  let nextIndex = 0;
  let completed = 0;
  const total = items.length;

  const worker = async () => {
    while (nextIndex < total) {
      if (options.signal?.aborted) return;
      const current = items[nextIndex++];
      if (!current) return;

      try {
        const health = await checkLinkHealth(current.url, {
          timeoutMs: options.timeoutMs,
          signal: options.signal,
        });
        completed += 1;
        onResult(current.id, health, completed, total);
      } catch (err) {
        if (options.signal?.aborted) return;
        completed += 1;
        onResult(
          current.id,
          {
            status: 'broken',
            checkedAt: Date.now(),
            error: err instanceof Error ? err.message : 'Check failed',
          },
          completed,
          total
        );
      }
    }
  };

  const workers = Array.from({ length: Math.min(concurrency, total) }, () => worker());
  await Promise.all(workers);
}
