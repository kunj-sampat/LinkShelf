import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest/35 focus-visible:ring-offset-1 focus-visible:ring-offset-paper disabled:pointer-events-none disabled:opacity-50 cursor-pointer select-none',
  {
    variants: {
      variant: {
        default: 'bg-forest text-paper hover:bg-forest-hover shadow-xs',
        secondary:
          'bg-surface-muted text-ink hover:bg-border/70 border border-border',
        outline:
          'bg-surface text-ink border border-border hover:bg-surface-muted/70 hover:border-border-strong',
        ghost: 'text-ink-secondary hover:bg-surface-muted hover:text-ink',
        soft: 'bg-forest-soft text-forest border border-forest-border hover:bg-forest-soft/80',
        destructive:
          'bg-danger text-white hover:bg-danger/90 shadow-xs',
        'destructive-ghost':
          'text-danger hover:bg-danger-soft/70',
      },
      size: {
        default: 'h-9 px-3.5 py-2',
        sm: 'h-8 px-2.5 text-xs rounded-md',
        xs: 'h-7 px-2 text-xs rounded-md',
        lg: 'h-10 px-4 text-sm',
        icon: 'h-8 w-8 rounded-md',
        'icon-sm': 'h-7 w-7 rounded-md',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  }
);
Button.displayName = 'Button';
