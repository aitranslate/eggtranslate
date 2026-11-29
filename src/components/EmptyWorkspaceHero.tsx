/**
 * 空工作区：导入 / 示例 / 配置 API（无新手引导状态机）
 */

import React from 'react';
import { RiFileTextLine, RiUploadLine, RiSparklingLine } from '@remixicon/react';
import { Button } from '@/components/ui/Button';

interface EmptyWorkspaceHeroProps {
  isDragging: boolean;
  fileCount: number;
  isConfigured: boolean;
  sampleLoading: boolean;
  importShortcut?: string;
  onImport: () => void;
  onSample: () => void;
  onConfigure: () => void;
  onDragOver?: React.DragEventHandler;
  onDragLeave?: React.DragEventHandler;
  onDrop?: React.DragEventHandler;
}

export const EmptyWorkspaceHero: React.FC<EmptyWorkspaceHeroProps> = ({
  isDragging,
  fileCount,
  isConfigured,
  sampleLoading,
  importShortcut,
  onImport,
  onSample,
  onConfigure,
  onDragOver,
  onDragLeave,
  onDrop,
}) => {
  const title = isDragging
    ? '松开以导入'
    : fileCount > 0
      ? '选择左侧任务'
      : isConfigured
        ? '导入文件开始'
        : '字幕翻译 · 音视频转录';

  const description = isDragging
    ? '支持字幕（.srt）或常见音视频（自动处理音频）'
    : fileCount > 0
      ? '在侧栏点选文件以编辑字幕'
      : isConfigured
        ? '字幕直接翻译；音视频自动抽取音频后可转录、翻译'
        : '导入字幕或常见音视频，或试用示例字幕';

  return (
    <div
      className={`wb-stage-empty wb-stage-drop bg-background text-muted-foreground ${isDragging ? 'is-drag' : ''}`}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      <div className="wb-stage-empty-icon border-border bg-accent text-muted-foreground">
        {isDragging ? <RiUploadLine size={20} className="h-5 w-5" /> : <RiFileTextLine size={20} className="h-5 w-5" />}
      </div>
      <h3 className="text-foreground">{title}</h3>
      <p className="text-muted-foreground">{description}</p>
      {!isDragging && fileCount === 0 && (
        <div className="wb-stage-empty-actions">
          {!isConfigured ? (
            <>
              <Button
                type="button"
                size="default"
                className="wb-stage-cta !h-9 !rounded-md bg-primary text-primary-foreground hover:bg-primary/90"
                onClick={onSample}
                disabled={sampleLoading}
                data-testid="desktop-sample-import"
              >
                <RiSparklingLine size={14} className="h-3.5 w-3.5" />
                {sampleLoading ? '导入中…' : '试用示例字幕'}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="default"
                className="wb-stage-cta secondary !h-9 !rounded-md border-border bg-background text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                onClick={onImport}
                data-testid="desktop-import-cta"
                title={importShortcut ? `${importShortcut} 导入` : '导入文件'}
              >
                导入文件
                {importShortcut ? (
                  <span className="wb-stage-cta-keys font-mono" aria-hidden>
                    {importShortcut}
                  </span>
                ) : null}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="default"
                className="wb-stage-cta secondary !h-9 !rounded-md border-border bg-background text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                onClick={onConfigure}
              >
                配置 API
              </Button>
            </>
          ) : (
            <>
              <Button
                type="button"
                size="default"
                className="wb-stage-cta !h-9 !rounded-md bg-primary text-primary-foreground hover:bg-primary/90"
                onClick={onImport}
                data-testid="desktop-import-cta"
                title={importShortcut ? `${importShortcut} 导入` : '导入文件'}
              >
                导入文件
                {importShortcut ? (
                  <span className="wb-stage-cta-keys font-mono" aria-hidden>
                    {importShortcut}
                  </span>
                ) : null}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="default"
                className="wb-stage-cta secondary !h-9 !rounded-md border-border bg-background text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                onClick={onSample}
                disabled={sampleLoading}
                data-testid="desktop-sample-import"
              >
                <RiSparklingLine size={14} className="h-3.5 w-3.5" />
                {sampleLoading ? '导入中…' : '试用示例字幕'}
              </Button>
            </>
          )}
        </div>
      )}
    </div>
  );
};
