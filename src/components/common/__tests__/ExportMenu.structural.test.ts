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

  it('returns focus to the real export trigger on keyboard or item close', () => {
    expect(source).toContain('triggerRef.current?.focus()');
  });

  it('keeps the menu open when interacting with the real trigger', () => {
    expect(source).toContain('onInteractOutside');
    expect(source).toContain('target instanceof Node');
    expect(source).toContain('triggerRef.current?.contains(target)');
    expect(source).toContain('event.preventDefault()');
    expect(source).toContain('onCloseAutoFocus');
    expect(source).toContain('closeMenu({ restoreFocus: false })');
  });
});
