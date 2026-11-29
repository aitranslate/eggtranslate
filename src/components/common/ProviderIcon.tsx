import { RiSettings3Line } from '@remixicon/react';
import type { LlmProviderId } from '@/constants/llmProviders';

interface ProviderIconDefinition {
  src: string;
  /** currentColor/black marks need inversion on dark surfaces. */
  mono?: boolean;
}

const PROVIDER_ICONS: Partial<Record<LlmProviderId, ProviderIconDefinition>> = {
  custom: { src: '/icons/providers/llmapi-color.svg' },
  agnes: { src: '/icons/providers/agnesai.svg', mono: true },
  'index-translate': { src: '/icons/providers/bilibiliindex.svg', mono: true },
  deepseek: { src: '/icons/providers/deepseek-color.svg' },
  qwen: { src: '/icons/providers/qwen-color.svg' },
  doubao: { src: '/icons/providers/doubao-color.svg' },
  chatgpt: { src: '/icons/providers/openai.svg', mono: true },
  gemini: { src: '/icons/providers/gemini-color.svg' },
  openrouter: { src: '/icons/providers/openrouter-color.svg' },
  ollama: { src: '/icons/providers/ollama.svg', mono: true },
};

export interface ProviderIconProps {
  providerId: LlmProviderId;
  /** Icon width and height in pixels. */
  size?: number;
  className?: string;
}

export const ProviderIcon = ({
  providerId,
  size = 26,
  className,
}: ProviderIconProps) => {
  const icon = PROVIDER_ICONS[providerId];
  const wrapperClassName = [
    'wb-provider-icon-wrap',
    icon?.mono ? 'is-mono' : '',
    icon ? '' : 'wb-provider-icon-fallback',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <span
      className={wrapperClassName}
      style={{ width: size, height: size }}
      aria-hidden
    >
      {icon ? (
        <img
          src={icon.src}
          alt=""
          className="wb-provider-icon"
          style={{ width: size, height: size }}
          draggable={false}
        />
      ) : (
        <RiSettings3Line size={Math.max(12, Math.round(size * 0.55))} />
      )}
    </span>
  );
};
