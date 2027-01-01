'use client'
import './domicilios.css'
import { useEffect, useState } from 'react'
import BuscadorDireccion from './BuscadorDireccion'
import FechaHorario from './FechaHorario'
import ConfirmarPunto from './ConfirmarPunto'

// Datos de entrega del domicilio. `form` es el formNuevo de la pantalla y
// `onChange` recibe un parche { campo: valor }. El punto de venta usa el
// formulario completo (default); el admin usa cada parte en su paso.
export const puntoDe = f => (f.lat_ok === `${f.direccion}|${f.colonia}` && f.lat !== '' && f.lng !== '' ? { lat: Number(f.lat), lng: Number(f.lng) } : null)

export function Campo({ form, onChange, et, k, ...resto }) {
  return <label className="dm-campo">{et}<input type="text" className="dm-tx" value={form[k] || ''} onChange={e => onChange({ [k]: e.target.value })} {...resto} /></label>
}

export function CamposDireccion({ form, onChange }) {
  const { direccion, colonia } = form
  const p = { form, onChange }
  return (
    <div className="dm-grupo">
      {/* El buscador solo propone el punto: hay que confirmarlo en el mapa (lat_ok). */}
      <BuscadorDireccion grande onSelect={l => onChange({
        direccion: l.direccion || direccion, colonia: l.colonia || colonia, lat: l.lat, lng: l.lng, lat_ok: '',
        ...(l.codigo_postal ? { codigo_postal: l.codigo_postal } : {}),
      })} />
      <div className="dm-campos">
        <Campo {...p} et="Calle y número" k="direccion" placeholder="Blvd. Morelos 432" />
        <Campo {...p} et="Colonia" k="colonia" placeholder="Villa del Real" />
        <Campo {...p} et="Entre calles" k="entre_calles" placeholder="Pino y Cedro" />
        <Campo {...p} et="Código postal" k="codigo_postal" inputMode="numeric" maxLength={5} placeholder="83000" onChange={x => onChange({ codigo_postal: x.codigo_postal.replace(/\D/g, '').slice(0, 5) })} />
        <Campo {...p} et="Referencias" k="referencias" placeholder="Casa azul, portón negro" />
        <Campo {...p} et="Cómo entrar" k="instrucciones_acceso" placeholder="Tocar timbre, avisar en la caseta" />
      </div>
      <ConfirmarPunto claro lat={form.lat} lng={form.lng} confirmado={!!puntoDe(form)}
        direccion={direccion} colonia={colonia} cp={form.codigo_postal} entre_calles={form.entre_calles}
        onConfirmar={x => onChange({ lat: x.lat, lng: x.lng, lat_ok: `${direccion}|${colonia}` })}
        onMover={() => onChange({ lat_ok: '' })} />
    </div>
  )
}

export function CamposContacto({ form, onChange }) {
  const [otro, setOtro] = useState(false)
  const p = { form, onChange, type: 'tel' }
  return (
    <div className="dm-campos">
      <Campo {...p} et="Celular" k="celular_contacto" placeholder="662 000 0000" />
      {otro || form.celular_contacto_adicional
        ? <Campo {...p} et="Otro celular" k="celular_contacto_adicional" placeholder="662 000 0001" />
        : <button type="button" className="dm-liga" onClick={() => setOtro(true)}>Agregar otro celular</button>}
    </div>
  )
}

function avisoDe(a) {
  if (!a.ubicada) return ['ojo', 'No pude ubicar la dirección en el mapa. Revisa calle, número y colonia; si no, saldrá sin ubicar en la ruta.']
  if (!a.preciso) return ['ojo', 'Google solo ubicó la colonia, no la calle exacta. Revisa el número o llena "Entre calles".']
  if (!a.alcanza) return ['mal', a.tarde_nueva ? 'Con este domicilio no alcanzas a llegar a tiempo a ese horario. Prueba otro horario u otro día.' : 'Ese día ya vas justo: si lo agregas, otra parada queda fuera de su horario.']
  if (a.total_en_ventana === 0) return ['', 'Sí cabe. Sería el primero de ese horario.']
  const cerca = a.cercanos > 0 ? `, ${a.cercanos} a menos de 2 km` : a.mas_cercano_km != null ? `, el más cercano a ${a.mas_cercano_km} km` : ''
  return ['', `Sí cabe en ese horario. Ya llevas ${a.total_en_ventana}${cerca}.`]
}

export function CamposCuando({ form, onChange }) {
  const [resultado, setResultado] = useState(null)   // { clave, datos }
  const { direccion, colonia, entre_calles, fecha_preferida, horario, hora_exacta } = form
  const completo = !!(direccion && colonia && fecha_preferida && horario)
  const pin = puntoDe(form)
  const clave = [direccion, colonia, entre_calles, fecha_preferida, horario, hora_exacta, pin?.lat, pin?.lng].join('|')

  useEffect(() => {
    if (!completo) return
    const t = setTimeout(async () => {
      try {
        const res = await fetch('/api/domicilios/cercania', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ direccion, colonia, entre_calles, fecha_preferida, horario, hora_exacta, lat: pin?.lat, lng: pin?.lng }),
        }).then(r => r.json())
        if (res.ok) setResultado({ clave, datos: res })
      } catch {}
    }, 800)
    return () => clearTimeout(t)
  }, [clave, completo, direccion, colonia, entre_calles, fecha_preferida, horario, hora_exacta, pin?.lat, pin?.lng])

  // Solo se muestra el aviso si corresponde a lo que hay escrito ahora.
  const aviso = completo && resultado?.clave === clave ? avisoDe(resultado.datos) : null
  const exige = !!form.exige_hora || !!hora_exacta
  return (
    <div className="dm-grupo">
      <FechaHorario form={form} onChange={onChange} />
      <button type="button" className="dm-liga" aria-pressed={exige} onClick={() => onChange(exige ? { exige_hora: false, hora_exacta: '' } : { exige_hora: true })}>{exige ? 'Quitar la hora exacta' : 'El cliente pide hora exacta'}</button>
      {exige && <input type="time" className="dm-tx" value={hora_exacta || ''} aria-label="Hora exacta" onChange={e => onChange({ hora_exacta: e.target.value })} />}
      {aviso && <p className={`dm-msg ${aviso[0]}`} role="status">{aviso[1]}</p>}
    </div>
  )
}

export default function CamposRutaDomicilio({ form, onChange, ocultarContacto = false, ocultarNotas = false }) {
  const p = { form, onChange }
  return (
    <div className="dm-suelto">
      <h4>Dirección</h4><CamposDireccion {...p} />
      {!ocultarContacto && <><h4>Contacto</h4><CamposContacto {...p} /></>}
      <h4>Cuándo</h4><CamposCuando {...p} />
      {!ocultarNotas && <Campo {...p} et="Notas" k="notas" placeholder="Algo más que se deba saber" />}
    </div>
  )
}
