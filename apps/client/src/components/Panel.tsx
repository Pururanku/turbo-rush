import type { HTMLAttributes, ReactNode } from 'react';

interface PanelProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  className?: string;
}

export function Panel({ children, className = '', ...props }: PanelProps) {
  return (
    <div className={`touge-panel rounded-md p-6 ${className}`} {...props}>
      {children}
    </div>
  );
}
