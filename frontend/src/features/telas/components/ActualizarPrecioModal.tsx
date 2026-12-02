import { useState } from 'react';
import { Modal } from '../../../components/ui/Modal/Modal';
import { Button } from '../../../components/ui/Button/Button';
import { InputField } from '../../../components/ui/InputField/InputField';
import { Alert } from '../../../components/ui/Alert/Alert';
import { actualizarPrecioVenta } from '../services/telas.service';
import type { Tela } from '../types/tela.types';
import './TelasModales.css';

const moneda = new Intl.NumberFormat('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const ancho = new Intl.NumberFormat('es-BO', { minimumFractionDigits: 3, maximumFractionDigits: 3 });

export function ActualizarPrecioModal({ tela, accessToken, onClose, onSuccess }: {
  tela: Tela;
  accessToken: string;
  onClose: () => void;
  onSuccess: (mensaje: string, precio: number, fechaActualizacion: string) => void;
}) {
  const [texto, setTexto] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const valor = Number(texto.trim().replace(',', '.'));
  const valido = /^\d+(?:[.,]\d{1,2})?$/.test(texto.trim()) && Number.isFinite(valor) && valor >= 0.01 && valor <= 9999999999.99;
  const modificado = valor !== Number(tela.precio_venta);

  async function guardar() {
    if (busy || !valido || !modificado) return;
    setBusy(true);
    setError('');
    try {
      const respuesta = await actualizarPrecioVenta(accessToken, tela.id_tela, valor);
      onSuccess(respuesta.mensaje, respuesta.tela.precio_venta, respuesta.tela.fecha_actualizacion);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo actualizar el precio.');
    } finally { setBusy(false); }
  }

  return <Modal open titulo="Modificar precio de venta" busy={busy} onClose={onClose}
    footer={<><Button variant="outline" disabled={busy} onClick={onClose}>Cancelar</Button><Button isLoading={busy} disabled={!valido || !modificado} onClick={() => { void guardar(); }}>Actualizar precio</Button></>}>
    <form className="clv-price-modal" onSubmit={e => { e.preventDefault(); void guardar(); }}>
      <p className="clv-price-description">Actualice el precio de venta por metro de la tela seleccionada.</p>
      <section className="clv-price-summary"><strong>{tela.nombre}</strong><small>ID: {tela.id_tela}</small>
        <dl><div><dt>Tipo</dt><dd>{tela.tipo_tela.nombre}</dd></div><div><dt>Color</dt><dd>{tela.color}</dd></div><div><dt>Ancho</dt><dd>{ancho.format(tela.ancho)} m</dd></div></dl>
      </section>
      <div className="clv-price-current"><span>Precio de venta actual</span><strong>Bs {moneda.format(tela.precio_venta)} / m</strong></div>
      <InputField id="nuevo-precio-tela" label="Nuevo precio de venta por metro (Bs/m)" required inputMode="decimal" type="text" maxLength={14} placeholder="0,00" value={texto} disabled={busy} onChange={e => { setTexto(e.target.value); setError(''); }} hint="Ingrese un importe mayor a cero, con un máximo de dos decimales." error={texto.trim() && !valido ? 'Ingrese un precio válido entre Bs 0,01 y Bs 9.999.999.999,99.' : undefined} />
      <Alert>El nuevo precio de venta se aplicará a todas las sucursales donde se comercializa esta tela.</Alert>
      {error && <Alert variant="error">{error}</Alert>}
    </form>
  </Modal>;
}
