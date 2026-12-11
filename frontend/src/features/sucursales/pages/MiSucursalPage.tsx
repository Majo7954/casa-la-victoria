import { useEffect, useState } from 'react';
import { Navigate } from 'react-router';
import { useAuth } from '../../../context/useAuth';
import { Card } from '../../../components/ui/Card/Card';
import { Badge } from '../../../components/ui/Badge/Badge';
import { Alert } from '../../../components/ui/Alert/Alert';
import { Icon } from '../../../components/ui/Icon/Icon';
import { Button } from '../../../components/ui/Button/Button';
import { obtenerSucursal } from '../services/sucursales.service';
import type { Sucursal } from '../types/sucursal.types';
import './MiSucursalPage.css';

type Resultado = { id: number; intento: number; sucursal: Sucursal } |
  { id: number; intento: number; error: string };

export function MiSucursalPage() {
  const { usuario, accessToken } = useAuth();
  const id = usuario?.sucursal.id_sucursal;
  const permitido = usuario?.rol.codigo === 'ENCARGADO' || usuario?.rol.codigo === 'VENDEDOR';
  const [intento, setIntento] = useState(0);
  const [resultado, setResultado] = useState<Resultado | null>(null);

  useEffect(() => {
    if (!permitido || !accessToken || !id) return;
    const controlador = new AbortController();
    void obtenerSucursal(accessToken, id, controlador.signal)
      .then(sucursal => {
        if (!controlador.signal.aborted) setResultado({ id, intento, sucursal });
      })
      .catch((error: unknown) => {
        if (!controlador.signal.aborted) setResultado({ id, intento, error: error instanceof Error ? error.message : 'No se pudo consultar la sucursal.' });
      });
    return () => controlador.abort();
  }, [permitido, accessToken, id, intento]);

  if (!permitido) return <Navigate to="/app" replace />;
  const actual =
  resultado !== null &&
  resultado.id === id &&
  resultado.intento === intento
    ? resultado
    : null;
  const sucursal = actual && 'sucursal' in actual ? actual.sucursal : null;
  const error = actual && 'error' in actual ? actual.error : null;

  return (
    <section className="clv-mi-sucursal">
      <header className="clv-mi-heading">
        <div><h2>Mi sucursal</h2><p>Información de la sucursal asignada a su cuenta.</p></div>
        <span className="clv-mi-readonly"><Icon nombre="lock" /> Solo consulta</span>
      </header>
      {!id || !accessToken ? <Alert variant="error">No se pudo identificar la sucursal o la sesión.</Alert> :
        error ? <><Alert variant="error" titulo="No se pudo consultar la sucursal">{error}</Alert><div><Button variant="outline" onClick={() => setIntento(v => v + 1)}>Reintentar</Button></div></> :
        !sucursal ? <Card><p role="status">Cargando información de la sucursal...</p></Card> :
        <Card className="clv-mi-card" acciones={<Badge variant={sucursal.activo ? 'success' : 'error'} dot>{sucursal.activo ? 'Activa' : 'Inactiva'}</Badge>} titulo={sucursal.nombre} descripcion={sucursal.es_matriz ? 'Casa Matriz · Sede asignada' : 'Sede asignada'}>
          <dl className="clv-mi-datos">
            <div><dt>Nombre de la sucursal</dt><dd>{sucursal.nombre}</dd></div>
            <div><dt>Dirección</dt><dd>{sucursal.direccion}</dd></div>
            <div><dt>Teléfono</dt><dd>{sucursal.telefono || 'No registrado'}</dd></div>
            <div><dt>Estado</dt><dd><Badge variant={sucursal.activo ? 'success' : 'error'} dot>{sucursal.activo ? 'Activa' : 'Inactiva'}</Badge></dd></div>
          </dl>
        </Card>}
    </section>
  );
}
