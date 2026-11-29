import React, { useState, useCallback } from 'react';
import { useHistoryStore } from '@/stores/historyStore';
import {
  calculateHistoryStats,
  findHistoryEntry,
  resolveHistoryStatus,
} from '@/utils/historyHelpers';
import {
  RiDeleteBinLine,
  RiCalendarLine,
  RiFileTextLine,
  RiBarChartLine,
  RiSearchLine,
} from '@remixicon/react';
import toast from 'react-hot-toast';
import {
  Badge,
  Button,
  Card,
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
  IconButton,
  Input,
  Separator,
} from '@/components/ui';
import { getBaseName, exportEntries, buildEntriesZip } from '@/services/SubtitleExporter';
import { downloadZipFile, downloadSubtitleFile, type ExportFormat } from '@/utils/fileExport';
import { ExportButton } from '@/components/common/ExportButton';
import { TranslationHistoryEntry } from '@/types';
import { ConfirmDialog } from './ConfirmDialog';
import { useErrorHandler } from '@/hooks/useErrorHandler';
import { playAppSound } from '@/utils/appSound';
import { CountUp } from './motion/CountUp';

interface HistoryModalProps {
  isOpen?: boolean;
  onClose?: () => void;
  variant?: 'panel' | 'modal';
}

export const HistoryModal: React.FC<HistoryModalProps> = ({
  isOpen = true,
  onClose,
  variant = 'panel',
}) => {
  const history = useHistoryStore((state) => state.history);
  const deleteHistory = useHistoryStore((state) => state.removeHistory);
  const clearHistory = useHistoryStore((state) => state.clearHistory);

  const { handleError } = useErrorHandler();

  const [searchTerm, setSearchTerm] = useState('');
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deletingTaskId, setDeletingTaskId] = useState<string | null>(null);
  const stats = calculateHistoryStats(history);

  const filteredHistory = React.useMemo(() => {
    if (!searchTerm) return history;
    const term = searchTerm.toLowerCase();
    return history.filter(entry => entry.filename.toLowerCase().includes(term));
  }, [history, searchTerm]);

  const onDelete = useCallback(async (taskId: string) => {
    const entry = findHistoryEntry(history, taskId);
    if (!entry) return;
    setDeletingTaskId(taskId);
    setShowDeleteConfirm(true);
  }, [history]);

  const handleConfirmDelete = useCallback(async () => {
    if (!deletingTaskId) return;
    try {
      await deleteHistory(deletingTaskId);
      playAppSound('delete');
      toast.success('历史记录已删除');
    } catch (error) {
      handleError(error, { context: { operation: '删除历史记录' } });
    } finally {
      setShowDeleteConfirm(false);
      setDeletingTaskId(null);
    }
  }, [deleteHistory, deletingTaskId, handleError]);

  const onClear = useCallback(async () => {
    if (history.length === 0) return;
    setShowClearConfirm(true);
  }, [history.length]);

  const handleConfirmClear = useCallback(async () => {
    try {
      await clearHistory();
      playAppSound('delete');
      toast.success('已清空所有历史记录');
    } catch (error) {
      handleError(error, { context: { operation: '清空历史记录' } });
    } finally {
      setShowClearConfirm(false);
    }
  }, [clearHistory, handleError]);

  const formatDate = useCallback((timestamp: number) => {
    return new Date(timestamp).toLocaleString('zh-CN');
  }, []);

  const handleExport = useCallback(async (entry: TranslationHistoryEntry, format: ExportFormat) => {
    try {
      if (format === 'package') {
        const zipBlob = await buildEntriesZip(entry.subtitle_entries, getBaseName(entry.filename));
        downloadZipFile(zipBlob, `${getBaseName(entry.filename)}.zip`);
      } else {
        const content = exportEntries(entry.subtitle_entries, format);
        downloadSubtitleFile(content, entry.filename, 'srt', format);
      }
      toast.success('导出成功');
    } catch (error) {
      handleError(error, {
        context: { operation: '导出历史记录', fileName: entry.filename }
      });
    }
  }, [handleError]);

  if (variant === 'modal' && !isOpen) return null;

  const deletingEntry = deletingTaskId
    ? findHistoryEntry(history, deletingTaskId)
    : null;

  const body = (
    <>
      <div className={variant === 'panel' ? 'wb-panel-header' : 'flex items-center justify-between gap-4 border-b pb-4'}>
        <div className="flex min-w-0 items-center gap-2.5">
          {variant === 'modal' ? (
            <DialogTitle asChild>
              <h2 className="text-base font-semibold tracking-tight">历史</h2>
            </DialogTitle>
          ) : (
            <h2 className="wb-panel-title">历史</h2>
          )}
          <Badge variant="secondary" className="wb-panel-chip rounded-md px-1.5 py-0 text-xs tabular-nums">
            {history.length}
          </Badge>
        </div>
        {variant === 'modal' && onClose && (
          <DialogClose asChild>
            <Button type="button" variant="outline" size="sm">关闭</Button>
          </DialogClose>
        )}
      </div>

      <div className={variant === 'panel' ? 'wb-panel-body is-sheet' : 'overflow-hidden'}>
        <Card className="wb-sheet flex-1 gap-0 overflow-hidden rounded-lg border-border bg-card py-0 shadow-none">
          <div className="wb-stats in-sheet grid-cols-2 gap-px overflow-hidden rounded-none border-border bg-border sm:grid-cols-4">
            <div className="bg-card px-3 py-2.5">
              <div className="val text-lg font-semibold tabular-nums text-foreground">
                <CountUp value={stats.total} duration={0.7} />
              </div>
              <div className="lbl text-xs text-muted-foreground">记录</div>
            </div>
            <div className="bg-card px-3 py-2.5">
              <div className="val text-lg font-semibold tabular-nums text-foreground">
                <CountUp value={stats.totalTokens} duration={0.7} />
              </div>
              <div className="lbl text-xs text-muted-foreground">总 Token</div>
            </div>
            <div className="bg-card px-3 py-2.5">
              <div className="val text-lg font-semibold tabular-nums text-foreground">
                <CountUp
                  value={history.length > 0 ? Math.round(stats.totalTokens / stats.total) : 0}
                  duration={0.7}
                />
              </div>
              <div className="lbl text-xs text-muted-foreground">平均 Token</div>
            </div>
            <div className="bg-card px-3 py-2.5">
              <div className="val text-lg font-semibold tabular-nums text-foreground">
                <CountUp
                  value={history.reduce((sum, entry) => sum + entry.completedCount, 0)}
                  duration={0.7}
                />
              </div>
              <div className="lbl text-xs text-muted-foreground">总字幕</div>
            </div>
          </div>

          <div className="wb-sheet-toolbar gap-2 px-4 py-3">
            <div className="wb-search min-w-40 max-w-sm">
              <RiSearchLine size={14} aria-hidden />
              <Input
                type="text"
                placeholder="搜索文件名…"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="h-8 rounded-md border-input bg-background pl-8 text-sm shadow-none focus-visible:ring-1"
              />
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="wb-tool danger wb-toolbar-end text-destructive hover:bg-destructive/10 hover:text-destructive"
              onClick={onClear}
              disabled={history.length === 0}
            >
              <RiDeleteBinLine size={14} className="h-3.5 w-3.5" />
              清空
            </Button>
          </div>

          <div className="wb-sheet-scroll">
            {filteredHistory.length === 0 ? (
              <div className="wb-empty px-4 py-10 text-sm text-muted-foreground">
                {searchTerm ? '没有匹配的记录' : '暂无历史记录'}
              </div>
            ) : (
              <div className="wb-hist-list in-sheet rounded-none border-0 bg-card">
                {filteredHistory.map((entry, index) => {
                  const status = resolveHistoryStatus(entry);
                  return (
                    <React.Fragment key={entry.taskId}>
                    <div className="wb-hist-row bg-card px-4 py-3 transition-colors hover:bg-muted/50">
                      <div className="min-w-0">
                        <div className="wb-hist-name-row gap-2">
                          <div className="wb-hist-name text-sm font-medium text-foreground" title={entry.filename}>
                            <RiFileTextLine size={14} className="mr-1.5 inline-block h-3.5 w-3.5 text-muted-foreground" />
                            {entry.filename}
                          </div>
                          <Badge
                            variant={status.kind === 'translated' ? 'secondary' : 'outline'}
                            className={`wb-hist-status is-${status.kind} h-5 rounded border-border px-1.5 text-[11px] font-normal`}
                          >
                            {status.label}
                          </Badge>
                        </div>
                        <div className="wb-hist-meta mt-1 gap-2 text-xs text-muted-foreground">
                          <span className="inline-flex items-center gap-1">
                            <RiBarChartLine size={12} className="h-3 w-3" />
                            {entry.completedCount} 条
                          </span>
                          <span>{entry.totalTokens.toLocaleString()} tok</span>
                          <span className="inline-flex items-center gap-1">
                            <RiCalendarLine size={12} className="h-3 w-3" />
                            {formatDate(entry.timestamp)}
                          </span>
                        </div>
                      </div>
                      <div className="wb-hist-acts gap-1">
                        <ExportButton
                          variant="icon"
                          disabled={!entry.subtitle_entries?.length}
                          hasTranslation={!!entry.subtitle_entries?.some(e => e.translatedText && e.translatedText.trim() !== '')}
                          onSelect={(format) => handleExport(entry, format)}
                        />
                        <IconButton
                          label="删除"
                          variant="ghost"
                          size="sm"
                          className="wb-proj-icon-btn danger text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                          onClick={() => onDelete(entry.taskId)}
                        >
                          <RiDeleteBinLine size={14} className="h-3.5 w-3.5" />
                        </IconButton>
                      </div>
                    </div>
                    {index < filteredHistory.length - 1 && <Separator className="bg-border" />}
                    </React.Fragment>
                  );
                })}
              </div>
            )}
          </div>
        </Card>
      </div>
    </>
  );

  const dialogs = (
    <>
      <ConfirmDialog
        isOpen={showClearConfirm}
        onClose={() => setShowClearConfirm(false)}
        onConfirm={handleConfirmClear}
        title="清空历史？"
        message={`将删除全部 ${history.length} 条记录，且不可恢复。`}
        confirmText="清空"
        tone="danger"
      />
      <ConfirmDialog
        isOpen={showDeleteConfirm}
        onClose={() => {
          setShowDeleteConfirm(false);
          setDeletingTaskId(null);
        }}
        onConfirm={handleConfirmDelete}
        title="删除记录？"
        detail={deletingEntry?.filename}
        message="此历史记录将被永久删除。"
        confirmText="删除"
        tone="danger"
      />
    </>
  );

  if (variant === 'panel') {
    return (
      <div className="wb-panel">
        {body}
        {dialogs}
      </div>
    );
  }

  return (
    <>
      <Dialog
        open={isOpen}
        modal={!showClearConfirm && !showDeleteConfirm}
        onOpenChange={(open) => {
          if (!open) onClose?.();
        }}
      >
        <DialogContent
          showCloseButton={false}
          aria-describedby={undefined}
          onInteractOutside={(event) => {
            if (showClearConfirm || showDeleteConfirm) event.preventDefault();
          }}
          className="flex max-h-[90vh] flex-col gap-4 overflow-hidden rounded-xl border-border bg-card p-5 text-card-foreground shadow-lg sm:max-w-[680px]"
        >
          {body}
        </DialogContent>
      </Dialog>
      {dialogs}
    </>
  );
};
