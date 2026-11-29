import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(__dirname, '../..');

function read(rel: string) {
  return readFileSync(join(root, rel), 'utf8');
}

describe('palette single source', () => {
  it('main.tsx loads palette before index.css (not via Tailwind @import)', () => {
    const main = read('main.tsx');
    const palette = main.indexOf("import './theme/palette.css'");
    const index = main.indexOf("import './index.css'");
    expect(palette).toBeGreaterThanOrEqual(0);
    expect(index).toBeGreaterThan(palette);
    const idxCss = read('index.css');
    expect(idxCss).not.toMatch(/@import\s+['"].*palette/);
  });

  it('maps legacy aliases to shadcn semantic tokens', () => {
    const p = read('theme/palette.css');
    const idx = read('index.css');
    expect(p).toMatch(/--palette-bg:\s*hsl\(var\(--background\)\)/);
    expect(p).toMatch(/--palette-brand:\s*hsl\(var\(--foreground\)\)/);
    expect(p).toMatch(/--wb-bg:\s*hsl\(var\(--background\)\)/);
    expect(p).toMatch(/--wb-panel:\s*hsl\(var\(--card\)\)/);
    expect(p).toMatch(/--apple-blue:\s*hsl\(var\(--foreground\)\)/);
    expect(p).toMatch(/html\.dark\s*\{/);
    expect(idx).toMatch(/--background:\s*0 0% 100%/);
    expect(idx).toMatch(/\.dark\s*\{[\s\S]*--background:\s*0 0% 3\.9%/);
  });

  it('workbench does not re-own color hex scales', () => {
    const wb = read('workbench.css');
    expect(wb).not.toMatch(/--wb-bg:\s*#f2f3f5/);
    expect(wb).not.toMatch(/--wb-panel:\s*#ffffff/);
  });

  it('export menu does not use Tailwind default blue/gray', () => {
    const src = read('components/common/ExportMenu.tsx');
    expect(src).not.toMatch(/bg-blue-50|text-blue-600|border-gray-200|text-gray-700/);
    expect(src).toMatch(/--wb-brand/);
  });
});
