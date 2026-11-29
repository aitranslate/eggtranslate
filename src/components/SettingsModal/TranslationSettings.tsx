import React, { useId, useState } from 'react';
import { RiArrowDownSLine } from '@remixicon/react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { collapseMotion } from '@/motion';
import type { LlmProfile, TranslationConfig } from '@/types';
import type { LlmProviderId } from '@/constants/llmProviders';
import { LanguageSelector } from './LanguageSelector';
import { ApiTestForm } from './ApiTestForm';
import { SettingsHint } from '../SettingsHint';
import { getActiveProfile, getEffectiveTranslationConfig, isAdvancedParamsLocked } from '@/utils/llmProfiles';
import { Button, Input, Label } from '@/components/ui';
import { cn } from '@/lib/utils';

type TranslationSettingsSection = 'all' | 'provider' | 'language' | 'params';

interface TranslationSettingsProps {
  config: TranslationConfig;
  onConfigChange: (
    field: keyof TranslationConfig,
    value: TranslationConfig[keyof TranslationConfig]
  ) => void;
  onSelectProvider: (id: LlmProviderId) => void;
  onUpdateActiveProfile: (patch: Partial<Omit<LlmProfile, 'id' | 'presetId'>>) => void;
  /** 工作台卡片分区时只渲染一块；默认 all */
  sections?: TranslationSettingsSection;
  /** 参数区更紧凑、默认折叠高级说明 */
  compactParams?: boolean;
}

/** 方案 A：白底细边，focus 不换底 */
const inputClass =
  'h-10 rounded-[10px] bg-card px-2.5 text-sm shadow-none hover:border-input focus-visible:border-ring';

