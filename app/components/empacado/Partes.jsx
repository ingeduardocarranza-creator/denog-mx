'use client'
// Piezas de Empacado: la tarjeta con foto, la bolsa y el botón de terminar.
import { ArrowRight, Baby, Blocks, Check, ChevronLeft, ChevronRight, CircleCheck, Cookie, Droplets, Ellipsis, Footprints, House, Lock, Package, PackageCheck, Plug, Shirt, ShoppingBag, TriangleAlert, Truck, Watch, WifiOff } from 'lucide-react'
import { Foto } from '@/app/components/catalogo/Piezas'
import { Sello } from '@/app/components/domicilios/Partes'
import { BOLSAS, contadasDe, hechoEstado, piezasDe, plural, quien, sumar } from '@/lib/empacado/cuentas'
import { separarTalla } from '@/lib/tallas'
import { zonaDe } from '@/lib/zonas'

const ICONO = { ropa_adulto: Shirt, ropa_nino: Baby, calzado: Footprints, accesorios: Watch, comida: Cookie, skincare: Droplets, juguetes: Blocks, hogar: House, electronica: Plug }
export function IconoZona({ it, size = 17 }) {
  const Icono = it.apartado_fragil ? TriangleAlert : ICONO[zonaDe(it).clave] || Package
  return <Icono size={size} aria-hidden />
}

export const estaHecho = (it, v) => hechoEstado(it) || (v.recolector ? !!v.recogidos[it.id] : contadasDe(it, v.conteo) >= piezasDe(it))

// El botón de cada artículo: el que empaca cuenta pieza por pieza; el que
// recoge solo dice que ya lo trajo.
export function BotonListo({ it, v, acc }) {
  const n = piezasDe(it), van = contadasDe(it, v.conteo), hecho = estaHecho(it, v), fr = it.apartado_fragil
  if (it.estado === 'Entregado') return <p className="em-sello"><Truck size={20} aria-hidden />Entregado</p>
  // Empacado de varias piezas: para sacar una se usan los tres puntos.
  const fijo = it.estado === 'empacado' || (!v.recolector && hecho && n > 1)
  const texto = v.recolector ? (hecho ? 'Recogido' : n > 1 ? `Recoger las ${n}` : 'Recoger')
    : hecho ? (fr ? 'Aparte' : 'En la bolsa') : `${fr ? 'Apartar' : 'Meter'}${n > 1 ? ` ${van + 1} de ${n}` : ''}`
  return (
    <button type="button" className="em-lst" aria-pressed={hecho} disabled={fijo} onClick={() => (v.recolector ? acc.recoger(it) : acc.contar(it, hecho ? 0 : van + 1))}>
      {hecho && <Check size={20} strokeWidth={3} aria-hidden />}{texto}
    </button>
  )
}

export const Talla = ({ it }) => { const { talla } = separarTalla(it.descripcion); return talla && <span className={`em-talla ${piezasDe(it) > 1 ? 'corta' : ''}`}>Talla {talla}</span> }
export const Por = ({ it }) => piezasDe(it) > 1 && <span className="em-por">×{piezasDe(it)}</span>

