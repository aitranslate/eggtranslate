/**
 * 外观偏好：主题与音效。立即写入各自 store，不走翻译设置的保存草稿。
 */

import { useCallback } from 'react';
import { useThemeStore } from '@/stores/themeStore';
import { useSoundStore } from '@/stores/soundStore';
import { playAppSound } from '@/utils/appSound';
import { Button } from '@/components/ui';
import { cn } from '@/lib/utils';

export function AppearanceSettings() {
  const theme = useThemeStore((s) => s.theme);
  const setTheme = useThemeStore((s) => s.setTheme);
  const soundEnabled = useSoundStore((s) => s.soundEnabled);
  const setSoundEnabled = useSoundStore((s) => s.setSoundEnabled);

  const handleSoundOn = useCallback(() => {
    setSoundEnabled(true);
    playAppSound('confirm');
  }, [setSoundEnabled]);

  return (
    <div className="wb-prefs-block">
      <div className="wb-prefs-row">
        <div className="wb-prefs-row-copy">
          <h4 className="wb-prefs-block-title">主题</h4>
          <p className="wb-prefs-row-desc">浅色或深色，立即生效</p>
        </div>
        <div
          className="inline-flex h-9 w-fit items-center justify-center rounded-lg bg-muted p-1 text-muted-foreground"
          role="group"
          aria-label="主题"
        >
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className={cn(
              'h-7 px-3 text-xs',
              theme === 'light' && 'bg-background text-foreground shadow-sm hover:bg-background'
            )}
            aria-pressed={theme === 'light'}
            onClick={() => setTheme('light')}
          >
            浅色
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className={cn(
              'h-7 px-3 text-xs',
              theme === 'dark' && 'bg-background text-foreground shadow-sm hover:bg-background'
            )}
            aria-pressed={theme === 'dark'}
            onClick={() => setTheme('dark')}
          >
            深色
          </Button>
        </div>
      </div>

      <div className="wb-prefs-row">
        <div className="wb-prefs-row-copy">
          <h4 className="wb-prefs-block-title">音效</h4>
          <p className="wb-prefs-row-desc">任务完成与失败时的提示音</p>
        </div>
        <div
          className="inline-flex h-9 w-fit items-center justify-center rounded-lg bg-muted p-1 text-muted-foreground"
          role="group"
          aria-label="音效"
        >
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className={cn(
              'h-7 px-3 text-xs',
              soundEnabled && 'bg-background text-foreground shadow-sm hover:bg-background'
            )}
            aria-pressed={soundEnabled}
            onClick={handleSoundOn}
          >
            开
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className={cn(
              'h-7 px-3 text-xs',
              !soundEnabled && 'bg-background text-foreground shadow-sm hover:bg-background'
            )}
            aria-pressed={!soundEnabled}
            onClick={() => setSoundEnabled(false)}
          >
            关
          </Button>
        </div>
      </div>
    </div>
  );
}
