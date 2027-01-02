'use client'
import './recoger.css'
// "Voy por mi pedido": el cliente avisa, la tienda se lo deja listo en el
// mostrador y aquí ve cómo va. No elige qué se lleva: va todo lo que ya está.
import { useCallback, useEffect, useRef, useState } from 'react'
import { ChevronDown, CircleCheck, MapPin, QrCode, Send, Store } from 'lucide-react'
import { aLas, cierreDeHoy, horasDeHoy, proximaApertura } from '../../../lib/recogidas/horario'
import { useMarco } from './Marco'
import { cuantos, diaMes, Mini, Pasos, Ventana } from './Piezas'

const CADA = 20000
const llamar = (method, cuerpo) => fetch('/api/cliente/recogida', { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) })
  .then((r) => r.json()).catch(() => ({ ok: false, mensaje: 'No hay conexión. Intenta otra vez.' }))

// Nombre de la entrega y sus fotos; al tocarla se abre. Solo para consultar.
function Pedidos({ grupos, camino = [] }) {
  const [abierto, setAbierto] = useState(null)
  const todos = [...(grupos || []), ...camino]
  return (
    <div>{todos.map((g) => (
      <div key={g.k} className="rc-ped">
        <button type="button" aria-expanded={abierto === g.k} onClick={() => setAbierto(abierto === g.k ? null : g.k)}>
          <span className="q"><b>{g.tipo === 'tienda' ? 'De la tienda' : `Entrega ${diaMes(g.fecha)}`}</b>{cuantos(g.piezas, 'pieza', 'piezas')}{g.camino ? ', viene en camino' : g.fragiles ? `, ${cuantos(g.fragiles, 'frágil', 'frágiles')}` : ''}</span>
          {abierto !== g.k && <span className="tira">{g.items.slice(0, 3).map((i, n) => <Mini key={n} url={i.foto} />)}</span>}
          <ChevronDown className="ch2" size={22} />
        </button>
        {abierto === g.k && <div className="rc-fotos">{g.items.map((i, n) => <figure key={n}><Mini url={i.foto} cantidad={i.cantidad} />{i.nombre}{i.buscando ? <em className="r">Lo estamos buscando</em> : i.fragil ? <em>Frágil</em> : null}</figure>)}</div>}
      </div>
    ))}</div>
  )
}

