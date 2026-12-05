import React, { useState, useEffect, useCallback, useRef, useLayoutEffect, useMemo, useId } from 'react';
import { createPortal } from 'react-dom';
import {
  RiArrowDownSLine,
  RiEyeLine,
  RiEyeOffLine,
  RiLoaderLine,
  RiRefreshLine,
} from '@remixicon/react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { collapseMotion } from '@/motion';
import toast from 'react-hot-toast';
import type { LlmProfile } from '@/types';
import { type LlmProviderId } from '@/constants/llmProviders';
import {
  listLlmModels,
  MODEL_KIND_LABEL,
  type LlmModelInfo,
} from '@/utils/listLlmModels';
import { toastError } from '@/utils/appToast';
import { Button, IconButton, Input, Label } from '@/components/ui';
import { ProviderPresetPicker } from './ProviderPresetPicker';
import { useTranslationConfigStore } from '@/stores/translationConfigStore';

interface ApiTestFormProps {
  profiles: LlmProfile[];
  /** 当前服务商 = activeProfile.id */
  activeProfile: LlmProfile;
  onSelectProvider: (id: LlmProviderId) => void;
  onUpdateActiveProfile: (patch: Partial<Omit<LlmProfile, 'id' | 'presetId'>>) => void;
}

export const ApiTestForm: React.FC<ApiTestFormProps> = ({
  profiles,
  activeProfile,
  onSelectProvider,
  onUpdateActiveProfile,
}) => {
  const [showApiKey, setShowApiKey] = useState(false);
  const fieldId = useId();
  const selectedId = (activeProfile.presetId || activeProfile.id) as LlmProviderId;

  const [endpointOpen, setEndpointOpen] = useState(
    selectedId === 'custom' || !activeProfile.baseURL
  );
  const reduceMotion = useReducedMotion();
  const collapse = collapseMotion(reduceMotion);

  const [chatModels, setChatModels] = useState<LlmModelInfo[]>([]);
  const [modelsLoading, setModelsLoading] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [filter, setFilter] = useState('');
  const [menuRect, setMenuRect] = useState<{
    left: number;
    width: number;
    top?: number;
    bottom?: number;
  } | null>(null);
  const pickerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const configuredIds = useMemo(() => {
    const s = new Set<string>();
    for (const p of profiles) {
      if (p.apiKey?.trim()) s.add(p.id);
    }
    return s;
  }, [profiles]);

  const updateMenuPosition = useCallback(() => {
    const el = inputRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const maxH = 192;
    const spaceBelow = window.innerHeight - r.bottom - 8;
    const openUp = spaceBelow < Math.min(maxH, 120) && r.top > spaceBelow;
    setMenuRect({
      left: r.left,
      width: r.width,
      ...(openUp
        ? { bottom: window.innerHeight - r.top + 4 }
        : { top: r.bottom + 4 }),
    });
  }, []);

  const cacheModelList = useTranslationConfigStore((state) => state.cacheModelList);

  useEffect(() => {
    const cached = useTranslationConfigStore.getState().cachedModelLists[activeProfile.id] ?? [];
    setChatModels(cached);
    setPickerOpen(false);
    setFilter('');
    setEndpointOpen(selectedId === 'custom' || !activeProfile.baseURL);
    setShowApiKey(false);
  }, [activeProfile.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useLayoutEffect(() => {
    if (!pickerOpen) {
      setMenuRect(null);
      return;
    }
    updateMenuPosition();
  }, [pickerOpen, filter, chatModels.length, updateMenuPosition]);

  useEffect(() => {
    if (!pickerOpen) return;
    const onDoc = (e: MouseEvent) => {
      const t = e.target as Node;
      if (pickerRef.current?.contains(t) || menuRef.current?.contains(t)) return;
      setPickerOpen(false);
      setFilter('');
    };
    const onReposition = () => updateMenuPosition();
    document.addEventListener('mousedown', onDoc);
    window.addEventListener('resize', onReposition);
    window.addEventListener('scroll', onReposition, true);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      window.removeEventListener('resize', onReposition);
      window.removeEventListener('scroll', onReposition, true);
    };
  }, [pickerOpen, updateMenuPosition]);

  const handleSelectProvider = (id: LlmProviderId) => {
    onSelectProvider(id);
  };

  const onFetchModels = useCallback(async () => {
    setModelsLoading(true);
    setEndpointOpen(true);
    try {
      const { chatModels: chats, excludedModels } = await listLlmModels(
        activeProfile.baseURL,
        activeProfile.apiKey
      );
      setChatModels(chats);
      cacheModelList(activeProfile.id, chats);

      if (chats.length === 0) {
        toastError(
          excludedModels.length > 0
            ? `返回 ${excludedModels.length} 个模型，但都是生图/视频等，请手填对话模型名`
            : '未解析到可用对话模型，请手填'
        );
        return;
      }

      setPickerOpen(true);
      toast.success(
        excludedModels.length > 0
          ? `已加载 ${chats.length} 个对话模型（已过滤 ${excludedModels.length} 个非对话）`
          : `已加载 ${chats.length} 个对话模型`
      );

      if (!activeProfile.model) {
        onUpdateActiveProfile({ model: chats[0].id });
      }
    } catch (err) {
      setChatModels([]);
      toastError(err instanceof Error ? err.message : '获取模型失败');
    } finally {
      setModelsLoading(false);
    }
  }, [activeProfile.baseURL, activeProfile.apiKey, activeProfile.model, activeProfile.id, onUpdateActiveProfile, cacheModelList]);

  const filteredModels = chatModels.filter((m) =>
    !filter.trim() ? true : m.id.toLowerCase().includes(filter.trim().toLowerCase())
  );

  const canFetch = Boolean(activeProfile.baseURL?.trim() && activeProfile.apiKey?.trim());

  const modelMenu =
    pickerOpen &&
    chatModels.length > 0 &&
    menuRect &&
    createPortal(
      <div
        ref={menuRef}
        role="listbox"
        aria-label="模型列表"
        onPointerDown={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
        style={{
          position: 'fixed',
          left: menuRect.left,
          width: menuRect.width,
          top: menuRect.top,
          bottom: menuRect.bottom,
          zIndex: 10000,
          // 设置抽屉是模态层，会把 body 的 pointer-events 设成 none。
          // 菜单 portal 到 body 后会继承这个值，点击穿透到抽屉里，
          // 被当成外部点击关掉列表，选项自己收不到事件。
          pointerEvents: 'auto',
        }}
        className="max-h-48 overflow-y-auto rounded-xl border border-border bg-popover text-popover-foreground shadow-xl"
      >
        {filteredModels.length === 0 ? (
          <p className="px-3 py-2 text-xs text-muted-foreground">无匹配模型，可继续手填</p>
        ) : (
          filteredModels.map((m) => {
            const active = m.id === activeProfile.model;
            return (
              <button
                key={m.id}
                type="button"
                role="option"
                aria-selected={active}
                onMouseDown={(e) => {
                  // 在 mousedown 里就写入。外部点击监听也在 mousedown，
                  // 若拖到 click，列表可能已经卸掉，选中不会发生。
                  e.preventDefault();
                  e.stopPropagation();
                  onUpdateActiveProfile({ model: m.id });
                  setPickerOpen(false);
                  setFilter('');
                }}
                className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm transition-colors ${
                  active ? 'bg-accent text-accent-foreground' : 'text-popover-foreground hover:bg-accent/50'
                }`}
              >
                <span className="truncate font-mono text-[13px]">{m.id}</span>
                <span className="shrink-0 rounded-full bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                  {MODEL_KIND_LABEL[m.kind]}
                </span>
              </button>
            );
          })
        )}
      </div>,
      document.body
    );

  return (
    <>
      {modelMenu}

      <ProviderPresetPicker
        selectedId={selectedId}
        activeModel={activeProfile.model}
        configuredIds={configuredIds}
        onSelect={handleSelectProvider}
      />

      <div className="md:col-span-2">
        <Label htmlFor={`${fieldId}-api-key`} className="mb-2 text-muted-foreground">API 密钥 *</Label>
        <div className="relative">
          <Input
            id={`${fieldId}-api-key`}
            type={showApiKey ? 'text' : 'password'}
            value={activeProfile.apiKey}
            onChange={(e) => onUpdateActiveProfile({ apiKey: e.target.value })}
            placeholder="粘贴 API Key…"
            autoComplete="off"
            className="pr-11"
          />
          <IconButton
            label={showApiKey ? '隐藏密钥' : '显示密钥'}
            onClick={() => setShowApiKey(!showApiKey)}
            className="absolute right-1 top-1/2 size-8 -translate-y-1/2 text-muted-foreground"
          >
            {showApiKey ? <RiEyeOffLine size={16} className="h-4 w-4" /> : <RiEyeLine size={16} className="h-4 w-4" />}
          </IconButton>
        </div>
      </div>

      <div className="md:col-span-2">
        <Button
          type="button"
          variant="ghost"
          onClick={() => setEndpointOpen((v) => !v)}
          className="h-auto justify-start gap-1.5 px-0 text-sm font-normal text-muted-foreground hover:bg-transparent hover:text-foreground"
          aria-expanded={endpointOpen}
        >
          <RiArrowDownSLine
            size={16}
            className={`w-4 h-4 transition-transform duration-200 ${endpointOpen ? 'rotate-0' : '-rotate-90'}`}
          />
          接口地址与模型
          {!endpointOpen && (
            <span className="max-w-[14rem] truncate text-xs font-normal text-muted-foreground sm:max-w-xs">
              · {activeProfile.model || '未设模型'}
            </span>
          )}
        </Button>

        <AnimatePresence initial={false}>
          {endpointOpen && (
            <motion.div {...collapse} className="overflow-hidden">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3">
                <div>
                  <Label htmlFor={`${fieldId}-base-url`} className="mb-2 text-muted-foreground">Base URL</Label>
                  <Input
                    id={`${fieldId}-base-url`}
                    value={activeProfile.baseURL}
                    onChange={(e) => onUpdateActiveProfile({ baseURL: e.target.value })}
                    placeholder="https://api.example.com/v1"
                  />
                </div>

                <div ref={pickerRef} className="relative">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <Label htmlFor={`${fieldId}-model`} className="text-muted-foreground">模型</Label>
                    <Button
                      type="button"
                      variant="link"
                      onClick={onFetchModels}
                      disabled={!canFetch || modelsLoading}
                      className="h-auto gap-1 p-0 text-xs text-foreground no-underline hover:underline"
                    >
                      {modelsLoading ? (
                        <RiLoaderLine size={14} className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <RiRefreshLine size={14} className="h-3.5 w-3.5" />
                      )}
                      {modelsLoading ? '获取中…' : '获取模型'}
                    </Button>
                  </div>

                  <div ref={inputRef} className="relative">
                    <Input
                      id={`${fieldId}-model`}
                      value={activeProfile.model}
                      onChange={(e) => {
                        const val = e.target.value;
                        onUpdateActiveProfile({ model: val });
                        if (pickerOpen) setFilter(val);
                      }}
                      onFocus={() => {
                        if (chatModels.length > 0) {
                          setPickerOpen(true);
                          setFilter(activeProfile.model || '');
                        }
                      }}
                      placeholder={
                        chatModels.length > 0 ? '搜索或手填模型名' : '手填模型名，或点获取模型'
                      }
                      className="pr-10"
                      autoComplete="off"
                    />
                    {chatModels.length > 0 && (
                      <IconButton
                        label="打开模型列表"
                        onClick={() => {
                          const willOpen = !pickerOpen;
                          setPickerOpen(willOpen);
                          setFilter(willOpen ? (activeProfile.model || '') : '');
                        }}
                        className="absolute right-1 top-1/2 size-8 -translate-y-1/2 text-muted-foreground"
                      >
                        <RiArrowDownSLine
                          size={16}
                          className={`h-4 w-4 transition-transform ${pickerOpen ? 'rotate-180' : ''}`}
                        />
                      </IconButton>
                    )}
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </>
  );
};
