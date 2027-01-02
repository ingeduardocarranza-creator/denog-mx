'use client'
// Inventario: se cuenta por sección escaneando pieza por pieza, se busca otra
// vez lo que no cuadra y el admin acepta las diferencias. Lo usan el admin y
// los colaboradores; Revisar es solo del admin.
import '@/app/components/pos/vidrio.css'
import '@/app/components/catalogo/catalogo.css'
import '@/app/components/caja/caja.css'
import '@/app/components/domicilios/domicilios.css'
import '@/app/components/inventario/inventario.css'
import { useCallback, useEffect, useRef, useState } from 'react'
import Encabezado from '@/app/components/catalogo/Encabezado'
import { Espera } from '@/app/components/caja/Piezas'
import { useAvisos } from '@/app/components/pedidos/Piezas'
import { Contar, Secciones } from '@/app/components/inventario/Contar'
import { Historial, Revisar } from '@/app/components/inventario/Revisar'
import Terminar from '@/app/components/inventario/Terminar'
import { mismoCodigo } from '@/lib/catalogo/costo'
import { plural } from '@/lib/inventario/cuentas'

const pedir = (query = '', cuerpo, method = 'PATCH') => fetch(`/api/inventario${query}`, cuerpo && { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) })
  .then(async r => (r.status === 401 ? { ok: false, mensaje: 'Tu sesión se venció. Vuelve a entrar.' } : r.json()))
  .catch(() => ({ ok: false, mensaje: 'Sin conexión. Intenta otra vez.' }))
const DE = { con: '', rev: '?pendientes=1', his: '?historial=1' }

