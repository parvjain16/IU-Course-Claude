import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
export const RAW_DIR = resolve(here, '../../data/iu/.raw');

export interface FetchOptions {
  /** Serve from the on-disk cache when present. */
  cache?: boolean;
  retries?: number;
  timeoutMs?: number;
}

const USER_AGENT =
  'CourseFinder-IU/1.0 (student planning tool; contact: repository owner) Node fetch';

function cachePath(url: string): string {
  return resolve(RAW_DIR, `${createHash('sha1').update(url).digest('hex')}.html`);
}

/**
 * Polite fetch with on-disk caching and exponential backoff. Every ingested
 * page is written to data/iu/.raw so a parse can be re-run and audited without
 * hitting IU servers again.
 */
export async function fetchPage(url: string, options: FetchOptions = {}): Promise<string> {
  const { cache = true, retries = 4, timeoutMs = 30_000 } = options;
  const path = cachePath(url);

  if (cache && existsSync(path)) return readFileSync(path, 'utf8');

  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    if (attempt > 0) {
      const delay = 2 ** attempt * 1000;
      await new Promise((r) => setTimeout(r, delay));
    }
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      const response = await fetch(url, {
        headers: { 'user-agent': USER_AGENT, accept: 'text/html,application/xhtml+xml' },
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (response.status === 404) throw new NotFound(url);
      if (!response.ok) throw new Error(`${response.status} ${response.statusText} for ${url}`);
      const body = await response.text();
      mkdirSync(RAW_DIR, { recursive: true });
      writeFileSync(path, body);
      return body;
    } catch (error) {
      if (error instanceof NotFound) throw error;
      lastError = error;
    }
  }
  throw new Error(`Failed to fetch ${url} after ${retries + 1} attempts: ${String(lastError)}`);
}

export class NotFound extends Error {
  constructor(url: string) {
    super(`404 ${url}`);
  }
}

/** Small courtesy delay so a full crawl does not hammer IU servers. */
export async function throttle(ms = 400): Promise<void> {
  await new Promise((r) => setTimeout(r, ms));
}
