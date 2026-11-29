import React, { useState, useCallback, useMemo, useRef } from 'react';
import { RiDeleteBinLine, RiPlayLine, RiAddLine } from '@remixicon/react';
import toast from 'react-hot-toast';
import { useVirtualizer } from '@tanstack/react-virtual';
import { downloadZipFile, type ExportFormat } from '@/utils/fileExport';
import { exportFile, exportAllPackage, exportAllFormat } from '@/services/SubtitleExporter';
import { ExportButton } from '@/components/common/ExportButton';
import { useFiles } from '@/stores/filesStore';
import { useQueueStore } from '@/stores/queueStore';
import { removeFile, clearAll } from '@/services/filesService';
import { dequeueTask } from '@/services/queueService';
import {
  startAllUncompleted,
  startFullTask,
  startTranscribeTask,
  startTranslateTask,
} from '@/services/startTask';
import { SubtitleFileMetadata } from '@/types';
import { SidebarTaskRowMemo as SidebarTaskRow } from './components/SidebarTaskRow';
import { ConfirmDialog } from '../ConfirmDialog';
import { useErrorHandler } from '@/hooks/useErrorHandler';
import { Badge } from '@/components/ui/Badge';
import { IconButton } from '@/components/ui/IconButton';

/** 侧栏任务数超过此值启用虚拟列表 */
const SIDEBAR_VIRTUAL_THRESHOLD = 12;
/** 估算行高（含间距）；真实高度由 measureElement 校正 */
const SIDEBAR_ROW_ESTIMATE = 88;

interface SubtitleFileListProps {
  className?: string;
  onSelectFile?: (file: SubtitleFileMetadata) => void;
  selectedFileId?: string | null;
  /** 侧栏：导入文件（与批量操作同一行） */
  onImport?: () => void;
  /** 侧栏导入快捷键提示，如 ⌘+O */
  importShortcut?: string;
}

