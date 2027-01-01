// Quién tiene que autorizar un retiro: la persona que tenía la caja abierta
// cuando se sacó el dinero. Así se entera de que le falta ese efectivo.
//   · Nadie en caja, o el mismo que retira: no hay a quién avisar.
//   · Otra persona: le sale en su punto de venta hasta que lo autorice.
// El dinero se descuenta al registrarlo en los dos casos; la autorización es la
// constancia, no cambia lo que debe haber.
export async function cajaEn(supabase, momento) {
  let q = supabase.from('cortes_caja').select('id, tipo, colaborador_id, creado_en, clientes!colaborador_id(nombre)')
  if (momento) q = q.lte('creado_en', momento)
  const { data, error } = await q.order('creado_en', { ascending: false }).limit(1).maybeSingle()
  if (error) throw new Error(error.message)
  return data?.tipo === 'apertura' ? data : null
}

// { id, nombre, sigue } de quien debe autorizar, o null si no hace falta.
// `sigue` dice si ese turno todavía está abierto.
export async function quienAutoriza(supabase, retiro, ahora) {
  const caja = await cajaEn(supabase, retiro.creado_en)
  if (!caja || String(caja.colaborador_id) === String(retiro.admin_id)) return null
  return { id: caja.colaborador_id, nombre: caja.clientes?.nombre || 'Colaborador', sigue: ahora?.id === caja.id }
}

// Retiros sin autorizar, cada uno con a quién le toca.
export async function pendientes(supabase) {
  const [{ data, error }, ahora] = await Promise.all([
    supabase.from('retiros_caja').select('id, monto, motivo, creado_en, admin_id, clientes!retiros_caja_admin_id_fkey(nombre)').eq('estado', 'pendiente').order('creado_en'),
    cajaEn(supabase),
  ])
  if (error) throw new Error(error.message)
  return Promise.all(data.map(async ({ clientes, ...r }) => ({ ...r, saco: clientes?.nombre || 'El admin', autoriza: await quienAutoriza(supabase, r, ahora) })))
}
