import { useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { useAuth } from '../../../context/useAuth';
import { solicitarApi } from '../../../services/api-client';
import { ApiError } from '../../../services/auth.service';
import { Button } from '../../../components/ui/Button/Button';
import { InputField } from '../../../components/ui/InputField/InputField';
import { SelectField } from '../../../components/ui/SelectField/SelectField';
import { Card } from '../../../components/ui/Card/Card';
import { Modal } from '../../../components/ui/Modal/Modal';
import { Icon } from '../../../components/ui/Icon/Icon';
import { Alert } from '../../../components/ui/Alert/Alert';
import { Table } from '../../../components/ui/Table/Table';
import { Heading, Status, Pager, query, useApi, useCatalog, errorText, money, meters } from '../../mercaderia/shared';
import type { List, Roll, Branch, Fabric } from '../../mercaderia/shared';
import { Estado, FiltrosComerciales, filtrosIniciales, Indicador, fechaHora, nombrePersona, metodo, centesimas, decimal, maxDinero, maxMetros, subtotalCentavos } from '../../comercial/shared';
import type { EstadoCaja, Venta, Pago, Detalle } from '../../comercial/shared';

type Stock = {id_tela:number; id_sucursal:number; tela:Fabric; metros_disponibles:number; rollos_disponibles:number};
type Draft = { roll: Roll; cantidad: string };
type Payload = { id_caja:number; id_solicitud:string; referencia_cliente:string|null; detalles:{id_rollo:number;metros_vendidos:number;precio_venta_metro:number}[]; pagos:Pago[] };
type Pending = { sucursal:number; payload:Payload };
const totalCentavos = (lines:Draft[]) => lines.reduce((s,l)=>s+subtotalCentavos(centesimas(l.cantidad)??0n,centesimas(l.roll.tela.precio_venta??0)??0n),0n);
const validaLinea = (l:Draft) => {const q=centesimas(l.cantidad),p=centesimas(l.roll.tela.precio_venta??0),saldo=centesimas(l.roll.metros_disponibles);return q!=null&&q>0n&&q<=maxMetros&&saldo!=null&&q<=saldo&&p!=null&&p>0n&&p<=maxDinero;};
function readPending(key:string):Pending|null {try{const s=sessionStorage.getItem(key);return s?JSON.parse(s) as Pending:null;}catch{return null;}}
function LineasVenta({items}:{items:Detalle[]}) {return <Table label="Detalle de venta" rows={items} rowKey={d=>d.id_detalle_venta} columns={[{key:'rollo',label:'Rollo',render:d=>d.codigo_rollo},{key:'tela',label:'Tela',render:d=>d.tela?`${d.tela.nombre} · ${d.tela.color}`:'—'},{key:'metros',label:'Metros vendidos',render:d=>meters(d.metros_vendidos)},{key:'precio',label:'Precio/m',render:d=>money(d.precio_venta_metro)},{key:'subtotal',label:'Subtotal',render:d=>money(d.subtotal)}]}/>;}
function PagosVenta({pagos}:{pagos:Pago[]}){return <div className="mc-stack">{pagos.map(p=><div key={p.metodo_pago} className="co-row"><span>{p.metodo_pago==='EFECTIVO'?'Efectivo':'QR'}</span><strong>{money(p.monto)}</strong></div>)}</div>;}
function RegistroVenta({storageKey}:{storageKey:string}){
  const {usuario,accessToken}=useAuth(); const admin=usuario?.rol.codigo==='ADMINISTRADOR';
  const [pending,SP]=useState<Pending|null>(()=>readPending(storageKey)); const [branch,B]=useState(()=>pending?.sucursal??usuario?.sucursal.id_sucursal??0);
  const [search,S]=useState('');const [page,P]=useState(1);const [rollPage,RP]=useState(1);const [fabric,SF]=useState<Stock|null>(null);const [payOpen,PO]=useState(false);const [rev,R]=useState(0);const [cart,C]=useState<Draft[]>([]);const [reference,F]=useState('');const [payment,M]=useState<'EFECTIVO'|'QR'|'MIXTO'>('EFECTIVO');const [cash,CA]=useState('');const [confirm,CO]=useState(false);const [busy,BU]=useState(false);const guard=useRef(false);const [error,E]=useState('');const [result,RES]=useState<Venta|null>(null);
  const branches=useCatalog<'sucursales',Branch>('/sucursales','sucursales',{estado:'ACTIVA'},admin);
  const state=useApi<{caja:EstadoCaja}>(branch>0?query('/cajas/estado',{id_sucursal:branch}):null,rev);
  const caja=state.data?.caja;const open=caja?.id_sucursal===branch&&caja.estado==='ABIERTA'&&!!caja.id_caja&&!state.loading&&!state.error;
  const stocks=useApi<List<'existencias',Stock>>(open&&!pending&&!result?query('/inventario/existencias',{id_sucursal:branch,busqueda:search,pagina:page,limite:6}):null,rev);
  const rolls=useApi<List<'rollos',Roll>>(open&&!pending&&!result&&fabric?.id_sucursal===branch?query('/inventario/rollos',{id_sucursal:branch,id_tela:fabric.id_tela,estado:'DISPONIBLE',pagina:rollPage,limite:6}):null,rev);
  const total=totalCentavos(cart);const efectivo=payment==='EFECTIVO'?total:payment==='QR'?0n:centesimas(cash);const qr=efectivo==null?null:total-efectivo;
  const validCart=open&&cart.length>0&&cart.length<=500&&cart.every(l=>l.roll.id_sucursal===branch&&validaLinea(l))&&total>0n&&total<=maxDinero;
  const valid=validCart&&efectivo!=null&&qr!=null&&efectivo>=0n&&qr>=0n&&(payment!=='MIXTO'||(efectivo>0n&&qr>0n));
  useEffect(()=>{if(!pending)return;const warn=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue='';};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);},[pending]);
  function guardarPendiente(v:Pending|null){if(v)sessionStorage.setItem(storageKey,JSON.stringify(v));else sessionStorage.removeItem(storageKey);SP(v);}
  function nueva(){RES(null);CO(false);PO(false);SF(null);RP(1);C([]);F('');M('EFECTIVO');CA('');E('');R(x=>x+1);P(1);S('');}
  function add(roll:Roll){if(pending||confirm||payOpen||!open||roll.id_sucursal!==branch||roll.estado!=='DISPONIBLE'||cart.length>=500||cart.some(l=>l.roll.id_rollo===roll.id_rollo))return;C(v=>[...v,{roll,cantidad:''}]);}
  async function save(){if(!accessToken||guard.current||(!pending&&(!valid||!confirm||!caja?.id_caja||efectivo==null||qr==null)))return;
    const retry=!!pending;const p:Pending=pending??{sucursal:branch,payload:{id_caja:caja!.id_caja!,id_solicitud:crypto.randomUUID(),referencia_cliente:reference.trim()||null,detalles:cart.map(l=>({id_rollo:l.roll.id_rollo,metros_vendidos:Number(l.cantidad),precio_venta_metro:Number(l.roll.tela.precio_venta)})),pagos:[...(efectivo!>0n?[{metodo_pago:'EFECTIVO' as const,monto:decimal(efectivo!)}]:[]),...(qr!>0n?[{metodo_pago:'QR' as const,monto:decimal(qr!)}]:[])]}};
    guard.current=true;BU(true);E('');try{guardarPendiente(p);}catch{E('No se pudo conservar la solicitud para un posible reintento. No se envió la venta.');guard.current=false;BU(false);return;}
    try{const r=await solicitarApi<{venta:Venta}>('/ventas',accessToken,{method:'POST',body:p.payload});RES({...r.venta,detalles:r.venta.detalles?.map(d=>({...d,tela:cart.find(l=>l.roll.id_rollo===d.id_rollo)?.roll.tela??d.tela}))});guardarPendiente(null);CO(false);PO(false);C([]);R(x=>x+1);}
    catch(e){E(errorText(e));if(!retry&&e instanceof ApiError&&[400,403,404,409,422].includes(e.status)){guardarPendiente(null);CO(false);PO(false);if(e.status===409){C([]);CA('');}R(x=>x+1);}}
    finally{guard.current=false;BU(false);}
  }
  if (result) return (
    <div className="mc-page co-sale-confirmation">
      <Heading title="Venta registrada" description="Confirmación de la operación comercial." />
      <section className="co-success co-confirmation-card" aria-label="Confirmación de venta">
        <Alert variant="success">
          {result.solicitud_repetida
            ? 'Solicitud recuperada sin duplicar la venta.'
            : 'Venta registrada correctamente.'}
        </Alert>
        <div className="co-confirmation-summary">
          <dl className="co-confirmation-meta">
            <div>
              <dt>Código de venta</dt>
              <dd className="co-confirmation-code">{result.codigo_venta}</dd>
            </div>
            <div>
              <dt>Fecha y hora</dt>
              <dd>{fechaHora(result.fecha_registro)}</dd>
            </div>
          </dl>
          <div className="co-total">
            <span>Total pagado</span>
            <strong>{money(result.total_venta)}</strong>
          </div>
        </div>
        <section className="co-confirmation-section" aria-label="Métodos de pago">
          <h3>Métodos de pago</h3>
          <PagosVenta pagos={result.pagos} />
        </section>
        <section className="co-confirmation-section" aria-label="Rollos comercializados">
          <h3>Rollos comercializados</h3>
          <div className="co-confirmation-table">
            <LineasVenta items={result.detalles ?? []} />
          </div>
        </section>
        <div className="co-confirmation-actions">
          <Link className="ui-button ui-button--outline ui-button--md co-confirmation-link" to="/app">
            <Icon nombre="home" />
            <span>Volver al inicio</span>
          </Link>
          <div className="co-confirmation-actions-main">
            {usuario?.rol.codigo !== 'VENDEDOR' && (
              <Link className="ui-button ui-button--outline ui-button--md co-confirmation-link" to={`/app/ventas/${result.id_venta}`}>
                <Icon nombre="receipt_long" />
                <span>Ver detalle</span>
              </Link>
            )}
            <Button onClick={nueva} leftIcon={<Icon nombre="add_shopping_cart" />}>
              Registrar otra venta
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
  if(pending)return <div className="mc-page"><Heading title="Confirmación de venta pendiente" description="Se conserva el identificador y el contenido de la solicitud."/><Card><Alert variant="warning">La venta puede haberse registrado. Reintenta exactamente la misma solicitud; no generes una venta duplicada.</Alert><p>Caja: {pending.payload.id_caja} · {pending.payload.detalles.length} rollos · {money(pending.payload.pagos.reduce((s,p)=>s+Number(p.monto),0))}</p><Status error={error}/><Button isLoading={busy} onClick={()=>void save()}>Reintentar confirmación</Button><p className="co-muted">Si persiste el error, solicita al encargado o administrador que verifique la operación antes de realizar otra venta.</p></Card></div>;
  return <div className="mc-page co-sale-page">
    <Heading title="Registro de venta" description="Selecciona las telas y los rollos que se comercializarán." actions={usuario?.rol.codigo!=='VENDEDOR'&&<Link className="co-outline-link" to="/app/ventas"><Icon nombre="receipt_long"/>Historial de ventas</Link>}/>
    <Status error={error||branches.error||state.error} loading={state.loading}/>
    <section className="co-context-bar">
      {admin?<SelectField label="Sucursal" value={branch} disabled={cart.length>0||confirm||payOpen||busy} onChange={e=>{B(Number(e.target.value));P(1);RP(1);SF(null);S('');E('');}}>{branches.data.map(b=><option key={b.id_sucursal} value={b.id_sucursal}>{b.nombre}</option>)}</SelectField>:<span className="co-context-item"><Icon nombre="storefront"/>Sucursal: <strong>{usuario?.sucursal.nombre}</strong></span>}
      <span className="co-context-item"><Icon nombre="person"/>{usuario?.nombres} {usuario?.apellidos}</span>
      {caja?.id_sucursal===branch?<span className="co-context-item"><Estado estado={caja.estado}/>{caja.codigo_caja&&<strong>{caja.codigo_caja}</strong>}</span>:<span className="co-muted">Consultando caja…</span>}
      <Button variant="outline" size="sm" disabled={busy||confirm||payOpen} leftIcon={<Icon nombre="refresh"/>} onClick={()=>R(v=>v+1)}>Actualizar</Button>
    </section>
    {!open&&!state.loading&&<Alert variant="warning">No se puede registrar una venta sin una caja abierta. {usuario?.rol.codigo!=='VENDEDOR'&&<Link to="/app/cajas">Ir a gestión de caja</Link>}</Alert>}
    <div className="co-sale-layout">
      <div className="co-sale-sections">
        <Card titulo="1. Selección de tela" descripcion="Busca por nombre, tipo o color entre las telas disponibles.">
          <InputField name="venta-busqueda" label="Buscar tela" value={search} disabled={!open||confirm||payOpen} onChange={e=>{S(e.target.value);P(1);SF(null);RP(1);}}/>
          <Status error={stocks.error} loading={stocks.loading}/>
          <Table label="Telas disponibles" rows={(stocks.data?.existencias??[]).filter(r=>r.id_sucursal===branch&&Number(r.metros_disponibles)>0)} rowKey={r=>r.id_tela} columns={[
            {key:'tela',label:'Tela',render:r=><><strong>{r.tela.nombre}</strong><br/><small>{r.tela.color} · {r.tela.ancho} m</small></>},
            {key:'saldo',label:'Disponible',render:r=>meters(r.metros_disponibles)},
            {key:'precio',label:'Precio/m',render:r=>money(r.tela.precio_venta??0)},
            {key:'add',label:'Acción',render:r=><Button size="sm" variant={fabric?.id_tela===r.id_tela?'primary':'outline'} disabled={!open||confirm||payOpen} onClick={()=>{SF(r);RP(1);}}>{fabric?.id_tela===r.id_tela?'Seleccionada':'Seleccionar'}</Button>}
          ]}/><Pager page={stocks.data?.paginacion} onChange={P} loading={stocks.loading}/>
        </Card>
        <Card titulo="2. Asignación de rollos" descripcion="Selecciona uno o más rollos y registra los metros vendidos.">
          {!fabric?<div className="co-empty"><Icon nombre="inventory_2"/><strong>Selecciona una tela</strong><span>Sus rollos disponibles aparecerán aquí.</span></div>:<>
            <div className="co-selected-fabric"><strong>{fabric.tela.nombre} · {fabric.tela.color}</strong><span>{money(fabric.tela.precio_venta??0)}/m</span></div>
            <Status error={rolls.error} loading={rolls.loading}/>
            <Table label="Rollos disponibles" rows={(rolls.data?.rollos??[]).filter(r=>r.id_sucursal===branch&&r.id_tela===fabric.id_tela&&r.estado==='DISPONIBLE')} rowKey={r=>r.id_rollo} columns={[
              {key:'codigo',label:'Rollo',render:r=><strong>{r.codigo_rollo}</strong>},
              {key:'saldo',label:'Disponible',render:r=>meters(r.metros_disponibles)},
              {key:'add',label:'Acción',render:r=><Button size="sm" variant="outline" leftIcon={<Icon nombre="add"/>} disabled={!open||confirm||payOpen||cart.some(l=>l.roll.id_rollo===r.id_rollo)||cart.length>=500} onClick={()=>add(r)}>Añadir</Button>}
            ]}/><Pager page={rolls.data?.paginacion} onChange={RP} loading={rolls.loading}/>
          </>}
        </Card>
      </div>
      <Card className="co-sale-summary" titulo="Resumen de venta" descripcion={`${cart.length} ${cart.length===1?'rollo seleccionado':'rollos seleccionados'}`}>
        <div className="mc-stack">
          {cart.length===0&&<div className="co-empty"><Icon nombre="shopping_bag"/><strong>Venta sin productos</strong><span>Selecciona una tela y añade los rollos correspondientes.</span></div>}
          {cart.map(l=><div className="co-cart-line" key={l.roll.id_rollo}>
            <div className="mc-roll-head"><div><h3>{l.roll.tela.nombre} · {l.roll.tela.color}</h3><p>{l.roll.codigo_rollo} · {meters(l.roll.metros_disponibles)} disponibles · {money(l.roll.tela.precio_venta??0)}/m</p></div><button type="button" className="co-icon-button" aria-label={`Quitar ${l.roll.codigo_rollo}`} disabled={confirm||payOpen} onClick={()=>C(v=>v.filter(x=>x.roll.id_rollo!==l.roll.id_rollo))}><Icon nombre="delete"/></button></div>
            <InputField name={`metros-${l.roll.id_rollo}`} type="number" label="Metros vendidos" min="0.01" max={l.roll.metros_disponibles} step="0.01" value={l.cantidad} disabled={confirm||payOpen} error={l.cantidad&&!validaLinea(l)?'Verifica cantidad y saldo disponible.':undefined} onChange={e=>C(v=>v.map(x=>x.roll.id_rollo===l.roll.id_rollo?{...x,cantidad:e.target.value}:x))}/>
            <div className="co-row"><span>Subtotal</span><strong>{money(decimal(subtotalCentavos(centesimas(l.cantidad)??0n,centesimas(l.roll.tela.precio_venta??0)??0n)))}</strong></div>
          </div>)}
          <InputField name="referencia-cliente" label="Cliente o referencia (opcional)" maxLength={150} value={reference} disabled={confirm||payOpen} onChange={e=>F(e.target.value)}/>
          <div className="co-row"><span>Total de metros vendidos</span><strong>{meters(decimal(cart.reduce((n,l)=>n+(centesimas(l.cantidad)??0n),0n)))}</strong></div>
          <div className="co-total"><span>Total venta</span><strong>{money(decimal(total))}</strong></div>
          <Button fullWidth size="lg" leftIcon={<Icon nombre="payments"/>} disabled={!validCart||confirm||payOpen} onClick={()=>{E('');PO(true);}}>Registrar pago</Button>
        </div>
      </Card>
    </div>
    <Modal open={payOpen&&!confirm} titulo="Registrar pago" onClose={()=>PO(false)} footer={<><Button variant="outline" onClick={()=>PO(false)}>Cancelar</Button><Button disabled={!valid} onClick={()=>{PO(false);CO(true);}}>Continuar</Button></>}>
      <div className="mc-stack"><p className="co-muted">{caja?.codigo_caja} · Selecciona cómo se recibió el pago.</p><div className="co-total"><span>Total a pagar</span><strong>{money(decimal(total))}</strong></div>
      <div className="co-payment-options">{(['EFECTIVO','QR','MIXTO'] as const).map(p=><button type="button" key={p} aria-pressed={payment===p} className={`co-payment-option ${payment===p?'co-payment-option--active':''}`} onClick={()=>{M(p);CA('');}}><Icon nombre={p==='EFECTIVO'?'payments':p==='QR'?'qr_code_2':'account_balance_wallet'}/>{p==='EFECTIVO'?'Efectivo':p==='QR'?'QR':'Mixto'}</button>)}</div>
      {payment==='MIXTO'&&<InputField name="importe-efectivo" label="Importe en efectivo (Bs)" type="number" min="0.01" step="0.01" value={cash} onChange={e=>CA(e.target.value)} error={cash&&(!efectivo||efectivo>=total)?'Debe ser mayor a cero y menor al total.':undefined}/>}
      <div className="co-row"><span>Efectivo</span><strong>{efectivo==null?'—':money(decimal(efectivo))}</strong></div><div className="co-row"><span>QR</span><strong>{qr==null||qr<0n?'—':money(decimal(qr))}</strong></div></div>
    </Modal>
    <Modal open={confirm} titulo="Confirmar venta" busy={busy} onClose={()=>{CO(false);PO(true);}} footer={<><Button variant="outline" disabled={busy} onClick={()=>{CO(false);PO(true);}}>Volver al pago</Button><Button isLoading={busy} disabled={!valid} onClick={()=>void save()}>Confirmar venta</Button></>}>
      <div className="mc-stack"><p>Revisa los datos finales de la operación.</p>{cart.map(l=><div className="co-row" key={l.roll.id_rollo}><div><strong>{l.roll.tela.nombre} · {l.roll.tela.color}</strong><br/><small>{l.roll.codigo_rollo} · {meters(Number(l.cantidad))}</small></div><strong>{money(decimal(subtotalCentavos(centesimas(l.cantidad)??0n,centesimas(l.roll.tela.precio_venta??0)??0n)))}</strong></div>)}
      <div className="co-row"><span>Método de pago</span><strong>{payment==='EFECTIVO'?'Efectivo':payment==='QR'?'QR':'Mixto'}</strong></div><div className="co-row"><span>Efectivo</span><strong>{efectivo==null?'—':money(decimal(efectivo))}</strong></div><div className="co-row"><span>QR</span><strong>{qr==null?'—':money(decimal(qr))}</strong></div>{reference.trim()&&<p>Cliente: {reference}</p>}<div className="co-total"><span>Total</span><strong>{money(decimal(total))}</strong></div><Alert variant="info">Una venta confirmada no puede editarse.</Alert></div>
    </Modal>
  </div>;
}
export function RegistroVentaPage(){const {usuario}=useAuth();return usuario?<RegistroVenta key={usuario.id} storageKey={`clv.venta.pendiente.${usuario.id}`}/>:null;}
export function VentasPage(){const [f,F]=useState(filtrosIniciales);const [params,setParams]=useSearchParams();const idCaja=params.get('id_caja')??'';const {estado:_,...filtros}=f;void _;const list=useApi<List<'ventas',Venta>>(query('/ventas',{...filtros,id_caja:idCaja,limite:10}));return <div className="mc-page"><Heading title="Historial de ventas" description="Consulta de operaciones comerciales registradas." actions={<Link className="mc-primary-link" to="/app/ventas/nueva">+ Nueva venta</Link>}/><Card><FiltrosComerciales value={f} onChange={F}/>{idCaja&&<div className="co-row"><span>Filtro de caja: {idCaja}</span><Button variant="outline" size="sm" onClick={()=>{setParams({});F({...f,pagina:1});}}>Quitar filtro</Button></div>}</Card><Card><Status {...list}/><Table label="Ventas" rows={list.data?.ventas??[]} rowKey={v=>v.id_venta} columns={[{key:'codigo',label:'Código',render:v=><Link to={`/app/ventas/${v.id_venta}`}>{v.codigo_venta}</Link>},{key:'fecha',label:'Fecha',render:v=>fechaHora(v.fecha_registro)},{key:'sucursal',label:'Sucursal',render:v=>v.sucursal?.nombre??'—'},{key:'usuario',label:'Responsable',render:v=>nombrePersona(v.usuario)},{key:'pago',label:'Pago',render:v=>metodo(v.pagos)},{key:'total',label:'Total',render:v=>money(v.total_venta)}]}/><Pager page={list.data?.paginacion} onChange={pagina=>F({...f,pagina})}/></Card></div>;}
export function VentaDetallePage(){const {id}=useParams();const data=useApi<{venta:Venta}>(id?`/ventas/${id}`:null);const v=data.data?.venta;return <div className="mc-page"><Heading title={v?.codigo_venta??'Detalle de venta'} description="Consulta de información histórica de la venta." actions={<Link to="/app/ventas">Volver al historial</Link>}/><Status {...data}/>{v&&<><Card titulo="Información general"><dl className="mc-meta"><div><dt>Fecha</dt><dd>{fechaHora(v.fecha_registro)}</dd></div><div><dt>Sucursal</dt><dd>{v.sucursal?.nombre??'—'}</dd></div><div><dt>Caja</dt><dd><Link to={`/app/cajas/${v.id_caja}`}>{v.caja?.codigo_caja??v.id_caja}</Link></dd></div><div><dt>Responsable</dt><dd>{nombrePersona(v.usuario)}</dd></div><div><dt>Referencia cliente</dt><dd>{v.referencia_cliente??'—'}</dd></div></dl></Card><Card titulo="Rollos comercializados"><LineasVenta items={v.detalles??[]}/></Card><Card titulo="Pagos"><PagosVenta pagos={v.pagos}/><Indicador label="Total de venta" value={money(v.total_venta)}/></Card></>}</div>;}
