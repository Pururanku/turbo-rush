import type { ButtonHTMLAttributes, ReactNode } from 'react';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  children: ReactNode;
}

const VARIANT_CLASSES: Record<NonNullable<ButtonProps['variant']>, string> = {
  primary:
    'bg-[#D92C32] text-[#F4F0E8] font-bold hover:bg-[#EA3E44] border border-[#F4F0E8]/20 shadow-lg disabled:opacity-40',
  secondary:
    'bg-[#17243B]/90 text-[#F4F0E8] border border-[#E9AA54]/50 hover:bg-[#1E304F] disabled:opacity-40',
  ghost:
    'bg-[#15171B]/75 text-[#F4F0E8]/90 border border-[#F4F0E8]/22 hover:border-[#E9AA54]/70 hover:text-[#E9AA54] disabled:opacity-40',
  danger:
    'bg-[#15171B]/90 text-[#F87171] border border-[#D92C32]/65 hover:bg-[#D92C32]/20 disabled:opacity-40',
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
      className={`font-display cursor-pointer rounded-sm uppercase italic transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-[#E9AA54]/70 disabled:cursor-not-allowed ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
