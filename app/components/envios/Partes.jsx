'use client'
// Piezas de Envíos foráneos: la lista, las fotos que se van marcando, la
// etiqueta del paquete que se llena sola y la cuenta.
import { useState } from 'react'
import { ArrowLeft, Banknote, Camera, Check, CircleCheck, Clock, Copy, Hand, MapPin, Package, PackageCheck, ScanBarcode, Search, Send, TriangleAlert, Wine } from 'lucide-react'
import CamaraLector from '@/app/components/CamaraLector'
import { Foto } from '@/app/components/catalogo/Piezas'
import { diaCorto } from '@/app/components/caja/Piezas'
import { Mini, Sello } from '@/app/components/domicilios/Partes'
import { fmt } from '@/app/components/pedidos/Piezas'
import { PAQUETERIAS } from '@/lib/enviosForaneos/cuentas'
import { coincide, plural } from '@/lib/estadosCuenta/lista'
import { rastreoDePaqueteria } from '@/lib/rastreo/paqueterias'
import { separarTalla } from '@/lib/tallas'

export const pesos = n => `$${fmt(n)}`
export const contar = l => l.reduce((s, p) => s + p.cantidad, 0)
const nombre = p => separarTalla(p.nombre).nombre || p.nombre || 'Artículo'
const primera = l => l.find(p => p.foto) || l[0]
const mini = p => ({ ...p, nombre: nombre(p) })

const Volver = ({ onClick }) => <button type="button" className="pv-claro ef-volver" aria-label="Volver a la lista" onClick={onClick}><ArrowLeft size={22} aria-hidden /></button>

function Campo({ q, onQ }) {
  return <label className="pv-campo"><Search size={21} aria-hidden /><input placeholder="Nombre o teléfono" value={q} onChange={e => onQ(e.target.value)} autoComplete="off" aria-label="Buscar cliente por nombre o teléfono" /></label>
}

// Sin buscar salen solo a quienes ya se les ha mandado: los demás casi siempre
// pasan a la tienda.
export function ListaClientes({ clientes, sel, onElegir }) {
  const [q, setQ] = useState('')
  const seguido = clientes.filter(c => c.enviados), busca = q.trim()
  const ver = busca ? clientes.filter(c => coincide(busca, c.nombre, c.telefono)) : seguido
  const otros = clientes.length - seguido.length
  return (
    <section className="pv-vidrio ec-lista">
      <Campo q={q} onQ={setQ} />
      <div className="ec-rol">
        {ver.length > 0 && <p className="ef-et">{busca ? plural(ver.length, 'cliente', 'clientes') : 'Les mandas seguido'}</p>}
        {ver.map(c => (
          <button key={c.id} type="button" className="ec-cl" aria-current={sel === c.id} onClick={() => onElegir(c.id)}>
            <Mini it={{ ...mini(primera(c.piezas)), cantidad: 1 }} />
            <span className="dm-q"><b>{c.nombre}</b><span className="cj-su">{c.enviados ? c.paqueteria : c.telefono}</span></span>
            <Sello tono="az"><Package size={15} aria-hidden />{contar(c.piezas)}</Sello>
          </button>
        ))}
        {!ver.length && busca && <p className="ef-vac">Nadie con piezas listas coincide.</p>}
        {!busca && <p className="cj-su ef-nota">{otros ? `${otros === 1 ? (seguido.length ? 'Otro cliente tiene' : 'Un cliente tiene') : `${seguido.length ? 'Otros ' : ''}${otros} clientes tienen`} piezas listas. Búscalo${otros === 1 ? '' : 's'} por nombre o teléfono.` : clientes.length ? '' : 'Nadie tiene piezas listas para mandar.'}</p>}
      </div>
    </section>
  )
}

export function selloEnvio(e) {
  if (e.estado === 'borrador') return e.guia && e.costo > 0 ? <Sello tono="ojo"><Hand size={15} aria-hidden />Falta aprobar</Sello> : <Sello tono="ojo"><ScanBarcode size={15} aria-hidden />Falta la guía</Sello>
  if (e.estado === 'aprobado') return <Sello tono="mal"><TriangleAlert size={15} aria-hidden />No le llegó el aviso</Sello>
  return e.falta > 0 ? <Sello tono="ojo"><Clock size={15} aria-hidden />Falta su pago {pesos(e.falta)}</Sello> : <Sello tono="ok"><Check size={15} aria-hidden />Pagado y avisado</Sello>
}

