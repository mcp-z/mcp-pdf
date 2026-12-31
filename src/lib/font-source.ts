import type { TransportType } from './image-source.ts';

/**
 * A font spec that names a file on the server's disk: an absolute or UNC path, a Windows drive (either case), or a
 * file: URI. The one definition of "local path": HTTP callers may not pass these. Over stdio resolveFont opens a path only when it exists
 * on disk, so a `file:` URI is refused over HTTP but never opened on either transport (it falls back to the default font).
 */
export function isLocalFontPath(font: string): boolean {
  return /^([/\\]|[A-Za-z]:|file:)/i.test(font);
}

/**
 * Refuses a local font path unless the server runs over stdio, where the caller is on the same machine; over http it
 * would let a caller make the server open its own files. Standard fonts, `auto` and https URLs are not paths and pass.
 */
export function assertFontSource(font: string | undefined, transport: TransportType): void {
  if (font === undefined || transport === 'stdio') return;
  if (isLocalFontPath(font)) throw new Error(`Local font paths are only available when the server runs over stdio; pass an https URL, a standard font name or "auto" instead: ${font}`);
}
