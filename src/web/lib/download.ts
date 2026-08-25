/**
 * Handing the user a file.
 *
 * Standalone (npm run dev / npm start) a plain blob link works. Inside the
 * claude.ai artifact viewer the page is sandboxed and can never start a
 * download itself, so the save has to go through the host's `downloads`
 * capability, which asks the viewer to confirm and can be declined.
 *
 * Both paths are supported, and the caller is told which outcome happened
 * rather than being left to guess whether anything was saved.
 */

interface DownloadsNamespace {
  save(request: { filename: string; data: string | Blob }): Promise<{ status: 'saved' }>;
}

interface ClaudeHost {
  use?(name: 'downloads'): Promise<DownloadsNamespace | null>;
}

export type SaveOutcome =
  | { status: 'saved'; filename: string }
  | { status: 'declined' }
  | { status: 'failed'; reason: string };

let cached: Promise<DownloadsNamespace | null> | null = null;

function host(): Promise<DownloadsNamespace | null> {
  const claude = (window as unknown as { claude?: ClaudeHost }).claude;
  if (!claude?.use) return Promise.resolve(null);
  if (!cached) cached = claude.use('downloads').catch(() => null);
  return cached;
}

function errorCode(error: unknown): string {
  return typeof error === 'object' && error !== null && 'code' in error
    ? String((error as { code: unknown }).code)
    : 'unavailable';
}

export async function saveFile(
  filename: string,
  content: string,
  mimeType: string,
): Promise<SaveOutcome> {
  const downloads = await host();

  if (downloads) {
    try {
      await downloads.save({ filename, data: content });
      return { status: 'saved', filename };
    } catch (error) {
      const code = errorCode(error);
      if (code === 'declined') return { status: 'declined' };
      // CSV sits in the host's extended file-type set, which is not always
      // enabled. Plain text carries the same bytes and always is.
      if (code === 'extension_not_enabled' || code === 'rejected_extension') {
        const fallback = `${filename.replace(/\.[^.]+$/, '')}.txt`;
        try {
          await downloads.save({ filename: fallback, data: content });
          return { status: 'saved', filename: fallback };
        } catch (retryError) {
          return { status: 'failed', reason: errorCode(retryError) };
        }
      }
      return { status: 'failed', reason: code };
    }
  }

  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
  return { status: 'saved', filename };
}
