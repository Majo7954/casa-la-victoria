import type { ReactNode } from 'react';
import './Badge.css';
export function Badge({ children, variant = 'neutral', dot = false }: {
  children: ReactNode; variant?: 'neutral' | 'success' | 'error' | 'warning' | 'info'; dot?: boolean;
}) {
  return <span className={`ui-badge ui-badge--${variant}`}>{dot && <span className="ui-badge-dot" aria-hidden="true" />}{children}</span>;
}
