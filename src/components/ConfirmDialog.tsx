import React, { useEffect, useRef } from 'react';
import { RiAlertLine } from '@remixicon/react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from '@/components/ui';
import { buttonVariants } from '@/components/ui/Button';
import { cn } from '@/lib/utils';

type ConfirmTone = 'danger' | 'default';

interface ConfirmDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  /** 主说明（短句后果） */
  message: string;
  /** 可选：文件名/对象名，单独一行展示 */
  detail?: string;
  confirmText?: string;
  cancelText?: string;
  /** @deprecated 使用 tone；保留兼容旧调用 */
  confirmButtonClass?: string;
  tone?: ConfirmTone;
}

/**
 * 客户端式确认框（Alert）
 * 窄、右下角按钮、默认焦点在取消、Esc 关闭
 */
export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  isOpen,
  onClose,
  onConfirm,
  title,
  message,
  detail,
  confirmText = '确认',
  cancelText = '取消',
  confirmButtonClass,
  tone = 'danger',
}) => {
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    // 危险操作：焦点落在取消，避免误触 Enter 删除
    const t = window.setTimeout(() => cancelRef.current?.focus(), 30);
    return () => window.clearTimeout(t);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        onClose();
      }
    };
    // capture：先于工作台 Esc 级联，避免关确认框同时取消任务选中
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [isOpen, onClose]);

  const isDanger = tone === 'danger' || !!confirmButtonClass;
  const confirmVariant = confirmButtonClass
    ? 'default'
    : isDanger
      ? 'destructive'
      : 'default';

  return (
    <AlertDialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <AlertDialogContent
        className="wb-alert w-full max-w-[380px] gap-0 rounded-xl border-border bg-card p-4 text-card-foreground shadow-xl"
        aria-labelledby="wb-alert-title"
        aria-describedby="wb-alert-desc"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          cancelRef.current?.focus();
        }}
      >
        <div className="wb-alert-body">
          <div
            className={cn(
              'wb-alert-icon bg-muted text-muted-foreground',
              isDanger && 'danger bg-destructive/10 text-destructive'
            )}
            aria-hidden
          >
            <RiAlertLine size={16} className="w-4 h-4" />
          </div>
          <div className="wb-alert-text">
            <AlertDialogTitle asChild id="wb-alert-title">
              <h3 className="wb-alert-title">{title}</h3>
            </AlertDialogTitle>
            {detail ? (
              <p className="wb-alert-detail" title={detail}>
                {detail}
              </p>
            ) : null}
            <AlertDialogDescription asChild id="wb-alert-desc">
              <p className="wb-alert-msg">{message}</p>
            </AlertDialogDescription>
          </div>
        </div>

        <div className="wb-alert-actions">
          <AlertDialogCancel
            ref={cancelRef}
            className={buttonVariants({ variant: 'outline', className: 'wb-tool' })}
          >
            {cancelText}
          </AlertDialogCancel>
          <AlertDialogAction
            className={buttonVariants({
              variant: confirmVariant,
              className: cn('wb-tool', confirmButtonClass),
            })}
            onClick={onConfirm}
          >
            {confirmText}
          </AlertDialogAction>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
};
