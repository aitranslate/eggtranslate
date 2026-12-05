/**
 * 翻译 Service
 * 编排单文件翻译流程：会话态 → Orchestrator → phase / 历史
 *
 * - 默认通过 store getState 接线（App 运行时）
 * - 可通过 deps 注入依赖（单测 / 将来非 React 宿主）
 *
 * 注：断句（DP 断句）统一在转录阶段完成：音视频走 segmentWords，
 * 直接上传 SRT 不再二次断句。本服务只负责翻译。
 */

import { useFilesStore, flushFilesStorePersist } from '@/stores/filesStore';
import { useTranslationConfigStore } from '@/stores/translationConfigStore';
import { useTermsStore } from '@/stores/termsStore';
import { useStreamingOverlayStore } from '@/stores/streamingOverlayStore';
import { executeTranslation } from './TranslationOrchestrator';
import { translateBatch as llmTranslateBatch } from './llmTranslationService';
import { isAbortError, toAppError } from '@/utils/errors';
import { logger } from '@/utils/logger';
import {
  getRelevantTerms as getRelevantTermsUtil,
  formatTermsForPrompt as formatTermsForPromptUtil
} from '@/utils/termsHelpers';
import type {
  SubtitleEntry,
  Term,
  FilePhases,
  SubtitleFileMetadata,
  TranslationConfig,
  TranslationStatus,
} from '@/types';
import { withTaskLanguages } from '@/utils/taskLanguages';
import { getEffectiveTranslationConfig } from '@/utils/llmProfiles';
import { needsTranslationWork } from '@/utils/taskGuards';
import { maybeSimplifyChinese } from '@/utils/chineseScript';
import toast from 'react-hot-toast';

/** 可注入依赖：单测时 mock，默认走全局 store */
type TranslationServiceDeps = {
  getFile: (fileId: string) => SubtitleFileMetadata | undefined;
  getTaskEntries: (taskId: string) => SubtitleEntry[];
  getConfig: () => TranslationConfig;
  isConfigured: () => boolean;
  beginSession: (taskId: string) => Promise<AbortController>;
  currentSessionId: () => number;
  endSession: (sessionId?: number) => void;
  updatePhase: (
    fileId: string,
    phase: 'translating',
    update: Partial<FilePhases['translating']> & { tokensDelta?: number }
  ) => void;
  batchUpdateEntries: (
    fileId: string,
    updates: Array<{
      id: number;
      text: string;
      translatedText: string;
      status?: TranslationStatus;
    }>
  ) => void;
  applyStreamingPartials: (fileId: string, updates: Array<{ id: number; text: string }>) => void;
  clearStreamingIds: (fileId: string, ids: number[]) => void;
  clearStreamingFile: (fileId: string) => void;
  getTokensUsed: (fileId: string) => number;
  getAllTerms: () => Term[];
  flushPersist: () => Promise<void>;
  translateBatch: typeof llmTranslateBatch;
  notifySuccess: (message: string) => void;
  notifyError: (message: string) => void;
};

function createDefaultDeps(): TranslationServiceDeps {
  return {
    getFile: (fileId) => useFilesStore.getState().getFile(fileId),
    getTaskEntries: (taskId) => {
      const task = useFilesStore.getState().tasks.find((t) => t.taskId === taskId);
      return task?.subtitle_entries || [];
    },
    getConfig: () => useTranslationConfigStore.getState().config,
    isConfigured: () => useTranslationConfigStore.getState().isConfigured,
    beginSession: (taskId) => useTranslationConfigStore.getState().startTranslation(taskId),
    currentSessionId: () => useTranslationConfigStore.getState().sessionId,
    endSession: (sessionId) => useTranslationConfigStore.getState().stopTranslation(sessionId),
    updatePhase: (fileId, phase, update) =>
      useFilesStore.getState().updatePhase(fileId, phase, update),
    batchUpdateEntries: (fileId, updates) =>
      useFilesStore.getState().batchUpdateEntries(fileId, updates),
    applyStreamingPartials: (fileId, updates) => {
      // 流式预览与定稿同一规则：目标简体中文时繁→简
      const file = useFilesStore.getState().getFile(fileId);
      const target =
        (file?.targetLanguage && file.targetLanguage.trim()) ||
        useTranslationConfigStore.getState().config.targetLanguage;
      useStreamingOverlayStore.getState().applyPartials(
        fileId,
        updates.map((u) => ({
          id: u.id,
          text: maybeSimplifyChinese(u.text, target),
        }))
      );
    },
    clearStreamingIds: (fileId, ids) =>
      useStreamingOverlayStore.getState().clearIds(fileId, ids),
    clearStreamingFile: (fileId) => useStreamingOverlayStore.getState().clearFile(fileId),
    getTokensUsed: (fileId) => useFilesStore.getState().getFile(fileId)?.tokensUsed || 0,
    getAllTerms: () => useTermsStore.getState().terms,
    flushPersist: () => flushFilesStorePersist(),
    translateBatch: llmTranslateBatch,
    notifySuccess: (message) => toast.success(message),
    notifyError: (message) => toast.error(message),
  };
}

