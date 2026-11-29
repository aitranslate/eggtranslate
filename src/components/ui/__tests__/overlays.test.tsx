/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogTitle, Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui';

describe('overlay primitives', () => {
  it('renders an alert dialog with cancel action', () => {
    render(
      <AlertDialog defaultOpen>
        <AlertDialogContent>
          <AlertDialogTitle>删除文件？</AlertDialogTitle>
          <AlertDialogDescription>此操作无法撤销。</AlertDialogDescription>
          <AlertDialogCancel>取消</AlertDialogCancel>
        </AlertDialogContent>
      </AlertDialog>
    );
    expect(screen.getByRole('alertdialog')).toBeTruthy();
    expect(screen.getByRole('button', { name: '取消' })).toBeTruthy();
  });

  it('renders a sheet with an accessible title', () => {
    render(
      <Sheet defaultOpen>
        <SheetContent>
          <SheetTitle>设置</SheetTitle>
          <SheetDescription>配置翻译服务。</SheetDescription>
        </SheetContent>
      </Sheet>
    );
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getByText('设置')).toBeTruthy();
  });
});
