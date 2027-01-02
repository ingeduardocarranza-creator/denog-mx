// Cuando se aprueba un envío foráneo, su costo sale de lo que el cliente ya
// pagó: anticipos sin entrega o lo que le sobra en sus entregas (ver
// cuentas.js). Nunca se borra una fila de `pagos` ni se inventa dinero: se
// reclasifica a 'Envío Foráneo', o se parte en dos y la suma queda igual.
//
// Si no alcanza, el resto se queda como deuda del envío y se ve en Enviados y
// en Anticipos.
import { esGeneral, repartir, r2 } from './cuentas'
import { leerEntregas } from './leer'

const todo = async q => { const { data, error } = await q; if (error) throw new Error(error.message); return data || [] }

// El envío ya debe estar aprobado. Devuelve { cubierto, pendiente } en pesos.
export async function atribuirAnticiposAEnvioForaneo(supabase, { envio }) {
  const de = (t, c) => todo(supabase.from(t).select(c).eq('cliente_id', envio.cliente_id).limit(1000))
  const [envios, pedidos, pagos, entregas] = await Promise.all([
    de('envios_foraneos', '*'), de('pedidos', 'id, entrega_id, precio_venta, estado, pendiente_aprobacion'),
    todo(supabase.from('pagos').select('*').eq('cliente_id', envio.cliente_id).order('creado_en').limit(1000)), leerEntregas(supabase),
  ])
  const mio = repartir({ envios, pedidos, pagos, entregas }).envios[envio.id]
  if (!mio) return { cubierto: 0, pendiente: r2(envio.costo_envio) }
  const cargo = (envio.entrega_ids || [])[0] || null
  for (const f of mio.de) {
    let resta = f.monto
    // Solo anticipos sueltos: un cobro con ticket no se toca, para que el
    // ticket siga diciendo lo que se cobró. Ese sobrante igual cuenta como pagado.
    const filas = pagos.filter(p => (f.entrega_id === 'general' ? esGeneral(p) : p.entrega_id === f.entrega_id && p.tipo === 'Anticipo' && !p.apartado_id) && !p.transaccion_id)
    for (const p of f.entrega_id === 'general' ? filas : filas.reverse()) {
      if (resta <= 0) break
      const monto = Number(p.monto) || 0, usar = Math.min(monto, resta)
      if (usar <= 0) continue
      const nuevo = { tipo: 'Envío Foráneo', envio_foraneo_id: envio.id, entrega_id: cargo }
      // `.eq('monto')`: si alguien movió ese pago mientras tanto, no se toca.
      const cambia = c => todo(supabase.from('pagos').update(c).eq('id', p.id).eq('monto', p.monto).eq('tipo', 'Anticipo').select('id'))
      if (usar >= monto) { if (!(await cambia(nuevo)).length) continue } else {
        if (!(await cambia({ monto: r2(monto - usar) })).length) continue
        // La parte usada conserva el día, el método y quién lo cobró: con la
        // fecha de hoy movería la caja y los reportes.
        const copia = { cliente_id: p.cliente_id, metodo: p.metodo, creado_en: p.creado_en, vendedor_id: p.vendedor_id, pendiente_id: p.pendiente_id, ...nuevo, monto: usar }
        const { error } = await supabase.from('pagos').insert(copia)
        if (error) {
          await supabase.from('pagos').update({ monto: p.monto }).eq('id', p.id)
          throw new Error(error.message)
        }
      }
      resta = r2(resta - usar)
    }
  }
  return { cubierto: mio.pagado, pendiente: mio.falta }
}

// Al cancelar un envío aprobado, su dinero vuelve a ser anticipo del cliente, en
// la misma entrega: ahí se ve como saldo a favor y sirve para otro envío.
export async function revertirAtribucionEnvioForaneo(supabase, envioForaneoId) {
  await todo(supabase.from('pagos').update({ tipo: 'Anticipo', envio_foraneo_id: null }).eq('envio_foraneo_id', envioForaneoId).select('id'))
}
