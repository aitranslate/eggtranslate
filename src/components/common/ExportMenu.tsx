/**
 * 导出格式下拉菜单（Portal 版本）
 *
 * 由 DropdownMenu 负责 portal、菜单语义与浮层定位；触发按钮仍由调用方控制。
 */

import { useEffect, useCallback, useState, useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import { RiFileTextLine, RiTranslate, RiAlignTop, RiAlignBottom, RiArchiveLine } from '@remixicon/react';
import { type ExportFormat, FORMAT_LABELS } from '@/utils/fileExport';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui';
import { cn } from '@/lib/utils';

// ============================================
// 菜单项定义
// ============================================

interface MenuItem {
  format: ExportFormat;
  label: string;
  icon: React.ReactNode;
}

const TEXT_FORMAT_ITEMS: MenuItem[] = [
  { format: 'src', label: '原文', icon: <RiFileTextLine size={16} className="w-4 h-4" /> },
  { format: 'trans', label: '译文', icon: <RiTranslate size={16} className="w-4 h-4" /> },
  { format: 'src_trans', label: '双语(原上译下)', icon: <RiAlignTop size={16} className="w-4 h-4" /> },
  { format: 'trans_src', label: '双语(原下译上)', icon: <RiAlignBottom size={16} className="w-4 h-4" /> },
];

const PACKAGE_ITEM: MenuItem = {
  format: 'package',
  label: FORMAT_LABELS.package,
  icon: <RiArchiveLine size={16} className="w-4 h-4" />,
};

const MENU_WIDTH = 188;

// ============================================
// Props
// ============================================

interface ExportMenuProps {
  /** 是否展开 */
  isOpen: boolean;
  /** 关闭回调 */
  onClose: () => void;
  /** 当前选中格式（用于高亮） */
  currentFormat?: ExportFormat;
  /** 是否有译文（控制译文/双语项是否可点） */
  hasTranslation?: boolean;
  /** 选择格式回调 */
  onSelect: (format: ExportFormat) => void;
  /** 触发按钮的 ref，用于计算菜单定位 */
  triggerRef: React.RefObject<HTMLElement | null>;
}

interface AnchorRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export const ExportMenu: React.FC<ExportMenuProps> = ({
  isOpen,
  onClose,
  currentFormat = 'trans',
  hasTranslation = true,
  onSelect,
  triggerRef,
}) => {
  const [anchorRect, setAnchorRect] = useState<AnchorRect | null>(null);

  // DropdownMenu 需要一个 DOM 锚点。调用方保留真实触发按钮，这里只同步其位置。
  const updateAnchor = useCallback(() => {
    const el = triggerRef.current;
    if (!el) {
      setAnchorRect(null);
      return;
    }
    const rect = el.getBoundingClientRect();
    setAnchorRect({
      left: rect.left,
      top: rect.top,
      width: rect.width,
      height: rect.height,
    });
  }, [triggerRef]);

  useLayoutEffect(() => {
    if (!isOpen) {
      setAnchorRect(null);
      return;
    }
    updateAnchor();
    window.addEventListener('scroll', updateAnchor, true);
    window.addEventListener('resize', updateAnchor);
    return () => {
      window.removeEventListener('scroll', updateAnchor, true);
      window.removeEventListener('resize', updateAnchor);
    };
  }, [isOpen, updateAnchor]);

  const closeMenu = useCallback(({ restoreFocus = true }: { restoreFocus?: boolean } = {}) => {
    onClose();
    if (restoreFocus) window.requestAnimationFrame(() => triggerRef.current?.focus());
  }, [onClose, triggerRef]);

  // Escape 键关闭（capture，避免与工作台取消选中抢 Esc）
  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopImmediatePropagation();
      closeMenu();
    };
    window.addEventListener('keydown', handleEsc, true);
    return () => window.removeEventListener('keydown', handleEsc, true);
  }, [isOpen, closeMenu]);

  const handleSelect = useCallback(
    (format: ExportFormat) => {
      closeMenu();
      onSelect(format);
    },
    [closeMenu, onSelect]
  );

  const isDisabledItem = (format: ExportFormat): boolean => {
    if (!hasTranslation && (format === 'trans' || format === 'src_trans' || format === 'trans_src')) return true;
    return false;
  };

  if (typeof document === 'undefined' || !isOpen || !anchorRect) return null;

  return createPortal(
    <DropdownMenu
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) closeMenu({ restoreFocus: false });
      }}
    >
      <DropdownMenuTrigger asChild>
        <span
          aria-hidden
          style={{
            position: 'fixed',
            left: anchorRect.left,
            top: anchorRect.top,
            width: anchorRect.width,
            height: anchorRect.height,
            pointerEvents: 'none',
          }}
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        side="bottom"
        sideOffset={6}
        collisionPadding={8}
        avoidCollisions
        onInteractOutside={(event) => {
          const target = event.detail.originalEvent.target;
          if (target instanceof Node && triggerRef.current?.contains(target)) {
            event.preventDefault();
          }
        }}
        onCloseAutoFocus={(event) => event.preventDefault()}
        style={{ minWidth: MENU_WIDTH }}
        className="z-[10000] rounded-xl border-border bg-popover p-1.5 text-popover-foreground shadow-xl"
      >
        {TEXT_FORMAT_ITEMS.map((item) => {
          const active = currentFormat === item.format;
          const disabled = isDisabledItem(item.format);
          return (
            <DropdownMenuItem
              key={item.format}
              disabled={disabled}
              className={cn(
                'relative cursor-pointer rounded-lg px-3 py-2 text-sm',
                active
                  ? 'bg-accent font-medium text-[var(--wb-brand)]'
                  : 'text-muted-foreground focus:bg-accent focus:text-accent-foreground',
                disabled && 'cursor-not-allowed'
              )}
              onSelect={(event) => {
                // 受控菜单由 onClose 关闭，避免 Radix 再次触发 onOpenChange。
                event.preventDefault();
                if (!disabled) handleSelect(item.format);
              }}
            >
              {active && (
                <span
                  className="absolute left-0 top-1/2 ml-1 h-4 w-0.5 -translate-y-1/2 rounded-full bg-[var(--wb-brand)]"
                  aria-hidden
                />
              )}
              {item.icon}
              <span>{item.label}</span>
            </DropdownMenuItem>
          );
        })}

        <DropdownMenuSeparator className="my-1 bg-border" />

        <DropdownMenuItem
          className={cn(
            'relative cursor-pointer rounded-lg px-3 py-2 text-sm',
            currentFormat === 'package'
              ? 'bg-accent font-medium text-[var(--wb-brand)]'
              : 'text-muted-foreground focus:bg-accent focus:text-accent-foreground'
          )}
          onSelect={(event) => {
            event.preventDefault();
            handleSelect('package');
          }}
        >
          {currentFormat === 'package' && (
            <span
              className="absolute left-0 top-1/2 ml-1 h-4 w-0.5 -translate-y-1/2 rounded-full bg-[var(--wb-brand)]"
              aria-hidden
            />
          )}
          {PACKAGE_ITEM.icon}
          <span>{PACKAGE_ITEM.label}</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>,
    document.body
  );
};
