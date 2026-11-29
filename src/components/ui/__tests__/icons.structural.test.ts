import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const root = join(__dirname, '../../../..');

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? walk(path) : [path];
  });
}

describe('icon system contracts', () => {
  it('uses Remix Icon throughout the source and removes Lucide', () => {
    const sourceFiles = walk(join(root, 'src')).filter((path) => /\.(ts|tsx)$/.test(path) && !path.includes('__tests__'));
    const source = sourceFiles.map((path) => readFileSync(path, 'utf8')).join('\n');
    const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));

    expect(source).not.toContain('lucide-react');
    expect(source).toContain('@remixicon/react');
    expect(pkg.dependencies).toHaveProperty('@remixicon/react');
    expect(pkg.dependencies).not.toHaveProperty('lucide-react');
  });

  it('keeps provider brand assets local', () => {
    const source = readFileSync(join(root, 'src/components/common/ProviderIcon.tsx'), 'utf8');
    expect(source).toContain('/icons/providers/');
    expect(source).not.toMatch(/https?:\/\//);
  });
});
