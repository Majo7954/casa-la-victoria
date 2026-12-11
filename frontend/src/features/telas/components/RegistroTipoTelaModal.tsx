import { useState } from 'react';
import { Modal } from '../../../components/ui/Modal/Modal';
import { Button } from '../../../components/ui/Button/Button';
import { InputField } from '../../../components/ui/InputField/InputField';
import { Alert } from '../../../components/ui/Alert/Alert';
import { registrarTipoTela } from '../services/tipos-tela.service';
import type { TipoTela } from '../types/tela.types';
import './RegistroTipoTelaModal.css';

interface Props {
  accessToken: string;
  onClose: () => void;
  onSuccess: (tipo: TipoTela) => void;
}

export function RegistroTipoTelaModal({ accessToken, onClose, onSuccess }: Props) {
  const [nombre, setNombre] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const normalizado = nombre.trim().replace(/\s+/g, ' ');
  const valido = normalizado.length > 0 && normalizado.length <= 100;

  async function guardar() {
    if (busy || !valido) return;
    setBusy(true);
    setError('');
    try {
      const respuesta = await registrarTipoTela(accessToken, { nombre: normalizado });
      onSuccess(respuesta.tipo_tela);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo registrar el tipo de tela.');
    } finally {
      setBusy(false);
    }
  }

  return <Modal open titulo="Registrar tipo de tela" busy={busy} onClose={onClose}
    footer={<><Button variant="outline" disabled={busy} onClick={onClose}>Cancelar</Button><Button disabled={!valido} isLoading={busy} onClick={() => { void guardar(); }}>Registrar tipo</Button></>}>
    <form className="clv-tipo-modal" onSubmit={e => { e.preventDefault(); void guardar(); }}>
      <p>Agregue una nueva clasificación al catálogo de telas.</p>
      <InputField id="nuevo-tipo-tela" label="Nombre del tipo de tela" required maxLength={100} placeholder="Ej. Terciopelo" value={nombre} disabled={busy} onChange={e => { setNombre(e.target.value); setError(''); }} hint="Máximo 100 caracteres." />
      {error && <Alert variant="error">{error}</Alert>}
    </form>
  </Modal>;
}
