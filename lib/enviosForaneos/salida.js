// Regla de Lalo: un envío con número de guía ya salió de la tienda, aunque
// falte aprobarlo. La hora de salida se guarda en `aprobado_en` (mientras no lo
// apruebe nadie, `aprobado_por` sigue vacío) y sus piezas quedan entregadas a
// esa misma hora: así, al cancelar, solo regresan las que sacó este envío.
import { horaLocal } from './hora'

const falla = ({ error, data }) => { if (error) throw new Error(error.message); return data || [] }

export async function sacarPiezas(supabase, envio, nombre) {
  const ids = envio.pedido_ids || []
  if (!envio.numero_guia || !ids.length || envio.aprobado_en) return envio
  const en = horaLocal()
  const mio = falla(await supabase.from('envios_foraneos').update({ aprobado_en: en }).eq('id', envio.id).eq('estado', 'borrador').is('aprobado_en', null).select('id'))
  if (!mio.length) return envio
  const { error } = await supabase.from('pedidos').update({ estado: 'Entregado', entregado_en: en, entregado_por: nombre || null }).in('id', ids).eq('estado', 'empacado')
  if (error) {
    await supabase.from('envios_foraneos').update({ aprobado_en: null }).eq('id', envio.id).eq('estado', 'borrador')
    throw new Error('No se pudieron marcar las piezas: ' + error.message)
  }
  return { ...envio, aprobado_en: en }
}

// Lo que se entregó por otro lado se queda como está.
export async function regresarPiezas(supabase, { pedido_ids, aprobado_en }) {
  if (!pedido_ids?.length || !aprobado_en) return
  falla(await supabase.from('pedidos').update({ estado: 'empacado', entregado_en: null, entregado_por: null })
    .in('id', pedido_ids).eq('estado', 'Entregado').eq('entregado_en', aprobado_en))
}
