'use client'
// Una entrega (estado de cuenta) para elegir al agendar: fecha, piezas, bolsa,
// si lleva frágil, si falta empacar y cuánto debe. Al elegirla se ven las fotos.
// `cliente`: la ve el cliente en su cuenta, sin lo del empaque.
import { Check, Lock, TriangleAlert } from 'lucide-react'
import { diaCorto, pesos } from '@/app/components/caja/Piezas'
import { contar, plural } from '@/lib/domicilios/cuentas'
import { Mini, Sello } from './Partes'

export default function EntregaCard({ entrega, esPrimera, seleccionada, bloqueada, anticipos, onToggle, cliente = false }) {
  const items = entrega.productos.map((p, i) => ({
    clave: p.id ?? i, nombre: p.descripcion, cantidad: p.cantidad || 1, fragil: !!p.apartado_fragil,
    empacado: String(p.estado || '').toLowerCase() === 'empacado', foto: p.imagen_url_firmada || null,
  }))
  const fragiles = contar(items.filter(i => i.fragil))
  const faltan = contar(items.filter(i => !i.empacado))
  const debe = Math.max(0, entrega.total - anticipos.reduce((s, a) => s + (a.monto || 0), 0))
  return (
    <button type="button" className="dm-eg" aria-pressed={seleccionada} disabled={bloqueada} onClick={onToggle}>
      <span className="pv-casilla" aria-hidden>{seleccionada ? <Check size={18} /> : bloqueada ? <Lock size={15} /> : null}</span>
      <span className="dm-q">
        <b>Entrega del {diaCorto(entrega.fecha)} {entrega.fecha.slice(0, 4)}</b>
        {bloqueada ? <span className="cj-su">Elige primero la entrega anterior</span> : (
          <span className="dm-ll">
            <Sello>{plural(contar(items), 'pieza', 'piezas')}</Sello>
            {esPrimera && <Sello>La más antigua</Sello>}
            {fragiles > 0 && <Sello tono="ojo"><TriangleAlert size={15} aria-hidden />{plural(fragiles, 'frágil', 'frágiles')}</Sello>}
            {cliente ? null : faltan > 0 ? <Sello tono="ojo">{faltan} sin empacar</Sello> : <Sello tono="ok">Todo empacado</Sello>}
          </span>
        )}
        {seleccionada && <span className="dm-fts">{[...items.filter(i => i.fragil), ...items.filter(i => !i.fragil)].map(i => <Mini key={i.clave} it={i} />)}</span>}
      </span>
      <span className={`dm-m ${debe ? '' : 'ok'}`}>{debe ? `${cliente ? 'Falta' : 'Debe'} ${pesos(debe)}` : 'Pagada'}</span>
    </button>
  )
}
