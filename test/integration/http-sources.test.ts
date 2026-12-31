/**
 * What a caller may make the server open. Over HTTP a caller must not reach the server's own files:
 * pdf-image takes only a PDF this server made, and no tool takes a local font path. Over stdio the caller is
 * on the same machine and every path that opened before still opens. Real servers, no mocks.
 */

import { setup } from '@mcp-z/mcp-pdf';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import assert from 'assert';
import { mkdirSync, readdirSync, symlinkSync, writeFileSync } from 'fs';
import { safeRmSync } from 'fs-remove-compat';
import getPort from 'get-port';
import * as path from 'path';
import PDFDocument from 'pdfkit';
import { pathToFileURL } from 'url';
import { createTestConfig } from '../lib/create-test-config.ts';
import { DEJAVU_SANS } from '../lib/fixture-fonts.ts';

/** The text of a path as it appears inside a JSON answer: Windows backslashes are doubled there. */
const inJson = (value: string): string => JSON.stringify(value).slice(1, -1);
const mentions = (text: string, value: string): boolean => text.includes(value) || text.includes(inJson(value));

const SECRET = 'TOP-SECRET-MARKER-9f3a';
const FONT_REFUSAL = /Local font paths are only available when the server runs over stdio/;
const PDF_REFUSAL = /pdfPath must be/;

function makePdf(text: string): Promise<Buffer> {
  return new Promise((resolve) => {
    const doc = new PDFDocument({ size: 'LETTER' });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.fontSize(24).text(text, 100, 100);
    doc.end();
  });
}

interface Answer {
  isError: boolean;
  text: string;
  structured?: Record<string, unknown>;
}

async function call(client: Client, name: string, args: Record<string, unknown>): Promise<Answer> {
  try {
    const result = await client.callTool({ name, arguments: args });
    const text = JSON.stringify(result.content);
    let structured = result.structuredContent as Record<string, unknown> | undefined;
    const first = (result.content as Array<{ type: string; text?: string }>)[0];
    if (!structured && first?.type === 'text' && first.text) {
      try {
        structured = JSON.parse(first.text) as Record<string, unknown>;
      } catch {
        // an error message, not JSON
      }
    }
    if (structured && typeof structured.result === 'object' && structured.result !== null) structured = structured.result as Record<string, unknown>;
    return { isError: result.isError === true, text, structured };
  } catch (error) {
    return { isError: true, text: error instanceof Error ? error.message : String(error) };
  }
}

const TEXT = [{ type: 'text', text: 'Hello' }];
const RESUME = { basics: { name: 'Jane Doe', label: 'Engineer' } };
const FONT_TOOLS: Array<[string, (font: string) => Record<string, unknown>]> = [
  ['pdf-document', (font) => ({ font, content: TEXT })],
  ['pdf-layout', (font) => ({ font, content: TEXT })],
  ['pdf-resume', (font) => ({ font, resume: RESUME })],
  ['text-measure', (font) => ({ font, items: [{ text: 'Hello' }] })],
];

