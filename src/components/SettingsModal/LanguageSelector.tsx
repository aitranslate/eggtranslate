import React, { useId, useMemo } from 'react';
import { LANGUAGE_OPTIONS, normalizeLangValue } from '@/constants/languages';
import { Label, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui';

interface LanguageSelectorProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  className?: string;
}

export const LanguageSelector: React.FC<LanguageSelectorProps> = ({
  label,
  value,
  onChange,
  className = '',
}) => {
  const id = useId();
  const selectValue = useMemo(() => normalizeLangValue(value), [value]);

  return (
    <div className={className}>
      <Label htmlFor={id} className="mb-1.5 block text-[13px] text-muted-foreground">
        {label}
      </Label>
      <Select value={selectValue} onValueChange={onChange}>
        <SelectTrigger id={id} aria-label={label} className="h-10 w-full bg-card text-foreground shadow-none">
          <SelectValue />
        </SelectTrigger>
        <SelectContent className="z-[10000] min-w-[var(--radix-select-trigger-width)]">
          {LANGUAGE_OPTIONS.map((lang) => (
            <SelectItem key={lang.value} value={lang.value}>
              {lang.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
};
