import { Button } from '../Button/Button';
import { Icon } from '../Icon/Icon';
import './Pagination.css';
export function Pagination({ pagina, limite, total, totalPaginas, onChange, loading = false }: {
  pagina: number; limite: number; total: number; totalPaginas: number; onChange: (pagina: number) => void; loading?: boolean;
}) {
  const desde = total === 0 || pagina > totalPaginas ? 0 : (pagina - 1) * limite + 1;
  const hasta = desde === 0 ? 0 : Math.min(pagina * limite, total);
  return <nav className="ui-pagination" aria-label="Paginación"><span>Mostrando {desde}–{hasta} de {total} registros</span><div>
    <Button variant="outline" size="sm" disabled={loading || pagina <= 1} onClick={() => onChange(pagina - 1)} leftIcon={<Icon nombre="chevron_left" />}>Anterior</Button>
    <span>Página {totalPaginas ? pagina : 0} de {totalPaginas}</span>
    <Button variant="outline" size="sm" disabled={loading || pagina >= totalPaginas} onClick={() => onChange(pagina + 1)}>Siguiente</Button>
  </div></nav>;
}
