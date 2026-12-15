-- CASA LA VICTORIA | 015: funciones transaccionales de caja y ventas
-- Ejecutar una sola vez despues de 013 y 014. No genera datos.
BEGIN;

-- Ampliar la definicion instalada, conservando la correccion PT409.
DO $m$
DECLARE d text; n text;
BEGIN
  d := pg_get_functiondef('public.clv_aplicar_movimiento(uuid,integer,integer,text,numeric)'::regprocedure);
  IF strpos(d, '''PT409''') = 0 OR strpos(d, '''40001''') > 0
     OR strpos(d, '''VENTA''') > 0
     OR strpos(d, 'WHEN ''DESCARTE'' THEN') = 0
     OR strpos(d, 'v_tipo_movimiento := ''DESCARTE'';') = 0 THEN
    RAISE EXCEPTION 'La funcion de inventario no coincide con la version esperada';
  END IF;
  n := replace(d, 'WHEN ''DESCARTE'' THEN', 'WHEN ''VENTA'' THEN v_permiso := ''VENTAS_REGISTRAR''; WHEN ''DESCARTE'' THEN');
  n := replace(n, 'v_tipo_movimiento := ''DESCARTE'';', 'v_tipo_movimiento := CASE WHEN p_operacion = ''VENTA'' THEN ''VENTA'' ELSE ''DESCARTE'' END;');
  n := replace(n, 'La cantidad descartada supera el saldo disponible.', 'La cantidad solicitada supera el saldo disponible.');
  EXECUTE n;
END;
$m$;

-- 1. Apertura de caja. Bloqueo de sucursal antes de insertar.
CREATE FUNCTION public.clv_abrir_caja(p_id_usuario uuid, p_id_sucursal integer, p_monto_inicial numeric)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE c public.cajas%ROWTYPE; activo boolean;
BEGIN
  PERFORM public.clv_validar_responsable(p_id_usuario,p_id_sucursal,'CAJAS_ABRIR');
  PERFORM public.clv_validar_decimal(p_monto_inicial,999999999999.99,true,'monto_inicial');
  SELECT s.activo INTO activo FROM public.sucursales s WHERE s.id_sucursal=p_id_sucursal FOR SHARE;
  IF activo IS DISTINCT FROM true THEN RAISE EXCEPTION 'Sucursal inexistente o inactiva' USING ERRCODE='23514'; END IF;
  INSERT INTO public.cajas(id_sucursal,id_usuario_apertura,monto_inicial,fecha_apertura)
  VALUES(p_id_sucursal,p_id_usuario,p_monto_inicial,clock_timestamp()) RETURNING * INTO c;
  RETURN to_jsonb(c);
END; $$;

