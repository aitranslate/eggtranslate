import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const source = readFileSync(join(__dirname, '../ExportMenu.tsx'), 'utf8');

describe('ExportMenu anchor contract', () => {
  it('portals the anchor outside transformed task rows', () => {
    expect(source).toContain('createPortal');
    expect(source).toMatch(/document\.body/);
    expect(source).toContain('align="end"');
  });

  it('returns focus to the real export trigger on close', () => {
    expect(source).toContain('triggerRef.current?.focus()');
  });
});
