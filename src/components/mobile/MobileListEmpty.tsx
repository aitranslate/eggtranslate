/**
 * 列表空态：未配置 / 已配置共用一块面，不再叠 banner + hero + 「暂无项目」。
 */

import { RiSettings3Line, RiSparklingLine, RiUploadLine } from '@remixicon/react';
import { Button } from '@/components/ui';

interface MobileListEmptyProps {
  isConfigured: boolean;
  sampleLoading: boolean;
  onConfigure: () => void;
  onImport: () => void;
  onSample: () => void;
}

export function MobileListEmpty({
  isConfigured,
  sampleLoading,
  onConfigure,
  onImport,
  onSample,
}: MobileListEmptyProps) {
  return (
    <div className="m-empty">
      <h2 className="m-empty-title">
        {isConfigured ? '导入文件开始' : '先配置翻译 API'}
      </h2>
      <p className="m-empty-desc">
        {isConfigured
          ? '导入字幕或音视频，也可以先试用示例字幕'
          : '配好之后即可导入并翻译。也可以先试用示例看看界面'}
      </p>

      {isConfigured ? (
        <>
          <Button type="button" className="m-hero-primary h-12 rounded-lg text-[15px]" onClick={onImport}>
            <RiUploadLine size={20} className="size-5" />
            导入文件
          </Button>
          <Button
            type="button"
            variant="outline"
            className="m-hero-secondary h-12 rounded-lg text-[15px]"
            onClick={onSample}
            disabled={sampleLoading}
          >
            <RiSparklingLine size={16} className="size-4" />
            {sampleLoading ? '导入中…' : '试用示例字幕'}
          </Button>
        </>
      ) : (
        <>
          <Button type="button" className="m-hero-primary h-12 rounded-lg text-[15px]" onClick={onConfigure}>
            <RiSettings3Line size={20} className="size-5" />
            配置 API
          </Button>
          <Button
            type="button"
            variant="outline"
            className="m-hero-secondary h-12 rounded-lg text-[15px]"
            onClick={onSample}
            disabled={sampleLoading}
          >
            <RiSparklingLine size={16} className="size-4" />
            {sampleLoading ? '导入中…' : '试用示例字幕'}
          </Button>
          <Button
            type="button"
            variant="outline"
            className="m-hero-secondary h-12 rounded-lg text-[15px]"
            onClick={onImport}
          >
            <RiUploadLine size={16} className="size-4" />
            导入文件
          </Button>
        </>
      )}
    </div>
  );
}
