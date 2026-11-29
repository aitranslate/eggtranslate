import React, { useState } from 'react';
import { RiKeyLine, RiAddLine, RiQuestionLine, RiCloseLine } from '@remixicon/react';
import { Badge, Button, IconButton, Input } from '@/components/ui';

interface ApiKeysSettingsProps {
  keys: string;
  onKeysChange: (keys: string) => void;
  compact?: boolean;
}

export const ApiEndpointsSettings: React.FC<ApiKeysSettingsProps> = ({
  keys,
  onKeysChange,
  compact = false,
}) => {
  const [localValue, setLocalValue] = useState('');

  const keyList = keys.split('|').map(k => k.trim()).filter(k => k);

  const addKey = () => {
    if (localValue.trim() && !keyList.includes(localValue.trim())) {
      const newKeys = [...keyList, localValue.trim()].join('|');
      onKeysChange(newKeys);
      setLocalValue('');
    }
  };

  const removeKey = (keyToRemove: string) => {
    const newKeys = keyList.filter(k => k !== keyToRemove).join('|');
    onKeysChange(newKeys);
  };

  return (
    <div className={compact ? 'space-y-2' : 'space-y-3'}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <h3 className={compact ? 'text-xs font-semibold text-foreground' : 'text-sm font-semibold text-foreground'}>
            API KEY
          </h3>
          <a
            href="https://www.assemblyai.com/"
            target="_blank"
            rel="noopener noreferrer"
            title="注册 AssemblyAI"
            aria-label="注册 AssemblyAI"
            className="rounded-sm text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          >
            <RiQuestionLine size={14} className="h-3.5 w-3.5" />
          </a>
        </div>
        <Badge variant="secondary" className="px-1.5 py-0 text-[10.5px] font-normal text-muted-foreground">
          {keyList.length > 0 ? `${keyList.length} 个` : '未配置'}
        </Badge>
      </div>

      {!compact && (
        <p className="text-xs text-muted-foreground">
          多个 KEY 用 | 分隔，失败时自动轮询。
        </p>
      )}

      <div className="flex gap-1.5">
        <Input
          type="password"
          autoComplete="off"
          value={localValue}
          onChange={(e) => setLocalValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') addKey();
          }}
          placeholder="AssemblyAI API KEY"
          className="h-8 flex-1 border-input bg-background text-xs shadow-none focus-visible:ring-1"
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          className={compact ? 'wb-tool h-8' : 'h-8'}
          onClick={addKey}
        >
          <RiAddLine size={14} className="h-3.5 w-3.5" />
          添加
        </Button>
      </div>

      {keyList.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {keyList.map((key, index) => (
            <Badge key={index} variant="secondary" className="wb-chip h-auto gap-1 rounded-md border-border py-0.5 pl-2 pr-1 font-normal text-foreground">
              <RiKeyLine size={12} className="h-3 w-3 text-muted-foreground" />
              <span className="font-mono text-xs">
                {key.slice(0, 8)}…{key.slice(-4)}
              </span>
              <IconButton
                label="移除"
                size="sm"
                className="size-5 rounded-sm text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                onClick={() => removeKey(key)}
              >
                <RiCloseLine size={12} className="h-3 w-3" />
              </IconButton>
            </Badge>
          ))}
        </div>
      )}
    </div>
  );
};