export function ListaEnvios({ envios, sel, vacio, onElegir }) {
  const [q, setQ] = useState('')
  const ver = q.trim() ? envios.filter(e => coincide(q, e.nombre, e.telefono) || e.guia.toLowerCase().includes(q.trim().toLowerCase())) : envios
  return (
    <section className="pv-vidrio ec-lista">
      {envios.length > 6 && <Campo q={q} onQ={setQ} />}
      <div className="ec-rol">
        {ver.map(e => (
          <button key={e.id} type="button" className="ec-cl" aria-current={sel === e.id} onClick={() => onElegir(e.id)}>
            {e.piezas.length > 0 && <Mini it={{ ...mini(primera(e.piezas)), cantidad: 1 }} />}
            <span className="dm-q"><b>{e.nombre}</b><span className="cj-su">{diaCorto(e.en)}</span><span className="ef-se">{selloEnvio(e)}</span></span>
          </button>
        ))}
        {!ver.length && <p className="ef-vac">{q.trim() ? 'Nadie coincide.' : vacio}</p>}
      </div>
    </section>
  )
}

// Barras de adorno, para reconocer de un vistazo que la guía ya está puesta. No
// se escanean: la buena es la de la paquetería.
function Barras({ guia }) {
  const t = `9${guia.replace(/\W/g, '')}7`.slice(0, 26), r = []
  let x = 0
  for (const ch of t) {
    const k = ch.charCodeAt(0)
    for (const b of [1 + k % 3, 1 + (k >> 1) % 2, 1 + (k >> 2) % 3, 2 + k % 2]) { r.push([x, b]); x += b + 1 + (k + b) % 2 }
  }
  return <svg viewBox={`0 0 ${x} 44`} preserveAspectRatio="none" aria-hidden>{r.map(([a, b]) => <rect key={a} x={a} width={b} height="44" />)}</svg>
}

export function Etiqueta({ cliente, telefono, paqueteria, guia, costo, piezas }) {
  const g = String(guia || '').trim()
  return (
    <div className="ef-etq">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <div className="ef-e1"><img src="/logo-menu.webp" alt="Denog" /><b>{paqueteria || 'Paquetería'}</b></div>
      <div className="ef-e2"><small>Para</small><h3>{cliente}</h3><span>{telefono || 'Sin teléfono'}</span></div>
      <div className="ef-e3"><div><small>Van</small><b>{piezas ? plural(piezas, 'pieza', 'piezas') : 'Sin registrar'}</b></div><div><small>Envío</small><b>{costo > 0 ? pesos(costo) : 'Falta'}</b></div></div>
      <div className="ef-e4">{g ? <><Barras guia={g} /><b>{g}</b></> : <i><ScanBarcode size={26} aria-hidden />Aquí va la guía</i>}</div>
    </div>
  )
}

export function Cuenta({ filas, falta, favor = 0, listo = 'Todo pagado' }) {
  return (
    <div className="ef-cta">
      {filas.map(([n, v, ok]) => <div key={n}><span>{n}</span><b className={ok ? 'ok' : ''}>{v == null ? '–' : pesos(v)}</b></div>)}
      <div className="tt"><span>{falta > 0 ? 'Le falta' : favor > 0 ? 'A favor' : listo}</span><b className={falta > 0 ? '' : 'ok'}>{falta > 0 ? pesos(falta) : favor > 0 ? pesos(favor) : <CircleCheck size={28} aria-hidden />}</b></div>
    </div>
  )
}