export default function Inventario() {
  const [admin, setAdmin] = useState(null)
  const [tab, setTab] = useState('con')
  const [datos, setDatos] = useState({})           // { con, rev, his }
  const [error, setError] = useState('')
  const [conteo, setConteo] = useState(null)       // { id, categoria, items }
  const [ultimo, setUltimo] = useState(null)
  const [malos, setMalos] = useState(null)         // la ventana de terminar
  const [ocupado, setOcupado] = useState(false)
  const cola = useRef(Promise.resolve())           // los toques se guardan en orden
  const enCola = useRef(0)
  const { avisar, preguntar, mensajes } = useAvisos()

  const leer = useCallback(async k => {
    const d = await pedir(DE[k])
    setError(d.ok ? '' : d.mensaje)
    if (d.ok) setDatos(x => ({ ...x, [k]: k === 'con' ? d : k === 'rev' ? d.pendientes : d.conteos }))
  }, [])
  useEffect(() => {
    let a = false
    try { a = JSON.parse(localStorage.getItem('cliente') || '{}')?.rol === 'admin' } catch {}
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setAdmin(a)
    leer('con')
    if (a) leer('rev')
  }, [leer])

  const leerConteo = useCallback(async id => {
    const d = await pedir(`?id=${id}`)
    if (!d.ok) { avisar(d.mensaje, true); return null }
    // Si hay toques guardándose, lo leído ya es viejo: se vuelve a leer al final.
    if (!enCola.current) setConteo({ ...d.sesion, items: d.items })
    return d
  }, [avisar])

  // Otro celular puede estar contando la misma sección.
  const id = conteo?.id
  useEffect(() => {
    if (!id) return
    const f = () => { if (document.visibilityState === 'visible' && !enCola.current) leerConteo(id) }
    document.addEventListener('visibilitychange', f)
    return () => document.removeEventListener('visibilitychange', f)
  }, [id, leerConteo])
  // A medio guardar, avisa antes de cerrar la página.
  useEffect(() => {
    const f = e => { if (enCola.current) { e.preventDefault(); e.returnValue = '' } }
    window.addEventListener('beforeunload', f)
    return () => window.removeEventListener('beforeunload', f)
  }, [])

  const cambiarTab = k => { setTab(k); setError(''); setConteo(null); setMalos(null); leer(k) }
  const salir = async () => { await cola.current; setMalos(null); setConteo(null); leer('con') }
  const abrir = async categoria => {
    setOcupado(true)
    const d = await pedir('', { categoria }, 'POST')
    if (d.ok) { setUltimo(null); await leerConteo(d.id); window.scrollTo(0, 0) } else avisar(d.mensaje, true)
    setOcupado(false)
  }

  // Se ve al instante y se guarda detrás. Si algo falla, manda lo guardado.
  const sumar = (p, n) => {
    const cid = conteo.id
    setUltimo(p.id)
    setConteo(c => ({ ...c, items: c.items.map(x => { if (x.id !== p.id) return x; const t = (x.contado || 0) + n; return { ...x, contado: t > 0 ? t : null, en: new Date().toISOString() } }) }))
    enCola.current++
    cola.current = cola.current.then(async () => {
      const d = await pedir('', { accion: 'sumar', id: cid, producto_id: p.id, n })
      enCola.current--
      if (!d.ok) avisar(`No se guardó ${p.nombre}: ${d.mensaje}`, true)
      if (!enCola.current) await leerConteo(cid)
    })
  }

  const codigo = async (t, todos = [t]) => {
    const p = conteo.items.find(x => todos.some(c => mismoCodigo(x.codigo, c)))
    if (p) { sumar(p, 1); navigator.vibrate?.(60); return }
    const d = await pedir(`?codigo=${encodeURIComponent(t)}`)
    avisar(!d.ok ? d.mensaje : !d.producto ? `El código ${t} no está en el catálogo` : !d.producto.activo ? `${d.producto.nombre} está fuera de venta` : `${d.producto.nombre} es de ${d.producto.categoria}`, true)
  }

  const revisar = async () => {
    await cola.current
    const c = await leerConteo(conteo.id)
    const d = c && await pedir(`?id=${conteo.id}&revision=1`)
    if (d && !d.ok) avisar(d.mensaje, true)
    if (d?.ok) setMalos(d.malos)
  }
  const hacer = async f => { setOcupado(true); try { return await f() } finally { setOcupado(false) } }
  const cambiar = cuerpo => hacer(async () => { const d = await pedir('', { ...cuerpo, id: conteo.id }); if (!d.ok) avisar(d.mensaje, true); await revisar() })
  const guardar = motivos => hacer(async () => {
    const d = await pedir('', { id: conteo.id, motivos }, 'PUT')
    if (!d.ok) { avisar(d.mensaje, true); await revisar(); return }
    avisar(!d.diferencias ? 'Conteo guardado. Todo cuadró' : !admin ? 'Enviado. Un administrador lo revisa' : d.quedaron ? `Conteo guardado. ${plural(d.quedaron, 'diferencia quedó', 'diferencias quedaron')} en Revisar` : 'Conteo guardado y piezas ajustadas', !!(admin && d.quedaron))
    setMalos(null); setConteo(null); leer('con'); if (admin) leer('rev')
  })
  const recontar = (r, cantidad) => hacer(async () => {
    const d = await pedir('', { accion: 'recontar', detalle_id: r.id, cantidad })
    avisar(!d.ok ? d.mensaje : d.cuadra ? 'Guardado. Ya cuadra' : 'Enviado. Un administrador lo revisa', !d.ok)
    await leer('con'); if (admin) leer('rev')
  })
  const resolver = (x, aprobar) => hacer(async () => {
    const d = await pedir('', { accion: 'resolver', detalle_id: x.id, aprobar })
    avisar(!d.ok ? d.mensaje : aprobar ? 'Listo, piezas corregidas' : 'Aparece en Contar para contarlo otra vez', !d.ok)
    await leer('rev')
  })
  const noHay = async ids => { if (await preguntar({ titulo: ids.length === 1 ? '¿No hay ninguna pieza?' : `¿No hay ninguno de los ${ids.length}?`, texto: 'Se anotan en cero.', si: 'No hay', no: 'Seguir buscando' })) await cambiar({ accion: 'nohay', ids }) }

  const pestanas = [['con', 'Contar'], ...(admin ? [['rev', 'Revisar']] : []), ['his', 'Historial']]
  const listo = datos[tab]
  return (
    <div className="pv ct iv"><div className="pv-marco">
      <Encabezado seccion="Inventario" pestanas={pestanas} tab={tab} cuenta={datos.rev?.length ? { rev: datos.rev.length } : {}} onTab={cambiarTab} />
      {conteo ? <Contar categoria={conteo.categoria} items={conteo.items} ultimo={ultimo} ocupado={ocupado} onSumar={sumar} onCodigo={codigo} onSalir={salir} onTerminar={() => hacer(revisar)} />
        : admin === null || !listo || error ? <Espera error={error} texto="Cargando…" onReintentar={() => { setError(''); leer(tab) }} />
          : tab === 'con' ? <Secciones datos={listo} admin={admin} ocupado={ocupado} onAbrir={abrir} onRecontar={recontar} />
            : tab === 'rev' ? <Revisar lista={listo} ocupado={ocupado} onResolver={resolver} />
              : <Historial conteos={listo} admin={admin} />}
    </div>
      {conteo && malos && <Terminar items={conteo.items} malos={malos} admin={admin} ocupado={ocupado} onCerrar={() => setMalos(null)} onNoHay={noHay} onSalir={salir}
        onFijar={(producto_id, cantidad) => cambiar({ accion: 'fijar', producto_id, cantidad })} onGuardar={guardar} />}
      {mensajes}
    </div>
  )
}
