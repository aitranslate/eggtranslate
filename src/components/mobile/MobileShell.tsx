/**
 * 移动端壳：列表是驾驶舱，编辑器是检修间。
 *
 * - 顶栏：项目 / 术语 / 历史
 * - 点卡片 = 选中（底坞跟这条）；点箭头 = 打开字幕
 * - 底坞只在项目列表，随选中任务发令
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  RiArrowLeftLine,
  RiBookOpenLine,
  RiFolderLine,
  RiHistoryLine,
  RiSettings3Line,
  RiDeleteBinLine,
  RiUploadLine,
} from '@remixicon/react';
import toast from 'react-hot-toast';
import { SubtitleEditor } from '@/components/SubtitleEditor';
import {
  LazyHistoryModal,
  LazySettingsModal,
  LazySurface,
  LazyTermsManager,
} from '@/components/lazySurfaces';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { ExportButton } from '@/components/common/ExportButton';
import { MobileTaskCard } from '@/components/mobile/MobileTaskCard';
import { MobileTaskDock } from '@/components/mobile/MobileTaskDock';
import { MobileListEmpty } from '@/components/mobile/MobileListEmpty';
import { useFiles, useSelectedFile, useFilesStore } from '@/stores/filesStore';
import { useQueueStore } from '@/stores/queueStore';
import { useIsTranslationConfigured } from '@/stores/translationConfigStore';
import { useHistoryStore } from '@/stores/historyStore';
import { useTermsStore } from '@/stores/termsStore';
import { useWorkspaceStore } from '@/stores/workspaceStore';
import { useThemeStore } from '@/stores/themeStore';
import { clearAll } from '@/services/filesService';
import { startAllUncompleted } from '@/services/startTask';
import { exportFile } from '@/services/SubtitleExporter';
import { importSampleSubtitle } from '@/utils/importSampleSubtitle';
import { useErrorHandler } from '@/hooks/useErrorHandler';
import type { ExportFormat } from '@/utils/fileExport';
import type { SubtitleFileMetadata } from '@/types';
import { Badge, Button, IconButton } from '@/components/ui';

export interface MobileShellProps {
  openFilePicker: () => void;
  fileInput: React.ReactNode;
}

export const MobileShell: React.FC<MobileShellProps> = ({ openFilePicker, fileInput }) => {
  const [sampleLoading, setSampleLoading] = useState(false);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [settingsMounted, setSettingsMounted] = useState(false);

  const files = useFiles();
  const selectedFileId = useFilesStore((s) => s.selectedFileId);
  const setSelectedFileId = useFilesStore((s) => s.setSelectedFileId);
  const selectedFile = useSelectedFile();
  const isConfigured = useIsTranslationConfigured();
  const historyCount = useHistoryStore((s) => s.history.length);
  const termsCount = useTermsStore((s) => s.terms.length);
  const taskQueue = useQueueStore((s) => s.taskQueue);
  const activeTaskId = useQueueStore((s) => s.activeTaskId);

  const stage = useWorkspaceStore((s) => s.stage);
  const settingsOpen = useWorkspaceStore((s) => s.settingsOpen);
  const mobileEditorOpen = useWorkspaceStore((s) => s.mobileEditorOpen);
  const openEditor = useWorkspaceStore((s) => s.openEditor);
  const openMobileEditor = useWorkspaceStore((s) => s.openMobileEditor);
  const closeMobileEditor = useWorkspaceStore((s) => s.closeMobileEditor);
  const openSettings = useWorkspaceStore((s) => s.openSettings);
  const openTerms = useWorkspaceStore((s) => s.openTerms);
  const openHistory = useWorkspaceStore((s) => s.openHistory);

  const theme = useThemeStore((s) => s.theme);
  const { handleError } = useErrorHandler();

  useEffect(() => {
    if (settingsOpen) setSettingsMounted(true);
  }, [settingsOpen]);

  const queueMeta = useMemo(() => {
    const map = new Map<string, number>();
    taskQueue.forEach((id, i) => map.set(id, i + 1));
    return map;
  }, [taskQueue]);

  const inDetail = stage === 'editor' && mobileEditorOpen && !!selectedFileId;
  const inList = stage === 'editor' && !inDetail;
  const hasTasks = files.length > 0;

  useEffect(() => {
    if (mobileEditorOpen && !selectedFileId) closeMobileEditor();
  }, [mobileEditorOpen, selectedFileId, closeMobileEditor]);

  useEffect(() => {
    if (!inList || !hasTasks) return;
    if (selectedFileId && files.some((f) => f.id === selectedFileId)) return;
    setSelectedFileId(files[0].id);
  }, [inList, hasTasks, selectedFileId, files, setSelectedFileId]);

  const handleSelectTask = useCallback(
    (file: SubtitleFileMetadata) => {
      setSelectedFileId(file.id);
    },
    [setSelectedFileId]
  );

  const handleOpenTask = useCallback(
    (file: SubtitleFileMetadata) => {
      setSelectedFileId(file.id);
      openMobileEditor();
    },
    [setSelectedFileId, openMobileEditor]
  );

  const handleBack = useCallback(() => {
    closeMobileEditor();
  }, [closeMobileEditor]);

  const handleSample = useCallback(async () => {
    setSampleLoading(true);
    try {
      const id = await importSampleSubtitle();
      if (id) {
        setSelectedFileId(id);
        openMobileEditor();
        toast.success('已导入示例字幕');
      }
    } catch (err) {
      handleError(err, { context: { operation: '导入示例' } });
    } finally {
      setSampleLoading(false);
    }
  }, [handleError, setSelectedFileId, openMobileEditor]);

  const handleClearAll = useCallback(async () => {
    try {
      await clearAll();
      toast.success('已清空');
    } catch (err) {
      handleError(err, { context: { operation: '清空' } });
    } finally {
      setShowClearConfirm(false);
    }
  }, [handleError]);

  const handleExport = useCallback(
    async (format: ExportFormat) => {
      if (!selectedFile) return;
      try {
        await exportFile(selectedFile.taskId, selectedFile.name, format);
        toast.success('导出成功');
      } catch (error) {
        handleError(error, { context: { operation: '导出', fileName: selectedFile.name } });
      }
    },
    [selectedFile, handleError]
  );

  const title = useMemo(() => {
    if (stage === 'terms') return '术语';
    if (stage === 'history') return '历史';
    if (inDetail) return selectedFile?.name || '任务';
    return '蛋蛋字幕翻译';
  }, [stage, inDetail, selectedFile?.name]);

  /**
   * 布局契约：`.m-shell` 只放壳层槽位（顶栏 / 主区 / 底坞）。
   * 设置抽屉等浮层放在壳外，避免 Suspense 占位挤进 flex 列把底栏顶歪。
   */
  return (
    <>
    <div className="m-shell apple-style" data-theme={theme}>
      {fileInput}

      <header className="m-top">
        {inDetail ? (
          <>
            <div className="m-top-left">
              <IconButton
                label="返回"
                className="m-icon-btn size-11 rounded-xl"
                onClick={handleBack}
                aria-label="返回"
              >
                <RiArrowLeftLine size={20} className="size-5" />
              </IconButton>
              <h1 className="m-top-title">{title}</h1>
            </div>
            <div className="m-top-right">
              <div className="m-top-export">
                <ExportButton
                  variant="icon"
                  disabled={(selectedFile?.entryCount ?? 0) === 0}
                  hasTranslation={(selectedFile?.translatedCount ?? 0) > 0}
                  onSelect={(fmt) => void handleExport(fmt)}
                />
              </div>
              <IconButton
                label="设置"
                className={`m-icon-btn size-11 rounded-xl ${!isConfigured ? 'warn text-amber-600 dark:text-amber-500' : ''}`}
                onClick={() => openSettings()}
                aria-label="设置"
              >
                <RiSettings3Line size={20} className="size-5" />
                {!isConfigured && (
                  <Badge
                    variant="secondary"
                    className="m-dot-warn size-1.5 rounded-full border-0 bg-amber-500 p-0"
                    aria-hidden
                  />
                )}
              </IconButton>
            </div>
          </>
        ) : (
          <>
            <nav className="m-nav" aria-label="主导航">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className={`m-nav-item h-9 min-h-9 flex-1 rounded-lg px-2 text-[13px] font-medium ${stage === 'editor' ? 'is-active bg-background text-foreground shadow-sm' : 'text-muted-foreground'}`}
                onClick={openEditor}
              >
                <RiFolderLine size={14} className="size-3.5" />
                项目
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className={`m-nav-item h-9 min-h-9 flex-1 rounded-lg px-2 text-[13px] font-medium ${stage === 'terms' ? 'is-active bg-background text-foreground shadow-sm' : 'text-muted-foreground'}`}
                onClick={openTerms}
              >
                <RiBookOpenLine size={14} className="size-3.5" />
                术语{termsCount > 0 ? ` ${termsCount}` : ''}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className={`m-nav-item h-9 min-h-9 flex-1 rounded-lg px-2 text-[13px] font-medium ${stage === 'history' ? 'is-active bg-background text-foreground shadow-sm' : 'text-muted-foreground'}`}
                onClick={openHistory}
              >
                <RiHistoryLine size={14} className="size-3.5" />
                历史{historyCount > 0 ? ` ${historyCount}` : ''}
              </Button>
            </nav>
            <h1 className="m-top-title m-top-title-sr">{title}</h1>
            <div className="m-top-right">
              <IconButton
                label="设置"
                className={`m-icon-btn size-11 rounded-xl ${!isConfigured ? 'warn text-amber-600 dark:text-amber-500' : ''}`}
                onClick={() => openSettings()}
                aria-label="设置"
              >
                <RiSettings3Line size={20} className="size-5" />
                {!isConfigured && (
                  <Badge
                    variant="secondary"
                    className="m-dot-warn size-1.5 rounded-full border-0 bg-amber-500 p-0"
                    aria-hidden
                  />
                )}
              </IconButton>
            </div>
          </>
        )}
      </header>

      {!isConfigured && inList && hasTasks && (
        <Button
          type="button"
          variant="ghost"
          className="m-banner h-auto w-full justify-between rounded-none border-0 border-b border-border bg-amber-500/10 px-4 py-2.5 text-left text-[13px] font-medium text-foreground"
          onClick={() => openSettings('translation')}
        >
          <span>未配置翻译 API，点此设置</span>
          <RiSettings3Line size={14} className="size-3.5 opacity-70" />
        </Button>
      )}

      <main className="m-main">
        {stage === 'terms' && (
          <div className="m-panel">
            <LazySurface>
              <LazyTermsManager variant="panel" />
            </LazySurface>
          </div>
        )}

        {stage === 'history' && (
          <div className="m-panel">
            <LazySurface>
              <LazyHistoryModal variant="panel" />
            </LazySurface>
          </div>
        )}

        {inList && (
          <div className="m-list">
            {!hasTasks ? (
              <MobileListEmpty
                isConfigured={isConfigured}
                sampleLoading={sampleLoading}
                onConfigure={() => openSettings('translation')}
                onImport={openFilePicker}
                onSample={() => void handleSample()}
              />
            ) : (
              <>
                <div className="m-list-tools">
                  <Button type="button" size="sm" className="m-chip-btn h-9 rounded-lg px-3 text-[13px]" onClick={openFilePicker}>
                    <RiUploadLine size={14} className="size-3.5" />
                    导入
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="m-chip-btn h-9 rounded-lg px-3 text-[13px]"
                    onClick={() => startAllUncompleted()}
                  >
                    全部开始
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="m-chip-btn h-9 rounded-lg px-3 text-[13px]"
                    onClick={() => setShowClearConfirm(true)}
                  >
                    <RiDeleteBinLine size={14} className="size-3.5" />
                    清空
                  </Button>
                </div>

                <div className="m-task-list">
                  {files.map((file) => {
                    const queuePosition = queueMeta.get(file.id) ?? 0;
                    const isActive = activeTaskId === file.id;
                    const isQueued = queuePosition > 0 && !isActive;
                    return (
                      <MobileTaskCard
                        key={file.id}
                        file={file}
                        selected={selectedFileId === file.id}
                        isQueued={isQueued}
                        queuePosition={queuePosition}
                        isActive={isActive}
                        onSelect={handleSelectTask}
                        onOpen={handleOpenTask}
                      />
                    );
                  })}
                </div>
              </>
            )}
          </div>
        )}

        {inDetail && selectedFileId && (
          <div className="m-detail">
            <div className="m-detail-editor">
              <SubtitleEditor variant="panel" fileId={selectedFileId} />
            </div>
          </div>
        )}
      </main>

      {inList && hasTasks && !settingsOpen && <MobileTaskDock file={selectedFile ?? null} />}

    </div>

    {/* 浮层：在 m-shell 外，不参与壳层 flex 布局 */}
    {settingsMounted && (
      <LazySurface fallback={null}>
        <LazySettingsModal isOpen={settingsOpen} />
      </LazySurface>
    )}

    <ConfirmDialog
      isOpen={showClearConfirm}
      onClose={() => setShowClearConfirm(false)}
      onConfirm={() => void handleClearAll()}
      title="清空全部项目？"
      message="将删除所有任务与本地字幕数据，不可恢复。"
      confirmText="清空"
      tone="danger"
    />

    </>
  );
};