// Paquetería, guía y costo. La pistola escribe como teclado en el campo de la
// guía; en el celular se usa la cámara.
export function Datos({ f, pon, ultimo }) {
  const [camara, setCamara] = useState(false)
  const otra = f.otra || (f.paqueteria && !PAQUETERIAS.includes(f.paqueteria))
  return (
    <div className="ef-dat">
      <div><p className="ef-lb">Paquetería</p>
        <div className="dm-chips">
          {PAQUETERIAS.map(p => <button key={p} type="button" className="dm-chip" aria-pressed={!otra && f.paqueteria === p} onClick={() => pon({ paqueteria: p, otra: false })}>{p}</button>)}
          <button type="button" className="dm-chip" aria-pressed={!!otra} onClick={() => pon({ otra: true, paqueteria: otra ? f.paqueteria : '' })}>Otra</button>
        </div>
        {otra && <input className="dm-tx ef-otra" autoFocus={!f.paqueteria} value={f.paqueteria} placeholder="¿Cuál paquetería?" aria-label="Nombre de la paquetería" onChange={e => pon({ paqueteria: e.target.value, otra: true })} />}
      </div>
      <div><label className="ef-lb" htmlFor="ef-guia">Número de guía</label>
        <div className="ef-jun">
          <input id="ef-guia" className="dm-tx" value={f.guia} placeholder="Escríbela o usa la pistola" autoComplete="off" autoCapitalize="characters" onChange={e => pon({ guia: e.target.value })} />
          <button type="button" className="pv-claro" aria-label="Escanear la guía con la cámara" aria-pressed={camara} onClick={() => setCamara(!camara)}><Camera size={23} aria-hidden /></button>
        </div>
        <CamaraLector abiertaExterna={camara} alCambiar={setCamara} cerrarAlLeer claseCerrar="pv-claro" ayuda="Apunta al código de la guía" onLeer={t => { pon({ guia: t[0] }); return true }} />
      </div>
      <div><label className="ef-lb" htmlFor="ef-costo">Costo del envío, con empaque</label>
        <div className="ef-jun">
          <input id="ef-costo" className="dm-tx" type="number" inputMode="decimal" min="0" step="0.01" value={f.costo} placeholder="$0" onChange={e => pon({ costo: e.target.value })} />
          {ultimo > 0 && <button type="button" className="pv-claro" onClick={() => pon({ costo: String(ultimo) })}>Igual que antes {pesos(ultimo)}</button>}
        </div>
      </div>
    </div>
  )
}

export function Piezas({ cliente, grupos, fuera, marcas, onMarcar, onEntrega, onVolver }) {
  const van = grupos.filter(g => !fuera[g.id]).flatMap(g => g.piezas), ya = van.filter(p => marcas[p.id]).length
  return (
    <section className="pv-vidrio cj-ta">
      <div className="ef-cli"><Volver onClick={onVolver} /><div className="dm-q"><h2>{cliente.nombre}</h2><p className="cj-su">Toca cada pieza cuando la metas a la caja</p></div></div>
      <div className="ec-bar ef-bar" role="status"><b>{van.length && ya === van.length ? 'La caja está completa' : `${ya} de ${van.length} artículos revisados`}</b><i><s style={{ width: `${van.length ? ya / van.length * 100 : 0}%` }} /></i></div>
      {grupos.map(g => {
        const no = fuera[g.id], n = g.piezas.filter(p => marcas[p.id]).length, t = g.fecha ? `Entrega del ${diaCorto(g.fecha)}` : 'Sin entrega'
        return (
          <section key={g.id} className={`dm-ent ${no ? 'ef-no' : ''}`}>
            <div className="dm-ec ef-ec"><b>{t}</b>{!no && <Sello tono={n === g.piezas.length ? 'ok' : 'ojo'}>{n} de {g.piezas.length}</Sello>}
              {grupos.length > 1 && <span className="ef-va">{no ? 'No va' : 'Sí va'}<button type="button" className="ct-sw" role="switch" aria-label={`Mandar la ${t.toLowerCase()}`} aria-checked={!no} onClick={() => onEntrega(g.id)} /></span>}
            </div>
            {!no && (
              <div className="ef-fots">
                {g.piezas.map(p => {
                  const { talla } = separarTalla(p.nombre)
                  return (
                    <button key={p.id} type="button" className="ef-fot" aria-pressed={!!marcas[p.id]} onClick={() => onMarcar(p.id)}>
                      <span className="ef-im"><Foto url={p.foto} />{p.cantidad > 1 && <b>{p.cantidad}</b>}<i><Check size={46} strokeWidth={3} aria-hidden /></i></span>
                      <strong>{nombre(p)}</strong>
                      <small>{[talla && `Talla ${talla}`, p.cantidad > 1 && `${p.cantidad} piezas`].filter(Boolean).join(' · ')}{p.fragil && <em><Wine size={14} aria-hidden />Frágil</em>}</small>
                    </button>
                  )
                })}
              </div>
            )}
          </section>
        )
      })}
      {cliente.faltan > 0 && <div className="ec-avi am"><Clock size={20} aria-hidden /><span>{cliente.faltan === 1 ? 'Un artículo no ha llegado a la tienda. No va' : `${cliente.faltan} artículos no han llegado a la tienda. No van`} en esta caja.</span></div>}
    </section>
  )
}

export function Resumen({ envios, soloDeben, onSolo }) {
  const debe = envios.reduce((s, e) => s + e.falta, 0)
  return (
    <section className="pv-vidrio ef-res">
      <div className="dm-dt"><small>Enviados</small><b>{envios.length}</b></div>
      <div className="dm-dt"><small>En envíos</small><b>{pesos(envios.reduce((s, e) => s + e.costo, 0))}</b></div>
      <div className="dm-dt"><small>Falta que te paguen</small><b className={debe ? 'ef-rj' : 'ok'}>{pesos(debe)}</b></div>
      <button type="button" className="ct-cat" aria-pressed={soloDeben} onClick={onSolo}>Solo los que deben</button>
    </section>
  )
}

