// Regla de Lalo: no se llevan cosas nuevas dejando las viejas en la tienda.
// `entregas`: [{ fecha, pedidos: [id] }] solo las que ya están en tienda.
// Regresa los pedidos anteriores que se estarían dejando. Lo que no se encontró
// no detiene a nadie. Apartados y Mercadito no entran: tienen su propio plazo.
export function dejaViejo(entregas, lleva, noEncontradas = new Set()) {
  const nueva = entregas.filter((e) => e.pedidos.some((id) => lleva.has(id))).map((e) => e.fecha || '').sort().at(-1)
  if (!nueva) return []
  return entregas.filter((e) => (e.fecha || '') < nueva).flatMap((e) => e.pedidos).filter((id) => !lleva.has(id) && !noEncontradas.has(id))
}
