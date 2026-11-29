/**
 * 项目列表命令坞：只对当前选中任务发令。
 * 热词 / 语言不在这里，进编辑器任务条。
 */

import { useMemo, useCallback } from 'react';
import { RiPlayLine, RiStopLine, RiMicLine, RiLoaderLine } from '@remixicon/react';
import type { SubtitleFileMetadata } from '@/types';
import { useQueueStore } from '@/stores/queueStore';
import { dequeueTask } from '@/services/queueService';
import { startPrimaryForFile, startTranscribeTask } from '@/services/startTask';
import { exportFile } from '@/services/SubtitleExporter';
import { ExportButton } from '@/components/common/ExportButton';
import { canRetranscribe } from '@/utils/fileUtils';
import { formatTaskPhaseChipLabel } from '@/utils/badgeHelper';
import { resolveTaskPrimary } from '@/utils/taskPrimary';
import { useTaskDisplayModel } from '@/hooks/useTaskDisplayModel';
import type { ExportFormat } from '@/utils/fileExport';
import toast from 'react-hot-toast';
import { useErrorHandler } from '@/hooks/useErrorHandler';
import { Button } from '@/components/ui';

interface MobileTaskDockProps {
  file: SubtitleFileMetadata | null;
}

export function MobileTaskDock({ file }: MobileTaskDockProps) {
  if (!file) {
    return (
      <div className="m-dock is-idle" data-testid="mobile-task-dock">
        <p className="m-dock-idle">点选一个任务</p>
      </div>
    );
  }
  return <MobileTaskDockActive file={file} />;
}

function MobileTaskDockActive({ file }: { file: SubtitleFileMetadata }) {
  const taskQueue = useQueueStore((s) => s.taskQueue);
  const activeTaskId = useQueueStore((s) => s.activeTaskId);
  const { handleError } = useErrorHandler();

  const queuePosition = taskQueue.indexOf(file.id) + 1;
  const isActive = activeTaskId === file.id;
  const isQueued = queuePosition > 0 && !isActive;

  const { allPhasesDone, isBusy, translateCounts, badge } = useTaskDisplayModel(file, {
    isQueued,
    queuePosition,
    isActive,
  });

  const isAudioVideo = file.fileType === 'audio' || file.fileType === 'video';
  const canTranscribe = isAudioVideo && !isBusy && canRetranscribe(file) && !allPhasesDone;
  const isTranscribeFailed = file.phases.transcribing.status === 'failed';
  const transcribeLabel = isTranscribeFailed ? '重新转录' : '转录';

  const primary = useMemo(
    () => resolveTaskPrimary(file, { isQueued, isBusy }),
    [file, isQueued, isBusy]
  );

  const handlePrimary = useCallback(() => {
    if (primary.action === 'cancel') {
      dequeueTask(file.id);
      return;
    }
    startPrimaryForFile(file);
  }, [primary.action, file]);

  const handleTranscribe = useCallback(() => {
    startTranscribeTask(file.id);
  }, [file.id]);

  const handleExport = useCallback(
    async (format: ExportFormat) => {
      try {
        await exportFile(file.taskId, file.name, format);
        toast.success('导出成功');
      } catch (error) {
        handleError(error, { context: { operation: '导出', fileName: file.name } });
      }
    },
    [file.taskId, file.name, handleError]
  );

  const statusText = useMemo(() => {
    if (file.phases.transcribing.status === 'active') return '转录中…';
    if (isQueued) return badge.text;
    if ((file.entryCount ?? 0) > 0) {
      return formatTaskPhaseChipLabel('translating', {
        translated: translateCounts.translated,
        total: translateCounts.total,
      });
    }
    if (isBusy) return '处理中…';
    return '暂无字幕';
  }, [
    file.phases.transcribing.status,
    file.entryCount,
    translateCounts.translated,
    translateCounts.total,
    isBusy,
    isQueued,
    badge.text,
  ]);

  return (
    <div className="m-dock" data-testid="mobile-task-dock">
      <div className="m-dock-meta">
        <span className="m-dock-name">{file.name}</span>
        <span className="m-dock-status" data-testid="mobile-detail-status">
          {statusText}
        </span>
      </div>

      <div className={`m-detail-actions${isAudioVideo ? ' has-transcribe' : ''}`}>
        <div className="m-export-wrap">
          <ExportButton
            variant="icon"
            disabled={(file.entryCount ?? 0) === 0 || isBusy}
            hasTranslation={(file.translatedCount ?? 0) > 0}
            onSelect={(fmt) => void handleExport(fmt)}
          />
        </div>

        {isAudioVideo && (
          <Button
            type="button"
            variant="outline"
            className="m-btn secondary h-12 min-h-12 rounded-lg px-2 text-sm"
            disabled={!canTranscribe}
            onClick={handleTranscribe}
          >
            <RiMicLine size={16} className="size-4 shrink-0" />
            <span className="m-btn-label">{transcribeLabel}</span>
          </Button>
        )}

        <Button
          type="button"
          className={`m-btn primary h-12 min-h-12 rounded-lg px-2 text-sm ${isQueued ? 'muted opacity-85' : ''}`}
          disabled={!primary.enabled && !isQueued}
          onClick={handlePrimary}
          data-testid="mobile-dock-primary"
        >
          {isBusy && !isQueued ? (
            <RiLoaderLine size={16} className="m-spin size-4 shrink-0" />
          ) : isQueued ? (
            <RiStopLine size={14} className="size-3.5 shrink-0" />
          ) : (
            <RiPlayLine size={16} className="size-4 shrink-0" />
          )}
          <span className="m-btn-label">{primary.label}</span>
        </Button>
      </div>
    </div>
  );
}
