/**
 * 翻译配置 + 会话 UI 状态 Store
 *
 * 职责边界：
 * - 持久化：多服务商 LLM 档案、语言与批次参数、模型列表缓存
 * - 会话态：是否翻译中、AbortController
 *
 * 不包含 LLM 调用 / 批译逻辑 —— 见 services/llmTranslationService.ts
 * 不包含多文件队列编排 —— 见 services/translationService.ts + queueService.ts
 */

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { TranslationConfig } from '@/types';
import type { LlmModelInfo } from '@/utils/listLlmModels';
import {
  createDefaultProfiles,
  ensureProfiles,
  isTranslationLlmConfigured,
  DEFAULT_PROVIDER_ID,
} from '@/utils/llmProfiles';

interface TranslationConfigStore {
  config: TranslationConfig;
  isConfigured: boolean;
  isTranslating: boolean;
  currentTaskId: string;
  /** 单调会话号。结束会话时必须带上自己的号，避免旧 finally 误杀下一次翻译。 */
  sessionId: number;
  abortController: AbortController | null;
  /** 按 profile id 缓存的模型列表，避免每次打开设置都重新获取 */
  cachedModelLists: Record<string, LlmModelInfo[]>;

  updateConfig: (updates: Partial<TranslationConfig>) => Promise<void>;
  cacheModelList: (profileId: string, models: LlmModelInfo[]) => void;
  /** 开始一次翻译会话：创建 AbortController 并标记 isTranslating */
  startTranslation: (taskId?: string) => Promise<AbortController>;
  /**
   * 结束会话。传入 sessionId 时只结束这一代；
   * 不传则结束当前这一代（删除文件 / 清空时用）。
   */
  stopTranslation: (sessionId?: number) => void;
}

const defaultProfiles = createDefaultProfiles();

const DEFAULT_CONFIG: TranslationConfig = {
  profiles: defaultProfiles,
  activeProfileId: DEFAULT_PROVIDER_ID,
  sourceLanguage: 'English',
  targetLanguage: '简体中文',
  // 默认服务商是公共网关（约 10s 超时），批次 20 会 504；10 稳定在 3~4s。
  // 换成本地 Ollama 或云端接口后可以在设置里调大。
  batchSize: 10,
  threadCount: 4,
  contextBefore: 5,
  contextAfter: 3,
};

function withConfigured(config: TranslationConfig) {
  const normalized = ensureProfiles(config);
  return {
    config: normalized,
    isConfigured: isTranslationLlmConfigured(normalized),
  };
}

export const useTranslationConfigStore = create<TranslationConfigStore>()(
  persist(
    (set, get) => ({
      config: DEFAULT_CONFIG,
      isConfigured: false,
      isTranslating: false,
      currentTaskId: '',
      sessionId: 0,
      abortController: null,
      cachedModelLists: {},

      updateConfig: async (updates) => {
        const newConfig = { ...get().config, ...updates };
        set(withConfigured(newConfig));
      },

      cacheModelList: (profileId, models) => {
        set({
          cachedModelLists: {
            ...get().cachedModelLists,
            [profileId]: models,
          },
        });
      },

      startTranslation: async (taskId?: string) => {
        const prev = get().abortController;
        const sessionId = get().sessionId + 1;
        const controller = new AbortController();
        // 先装上新控制器，再 abort 旧的。旧任务的 finally 带着旧 sessionId，
        // 不会把刚装上的这一代清掉。
        set({
          abortController: controller,
          isTranslating: true,
          currentTaskId: taskId || '',
          sessionId,
        });
        if (prev) prev.abort();
        return controller;
      },

      stopTranslation: (sessionId?: number) => {
        const current = get();
        if (sessionId !== undefined && sessionId !== current.sessionId) return;
        if (current.abortController) current.abortController.abort();
        set({
          isTranslating: false,
          currentTaskId: '',
          abortController: null,
        });
      },
    }),
    {
      name: 'translation-config-v2',
      skipHydration: true,
      partialize: (state) => ({
        config: state.config,
        isConfigured: state.isConfigured,
        cachedModelLists: state.cachedModelLists,
      }),
      onRehydrateStorage: () => (state) => {
        if (!state?.config) return;
        const normalized = ensureProfiles(state.config);
        // 历史语言 code → LANGUAGE_OPTIONS.value
        const src = (normalized.sourceLanguage || '').trim().toLowerCase();
        if (src === 'en' || src === 'eng' || src === 'english') {
          normalized.sourceLanguage = 'English';
        }
        const tgt = (normalized.targetLanguage || '').trim();
        if (tgt === 'zh' || tgt === 'zh-cn' || tgt === 'zh-hans') {
          normalized.targetLanguage = '简体中文';
        }
        state.config = normalized;
        state.isConfigured = isTranslationLlmConfigured(normalized);
      },
    }
  )
);

export const useTranslationConfig = () => useTranslationConfigStore((state) => state.config);

export const useIsTranslationConfigured = () =>
  useTranslationConfigStore((state) => state.isConfigured);

export const useIsTranslating = () => useTranslationConfigStore((state) => state.isTranslating);

/** DEV：e2e 读配置 */
if (import.meta.env.DEV && typeof window !== 'undefined') {
  (
    window as unknown as {
      __eggTranslationConfigStore?: typeof useTranslationConfigStore;
    }
  ).__eggTranslationConfigStore = useTranslationConfigStore;
}
