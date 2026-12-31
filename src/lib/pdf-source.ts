import { getFileUri, resolveResourceStorePath } from '@mcp-z/server';
import { existsSync, realpathSync, statSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import type { StorageContext } from '../types.ts';

// Stored names are `{uuid}~{filename}` (see writeFile in @mcp-z/server); the filename cannot hold a separator.
const STORED_NAME = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}~[^/\\\0]+$/i;

const HTTP_REFUSAL = 'pdfPath must be the link (uri) or the stored name that a pdf-* tool returned when the server runs over HTTP';

/** The stored name in `pdfPath` when it is exactly a link this server returns or a stored name; otherwise undefined. */
function storedNameOf(pdfPath: string, storageContext: StorageContext): string | undefined {
  let candidate = pdfPath;
  const prefix = getFileUri('', storageContext.transport, { resourceStoreUri: storageContext.resourceStoreUri, ...(storageContext.baseUrl && { baseUrl: storageContext.baseUrl }), endpoint: '/files' });
  if (pdfPath.startsWith(prefix)) {
    const rest = pdfPath.slice(prefix.length);
    // Either exactly what getFileUri writes (one escaped segment, so no query, fragment or encoded separator survives), or,
    // for links written by @mcp-z/server before 2.5.0, the unescaped stored name itself, which is never decoded
    const legacy = !/[%?#]/.test(rest);
    try {
      candidate = legacy ? rest : decodeURIComponent(rest);
    } catch {
      return undefined;
    }
    if (!legacy && encodeURIComponent(candidate) !== rest) return undefined;
  }
  return STORED_NAME.test(candidate) ? candidate : undefined;
}

/**
 * Turns `pdfPath` into the local file to render. Over stdio the caller is on the same machine: any path opens, and a
 * file:// URI (the link the pdf-* tools return) is converted to its path. Over http only a PDF this server made is
 * accepted, given as the link its tools return or as the stored name, and it must be a file directly inside the
 * resource store (a symlink leading out is refused). Everything else is refused before the disk is touched, with one
 * message that says nothing about what exists elsewhere.
 */
export function resolvePdfSource(pdfPath: string, storageContext: StorageContext): string {
  if (storageContext.transport.type === 'stdio') {
    const path = /^file:/i.test(pdfPath) ? fileURLToPath(pdfPath) : pdfPath;
    if (!existsSync(path)) throw new Error(`PDF file not found: ${pdfPath}`);
    return path;
  }

  const storedName = storedNameOf(pdfPath, storageContext);
  if (!storedName) throw new Error(HTTP_REFUSAL);

  const storeDir = resolveResourceStorePath(storageContext.resourceStoreUri);
  let real: string;
  try {
    real = realpathSync(join(storeDir, storedName));
  } catch {
    throw new Error(`PDF not found: ${storedName}`);
  }
  if (dirname(real) !== realpathSync(storeDir) || !statSync(real).isFile()) throw new Error(HTTP_REFUSAL);
  return real;
}
