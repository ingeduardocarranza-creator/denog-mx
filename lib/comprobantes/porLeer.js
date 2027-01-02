// ¿Le falta al comprobante la cuenta o la fecha, y todavía no se ha vuelto a
// leer? `v: 2` marca las que ya se leyeron con fecha: cada una se lee una vez.
import { destinoIncompleto } from './destino'
import { leerFecha } from './fecha'

export const porLeer = p => !!p.imagen_url && p.detalle?.destino_leido?.v !== 2
  && (destinoIncompleto(p.detalle) || !leerFecha(p.detalle, p.creado_en).leida)