// Un envío ya guardado: por terminar (falta guía o aprobar) o ya en camino.
export function Ficha({ e, admin, f, pon, ocupado, avisar, onVolver, onGuardar, onAprobar, onPago, onAviso, onCancelar }) {
  const borrador = e.estado === 'borrador'
  const d = borrador ? { paqueteria: f.paqueteria, guia: f.guia, costo: Number(f.costo) || 0 } : e
  const falta = faltaDatos(d)
  const r = !borrador && rastreoDePaqueteria(e.paqueteria, e.guia)
  const copiar = async () => { try { await navigator.clipboard.writeText(e.guia); avisar('Guía copiada') } catch { avisar(`La guía es ${e.guia}`) } }
  return (
    <section className="pv-vidrio cj-ta">
      <div className="ef-cli"><Volver onClick={onVolver} /><div className="dm-q"><h2>{e.nombre}</h2><p className="cj-su">{borrador ? `${e.por ? `Lo armó ${e.por.split(' ')[0]}, ` : ''}${diaCorto(e.en)}` : `Salió el ${diaCorto(e.en)}`}{e.fechas.length > 0 && ` · entrega${e.fechas.length > 1 ? 's' : ''} del ${e.fechas.map(diaCorto).join(', ')}`}</p></div></div>
      <div className="ef-fe">
        <div className="cj-col">
          <Etiqueta cliente={e.nombre} telefono={e.telefono} {...d} piezas={contar(e.piezas)} />
          {e.piezas.length > 0 && <div className="ef-tira">{e.piezas.map(p => <Mini key={p.id} it={mini(p)} grande />)}</div>}
          {e.notas && <p className="cj-su">Nota: {e.notas}</p>}
        </div>
        <div className="cj-col">
          {borrador ? (
            <>
              <Datos f={f} pon={pon} />
              {e.guia && e.piezas.length > 0 && <p className="cj-su">Ya tiene guía: sus piezas ya salieron de la tienda.</p>}
              {admin
                ? <button type="button" className="pv-btn dm-g ve" disabled={!!falta || ocupado} onClick={onAprobar}><Send size={21} aria-hidden />{falta || 'Aprobar y avisarle'}</button>
                : <p className="ec-avi"><Hand size={20} aria-hidden /><span>{falta || 'Ya está completo. Un administrador lo aprueba.'}</span></p>}
              <button type="button" className="pv-claro dm-g" disabled={ocupado} onClick={onGuardar}><PackageCheck size={20} aria-hidden />Guardar</button>
              <button type="button" className="ef-lnk" disabled={ocupado} onClick={onCancelar}>Regresar las piezas a la tienda</button>
            </>
          ) : (
            <>
              <Cuenta filas={[['Envío', e.costo], ['Ya pagó', e.pagado, 1]]} falta={e.falta} listo="Envío pagado" />
              {e.estado === 'aprobado' && <div className="ec-avi ro"><TriangleAlert size={20} aria-hidden /><span>{e.telefono ? 'El aviso de WhatsApp no salió. Revisa su teléfono y mándalo otra vez.' : 'No tiene teléfono guardado. Agrégalo en Clientes y mándale el aviso.'}</span></div>}
              {e.falta > 0 && <button type="button" className="pv-btn dm-g ve" disabled={ocupado} onClick={onPago}><Banknote size={21} aria-hidden />Registrar su pago</button>}
              <div className="ef-dos">
                <button type="button" className="pv-claro dm-g" onClick={copiar}><Copy size={19} aria-hidden />Copiar guía</button>
                {r && <a className="pv-claro dm-g" href={r.url} target="_blank" rel="noopener noreferrer"><MapPin size={19} aria-hidden />Rastrear</a>}
              </div>
              <button type="button" className="pv-claro dm-g" disabled={ocupado} onClick={onAviso}><Send size={19} aria-hidden />Mandar el aviso otra vez</button>
              {admin && <button type="button" className="ef-lnk" disabled={ocupado} onClick={onCancelar}>Cancelar este envío</button>}
            </>
          )}
        </div>
      </div>
    </section>
  )
}

export const faltaDatos = d => (!String(d.paqueteria || '').trim() ? 'Elige la paquetería' : !String(d.guia || '').trim() ? 'Falta el número de guía' : !(Number(d.costo) > 0) ? 'Falta el costo del envío' : '')
