import React, { useState, useCallback, useMemo, useRef, useEffect } from 'react';
import { useTermsStore } from '@/stores/termsStore';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { collapseMotion } from '@/motion';
import { RiAddLine, RiDeleteBinLine, RiCloseLine, RiUploadLine, RiDownloadLine, RiSearchLine } from '@remixicon/react';
import toast from 'react-hot-toast';
import { ConfirmDialog } from './ConfirmDialog';
import { downloadTextFile } from '@/utils/fileExport';
import { useErrorHandler } from '@/hooks/useErrorHandler';
import { playAppSound } from '@/utils/appSound';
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
  Textarea,
} from '@/components/ui';
import type { Term } from '@/types';

/** 内联输入按内容伸缩的最小宽度（字符数） */
function inlineSize(value: string, min = 2, max = 28): number {
  const len = value.trim().length || value.length;
  return Math.min(max, Math.max(min, len + 1));
}

interface TermsManagerProps {
  isOpen?: boolean;
  onClose?: () => void;
  variant?: 'panel' | 'modal';
}

export const TermsManager: React.FC<TermsManagerProps> = ({
  isOpen = true,
  onClose,
  variant = 'panel',
}) => {
  const terms = useTermsStore((state) => state.terms);
  const addTerm = useTermsStore((state) => state.addTerm);
  const deleteTerm = useTermsStore((state) => state.deleteTerm);
  const updateTerm = useTermsStore((state) => state.updateTerm);
  const clearTerms = useTermsStore((state) => state.clearTerms);
  const saveTerms = useTermsStore((state) => state.saveTerms);

  const importTerms = useCallback(async (termsText: string) => {
    const lines = termsText.split('\n').filter(line => line.trim());
    const newTerms: Term[] = [];
    const lineRegex = /^(.+?)[:：]\s*(.+?)(?:\s*\[(.+)\])?$/;

    for (const line of lines) {
      const match = line.match(lineRegex);
      if (match) {
        newTerms.push({
          original: match[1].trim(),
          translation: match[2].trim(),
          notes: match[3]?.trim()
        });
      }
    }

    await saveTerms(newTerms);
    toast.success('术语导入成功');
  }, [saveTerms]);

  const exportTerms = useCallback(() => {
    return terms.map(term => {
      if (term.notes) {
        return `${term.original}: ${term.translation} [${term.notes}]`;
      }
      return `${term.original}: ${term.translation}`;
    }).join('\n');
  }, [terms]);

  const { handleError } = useErrorHandler();
  const reduceMotion = useReducedMotion();
  const importCollapse = collapseMotion(reduceMotion);

  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editOriginal, setEditOriginal] = useState('');
  const [editTranslation, setEditTranslation] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [newOriginal, setNewOriginal] = useState('');
  const [newTranslation, setNewTranslation] = useState('');
  const [newNotes, setNewNotes] = useState('');
  const [importText, setImportText] = useState('');
  const [showImport, setShowImport] = useState(false);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  const onAddTerm = useCallback(async () => {
    if (!newOriginal.trim() || !newTranslation.trim()) {
      toast.error('请输入原文和译文');
      return;
    }

    try {
      await addTerm({
        original: newOriginal.trim(),
        translation: newTranslation.trim(),
        notes: newNotes.trim() || undefined
      });
      setNewOriginal('');
      setNewTranslation('');
      setNewNotes('');
      toast.success('术语添加成功');
    } catch (error) {
      handleError(error, {
        context: { operation: '添加术语' }
      });
    }
  }, [newOriginal, newTranslation, newNotes, addTerm, handleError]);

  const onRemoveTerm = useCallback(async (index: number) => {
    try {
      await deleteTerm(index);
      playAppSound('delete');
      toast.success('术语已删除');
    } catch (error) {
      handleError(error, {
        context: { operation: '删除术语' }
      });
    }
  }, [deleteTerm, handleError]);

  const editDraftRef = useRef({
    index: null as number | null,
    original: '',
    translation: '',
    notes: '',
  });
  const skipBlurSaveRef = useRef(false);
  const editOriginalRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    editDraftRef.current = {
      index: editingIndex,
      original: editOriginal,
      translation: editTranslation,
      notes: editNotes,
    };
  }, [editingIndex, editOriginal, editTranslation, editNotes]);

  useEffect(() => {
    if (editingIndex === null) return;
    const el = editOriginalRef.current?.querySelector('input');
    if (!el) return;
    el.focus();
    const len = el.value.length;
    el.setSelectionRange(len, len);
  }, [editingIndex]);

  const onStartEdit = useCallback((index: number) => {
    setEditingIndex(index);
    setEditOriginal(terms[index].original);
    setEditTranslation(terms[index].translation);
    setEditNotes(terms[index].notes || '');
  }, [terms]);

  const onCancelEdit = useCallback(() => {
    skipBlurSaveRef.current = true;
    setEditingIndex(null);
    setEditOriginal('');
    setEditTranslation('');
    setEditNotes('');
  }, []);

  const onSaveEdit = useCallback(async () => {
    const draft = editDraftRef.current;
    if (draft.index === null) return;

    const original = draft.original.trim();
    const translation = draft.translation.trim();
    const notes = draft.notes.trim();

    if (!original || !translation) {
      toast.error('请输入原文和译文');
      return;
    }

    const prev = terms[draft.index];
    const unchanged =
      prev &&
      prev.original === original &&
      prev.translation === translation &&
      (prev.notes || '') === notes;

    if (unchanged) {
      setEditingIndex(null);
      setEditOriginal('');
      setEditTranslation('');
      setEditNotes('');
      return;
    }

    try {
      await updateTerm(draft.index, {
        original,
        translation,
        notes: notes || undefined,
      });
      setEditingIndex(null);
      setEditOriginal('');
      setEditTranslation('');
      setEditNotes('');
    } catch (error) {
      handleError(error, {
        context: { operation: '更新术语' }
      });
    }
  }, [terms, updateTerm, handleError]);

  const onEditKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onCancelEdit();
        return;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        skipBlurSaveRef.current = true;
        void onSaveEdit();
      }
    },
    [onCancelEdit, onSaveEdit]
  );

  const onEditBlur = useCallback(
    (e: React.FocusEvent) => {
      const next = e.relatedTarget as Node | null;
      const root = e.currentTarget.closest('.wb-term-chip');
      if (root && next && root.contains(next)) return;
      if (skipBlurSaveRef.current) {
        skipBlurSaveRef.current = false;
        return;
      }
      requestAnimationFrame(() => {
        if (skipBlurSaveRef.current) {
          skipBlurSaveRef.current = false;
          return;
        }
        void onSaveEdit();
      });
    },
    [onSaveEdit]
  );

  const onImport = useCallback(async () => {
    if (!importText.trim()) {
      toast.error('请输入要导入的术语');
      return;
    }

    try {
      await importTerms(importText.trim());
      setImportText('');
      setShowImport(false);
    } catch (error) {
      handleError(error, {
        context: { operation: '导入术语' }
      });
    }
  }, [importText, importTerms, handleError]);

  const onExport = useCallback(() => {
    const content = exportTerms();
    if (!content) {
      toast.error('没有可导出的术语');
      return;
    }

    downloadTextFile(content, 'terms.txt');
    toast.success('术语导出成功');
  }, [exportTerms]);

  /** 保留原始 store 下标，避免搜索过滤后编辑/删除打错行 */
  const filteredTerms = useMemo(() => {
    const items = terms.map((term, index) => ({ term, index }));
    if (!searchTerm.trim()) return items;

    const searchLower = searchTerm.toLowerCase();
    return items.filter(({ term }) =>
      term.original.toLowerCase().includes(searchLower) ||
      term.translation.toLowerCase().includes(searchLower) ||
      (term.notes || '').toLowerCase().includes(searchLower)
    );
  }, [terms, searchTerm]);

  const onClearAll = useCallback(async () => {
    if (terms.length === 0) return;
    setShowClearConfirm(true);
  }, [terms.length]);

  const handleConfirmClear = useCallback(async () => {
    try {
      await clearTerms();
      playAppSound('delete');
      toast.success('已清空所有术语');
    } catch (error) {
      handleError(error, {
        context: { operation: '清空术语' }
      });
    } finally {
      setShowClearConfirm(false);
    }
  }, [clearTerms, handleError]);

  if (variant === 'modal' && !isOpen) return null;

  const body = (
    <>
      <div className={variant === 'panel' ? 'wb-panel-header' : 'flex items-center justify-between gap-4 border-b pb-4'}>
        <div className="flex min-w-0 items-center gap-2.5">
          {variant === 'modal' ? (
            <DialogTitle asChild>
              <h2 className="text-base font-semibold tracking-tight">术语</h2>
            </DialogTitle>
          ) : (
            <h2 className="wb-panel-title">术语</h2>
          )}
          <Badge variant="secondary" className="wb-panel-chip rounded-md px-1.5 py-0 text-xs tabular-nums">
            {terms.length}
          </Badge>
        </div>
        {variant === 'modal' && onClose && (
          <DialogClose asChild>
            <Button type="button" variant="outline" size="sm">关闭</Button>
          </DialogClose>
        )}
      </div>

      <div className={variant === 'panel' ? 'wb-panel-body is-sheet' : 'flex-1 overflow-hidden'}>
        <Card className="wb-glossary-shell min-h-0 flex-1 gap-0 overflow-hidden rounded-lg border-border bg-card py-0 shadow-none">
          <div className="wb-glossary-toolbar gap-2 px-4 py-3">
            <div className="wb-search min-w-40 max-w-sm">
              <RiSearchLine size={14} aria-hidden />
              <Input
                type="text"
                placeholder="搜索词条…"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="h-8 rounded-md border-input bg-background pl-8 text-sm shadow-none focus-visible:ring-1"
              />
            </div>
            <div className="wb-tool-row wb-toolbar-end gap-1.5">
              <Button type="button" variant="outline" size="sm" className="wb-tool" onClick={() => setShowImport(!showImport)}>
                <RiUploadLine size={14} className="h-3.5 w-3.5" />
                导入
              </Button>
              <Button type="button" variant="outline" size="sm" className="wb-tool" onClick={onExport} disabled={terms.length === 0}>
                <RiDownloadLine size={14} className="h-3.5 w-3.5" />
                导出
              </Button>
              <Button type="button" variant="ghost" size="sm" className="wb-tool danger text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={onClearAll} disabled={terms.length === 0}>
                <RiDeleteBinLine size={14} className="h-3.5 w-3.5" />
                清空
              </Button>
            </div>
          </div>

          <AnimatePresence>
            {showImport && (
              <motion.div
                {...importCollapse}
                className="overflow-hidden border-b border-border"
              >
                <div className="space-y-2.5 bg-muted/40 p-4">
                  <Textarea
                    placeholder={'每行一条：原文: 译文 [备注]\n例：LLM: 大语言模型 [技术]'}
                    value={importText}
                    onChange={(e) => setImportText(e.target.value)}
                    rows={4}
                    className="wb-import-area w-full resize-y border-input bg-background text-sm shadow-none focus-visible:ring-1"
                  />
                  <div className="wb-tool-row gap-2">
                    <Button type="button" size="sm" className="wb-tool primary" onClick={onImport}>确认导入</Button>
                    <Button type="button" variant="outline" size="sm" className="wb-tool" onClick={() => setShowImport(false)}>取消</Button>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <div className="wb-glossary-add gap-2 border-border px-4 py-3">
            <Input
              className="wb-glossary-field h-8 rounded-md border-input bg-background px-2.5 text-sm shadow-none focus-visible:ring-1"
              placeholder="原文"
              value={newOriginal}
              onChange={(e) => setNewOriginal(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && onAddTerm()}
              aria-label="原文"
            />
            <Input
              className="wb-glossary-field h-8 rounded-md border-input bg-background px-2.5 text-sm shadow-none focus-visible:ring-1"
              placeholder="译文"
              value={newTranslation}
              onChange={(e) => setNewTranslation(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && onAddTerm()}
              aria-label="译文"
            />
            <Input
              className="wb-glossary-field h-8 rounded-md border-input bg-background px-2.5 text-sm shadow-none focus-visible:ring-1"
              placeholder="备注（可选）"
              value={newNotes}
              onChange={(e) => setNewNotes(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && onAddTerm()}
              aria-label="备注（可选）"
            />
            <Button type="button" size="sm" className="wb-tool wb-glossary-add-btn" onClick={onAddTerm}>
              <RiAddLine size={14} className="h-3.5 w-3.5" />
              添加
            </Button>
          </div>

          <div className="wb-glossary-scroll">
            {filteredTerms.length === 0 ? (
              <div className="wb-empty px-4 py-10 text-sm text-muted-foreground">
                {searchTerm ? '没有匹配词条' : '暂无术语，在上方添加或导入'}
              </div>
            ) : (
              <div className="wb-term-cloud gap-2 p-4" role="list" aria-label="术语标签">
                {filteredTerms.map(({ term, index }) =>
                  editingIndex === index ? (
                    <div
                      key={`edit-${index}`}
                      className="wb-term-chip is-editing rounded-md border-input bg-muted/40 shadow-none"
                      role="listitem"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div ref={editOriginalRef} className="contents">
                      <Input
                        className="wb-term-inline wb-term-src h-auto w-auto rounded-sm border-0 bg-transparent px-0.5 text-[13px] shadow-none focus-visible:ring-1"
                        value={editOriginal}
                        onChange={(e) => setEditOriginal(e.target.value)}
                        onKeyDown={onEditKeyDown}
                        onBlur={onEditBlur}
                        size={inlineSize(editOriginal, 3)}
                        placeholder="原文"
                        aria-label="原文"
                        spellCheck={false}
                      />
                      </div>
                      <span className="wb-term-arrow" aria-hidden>
                        →
                      </span>
                      <Input
                        className="wb-term-inline wb-term-dst h-auto w-auto rounded-sm border-0 bg-transparent px-0.5 text-[13px] shadow-none focus-visible:ring-1"
                        value={editTranslation}
                        onChange={(e) => setEditTranslation(e.target.value)}
                        onKeyDown={onEditKeyDown}
                        onBlur={onEditBlur}
                        size={inlineSize(editTranslation, 3)}
                        placeholder="译文"
                        aria-label="译文"
                        spellCheck={false}
                      />
                      <Input
                        className="wb-term-inline wb-term-note h-auto w-auto rounded-sm border-0 bg-transparent px-1.5 text-[11px] shadow-none focus-visible:ring-1"
                        value={editNotes}
                        onChange={(e) => setEditNotes(e.target.value)}
                        onKeyDown={onEditKeyDown}
                        onBlur={onEditBlur}
                        size={inlineSize(editNotes || '备注', 2, 16)}
                        placeholder="备注"
                        aria-label="备注（可选）"
                        spellCheck={false}
                      />
                    </div>
                  ) : (
                    <div
                      key={`${term.original}-${index}`}
                      className="wb-term-chip gap-1 rounded-md border-border bg-muted/50 py-0.5 pl-2 pr-1 shadow-none hover:bg-muted"
                      role="listitem"
                      title={
                        term.notes
                          ? `${term.original} → ${term.translation}\n${term.notes}`
                          : `${term.original} → ${term.translation}`
                      }
                    >
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="wb-term-chip-main h-auto min-w-0 flex-1 justify-start gap-1 rounded-sm px-0 py-0 text-xs font-normal shadow-none hover:bg-transparent"
                        onClick={() => onStartEdit(index)}
                      >
                        <span className="wb-term-src text-[13px] font-medium text-foreground">{term.original}</span>
                        <span className="wb-term-arrow text-muted-foreground" aria-hidden>
                          →
                        </span>
                        <span className="wb-term-dst text-[13px] font-medium text-foreground">{term.translation}</span>
                        {term.notes ? (
                          <span className="wb-term-note bg-muted px-1.5 text-[11px] text-muted-foreground">{term.notes}</span>
                        ) : null}
                      </Button>
                      <IconButton
                        label={`删除 ${term.original}`}
                        title="删除"
                        size="sm"
                        className="wb-term-chip-x size-6 rounded-sm text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                        onClick={() => onRemoveTerm(index)}
                      >
                        <RiCloseLine size={12} className="h-3 w-3" />
                      </IconButton>
                    </div>
                  )
                )}
              </div>
            )}
          </div>
        </Card>
      </div>
    </>
  );

  const dialog = (
    <ConfirmDialog
      isOpen={showClearConfirm}
      onClose={() => setShowClearConfirm(false)}
      onConfirm={handleConfirmClear}
      title="清空术语？"
      message={`将删除全部 ${terms.length} 个词条，且不可恢复。`}
      confirmText="清空"
      tone="danger"
    />
  );

  if (variant === 'panel') {
    return (
      <div className="wb-panel">
        {body}
        {dialog}
      </div>
    );
  }

  return (
    <>
      <Dialog
        open={isOpen}
        modal={!showClearConfirm}
        onOpenChange={(open) => {
          if (!open) onClose?.();
        }}
      >
        <DialogContent
          showCloseButton={false}
          aria-describedby={undefined}
          onInteractOutside={(event) => {
            if (showClearConfirm) event.preventDefault();
          }}
          className="flex max-h-[90vh] flex-col gap-4 overflow-hidden rounded-xl border-border bg-card p-5 text-card-foreground shadow-lg sm:max-w-[680px]"
        >
          {body}
        </DialogContent>
      </Dialog>
      {dialog}
    </>
  );
};
