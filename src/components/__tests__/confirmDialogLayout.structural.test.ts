import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const css = readFileSync(join(__dirname, '../../workbench.css'), 'utf8');

describe('confirm dialog long filename layout', () => {
  it('constrains the flex body and wraps unbroken filenames', () => {
    expect(css).toMatch(/\.wb-alert-body\s*\{[^}]*min-width:\s*0/s);
    expect(css).toMatch(/\.wb-alert-detail\s*\{[^}]*overflow-wrap:\s*anywhere/s);
    expect(css).toMatch(/\.wb-alert-detail\s*\{[^}]*-webkit-line-clamp:\s*2/s);
  });
});
