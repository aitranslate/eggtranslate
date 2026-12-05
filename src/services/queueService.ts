/**
 * 队列 Service
 * 管理任务队列和 processNext 调度逻辑（直接接线全局 store / 兄弟 service）。
 */

import { useFilesStore } from '@/stores/filesStore';
import { useQueueStore } from '@/stores/queueStore';
import { useHistoryStore } from '@/stores/historyStore';
import { startTranscription } from './transcriptionService';
import { startTranslation } from './translationService';
import { saveTranslationHistory } from './TranslationOrchestrator';
import type { SubtitleFileMetadata } from '@/types';
import { logger } from '@/utils/logger';
import { playAppSound } from '@/utils/appSound';
import { needsTranscriptionWork, needsTranslationWork } from '@/utils/taskGuards';

function isTaskCompleted(file: SubtitleFileMetadata): boolean {
  if (file.phases.workflow === 'transcribe') {
    return file.phases.transcribing.status === 'completed' && !needsTranscriptionWork(file);
  }
  const isSrt = file.fileType === 'srt' || !file.fileType;
  return (
    !needsTranslationWork(file) &&
    (isSrt || !needsTranscriptionWork(file))
  );
}

/**
 * 根据 runTask 结束后的 phase 状态播放结果音（完成 / 失败各一种）。
 * 配置缺失等「未真正开跑」的情况不发声。
 */
function notifyTaskOutcome(fileId: string): void {
  const file = useFilesStore.getState().getFile(fileId);
  if (!file) return;

  const { workflow, transcribing, translating } = file.phases;

  if (transcribing.status === 'failed' || translating.status === 'failed') {
    playAppSound('error');
    return;
  }

  if (workflow === 'transcribe') {
    if (transcribing.status === 'completed') playAppSound('success');
    return;
  }

  // translate / full：以翻译完成作为任务终点
  if (translating.status === 'completed') {
    playAppSound('success');
  }
}

/** 单飞行泵。同一时刻只有一条 processNext 链，取消不会再开第二条。 */
let pumpRunning = false;
let pumpScheduled = false;
let pumpEpoch = 0;
let activeAbort: AbortController | null = null;

/** 测试隔离：掐掉上一条还挂着的泵，避免它写进下一个用例。 */
export function resetQueueSchedulerForTests(): void {
  pumpEpoch += 1;
  activeAbort?.abort();
  activeAbort = null;
  pumpRunning = false;
  pumpScheduled = false;
}

/** 清空 / 删除时中止当前这一代，不另起一条泵。 */
export function abortActiveQueueRun(): void {
  activeAbort?.abort();
}

function schedulePump(): void {
  if (pumpRunning || pumpScheduled) return;
  const { taskQueue, activeTaskId } = useQueueStore.getState();
  if (activeTaskId !== null || taskQueue.length === 0) return;
  pumpScheduled = true;
  const epoch = pumpEpoch;
  queueMicrotask(() => {
    if (epoch !== pumpEpoch) return;
    pumpScheduled = false;
    pump()
      .catch((err) => logger.error('processNext failed:', err))
      .finally(() => {
        // 与「清旗标」同一动作里回头看队列，避免丢失唤醒。
        if (epoch !== pumpEpoch) return;
        const state = useQueueStore.getState();
        if (!pumpRunning && state.activeTaskId === null && state.taskQueue.length > 0) {
          schedulePump();
        }
      });
  });
}

export function enqueueTask(fileId: string): void {
  const queue = useQueueStore.getState().taskQueue;
  if (queue.includes(fileId) || useQueueStore.getState().activeTaskId === fileId) return;
  const file = useFilesStore.getState().getFile(fileId);
  if (!file) return;
  if (isTaskCompleted(file)) return;

  useQueueStore.getState().setTaskQueue([...queue, fileId]);
  // 开始 / 全部开始：真正入队时轻确认（批量入队由 confirm 去抖压成一声）
  playAppSound('confirm');
  schedulePump();
}