export const TranslationSettings: React.FC<TranslationSettingsProps> = ({
  config,
  onConfigChange,
  onSelectProvider,
  onUpdateActiveProfile,
  sections = 'all',
  compactParams = false,
}) => {
  const [paramsOpen, setParamsOpen] = useState(sections === 'params' && !compactParams);
  const reduceMotion = useReducedMotion();
  const collapse = collapseMotion(reduceMotion);
  const activeProfile = getActiveProfile(config);
  const effectiveConfig = getEffectiveTranslationConfig(config);
  const paramsLocked = isAdvancedParamsLocked(config);
  const showHeadings = sections === 'all';
  const showProvider = sections === 'all' || sections === 'provider';
  const showLanguage = sections === 'all' || sections === 'language';
  const showParams = sections === 'all' || sections === 'params';

  return (
    <>
      {showProvider && (
        <div className="space-y-3">
          {showHeadings && (
            <>
              <h3 className="text-base font-semibold tracking-tight text-foreground">翻译服务</h3>
              <p className="text-xs text-muted-foreground">点选服务商即切换；每家各自保存 Key，URL/模型可改</p>
            </>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <ApiTestForm
              profiles={config.profiles}
              activeProfile={activeProfile}
              onSelectProvider={onSelectProvider}
              onUpdateActiveProfile={onUpdateActiveProfile}
            />
          </div>
        </div>
      )}

      {showLanguage && (
        <div className="space-y-3">
          {showHeadings && (
            <>
              <h3 className="text-base font-semibold tracking-tight text-foreground">语言配置</h3>
              <SettingsHint>选择字幕的源语言和翻译输出的目标语言。</SettingsHint>
            </>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <LanguageSelector
              label="源语言"
              value={config.sourceLanguage}
              onChange={(value) => onConfigChange('sourceLanguage', value)}
            />
            <LanguageSelector
              label="目标语言"
              value={config.targetLanguage}
              onChange={(value) => onConfigChange('targetLanguage', value)}
            />
          </div>
        </div>
      )}

      {showParams && (
        <div className="space-y-2">
          {sections === 'params' && compactParams ? (
            <div className="space-y-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setParamsOpen((v) => !v)}
                className="h-auto w-full justify-start gap-1.5 px-0 text-[11.5px] font-normal text-muted-foreground hover:bg-transparent hover:text-foreground"
                aria-expanded={paramsOpen}
              >
                <RiArrowDownSLine
                  size={14}
                  className={cn(
                    'h-3.5 w-3.5 shrink-0 transition-transform duration-200',
                    paramsOpen ? 'rotate-0' : '-rotate-90'
                  )}
                />
                <span>
                  上下文 {effectiveConfig.contextBefore}/{effectiveConfig.contextAfter} · 批次{' '}
                  {effectiveConfig.batchSize} · 并发 {effectiveConfig.threadCount}
                  {effectiveConfig.rpm ? ` · RPM ${effectiveConfig.rpm}` : ''}
                </span>
              </Button>
              <AnimatePresence initial={false}>
                {paramsOpen && (
                  <motion.div {...collapse} className="overflow-hidden">
                    <ParamsFields config={effectiveConfig} locked={paramsLocked} onConfigChange={onConfigChange} inputClass={inputClass} compact />
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          ) : sections === 'params' ? (
            <div className="space-y-3">
              <ParamsFields config={effectiveConfig} locked={paramsLocked} onConfigChange={onConfigChange} inputClass={inputClass} />
            </div>
          ) : (
            <>
              <Button
                type="button"
                variant="ghost"
                onClick={() => setParamsOpen((v) => !v)}
                className="h-auto w-full justify-start gap-1.5 px-0 font-normal hover:bg-transparent"
                aria-expanded={paramsOpen}
              >
                <RiArrowDownSLine
                  size={16}
                  className={cn(
                    'h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200',
                    paramsOpen ? 'rotate-0' : '-rotate-90'
                  )}
                />
                <h3 className="text-base font-semibold tracking-tight text-foreground">翻译参数</h3>
                {!paramsOpen && (
                  <span className="ml-1 text-xs font-normal text-muted-foreground">
                    上下文 {effectiveConfig.contextBefore}/{effectiveConfig.contextAfter} · 批次{' '}
                    {effectiveConfig.batchSize} · 并发 {effectiveConfig.threadCount}
                  </span>
                )}
              </Button>

              <AnimatePresence initial={false}>
                {paramsOpen && (
                  <motion.div {...collapse} className="overflow-hidden">
                    <div className="space-y-3 pt-1">
                      <ParamsFields config={effectiveConfig} locked={paramsLocked} onConfigChange={onConfigChange} inputClass={inputClass} />
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </>
          )}
        </div>
      )}
    </>
  );
};

function ParamsFields({
  config,
  locked = false,
  onConfigChange,
  inputClass,
  compact = false,
}: {
  config: TranslationConfig;
  locked?: boolean;
  onConfigChange: TranslationSettingsProps['onConfigChange'];
  inputClass: string;
  compact?: boolean;
}) {
  const id = useId();
  const labelCls = compact
    ? 'mb-1 block text-[10.5px] font-medium text-muted-foreground'
    : 'mb-1.5 block text-xs font-medium text-muted-foreground';
  const disabledTitle = locked ? 'Index 免费服务商已锁定该参数' : undefined;
  return (
    <>
      {locked && (
        <p className={compact ? 'text-[10.5px] text-muted-foreground' : 'text-[11.5px] text-muted-foreground'}>
          Index 免费服务商已锁定实测最优参数，切换到其他服务商后可自行调整。
        </p>
      )}
      <div className={cn('grid grid-cols-2 md:grid-cols-4', compact ? 'gap-2' : 'gap-3')}>
        <div>
          <Label htmlFor={`${id}-context-before`} className={labelCls}>前置上下文</Label>
          <Input
            id={`${id}-context-before`}
            type="number"
            min="0"
            max="10"
            value={config.contextBefore}
            onChange={(e) => onConfigChange('contextBefore', parseInt(e.target.value))}
            className={inputClass}
            disabled={locked}
            title={disabledTitle}
          />
        </div>
        <div>
          <Label htmlFor={`${id}-context-after`} className={labelCls}>后置上下文</Label>
          <Input
            id={`${id}-context-after`}
            type="number"
            min="0"
            max="10"
            value={config.contextAfter}
            onChange={(e) => onConfigChange('contextAfter', parseInt(e.target.value))}
            className={inputClass}
            disabled={locked}
            title={disabledTitle}
          />
        </div>
        <div>
          <Label htmlFor={`${id}-batch-size`} className={labelCls}>批次大小</Label>
          <Input
            id={`${id}-batch-size`}
            type="number"
            min="1"
            max="50"
            value={config.batchSize}
            onChange={(e) => onConfigChange('batchSize', parseInt(e.target.value))}
            className={inputClass}
            disabled={locked}
            title={disabledTitle}
          />
        </div>
        <div>
          <Label htmlFor={`${id}-thread-count`} className={labelCls}>LLM 并发</Label>
          <Input
            id={`${id}-thread-count`}
            type="number"
            min="1"
            max="10"
            value={config.threadCount}
            onChange={(e) => onConfigChange('threadCount', parseInt(e.target.value))}
            className={inputClass}
            title={locked ? disabledTitle : '批译并发数'}
            aria-label="LLM 并发，批译并发数"
            disabled={locked}
          />
        </div>
      </div>

      <div className={cn('grid grid-cols-1 md:grid-cols-2', compact ? 'mt-2 gap-2' : 'gap-3')}>
        <div>
          <Label htmlFor={`${id}-rpm`} className={labelCls}>RPM 限制</Label>
          <Input
            id={`${id}-rpm`}
            type="number"
            min="0"
            max="1000"
            placeholder="不限制"
            value={config.rpm || ''}
            onChange={(e) =>
              onConfigChange('rpm', e.target.value === '' ? 0 : parseInt(e.target.value))
            }
            className={inputClass}
            disabled={locked}
            title={disabledTitle}
          />
        </div>
      </div>
    </>
  );
}