export function Tarjeta({ it, v, acc }) {
  const { nombre } = separarTalla(it.descripcion)
  const n = piezasDe(it), van = contadasDe(it, v.conteo), hecho = estaHecho(it, v), traido = !!v.recogidos[it.id]
  return (
    <article className={`em-art ${it.apartado_fragil ? 'fr' : ''} ${v.falta && !hecho ? 'falta' : ''} ${hecho ? 'si' : ''}`}>
      <button type="button" className="em-ft" aria-label={`Agrandar la foto de ${nombre}`} onClick={() => acc.foto(it)}>
        <Foto url={v.foto(it)}>{it.imagen_url ? 'Foto sin cargar' : 'Sin foto'}</Foto>
        {hecho && <span className="em-ya"><Check size={25} strokeWidth={3} aria-hidden /></span>}
        <Talla it={it} /><Por it={it} />
      </button>
      <div className="em-tx">
        <div className={`em-zo ${it.apartado_fragil ? 'fr' : ''}`}>
          <IconoZona it={it} /><span>{it.apartado_fragil ? 'Frágil, va aparte' : zonaDe(it).nombre}</span>
          {it.estado !== 'Entregado' && <button type="button" className="em-mas" aria-label={`Opciones de ${nombre}`} onClick={() => acc.mas(it)}><Ellipsis size={22} aria-hidden /></button>}
        </div>
        <b>{nombre || 'Sin nombre'}</b>
        {v.enEquipo && !hechoEstado(it) && (v.recolector
          ? van > 0 && <span className="em-otro ok"><PackageCheck size={16} aria-hidden />{van >= n ? 'Ya en la bolsa' : `${van} de ${n} en la bolsa`}</span>
          : !hecho && <span className={`em-otro ${traido ? 'ok' : ''}`}>{traido ? <Check size={16} aria-hidden /> : <Footprints size={16} aria-hidden />}{traido ? 'Ya lo trajeron' : 'Falta traerlo'}</span>)}
        {!v.recolector && n > 1 && !hechoEstado(it) && n <= 12 && <span className="em-pun" aria-hidden>{Array.from({ length: n }, (_, k) => <i key={k} className={k < van ? 'si' : ''} />)}</span>}
      </div>
      <BotonListo it={it} v={v} acc={acc} />
    </article>
  )
}

export function EstadoCliente({ c, v }) {
  if (c.status === 'empacado') return <Sello tono="ok"><Check size={15} aria-hidden />Empacado</Sello>
  if (c.status === 'entregado') return <Sello tono="az"><Truck size={15} aria-hidden />Entregado</Sello>
  if (c.status === 'nada') return c.pendienteItems.length ? <Sello tono="ojo">Pendiente</Sello> : <Sello>Sin llegar</Sello>
  const n = v ? c.van.reduce((s, it) => s + contadasDe(it, v.conteo), 0) : 0
  return n ? <Sello tono="ojo">{n} de {sumar(c.van)}</Sello> : <Sello>Por empacar</Sello>
}

// Lo que no va en la bolsa hoy, pero es de este cliente.
function Fuera({ c, v, acc }) {
  const l = [...c.pendienteItems, ...c.noLlegoItems]
  if (!l.length) return null
  return (
    <div>
      {l.map(it => (
        <div key={it.id} className="em-fuera">
          <button type="button" className="em-chica" aria-label={`Agrandar la foto de ${it.descripcion}`} onClick={() => acc.foto(it)}><Foto url={v.foto(it)} /></button>
          <div className="dm-q"><b>{it.descripcion}{piezasDe(it) > 1 && `, ${piezasDe(it)} piezas`}</b>{it.estado === 'pendiente' ? <Sello tono="ojo">Pendiente</Sello> : <Sello tono="mal">No llegó</Sello>}</div>
          <button type="button" className="pv-claro" disabled={v.ocupado} onClick={() => acc.marcar('regresar', it)}>Ya llegó</button>
        </div>
      ))}
    </div>
  )
}

function Bolsas({ c, v, acc }) {
  if (v.recolector || !c.items.some(it => it.estado !== 'Entregado')) return null
  return (
    <div className="em-bol" role="group" aria-label="Tipo de bolsa">
      {BOLSAS.map(([k, nombre, sub, tam]) => (
        <button key={k} type="button" aria-pressed={c.tipoEmpaque === k} disabled={v.ocupado} onClick={() => acc.bolsa(k)}><ShoppingBag size={tam} aria-hidden />{nombre}<small>{sub}</small></button>
      ))}
    </div>
  )
}

