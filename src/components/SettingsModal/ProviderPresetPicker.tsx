/**
 * 服务商 = 配置：点选即切换到该套 LLM（各自独立 Key/URL/模型）
 */

import React from 'react';
import { RiCheckLine, RiExternalLinkLine } from '@remixicon/react';
import {
  LLM_PROVIDER_PRESETS,
  type LlmProviderId,
  getProviderById,
} from '@/constants/llmProviders';
import { ProviderIcon } from '@/components/common/ProviderIcon';
import { Label } from '@/components/ui';

interface ProviderPresetPickerProps {
  /** 当前选中的服务商 id */
  selectedId: LlmProviderId;
  /** 当前档案实际使用的模型名（可能被用户改过） */
  activeModel?: string;
  /** 已填 Key 的服务商（小圆点提示） */
  configuredIds?: Set<string>;
  onSelect: (id: LlmProviderId) => void;
}

export const ProviderPresetPicker: React.FC<ProviderPresetPickerProps> = ({
  selectedId,
  activeModel,
  configuredIds,
  onSelect,
}) => {
  const selected = getProviderById(selectedId);
  const modelLabel = (activeModel || selected.model || '').trim();

  return (
    <div className="space-y-2 md:col-span-2">
      <div className="flex items-center justify-between gap-2">
        <Label className="text-sm text-muted-foreground">服务商</Label>
        {selected.keyUrl && (
          <a
            href={selected.keyUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex shrink-0 items-center gap-1 text-xs text-foreground underline-offset-4 hover:underline"
          >
            获取 {selected.shortName} Key
            <RiExternalLinkLine size={12} />
          </a>
        )}
      </div>

      <div className="grid grid-cols-5 gap-1.5" role="listbox" aria-label="选择服务商">
        {LLM_PROVIDER_PRESETS.map((preset) => {
          const isSelected = selectedId === preset.id;
          const hasKey = configuredIds?.has(preset.id);
          return (
            <button
              key={preset.id}
              type="button"
              role="option"
              aria-selected={isSelected}
              onClick={() => onSelect(preset.id)}
              title={`${preset.name}${preset.hint ? ` · ${preset.hint}` : ''}${hasKey ? ' · 已配置' : ''}`}
              className={`
                relative flex flex-col items-center gap-1 p-2 rounded-xl border transition-all duration-150
                active:scale-[0.97]
                ${
                  isSelected
                    ? 'border-primary bg-accent shadow-sm ring-1 ring-ring/20'
                    : 'border-border bg-card hover:border-input'
                }
              `}
            >
              {preset.badge && (
                <span
                  className={`absolute -top-1.5 -right-1 z-10 rounded-full px-1 py-0.5 text-[9px] font-semibold leading-none shadow-sm ${
                    preset.badgeTone === 'recommend'
                      ? 'bg-primary text-primary-foreground'
                      : preset.badgeTone === 'free'
                        ? 'bg-secondary text-secondary-foreground'
                        : 'bg-muted-foreground text-background'
                  }`}
                >
                  {preset.badge}
                </span>
              )}
              <ProviderIcon providerId={preset.id} />
              <span
                className={`text-[10px] font-medium leading-tight text-center truncate w-full ${
                  isSelected ? 'text-foreground' : 'text-muted-foreground'
                }`}
              >
                {preset.shortName}
              </span>
              {isSelected ? (
                <span className="wb-provider-check" aria-hidden>
                  <RiCheckLine size={10} />
                </span>
              ) : hasKey ? (
                <span
                  className="absolute bottom-1 right-1 h-1.5 w-1.5 rounded-full bg-foreground"
                  aria-hidden
                />
              ) : null}
            </button>
          );
        })}
      </div>

      {(selected.hint || modelLabel) && (
        <p className="text-xs text-muted-foreground">
          {selected.name}
          {selected.hint ? ` · ${selected.hint}` : ''}
          {modelLabel ? ` · ${modelLabel}` : ''}
        </p>
      )}
    </div>
  );
};
