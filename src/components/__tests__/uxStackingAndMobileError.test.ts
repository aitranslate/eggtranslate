/**
 * Structural proof for skeptic gaps:
 * 1) ConfirmDialog (.wb-alert-backdrop) stacks above settings drawer (2301)
 * 2) MobileTaskCard exposes errorMessage + copy control
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { getFailedPhaseError } from '@/utils/uxHelpers';

const root = join(__dirname, '../..');

function read(rel: string) {
  return readFileSync(join(root, rel), 'utf8');
}

describe('confirm dialog stacking above settings', () => {
  it('keeps alert dialog layers above the settings sheet', () => {
    const alert = read('components/ui/AlertDialog.tsx');
    const sheet = read('components/ui/Sheet.tsx');

    expect(alert).toContain('z-[2400]');
    expect(alert).toContain('z-[2401]');
    expect(sheet).toContain('z-[2300]');
    expect(sheet).toContain('z-[2301]');
  });

  it('SettingsModal mounts ConfirmDialog for dirty discard', () => {
    const src = read('components/SettingsModal.tsx');
    expect(src).toContain('shouldConfirmDiscardSettings');
    expect(src).toContain('ConfirmDialog');
    expect(src).toContain('showDiscardConfirm');
    expect(src).toContain('放弃未保存');
  });

  it('SettingsModal has an appearance section for theme and sound', () => {
    const src = read('components/SettingsModal.tsx');
    expect(src).toContain('AppearanceSettings');
    expect(src).toContain('settings-section-appearance');
    const appearance = read('components/SettingsModal/AppearanceSettings.tsx');
    expect(appearance).toContain('setTheme');
    expect(appearance).toContain('setSoundEnabled');
    expect(appearance).toContain('aria-label="主题"');
    expect(appearance).toContain('aria-label="音效"');
  });
});

describe('mobile failed task error + copy', () => {
  it('MobileTaskCard renders error banner and copy control', () => {
    const src = read('components/mobile/MobileTaskCard.tsx');
    expect(src).toContain('getFailedPhaseError');
    expect(src).toContain('task-error-banner');
    expect(src).toContain('task-error-copy');
    expect(src).toContain('copyToClipboard');
    expect(src).toContain('stopPropagation');
    expect(src).toMatch(/aria-label=["']复制错误信息["']|label=["']复制错误信息["']/);
    expect(src).toContain('TaskPhaseChips');
    expect(src).toContain('useTaskDisplayModel');
  });

  it('getFailedPhaseError is the shipped message source', () => {
    const phases = {
      workflow: 'translate' as const,
      converting: { status: 'upcoming' as const, progress: 0, tokens: 0 },
      transcribing: { status: 'upcoming' as const, progress: 0, tokens: 0 },
      translating: {
        status: 'failed' as const,
        progress: 0,
        tokens: 0,
        errorMessage: '401 Unauthorized',
      },
    };
    expect(getFailedPhaseError(phases)).toEqual({
      phase: 'translating',
      message: '401 Unauthorized',
    });
  });
});
