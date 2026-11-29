/**
 * 任务阶段 chip。桌面侧栏与移动列表共用文案与状态符号。
 */

import { RiLoaderLine } from '@remixicon/react';
import type { FilePhases, ProgressPhase } from '@/types';
import { formatTaskPhaseChipLabel } from '@/utils/badgeHelper';
import { Badge } from '@/components/ui/Badge';

interface TaskPhaseChipsProps {
  phases: ProgressPhase[];
  filePhases: FilePhases;
  translated: number;
  total: number;
  className: string;
  chipClassName?: string;
}

export function TaskPhaseChips({
  phases,
  filePhases,
  translated,
  total,
  className,
  chipClassName = 'wb-proj-phase',
}: TaskPhaseChipsProps) {
  return (
    <div className={className} data-testid="task-phase-chips">
      {phases.map((phase) => {
        const st = filePhases[phase]?.status;
        const err = filePhases[phase]?.errorMessage;
        const label = formatTaskPhaseChipLabel(phase, {
          status: st,
          translated,
          total,
        });
        const title =
          st === 'active'
            ? `${label}中`
            : st === 'completed'
              ? `${label}完成`
              : st === 'failed'
                ? err?.trim()
                  ? `${label}失败：${err}`
                  : `${label}失败`
                : label;
        const state = st || 'upcoming';
        const stateClass =
          state === 'active'
            ? 'border-border bg-accent text-accent-foreground'
            : state === 'failed'
              ? 'border-destructive/30 bg-transparent text-destructive'
              : state === 'completed'
                ? 'border-transparent bg-muted text-muted-foreground'
                : 'border-transparent bg-muted/60 text-muted-foreground';
        return (
          <Badge
            key={phase}
            variant="outline"
            className={`${chipClassName} st-${state} h-[18px] gap-1 rounded-sm px-1.5 py-0 text-[11.5px] font-medium ${stateClass}`}
            title={title}
          >
            {st === 'completed' ? (
              '✓'
            ) : st === 'failed' ? (
              <span className={`${chipClassName}-x`} aria-hidden>
                ×
              </span>
            ) : st === 'active' ? (
              <RiLoaderLine size={11} className={`${chipClassName}-spin`} aria-hidden />
            ) : (
              '·'
            )}
            <span>{label}</span>
          </Badge>
        );
      })}
    </div>
  );
}
