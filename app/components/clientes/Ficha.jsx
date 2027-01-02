'use client'
import { useEffect, useRef, useState } from 'react'
import { Bookmark, CalendarDays, Check, ChevronRight, CircleUserRound, Clock, Eye, EyeOff, Heart, KeyRound, Lock, MapPin, MessageCircle, Pencil, Phone, PhoneOff, QrCode, Sparkles, Truck } from 'lucide-react'
import { pesos } from '@/app/components/caja/Piezas'
import { Mini, Sello } from '@/app/components/domicilios/Partes'
import { ULTIMAS, grupoDe, telefonoMal } from '@/lib/clientes/grupos'
import { dibujarQR } from '@/lib/estadosCuenta/qr'
import { plural } from '@/lib/estadosCuenta/lista'

const MES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
export const corta = f => `${Number(f.slice(8, 10))} ${MES[Number(f.slice(5, 7)) - 1].slice(0, 3)}`
const mesDe = f => `${MES[Number(f.slice(5, 7)) - 1]} ${f.slice(0, 4)}`
const iniciales = n => String(n || '').trim().split(/\s+/).slice(0, 2).map(p => p[0]).join('').toUpperCase()
export const verTelefono = t => { const n = String(t || '').replace(/\D/g, ''); return n.length === 10 ? n.replace(/(...)(...)(....)/, '$1 $2 $3') : t || '' }

export const Iniciales = ({ c, grande }) => <span className={`cte-ini ${c.activo ? grupoDe(c) : ''} ${grande ? 'xl' : ''}`} aria-hidden>{iniciales(c.nombre)}</span>

export function ultimaCompra(c, fechas) {
  if (c.prox) return 'Ya pidió para la próxima entrega'
  const k = c.co.findIndex(Boolean)
  if (k === 0) return 'Compró en la última entrega'
  if (k > 0) return `Última compra, ${corta(fechas[k])}`
  return c.an ? `Sin comprar desde antes del ${corta(fechas[fechas.length - 1])}` : 'Todavía no pide encargos'
}

const SELLO = { sintel: ['mal', PhoneOff], seguido: ['ok', Heart, 'Compra seguido'], alejados: ['ojo', Clock, 'Se alejó'], nuevos: ['az', Sparkles, 'Es cliente nuevo'] }
function SuSello({ c }) {
  if (!c.activo) return <Sello tono="mal"><Lock size={15} aria-hidden />Sin acceso</Sello>
  const [tono, Icono, texto] = SELLO[grupoDe(c)] || []
  return tono ? <Sello tono={tono}><Icono size={15} aria-hidden />{texto || (c.telefono ? 'Teléfono incompleto' : 'Falta su teléfono')}</Sello> : null
}

export function Qr({ codigo, tam = 300 }) {
  const ref = useRef(null)
  useEffect(() => { dibujarQR(ref.current.getContext('2d'), codigo, 0, 0, tam, '#2a2118') }, [codigo, tam])
  return <canvas ref={ref} width={tam} height={tam} role="img" aria-label={`Código QR ${codigo}`} />
}

const FOTOS = 5
function EnTienda({ c, d }) {
  const { items, debe, piezas } = d.tienda
  return (
    <section className="pv-vidrio cj-ta">
      <div className="cte-cab"><h2>Tiene en la tienda</h2>{(items.length > 0 || debe > 0) && <a href={`/admin/estados-cuenta?cliente=${c.id}`}>Ver cuenta<ChevronRight size={19} aria-hidden /></a>}</div>
      {items.length || debe > 0 ? (
        <div className="cte-reco">
          <div className="cte-fo" role="img" aria-label={`${plural(piezas, 'pieza', 'piezas')} por recoger`}>
            {items.slice(0, FOTOS).map(i => <span key={i.id} title={i.nombre}><Mini it={i} /></span>)}
            {items.length > FOTOS && <span className="dm-mi mas">+{items.length - FOTOS}</span>}
            {!items.length && <p className="cj-su">Ya recogió todo</p>}
          </div>
          <div className="cte-din"><small>{debe > 0 ? 'Debe' : 'Ya pagó'}</small><b className={debe > 0 ? '' : 'ok'}>{debe > 0 ? pesos(debe) : 'Todo'}</b></div>
        </div>
      ) : <p className="cj-bien"><Check size={22} aria-hidden />No tiene nada por recoger ni debe</p>}
      {d.camino && <p className="cte-mas"><Truck size={20} aria-hidden />{plural(d.camino.piezas, 'pieza', 'piezas')} en camino{d.camino.fecha && ` para el ${corta(d.camino.fecha)}`}</p>}
      {d.apartados && <p className="cte-mas"><Bookmark size={20} aria-hidden />{plural(d.apartados.piezas, 'pieza apartada', 'piezas apartadas')}{d.apartados.debe > 0 ? `, faltan ${pesos(d.apartados.debe)}` : ', ya pagadas'}</p>}
    </section>
  )
}

function Compras({ c, fechas, puntual }) {
  const max = Math.max(...c.co, 1), n = c.co.filter(Boolean).length
  return (
    <section className="pv-vidrio cj-ta">
      <div><h2>Cómo compra</h2><p className="cj-su">Sus últimas {fechas.length} entregas</p></div>
      <div className="cte-bars">
        {fechas.map((f, i) => [f, c.co[i]]).reverse().map(([f, v]) => <div key={f} className={v ? '' : 'no'}><b>{v ? pesos(Math.round(v)) : 'No pidió'}</b><i style={v ? { height: Math.round(18 + v / max * 92) } : undefined} /><span>{corta(f)}</span></div>)}
      </div>
      <div className="cte-cifs">
        <div><b>{n} de {fechas.length || ULTIMAS}</b>entregas con compra</div>
        <div><b>{n ? pesos(Math.round(c.co.reduce((s, x) => s + x, 0) / n)) : '$0'}</b>en promedio</div>
        {puntual && <div>{!puntual.con ? <><b>Sin dato</b>no ha tenido fecha límite</> : puntual.tarde ? <><b>{plural(puntual.tarde, 'vez', 'veces')}</b>{`pagó tarde, de ${puntual.con}`}</> : <><b>A tiempo</b>siempre ha pagado</>}</div>}
      </div>
    </section>
  )
}

