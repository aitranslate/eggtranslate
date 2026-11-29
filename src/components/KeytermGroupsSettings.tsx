import React, { useState } from 'react';
import { RiFolderOpenLine, RiAddLine, RiCloseLine, RiDeleteBinLine, RiEditLine, RiCheckLine } from '@remixicon/react';
import type { KeytermGroup } from '@/types/transcription';
import { Badge, Button, IconButton, Input, Separator } from '@/components/ui';

interface KeytermGroupsSettingsProps {
  groups: KeytermGroup[];
  onGroupsChange: (groups: KeytermGroup[]) => void;
  defaultKeytermGroupId: string | null;
  onDefaultGroupChange?: (groupId: string | null) => void;
  compact?: boolean;
}

export const KeytermGroupsSettings: React.FC<KeytermGroupsSettingsProps> = ({
  groups,
  onGroupsChange,
  defaultKeytermGroupId,
  onDefaultGroupChange,
  compact = false,
}) => {
  const selectedGroupId = defaultKeytermGroupId;
  const selectedGroup = groups.find(g => g.id === selectedGroupId);

  const [newKeyterm, setNewKeyterm] = useState('');
  const [newGroupName, setNewGroupName] = useState('');
  const [renamingGroupId, setRenamingGroupId] = useState<string | null>(null);
  const [renamingName, setRenamingName] = useState('');

  const handleSelect = (group: KeytermGroup) => {
    if (defaultKeytermGroupId === group.id) {
      onDefaultGroupChange?.(null);
    } else {
      onDefaultGroupChange?.(group.id);
    }
  };

  const addGroup = () => {
    if (!newGroupName.trim()) return;
    const newGroup: KeytermGroup = {
      id: `group-${Date.now()}`,
      name: newGroupName.trim(),
      keyterms: []
    };
    onGroupsChange([...groups, newGroup]);
    setNewGroupName('');
    onDefaultGroupChange?.(newGroup.id);
  };

  const deleteGroup = (groupId: string) => {
    onGroupsChange(groups.filter(g => g.id !== groupId));
    if (defaultKeytermGroupId === groupId) {
      onDefaultGroupChange?.(null);
    }
  };

  const startEditGroup = (group: KeytermGroup) => {
    setRenamingGroupId(group.id);
    setRenamingName(group.name);
  };

  const saveEditGroup = () => {
    if (renamingName.trim() && renamingGroupId) {
      onGroupsChange(groups.map(g =>
        g.id === renamingGroupId ? { ...g, name: renamingName.trim() } : g
      ));
    }
    setRenamingGroupId(null);
    setRenamingName('');
  };

  const cancelEditGroup = () => {
    setRenamingGroupId(null);
    setRenamingName('');
  };

  const addKeyterm = () => {
    if (!selectedGroup || !newKeyterm.trim()) return;

    const newTerms = newKeyterm
      .split(',')
      .map(t => t.trim())
      .filter(t => t && !selectedGroup.keyterms.includes(t));

    if (newTerms.length === 0) return;

    onGroupsChange(groups.map(g =>
      g.id === selectedGroupId
        ? { ...g, keyterms: [...g.keyterms, ...newTerms] }
        : g
    ));
    setNewKeyterm('');
  };

  const removeKeyterm = (term: string) => {
    onGroupsChange(groups.map(g =>
      g.id === selectedGroupId
        ? { ...g, keyterms: g.keyterms.filter(k => k !== term) }
        : g
    ));
  };

  return (
    <div className={compact ? 'space-y-2' : 'space-y-3'}>
      <div className="flex items-center justify-between gap-2">
        <h3 className={compact ? 'text-xs font-semibold text-foreground' : 'text-sm font-semibold text-foreground'}>
          热词
        </h3>
        <Badge variant="secondary" className="text-[11px] font-normal tabular-nums">
          {groups.length}
        </Badge>
      </div>
      {!compact && (
        <p className="text-xs text-muted-foreground">上传时优先识别这些词，提高转录准确率。</p>
      )}

      <div className="flex flex-wrap items-center gap-1.5">
        {groups.map((group) => {
          const isSelected = defaultKeytermGroupId === group.id;
          return (
            <div
              key={group.id}
              className={`wb-chip-btn h-auto gap-0.5 rounded-md border-border bg-transparent p-0.5 shadow-none ${
                isSelected ? 'is-active border-input bg-secondary text-secondary-foreground' : 'text-muted-foreground'
              }`}
            >
              <Button
                type="button"
                variant={isSelected ? 'secondary' : 'ghost'}
                size="sm"
                className="h-6 gap-1 rounded-sm px-1.5 text-xs font-medium shadow-none"
                onClick={() => handleSelect(group)}
                aria-pressed={isSelected}
              >
                <RiFolderOpenLine size={14} className="h-3.5 w-3.5" />
                {renamingGroupId !== group.id && <span>{group.name}</span>}
                <span className="text-[10px] font-normal text-muted-foreground">({group.keyterms.length})</span>
              </Button>
              {renamingGroupId === group.id ? (
                <>
                  <Input
                    type="text"
                    value={renamingName}
                    onChange={(e) => setRenamingName(e.target.value)}
                    onKeyDown={(e) => {
                      e.stopPropagation();
                      if (e.key === 'Enter') saveEditGroup();
                      if (e.key === 'Escape') cancelEditGroup();
                    }}
                    onClick={(e) => e.stopPropagation()}
                    className="h-6 w-20 border-0 bg-transparent px-1 text-xs shadow-none focus-visible:ring-1"
                    autoFocus
                  />
                  <IconButton label="保存" size="sm" className="size-6" onClick={() => saveEditGroup()}>
                    <RiCheckLine size={12} className="h-3 w-3" />
                  </IconButton>
                </>
              ) : (
                <div className="flex items-center gap-0.5">
                  <IconButton label="重命名" size="sm" className="size-6 text-muted-foreground" onClick={() => startEditGroup(group)}>
                    <RiEditLine size={12} className="h-3 w-3" />
                  </IconButton>
                  {groups.length > 1 && (
                    <IconButton
                      label="删除"
                      size="sm"
                      className="size-6 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                      onClick={() => deleteGroup(group.id)}
                    >
                      <RiDeleteBinLine size={12} className="h-3 w-3" />
                    </IconButton>
                  )}
                </div>
              )}
            </div>
          );
        })}

        {newGroupName ? (
          <div className="wb-chip-btn h-auto gap-0.5 rounded-md border-input bg-background p-0.5 shadow-none">
            <Input
              type="text"
              value={newGroupName}
              onChange={(e) => setNewGroupName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && addGroup()}
              onBlur={() => {
                if (newGroupName.trim()) addGroup();
                else setNewGroupName('');
              }}
              placeholder="分组名称"
              className="h-6 w-20 border-0 bg-transparent px-1 text-xs shadow-none focus-visible:ring-1"
              autoFocus
            />
            <IconButton label="添加" size="sm" className="size-6" onClick={addGroup}>
              <RiCheckLine size={14} className="h-3.5 w-3.5" />
            </IconButton>
          </div>
        ) : (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="wb-chip-btn h-7 gap-1 rounded-md border-dashed px-2 text-xs font-normal text-muted-foreground shadow-none"
            onClick={() => setNewGroupName('新建分组')}
          >
            <RiAddLine size={14} className="h-3.5 w-3.5" />
            新建
          </Button>
        )}
      </div>

      {selectedGroup ? (
        <div className="space-y-2 pt-1">
          {selectedGroup.keyterms.length > 0 && (
            <>
              <div className="flex flex-wrap gap-1.5">
                {selectedGroup.keyterms.map((term) => (
                  <Badge key={term} variant="secondary" className="wb-chip h-auto gap-1 rounded-md border-border py-0.5 pl-2 pr-1 font-normal">
                    <span>{term}</span>
                    <IconButton
                      label={`删除 ${term}`}
                      size="sm"
                      className="size-5 rounded-sm text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                      onClick={() => removeKeyterm(term)}
                    >
                      <RiCloseLine size={12} className="h-3 w-3" />
                    </IconButton>
                  </Badge>
                ))}
              </div>
              <Separator className="bg-border" />
            </>
          )}

          <div className="flex gap-1.5">
            <Input
              type="text"
              value={newKeyterm}
              onChange={(e) => setNewKeyterm(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && addKeyterm()}
              placeholder="热词，逗号分隔"
              className="h-8 flex-1 border-input bg-background text-xs shadow-none focus-visible:ring-1"
            />
            <Button type="button" variant="outline" size="sm" className="wb-tool h-8" onClick={addKeyterm}>
              <RiAddLine size={14} className="h-3.5 w-3.5" />
              添加
            </Button>
          </div>
        </div>
      ) : (
        <p className="py-1 text-[11px] text-muted-foreground">点击分组设为默认并编辑</p>
      )}
    </div>
  );
};
