/**
 * 统一「开始任务」入口：
 * - 未配置 API 时 toast 提示并打开设置
 * - 不依赖新手引导 / SetupGuard
 */

import toast from 'react-hot-toast';
import { useFilesStore } from '@/stores/filesStore';
import { useTranslationConfigStore } from '@/stores/translationConfigStore';
import { useTranscriptionStore } from '@/stores/transcriptionStore';
import { useWorkspaceStore } from '@/stores/workspaceStore';
import { enqueueTask, enqueueAllUncompleted } from '@/services/queueService';
import {
  needsTranscriptionWork,
  needsTranslationWork,
  shouldGuardTranscriptionStart,
  shouldGuardTranslationStart,
} from '@/utils/taskGuards';
import { resolveTaskPrimary } from '@/utils/taskPrimary';
import type { SubtitleFileMetadata } from '@/types';

function openTranslationSetup(): false {
  toast.error('请先配置翻译 API');
  useWorkspaceStore.getState().openSettings('translation');
  return false;
}

function openTranscriptionSetup(): false {
  toast.error('请先配置转录 API（AssemblyAI）');
  useWorkspaceStore.getState().openSettings('transcription');
  return false;
}

export function startTranslateTask(fileId: string): boolean {
  const file = useFilesStore.getState().getFile(fileId);
  if (file && !needsTranslationWork(file)) return false;
  const isConfigured = useTranslationConfigStore.getState().isConfigured;
  if (shouldGuardTranslationStart(isConfigured, 'translate')) {
    return openTranslationSetup();
  }
  useFilesStore.getState().setWorkflow(fileId, 'translate');
  enqueueTask(fileId);
  return true;
}

export function startFullTask(fileId: string): boolean {
  const file = useFilesStore.getState().getFile(fileId);
  const needsTranscription = !file || needsTranscriptionWork(file);
  const needsTranslation = !file || needsTranslationWork(file);
  if (file && !needsTranscription && !needsTranslation) return false;

  if (needsTranscription && shouldGuardTranscriptionStart(useTranscriptionStore.getState().apiKeys, 'full')) {
    return openTranscriptionSetup();
  }
  if (needsTranslation && shouldGuardTranslationStart(useTranslationConfigStore.getState().isConfigured, 'full')) {
    return openTranslationSetup();
  }

  useFilesStore.getState().setWorkflow(fileId, 'full');
  enqueueTask(fileId);
  return true;
}

export function startTranscribeTask(fileId: string): boolean {
  const apiKeys = useTranscriptionStore.getState().apiKeys;
  if (shouldGuardTranscriptionStart(apiKeys, 'transcribe')) {
    return openTranscriptionSetup();
  }
  useFilesStore.getState().setWorkflow(fileId, 'transcribe');
  enqueueTask(fileId);
  return true;
}

/**
 * 全部开始：缺配置则 toast + 打开设置
 */
export function startAllUncompleted(): boolean {
  const files = useFilesStore.getState().getAllFiles();
  const isTranslationConfigured = useTranslationConfigStore.getState().isConfigured;
  const apiKeys = useTranscriptionStore.getState().apiKeys;

  const needsTranscription = files.some((f) => needsTranscriptionWork(f));

  if (needsTranscription && shouldGuardTranscriptionStart(apiKeys, 'transcribe')) {
    return openTranscriptionSetup();
  }

  const needsTranslation = files.some((f) => {
    if (!needsTranslationWork(f)) return false;
    const isAv = f.fileType === 'audio' || f.fileType === 'video';
    if (isAv && needsTranscriptionWork(f)) {
      return true;
    }
    return f.fileType === 'srt' || !f.fileType || f.phases.transcribing.status === 'completed';
  });

  if (needsTranslation && shouldGuardTranslationStart(isTranslationConfigured, 'batch')) {
    return openTranslationSetup();
  }

  enqueueAllUncompleted();
  return true;
}

/** 主按钮：媒体走固定转译入口，SRT 走翻译入口。 */
export function startPrimaryForFile(file: SubtitleFileMetadata): boolean {
  const { action } = resolveTaskPrimary(file, { isQueued: false, isBusy: false });
  if (action === 'full') return startFullTask(file.id);
  if (action === 'translate') return startTranslateTask(file.id);
  return false;
}