export async function startTranslation(
  fileId: string,
  depsOverride?: Partial<TranslationServiceDeps>,
  signal?: AbortSignal
): Promise<{ tokens: number; entries: SubtitleEntry[]; phases: FilePhases } | null> {
  const deps = { ...createDefaultDeps(), ...depsOverride };
  if (signal?.aborted) return null;

  const file = deps.getFile(fileId);
  if (!file) return null;

  // 阶段完成但译文条数不足时仍允许续译
  if (!needsTranslationWork(file)) {
    logger.info('翻译已完成，跳过');
    return null;
  }

  // 任务级源/目标语言优先；旧任务无字段时回退全局设置
  const config = withTaskLanguages(deps.getConfig(), file);
  // 锁定服务商（Index 免费网关）以实测最优参数执行
  const effectiveConfig = getEffectiveTranslationConfig(config);
  if (!deps.isConfigured()) {
    deps.notifyError('请先配置翻译 API');
    return null;
  }

  let controller: AbortController | null = null;
  let sessionId: number | null = null;

  const onQueueAbort = () => {
    controller?.abort();
  };
  const ownsSession = () => sessionId !== null && deps.currentSessionId() === sessionId;
  const settleIfAbandoned = () => {
    if (!ownsSession()) return;
    if (deps.getFile(fileId)?.phases.translating.status === 'active') {
      // 取消不是失败：离开 active，否则界面和离开守卫会一直认为还在翻译。
      deps.updatePhase(fileId, 'translating', { status: 'upcoming' });
    }
  };

  try {
    // 懒加载条目（主表 rehydrate 不含 subtitle_entries）
    const { ensureTaskEntriesLoaded } = await import('@/stores/filesStore');
    await ensureTaskEntriesLoaded(file.taskId);
    if (signal?.aborted) return null;

    controller = await deps.beginSession(file.taskId);
    sessionId = deps.currentSessionId();
    if (signal) {
      if (signal.aborted) controller.abort();
      else signal.addEventListener('abort', onQueueAbort);
    }

    const entries = deps.getTaskEntries(file.taskId);
    if (entries.length === 0) {
      logger.info('没有可翻译的字幕，跳过');
      return null;
    }

    // 恢复翻译进度（断点续跑时保持已有进度）
    const restoredProgress = file.phases.translating.progress > 0 ? file.phases.translating.progress : 0;
    const restoredTokens = file.phases.translating.tokens || 0;

    // 阶段未完成或已完成但条目不齐时，进入 active 并保留进度/tokens
    const currentFile = deps.getFile(fileId) ?? file;
    if (needsTranslationWork(currentFile) && ownsSession()) {
      deps.updatePhase(fileId, 'translating', {
        status: 'active',
        progress: restoredProgress,
        tokens: restoredTokens,
      });
    }

    await executeTranslation(
      {
        entries,
        filename: file.name,
        config: {
          batchSize: effectiveConfig.batchSize,
          contextBefore: effectiveConfig.contextBefore,
          contextAfter: effectiveConfig.contextAfter,
          threadCount: effectiveConfig.threadCount,
        },
        controller,
        taskId: file.taskId,
      },
      {
        targetLanguage: effectiveConfig.targetLanguage,
        translateBatch: (
          texts,
          signal,
          contextBefore,
          contextAfter,
          terms,
          onPartial,
          onAttemptStart,
          onCommitted,
          lineBudgets
        ) =>
          deps.translateBatch(effectiveConfig, texts, {
            signal,
            contextBefore,
            contextAfter,
            terms,
            onPartial,
            onAttemptStart,
            onCommitted,
            lineBudgets,
          }),
        batchUpdateEntries: (updates) => {
          if (!ownsSession()) return;
          deps.batchUpdateEntries(fileId, updates);
        },
        persistCheckpoint: () => deps.flushPersist(),
        // 流式只打内存 overlay，不碰 filesStore / persist
        applyStreamingPartials: (updates) => {
          if (!ownsSession()) return;
          deps.applyStreamingPartials(fileId, updates);
        },
        clearStreamingIds: (ids) => {
          if (!ownsSession()) return;
          deps.clearStreamingIds(fileId, ids);
        },
        getCurrentEntries: () => deps.getTaskEntries(file.taskId),
        updateProgress: async (
          current: number,
          total: number,
          _phase: 'direct' | 'completed',
          _status: string,
          _taskId: string,
          newTokens?: number
        ) => {
          if (!ownsSession()) return;
          // 只写任务 phases（chip / 续跑用）。不再写全局 UI progress。
          const progress = total > 0 ? Math.round((current / total) * 100) : 0;
          if (newTokens !== undefined && newTokens > 0) {
            deps.updatePhase(fileId, 'translating', {
              progress,
              entryCount: current,
              totalEntries: total,
              tokensDelta: newTokens,
            });
          } else {
            deps.updatePhase(fileId, 'translating', {
              progress,
              entryCount: current,
              totalEntries: total,
            });
          }
        },
        getRelevantTerms: (batchText: string, before: string, after: string): Term[] => {
          return getRelevantTermsUtil(deps.getAllTerms(), batchText, before, after);
        },
        formatTermsForPrompt: (terms: Term[]): string => formatTermsForPromptUtil(terms),
      }
    );

    if (!ownsSession()) return null;
    if (controller.signal.aborted) {
      logger.info('翻译已中止');
      deps.clearStreamingFile(fileId);
      settleIfAbandoned();
      return null;
    }

    deps.clearStreamingFile(fileId);
    const lastEntries = deps.getTaskEntries(file.taskId);
    const done = lastEntries.filter((e) => e.translationStatus === 'completed').length;
    const total = lastEntries.length;
    const finalTokens = deps.getTokensUsed(fileId);
    if (!deps.getFile(fileId)) return null;

    if (total > 0 && done < total) {
      const progress = Math.round((done / total) * 100);
      deps.updatePhase(fileId, 'translating', {
        status: 'failed',
        progress,
        tokens: finalTokens,
        errorMessage: `部分翻译：${done}/${total} 条已完成，可继续`,
      });
      await deps.flushPersist();
      deps.notifySuccess(`${file.name} 部分翻译（${done}/${total}）`);
      logger.info(`部分翻译 ${done}/${total}，总消耗 ${finalTokens} tokens`);
      const finalPhases = deps.getFile(fileId)?.phases;
      return { tokens: finalTokens, entries: lastEntries, phases: finalPhases! };
    }

    deps.updatePhase(fileId, 'translating', {
      status: 'completed',
      progress: 100,
      tokens: finalTokens,
    });
    await deps.flushPersist();

    const finalPhases = deps.getFile(fileId)?.phases;
    deps.notifySuccess(`${file.name} 翻译完成`);
    logger.info(`任务完成，总消耗 ${finalTokens} tokens`);
    return { tokens: finalTokens, entries: lastEntries, phases: finalPhases! };
  } catch (error) {
    if (ownsSession()) deps.clearStreamingFile(fileId);

    // 取消：不标 failed、不 toast。阶段必须离开 active，否则会一直显示「处理中」。
    if (isAbortError(error) || controller?.signal.aborted) {
      logger.info('翻译已取消');
      settleIfAbandoned();
      return null;
    }

    if (!ownsSession()) return null;

    const appError = toAppError(error, '翻译失败');
    logger.error(appError.message, appError);
    deps.notifyError(`翻译失败: ${appError.message}`);

    const phases = deps.getFile(fileId)?.phases;
    if (phases?.translating.status === 'active' && ownsSession()) {
      deps.updatePhase(fileId, 'translating', {
        status: 'failed',
        errorMessage: error instanceof Error ? error.message : String(error),
      });
      await deps.flushPersist();
    }
  } finally {
    if (signal) signal.removeEventListener('abort', onQueueAbort);
    if (sessionId !== null) deps.endSession(sessionId);
  }
  return null;
}