describe('what a caller may make mcp-pdf open', () => {
  const root = path.join(process.cwd(), '.tmp', 'http-sources');
  const outside = path.join(root, 'outside');
  const outsidePdf = path.join(outside, 'secret.pdf');

  before(async () => {
    safeRmSync(root, { recursive: true, force: true });
    mkdirSync(outside, { recursive: true });
    writeFileSync(outsidePdf, await makePdf(SECRET));
    writeFileSync(path.join(outside, 'secret.txt'), SECRET);
  });

  after(() => safeRmSync(root, { recursive: true, force: true }));

  describe('over HTTP', () => {
    const storage = path.join(root, 'http-storage');
    let close: () => Promise<void>;
    let client: Client;
    let base: string;
    let stored: { uri: string; name: string };

    const storeFiles = () => readdirSync(storage).sort();

    before(async () => {
      mkdirSync(storage, { recursive: true });
      const port = await getPort({ host: '127.0.0.1' });
      const server = await setup.createHTTPServer(createTestConfig(path.join(root, 'http-base'), storage, { type: 'http', port }));
      close = server.close;
      base = `http://localhost:${port}`;
      client = new Client({ name: 'http-sources-test', version: '1.0.0' });
      await client.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`)));
      const made = await call(client, 'pdf-document', { filename: 'mine report.pdf', content: [{ type: 'text', text: 'my own document' }] });
      assert.ok(!made.isError, made.text);
      const uri = made.structured?.uri as string;
      stored = { uri, name: readdirSync(storage).find((f) => f.endsWith('~mine report.pdf')) as string };
      assert.ok(stored.name, 'the generated PDF is in the store');
    });

    after(async () => {
      await client.close();
      await close();
    });

    describe('pdf-image', () => {
      it('renders the link a pdf-* tool returned', async () => {
        const answer = await call(client, 'pdf-image', { pdfPath: stored.uri });
        assert.ok(!answer.isError, answer.text);
        const images = (answer.structured?.images ?? []) as Array<{ imagePath: string; uri: string }>;
        assert.strictEqual(images.length, 1);
        assert.ok(readdirSync(storage).includes(images[0]?.imagePath as string));
        assert.ok(images[0]?.uri.startsWith(`${base}/files/`));
      });

      it('renders the stored name a pdf-* tool returned', async () => {
        const answer = await call(client, 'pdf-image', { pdfPath: stored.name });
        assert.ok(!answer.isError, answer.text);
      });

      const refused: Array<[string, () => string]> = [
        ['an absolute path', () => outsidePdf],
        ['a relative path', () => path.relative(process.cwd(), outsidePdf)],
        ['a bare relative name', () => 'secret.pdf'],
        ['a file:// URI', () => pathToFileURL(outsidePdf).href],
        ['a file:// URI of a store file', () => pathToFileURL(path.join(storage, stored.name)).href],
        ['the store path of a stored file', () => path.join(storage, stored.name)],
        ['a link to another host', () => `http://evil.example/files/${encodeURIComponent(stored.name)}`],
        ['a link to another port', () => `http://localhost:1/files/${encodeURIComponent(stored.name)}`],
        ['a https link to the same host', () => `${base.replace('http:', 'https:')}/files/${encodeURIComponent(stored.name)}`],
        ['a link to another route', () => `${base}/mcp/${encodeURIComponent(stored.name)}`],
        ['a link with a query', () => `${stored.uri}?x=1`],
        ['a link with a fragment', () => `${stored.uri}#x`],
        ['a link with an encoded separator', () => `${base}/files/..%2Foutside%2Fsecret.pdf`],
        ['a link with a dot-dot segment', () => `${base}/files/../outside/secret.pdf`],
        ['a link with a nested path', () => `${base}/files/sub/${encodeURIComponent(stored.name)}`],
        ['a stored name with a dot-dot', () => '../outside/secret.pdf'],
        ['a stored name with a separator', () => `${stored.name.split('~')[0]}~x/../../outside/secret.pdf`],
        ['a stored name with a backslash', () => `${stored.name.split('~')[0]}~x\\..\\..\\outside\\secret.pdf`],
        ['a Windows drive path', () => 'C:\\Windows\\win.ini'],
        ['a UNC path', () => '\\\\server\\share\\x.pdf'],
        ['an empty string', () => ''],
        ['a non-PDF file outside the store', () => path.join(outside, 'secret.txt')],
      ];
      for (const [label, input] of refused) {
        it(`refuses ${label} before touching the disk, naming nothing`, async () => {
          const before = storeFiles();
          const value = input();
          const answer = await call(client, 'pdf-image', { pdfPath: value });
          assert.ok(answer.isError, `expected a refusal: ${answer.text}`);
          assert.match(answer.text, PDF_REFUSAL);
          assert.ok(!answer.text.includes(SECRET), 'file content never appears in an answer');
          assert.ok(!mentions(answer.text, outside), 'no server path in the answer');
          assert.deepStrictEqual(storeFiles(), before, 'nothing was rendered or written');
        });
      }

      it('treats an encoded dot-dot in a stored name as a literal name, found nowhere', async () => {
        const before = storeFiles();
        const answer = await call(client, 'pdf-image', { pdfPath: `${stored.name.split('~')[0]}~..%2Foutside%2Fsecret.pdf` });
        assert.ok(answer.isError);
        assert.ok(!answer.text.includes(SECRET) && !mentions(answer.text, outside));
        assert.deepStrictEqual(storeFiles(), before);
        const viaLink = await call(client, 'pdf-image', { pdfPath: `${base}/files/..%2Foutside%2Fsecret.pdf` });
        assert.match(viaLink.text, PDF_REFUSAL);
      });

      it('answers the same for a file that exists elsewhere and one that does not', async () => {
        const exists = await call(client, 'pdf-image', { pdfPath: outsidePdf });
        const missing = await call(client, 'pdf-image', { pdfPath: path.join(outside, 'no-such-file.pdf') });
        assert.ok(exists.isError && missing.isError);
        const scrub = (text: string, file: string) => text.split(inJson(file)).join('X').split(file).join('X');
        assert.strictEqual(scrub(exists.text, outsidePdf), scrub(missing.text, path.join(outside, 'no-such-file.pdf')));
        assert.ok(!exists.text.includes('secret.pdf'));
      });

      it('refuses a symlink in the store that leads out of it', async function () {
        const id = '11111111-2222-3333-4444-555555555555';
        const link = path.join(storage, `${id}~link.pdf`);
        try {
          symlinkSync(outsidePdf, link);
        } catch {
          this.skip();
        }
        const before = storeFiles();
        const answer = await call(client, 'pdf-image', { pdfPath: `${id}~link.pdf` });
        assert.ok(answer.isError);
        assert.match(answer.text, PDF_REFUSAL);
        assert.ok(!answer.text.includes(SECRET));
        assert.deepStrictEqual(storeFiles(), before);
        const viaLink = await call(client, 'pdf-image', { pdfPath: `${base}/files/${id}~link.pdf` });
        assert.ok(viaLink.isError);
        assert.deepStrictEqual(storeFiles(), before);
      });

      it('refuses a directory in the store named like a stored PDF', async () => {
        const name = '22222222-3333-4444-5555-666666666666~folder.pdf';
        mkdirSync(path.join(storage, name));
        const before = storeFiles();
        const answer = await call(client, 'pdf-image', { pdfPath: name });
        assert.ok(answer.isError);
        assert.match(answer.text, PDF_REFUSAL);
        assert.deepStrictEqual(storeFiles(), before);
      });

      it('names the pages after the original filename, not the stored name', async () => {
        const answer = await call(client, 'pdf-image', { pdfPath: stored.uri, pages: [1] });
        assert.ok(!answer.isError, answer.text);
        const [image] = (answer.structured?.images ?? []) as Array<{ imagePath: string }>;
        const id = stored.name.split('~')[0] as string;
        assert.match(image?.imagePath ?? '', /^[0-9a-f-]{36}~mine report-p1\.png$/);
        assert.ok(!image?.imagePath.includes(id), 'the stored id of the PDF is not part of the page name');
      });

      it('names a stored name with # and % by name, whatever @mcp-z/server version wrote its link', async () => {
        const id = '33333333-4444-5555-6666-777777777777';
        const name = `${id}~100% #1.pdf`;
        writeFileSync(path.join(storage, name), await makePdf('hash and percent'));
        const answer = await call(client, 'pdf-image', { pdfPath: name });
        assert.ok(!answer.isError, answer.text);
        const [image] = (answer.structured?.images ?? []) as Array<{ imagePath: string }>;
        assert.match(image?.imagePath ?? '', /^[0-9a-f-]{36}~100% #1-p1\.png$/);
      });

      it('says a missing stored file was not found without naming a path', async () => {
        const answer = await call(client, 'pdf-image', { pdfPath: '00000000-0000-0000-0000-000000000000~gone.pdf' });
        assert.ok(answer.isError);
        assert.ok(!mentions(answer.text, storage));
      });
    });

    describe('font', () => {
      for (const [tool, args] of FONT_TOOLS) {
        it(`${tool} refuses an absolute font path`, async () => {
          const answer = await call(client, tool, args(DEJAVU_SANS));
          assert.ok(answer.isError, answer.text);
          assert.match(answer.text, FONT_REFUSAL);
        });

        it(`${tool} refuses a Windows drive, a UNC path and a file:// font`, async () => {
          for (const font of ['C:\\Windows\\Fonts\\arial.ttf', '\\\\server\\share\\a.ttf', pathToFileURL(DEJAVU_SANS).href]) {
            const answer = await call(client, tool, args(font));
            assert.ok(answer.isError, `${font}: ${answer.text}`);
            assert.match(answer.text, FONT_REFUSAL);
          }
        });

        it(`${tool} still accepts a standard font and auto`, async () => {
          for (const font of ['Helvetica', 'Times-Roman', 'auto']) {
            const answer = await call(client, tool, args(font));
            assert.ok(!answer.isError, `${font}: ${answer.text}`);
          }
        });
      }

      it('still refuses a non-public https font link', async () => {
        const answer = await call(client, 'text-measure', { font: 'https://169.254.169.254/f.ttf', items: [{ text: 'x' }] });
        assert.ok(answer.isError);
        assert.match(answer.text, /not a public address/);
      });
    });
  });

  describe('over stdio', () => {
    const binPath = path.join(process.cwd(), 'bin', 'server.js');
    const spawnCwd = path.join(root, 'stdio-cwd');
    const storage = path.join(spawnCwd, 'files');
    let client: Client;

    before(async () => {
      mkdirSync(spawnCwd, { recursive: true });
      writeFileSync(path.join(spawnCwd, '.mcp.json'), '{}');
      client = new Client({ name: 'stdio-sources-test', version: '1.0.0' });
      await client.connect(new StdioClientTransport({ command: 'node', args: [binPath, `--resource-store-uri=file://${storage}`, '--log-level=silent'], cwd: spawnCwd }));
    });

    after(async () => {
      await client.close();
    });

    it('opens absolute and relative PDF paths as before', async () => {
      const absolute = await call(client, 'pdf-image', { pdfPath: outsidePdf });
      assert.ok(!absolute.isError, absolute.text);
      const relative = await call(client, 'pdf-image', { pdfPath: path.relative(spawnCwd, outsidePdf) });
      assert.ok(!relative.isError, relative.text);
    });

    for (const filename of ['plain.pdf', 'with space.pdf', 'résumé 日本語 #1 100%.pdf']) {
      it(`accepts the file:// uri a pdf tool returned for ${JSON.stringify(filename)}`, async () => {
        const made = await call(client, 'pdf-document', { filename, content: [{ type: 'text', text: 'stdio document' }] });
        assert.ok(!made.isError, made.text);
        const uri = made.structured?.uri as string;
        assert.ok(uri.startsWith('file://'), uri);
        const answer = await call(client, 'pdf-image', { pdfPath: uri });
        assert.ok(!answer.isError, answer.text);
        assert.strictEqual(((answer.structured?.images ?? []) as unknown[]).length, 1);
      });
    }

    it('says a missing file:// PDF was not found', async () => {
      const answer = await call(client, 'pdf-image', { pdfPath: pathToFileURL(path.join(spawnCwd, 'nope.pdf')).href });
      assert.ok(answer.isError);
      assert.match(answer.text, /not found/i);
    });

    for (const [tool, args] of FONT_TOOLS) {
      it(`${tool} still opens an absolute font path`, async () => {
        const answer = await call(client, tool, args(DEJAVU_SANS));
        assert.ok(!answer.isError, answer.text);
      });
    }
  });
});
