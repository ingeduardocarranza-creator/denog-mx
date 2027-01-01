'use client'
import { useState } from 'react'
import { Search } from 'lucide-react'

// Buscador de cliente para agendar: se escriben unas letras del nombre (o del
// teléfono) y se elige de la lista. `onSelect(id)` se llama al elegir ('' al
// pulsar Cambiar).
const norm = t => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')

export default function SelectorCliente({ clientes, valor, onSelect }) {
  const [q, setQ] = useState('')
  const elegido = clientes.find(c => String(c.id) === String(valor))
  if (elegido) {
    return <div className="dm-elg"><b>{elegido.nombre}</b><button type="button" className="pv-claro" onClick={() => { setQ(''); onSelect('') }}>Cambiar</button></div>
  }
  const n = norm(q).trim()
  const lista = n ? clientes.filter(c => [c.nombre, c.telefono, c.celular_contacto].some(x => norm(x).includes(n))).slice(0, 8) : []
  return (
    <div>
      <label className="pv-campo"><Search size={20} aria-hidden /><input type="text" value={q} autoFocus autoComplete="off" placeholder="Busca por nombre o teléfono" aria-label="Busca al cliente" onChange={e => setQ(e.target.value)} /></label>
      {n && (
        <div className="dm-sug">
          {lista.map(c => <button key={c.id} type="button" onClick={() => onSelect(String(c.id))}>{c.nombre}<small>{c.telefono}</small></button>)}
          {!lista.length && <p className="cj-su">No hay ningún cliente con ese nombre o teléfono</p>}
        </div>
      )}
    </div>
  )
}
