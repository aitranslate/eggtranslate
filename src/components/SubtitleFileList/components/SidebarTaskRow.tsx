/**
 * 工作台侧栏 · 客户端式项目行
 * 列表导航感（VS Code / Linear），不是 Web 任务卡片。
 */

import { useCallback, useMemo, memo } from 'react';
import toast from 'react-hot-toast';
import {
  RiFileTextLine,
  RiMusicLine,
  RiVideoLine,
  RiPlayLine,
  RiStopLine,
  RiMicLine,
  RiLoaderLine,
  RiDeleteBinLine,
  RiFileCopyLine,
  RiArrowDownSLine,
} from '@remixicon/react';
import type { SubtitleFileMetadata } from '@/types';
import { useTranscriptionStore } from '@/stores/transcriptionStore';
import { useFilesStore } from '@/stores/filesStore';
import { resolveTaskPrimary } from '@/utils/taskPrimary';
import { canRetranscribe } from '@/utils/fileUtils';
import type { ExportFormat } from '@/utils/fileExport';
import { ExportButton } from '@/components/common/ExportButton';
import { TaskPhaseChips } from '@/components/common/TaskPhaseChips';
import { useTaskDisplayModel } from '@/hooks/useTaskDisplayModel';
import { copyToClipboard } from '@/utils/appToast';
import {
  getFailedPhaseError,
  shouldShowTaskErrorDetail,
} from '@/utils/uxHelpers';
import { formatFileSize, formatDuration } from '../utils/fileHelpers';
import { Button, buttonVariants } from '@/components/ui/Button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/DropdownMenu';
import { IconButton } from '@/components/ui/IconButton';
import { Progress } from '@/components/ui/Progress';


interface SidebarTaskRowProps {
  file: SubtitleFileMetadata;
  selected: boolean;
  isQueued: boolean;
  queuePosition: number;
  isActive: boolean;
  onSelect: (file: SubtitleFileMetadata) => void;
  onStartTranslation: (file: SubtitleFileMetadata) => Promise<void>;
  onExportFormat: (file: SubtitleFileMetadata, format: ExportFormat) => void;
  onDelete: (file: SubtitleFileMetadata) => Promise<void>;
  onTranscribeAndTranslate: (file: SubtitleFileMetadata) => Promise<void>;
  onTranscribe: (fileId: string) => Promise<void>;
  onDequeue: (fileId: string) => void;
}

function TypeIcon({ type }: { type?: SubtitleFileMetadata['fileType'] }) {
  if (type === 'audio') return <RiMusicLine size={14} className="wb-proj-type-svg" />;
  if (type === 'video') return <RiVideoLine size={14} className="wb-proj-type-svg" />;
  return <RiFileTextLine size={14} className="wb-proj-type-svg" />;
}

