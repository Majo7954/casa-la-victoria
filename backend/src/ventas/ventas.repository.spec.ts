import 'reflect-metadata';
import { VentasRepository } from './ventas.repository';
import { SupabaseService } from '../supabase/supabase.service';
import { ConsultarVentasDto, type CrearVentaDto } from './dto/ventas.dto';
describe('VentasRepository',()=>{
  const q={select:jest.fn(),eq:jest.fn(),ilike:jest.fn(),gte:jest.fn(),lte:jest.fn(),order:jest.fn(),range:jest.fn(),maybeSingle:jest.fn()};
  const rpc=jest.fn(),from=jest.fn(); let repo:VentasRepository;
  beforeEach(()=>{jest.resetAllMocks();for(const m of ['select','eq','ilike','gte','lte','order'] as const)q[m].mockReturnValue(q);q.range.mockResolvedValue({data:[],error:null,count:0});q.maybeSingle.mockResolvedValue({data:null,error:null});rpc.mockResolvedValue({data:null,error:null});from.mockReturnValue(q);repo=new VentasRepository({getClient:()=>({rpc,from})} as unknown as SupabaseService);});
  it('registra con firma RPC e identidad autenticada',async()=>{const dto:CrearVentaDto={id_caja:1,id_solicitud:'uuid',detalles:[{id_rollo:17,metros_vendidos:2,precio_venta_metro:50}],pagos:[{metodo_pago:'QR',monto:100}]};await repo.registrar(dto,'u');expect(rpc).toHaveBeenCalledWith('clv_registrar_venta',{p_id_usuario:'u',p_id_caja:1,p_id_solicitud:'uuid',p_referencia_cliente:null,p_detalles:dto.detalles,p_pagos:dto.pagos});});
  it('lista con relación inner y alcance por sucursal',async()=>{await repo.listar({...new ConsultarVentasDto(),id_caja:1,pagina:2,limite:5,busqueda:'VEN',fecha_desde:'2026-12-15',fecha_hasta:'2026-12-15'},1);expect(q.select.mock.calls[0][0]).toContain('caja:cajas!inner');expect(q.select.mock.calls[0][0]).not.toContain('huella_solicitud');expect(q.eq).toHaveBeenCalledWith('caja.id_sucursal',1);expect(q.eq).toHaveBeenCalledWith('id_caja',1);expect(q.ilike).toHaveBeenCalledWith('codigo_venta','%VEN%');expect(q.gte).toHaveBeenCalledWith('fecha_registro','2026-12-15T00:00:00-04:00');expect(q.range).toHaveBeenCalledWith(5,9);});
  it('detalle usa asociación tela-sucursal y conserva precio histórico',async()=>{await repo.obtener(1,1);expect(q.select.mock.calls[0][0]).toContain('existencia:existencias_sucursal(tela:telas(');expect(q.select.mock.calls[0][0]).toContain('precio_venta_metro');expect(q.eq).toHaveBeenCalledWith('caja.id_sucursal',1);});
  it('detalle no selecciona costos ni huella',async()=>{await repo.obtener(1,undefined);expect(q.select.mock.calls[0][0]).not.toMatch(/precio_compra|huella_solicitud/);});
});
