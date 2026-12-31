/**
 * `/files` must label each stored file by its own type: pdf-image stores PNGs next to
 * generated PDFs, and a fixed application/pdf header mislabels the PNGs.
 */

import { setup } from '@mcp-z/mcp-pdf';
import { writeFile } from '@mcp-z/server';
import assert from 'assert';
import { mkdirSync } from 'fs';
import { safeRmSync } from 'fs-remove-compat';
import getPort from 'get-port';
import * as path from 'path';
import { createTestConfig } from '../lib/create-test-config.ts';

describe('/files Content-Type (HTTP server)', () => {
  const testOutputDir = path.join(process.cwd(), '.tmp', 'file-content-type');
  const testStorageDir = path.join(testOutputDir, 'storage');
  const resourceStoreUri = `file://${testStorageDir}`;
  let close: () => Promise<void>;
  let baseUrl: string;

  before(async () => {
    mkdirSync(testStorageDir, { recursive: true });
    const port = await getPort({ host: '127.0.0.1' });
    const server = await setup.createHTTPServer(createTestConfig(testOutputDir, testStorageDir, { type: 'http', port }));
    close = server.close;
    baseUrl = `http://127.0.0.1:${port}`;
  });

  after(async () => {
    await close();
    safeRmSync(testOutputDir, { recursive: true, force: true });
  });

  it('serves a stored PNG as image/png', async () => {
    const { storedName } = await writeFile(Buffer.from('not-really-a-png'), 'page-1.png', { resourceStoreUri });
    const res = await fetch(`${baseUrl}/files/${storedName}`);
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.headers.get('content-type'), 'image/png');
  });

  it('serves a stored PDF as application/pdf', async () => {
    const { storedName } = await writeFile(Buffer.from('%PDF-1.4'), 'document.pdf', { resourceStoreUri });
    const res = await fetch(`${baseUrl}/files/${storedName}`);
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.headers.get('content-type'), 'application/pdf');
  });
});
