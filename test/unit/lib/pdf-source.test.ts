import assert from 'assert';
import { mkdirSync, symlinkSync, writeFileSync } from 'fs';
import { safeRmSync } from 'fs-remove-compat';
import { join } from 'path';
import { pathToFileURL } from 'url';
import { assertFontSource } from '../../../src/lib/font-source.ts';
import { resolvePdfSource } from '../../../src/lib/pdf-source.ts';
import type { StorageContext } from '../../../src/types.ts';

describe('resolvePdfSource over http', () => {
  const root = join(process.cwd(), '.tmp', 'pdf-source-tests');
  const store = join(root, 'store');
  const id = '0f8fad5b-d9cb-469f-a165-70867728950e';
  const names = ['plain.pdf', 'with space.pdf', 'hash#1.pdf', '100%.pdf', '日本語 résumé.pdf'];
  const context = (baseUrl?: string): StorageContext => ({ resourceStoreUri: `file://${store}`, transport: { type: 'http', port: 9010 }, ...(baseUrl && { baseUrl }) });

  before(() => {
    mkdirSync(store, { recursive: true });
    for (const name of names) writeFileSync(join(store, `${id}~${name}`), '%PDF-1.4');
    writeFileSync(join(root, 'outside.pdf'), 'SECRET');
  });
  after(() => safeRmSync(root, { recursive: true, force: true }));

  for (const name of names) {
    it(`accepts the stored name and the escaped link for ${JSON.stringify(name)}`, () => {
      const expected = resolvePdfSource(`${id}~${name}`, context());
      assert.ok(expected.endsWith(`~${name}`));
      assert.strictEqual(resolvePdfSource(`http://localhost:9010/files/${encodeURIComponent(`${id}~${name}`)}`, context()), expected);
      assert.strictEqual(resolvePdfSource(`https://example.com/files/${encodeURIComponent(`${id}~${name}`)}`, context('https://example.com')), expected);
    });
  }

  it('accepts a link written unescaped by an older @mcp-z/server', () => {
    assert.ok(resolvePdfSource(`http://localhost:9010/files/${id}~with space.pdf`, context()).endsWith('~with space.pdf'));
  });

  it('refuses everything that is not exactly a stored name or this server link', () => {
    const refused = [
      join(root, 'outside.pdf'),
      '../outside.pdf',
      `${id}~../outside.pdf`,
      `${id}~..\\outside.pdf`,
      pathToFileURL(join(store, `${id}~plain.pdf`)).href,
      `http://localhost:9010/files/${id}~plain.pdf?x=1`,
      `http://localhost:9010/files/${id}~plain.pdf#x`,
      `http://localhost:9010/files/${id}%7Eplain.pdf/..%2F..%2Foutside.pdf`,
      'http://localhost:9010/files/..%2Foutside.pdf',
      'http://localhost:9010/files/%',
      `http://localhost:9011/files/${id}~plain.pdf`,
      `http://localhost:9010/other/${id}~plain.pdf`,
      `http://localhost:9010/files/sub%2F${id}~plain.pdf`,
      'plain.pdf',
      '',
    ];
    for (const input of refused) assert.throws(() => resolvePdfSource(input, context()), /pdfPath must be/, JSON.stringify(input));
  });

  it('refuses a symlink that leads out of the store, and accepts one that stays in', function () {
    const outLink = `${id}~out.pdf`;
    const inLink = `${id}~in.pdf`;
    try {
      symlinkSync(join(root, 'outside.pdf'), join(store, outLink));
      symlinkSync(join(store, `${id}~plain.pdf`), join(store, inLink));
    } catch {
      this.skip();
    }
    assert.throws(() => resolvePdfSource(outLink, context()), /pdfPath must be/);
    assert.ok(resolvePdfSource(inLink, context()).endsWith(`${id}~plain.pdf`));
  });

  it('says a missing stored file was not found', () => {
    assert.throws(() => resolvePdfSource(`${id}~missing.pdf`, context()), /PDF not found/);
  });
});

describe('resolvePdfSource over stdio', () => {
  const root = join(process.cwd(), '.tmp', 'pdf-source-stdio');
  const context: StorageContext = { resourceStoreUri: `file://${join(root, 'store')}`, transport: { type: 'stdio' } };
  before(() => {
    mkdirSync(root, { recursive: true });
    writeFileSync(join(root, 'a b é.pdf'), '%PDF-1.4');
  });
  after(() => safeRmSync(root, { recursive: true, force: true }));

  it('opens an absolute path and a file:// URI with spaces and Unicode', () => {
    const file = join(root, 'a b é.pdf');
    assert.strictEqual(resolvePdfSource(file, context), file);
    assert.strictEqual(resolvePdfSource(pathToFileURL(file).href, context), file);
  });

  it('reports a missing file', () => {
    assert.throws(() => resolvePdfSource(join(root, 'none.pdf'), context), /PDF file not found/);
  });
});

describe('assertFontSource', () => {
  it('refuses local paths over http only', () => {
    for (const font of ['/usr/share/fonts/a.ttf', 'C:\\Fonts\\a.ttf', 'c:/Fonts/a.ttf', '\\\\server\\share\\a.ttf', 'file:///etc/a.ttf']) {
      assert.throws(() => assertFontSource(font, 'http'), /only available when the server runs over stdio/, font);
      assertFontSource(font, 'stdio');
    }
  });

  it('lets standard fonts, auto, https links and no font through over http', () => {
    for (const font of ['Helvetica', 'Times-Roman', 'auto', 'https://example.com/a.ttf', undefined]) assertFontSource(font, 'http');
  });
});
