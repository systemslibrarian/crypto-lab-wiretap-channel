import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { EXHIBIT_NOTES, READING_LIST, readingSources } from './reading';

const sourceText = readdirSync(resolve('src/ui'))
  .filter((name) => name.endsWith('.ts'))
  .map((name) => readFileSync(resolve('src/ui', name), 'utf8'))
  .concat(readFileSync(resolve('src/main.ts'), 'utf8'), readFileSync(resolve('index.html'), 'utf8'))
  .join('\n');
const readme = readFileSync(resolve('README.md'), 'utf8');
const worksheet = readFileSync(resolve('docs/attack-challenge.md'), 'utf8');
const page = readFileSync(resolve('index.html'), 'utf8');
const generatedSection = page.slice(
  page.indexOf('<!-- BEGIN GENERATED FURTHER READING -->'),
  page.indexOf('<!-- END GENERATED FURTHER READING -->'),
);
const expectedDois = [
  '10.1002/j.1538-7305.1949.tb00928.x',
  '10.1002/j.1538-7305.1975.tb02040.x',
  '10.1109/tit.1978.1055892',
  '10.1007/3-540-39757-4_5',
  '10.1109/18.256484',
  '10.1007/3-540-48285-7_35',
  '10.1109/18.476316',
  '10.1016/j.tcs.2014.05.025',
  '10.1103/PhysRevLett.85.441',
];
const markerOf = (link: { doi?: string | null; url?: string; officialSource?: string }): string =>
  link.doi ? `doi:${link.doi}` : (link.url ?? link.officialSource)!;

describe('Further reading data', () => {
  it('pins the reviewed DOI and official-source set in rendered order', () => {
    expect(READING_LIST.flatMap((record) => (record.doi ? [record.doi] : []))).toEqual(expectedDois);
    expect(READING_LIST.some((record) => record.officialSource)).toBe(false);
    expect(generatedSection).toContain('<section id="further-reading"');
    let previous = -1;
    for (const record of READING_LIST) {
      const at = generatedSection.indexOf(markerOf(record));
      expect(at).toBeGreaterThan(previous);
      previous = at;
    }
  });

  it('maps every note to a real exhibit and keeps audited Challenge notes free of decimal fractions', () => {
    for (const id of Object.keys(EXHIBIT_NOTES)) {
      if (id === 'challenge') expect(sourceText).toContain('id="challenge"');
      else expect(sourceText).toContain(`id="${id}"`);
    }
    for (const entry of EXHIBIT_NOTES.challenge) expect(entry.why).not.toMatch(/\b\d+\.\d+\b/);
    // Each paper the exhibits cite keeps, as its Further reading note, the exhibit notes the
    // Scope & sources panel shows for it, in the same order.
    for (const { paper, notes } of readingSources()) {
      const record = READING_LIST.find((item) => markerOf(item) === markerOf(paper));
      expect(record?.note).toBe(notes.join(' '));
    }
  });

  it('keeps README and worksheet source lists synchronized with the data module', () => {
    for (const record of READING_LIST) expect(readme).toContain(markerOf(record));
    for (const { paper } of readingSources()) expect(worksheet).toContain(markerOf(paper));
    expect(worksheet.trim().split('\n').at(-1)).toContain('doi:10.1103/PhysRevLett.85.441');
  });
});
