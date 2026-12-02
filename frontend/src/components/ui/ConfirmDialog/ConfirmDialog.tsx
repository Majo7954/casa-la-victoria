import type { ReactNode } from 'react';
import { Modal } from '../Modal/Modal';
import { Button } from '../Button/Button';
import { Icon } from '../Icon/Icon';
import './ConfirmDialog.css';
export function ConfirmDialog({ open, titulo, children, confirmLabel = 'Confirmar', danger = false, busy = false, onClose, onConfirm }: {
  open: boolean; titulo: string; children: ReactNode; confirmLabel?: string; danger?: boolean; busy?: boolean; onClose: () => void; onConfirm: () => void;
}) {
  return <Modal open={open} titulo={titulo} busy={busy} onClose={onClose} footer={<><Button variant="outline" disabled={busy} onClick={onClose}>Cancelar</Button><Button variant={danger ? 'danger' : 'primary'} isLoading={busy} onClick={onConfirm}>{confirmLabel}</Button></>}>
    <div className={`ui-confirm ${danger ? 'ui-confirm--danger' : ''}`}><span className="ui-confirm-icon"><Icon nombre={danger ? 'warning' : 'check_circle'} /></span><div>{children}</div></div>
  </Modal>;
}
