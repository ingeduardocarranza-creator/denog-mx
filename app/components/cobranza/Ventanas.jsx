'use client'
import { useEffect, useRef, useState } from 'react'
import { Check, Send } from 'lucide-react'
import { Caja } from '@/app/components/domicilios/Partes'
import { diaLargo } from '@/app/components/estados-cuenta/Partes'
import { PESTANA, SIN_FECHA, motivoNoEnviar, situacion, suma } from '@/lib/cobranza/estado'
import { sumarDias } from '@/lib/cobranza/automatico'
import { fmt } from '@/lib/estadosCuenta/dibujar'
import { dibujarEnNavegador } from '@/lib/estadosCuenta/navegador'
import { dicho, Nota } from './Partes'

const mayus = t => t.charAt(0).toUpperCase() + t.slice(1)
const esDomingo = f => new Date(`${f}T12:00:00`).getDay() === 0

// El mensaje y la imagen salen del mismo cálculo con que se manda.
export function Recordatorio({ c, ocupado, onMandar, onCerrar }) {
  const caja = useRef(null)
  const [v, setV] = useState(null)
  useEffect(() => {
    let vivo = true
    ;(async () => {
      try {
        const d = await fetch(`/api/cobranza/recordar?cliente_id=${c.clienteId}`, { cache: 'no-store' }).then(r => r.json())
        const lienzo = d.ok && await dibujarEnNavegador(d.datos)
        if (!vivo) return
        setV(d)
        if (lienzo) caja.current?.replaceChildren(lienzo)
      } catch { if (vivo) setV({ ok: false, mensaje: 'No se pudo preparar el mensaje. Cierra e intenta otra vez.' }) }
    })()
    return () => { vivo = false }
  }, [c.clienteId])
  return (
    <Caja titulo={`Recordatorio para ${c.nombre.split(' ')[0]}`} onCerrar={onCerrar}>
      {v && !v.ok ? <p className="dm-msg mal">{v.mensaje}</p> : (
        <section className="ec-hoja" aria-label="Como le llega por WhatsApp">
          <div className="ec-pie"><span>Así le llega por WhatsApp</span></div>
          <div className="ec-glo">
            <div className="ec-pap cz-pap" role="img" aria-label={`Estado de cuenta de ${c.nombre}`}>{!v && <p role="status">Preparando…</p>}<div ref={caja} /></div>
            {v && <p>{v.texto}</p>}
          </div>
        </section>
      )}
      <button type="button" className="pv-btn dm-g ve" disabled={ocupado || !v?.ok} onClick={onMandar}><Send size={21} aria-hidden />{ocupado ? 'Mandando…' : 'Mandar'}</button>
    </Caja>
  )
}

export const paraTodos = l => l.filter(c => PESTANA[situacion(c)] === 'cob' && !motivoNoEnviar(c, { lote: true }))

export function Todos({ clientes, hoy, onArrancar, onCerrar }) {
  const [no, setNo] = useState([])
  const van = paraTodos(clientes), si = van.filter(c => !no.includes(c.clienteId)), fuera = clientes.filter(c => !van.includes(c))
  const ven = si.filter(c => c.aviso === 'vencido'), pla = si.filter(c => c.aviso !== 'vencido'), saldo = l => fmt(suma(l, c => c.saldo))
  return (
    <Caja titulo={`Recordar a ${si.length} ${si.length === 1 ? 'cliente' : 'clientes'}`} onCerrar={onCerrar}>
      <div className="ec-res cz-res">
        <div>Ya venció<b>{ven.length}</b>{saldo(ven)}</div>
        <div>A tiempo<b>{pla.length}</b>{saldo(pla)}</div>
        <div>Suman<b>{saldo(si)}</b>por cobrar</div>
      </div>
      <div>
        {van.map(c => {
          const va = !no.includes(c.clienteId)
          return (
            <button key={c.clienteId} type="button" className="cz-marca" role="checkbox" aria-checked={va} onClick={() => setNo(va ? [...no, c.clienteId] : no.filter(x => x !== c.clienteId))}>
              <i><Check size={20} aria-hidden /></i><span className="dm-q"><b>{c.nombre}</b><Nota c={c} hoy={hoy} /></span><span className="dm-m">{fmt(c.saldo)}</span>
            </button>
          )
        })}
      </div>
      <p className="cj-su">Van uno por uno. Deja esta página abierta hasta que termine.</p>
      <button type="button" className="pv-btn dm-g ve" disabled={!si.length} onClick={() => onArrancar(si.map(c => c.clienteId))}><Send size={21} aria-hidden />Mandar a {si.length}</button>
      {fuera.length > 0 && <><h3>A estos no se les manda</h3><div>{fuera.map(c => <div key={c.clienteId} className="cz-fuera"><b>{c.nombre}</b><Nota c={c} hoy={hoy} /></div>)}</div></>}
    </Caja>
  )
}

