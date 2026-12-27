import type { ButtonHTMLAttributes, ReactNode } from 'react';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  children: ReactNode;
}

const VARIANT_CLASSES: Record<NonNullable<ButtonProps['variant']>, string> = {
  primary:
    'bg-[#00E5FF] text-[#080B14] font-bold hover:bg-[#4DF0FF] neon-border-cyan disabled:opacity-40 disabled:hover:bg-[#00E5FF]',
  secondary:
    'bg-[#8B5CF6]/20 text-[#F5F7FA] border border-[#8B5CF6]/50 hover:bg-[#8B5CF6]/35 disabled:opacity-40',
  ghost:
    'bg-transparent text-[#F5F7FA]/85 border border-[#F5F7FA]/20 hover:border-[#00E5FF]/60 hover:text-[#00E5FF] disabled:opacity-40',
  danger:
    'bg-[#FF6B35]/20 text-[#FF6B35] border border-[#FF6B35]/60 hover:bg-[#FF6B35]/35 disabled:opacity-40',
};

const SIZE_CLASSES: Record<NonNullable<ButtonProps['size']>, string> = {
  sm: 'px-3 py-1.5 text-xs',
  md: 'px-5 py-2.5 text-sm',
  lg: 'px-7 py-3.5 text-base tracking-wider',
};

export function Button({
  variant = 'secondary',
  size = 'md',
  className = '',
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      type="button"
      className={`font-display cursor-pointer rounded-lg uppercase transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-[#00E5FF]/70 disabled:cursor-not-allowed ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
