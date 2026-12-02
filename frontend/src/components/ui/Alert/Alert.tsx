import type { ReactNode } from 'react';
import { Icon } from '../Icon/Icon';
import './Alert.css';
export function Alert({ variant = 'info', titulo, children }: { variant?: 'success' | 'error' | 'warning' | 'info'; titulo?: string; children: ReactNode }) {
  const icons = { success: 'check_circle', error: 'error', warning: 'warning', info: 'info' };
  return <div className={`ui-alert ui-alert--${variant}`} role={variant === 'error' ? 'alert' : 'status'}><Icon nombre={icons[variant]} /><div>{titulo && <strong>{titulo}</strong>}{children}</div></div>;
}