const arreglar = (t, hoy) => mayus(t.replace(/el (\d{4}-\d\d-\d\d)/, (_, f) => (f >= SIN_FECHA ? 'que tú la quites' : dicho(f, hoy))))
export function Automaticos({ automatico, hoy, onCerrar }) {
  return (
    <Caja titulo="Avisos automáticos" onCerrar={onCerrar}>
      {!automatico.encendido && <p className="dm-msg ojo">Están apagados: esto es lo que saldría.</p>}
      <p className="cj-su">Salen solos a las 10 am: el día que se vence, a los 3 días y a los 5. No sale si ya pagó, si está en pausa, si prometió pasar o si se le recordó hoy o ayer. Domingos y 1 de enero, nada.</p>
      {!automatico.calendario.length && <p className="ct-nada">Nada programado en las próximas 3 semanas.</p>}
      {automatico.calendario.map(d => (
        <div key={d.dia} className="cz-ent">
          <div className="cz-ent-t"><b>{mayus(diaLargo(d.dia))}</b><span className="dm-m">{fmt(suma(d.mandar, m => m.saldo))}</span></div>
          {d.mandar.map(m => <div key={m.clienteId} className="cz-fuera"><b>{m.nombre}</b><span className="ec-no">{m.numero}.º aviso, {fmt(m.saldo)}</span></div>)}
          {d.omitir.map(m => <div key={m.clienteId} className="cz-fuera no"><b>{m.nombre}</b><span className="ec-no">No sale. {arreglar(m.motivo, hoy)}</span></div>)}
        </div>
      ))}
    </Caja>
  )
}

export function Anotar({ tipo, c, hoy, ocupado, onGuardar, onCerrar }) {
  const pausa = tipo === 'pausar', actual = pausa ? c.pausa?.hasta : c.promesa?.incumplida ? null : c.promesa?.fecha
  const opciones = pausa
    ? [[7, 'Una semana'], [14, 'Dos semanas'], [30, 'Un mes']].map(([n, t]) => [sumarDias(hoy, n), t, `Hasta el ${diaLargo(sumarDias(hoy, n))}`]).concat([[SIN_FECHA, 'Sin fecha', 'Hasta que tú la quites']])
    // Los próximos días con la tienda abierta.
    : [0, 1, 2, 3, 4, 5, 6].map(n => sumarDias(hoy, n)).filter(f => !esDomingo(f)).map(f => [f, mayus(f <= sumarDias(hoy, 1) ? dicho(f, hoy) : diaLargo(f).replace(/ de .*/, ''))])
  const [dia, setDia] = useState(actual || opciones[pausa ? 0 : 1][0])
  const [nota, setNota] = useState((pausa ? c.pausa?.nota : actual && c.promesa?.nota) || '')
  return (
    <Caja titulo={pausa ? '¿Hasta cuándo no avisarle?' : '¿Qué día va a pasar?'} onCerrar={onCerrar}>
      <p className="cj-su">{pausa ? 'Mientras esté en pausa no le sale ningún recordatorio, ni a mano ni automático.' : 'Mientras llega ese día no le salen avisos automáticos. Si no pasa, aquí lo verás marcado.'}</p>
      <form className="dm-grupo" onSubmit={e => { e.preventDefault(); onGuardar({ accion: tipo, fecha: dia, nota }) }}>
        <div className="dm-ops cz-ops">{opciones.map(([f, t, s]) => <button key={f} type="button" className="dm-op" aria-pressed={dia === f} onClick={() => setDia(f)}><b>{t}</b>{s}</button>)}</div>
        <label className="dm-campo">Otra fecha<input className="dm-tx" type="date" min={hoy} value={dia >= SIN_FECHA ? '' : dia} onChange={e => e.target.value && setDia(e.target.value)} /></label>
        <label className="dm-campo">{pausa ? '¿Por qué?' : 'Nota, si quieres'}<input className="dm-tx" maxLength={300} value={nota} placeholder={pausa ? 'Está fuera de la ciudad' : 'Pasa su hermana en la tarde'} onChange={e => setNota(e.target.value)} /></label>
        <button className="pv-btn dm-g" disabled={ocupado || dia < hoy}>{ocupado ? 'Guardando…' : pausa ? 'Pausar' : 'Guardar'}</button>
      </form>
    </Caja>
  )
}
