/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ApiTestForm } from '@/components/SettingsModal/ApiTestForm';
import { useTranslationConfigStore } from '@/stores/translationConfigStore';
import type { LlmProfile } from '@/types';

const profile: LlmProfile = {
  id: 'index-translate',
  name: 'Index',
  baseURL: 'https://index-translate.bilibili.com/v1',
  apiKey: 'free',
  model: '',
  presetId: 'index-translate',
  requiresKey: false,
};

describe('ApiTestForm model picker', () => {
  beforeEach(() => {
    document.body.style.pointerEvents = 'none';
    useTranslationConfigStore.setState({
      cachedModelLists: {
        'index-translate': [
          { id: 'Index-Translate-35B-A3B', kind: 'chat' },
          { id: 'Index-Translate-9B', kind: 'chat' },
          { id: 'Index-Translate-2B', kind: 'chat' },
        ],
      },
    });
  });

  it('keeps the portaled list clickable inside a modal and selects on mousedown', () => {
    const onUpdate = vi.fn();
    render(
      <ApiTestForm
        profiles={[profile]}
        activeProfile={profile}
        onSelectProvider={() => {}}
        onUpdateActiveProfile={onUpdate}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /接口地址与模型/ }));
    fireEvent.click(screen.getByRole('button', { name: '打开模型列表' }));

    const list = screen.getByRole('listbox', { name: '模型列表' });
    expect(list.style.pointerEvents).toBe('auto');

    fireEvent.mouseDown(screen.getByRole('option', { name: /Index-Translate-9B/ }));

    expect(onUpdate).toHaveBeenCalledWith({ model: 'Index-Translate-9B' });
    expect(screen.queryByRole('listbox', { name: '模型列表' })).toBeNull();
  });
});
