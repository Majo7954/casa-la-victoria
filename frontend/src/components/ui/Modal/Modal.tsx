import { useEffect, useId, useRef } from 'react';
import type { ReactNode } from 'react';
import { Icon } from '../Icon/Icon';
import './Modal.css';
export function Modal({ open, titulo, children, footer, onClose, busy = false }: {
  open: boolean; titulo: string; children: ReactNode; footer?: ReactNode; onClose: () => void; busy?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    if (open && !node.open) node.showModal();
    if (!open && node.open) node.close();
    return () => { if (node.open) node.close(); };
  }, [open]);
  return <dialog ref={dialog} className="ui-modal" aria-labelledby={titleId} onCancel={e => { e.preventDefault(); if (!busy) onClose(); }}>
    <header className="ui-modal-header"><h2 id={titleId}>{titulo}</h2><button type="button" className="ui-modal-close" aria-label="Cerrar ventana" disabled={busy} onClick={onClose}><Icon nombre="close" /></button></header>
    <div className="ui-modal-body">{children}</div>
    {footer != null && <footer className="ui-modal-footer">{footer}</footer>}
  </dialog>;
}
