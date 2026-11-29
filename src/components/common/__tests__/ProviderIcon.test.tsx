/**
 * @vitest-environment jsdom
 */
import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { ProviderIcon } from '@/components/common/ProviderIcon';
import { LLM_PROVIDER_PRESETS } from '@/constants/llmProviders';

describe('ProviderIcon', () => {
  it('renders a local brand asset for every non-custom preset', () => {
    for (const preset of LLM_PROVIDER_PRESETS) {
      if (preset.id === 'custom') continue;
      const { container, unmount } = render(<ProviderIcon providerId={preset.id} />);
      const image = container.querySelector('img');
      expect(image, preset.id).toBeTruthy();
      expect(image!.getAttribute('src'), preset.id).toMatch(/^\/icons\/providers\/.+\.svg$/);
      unmount();
    }
  });

  it('uses the dedicated Lobe Bilibili Index mark', () => {
    const { container } = render(<ProviderIcon providerId="index-translate" />);
    expect(container.querySelector('img')?.getAttribute('src')).toBe('/icons/providers/bilibiliindex.svg');
    expect(container.firstElementChild?.classList.contains('is-mono')).toBe(true);
  });

  it('uses the Lobe LLM API mark for custom OpenAI-compatible providers', () => {
    const { container } = render(<ProviderIcon providerId="custom" size={24} />);
    expect(container.querySelector('img')?.getAttribute('src')).toBe('/icons/providers/llmapi-color.svg');
    expect(container.querySelector('svg')).toBeNull();
    expect(container.firstElementChild?.getAttribute('aria-hidden')).toBe('true');
  });
});