const Dato = ({ icono: Icono, et, children }) => <div className="cte-dat"><Icono size={21} aria-hidden /><span className="dm-q"><small>{et}</small><b>{children}</b></span></div>

// Solo le sale al dueño. Se pide al tocar "Ver", nunca viene con la ficha.
function Contrasena({ c, onCambiar }) {
  const [v, setV] = useState(null)   // { clave } · { mal } · 'espera'
  const ver = async () => {
    setV('espera')
    const r = await fetch(`/api/clientes/clave?id=${c.id}`).then(r => r.json()).catch(() => ({ mensaje: 'Sin conexión. Intenta otra vez.' }))
    setV(r.ok ? { clave: r.clave } : { mal: r.mensaje })
  }
  const abierta = v && v !== 'espera' && !v.mal
  return (
    <div className="cte-dat">
      <KeyRound size={21} aria-hidden />
      <span className="dm-q" aria-live="polite"><small>Contraseña</small><b>{v?.mal || (!abierta ? '••••••••' : v.clave || 'No se guardó la que tiene')}</b>{abierta && !v.clave && <small>Ponle una nueva y esa sí la podrás ver.</small>}</span>
      {abierta && !v.clave ? <button type="button" className="pv-claro" onClick={onCambiar}>Ponerle una</button>
        : <button type="button" className="pv-claro" disabled={v === 'espera'} onClick={abierta ? () => setV(null) : ver}>{abierta ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}{abierta ? 'Ocultar' : 'Ver'}</button>}
    </div>
  )
}

export default function Ficha({ c, d, error, fechas, claveN, onAbrir, onReintentar }) {
  const mal = telefonoMal(c)
  return (
    <div className="pv-col cte-ficha">
      <section className="pv-vidrio cj-ta">
        <div className="cte-quien"><Iniciales c={c} grande /><div className="dm-q"><h2>{c.nombre}</h2><SuSello c={c} /></div></div>
        {mal && <div className="ec-avi ro"><PhoneOff size={20} aria-hidden /><span>{c.telefono ? 'Su teléfono no tiene diez números' : 'Sin teléfono no le llega nada'}</span><button type="button" className="pv-claro" onClick={() => onAbrir('datos')}>{c.telefono ? 'Corregir' : 'Ponerlo'}</button></div>}
        <div className="cte-botes">
          {mal ? <button type="button" className="pri" disabled><MessageCircle size={25} aria-hidden />Escribirle</button>
            : <button type="button" className="pri" onClick={() => onAbrir('escribir')}><MessageCircle size={25} aria-hidden />Escribirle</button>}
          <button type="button" onClick={() => onAbrir('codigo')}><QrCode size={25} aria-hidden />Su código</button>
          <button type="button" onClick={() => onAbrir('datos')}><Pencil size={25} aria-hidden />Corregir datos</button>
          <button type="button" onClick={() => onAbrir('clave')}><KeyRound size={25} aria-hidden />Nueva contraseña</button>
        </div>
      </section>
      <div className="cte-f2">
        <div className="pv-col">
          {d ? <EnTienda c={c} d={d} /> : <section className="pv-vidrio cj-espera" role={error ? 'alert' : 'status'}>{error || 'Leyendo su cuenta…'}{error && <button type="button" className="pv-claro" onClick={onReintentar}>Reintentar</button>}</section>}
          <Compras c={c} fechas={fechas} puntual={d?.puntual} />
        </div>
        <div className="pv-col">
          {c.codigo_recoleccion && <section className="pv-vidrio cj-ta"><h2>Su código para recoger</h2><div className="cte-cod"><div className="cte-qr"><Qr codigo={c.codigo_recoleccion} /></div><div><b>{c.codigo_recoleccion}</b><p className="cj-su">Lo enseña al pasar por su pedido.</p></div></div></section>}
          <section className="pv-vidrio cj-ta">
            <div className="cte-cab"><h2>Sus datos</h2><button type="button" onClick={() => onAbrir('datos')}><Pencil size={18} aria-hidden />Corregir</button></div>
            <div>
              <Dato icono={Phone} et="WhatsApp">{verTelefono(c.telefono) || 'Falta'}</Dato>
              {c.celular_contacto && <Dato icono={Phone} et="Otro celular">{verTelefono(c.celular_contacto)}</Dato>}
              <Dato icono={CircleUserRound} et="Usuario para entrar">{c.usuario}</Dato>
              {d?.puede_ver_clave && <Contrasena key={claveN} c={c} onCambiar={() => onAbrir('clave')} />}
              {d?.creado_en && <Dato icono={CalendarDays} et="Cliente desde">{mesDe(d.creado_en)}</Dato>}
              {d && (d.direcciones.length ? d.direcciones.map(x => <Dato key={x.id} icono={MapPin} et={x.alias || 'Dirección'}>{[x.direccion, x.colonia].filter(Boolean).join(', ')}</Dato>) : <Dato icono={MapPin} et="Dirección">No ha dado ninguna</Dato>)}
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}
