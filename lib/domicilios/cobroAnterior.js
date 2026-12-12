// Lo que se cobró de envío la vez pasada a la MISMA dirección.
//
// Así, al elegir el costo de envío de un domicilio nuevo, se ve cuánto se le
// cobró la última vez a ese domicilio y se le cobra igual sin tener que
// buscarlo. No necesita columnas nuevas: sale de los domicilios anteriores
// (costo_envio) de ese mismo cliente.
//
// Se considera "la misma dirección" si:
//   - las dos traen el mismo direccion_id (dirección guardada), o
//   - la calle y la colonia escritas coinciden (sin importar mayúsculas,
//     acentos, espacios ni signos). Casi todos los domicilios viejos no
//     tienen direccion_id, por eso hace falta comparar el texto.
// Los domicilios cancelados y los que todavía no tienen costo no cuentan.

export function claveDireccion(direccion, colonia) {
  const limpiar = (t) => String(t || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9]/g, '')
  const calle = limpiar(direccion)
  if (!calle) return null
  return `${calle}|${limpiar(colonia)}`
}

const mismoDueno = (a, b) => {
  if (a.es_externo || b.es_externo) {
    if (!(a.es_externo && b.es_externo)) return false
    const n = (x) => String(x || '').trim().toLowerCase()
    // Externos: mismo teléfono o mismo nombre (si traen alguno).
    if (a.telefono_externo && b.telefono_externo) return n(a.telefono_externo) === n(b.telefono_externo)
    return n(a.nombre_externo) === n(b.nombre_externo)
  }
  return !!a.cliente_id && a.cliente_id === b.cliente_id
}

// domicilios: los que se van a mostrar. supabase: cliente con service role.
// Regresa { [domicilio_id]: { costo_envio, fecha } } solo para los que tienen
// una vez anterior a la misma dirección.
export async function cobrosAnteriores(supabase, domicilios) {
  const resultado = {}
  if (!domicilios?.length) return resultado

  const clienteIds = [...new Set(domicilios.filter(d => !d.es_externo && d.cliente_id).map(d => d.cliente_id))]
  const hayExternos = domicilios.some(d => d.es_externo)

  const campos = 'id, cliente_id, es_externo, nombre_externo, telefono_externo, direccion, colonia, direccion_id, costo_envio, fecha_preferida, creado_en, estado'
  const historial = []
  // Por partes, para no toparse con el límite de filas de Supabase.
  for (let i = 0; i < clienteIds.length; i += 100) {
    const { data } = await supabase
      .from('domicilios')
      .select(campos)
      .in('cliente_id', clienteIds.slice(i, i + 100))
      .not('costo_envio', 'is', null)
      .neq('estado', 'cancelado')
      .order('creado_en', { ascending: false })
      .limit(1000)
    historial.push(...(data || []))
  }
  if (hayExternos) {
    const { data } = await supabase
      .from('domicilios')
      .select(campos)
      .eq('es_externo', true)
      .not('costo_envio', 'is', null)
      .neq('estado', 'cancelado')
      .order('creado_en', { ascending: false })
      .limit(1000)
    historial.push(...(data || []))
  }
  historial.sort((a, b) => String(b.creado_en || '').localeCompare(String(a.creado_en || '')))

  for (const d of domicilios) {
    const clave = claveDireccion(d.direccion, d.colonia)
    const previo = historial.find(h =>
      h.id !== d.id &&
      String(h.creado_en || '') < String(d.creado_en || '') &&
      mismoDueno(d, h) &&
      ((d.direccion_id && h.direccion_id && String(d.direccion_id) === String(h.direccion_id)) ||
        (clave && clave === claveDireccion(h.direccion, h.colonia)))
    )
    if (previo) {
      resultado[d.id] = {
        costo_envio: Number(previo.costo_envio),
        fecha: previo.fecha_preferida || String(previo.creado_en || '').slice(0, 10) || null,
      }
    }
  }
  return resultado
}
