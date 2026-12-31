/**
 * `pdf-resume` templates must never read the server's files: Liquid include, render and layout fail the call naming the template,
 * leave no PDF in the store, and answer the same for a file that exists and one that does not. Through the real pdf-resume tool.
 */

import { mcp } from '@mcp-z/mcp-pdf';
import assert from 'assert';
import { mkdirSync, readdirSync, writeFileSync } from 'fs';
import { safeRmSync } from 'fs-remove-compat';
import * as path from 'path';
import type { Input } from '../../src/mcp/tools/pdf-resume.ts';
import { createExtra } from '../lib/create-extra.ts';
import { createTestConfig } from '../lib/create-test-config.ts';

describe('pdf-resume templates do not read files', () => {
  // The planted file sits under the working directory, which is where LiquidJS looks without `templates: {}`.
  const planted = path.join('.tmp', 'template-files');
  const base = path.join(process.cwd(), planted);
  const storage = path.join(base, 'storage');
  const MARKER = 'PLANTED-MARKER-7f3a91c2';
  const plantedName = `${planted.replace(/\\/g, '/')}/secret.txt`;

  before(() => {
    safeRmSync(base, { recursive: true, force: true });
    mkdirSync(storage, { recursive: true });
    writeFileSync(path.join(base, 'secret.txt'), MARKER);
  });
  after(() => {
    safeRmSync(base, { recursive: true, force: true });
  });

  const resume = { basics: { name: 'Ann Lee', location: { city: 'Oslo', region: 'NO' } }, work: [{ name: 'Acme', position: 'Dev', startDate: '2020-01' }], skills: [{ name: 'Languages', keywords: ['TS', 'Go'] }] };

  const call = async (sections: NonNullable<Input['sections']>) => {
    const tool = mcp.toolFactories.pdfResume();
    const extra = createExtra(createTestConfig(base, storage));
    const before = readdirSync(storage).length;
    let failure: Error | undefined;
    try {
      await tool.handler({ filename: 'r.pdf', resume, sections } as Input, extra);
    } catch (error) {
      failure = error as Error;
    }
    assert.strictEqual(readdirSync(storage).length, before, 'no PDF is left in the store');
    return failure;
  };

  const forms = (tag: string, name: string) => `{% ${tag} '${name}' %}`;
  const placements: Array<[string, (template: string) => NonNullable<Input['sections']>]> = [
    ['sections[].template', (template) => ({ sections: [{ source: 'skills', title: 'Skills', template }] })],
    ['fieldTemplates.skill', (template) => ({ sections: [{ source: 'skills', render: 'keyword-list', title: 'Skills' }], fieldTemplates: { skill: template } })],
    ['fieldTemplates.location', (template) => ({ sections: [{ source: 'basics', render: 'header' }], fieldTemplates: { location: template } })],
  ];

  for (const [where, build] of placements) {
    for (const tag of ['include', 'render', 'layout']) {
      it(`${where}: ${tag} of an existing and a missing file fail alike`, async () => {
        const hit = await call(build(forms(tag, plantedName)));
        const miss = await call(build(forms(tag, `${planted.replace(/\\/g, '/')}/missing.txt`)));
        assert.ok(hit, 'the call fails for the file that exists');
        assert.ok(miss, 'the call fails for the file that does not');
        assert.ok(hit.message.includes('Invalid template'), hit.message);
        assert.ok(hit.message.includes(plantedName), 'names the template');
        assert.ok(!hit.message.includes(MARKER), 'no file content');
        assert.ok(!hit.message.includes(process.cwd()), 'no working directory');
        assert.strictEqual(hit.message.split(plantedName).join('NAME'), miss.message.split(`${planted.replace(/\\/g, '/')}/missing.txt`).join('NAME'), 'same answer apart from the name sent');
      });
    }

    it(`${where}: a path held in a variable fails too`, async () => {
      const template = `{% assign p = '${plantedName}' %}{% include p %}`;
      const failure = await call(build(template));
      assert.ok(failure?.message.includes('Invalid template'), failure?.message);
      assert.ok(!failure?.message.includes(MARKER));
      assert.ok(!failure?.message.includes(process.cwd()));
    });
  }

  it('ordinary templates still render', async () => {
    const tool = mcp.toolFactories.pdfResume();
    const extra = createExtra(createTestConfig(base, storage));
    const template = "{{ name | uppercase }}: {% if keywords %}{% for k in keywords %}{{ k | lowercase }}{% unless forloop.last %}, {% endunless %}{% endfor %}{% endif %} {{ keywords | join: '/' }}";
    const result = await tool.handler({ filename: 'ok.pdf', resume, sections: { sections: [{ source: 'skills', title: 'Skills', template }] } } as Input, extra);
    assert.ok(result.structuredContent, 'a PDF was made');
    assert.ok(readdirSync(storage).some((f) => f.endsWith('.pdf')));
  });
});
