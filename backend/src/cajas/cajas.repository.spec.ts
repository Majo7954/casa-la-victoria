import 'reflect-metadata';
import { CajasRepository } from './cajas.repository';
import { SupabaseService } from '../supabase/supabase.service';
import { ConsultarCajasDto } from './dto/cajas.dto';
describe('CajasRepository',()=>{
  const q={select:jest.fn(),eq:jest.fn(),ilike:jest.fn(),gte:jest.fn(),lte:jest.fn(),order:jest.fn(),range:jest.fn(),maybeSingle:jest.fn()};
  const rpc=jest.fn(),from=jest.fn(); let repo:CajasRepository;
  beforeEach(()=>{jest.resetAllMocks();for(const m of ['select','eq','ilike','gte','lte','order'] as const)q[m].mockReturnValue(q);q.range.mockResolvedValue({data:[],error:null,count:0});q.maybeSingle.mockResolvedValue({data:null,error:null});rpc.mockResolvedValue({data:null,error:null});from.mockReturnValue(q);repo=new CajasRepository({getClient:()=>({rpc,from})} as unknown as SupabaseService);});
  it('apertura coincide con firma SQL',async()=>{await repo.abrir({id_sucursal:1,monto_inicial:0},'u');expect(rpc).toHaveBeenCalledWith('clv_abrir_caja',{p_id_usuario:'u',p_id_sucursal:1,p_monto_inicial:0});});
  it('estado coincide con firma SQL',async()=>{await repo.estado(1,'u');expect(rpc).toHaveBeenCalledWith('clv_consultar_estado_caja',{p_id_usuario:'u',p_id_sucursal:1});});
  it('resumen coincide con firma SQL',async()=>{await repo.resumen(1,'u');expect(rpc).toHaveBeenCalledWith('clv_consultar_resumen_caja',{p_id_usuario:'u',p_id_caja:1});});
  it('cierre coincide con firma SQL',async()=>{await repo.cerrar(1,{efectivo_contado:0},'u');expect(rpc).toHaveBeenCalledWith('clv_cerrar_caja',{p_id_usuario:'u',p_id_caja:1,p_efectivo_contado:0,p_motivo_diferencia:null});});
  it('lista por sucursal y fechas con relaciones explícitas',async()=>{await repo.listar({...new ConsultarCajasDto(),estado:'CERRADA',pagina:2,limite:5,fecha_desde:'2026-12-15',fecha_hasta:'2026-12-15'},1);expect(q.eq).toHaveBeenCalledWith('id_sucursal',1);expect(q.eq).toHaveBeenCalledWith('estado','CERRADA');expect(q.gte).toHaveBeenCalledWith('fecha_apertura','2026-12-15T00:00:00-04:00');expect(q.lte).toHaveBeenCalledWith('fecha_apertura','2026-12-15T23:59:59.999999-04:00');expect(q.range).toHaveBeenCalledWith(5,9);expect(q.select.mock.calls[0][0]).toContain('usuarios!fk_caja_usuario_cierre');});
  it('detalle aplica alcance',async()=>{await repo.obtener(9,1);expect(q.eq).toHaveBeenCalledWith('id_caja',9);expect(q.eq).toHaveBeenCalledWith('id_sucursal',1);});
});
