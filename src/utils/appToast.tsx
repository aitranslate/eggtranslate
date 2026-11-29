/**
 * 应用 Toast 封装
 * - 宽度随内容收缩（短句不拉满），最长约 20rem
 * - 错误：右侧复制图标；点击本体可关闭（复制钮不关闭）
 * - 使用主题 token，暗色可读
 */

import toast from 'react-hot-toast';
import { RiFileCopyLine, RiCloseCircleLine } from '@remixicon/react';

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  }
}

/**
 * 短文案贴内容收缩；长文案受 max-w 约束。
 * 文案区必须 min-w-0 + break-all，否则无空格的 request id 会把复制钮挤出白底。
 * 颜色走 CSS 变量，兼容浅色/暗色主题。
 */
const shellClass =
  'inline-flex max-w-[min(20rem,calc(100vw-2rem))] items-start gap-2.5 rounded-lg border border-border bg-popover px-3.5 py-2.5 text-popover-foreground shadow-md pointer-events-auto cursor-pointer overflow-hidden';

/** 复制任意文本到剪贴板（失败 UI 等复用） */
export async function copyToClipboard(text: string): Promise<boolean> {
  return copyText(text);
}

/** 错误 Toast（默认 3s；点击本体关闭，右侧复制钮 stopPropagation） */
export function toastError(
  message: string,
  options?: { duration?: number; id?: string }
) {
  return toast.custom(
    (t) => (
      <div
        className={`${shellClass} ${t.visible ? 'animate-enter' : 'animate-leave'}`}
        role="alert"
        title="点击关闭"
        onClick={() => toast.dismiss(t.id)}
        data-testid="toast-error"
      >
        <RiCloseCircleLine size={18} className="mt-0.5 size-[18px] shrink-0 text-destructive" />
        <p className="min-w-0 flex-1 text-sm leading-snug break-all text-left opacity-95">
          {message}
        </p>
        <button
          type="button"
          onClick={async (e) => {
            e.stopPropagation();
            const ok = await copyText(message);
            if (ok) {
              toast.success('已复制', { duration: 1200 });
            }
          }}
          className="-mr-0.5 shrink-0 cursor-pointer self-center rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
          title="复制错误信息"
          aria-label="复制错误信息"
        >
          <RiFileCopyLine size={16} className="w-4 h-4" />
        </button>
      </div>
    ),
    {
      id: options?.id,
      duration: options?.duration ?? 3000,
      position: 'top-right',
    }
  );
}