export default function Recoger({ cuenta, onVer, onEntregado }) {
  const { avisar } = useMarco()
  const [d, setD] = useState(null)
  const [fotos, setFotos] = useState(null)
  const [ventana, setVentana] = useState(null) // 'avisar' | 'pedido'
  const [horas, setHoras] = useState([])
  const [hora, setHora] = useState(null)
  const [otro, setOtro] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')
  const habia = useRef(false)

  const cargar = useCallback(async (conFotos) => {
    const x = await fetch(`/api/cliente/recogida${conFotos ? '?fotos' : ''}`, { cache: 'no-store' }).then((r) => r.json()).catch(() => null)
    if (!x?.ok) return
    setD(x)
    if (x.grupos) setFotos(x.grupos)
  }, [])
  useEffect(() => { const t = setTimeout(() => cargar(true), 0); return () => clearTimeout(t) }, [cargar])

  // Mientras haya un aviso se consulta cómo va; sin aviso, no se pregunta nada.
  const r = d?.recogida || null
  const viva = !!r
  useEffect(() => {
    if (!viva) return
    const ver = () => { if (!document.hidden) cargar() }
    const reloj = setInterval(ver, CADA)
    document.addEventListener('visibilitychange', ver)
    return () => { clearInterval(reloj); document.removeEventListener('visibilitychange', ver) }
  }, [viva, cargar])
  const entregada = !!d?.entregada
  useEffect(() => {
    if (habia.current && !viva && entregada) onEntregado?.()
    habia.current = viva
  }, [viva, entregada, onEntregado])

  if (!d) return null

  const abrir = () => {
    const h = horasDeHoy()
    setHoras(h); setHora(h[0]?.valor || null); setOtro(!!r?.otro); setError(''); setVentana('avisar')
  }
  const link = r?.pase ? `${window.location.origin}/recoger/${r.pase}` : null
  const compartir = async (l = link) => {
    const texto = 'Con este link puedes recoger mi pedido en Denog. Solo enseña el código en la tienda:'
    if (navigator.share) {
      try { await navigator.share({ text: texto, url: l }); return } catch (e) { if (e.name === 'AbortError') return }
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(`${texto} ${l}`)}`, '_blank', 'noopener')
  }
  const guardar = async () => {
    setGuardando(true); setError('')
    const x = await llamar('POST', { llega_en: hora, otro })
    setGuardando(false)
    if (!x.ok) { setError(x.mensaje); return }
    setD((a) => ({ ...a, recogida: x.recogida, entregada: null })); setVentana(null)
    cargar()
    if (otro && navigator.share) compartir(`${window.location.origin}/recoger/${x.recogida.pase}`)
  }
  const accion = async (cual, listo) => {
    setGuardando(true)
    const x = await llamar('PATCH', { accion: cual })
    setGuardando(false)
    if (!x.ok) { avisar(x.mensaje); return }
    if (listo) avisar(listo)
    setVentana(null); cargar()
  }
  const camino = (cuenta?.entregas || []).filter((e) => e.estado !== 'en_tienda' && e.porRecoger.length).map((e) => ({
    k: e.k, fecha: e.fecha, camino: true, piezas: e.porRecoger.reduce((n, p) => n + (Number(p.cantidad) || 1), 0),
    items: e.porRecoger.map((p) => ({ nombre: p.descripcion, cantidad: Number(p.cantidad) || 1, fragil: p.apartado_fragil, foto: p.imagen_url_firmada || null })),
  }))

  const ventanas = (
    <>
      {ventana === 'pedido' && <Ventana titulo="Tu pedido" onCerrar={() => setVentana(null)}><Pedidos grupos={fotos} /></Ventana>}
      {ventana === 'avisar' && (
        <Ventana titulo="Voy por mi pedido" onCerrar={() => setVentana(null)}>
          <Pedidos grupos={fotos} camino={camino} />
          {!horas.length ? <div className="avi"><b>La tienda ya cerró.</b> Puedes avisarnos {proximaApertura()}.</div> : <>
            <h4>¿A qué hora llegas?</h4>
            <div className="rc-horas">{horas.map((h) => <button key={h.valor} type="button" className="ch" aria-pressed={hora === h.valor} onClick={() => setHora(h.valor)}>{h.texto}</button>)}</div>
            <p className="nota">Hoy cerramos a las {cierreDeHoy()}.</p>
            <h4>¿Quién lo recoge?</h4>
            <div className="rc-dos"><button type="button" className="ch" aria-pressed={!otro} onClick={() => setOtro(false)}>Yo</button><button type="button" className="ch" aria-pressed={otro} onClick={() => setOtro(true)}>Otra persona</button></div>
            {otro && <p className="nota">Le mandas un link con un código. No ve precios ni tu cuenta. Sirve una vez, solo hoy.</p>}
            {error && <div className="avi r" role="alert">{error}</div>}
            <button type="button" className="btn" disabled={guardando} onClick={guardar}>{guardando ? 'Avisando…' : otro ? <><Send size={20} />Avisar y mandar el link</> : 'Avisar que voy'}</button>
          </>}
        </Ventana>
      )}
    </>
  )

  if (!r) {
    if (!d.piezas) return entregada ? <section className="hoja"><h3>Ya se entregó tu pedido<CircleCheck size={28} color="#0b6e4f" /></h3><p className="nota">{d.entregada.otro ? 'Lo recogieron hoy con tu permiso.' : 'Gracias por tu Happy Shopping.'}</p></section> : null
    return (
      <section className="hoja">
        <h3>Ya puedes recoger {cuantos(d.piezas, 'pieza', 'piezas')}</h3>
        <p className="nota">Avísanos antes de salir y te lo tenemos listo en el mostrador.</p>
        <button type="button" className="btn" onClick={abrir}><Store size={21} />Voy por mi pedido</button>
        {ventanas}
      </section>
    )
  }

  const listo = r.estado === 'listo'
  return (
    <div className="rc">
      <section className={`tar ${listo ? 'rc-verde' : ''}`}>
        <h2>{listo ? (r.llego ? 'Ya sabemos que estás aquí' : 'Tu pedido está listo') : r.estado === 'avisado' ? 'Ya avisamos a la tienda' : 'Lo estamos preparando'}</h2>
        {listo
          ? <div className="rc-lug"><strong>{r.lugar}</strong><p>Es tu lugar en el mostrador.<br />{r.otro ? 'Ya lo pueden recoger.' : 'Enseña tu código al llegar.'}</p></div>
          : <p>{r.otro ? 'Los' : 'Te'} esperamos {aLas(r.llega_en)}. Aquí te avisamos cuando esté listo.</p>}
      </section>
      <section className="hoja">
        <Pasos van={listo ? 3 : r.estado === 'avisado' ? 1 : 2} pasos={['Avisaste', 'Preparando', 'Listo']} />
        {d.buscando > 0 && <div className="avi r">Seguimos buscando {cuantos(d.buscando, 'pieza', 'piezas')}. Te avisamos en cuanto aparezca.</div>}
        {r.otro
          ? <button type="button" className="btn" onClick={() => compartir()}><Send size={20} />Mandar el link</button>
          : <>
            {cuenta?.codigo && <button type="button" className="btn" onClick={() => onVer({ v: 'codigo' })}><QrCode size={21} />Enseñar mi código</button>}
            {!r.llego && <button type="button" className="cla" disabled={guardando} onClick={() => accion('llegue', 'Ya avisamos que estás aquí')}><MapPin size={19} />Ya llegué</button>}
          </>}
        <div className="rc-dos">
          <button type="button" className="ch" onClick={() => setVentana('pedido')}>Ver mi pedido</button>
          <button type="button" className="ch" onClick={abrir}>Cambiar</button>
        </div>
        <button type="button" className="link" disabled={guardando} onClick={() => accion('cancelar', 'Listo, le avisamos a la tienda')}>Ya no voy a ir</button>
      </section>
      {ventanas}
    </div>
  )
}