export function dequeueTask(fileId: string): void {
  const queue = useQueueStore.getState().taskQueue;
  if (queue.includes(fileId)) {
    useQueueStore.getState().setTaskQueue(queue.filter((id) => id !== fileId));
  }

  // 正在跑的任务只中止这一代。泵自己返回后再领下一个，不能并行再开一条。
  if (useQueueStore.getState().activeTaskId === fileId) {
    activeAbort?.abort();
  }
}

export function enqueueAllUncompleted(): void {
  const files = useFilesStore.getState().getAllFiles();
  for (const file of files) {
    if (isTaskCompleted(file)) continue;

    const isAudioVideo = file.fileType === 'audio' || file.fileType === 'video';
    const needsTranscription = isAudioVideo && needsTranscriptionWork(file);

    // 音视频未转录 → 转录+翻译全流程；已转录 / SRT → 仅翻译
    useFilesStore.getState().setWorkflow(file.id, needsTranscription ? 'full' : 'translate');

    enqueueTask(file.id);
  }
}

export async function processNext(): Promise<void> {
  await pump();
}

async function pump(): Promise<void> {
  if (pumpRunning) return;
  pumpRunning = true;
  const epoch = pumpEpoch;
  try {
    while (epoch === pumpEpoch) {
      const fileId = takeNext();
      if (!fileId) return;
      const abort = new AbortController();
      activeAbort = abort;
      try {
        await runOne(fileId, abort.signal, epoch);
        if (epoch === pumpEpoch && !abort.signal.aborted) notifyTaskOutcome(fileId);
      } catch (error) {
        logger.error('processNext task failed:', error);
        if (epoch === pumpEpoch && !abort.signal.aborted) playAppSound('error');
      } finally {
        if (activeAbort === abort) activeAbort = null;
        if (epoch === pumpEpoch && useQueueStore.getState().activeTaskId === fileId) {
          useQueueStore.getState().setActiveTaskId(null);
        }
      }
    }
  } finally {
    if (epoch === pumpEpoch) pumpRunning = false;
  }
}

function takeNext(): string | null {
  const queue = useQueueStore.getState().taskQueue;
  if (queue.length === 0) {
    useQueueStore.getState().setActiveTaskId(null);
    return null;
  }
  const fileId = queue[0];
  useQueueStore.getState().setTaskQueue(queue.slice(1));
  useQueueStore.getState().setActiveTaskId(fileId);
  return fileId;
}

async function runOne(fileId: string, signal: AbortSignal, epoch: number): Promise<void> {
  if (epoch !== pumpEpoch || signal.aborted) return;
  const file = useFilesStore.getState().getFile(fileId);
  if (!file) return;

  if (needsTranscriptionWork(file)) {
    await startTranscription(fileId, signal);
    if (epoch !== pumpEpoch || signal.aborted) return;
    const afterTranscribe = useFilesStore.getState().getFile(fileId);
    if (!afterTranscribe || afterTranscribe.phases.transcribing.status !== 'completed') {
      return;
    }
    // 仅转录：转录完成即结束，不继续翻译
    if (afterTranscribe.phases.workflow === 'transcribe') return;
  } else if (file.phases.workflow === 'transcribe') {
    return;
  }

  if (epoch !== pumpEpoch || signal.aborted) return;
  const current = useFilesStore.getState().getFile(fileId);
  if (!current) return;
  if (current.fileType === 'srt' && current.phases.workflow !== 'translate') {
    useFilesStore.getState().setWorkflow(fileId, 'translate');
  }

  const result = await startTranslation(fileId, undefined, signal);
  if (!result || epoch !== pumpEpoch || signal.aborted) return;
  const saved = useFilesStore.getState().getFile(fileId);
  if (!saved) return;
  await saveTranslationHistory(
    saved.taskId,
    saved.name,
    result.tokens,
    (entry) => useHistoryStore.getState().addHistory(entry)
  );
}