function Terminar({ c, v, acc }) {
  if (c.status === 'entregado') return <p className="em-avi" style={{ justifyContent: 'center', flex: 1 }}><Truck size={20} aria-hidden />Ya se entregó</p>
  if (v.recolector) {
    const f = c.van.filter(it => !estaHecho(it, v)).length
    return <p className={`em-avi ${f ? 'am' : ''}`} role="status" style={{ justifyContent: 'center', flex: 1 }}>{f ? `${f === 1 ? 'Falta 1' : `Faltan ${f}`} por recoger` : <><Check size={20} aria-hidden />Todo recogido</>}</p>
  }
  if (c.status === 'nada') return <button type="button" className="pv-btn dm-g" onClick={acc.siguiente}>Pasar al siguiente<ArrowRight size={22} aria-hidden /></button>
  if (c.status === 'empacado') return <button type="button" className="pv-claro dm-g" disabled={v.ocupado} onClick={acc.terminar}><Check size={21} aria-hidden />Empacado, desmarcar</button>
  const f = c.van.reduce((s, it) => s + piezasDe(it) - contadasDe(it, v.conteo), 0)
  return <button type="button" className={`pv-btn dm-g ${f ? '' : 've'}`} disabled={v.ocupado} onClick={acc.terminar}>{v.ocupado ? 'Guardando…' : f ? `${plural(f, 'pieza', 'piezas')} por meter` : <><CircleCheck size={24} aria-hidden />Cliente empacado</>}</button>
}

// Van junto al botón de terminar y no arriba de las fotos: así, cuando
// aparecen o se quitan, la pantalla no se mueve bajo el dedo.
function Avisos({ c, v, acc }) {
  return (
    <>
      {v.sinRed && <p className="em-avi ro" role="alert"><WifiOff size={20} aria-hidden />Sin conexión. Lo que marques no se guarda.</p>}
      {v.ocupadoPor && <p className="em-avi ro"><Lock size={20} aria-hidden />{quien(v.ocupadoPor)} está empacando a este cliente</p>}
      {!v.ocupadoPor && v.ajeno && <p className="em-avi am">Este cliente es de otro equipo</p>}
      {v.recolector && (
        <p className="em-avi"><Footprints size={20} aria-hidden />
          <span>{!v.guia ? 'Esperando a que tu compañero abra un cliente' : v.siguiendo ? 'Sigues a tu empacador' : `Tu empacador va en ${v.guia.cliente_actual_nombre || 'otro cliente'}`}</span>
          {v.guia && <button type="button" className="pv-claro" onClick={() => acc.seguir(!v.siguiendo)}>{v.siguiendo ? 'Dejar' : 'Seguir'}</button>}
        </p>
      )}
      {c.status === 'pendiente' && !v.recolector && !c.tipoEmpaque && c.items.length > 0 && c.van.every(it => estaHecho(it, v)) && <p className="em-avi am"><ShoppingBag size={20} aria-hidden />Falta elegir la bolsa</p>}
    </>
  )
}

const Flecha = ({ k, v, acc, clase }) => (
  <button type="button" className={`pv-claro ${clase || ''}`} aria-label={k < 0 ? 'Cliente anterior' : 'Cliente siguiente'} disabled={k < 0 ? v.indice === 0 : v.indice >= v.total - 1} onClick={() => acc.paso(k)}>{k < 0 ? <ChevronLeft size={26} aria-hidden /> : <ChevronRight size={26} aria-hidden />}</button>
)

export default function Mesa({ c, v, acc, refCliente }) {
  const t = v.recolector ? c.van.length : sumar(c.van)
  const a = v.recolector ? c.van.filter(it => estaHecho(it, v)).length : c.van.reduce((s, it) => s + contadasDe(it, v.conteo), 0)
  return (
    <div className="em-dos">
      <section className="pv-vidrio cj-ta" ref={refCliente}>
        <div className="em-cli">
          <Flecha k={-1} v={v} acc={acc} />
          <div className="dm-q"><span className="cj-su">Cliente {v.numero(c)} de {v.deCuantos}{c.telefono && `, ${c.telefono}`}</span><h2>{c.nombre}</h2></div>
          <EstadoCliente c={c} v={v} />
          <Flecha k={1} v={v} acc={acc} />
        </div>
        {c.van.length > 0 ? <div className="em-fotos">{c.van.map(it => <Tarjeta key={it.id} it={it} v={v} acc={acc} />)}</div> : <p className="ct-nada">No hay nada que empacar de este cliente</p>}
        <Fuera c={c} v={v} acc={acc} />
      </section>
      <div className="em-lado">
        <section className="pv-vidrio cj-ta">
          <h2>{v.recolector ? 'Por recoger' : 'La bolsa'}</h2>
          <div className={`em-cuen ${a >= t ? 'ok' : ''}`}><b>{a}</b><span>de {v.recolector ? plural(t, 'artículo recogido', 'artículos recogidos') : plural(t, 'pieza lista', 'piezas listas')}</span></div>
          <Bolsas c={c} v={v} acc={acc} />
          <div className="em-pc cj-ta" style={{ padding: 0 }}><Avisos c={c} v={v} acc={acc} /><Terminar c={c} v={v} acc={acc} /></div>
        </section>
        {v.siguen.length > 0 && !v.recolector && (
          <section className="pv-vidrio cj-ta em-pc">
            <h2>Siguen</h2>
            <div>{v.siguen.map(x => <FilaCliente key={x.cliente_id} c={x} v={v} onElegir={() => acc.ver(x.cliente_id)}><ChevronRight size={22} aria-hidden /></FilaCliente>)}</div>
          </section>
        )}
      </div>
      <div className="em-fija">
        <Avisos c={c} v={v} acc={acc} />
        <div><Flecha k={-1} v={v} acc={acc} clase="em-ir" /><Terminar c={c} v={v} acc={acc} /><Flecha k={1} v={v} acc={acc} clase="em-ir" /></div>
      </div>
    </div>
  )
}