-- 2. Estado de caja: no devuelve montos ni responsables al vendedor.
CREATE FUNCTION public.clv_consultar_estado_caja(p_id_usuario uuid,p_id_sucursal integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE c public.cajas%ROWTYPE;
BEGIN
  PERFORM public.clv_validar_responsable(p_id_usuario,p_id_sucursal,'CAJAS_CONSULTAR_ESTADO');
  SELECT * INTO c FROM public.cajas WHERE id_sucursal=p_id_sucursal AND estado='ABIERTA';
  RETURN jsonb_build_object('id_sucursal',p_id_sucursal,'estado',CASE WHEN c.id_caja IS NULL THEN 'CERRADA' ELSE 'ABIERTA' END,
    'id_caja',c.id_caja,'codigo_caja',c.codigo_caja,'fecha_apertura',c.fecha_apertura);
END; $$;

-- 3. Totales privados, calculados a partir de los pagos efectivos.
CREATE FUNCTION public.clv_totales_caja(p_id_caja integer)
RETURNS TABLE(efectivo numeric,qr numeric,cantidad_ventas bigint)
LANGUAGE sql SET search_path TO '' AS $$
 SELECT coalesce(sum(p.monto) FILTER(WHERE p.metodo_pago='EFECTIVO'),0),
        coalesce(sum(p.monto) FILTER(WHERE p.metodo_pago='QR'),0), count(DISTINCT v.id_venta)
 FROM public.ventas v JOIN public.pagos_venta p ON p.id_venta=v.id_venta
 WHERE v.id_caja=p_id_caja;
$$;

CREATE FUNCTION public.clv_consultar_resumen_caja(p_id_usuario uuid,p_id_caja integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE c public.cajas%ROWTYPE; sid integer; t record;
BEGIN
  SELECT id_sucursal INTO sid FROM public.cajas WHERE id_caja=p_id_caja;
  IF NOT FOUND THEN RAISE EXCEPTION 'Caja inexistente' USING ERRCODE='P0002'; END IF;
  PERFORM public.clv_validar_responsable(p_id_usuario,sid,'CAJAS_CONSULTAR_RESUMEN');
  SELECT * INTO c FROM public.cajas WHERE id_caja=p_id_caja FOR SHARE;
  SELECT * INTO t FROM public.clv_totales_caja(p_id_caja);
  RETURN to_jsonb(c) || jsonb_build_object('total_ventas_efectivo',coalesce(c.total_ventas_efectivo,t.efectivo),
   'total_ventas_qr',coalesce(c.total_ventas_qr,t.qr),'efectivo_esperado',coalesce(c.efectivo_esperado,c.monto_inicial+t.efectivo),
   'total_ventas',coalesce(c.total_ventas_efectivo,t.efectivo)+coalesce(c.total_ventas_qr,t.qr),'cantidad_ventas',t.cantidad_ventas);
END; $$;

-- 4. Cierre: comparte bloqueo de caja con el registro de ventas.
CREATE FUNCTION public.clv_cerrar_caja(p_id_usuario uuid,p_id_caja integer,p_efectivo_contado numeric,p_motivo_diferencia text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE c public.cajas%ROWTYPE; sid integer; t record; esperado numeric; dif numeric;
BEGIN
  SELECT id_sucursal INTO sid FROM public.cajas WHERE id_caja=p_id_caja;
  IF NOT FOUND THEN RAISE EXCEPTION 'Caja inexistente' USING ERRCODE='P0002'; END IF;
  PERFORM public.clv_validar_responsable(p_id_usuario,sid,'CAJAS_CERRAR');
  PERFORM public.clv_validar_decimal(p_efectivo_contado,999999999999.99,true,'efectivo_contado');
  PERFORM 1 FROM public.sucursales WHERE id_sucursal=sid FOR SHARE;
  SELECT * INTO c FROM public.cajas WHERE id_caja=p_id_caja FOR UPDATE;
  IF c.estado IS DISTINCT FROM 'ABIERTA' THEN RAISE EXCEPTION 'La caja ya esta cerrada' USING ERRCODE='PT409'; END IF;
  SELECT * INTO t FROM public.clv_totales_caja(p_id_caja);
  esperado := c.monto_inicial+t.efectivo;
  dif := p_efectivo_contado-esperado;
  IF dif<>0 AND nullif(btrim(p_motivo_diferencia),'') IS NULL THEN
    RAISE EXCEPTION 'Debe justificar la diferencia de caja' USING ERRCODE='22023';
  END IF;
  UPDATE public.cajas SET estado='CERRADA',id_usuario_cierre=p_id_usuario,fecha_cierre=clock_timestamp(),
    total_ventas_efectivo=t.efectivo,total_ventas_qr=t.qr,efectivo_esperado=esperado,
    efectivo_contado=p_efectivo_contado,diferencia=dif,motivo_diferencia=nullif(btrim(p_motivo_diferencia),'')
  WHERE id_caja=p_id_caja RETURNING * INTO c;
  RETURN to_jsonb(c) || jsonb_build_object('total_ventas',t.efectivo+t.qr,'cantidad_ventas',t.cantidad_ventas);
END; $$;

-- 5. Respuesta privada de una venta, utilizada solamente por la RPC de registro.
CREATE FUNCTION public.clv_resultado_venta(p_id_venta integer,p_repetida boolean)
RETURNS jsonb LANGUAGE sql SET search_path TO '' AS $$
 SELECT jsonb_build_object('id_venta',v.id_venta,'codigo_venta',v.codigo_venta,'id_caja',v.id_caja,
  'id_sucursal',c.id_sucursal,'id_usuario',v.id_usuario,'referencia_cliente',v.referencia_cliente,
  'fecha_registro',v.fecha_registro,'total_venta',v.total_venta,'solicitud_repetida',p_repetida,
  'detalles',(SELECT jsonb_agg(jsonb_build_object('id_detalle_venta',d.id_detalle_venta,'id_rollo',d.id_rollo,
     'codigo_rollo',r.codigo_rollo,'id_tela',r.id_tela,'metros_vendidos',d.metros_vendidos,
     'precio_venta_metro',d.precio_venta_metro,'subtotal',d.subtotal) ORDER BY d.id_detalle_venta)
     FROM public.detalles_venta d JOIN public.rollos r ON r.id_rollo=d.id_rollo WHERE d.id_venta=v.id_venta),
  'pagos',(SELECT jsonb_agg(jsonb_build_object('metodo_pago',p.metodo_pago,'monto',p.monto) ORDER BY p.metodo_pago)
     FROM public.pagos_venta p WHERE p.id_venta=v.id_venta))
 FROM public.ventas v JOIN public.cajas c ON c.id_caja=v.id_caja WHERE v.id_venta=p_id_venta;
$$;

-- 6. Registro atomico e idempotente de venta.
-- p_detalles: [{id_rollo,metros_vendidos,precio_venta_metro}]
-- p_pagos: [{metodo_pago,monto}]
-- El precio enviado es el mostrado al usuario: se contrasta con el vigente.
CREATE FUNCTION public.clv_registrar_venta(p_id_usuario uuid,p_id_caja integer,p_detalles jsonb,p_pagos jsonb,
  p_id_solicitud uuid,p_referencia_cliente text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE sid integer; c public.cajas%ROWTYPE; v public.ventas%ROWTYPE;
  huella text; item record; pago record; r record; id_t integer; id_m integer; mov jsonb;
  total numeric:=0; total_pagos numeric:=0; n integer; ref text; acumulado record; nuevo_efectivo numeric:=0; nuevo_qr numeric:=0;
BEGIN
  IF p_id_solicitud IS NULL THEN RAISE EXCEPTION 'Identificador de solicitud obligatorio' USING ERRCODE='22023'; END IF;
  SELECT id_sucursal INTO sid FROM public.cajas WHERE id_caja=p_id_caja;
  IF NOT FOUND THEN RAISE EXCEPTION 'Caja inexistente' USING ERRCODE='P0002'; END IF;
  PERFORM public.clv_validar_responsable(p_id_usuario,sid,'VENTAS_REGISTRAR');
  ref := nullif(btrim(p_referencia_cliente),'');
  huella := encode(sha256(convert_to(jsonb_build_object('caja',p_id_caja,'detalles',p_detalles,'pagos',p_pagos,'cliente',ref)::text,'UTF8')),'hex');
  PERFORM pg_advisory_xact_lock(hashtextextended('CLV-VENTA:'||p_id_solicitud::text,0));
  SELECT * INTO v FROM public.ventas WHERE id_solicitud=p_id_solicitud;
  IF FOUND THEN
    IF v.id_usuario IS DISTINCT FROM p_id_usuario OR v.id_caja IS DISTINCT FROM p_id_caja THEN
      RAISE EXCEPTION 'Solicitud fuera del alcance autorizado' USING ERRCODE='42501'; END IF;
    IF v.huella_solicitud IS DISTINCT FROM huella THEN
      RAISE EXCEPTION 'Solicitud repetida con contenido diferente' USING ERRCODE='PT409'; END IF;
    RETURN public.clv_resultado_venta(v.id_venta,true);
  END IF;
  IF jsonb_typeof(p_detalles) IS DISTINCT FROM 'array' OR jsonb_typeof(p_pagos) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Detalles y pagos deben ser arreglos' USING ERRCODE='22023'; END IF;
  n := jsonb_array_length(p_detalles);
  IF n NOT BETWEEN 1 AND 500 OR jsonb_array_length(p_pagos) NOT BETWEEN 1 AND 2 THEN
    RAISE EXCEPTION 'Cantidad de detalles o pagos invalida' USING ERRCODE='22023'; END IF;
  IF EXISTS(SELECT 1 FROM jsonb_array_elements(p_detalles) x WHERE jsonb_typeof(x) IS DISTINCT FROM 'object' OR
      jsonb_typeof(x->'id_rollo') IS DISTINCT FROM 'number' OR jsonb_typeof(x->'metros_vendidos') IS DISTINCT FROM 'number' OR
      jsonb_typeof(x->'precio_venta_metro') IS DISTINCT FROM 'number' OR (x->>'id_rollo') !~ '^[1-9][0-9]*$') THEN
    RAISE EXCEPTION 'Detalle invalido' USING ERRCODE='22023'; END IF;
  IF EXISTS(SELECT 1 FROM jsonb_array_elements(p_pagos) x WHERE jsonb_typeof(x) IS DISTINCT FROM 'object' OR
      jsonb_typeof(x->'metodo_pago') IS DISTINCT FROM 'string' OR jsonb_typeof(x->'monto') IS DISTINCT FROM 'number') THEN
    RAISE EXCEPTION 'Pago invalido' USING ERRCODE='22023'; END IF;
  IF (SELECT count(DISTINCT x.id_rollo) FROM jsonb_to_recordset(p_detalles) x(id_rollo integer))<>n THEN
    RAISE EXCEPTION 'No se permiten rollos duplicados' USING ERRCODE='22023'; END IF;
  IF (SELECT count(DISTINCT x.metodo_pago) FROM jsonb_to_recordset(p_pagos) x(metodo_pago text))<>jsonb_array_length(p_pagos) THEN
    RAISE EXCEPTION 'No se permiten metodos de pago duplicados' USING ERRCODE='22023'; END IF;
  IF EXISTS(SELECT 1 FROM jsonb_to_recordset(p_detalles) x(id_rollo integer) LEFT JOIN public.rollos ro ON ro.id_rollo=x.id_rollo WHERE ro.id_rollo IS NULL) THEN
    RAISE EXCEPTION 'Rollo inexistente' USING ERRCODE='P0002'; END IF;
  IF EXISTS(SELECT 1 FROM jsonb_to_recordset(p_detalles) x(id_rollo integer) JOIN public.rollos ro ON ro.id_rollo=x.id_rollo WHERE ro.id_sucursal<>sid) THEN
    RAISE EXCEPTION 'Rollo de otra sucursal' USING ERRCODE='42501'; END IF;
  -- Orden global: usuario, telas ordenadas, sucursal, caja, asociaciones y rollos.
  FOR id_t IN SELECT DISTINCT ro.id_tela FROM jsonb_to_recordset(p_detalles) x(id_rollo integer) JOIN public.rollos ro ON ro.id_rollo=x.id_rollo ORDER BY ro.id_tela LOOP
    PERFORM 1 FROM public.telas t WHERE t.id_tela=id_t AND t.activo FOR SHARE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Tela inactiva' USING ERRCODE='23514'; END IF;
  END LOOP;
  PERFORM 1 FROM public.sucursales WHERE id_sucursal=sid AND activo FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Sucursal inactiva' USING ERRCODE='23514'; END IF;
  SELECT * INTO c FROM public.cajas WHERE id_caja=p_id_caja FOR UPDATE;
  IF c.estado IS DISTINCT FROM 'ABIERTA' THEN RAISE EXCEPTION 'Caja cerrada' USING ERRCODE='PT409'; END IF;
  FOR id_t IN SELECT DISTINCT ro.id_tela FROM jsonb_to_recordset(p_detalles) x(id_rollo integer) JOIN public.rollos ro ON ro.id_rollo=x.id_rollo ORDER BY ro.id_tela LOOP
    PERFORM 1 FROM public.existencias_sucursal e WHERE e.id_sucursal=sid AND e.id_tela=id_t AND e.activo FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Asociacion inactiva' USING ERRCODE='23514'; END IF;
  END LOOP;
  FOR item IN SELECT * FROM jsonb_to_recordset(p_detalles) x(id_rollo integer,metros_vendidos numeric,precio_venta_metro numeric) ORDER BY id_rollo LOOP
    PERFORM public.clv_validar_decimal(item.metros_vendidos,9999999999.99,false,'metros_vendidos');
    PERFORM public.clv_validar_decimal(item.precio_venta_metro,999999999999.99,false,'precio_venta_metro');
    SELECT ro.metros_disponibles,t.precio_venta INTO r FROM public.rollos ro JOIN public.telas t ON t.id_tela=ro.id_tela WHERE ro.id_rollo=item.id_rollo FOR UPDATE OF ro;
    IF item.metros_vendidos>r.metros_disponibles THEN RAISE EXCEPTION 'Existencias insuficientes' USING ERRCODE='PT409'; END IF;
    IF item.precio_venta_metro IS DISTINCT FROM r.precio_venta THEN RAISE EXCEPTION 'El precio cambio; actualice la venta' USING ERRCODE='PT409'; END IF;
    total := total+round(item.metros_vendidos*r.precio_venta,2);
  END LOOP;
  PERFORM public.clv_validar_decimal(total,999999999999.99,false,'total_venta');
  FOR pago IN SELECT * FROM jsonb_to_recordset(p_pagos) x(metodo_pago text,monto numeric) LOOP
    IF pago.metodo_pago NOT IN ('EFECTIVO','QR') THEN RAISE EXCEPTION 'Metodo de pago invalido' USING ERRCODE='22023'; END IF;
    PERFORM public.clv_validar_decimal(pago.monto,999999999999.99,false,'monto');
    total_pagos := total_pagos+pago.monto;
    IF pago.metodo_pago='EFECTIVO' THEN nuevo_efectivo:=pago.monto; ELSE nuevo_qr:=pago.monto; END IF;
  END LOOP;
  IF total_pagos<>total THEN RAISE EXCEPTION 'Los pagos no coinciden con el total' USING ERRCODE='22023'; END IF;
  SELECT * INTO acumulado FROM public.clv_totales_caja(p_id_caja);
  IF c.monto_inicial+acumulado.efectivo+nuevo_efectivo>999999999999.99 OR acumulado.qr+nuevo_qr>999999999999.99 THEN
    RAISE EXCEPTION 'Los importes de caja exceden la capacidad permitida' USING ERRCODE='PT409'; END IF;
  INSERT INTO public.ventas(id_caja,id_usuario,referencia_cliente,total_venta,fecha_registro,id_solicitud,huella_solicitud)
  VALUES(p_id_caja,p_id_usuario,ref,total,clock_timestamp(),p_id_solicitud,huella) RETURNING * INTO v;
  FOR item IN SELECT * FROM jsonb_to_recordset(p_detalles) x(id_rollo integer,metros_vendidos numeric,precio_venta_metro numeric) ORDER BY id_rollo LOOP
    SELECT id_movimiento INTO id_m FROM public.movimientos_existencias WHERE id_rollo=item.id_rollo ORDER BY id_movimiento DESC LIMIT 1;
    mov := public.clv_aplicar_movimiento(p_id_usuario,item.id_rollo,id_m,'VENTA',item.metros_vendidos);
    INSERT INTO public.detalles_venta(id_venta,id_rollo,id_movimiento,metros_vendidos,precio_venta_metro)
    VALUES(v.id_venta,item.id_rollo,(mov->>'id_movimiento')::integer,item.metros_vendidos,item.precio_venta_metro);
  END LOOP;
  INSERT INTO public.pagos_venta(id_venta,metodo_pago,monto)
  SELECT v.id_venta,x.metodo_pago,x.monto FROM jsonb_to_recordset(p_pagos) x(metodo_pago text,monto numeric);
  RETURN public.clv_resultado_venta(v.id_venta,false);
END; $$;

-- 7. Solo el backend puede ejecutar las RPC publicas; auxiliares privados.
REVOKE ALL ON FUNCTION public.clv_aplicar_movimiento(uuid,integer,integer,text,numeric),
 public.clv_totales_caja(integer),public.clv_resultado_venta(integer,boolean),
 public.clv_abrir_caja(uuid,integer,numeric),public.clv_consultar_estado_caja(uuid,integer),
 public.clv_consultar_resumen_caja(uuid,integer),public.clv_cerrar_caja(uuid,integer,numeric,text),
 public.clv_registrar_venta(uuid,integer,jsonb,jsonb,uuid,text)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.clv_abrir_caja(uuid,integer,numeric),public.clv_consultar_estado_caja(uuid,integer),
 public.clv_consultar_resumen_caja(uuid,integer),public.clv_cerrar_caja(uuid,integer,numeric,text),
 public.clv_registrar_venta(uuid,integer,jsonb,jsonb,uuid,text) TO service_role;
COMMIT;
SELECT 'MIGRACIÓN 015 COMPLETADA' AS resultado;
