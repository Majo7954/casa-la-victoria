import { useState } from 'react';
import type { FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Card } from '../../../components/ui/Card/Card';
import { InputField } from '../../../components/ui/InputField/InputField';
import { SelectField } from '../../../components/ui/SelectField/SelectField';
import { Button } from '../../../components/ui/Button/Button';
import { Icon } from '../../../components/ui/Icon/Icon';
import { Alert } from '../../../components/ui/Alert/Alert';
import { Badge } from '../../../components/ui/Badge/Badge';
import { RegistroTipoTelaModal } from './RegistroTipoTelaModal';
import { ActualizarPrecioModal } from './ActualizarPrecioModal';
import type { CrearTelaDatos, ActualizarTelaDatos, Tela, TipoTela, SucursalAsociada } from '../types/tela.types';
import './TelaForm.css';

type Props = {
  accessToken: string;
  tipos: TipoTela[];
  sucursales: SucursalAsociada[];
  guardando: boolean;
  error: string;
  exito: string;
} & (
  { tela?: undefined; onGuardar: (datos: CrearTelaDatos) => Promise<void> } |
  { tela: Tela; onGuardar: (datos: ActualizarTelaDatos) => Promise<void>; onPrecioActualizado: (mensaje: string, precio: number, fechaActualizacion: string) => void }
);
const normalizar = (v: string) => v.trim().replace(/\s+/g, ' ');
const numero = (v: string) => Number(v.trim().replace(',', '.'));
const moneda = new Intl.NumberFormat('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fecha = (v: string) => new Date(v).toLocaleString('es-BO', { timeZone: 'America/La_Paz' });

export function TelaForm(props: Props) {
  const { tela, accessToken, guardando, error, exito } = props;
  const [tiposNuevos, setTiposNuevos] = useState<TipoTela[]>([]);
  const [tipo, setTipo] = useState(tela ? String(tela.id_tipo_tela) : '');
  const [nombre, setNombre] = useState(tela?.nombre ?? '');
  const [color, setColor] = useState(tela?.color ?? '');
  const [ancho, setAncho] = useState(tela ? String(tela.ancho) : '');
  const [precio, setPrecio] = useState('');
  const [ids, setIds] = useState<number[]>(tela?.sucursales.map(s => s.id_sucursal) ?? []);
  const [modal, setModal] = useState<'tipo' | 'precio' | null>(null);
  const [validar, setValidar] = useState(false);
  const tipos = [...new Map([...props.tipos, ...tiposNuevos].map(t => [t.id_tipo_tela, t])).values()].sort((a,b) => a.nombre.localeCompare(b.nombre, 'es'));
  const sucursales = [...new Map([...(tela?.sucursales ?? []), ...props.sucursales].map(s => [s.id_sucursal,s])).values()];
  const anchoValido = /^\d+(?:[.,]\d{1,3})?$/.test(ancho.trim()) && numero(ancho) >= .001 && numero(ancho) <= 999.999;
  const precioValido = /^\d+(?:[.,]\d{1,2})?$/.test(precio.trim()) && numero(precio) >= .01 && numero(precio) <= 9999999999.99;
  const tipoValido = tipos.some(t => String(t.id_tipo_tela) === tipo);
  const nombreValido = normalizar(nombre).length > 0 && normalizar(nombre).length <= 150;
  const colorValido = normalizar(color).length > 0 && normalizar(color).length <= 100;
  const datos = { id_tipo_tela:Number(tipo), nombre:normalizar(nombre), color:normalizar(color), ancho:numero(ancho), ids_sucursales:ids };
  const cambios: ActualizarTelaDatos = {};
  if (tela) {
    if (datos.id_tipo_tela !== tela.id_tipo_tela) cambios.id_tipo_tela = datos.id_tipo_tela;
    if (datos.nombre !== tela.nombre) cambios.nombre = datos.nombre;
    if (datos.color !== tela.color) cambios.color = datos.color;
    if (datos.ancho !== Number(tela.ancho)) cambios.ancho = datos.ancho;
    if (ids.length !== tela.sucursales.length || ids.some(id => !tela.sucursales.some(s => s.id_sucursal === id))) cambios.ids_sucursales = ids;
  }
  const hayCambios = !tela || Object.keys(cambios).length > 0;
  function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (guardando || modal || !hayCambios) return;
    setValidar(true);
    if (!tipoValido || !nombreValido || !colorValido || !anchoValido || (!tela && !precioValido)) return;
    if (props.tela) void props.onGuardar(cambios);
    else void props.onGuardar({ ...datos, precio_venta:numero(precio) });
  }
  return <>
    <form className="clv-tf" noValidate onSubmit={enviar}>
      {error && <Alert variant="error" titulo="No se pudo guardar">{error}</Alert>}
      {exito && <Alert variant="success">{exito}</Alert>}
      <Card titulo="Información de la tela" descripcion="Los campos marcados con * son obligatorios."
        acciones={tela && <Badge variant={tela.activo ? 'success' : 'error'} dot>{tela.activo ? 'Activa' : 'Inactiva'}</Badge>}>
        <div className="clv-tf-fields">
          {tela && <InputField id="tela-id" label="Identificador" value={String(tela.id_tela)} readOnly disabled />}
          <div className="clv-tf-type">
            <SelectField label="Tipo de tela" required value={tipo} disabled={guardando} onChange={e => setTipo(e.target.value)} error={validar && !tipoValido ? 'Seleccione un tipo de tela.' : undefined}>
              <option value="">Seleccione un tipo de tela</option>
              {tipos.map(t => <option key={t.id_tipo_tela} value={t.id_tipo_tela}>{t.nombre}</option>)}
            </SelectField>
            <Button variant="outline" disabled={guardando} leftIcon={<Icon nombre="add" />} onClick={() => setModal('tipo')}>Nuevo tipo</Button>
          </div>
          <InputField id="tela-nombre" label="Nombre específico de la tela" required maxLength={150} placeholder="Ej. Lino italiano" value={nombre} disabled={guardando} onChange={e => setNombre(e.target.value)} error={validar && !nombreValido ? 'Ingrese un nombre de hasta 150 caracteres.' : undefined} />
          <div className="clv-tf-grid">
            <InputField id="tela-color" label="Color" required maxLength={100} placeholder="Ej. Blanco" value={color} disabled={guardando} onChange={e => setColor(e.target.value)} error={validar && !colorValido ? 'Ingrese un color de hasta 100 caracteres.' : undefined} />
            <InputField id="tela-ancho" label="Ancho en metros (m)" required type="text" inputMode="decimal" maxLength={7} placeholder="1,500" value={ancho} disabled={guardando} onChange={e => setAncho(e.target.value)} hint="De 0,001 a 999,999 m; hasta tres decimales." error={validar && !anchoValido ? 'Ingrese un ancho válido.' : undefined} />
          </div>
        </div>
      </Card>
      <Card titulo="Información comercial">
        <div className="clv-tf-fields">
          {tela ? <div className="clv-tf-price"><div><small>Precio de venta actual</small><strong>Bs {moneda.format(tela.precio_venta)} / m</strong></div><Button variant="outline" disabled={guardando} leftIcon={<Icon nombre="sell" />} onClick={() => setModal('precio')}>Modificar precio</Button></div> :
            <InputField id="tela-precio" label="Precio de venta por metro (Bs/m)" required inputMode="decimal" type="text" maxLength={14} placeholder="0,00" value={precio} disabled={guardando} onChange={e => setPrecio(e.target.value)} hint="Importe positivo, con hasta dos decimales." error={validar && !precioValido ? 'Ingrese un precio entre Bs 0,01 y Bs 9.999.999.999,99.' : undefined} />}
          <Alert>El precio de venta es general para todas las sucursales.</Alert>
          <fieldset className="clv-tf-branches" disabled={guardando}>
            <legend>Sucursales asociadas (opcional)</legend>
            <p>Seleccione las sucursales donde se comercializará esta tela.</p>
            <div className="clv-tf-branch-list">
              {sucursales.length === 0 && <p>No hay sucursales para seleccionar.</p>}
              {sucursales.map(s => {
                const seleccionada = ids.includes(s.id_sucursal);
                const original = tela?.sucursales.some(v => v.id_sucursal === s.id_sucursal) ?? false;
                const bloqueada = !seleccionada && (!s.activo || tela?.activo === false) && !original;
                return <label className="clv-tf-branch" key={s.id_sucursal}>
                  <input type="checkbox" checked={seleccionada} disabled={bloqueada} onChange={e => setIds(prev => e.target.checked ? [...prev,s.id_sucursal] : prev.filter(id => id !== s.id_sucursal))} />
                  <span>{s.nombre}</span>{!s.activo && <Badge variant="error">Inactiva</Badge>}
                </label>;
              })}
            </div>
            {tela?.activo === false && <p>Reactive la tela para añadir nuevas sucursales.</p>}
            <small>{ids.length} sucursal(es) seleccionada(s).</small>
          </fieldset>
          <Alert>Asociar una tela a una sucursal no registra cantidades de inventario. Las existencias se generarán mediante la recepción de mercadería.</Alert>
          {tela && <dl className="clv-tf-dates"><div><dt>Fecha de creación</dt><dd>{fecha(tela.fecha_creacion)}</dd></div><div><dt>Última actualización</dt><dd>{fecha(tela.fecha_actualizacion)}</dd></div></dl>}
        </div>
      </Card>
      <div className="clv-tf-actions"><Link to="/app/telas" aria-disabled={guardando} onClick={e => { if (guardando) e.preventDefault(); }}>Cancelar</Link><Button type="submit" disabled={!hayCambios} isLoading={guardando} leftIcon={<Icon nombre={tela ? 'save' : 'add'} />}>{tela ? 'Guardar cambios' : 'Registrar tela'}</Button></div>
    </form>
    {modal === 'tipo' && <RegistroTipoTelaModal accessToken={accessToken} onClose={() => setModal(null)} onSuccess={t => { setTiposNuevos(prev => [...prev,t]); setTipo(String(t.id_tipo_tela)); setModal(null); }} />}
    {modal === 'precio' && props.tela && <ActualizarPrecioModal tela={props.tela} accessToken={accessToken} onClose={() => setModal(null)} onSuccess={(mensaje, valor, fechaActualizacion) => { props.onPrecioActualizado(mensaje, valor, fechaActualizacion); setModal(null); }} />}
  </>;
}
