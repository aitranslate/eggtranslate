import * as React from 'react';
import { Button, type buttonVariants } from './Button';
import type { VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

type IconButtonProps = Omit<React.ComponentProps<typeof Button>, 'children' | 'size'> &
  Pick<VariantProps<typeof buttonVariants>, 'variant'> & {
    label: string;
    size?: 'sm' | 'default' | 'lg' | 'icon';
    children: React.ReactNode;
  };

const IconButton = React.forwardRef<HTMLButtonElement, IconButtonProps>(
  ({ label, size = 'icon', variant = 'ghost', className, children, ...props }, ref) => (
    <Button
      ref={ref}
      type="button"
      variant={variant}
      size={size}
      aria-label={label}
      title={label}
      className={cn(size === 'sm' && 'size-8', size === 'lg' && 'size-10', className)}
      {...props}
    >
      {children}
    </Button>
  )
);

IconButton.displayName = 'IconButton';

export { IconButton };
