import { useState } from 'react';
import type { FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { InputField } from '../../../components/ui/InputField/InputField';
import { Button } from '../../../components/ui/Button/Button';
import { Icon } from '../../../components/ui/Icon/Icon';
import { Card } from '../../../components/ui/Card/Card';
import { Alert } from '../../../components/ui/Alert/Alert';
import { Badge } from '../../../components/ui/Badge/Badge';
import type { CrearSucursalDatos, Sucursal } from '../types/sucursal.types';
import './SucursalForm.css';

interface Props {
  sucursal?: Sucursal;
  onGuardar: (datos: CrearSucursalDatos) => Promise<void>;
  guardando: boolean;
  error: string;
  exito: string;
}

export function SucursalForm({ sucursal, onGuardar, guardando, error, exito }: Props) {
  const [nombre, setNombre] = useState(sucursal?.nombre ?? '');
  const [direccion, setDireccion] = useState(sucursal?.direccion ?? '');
  const [telefono, setTelefono] = useState(sucursal?.telefono ?? '');
  const [errores, setErrores] = useState<Partial<Record<'nombre' | 'direccion' | 'telefono', string>>>({});
  const normalizar = (valor: string) => valor.trim().replace(/\s+/g, ' ');
  const datos = { nombre: normalizar(nombre), direccion: normalizar(direccion), telefono: telefono.trim() || null };
  const hayCambios = !sucursal || datos.nombre !== sucursal.nombre || datos.direccion !== sucursal.direccion || datos.telefono !== sucursal.telefono;
  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (guardando || !hayCambios) return;
    const nuevos: typeof errores = {};
    if (!datos.nombre || datos.nombre.length > 100) nuevos.nombre = 'Ingrese un nombre de hasta 100 caracteres.';
    if (!datos.direccion || datos.direccion.length > 250) nuevos.direccion = 'Ingrese una dirección de hasta 250 caracteres.';
    if (datos.telefono && datos.telefono.length > 25) nuevos.telefono = 'Ingrese un teléfono de hasta 25 caracteres.';
    setErrores(nuevos);
    if (!Object.keys(nuevos).length) void onGuardar(datos);
  }
  const fecha = (valor: string) => new Date(valor).toLocaleString('es-BO', { timeZone: 'America/La_Paz' });
  return (
    <form noValidate onSubmit={enviar}>
      <Card titulo="Datos de la sucursal" descripcion="Los campos marcados con * son obligatorios."
        acciones={sucursal && <div className="clv-sf-badges">{sucursal.es_matriz && <Badge variant="neutral">Casa Matriz</Badge>}<Badge variant={sucursal.activo ? 'success' : 'error'} dot>{sucursal.activo ? 'Activa' : 'Inactiva'}</Badge></div>}
        footer={<><Link className="clv-sd-back" to="/app/sucursales" aria-disabled={guardando} onClick={e => { if (guardando) e.preventDefault(); }}>Cancelar</Link><Button type="submit" isLoading={guardando} disabled={!hayCambios} leftIcon={<Icon nombre={sucursal ? 'save' : 'add_business'} />}>{sucursal ? 'Guardar cambios' : 'Registrar sucursal'}</Button></>}>
        <div className="clv-sf-fields">
          {error && <Alert variant="error" titulo="No se pudo guardar">{error}</Alert>}
          {exito && <Alert variant="success">{exito}</Alert>}
          <InputField id="sucursal-nombre" label="Nombre de sucursal" required maxLength={100} value={nombre} onChange={e => setNombre(e.target.value)} disabled={guardando} error={errores.nombre} hint="Máximo 100 caracteres." />
          <InputField id="sucursal-direccion" label="Dirección" required maxLength={250} value={direccion} onChange={e => setDireccion(e.target.value)} disabled={guardando} error={errores.direccion} hint="Máximo 250 caracteres." />
          <InputField id="sucursal-telefono" label="Teléfono (opcional)" type="tel" maxLength={25} value={telefono} onChange={e => setTelefono(e.target.value)} disabled={guardando} error={errores.telefono} leftIcon={<Icon nombre="call" />} hint="Máximo 25 caracteres." />
          {sucursal && <dl className="clv-sf-dates"><div><dt>Fecha de creación</dt><dd>{fecha(sucursal.fecha_creacion)}</dd></div><div><dt>Última actualización</dt><dd>{fecha(sucursal.fecha_actualizacion)}</dd></div></dl>}
          {!sucursal && <Alert>La sucursal se registrará inicialmente como activa.</Alert>}
          {sucursal?.es_matriz && <Alert>Casa Matriz debe permanecer activa y no puede cambiar su condición de sucursal principal.</Alert>}
        </div>
      </Card>
    </form>
  );
}
