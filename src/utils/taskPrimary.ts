/**
 * 任务主按钮：音视频按断点续跑固定「转译」，已全部完成则禁用；SRT 固定「翻译」。
 */
import type { SubtitleFileMetadata } from '@/types';
import { needsTranscriptionWork, needsTranslationWork } from '@/utils/taskGuards';

export type TaskPrimaryAction = 'cancel' | 'full' | 'translate' | 'idle';

export interface TaskPrimary {
  action: TaskPrimaryAction;
  label: string;
  title: string;
  enabled: boolean;
}

export type TaskPrimaryFile = Pick<
  SubtitleFileMetadata,
  'fileType' | 'entryCount' | 'translatedCount' | 'phases'
>;

export function resolveTaskPrimary(
  file: TaskPrimaryFile,
  ui: { isQueued: boolean; isBusy: boolean }
): TaskPrimary {
  if (ui.isQueued) {
    return { action: 'cancel', label: '取消排队', title: '取消排队', enabled: true };
  }

  const isAudioVideo = file.fileType === 'audio' || file.fileType === 'video';
  if (isAudioVideo) {
    const allDone = !needsTranscriptionWork(file) && !needsTranslationWork(file);
    if (allDone) {
      return { action: 'idle', label: '已完成', title: '已完成', enabled: false };
    }
    return {
      action: 'full',
      label: '转译',
      title: '转译（识别与翻译断点续跑）',
      enabled: !ui.isBusy,
    };
  }

  const entryCount = file.entryCount ?? 0;
  const translatedCount = file.translatedCount ?? 0;
  const translateDone =
    !needsTranslationWork(file) ||
    (entryCount > 0 && translatedCount >= entryCount);

  if (translateDone) {
    return { action: 'idle', label: '已完成', title: '已完成', enabled: false };
  }

  const label = file.phases.translating.status === 'failed' ? '重试' : '翻译';
  return {
    action: 'translate',
    label,
    title: label,
    enabled: !ui.isBusy,
  };
}
