import assert from 'assert';
import { mkdirSync, writeFileSync } from 'fs';
import { safeRmSync } from 'fs-remove-compat';
import { join } from 'path';
import { validateResume } from '../../../src/lib/validator.ts';

describe('validateResume', () => {
  const dir = join(process.cwd(), '.tmp', 'validator-tests');
  before(() => mkdirSync(dir, { recursive: true }));
  after(() => safeRmSync(dir, { recursive: true, force: true }));

  it('accepts a valid resume', () => {
    assert.deepStrictEqual(validateResume({ basics: { name: 'A' } }), { valid: true });
  });

  it('reports a resume that breaks the schema as invalid', () => {
    const result = validateResume({ basics: 'not an object' });
    assert.strictEqual(result.valid, false);
    assert.ok(result.errors?.length);
  });

  it('throws when the schema file is missing instead of calling the resume invalid', () => {
    assert.throws(() => validateResume({ basics: { name: 'A' } }, join(dir, 'missing.schema.json')), /ENOENT/);
  });

  it('throws when the schema does not compile instead of calling the resume invalid', () => {
    const schemaPath = join(dir, 'broken.schema.json');
    writeFileSync(schemaPath, JSON.stringify({ type: 'nonsense' }));
    assert.throws(
      () => validateResume({ basics: { name: 'A' } }, schemaPath),
      (error: Error) => error instanceof Error && /schema/i.test(error.message)
    );
  });

  it('accepts an empty object resume', () => {
    const result = validateResume({});
    assert.strictEqual(result.valid, true);
    assert.strictEqual(result.errors, undefined);
  });

  it('accepts a comprehensive valid resume', () => {
    const resume = {
      basics: {
        name: 'Jane Smith',
        label: 'Software Engineer',
        email: 'jane@example.com',
        phone: '(555) 000-0000',
        url: 'https://janesmith.dev',
        summary: 'A short biography',
        location: {
          address: '123 Main St',
          postalCode: '98101',
          city: 'Seattle',
          countryCode: 'US',
          region: 'WA',
        },
        profiles: [
          {
            network: 'GitHub',
            username: 'janesmith',
            url: 'https://github.com/janesmith',
          },
        ],
      },
      work: [
        {
          name: 'Acme Corp',
          position: 'Senior Developer',
          startDate: '2020-01-01',
          endDate: '2023-01-01',
          summary: 'Led developer initiatives',
          highlights: ['Improved latency by 40%'],
        },
      ],
      education: [
        {
          institution: 'University of Washington',
          area: 'Computer Science',
          studyType: 'Bachelor of Science',
          startDate: '2016-09-01',
          endDate: '2020-06-01',
        },
      ],
      skills: [
        {
          name: 'Programming Languages',
          level: 'Expert',
          keywords: ['TypeScript', 'JavaScript', 'Python'],
        },
      ],
    };

    const result = validateResume(resume);
    assert.strictEqual(result.valid, true);
    assert.strictEqual(result.errors, undefined);
  });

  it('returns valid: false for null, undefined, primitives, and arrays', () => {
    for (const input of [null, undefined, 'string resume', 12345, true, ['not', 'a', 'resume']]) {
      const result = validateResume(input);
      assert.strictEqual(result.valid, false);
      assert.ok(Array.isArray(result.errors) && result.errors.length > 0);
    }
  });

  it('returns valid: false when sections or skill items have invalid types', () => {
    const invalidSection = validateResume({ work: 'not an array' });
    assert.strictEqual(invalidSection.valid, false);
    assert.ok(invalidSection.errors?.some((err) => err.includes('must be array')));

    const invalidSkill = validateResume({ skills: [{ name: 12345 }] });
    assert.strictEqual(invalidSkill.valid, false);
    assert.ok(Array.isArray(invalidSkill.errors) && invalidSkill.errors.length > 0);
  });
});
