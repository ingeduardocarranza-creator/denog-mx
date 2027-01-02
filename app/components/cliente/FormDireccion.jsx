'use client'
import { Briefcase, Heart, House } from 'lucide-react'
import BuscadorDireccion from '../domicilios/BuscadorDireccion'
import ConfirmarPunto from '../domicilios/ConfirmarPunto'

// Formulario de dirección para clientes, con letra grande y en pasos sencillos.
// f = { alias, calle, colonia, cp, entre_calles, referencias, instrucciones_acceso, celular, lat, lng, punto_ok }
// punto_ok = el cliente confirmó el punto exacto en el mapa (obligatorio para guardar).
export const FORM_VACIO = { alias: '', calle: '', colonia: '', cp: '', entre_calles: '', referencias: '', instrucciones_acceso: '', celular: '', lat: '', lng: '', punto_ok: false }
const ALIAS = [['Casa', House], ['Trabajo', Briefcase], ['Mamá', Heart]]

const Parte = ({ titulo, ayuda, children }) => <section className="grup" style={{ gap: 14 }}><div><h3 style={{ fontSize: 19 }}>{titulo}</h3>{ayuda && <p className="nota" style={{ marginTop: 4 }}>{ayuda}</p>}</div>{children}</section>

export default function FormDireccion({ f, setF }) {
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }))
  // Si cambian a mano la calle o la colonia, el punto del mapa ya no es confiable.
  const setManual = (k, v) => setF((x) => ({ ...x, [k]: v, lat: '', lng: '', punto_ok: false }))
  const campo = (k, etiqueta, ejemplo, mas = {}, cambia = set) => <label className="cam">{etiqueta}<input value={f[k] || ''} onChange={(e) => cambia(k, e.target.value)} placeholder={ejemplo} {...mas} /></label>

  return (
    <div style={{ display: 'grid', gap: 30 }}>
      <Parte titulo="Busca tu dirección" ayuda="Escribe tu calle y elígela de la lista.">
        <div className="busdir">
          <BuscadorDireccion onSelect={(l) => setF((x) => ({ ...x, calle: l.direccion || x.calle, colonia: l.colonia || x.colonia, cp: l.codigo_postal || x.cp, lat: l.lat ?? '', lng: l.lng ?? '', punto_ok: false }))} />
        </div>
        {campo('calle', 'Calle y número', 'Blvd. Morelos 432', {}, setManual)}
        {campo('colonia', 'Colonia', 'Villa del Real', {}, setManual)}
        <label className="cam">Código postal<input value={f.cp || ''} inputMode="numeric" maxLength={5} onChange={(e) => set('cp', e.target.value.replace(/\D/g, '').slice(0, 5))} placeholder="83000" /></label>
      </Parte>

      <Parte titulo="Marca tu casa" ayuda="Mueve el mapa hasta que el pin quede en tu casa y toca Confirmar.">
        <ConfirmarPunto claro lat={f.lat} lng={f.lng} confirmado={!!f.punto_ok}
          direccion={f.calle} colonia={f.colonia} cp={f.cp} entre_calles={f.entre_calles}
          onConfirmar={(p) => setF((x) => ({ ...x, lat: p.lat, lng: p.lng, punto_ok: true }))}
          onMover={() => setF((x) => ({ ...x, punto_ok: false }))} />
      </Parte>

      <Parte titulo="Para encontrarte más fácil" ayuda="Es opcional.">
        {campo('entre_calles', 'Entre qué calles', 'Pino y Cedro')}
        {campo('referencias', '¿Cómo es tu casa?', 'Casa blanca, portón negro')}
        {campo('instrucciones_acceso', '¿Cómo te avisamos al llegar?', 'Tocar el timbre')}
        {campo('celular', '¿A qué número te llamamos?', '662 000 0000', { type: 'tel', inputMode: 'tel' })}
      </Parte>

      <Parte titulo="Ponle un nombre">
        <div className="chs">{ALIAS.map(([v, I]) => <button key={v} type="button" className="ch" aria-pressed={f.alias === v} onClick={() => set('alias', f.alias === v ? '' : v)} style={{ display: 'flex', alignItems: 'center', gap: 7 }}><I size={18} />{v}</button>)}</div>
        <label className="cam">Otro nombre<input value={ALIAS.some(([v]) => v === f.alias) ? '' : f.alias} onChange={(e) => set('alias', e.target.value)} placeholder="Casa de mi hermana" /></label>
      </Parte>
    </div>
  )
}
