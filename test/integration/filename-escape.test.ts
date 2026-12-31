/**
 * A crafted `filename` must not write outside the file store (@mcp-z/server 2.5.0), and a filename with
 * `#`, `%` and a space must still give a link that downloads. Through the real pdf-document tool over HTTP.
 */

import { setup } from '@mcp-z/mcp-pdf';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import assert from 'assert';
import { mkdirSync, readdirSync, readFileSync } from 'fs';
import { safeRmSync } from 'fs-remove-compat';
import getPort from 'get-port';
import * as path from 'path';
import { createTestConfig } from '../lib/create-test-config.ts';

describe('pdf-document filename (HTTP server)', () => {
  // The store sits inside its own parent, so a write that climbs out of the store lands in `root` and is visible there.
  const root = path.join(process.cwd(), '.tmp', 'filename-escape');
  const storage = path.join(root, 'storage');
  let close: () => Promise<void>;
  let client: Client;

  before(async () => {
    safeRmSync(root, { recursive: true, force: true });
    mkdirSync(storage, { recursive: true });
    const port = await getPort({ host: '127.0.0.1' });
    const server = await setup.createHTTPServer(createTestConfig(path.join(root, 'base'), storage, { type: 'http', port }));
    close = server.close;
    client = new Client({ name: 'filename-escape-test', version: '1.0.0' });
    await client.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`)));
  });

  after(async () => {
    await client.close();
    await close();
    safeRmSync(root, { recursive: true, force: true });
  });

  const makePdf = async (filename: string) => {
    const result = await client.callTool({ name: 'pdf-document', arguments: { filename, content: [{ type: 'text', text: 'hello' }] } });
    assert.ok(!result.isError, JSON.stringify(result.content));
    const structured = result.structuredContent as { result?: { uri?: string } } & { uri?: string };
    const uri = structured.result?.uri ?? structured.uri;
    assert.ok(uri, 'the tool returned a link');
    return uri;
  };

  const downloadsSameBytes = async (uri: string) => {
    const res = await fetch(uri);
    assert.strictEqual(res.status, 200);
    const stored = readdirSync(storage).filter((f) => f.endsWith('.pdf'));
    assert.strictEqual(stored.length, 1, `exactly one file in the store, got ${stored.join(', ')}`);
    const downloaded = Buffer.from(await res.arrayBuffer());
    assert.ok(downloaded.length > 0);
    assert.ok(downloaded.equals(readFileSync(path.join(storage, stored[0] as string))), 'the link serves the stored bytes');
  };

  beforeEach(() => {
    for (const f of readdirSync(storage)) safeRmSync(path.join(storage, f), { recursive: true, force: true });
  });

  it('keeps a filename with directory parts and `..` inside the store', async () => {
    const uri = await makePdf('x/../../escape.pdf');
    for (const entry of readdirSync(root)) assert.ok(['base', 'storage'].includes(entry), `nothing written next to the store, found ${entry}`);
    assert.ok(readdirSync(storage).every((f) => !f.includes('/') && !f.includes('\\')));
    await downloadsSameBytes(uri);
  });

  it('gives a link that downloads for a filename with #, % and a space', async () => {
    const uri = await makePdf('q3 #1 100% done.pdf');
    await downloadsSameBytes(uri);
  });
});