const SidebarTaskRow: React.FC<SidebarTaskRowProps> = ({
  file,
  selected,
  isQueued,
  queuePosition,
  isActive,
  onSelect,
  onStartTranslation,
  onExportFormat,
  onDelete,
  onTranscribeAndTranslate,
  onTranscribe,
  onDequeue,
}) => {
  const keytermGroups = useTranscriptionStore((s) => s.keytermGroups);
  const setSelectedKeytermGroupId = useFilesStore((s) => s.setSelectedKeytermGroupId);
  const { displayPhases, translateCounts, badge, allPhasesDone, isBusy, pct } =
    useTaskDisplayModel(file, { isQueued, queuePosition, isActive });

  const isFailed = badge.color === 'red';
  const failedInfo = useMemo(() => getFailedPhaseError(file.phases), [file.phases]);
  const isDone = badge.color === 'green';
  const isRunning = badge.color === 'blue' || isActive;
  const isWaiting = badge.color === 'yellow' || isQueued;

  const handleCopyError = useCallback(
    async (e: React.MouseEvent) => {
      e.stopPropagation();
      if (!failedInfo?.message) return;
      const ok = await copyToClipboard(failedInfo.message);
      if (ok) toast.success('已复制错误信息', { duration: 1200 });
    },
    [failedInfo]
  );

  const statusTone = isFailed
    ? 'fail'
    : isRunning
      ? 'run'
      : isDone
        ? 'done'
        : isWaiting
          ? 'wait'
          : 'idle';

  const isAudioVideo = file.fileType === 'audio' || file.fileType === 'video';
  const canTranscribe = isAudioVideo && !isBusy && canRetranscribe(file) && !allPhasesDone;
  const isTranscribeFailed = file.phases.transcribing.status === 'failed';
  /** 失败后略长，工具条禁止 wrap，避免挤到下一行 */
  const transcribeLabel = isTranscribeFailed ? '重转录' : '转录';

  const primary = useMemo(
    () => resolveTaskPrimary(file, { isQueued, isBusy }),
    [file, isQueued, isBusy]
  );
  const canRun = primary.enabled;
  const primaryTitle = primary.title;
  const primaryLabel = primary.label;

  const metaLine = useMemo(() => {
    const parts: string[] = [];
    if (file.fileType === 'srt') {
      parts.push(`${file.entryCount ?? 0} 条`);
    } else {
      parts.push(formatFileSize(file.fileSize ?? 0));
      if (file.duration != null && file.duration > 0) {
        parts.push(formatDuration(file.duration));
      }
    }
    return parts.join(' · ');
  }, [file]);

  const selectedKeytermGroup = keytermGroups.find(
    (group) => group.id === file.selectedKeytermGroupId
  );

  const handlePrimary = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      if (primary.action === 'cancel') {
        onDequeue(file.id);
        return;
      }
      if (primary.action === 'full') {
        void onTranscribeAndTranslate(file);
        return;
      }
      if (primary.action === 'translate') {
        void onStartTranslation(file);
      }
    },
    [primary.action, onDequeue, onTranscribeAndTranslate, onStartTranslation, file]
  );

  // 失败不铺满红进度条；阶段 chip + 状态文案已够
  const showRail =
    !isFailed && (isRunning || isQueued || (pct > 0 && pct < 100));
  const showErrorDetail = isFailed && shouldShowTaskErrorDetail(failedInfo);

  return (
    <div
      role="button"
      tabIndex={0}
      className={`wb-proj text-foreground ${selected ? 'is-selected' : ''} ${isRunning ? 'is-active' : ''} tone-${statusTone}`}
      onClick={() => onSelect(file)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(file);
        }
      }}
    >
      <div className="wb-proj-row">
        <div
          className={`wb-proj-ico border-border bg-muted text-muted-foreground type-${file.fileType || 'srt'}`}
          aria-hidden
        >
          <TypeIcon type={file.fileType} />
        </div>

        <div className="wb-proj-body">
          <div className="wb-proj-title text-foreground" title={file.name}>
            {file.name}
          </div>
          <div className="wb-proj-sub text-muted-foreground">
            {/* 状态交给下方阶段 chip / 进度条，副标题只放元信息 */}
            <span className={`wb-proj-dot tone-${statusTone}`} aria-hidden />
            {metaLine ? <span className="wb-proj-meta">{metaLine}</span> : null}
          </div>
        </div>

        <div className="wb-proj-trail" onClick={(e) => e.stopPropagation()}>
          {/* 进行中指示只放在阶段 chip / 进度条，避免与下方重复转圈 */}
          <div className="wb-proj-hover-acts">
            <ExportButton
              variant="icon"
              className="wb-icon-btn is-ghost !size-8 text-muted-foreground hover:bg-accent hover:text-accent-foreground"
              disabled={(file.entryCount ?? 0) === 0 || isBusy}
              hasTranslation={(file.translatedCount ?? 0) > 0}
              onSelect={(fmt) => onExportFormat(file, fmt)}
            />
            <IconButton
              size="sm"
              variant="ghost"
              label="删除"
              className="wb-icon-btn is-ghost is-danger !size-8 !text-muted-foreground hover:!bg-destructive/10 hover:!text-destructive"
              onClick={() => void onDelete(file)}
            >
              <RiDeleteBinLine size={14} className="w-3.5 h-3.5" />
            </IconButton>
          </div>
        </div>
      </div>

      {showRail && (
        <Progress
          className={`wb-proj-rail !h-[3px] !w-[calc(100%-48px)] !bg-border [&_[data-slot=progress-indicator]]:!bg-foreground ${isFailed ? 'fail' : ''}`}
          value={isFailed ? 100 : Math.max(pct, isRunning || isQueued ? 12 : 0)}
          title={`${pct}%`}
          aria-label={`${file.name}进度`}
        />
      )}

      {/* 有实质错误信息时再展示次要行；笼统「任务失败」不重复 */}
      {showErrorDetail && failedInfo && (
        <div
          className="wb-proj-error"
          data-testid="task-error-banner"
          onClick={(e) => e.stopPropagation()}
        >
          <span className="wb-proj-error-text" title={failedInfo.message}>
            {failedInfo.message}
          </span>
          <IconButton
            size="sm"
            variant="ghost"
            label="复制错误信息"
            className="wb-proj-error-copy !size-8 !text-muted-foreground hover:!bg-accent hover:!text-accent-foreground"
            data-testid="task-error-copy"
            onClick={(e) => void handleCopyError(e)}
          >
            <RiFileCopyLine size={12} className="w-3 h-3" />
          </IconButton>
        </div>
      )}

      {/* 选中展开：阶段 chip / 空白可点选整卡；仅表单控件拦截冒泡 */}
      <div className="wb-proj-panel">
        <div className="wb-proj-panel-inner">
          <TaskPhaseChips
            className="wb-proj-phases"
            phases={displayPhases}
            filePhases={file.phases}
            translated={translateCounts.translated}
            total={translateCounts.total}
          />

          <div className="wb-proj-toolbar border-border">
            {isAudioVideo && keytermGroups.length > 0 && (
              <div
                className="wb-proj-keyterm text-muted-foreground"
                onClick={(e) => e.stopPropagation()}
              >
                <span>热词</span>
                <DropdownMenu>
                  <DropdownMenuTrigger
                    className={buttonVariants({
                      variant: 'outline',
                      size: 'sm',
                      className:
                        'wb-proj-keyterm-trigger !h-7 !w-20 !justify-between !rounded-md !border-border !bg-card !px-2 !text-xs !text-foreground',
                    })}
                    aria-label="热词分组"
                  >
                    <span className="truncate">
                      {selectedKeytermGroup?.name ?? '无'}
                    </span>
                    <RiArrowDownSLine
                      size={14}
                      className="h-3.5 w-3.5 shrink-0 text-muted-foreground"
                      aria-hidden
                    />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent
                    align="start"
                    className="w-36 border-border bg-popover text-popover-foreground"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <DropdownMenuRadioGroup
                      value={file.selectedKeytermGroupId ?? 'none'}
                      onValueChange={(value) =>
                        setSelectedKeytermGroupId(
                          file.id,
                          value === 'none' ? null : value
                        )
                      }
                    >
                      <DropdownMenuRadioItem
                        value="none"
                        className="text-xs"
                        onClick={(e) => e.stopPropagation()}
                      >
                        无
                      </DropdownMenuRadioItem>
                      {keytermGroups.map((group) => (
                        <DropdownMenuRadioItem
                          key={group.id}
                          value={group.id}
                          className="text-xs"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {group.name}
                        </DropdownMenuRadioItem>
                      ))}
                    </DropdownMenuRadioGroup>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            )}

            <div className="wb-proj-toolbar-spacer" />

            {isAudioVideo && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="wb-proj-tool !h-7 !gap-1.5 !rounded-md !border-border !bg-card !px-2 !text-xs !text-foreground hover:!bg-accent hover:!text-accent-foreground"
                disabled={!canTranscribe}
                title={isTranscribeFailed ? '重新转录' : '仅转录'}
                onClick={(e) => {
                  e.stopPropagation();
                  void onTranscribe(file.id);
                }}
              >
                <RiMicLine size={14} className="w-3.5 h-3.5 shrink-0" />
                <span>{transcribeLabel}</span>
              </Button>
            )}

            <Button
              type="button"
              variant="outline"
              size="sm"
              className={`wb-proj-tool primary !h-7 !gap-1.5 !rounded-md !border-border !bg-card !px-2 !text-xs !text-foreground hover:!bg-accent hover:!text-accent-foreground ${isQueued ? 'muted' : ''}`}
              disabled={!canRun && !isQueued}
              title={primaryTitle}
              onClick={handlePrimary}
            >
              {isBusy && !isQueued ? (
                <RiLoaderLine size={14} className="h-3.5 w-3.5 shrink-0 animate-spin" />
              ) : isQueued ? (
                <RiStopLine size={12} className="h-3 w-3 shrink-0" />
              ) : (
                <RiPlayLine size={14} className="h-3.5 w-3.5 shrink-0" />
              )}
              <span>{primaryLabel}</span>
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};

export const SidebarTaskRowMemo = memo(SidebarTaskRow, (prev, next) => {
  const keys: (keyof SubtitleFileMetadata)[] = [
    'id',
    'name',
    'fileSize',
    'duration',
    'entryCount',
    'translatedCount',
    'tokensUsed',
    'selectedKeytermGroupId',
    'fileType',
  ];
  for (const k of keys) {
    if (prev.file[k] !== next.file[k]) return false;
  }
  if (prev.file.phases !== next.file.phases) return false;
  if (prev.selected !== next.selected) return false;
  if (prev.isQueued !== next.isQueued) return false;
  if (prev.queuePosition !== next.queuePosition) return false;
  if (prev.isActive !== next.isActive) return false;
  return true;
});