export function FilaCliente({ c, v, actual, onElegir, children }) {
  return (
    <button type="button" className="em-fi" aria-current={actual} onClick={onElegir}>
      <span className="dm-num">{v.numero(c)}</span>
      <span className="dm-q"><b>{c.nombre}</b><span className="cj-su">{c.van.length ? plural(sumar(c.van), 'pieza', 'piezas') : 'Nada por empacar'}{c.fragilItems.length > 0 && ', lleva frágil'}</span></span>
      {children}
    </button>
  )
}

const VACIO = { fr: 'No hay frágiles en esta entrega', pe: 'No hay pendientes en esta entrega', nl: 'Todo llegó en esta entrega' }
// Las tres pestañas de lo que va aparte, de todos los clientes.
export function Aparte({ tipo, clientes, v, acc }) {
  const l = clientes.flatMap(c => c[{ fr: 'fragilItems', pe: 'pendienteItems', nl: 'noLlegoItems' }[tipo]].map(it => [it, c]))
  if (!l.length) return <section className="pv-vidrio cj-ta"><div className="cj-bien"><Check size={21} aria-hidden />{VACIO[tipo]}</div></section>
  return (
    <div className="em-ap">
      {l.map(([it, c]) => (
        <article key={it.id} className="pv-vidrio em-apc">
          <button type="button" className="em-ft" aria-label={`Agrandar la foto de ${it.descripcion}`} onClick={() => acc.foto(it)}><Foto url={v.foto(it)}>{it.imagen_url ? 'Sin cargar' : 'Sin foto'}</Foto></button>
          <div className="dm-q">
            <b>{it.descripcion}</b>
            <span className="cj-su">{c.nombre}, {plural(piezasDe(it), 'pieza', 'piezas')}</span>
            <div className="cj-acc">
              {it.estado === 'Entregado' ? <Sello tono="az"><Truck size={15} aria-hidden />Entregado</Sello> : tipo === 'fr' ? (
                <>
                  <button type="button" className="pv-claro" onClick={() => acc.ver(c.cliente_id)}>Ver cliente</button>
                  <button type="button" className="pv-claro" disabled={v.ocupado} onClick={() => acc.marcar('fragil', it, false)}>Ya no es frágil</button>
                </>
              ) : (
                <>
                  <button type="button" className="pv-btn" disabled={v.ocupado} onClick={() => acc.marcar('regresar', it)}>Ya llegó</button>
                  {tipo === 'nl' && v.otraEntrega && <button type="button" className="pv-claro" disabled={v.ocupado} onClick={() => acc.mover(it)}>Pasar a la del {v.otraEntrega.dia}</button>}
                  <button type="button" className="pv-claro dm-rojo" disabled={v.ocupado} onClick={() => acc.cancelar(it, c)}>Cancelar pedido</button>
                </>
              )}
            </div>
          </div>
        </article>
      ))}
    </div>
  )
}