export const SubtitleFileList: React.FC<SubtitleFileListProps> = ({
  className,
  onSelectFile,
  selectedFileId = null,
  onImport,
  importShortcut,
}) => {
  const files = useFiles();
  const taskQueue = useQueueStore((state) => state.taskQueue);
  const activeTaskId = useQueueStore((state) => state.activeTaskId);
  const listScrollRef = useRef<HTMLDivElement>(null);

  const queueMeta = useMemo(() => {
    const map = new Map<string, number>();
    taskQueue.forEach((id, i) => map.set(id, i + 1));
    return map;
  }, [taskQueue]);

  const useSidebarVirtual = files.length > SIDEBAR_VIRTUAL_THRESHOLD;

  const rowVirtualizer = useVirtualizer({
    count: useSidebarVirtual ? files.length : 0,
    getScrollElement: () => listScrollRef.current,
    estimateSize: () => SIDEBAR_ROW_ESTIMATE,
    overscan: 4,
  });

  const { handleError } = useErrorHandler();

  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [fileToDelete, setFileToDelete] = useState<SubtitleFileMetadata | null>(null);

  const handleOpen = useCallback(
    (file: SubtitleFileMetadata) => {
      onSelectFile?.(file);
    },
    [onSelectFile]
  );

  const handleStartAll = useCallback(() => {
    if (files.length === 0) return;
    startAllUncompleted();
  }, [files]);

  const handleClearAll = useCallback(async () => {
    if (files.length === 0) return;
    setShowClearConfirm(true);
  }, [files]);

  const handleConfirmClear = useCallback(async () => {
    try {
      await clearAll();
      toast.success('所有文件已清空');
    } catch (error) {
      handleError(error, {
        context: { operation: '清空所有数据' }
      });
    } finally {
      setShowClearConfirm(false);
    }
  }, [handleError]);

  const handleDeleteFile = useCallback(async (file: SubtitleFileMetadata) => {
    setFileToDelete(file);
    setShowDeleteConfirm(true);
  }, []);

  const handleConfirmDelete = useCallback(async () => {
    if (!fileToDelete) return;

    try {
      await removeFile(fileToDelete.id);
    } catch (error) {
      handleError(error, {
        context: { operation: '删除文件', fileName: fileToDelete.name }
      });
    } finally {
      setFileToDelete(null);
    }
  }, [fileToDelete, handleError]);

  const handleExportFile = useCallback(async (file: SubtitleFileMetadata, format: ExportFormat) => {
    try {
      await exportFile(file.taskId, file.name, format);
      toast.success('导出成功');
    } catch (error) {
      handleError(error, {
        context: { operation: '导出', fileName: file.name }
      });
    }
  }, [handleError]);

  const handleExportAll = useCallback(async (format: ExportFormat) => {
    const exportableFiles = files.filter(f => (f.entryCount ?? 0) > 0);
    if (exportableFiles.length === 0) {
      toast.error('没有可导出的文件');
      return;
    }

    const taskIds = exportableFiles.map(f => f.taskId);

    try {
      if (format === 'package') {
        const blob = await exportAllPackage(taskIds);
        downloadZipFile(blob, '字幕导出_全部.zip');
        toast.success(`已打包 ${exportableFiles.length} 个文件`);
      } else {
        const skipped = await exportAllFormat(taskIds, format);
        const exported = exportableFiles.length - skipped;
        if (exported === 0) {
          toast.error('没有可导出的文件（可能均未翻译）');
        } else if (skipped > 0) {
          toast.success(`已导出 ${exported} 个文件，跳过 ${skipped} 个未翻译文件`);
        } else {
          toast.success(`已导出 ${exported} 个文件`);
        }
      }
    } catch (error) {
      handleError(error, {
        context: { operation: '批量导出' }
      });
    }
  }, [files, handleError]);

  const hasAnyTranslated = files.some(f => (f.translatedCount ?? 0) > 0);
  const hasFiles = files.length > 0;

  const importTitle = importShortcut ? `导入文件（${importShortcut}）` : '导入文件';

  return (
    <div className={`${className ?? 'wb-task-list-root'} bg-card text-foreground`}>
      {/* 侧栏：标题 + 操作同一行  [+] [开始] [导出] [清空] — 全是图标钮 */}
      <div className="wb-tasks-head">
        <div className="wb-tasks-head-main">
          <h2 className="text-muted-foreground">项目</h2>
          {hasFiles && (
            <Badge
              variant="secondary"
              className="wb-tasks-count !h-4 !rounded-full !px-1.5 !text-[11px]"
            >
              {files.length}
            </Badge>
          )}
        </div>
        <div className="wb-tasks-actions" role="toolbar" aria-label="项目操作">
          {onImport && (
            <IconButton
              size="sm"
              variant="ghost"
              label="导入文件"
              title={importTitle}
              className="wb-icon-btn !size-8 !text-muted-foreground hover:!bg-accent hover:!text-accent-foreground"
              onClick={(e) => {
                e.stopPropagation();
                onImport();
              }}
            >
              <RiAddLine size={14} className="h-3.5 w-3.5" />
            </IconButton>
          )}
          {hasFiles && (
            <>
              <IconButton
                size="sm"
                variant="ghost"
                label="全部开始"
                className="wb-icon-btn !size-8 !text-muted-foreground hover:!bg-accent hover:!text-accent-foreground"
                onClick={(e) => {
                  e.stopPropagation();
                  handleStartAll();
                }}
              >
                <RiPlayLine size={14} className="h-3.5 w-3.5" />
              </IconButton>
              <ExportButton
                variant="icon"
                className="wb-icon-btn !size-8 text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                disabled={!hasFiles}
                hasTranslation={hasAnyTranslated}
                onSelect={handleExportAll}
                title="批量导出"
              />
              <IconButton
                size="sm"
                variant="ghost"
                label="清空全部"
                className="wb-icon-btn is-danger !size-8 !text-muted-foreground hover:!bg-destructive/10 hover:!text-destructive"
                onClick={(e) => {
                  e.stopPropagation();
                  void handleClearAll();
                }}
              >
                <RiDeleteBinLine size={14} className="h-3.5 w-3.5" />
              </IconButton>
            </>
          )}
        </div>
      </div>

      {!hasFiles ? (
        <div className="wb-task-list-empty text-muted-foreground">暂无项目</div>
      ) : (
        <div className="wb-task-list" ref={listScrollRef}>
          {useSidebarVirtual ? (
            <div
              className="wb-proj-list"
              style={{
                height: `${rowVirtualizer.getTotalSize()}px`,
                width: '100%',
                position: 'relative',
              }}
            >
              {rowVirtualizer.getVirtualItems().map((vItem) => {
                const file = files[vItem.index];
                if (!file) return null;
                const queuePosition = queueMeta.get(file.id) ?? 0;
                const isActive = activeTaskId === file.id;
                const isQueued = queuePosition > 0 && !isActive;
                return (
                  <div
                    key={file.id}
                    data-index={vItem.index}
                    ref={rowVirtualizer.measureElement}
                    style={{
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      width: '100%',
                      transform: `translateY(${vItem.start}px)`,
                    }}
                  >
                    <SidebarTaskRow
                      file={file}
                      selected={selectedFileId === file.id}
                      onSelect={handleOpen}
                      onStartTranslation={async () => {
                        startTranslateTask(file.id);
                      }}
                      onExportFormat={handleExportFile}
                      onDelete={handleDeleteFile}
                      onTranscribeAndTranslate={async () => {
                        startFullTask(file.id);
                      }}
                      onTranscribe={async () => {
                        startTranscribeTask(file.id);
                      }}
                      onDequeue={() => dequeueTask(file.id)}
                      isQueued={isQueued}
                      queuePosition={queuePosition}
                      isActive={isActive}
                    />
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="wb-proj-list">
              {files.map((file) => {
                const queuePosition = queueMeta.get(file.id) ?? 0;
                const isActive = activeTaskId === file.id;
                const isQueued = queuePosition > 0 && !isActive;
                return (
                  <SidebarTaskRow
                    key={file.id}
                    file={file}
                    selected={selectedFileId === file.id}
                    onSelect={handleOpen}
                    onStartTranslation={async () => {
                      startTranslateTask(file.id);
                    }}
                    onExportFormat={handleExportFile}
                    onDelete={handleDeleteFile}
                    onTranscribeAndTranslate={async () => {
                      startFullTask(file.id);
                    }}
                    onTranscribe={async () => {
                      startTranscribeTask(file.id);
                    }}
                    onDequeue={() => dequeueTask(file.id)}
                    isQueued={isQueued}
                    queuePosition={queuePosition}
                    isActive={isActive}
                  />
                );
              })}
            </div>
          )}
        </div>
      )}

      <ConfirmDialog
        isOpen={showClearConfirm}
        onClose={() => setShowClearConfirm(false)}
        onConfirm={handleConfirmClear}
        title="清空全部项目？"
        message={`将移除列表中的 ${files.length} 个项目，且不可恢复。`}
        confirmText="清空"
        tone="danger"
      />

      <ConfirmDialog
        isOpen={showDeleteConfirm}
        onClose={() => {
          setShowDeleteConfirm(false);
          setFileToDelete(null);
        }}
        onConfirm={handleConfirmDelete}
        title="删除项目？"
        detail={fileToDelete?.name}
        message="将从列表中移除，且不可恢复。"
        confirmText="删除"
        tone="danger"
      />
    </div>
  );
};
