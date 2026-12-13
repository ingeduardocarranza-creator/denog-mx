'use client'
import BuscadorDireccion from '../domicilios/BuscadorDireccion'
import ConfirmarPunto from '../domicilios/ConfirmarPunto'

// Formulario de dirección para clientes: grande, con íconos y en pasos sencillos.
// f = { alias, calle, colonia, cp, entre_calles, referencias, instrucciones_acceso, celular, lat, lng, punto_ok }
// punto_ok = el cliente confirmó el punto exacto en el mapa (obligatorio para guardar).
const tinta = '#2a2118'
const suave = 'rgba(42,33,24,0.6)'
const caja = { width: '100%', background: '#fff', border: '1.5px solid rgba(42,33,24,0.14)', boxShadow: 'inset 0 1px 3px rgba(120,80,50,0.08)', borderRadius: 14, padding: '14px 16px', color: tinta, fontSize: 16, outline: 'none', fontFamily: 'inherit', boxSizing: 'border-box' }

const ALIAS = [
  { v: 'Casa', e: '🏠' },
  { v: 'Trabajo', e: '💼' },
  { v: 'Mamá', e: '👵' },
]

function Seccion({ icono, titulo, ayuda, children }) {
  return (
    <div style={{ background: 'rgba(255,255,255,0.7)', border: '1px solid #fff', borderRadius: 18, padding: 16, marginBottom: 14, boxShadow: '0 8px 22px rgba(120,80,50,0.08)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: ayuda ? 4 : 12 }}>
        <div style={{ flex: 'none', width: 36, height: 36, borderRadius: 12, background: 'rgba(193,85,58,0.12)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 19 }}>{icono}</div>
        <div style={{ color: tinta, fontWeight: 800, fontSize: 16 }}>{titulo}</div>
      </div>
      {ayuda && <div style={{ color: suave, fontSize: 13, margin: '0 0 12px 46px' }}>{ayuda}</div>}
      {children}
    </div>
  )
}

function Campo({ etiqueta, children, style }) {
  return (
    <div style={{ marginBottom: 12, ...style }}>
      <div style={{ color: suave, fontSize: 13.5, fontWeight: 700, marginBottom: 6 }}>{etiqueta}</div>
      {children}
    </div>
  )
}

export default function FormDireccion({ f, setF, conBuscador = true }) {
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }))
  // Si cambian a mano calle/colonia/CP, la ubicación exacta del mapa ya no es confiable.
  const setManual = (k, v) => setF((x) => ({ ...x, [k]: v, lat: '', lng: '', punto_ok: false }))
  const aliasEsAtajo = ALIAS.some((a) => a.v === f.alias)

  return (
    <div>
      <style>{`.buscador-cli label{display:none!important}.buscador-cli input{background:#fff!important;border:2px solid rgba(193,85,58,0.5)!important;border-radius:14px!important;padding:16px 18px!important;font-size:16px!important;color:#2a2118!important;box-shadow:0 8px 20px rgba(193,85,58,0.14)!important}.buscador-cli input:focus{border-color:#c1553a!important;box-shadow:0 0 0 4px rgba(193,85,58,0.15),0 8px 20px rgba(193,85,58,0.18)!important}.buscador-cli input::placeholder{color:rgba(42,33,24,0.45)}.fd-in:focus{border-color:#c1553a!important;box-shadow:0 0 0 4px rgba(193,85,58,0.15)!important}.fd-fila{display:grid;grid-template-columns:1fr;gap:0 12px}@media(min-width:520px){.fd-fila{grid-template-columns:1fr 150px}}`}</style>

      {conBuscador && (
        <Seccion icono="🔎" titulo="Busca tu dirección" ayuda="Escribe tu calle y elige tu dirección de la lista. Se llenan solitos los datos de abajo.">
          <div className="buscador-cli">
            <BuscadorDireccion onSelect={(l) => setF((x) => ({ ...x, calle: l.direccion || x.calle, colonia: l.colonia || x.colonia, cp: l.codigo_postal || x.cp, lat: l.lat ?? '', lng: l.lng ?? '', punto_ok: false }))} />
          </div>
        </Seccion>
      )}

      <Seccion icono="📍" titulo="Tu dirección" ayuda={conBuscador ? 'Revisa que esté bien. Si no la encontraste, escríbela aquí.' : undefined}>
        <Campo etiqueta="Calle y número *">
          <input className="fd-in" value={f.calle} onChange={(e) => setManual('calle', e.target.value)} placeholder="Ej: Blvd. Morelos 432" style={caja} />
        </Campo>
        <div className="fd-fila">
          <Campo etiqueta="Colonia *">
            <input className="fd-in" value={f.colonia} onChange={(e) => setManual('colonia', e.target.value)} placeholder="Ej: Villa del Real" style={caja} />
          </Campo>
          <Campo etiqueta="Código postal">
            <input className="fd-in" value={f.cp || ''} inputMode="numeric" maxLength={5} onChange={(e) => set('cp', e.target.value.replace(/\D/g, '').slice(0, 5))} placeholder="83000" style={{ ...caja, letterSpacing: 2, fontWeight: 700 }} />
          </Campo>
        </div>
      </Seccion>

      <Seccion icono="🗺️" titulo="Confirma tu casa en el mapa" ayuda="Mueve el mapa hasta que el pin quede justo en tu casa y toca Confirmar.">
        <ConfirmarPunto claro lat={f.lat} lng={f.lng} confirmado={!!f.punto_ok}
          direccion={f.calle} colonia={f.colonia} cp={f.cp} entre_calles={f.entre_calles}
          onConfirmar={(p) => setF((x) => ({ ...x, lat: p.lat, lng: p.lng, punto_ok: true }))}
          onMover={() => setF((x) => ({ ...x, punto_ok: false }))} />
      </Seccion>

      <Seccion icono="🏡" titulo="Para encontrar tu casa fácil" ayuda="Esto es opcional, pero ayuda mucho al repartidor.">
        <Campo etiqueta="Entre qué calles">
          <input className="fd-in" value={f.entre_calles} onChange={(e) => set('entre_calles', e.target.value)} placeholder="Ej: Pino y Cedro" style={caja} />
        </Campo>
        <Campo etiqueta="¿Cómo es tu casa?">
          <input className="fd-in" value={f.referencias} onChange={(e) => set('referencias', e.target.value)} placeholder="Ej: Casa blanca, cerca de la tienda" style={caja} />
        </Campo>
        <Campo etiqueta="¿Cómo llegamos o tocamos?" style={{ marginBottom: 0 }}>
          <input className="fd-in" value={f.instrucciones_acceso} onChange={(e) => set('instrucciones_acceso', e.target.value)} placeholder="Ej: Tocar el timbre, portón negro" style={caja} />
        </Campo>
      </Seccion>

      <Seccion icono="📱" titulo="¿A qué número te llamamos?">
        <input className="fd-in" value={f.celular} inputMode="tel" onChange={(e) => set('celular', e.target.value)} placeholder="662 000 0000" style={caja} />
      </Seccion>

      <Seccion icono="🏷️" titulo="¿Cómo le ponemos a esta dirección?" ayuda="Opcional. Sirve para reconocerla la próxima vez.">
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
          {ALIAS.map((a) => {
            const on = f.alias === a.v
            return (
              <button key={a.v} type="button" onClick={() => set('alias', on ? '' : a.v)}
                style={{ display: 'flex', alignItems: 'center', gap: 6, background: on ? 'linear-gradient(135deg,#c1553a,#a3432b)' : '#fff', color: on ? '#fff' : tinta, border: on ? '2px solid #c1553a' : '1.5px solid rgba(42,33,24,0.14)', borderRadius: 999, padding: '10px 16px', fontSize: 14.5, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>
                <span style={{ fontSize: 18 }}>{a.e}</span>{a.v}
              </button>
            )
          })}
        </div>
        <input className="fd-in" value={aliasEsAtajo ? '' : f.alias} onChange={(e) => set('alias', e.target.value)} placeholder="O escribe otro nombre: Casa de la playa…" style={caja} />
      </Seccion>
    </div>
  )
}
