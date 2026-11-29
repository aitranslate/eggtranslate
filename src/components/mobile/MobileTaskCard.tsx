/**
 * 移动端项目行：点主体选中，点箭头进编辑器。命令在列表底坞。
 */

import { memo, useCallback, useMemo } from 'react';
import toast from 'react-hot-toast';
import { RiArrowRightSLine, RiFileCopyLine, RiFileTextLine, RiMusicLine, RiVideoLine } from '@remixicon/react';
import type { SubtitleFileMetadata } from '@/types';
import { getFailedPhaseError, shouldShowTaskErrorDetail } from '@/utils/uxHelpers';
import { copyToClipboard } from '@/utils/appToast';
import { formatFileSize, formatDuration } from '@/components/SubtitleFileList/utils/fileHelpers';
import { TaskPhaseChips } from '@/components/common/TaskPhaseChips';
import { useTaskDisplayModel } from '@/hooks/useTaskDisplayModel';
import { Badge, IconButton, Progress } from '@/components/ui';

interface MobileTaskCardProps {
  file: SubtitleFileMetadata;
  selected: boolean;
  isQueued: boolean;
  queuePosition: number;
  isActive: boolean;
  onSelect: (file: SubtitleFileMetadata) => void;
  onOpen: (file: SubtitleFileMetadata) => void;
}

function TypeIcon({ type }: { type?: SubtitleFileMetadata['fileType'] }) {
  if (type === 'audio') return <RiMusicLine size={16} className="h-4 w-4" />;
  if (type === 'video') return <RiVideoLine size={16} className="h-4 w-4" />;
  return <RiFileTextLine size={16} className="h-4 w-4" />;
}

export const MobileTaskCard = memo(function MobileTaskCard({
  file,
  selected,
  isQueued,
  queuePosition,
  isActive,
  onSelect,
  onOpen,
}: MobileTaskCardProps) {
  const { displayPhases, translateCounts, badge, isBusy, pct } = useTaskDisplayModel(
    file,
    { isQueued, queuePosition, isActive }
  );

  const isFailed = badge.color === 'red';
  const failedInfo = useMemo(() => getFailedPhaseError(file.phases), [file.phases]);
  const isDone = badge.color === 'green';
  const isRunning = badge.color === 'blue' || isActive;
  const isWaiting = badge.color === 'yellow' || isQueued;

  const tone = isFailed
    ? 'fail'
    : isRunning
      ? 'run'
      : isDone
        ? 'done'
        : isWaiting
          ? 'wait'
          : 'idle';

  const meta = useMemo(() => {
    const parts: string[] = [];
    if (file.fileType === 'srt') {
      parts.push(`${file.entryCount ?? 0} 条`);
    } else {
      parts.push(formatFileSize(file.fileSize ?? 0));
      if (file.duration != null && file.duration > 0) {
        parts.push(formatDuration(file.duration));
      }
      if ((file.entryCount ?? 0) > 0) parts.push(`${file.entryCount} 条`);
    }
    return parts.join(' · ');
  }, [file]);

  const handleCopyError = useCallback(
    async (e: React.MouseEvent) => {
      e.stopPropagation();
      e.preventDefault();
      if (!failedInfo?.message) return;
      const ok = await copyToClipboard(failedInfo.message);
      if (ok) toast.success('已复制错误信息', { duration: 1200 });
    },
    [failedInfo]
  );

  const handleOpen = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      onOpen(file);
    },
    [onOpen, file]
  );

  const showRail = !isFailed && (isRunning || isQueued || (pct > 0 && pct < 100));
  const showBadgeText = isQueued || isFailed || (isBusy && badge.text !== '处理中');

  return (
    <div
      className={`m-task tone-${tone}${selected ? ' is-selected' : ''}`}
      data-testid="mobile-task-card"
      data-selected={selected ? 'true' : 'false'}
      onClick={() => onSelect(file)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(file);
        }
      }}
      tabIndex={0}
    >
      <div className={`m-task-ico type-${file.fileType || 'srt'}`} aria-hidden>
        <TypeIcon type={file.fileType} />
      </div>
      <div className="m-task-body">
        <div className="m-task-title">{file.name}</div>
        <div className="m-task-sub">
          <span className={`m-task-dot tone-${tone}`} aria-hidden />
          {meta ? <span className="m-task-meta">{meta}</span> : null}
          {showBadgeText ? (
            <Badge
              variant={isFailed ? 'destructive' : isRunning ? 'default' : 'outline'}
              className="m-task-badge border-0 bg-transparent px-1.5 py-0 text-[11px] font-normal"
            >
              {badge.text}
            </Badge>
          ) : null}
        </div>
        {displayPhases.length > 0 && (
          <TaskPhaseChips
            className="m-task-phases"
            phases={displayPhases}
            filePhases={file.phases}
            translated={translateCounts.translated}
            total={translateCounts.total}
          />
        )}
        {isFailed && shouldShowTaskErrorDetail(failedInfo) && failedInfo && (
          <div
            className="m-task-error"
            data-testid="task-error-banner"
            title={failedInfo.message}
            onClick={(e) => e.stopPropagation()}
          >
            <span className="m-task-error-text">{failedInfo.message}</span>
            <IconButton
              label="复制错误信息"
              size="sm"
              className="m-task-error-copy size-7 rounded-md opacity-60 hover:opacity-100"
              data-testid="task-error-copy"
              onClick={(e) => void handleCopyError(e)}
            >
              <RiFileCopyLine size={12} className="size-3" />
            </IconButton>
          </div>
        )}
        {showRail && (
          <Progress
            value={Math.max(pct, isRunning || isQueued ? 12 : 0)}
            className="m-task-rail mt-2 h-1 bg-muted"
            aria-label={`${file.name}进度`}
          />
        )}
      </div>
      <IconButton
        label="打开字幕"
        className="m-task-open size-11 rounded-lg"
        aria-label="打开字幕"
        data-testid="mobile-task-open"
        onClick={handleOpen}
      >
        <RiArrowRightSLine size={18} className="m-task-chevron size-[18px] opacity-70" aria-hidden />
      </IconButton>
    </div>
  );
});
