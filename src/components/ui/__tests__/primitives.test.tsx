/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { RiAddLine } from '@remixicon/react';
import { Button, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, IconButton, Input } from '@/components/ui';

describe('UI primitives', () => {
  it('applies shadcn button variants and forwards native props', () => {
    render(<Button variant="outline" size="sm" disabled>保存</Button>);
    const button = screen.getByRole('button', { name: '保存' });
    expect(button.className).toContain('border-input');
    expect(button.className).toContain('h-8');
    expect(button.getAttribute('type')).toBe('button');
    expect(button.hasAttribute('disabled')).toBe(true);
  });

  it('renders an accessible icon button with a tooltip label', () => {
    const onClick = vi.fn();
    render(<IconButton label="添加任务" onClick={onClick}><RiAddLine size={18} /></IconButton>);
    const button = screen.getByRole('button', { name: '添加任务' });
    expect(button.getAttribute('title')).toBe('添加任务');
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('forwards input props and invalid state styling', () => {
    render(<Input aria-label="API 密钥" aria-invalid placeholder="请输入" />);
    const input = screen.getByLabelText('API 密钥');
    expect(input.getAttribute('placeholder')).toBe('请输入');
    expect(input.className).toContain('aria-invalid:border-destructive');
  });

  it('forwards button refs in React 18', () => {
    const ref = React.createRef<HTMLButtonElement>();
    render(<Button ref={ref}>导出</Button>);
    expect(ref.current).toBe(screen.getByRole('button', { name: '导出' }));
  });

  it('opens and closes an accessible dialog', () => {
    render(
      <Dialog defaultOpen>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>确认导出</DialogTitle>
            <DialogDescription>选择导出格式后继续。</DialogDescription>
          </DialogHeader>
        </DialogContent>
      </Dialog>
    );
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getByText('确认导出')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
