'use client'
import { useState, useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { AlertTriangle, ArrowLeft, Banknote, Check, CreditCard, Landmark, Lock, RefreshCw } from 'lucide-react'
import { QuienPos } from '../../components/pos/EncabezadoPos'
import ConteoEfectivo from '../../components/pos/ConteoEfectivo'
import { Chips } from '../../components/caja/SacarDinero'
import '../../components/catalogo/catalogo.css'
import '../../components/caja/caja.css'
import AvisoRetiro from '../../components/caja/AvisoRetiro'
import { MOTIVOS_FALTA } from '@/lib/caja/motivos'
import AlAbrir from '../../components/turno/AlAbrir'
import AlCerrar from '../../components/turno/AlCerrar'

const fmt = (n) => `$${(n || 0).toLocaleString('es-MX', { minimumFractionDigits: Number.isInteger(n || 0) ? 0 : 2, maximumFractionDigits: 2 })}`

const formatearFecha = (fecha) => {
  if (!fecha) return ''
  const meses = ['ENERO','FEBRERO','MARZO','ABRIL','MAYO','JUNIO','JULIO','AGOSTO','SEPTIEMBRE','OCTUBRE','NOVIEMBRE','DICIEMBRE']
  const d = new Date(fecha)
  return `${d.getDate()} ${meses[d.getMonth()]} ${d.getFullYear()}`
}

const Renglon = ({ a, b, color }) => (
  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, fontSize: 15, fontWeight: 600, color }}>
    <span>{a}</span><span className="tabular-nums" style={{ whiteSpace: 'nowrap' }}>{b}</span>
  </div>
)

const Metodo = ({ Icono, color, nombre, monto }) => (
  <section className="pv-vidrio pv-tarjeta" style={{ '--c': color }}>
    <span style={{ width: 48, height: 48, borderRadius: 16, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--c)', color: '#fff' }}><Icono size={25} aria-hidden /></span>
    <div>
      <div className="pv-suave" style={{ fontSize: 14.5, fontWeight: 600 }}>{nombre}</div>
      <div className="tabular-nums" style={{ fontSize: 28, fontWeight: 800, letterSpacing: -0.8, color: 'var(--c)' }}>{monto}</div>
    </div>
  </section>
)

// Lo contado contra lo esperado, dicho con palabras y color.
const Cuadre = ({ diferencia, hay }) => (
  <div className={`pv-cambio ${!hay ? 'listo' : diferencia > 0 ? 'sobra' : 'falta'}`}>
    <span style={{ fontSize: 15, fontWeight: 700 }}>{!hay ? 'Cuadra exacto' : diferencia > 0 ? 'Sobra' : 'Falta'}</span>
    {hay ? <span className="tabular-nums" style={{ fontSize: 28, fontWeight: 800, letterSpacing: -0.8 }}>{fmt(Math.abs(diferencia))}</span> : <Check size={28} strokeWidth={2.8} aria-hidden />}
  </div>
)

// Cuando falta dinero, los motivos de siempre van en botones. Se guarda el mismo
// texto en la justificación; también se puede escribir otro.
const Motivo = ({ titulo, ejemplo, valor, onCambio, falta }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 9, fontSize: 14, fontWeight: 700 }}>
    <span>{titulo}</span>
    {falta && <Chips opciones={MOTIVOS_FALTA} valor={valor} onElegir={onCambio} />}
    <textarea aria-label={titulo} value={valor} onChange={e => onCambio(e.target.value)} placeholder={falta ? 'O escribe qué pasó…' : ejemplo} rows={falta ? 2 : 3} className="pv-motivo" style={{ marginTop: 0 }} />
  </div>
)

export default function CajaPage() {
  const router = useRouter()
  const [colaborador, setColaborador] = useState(null)
  const [paso, setPaso] = useState('cargando')
  // Tomar una foto desde las tareas del turno manda la página al fondo: al
  // volver no hay que sacarlo de esa pantalla.
  const enTareas = useRef(false)
  useEffect(() => { enTareas.current = paso === 'plan' || paso === 'resumen' }, [paso])
  const [ultimoCorte, setUltimoCorte] = useState(null)
  const [turnoActual, setTurnoActual] = useState(null)
  const [denominaciones, setDenominaciones] = useState({
    b1000: 0, b500: 0, b200: 0, b100: 0, b50: 0, b20: 0,
    m20: 0, m10: 0, m5: 0, m2: 0, m1: 0, m50c: 0
  })
  const [resumenTurno, setResumenTurno] = useState({
    efectivo: 0, transferencia: 0, terminal: 0, totalRetiros: 0, hasta: null
  })
  const [justificacion, setJustificacion] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')
  const [retirosPostCorte, setRetirosPostCorte] = useState(0)
  // El resumen por método (efectivo/transferencia/terminal) es lo que hace
  // que el corte cuadre contra `pagos`. Si esa consulta falla, el corte no se
  // debe guardar con ceros que parecen "no hubo ventas". resumenListo dice si
  // el último intento sí trajo esos números; sin eso el botón normal de
  // cerrar turno se bloquea.
  const [resumenListo, setResumenListo] = useState(false)
  const [resumenFallo, setResumenFallo] = useState(false)
  const [forzarSinVerificar, setForzarSinVerificar] = useState(false)

  useEffect(() => {
    const datos = localStorage.getItem('cliente')
    if (!datos) { router.push('/'); return }
    const c = JSON.parse(datos)
    setColaborador(c)
    cargarEstado(c.id)
  }, [])

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && colaborador && !enTareas.current) {
        // Re-verificar estado al volver a la página (puede haber cambiado el día)
        cargarEstado(colaborador.id)
      }
    }
    document.addEventListener('visibilitychange', handleVisibilityChange)
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange)
  }, [colaborador])

  useEffect(() => {
    if (paso !== 'turno' || !turnoActual) return

    // Refrescar resumen cada 30 segundos
    const intervalo = setInterval(() => {
      cargarResumenTurno(turnoActual)
    }, 30000)

    return () => clearInterval(intervalo)
  }, [paso, turnoActual])

  const cargarEstado = async (colaborador_id) => {
    const ahora = new Date()
    const hoy = `${ahora.getFullYear()}-${String(ahora.getMonth()+1).padStart(2,'0')}-${String(ahora.getDate()).padStart(2,'0')}`
    const res = await fetch(`/api/caja?fecha=${hoy}`)
    const data = await res.json()

    if (data.ok && data.cortes.length > 0) {
      const misCortes = data.cortes
        .filter(c => c.colaborador_id === colaborador_id)
        .sort((a, b) => new Date(b.creado_en) - new Date(a.creado_en))

      const masReciente = misCortes[0]

      if (!masReciente) {
        await revisarTurnoAbiertoDeAntes(colaborador_id)
      } else if (masReciente.tipo === 'corte') {
        setUltimoCorte(masReciente)
        setPaso('corte_hecho')
      } else if (masReciente.tipo === 'apertura') {
        setTurnoActual(masReciente)
        await cargarResumenTurno(masReciente)
        setPaso('turno')
      }
    } else {
      await revisarTurnoAbiertoDeAntes(colaborador_id)
    }
  }

  // Bug real (reportado 14 sep): lo de arriba solo mira los cortes de HOY.
  // Si el turno se abrió ayer y no se cerró antes de medianoche, hoy no
  // aparece ningún corte propio — la pantalla concluía "sin turno" y
  // ofrecía abrir uno nuevo, pero el POST de apertura valida contra el
  // último movimiento GLOBAL (sin fecha) y lo rechazaba con "ya tienes un
  // turno abierto". Antes de ofrecer "abrir turno" hay que descartar eso:
  // /api/caja?estado=turno consulta esa misma fuente de verdad.
  const revisarTurnoAbiertoDeAntes = async (colaborador_id) => {
    const res = await fetch('/api/caja?estado=turno')
    const data = await res.json()
    const mov = data.ok ? data.ultimoMovimiento : null
    if (mov && mov.tipo === 'apertura' && String(mov.colaborador_id) === String(colaborador_id)) {
      setTurnoActual(mov)
      await cargarResumenTurno(mov)
      setPaso('turno')
    } else {
      await cargarUltimoCorteGlobal()
      setPaso('apertura')
    }
  }

  // El fondo que se espera encontrar en el cajon sale del ULTIMO movimiento de
  // caja, sea corte o apertura: los dos dejan registrado cuanto efectivo se
  // conto en ese momento. Antes se tomaba solo el ultimo `corte`, y ademas los
  // retiros se pedian con `fecha=hoy`: al dia siguiente el retiro que habia
  // vaciado la caja ya no contaba, y el fondo esperado salia inflado por ese
  // monto. Caso real: corte de $6,961, retiro de $6,600 un minuto despues,
  // apertura de $361 esa noche — y al otro dia la pantalla pedia $6,961.
  const cargarUltimoCorteGlobal = async () => {
    const res = await fetch('/api/caja')
    const data = await res.json()
    if (data.ok && data.cortes.length > 0) {
      const movimiento = data.cortes[0]
      setUltimoCorte(movimiento)
      // Sin filtro de estado: el efectivo sale de la caja en el momento
      // del retiro, no cuando otro admin lo confirma despues.
      const retirosRes = await fetch(
        `/api/retiros?desde=${encodeURIComponent(movimiento.creado_en)}`
      )
      const retirosData = await retirosRes.json()
      if (retirosData.ok) {
        const posteriores = (retirosData.retiros || []).filter(r =>
          new Date(r.creado_en) > new Date(movimiento.creado_en)
        )
        setRetirosPostCorte(posteriores.reduce((s, r) => s + r.monto, 0))
      }
    }
  }

  const cargarResumenTurno = async (apertura) => {
    const ahora = new Date()
    const hoy = `${ahora.getFullYear()}-${String(ahora.getMonth()+1).padStart(2,'0')}-${String(ahora.getDate()).padStart(2,'0')}`
    const ref = apertura ?? turnoActual
    const desde = ref?.creado_en ? `&desde=${encodeURIComponent(ref.creado_en)}` : ''
    // Hasta ahora, no hasta el final del día.
    const ahoraLocal = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 19)
    try {
      const res = await fetch(`/api/caja?resumen=true&fecha=${hoy}${desde}&hasta=${encodeURIComponent(ahoraLocal)}`)
      const data = await res.json()
      console.log('[caja] resumenTurno raw:', data)
      if (data.ok) {
        console.log('[caja] totalRetiros del turno:', data.totalRetiros, '| efectivo:', data.efectivo)
        setResumenTurno({
          efectivo: data.efectivo,
          transferencia: data.transferencia,
          terminal: data.terminal,
          // Hasta qué momento están medidas estas cifras. Es lo que se guarda en
          // el corte, para que el cuadre compare contra la misma ventana que el
          // colaborador tenía enfrente cuando contó el efectivo.
          hasta: ahoraLocal,
          totalRetiros: data.totalRetiros || 0
        })
        setResumenListo(true)
        setResumenFallo(false)
      } else {
        console.error('[caja] el resumen del turno respondió sin ok:', data)
        setResumenFallo(true)
      }
    } catch (err) {
      console.error('[caja] no se pudo cargar el resumen del turno', err)
      setResumenFallo(true)
    }
  }

  const calcularTotal = (d) => {
    return (d.b1000 * 1000) + (d.b500 * 500) + (d.b200 * 200) +
      (d.b100 * 100) + (d.b50 * 50) + (d.b20 * 20) +
      (d.m20 * 20) + (d.m10 * 10) + (d.m5 * 5) +
      (d.m2 * 2) + (d.m1 * 1) + (d.m50c * 0.5)
  }

  const totalContado = calcularTotal(denominaciones)
  const fondoEsperado = Math.max(0, (ultimoCorte?.total_contado || 0) - retirosPostCorte)
  const diferencia = totalContado - fondoEsperado
  const hayDiferencia = ultimoCorte ? Math.abs(diferencia) > 0.01 : false

  const totalEsperadoCorte = (turnoActual?.total_contado || 0) + resumenTurno.efectivo - resumenTurno.totalRetiros
  const diferenciaCorte = totalContado - totalEsperadoCorte
  const hayDiferenciaCorte = Math.abs(diferenciaCorte) > 0.01

  // Las tareas del turno son solo de los colaboradores; un admin abre y cierra igual que siempre.
  const esColaborador = colaborador?.rol === 'vendedor'
  const entrarAlPuntoDeVenta = () => { window.location.assign(colaborador?.rol === 'admin' ? '/admin/punto-venta' : '/pos/punto-venta') }

  const registrarApertura = async () => {
    if (hayDiferencia && !justificacion.trim()) {
      setError('Escribe una justificación para la diferencia'); return
    }
    setGuardando(true)
    const res = await fetch('/api/caja', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        colaborador_id: colaborador.id,
        tipo: 'apertura',
        billetes_1000: denominaciones.b1000,
        billetes_500: denominaciones.b500,
        billetes_200: denominaciones.b200,
        billetes_100: denominaciones.b100,
        billetes_50: denominaciones.b50,
        billetes_20: denominaciones.b20,
        monedas_20: denominaciones.m20,
        monedas_10: denominaciones.m10,
        monedas_5: denominaciones.m5,
        monedas_2: denominaciones.m2,
        monedas_1: denominaciones.m1,
        monedas_50c: denominaciones.m50c,
        total_contado: totalContado,
        total_esperado: fondoEsperado,
        diferencia,
        justificacion: hayDiferencia ? justificacion : null
      })
    })
    const data = await res.json()
    setGuardando(false)
    if (data.ok && esColaborador) setPaso('plan')
    else if (data.ok) entrarAlPuntoDeVenta()
    else setError(data.mensaje)
  }

  const registrarCorte = async (opts = {}) => {
    const sinVerificar = !!opts.sinVerificar
    // Candado: sin resumen cargado no se cierra por la vía normal. La única
    // salida es la explícita de abajo, que exige explicar por qué.
    if (!sinVerificar && !resumenListo) {
      setError('No se pudo calcular el resumen del turno. Reintenta, o usa "Cerrar sin verificar totales" si el problema sigue.')
      return
    }
    if ((hayDiferenciaCorte || sinVerificar) && !justificacion.trim()) {
      setError(sinVerificar ? 'Explica qué pasó para cerrar sin los totales verificados.' : 'Escribe una justificación para la diferencia')
      return
    }
    setGuardando(true)
    const res = await fetch('/api/caja', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        colaborador_id: colaborador.id,
        tipo: 'corte',
        billetes_1000: denominaciones.b1000,
        billetes_500: denominaciones.b500,
        billetes_200: denominaciones.b200,
        billetes_100: denominaciones.b100,
        billetes_50: denominaciones.b50,
        billetes_20: denominaciones.b20,
        monedas_20: denominaciones.m20,
        monedas_10: denominaciones.m10,
        monedas_5: denominaciones.m5,
        monedas_2: denominaciones.m2,
        monedas_1: denominaciones.m1,
        monedas_50c: denominaciones.m50c,
        total_contado: totalContado,
        total_esperado: totalEsperadoCorte,
        diferencia: diferenciaCorte,
        // Si se está cerrando sin verificar y jamás se logró cargar el
        // resumen, no hay nada confiable que mandar: mejor null explícito que
        // un cero que se vería como "turno sin ventas".
        total_efectivo: resumenListo ? resumenTurno.efectivo : null,
        total_transferencia: resumenListo ? resumenTurno.transferencia : null,
        total_terminal: resumenListo ? resumenTurno.terminal : null,
        total_retiros: resumenListo ? resumenTurno.totalRetiros : null,
        // El periodo que cubre este corte, para que después se pueda cuadrar
        // contra los pagos sin adivinar la ventana.
        desde: turnoActual?.creado_en || null,
        hasta: resumenTurno.hasta,
        justificacion: (hayDiferenciaCorte || sinVerificar) ? justificacion : null,
        totales_verificados: !sinVerificar,
      })
    })
    const data = await res.json()
    setGuardando(false)
    if (data.ok) { setForzarSinVerificar(false); cargarEstado(colaborador.id) }
    else setError(data.mensaje)
  }

  const abrirNuevoTurno = async () => {
    await cargarUltimoCorteGlobal()
    setDenominaciones({ b1000: 0, b500: 0, b200: 0, b100: 0, b50: 0, b20: 0, m20: 0, m10: 0, m5: 0, m2: 0, m1: 0, m50c: 0 })
    setJustificacion('')
    setError('')
    setPaso('apertura')
  }

  const setDen = (campo, valor) => {
    setDenominaciones(prev => ({ ...prev, [campo]: parseFloat(valor) || 0 }))
  }


  const salir = async () => {
    await fetch('/api/auth/logout', { method: 'POST' })
    localStorage.removeItem('cliente')
    window.location.href = '/'
  }
  const irAlPuntoDeVenta = () => router.push(colaborador?.rol === 'admin' ? '/admin/punto-venta' : '/pos/punto-venta')

  if (paso === 'cargando') return (
    <div className="pv pv-centro"><div className="pv-vidrio pv-suave" style={{ padding: '22px 34px', fontSize: 15, fontWeight: 600 }}>Cargando…</div></div>
  )

  const titulos = {
    apertura: ['Abrir turno', 'Cuenta el efectivo antes de empezar'],
    plan: ['Caja abierta', 'Esto es lo de tu turno'],
    resumen: ['Así quedó tu turno', 'Revísalo antes de contar la caja'],
    turno: ['Turno abierto', turnoActual?.creado_en ? `Desde el ${formatearFecha(turnoActual.creado_en).toLowerCase()}` : ''],
    haciendo_corte: ['Corte de turno', 'Cuenta el efectivo para cerrar'],
    corte_hecho: ['Turno cerrado', 'Ya se puede abrir otro turno'],
  }[paso] || ['', '']

  const faltaMotivoApertura = hayDiferencia && !justificacion.trim()
  const faltaMotivoCorte = (hayDiferenciaCorte || forzarSinVerificar) && !justificacion.trim()

  const esperadoDelTurno = (
    <>
      <Renglon a="Fondo inicial" b={fmt(turnoActual?.total_contado)} />
      <Renglon a="Efectivo cobrado" b={`+${fmt(resumenTurno.efectivo)}`} color="#0b6e4f" />
      {resumenTurno.totalRetiros > 0 && <Renglon a="Retiros" b={`−${fmt(resumenTurno.totalRetiros)}`} color="#a3241b" />}
    </>
  )
  const conteo = (
    <section className="pv-vidrio pv-conteo">
      <h2 style={{ fontSize: 18, fontWeight: 800 }}>Cuenta el efectivo de la caja</h2>
      <p className="pv-suave" style={{ fontSize: 14, margin: '2px 0 16px' }}>Escribe cuántos hay de cada uno. La suma se hace sola.</p>
      <ConteoEfectivo denominaciones={denominaciones} onChange={setDen} />
    </section>
  )
  const contado = (
    <div style={{ borderTop: '1px solid var(--w10)', paddingTop: 12 }}>
      <div className="pv-suave" style={{ fontSize: 14.5, fontWeight: 700 }}>Contado</div>
      <div className="pv-total">{fmt(totalContado)}</div>
    </div>
  )
  const avisoError = error && <div role="alert" className="pv-cambio falta" style={{ fontSize: 14, fontWeight: 700 }}>{error}</div>

  return (
    <div className="pv">
      <div className="pv-marco">

        <header className="pv-vidrio pv-cab">
          <div className="pv-cab-titulo">
            <div key={paso} className="pv-titulo">
              <div className="pv-suave" style={{ fontSize: 13, fontWeight: 600 }}>Caja · estás en</div>
              <h1>{titulos[0]}</h1>
              <div className="pv-suave" style={{ fontSize: 13, marginTop: 2 }}>{titulos[1]}</div>
            </div>
          </div>
          <div className="pv-cab-turno">
            <QuienPos quien={colaborador?.nombre || 'Colaborador'} />
            <div className="pv-cab-botones">
              <button type="button" className="pv-claro" onClick={irAlPuntoDeVenta}><ArrowLeft size={18} aria-hidden /> Punto de venta</button>
              <button type="button" className="pv-claro" style={{ padding: '0 14px' }} onClick={salir}>Salir</button>
            </div>
          </div>
        </header>

        {(paso === 'turno' || paso === 'haciendo_corte') && <AvisoRetiro onAutorizado={() => cargarResumenTurno(turnoActual)} />}

        <div key={paso} className="pv-entra">

        {/* APERTURA */}
        {paso === 'apertura' && (
          <div className="pv-dos">
            {conteo}
            <div className="pv-lado">
              <section className="pv-vidrio pv-caja">
                {ultimoCorte ? (
                  <div>
                    <Renglon a="Debe haber" b={fmt(fondoEsperado)} />
                    <div className="pv-suave" style={{ fontSize: 13, marginTop: 4, lineHeight: 1.45 }}>
                      {ultimoCorte.tipo === 'apertura' ? 'Apertura' : 'Corte'} de {ultimoCorte.clientes?.nombre}, {formatearFecha(ultimoCorte.creado_en).toLowerCase()}
                      {retirosPostCorte > 0 && <><br />{fmt(ultimoCorte.total_contado)} de fondo menos {fmt(retirosPostCorte)} de retiros</>}
                    </div>
                  </div>
                ) : (
                  <div className="pv-alerta" style={{ borderRadius: 16, padding: '12px 14px', fontSize: 14, fontWeight: 700 }}>Primera apertura del sistema: cuenta lo que hay en caja.</div>
                )}
                {contado}
                {ultimoCorte && totalContado > 0 && <Cuadre diferencia={diferencia} hay={hayDiferencia} />}
                {hayDiferencia && totalContado > 0 && (
                  <Motivo titulo="¿Por qué no cuadra? (obligatorio)" ejemplo="Explica el motivo de la diferencia…" valor={justificacion} onCambio={setJustificacion} falta={diferencia < 0} />
                )}
                {avisoError}
                <button type="button" className="pv-btn pv-cobrar" onClick={registrarApertura} disabled={guardando || totalContado === 0 || faltaMotivoApertura}>
                  {guardando ? 'Registrando…' : totalContado === 0 ? 'Cuenta el efectivo' : faltaMotivoApertura ? 'Falta explicar la diferencia' : 'Abrir turno'}
                </button>
              </section>
            </div>
          </div>
        )}

        {/* TAREAS DEL TURNO (colaboradores) */}
        {paso === 'plan' && <AlAbrir onSeguir={entrarAlPuntoDeVenta} />}
        {paso === 'resumen' && <AlCerrar onSeguir={() => { cargarResumenTurno(turnoActual); setPaso('haciendo_corte') }} onCancelar={() => setPaso('turno')} />}

        {/* TURNO ACTIVO */}
        {paso === 'turno' && (
          <div className="pv-dos">
            <div className="pv-col">
              <section className="pv-vidrio" style={{ padding: '14px 20px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                <div>
                  <h2 style={{ fontSize: 18, fontWeight: 800 }}>Lo cobrado en este turno</h2>
                  <div className="pv-suave" style={{ fontSize: 13.5 }}>Se actualiza solo cada 30 segundos</div>
                </div>
                <button type="button" className="pv-claro" onClick={() => cargarResumenTurno(turnoActual)}><RefreshCw size={17} aria-hidden /> Actualizar</button>
              </section>
              {resumenFallo && (
                <div className="pv-vidrio pv-alerta" style={{ padding: '14px 20px', fontSize: 14, fontWeight: 700 }}>No se pudieron actualizar los totales. Toca Actualizar para reintentar.</div>
              )}
              <div className="pv-tarjetas">
                <Metodo Icono={Banknote} color="#0b6e4f" nombre="Efectivo" monto={fmt(resumenTurno.efectivo)} />
                <Metodo Icono={Landmark} color="#3b5f8c" nombre="Transferencia" monto={fmt(resumenTurno.transferencia)} />
                <Metodo Icono={CreditCard} color="#7a4a8c" nombre="Terminal" monto={fmt(resumenTurno.terminal)} />
              </div>
            </div>
            <div className="pv-lado">
              <section className="pv-vidrio pv-caja">
                {esperadoDelTurno}
                <div style={{ borderTop: '1px solid var(--w10)', paddingTop: 12 }}>
                  <div className="pv-suave" style={{ fontSize: 14.5, fontWeight: 700 }}>Debe haber en caja</div>
                  <div className="pv-total">{fmt(totalEsperadoCorte)}</div>
                </div>
                <button type="button" className="pv-btn pv-cobrar" onClick={() => {
                  setPaso(esColaborador ? 'resumen' : 'haciendo_corte')
                  setDenominaciones({ b1000: 0, b500: 0, b200: 0, b100: 0, b50: 0, b20: 0, m20: 0, m10: 0, m5: 0, m2: 0, m1: 0, m50c: 0 })
                  setJustificacion('')
                  setError('')
                  setForzarSinVerificar(false)
                }}><Lock size={19} aria-hidden /> Hacer corte de turno</button>
              </section>
            </div>
          </div>
        )}

        {/* HACIENDO CORTE */}
        {paso === 'haciendo_corte' && (
          <div className="pv-dos">
            {conteo}
            <div className="pv-lado">
              <section className="pv-vidrio pv-caja">
                {resumenListo ? (
                  <>
                    {esperadoDelTurno}
                    <div style={{ borderTop: '1px solid var(--w10)', paddingTop: 12, fontWeight: 800 }}><Renglon a="Debe haber" b={fmt(totalEsperadoCorte)} /></div>
                  </>
                ) : (
                  <div className="pv-alerta" style={{ borderRadius: 18, padding: 14, fontSize: 14, lineHeight: 1.45, display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <strong style={{ display: 'flex', gap: 8 }}><AlertTriangle size={18} style={{ flex: 'none' }} aria-hidden /> No se pudieron calcular los totales del turno</strong>
                    Sin ellos el corte no se puede cuadrar contra los pagos. Reintenta antes de cerrar.
                    <button type="button" className="pv-claro" onClick={() => cargarResumenTurno(turnoActual)}><RefreshCw size={17} aria-hidden /> Reintentar</button>
                    <button type="button" className="pv-claro" onClick={() => setForzarSinVerificar(v => !v)}>{forzarSinVerificar ? 'Cancelar cierre sin verificar' : 'Cerrar sin verificar totales'}</button>
                  </div>
                )}
                {contado}
                {resumenListo && totalContado > 0 && <Cuadre diferencia={diferenciaCorte} hay={hayDiferenciaCorte} />}
                {((resumenListo && hayDiferenciaCorte && totalContado > 0) || (!resumenListo && forzarSinVerificar)) && (
                  <Motivo
                    titulo={resumenListo ? '¿Por qué no cuadra? (obligatorio)' : 'Explica qué pasó (obligatorio)'}
                    ejemplo={resumenListo ? 'Explica el motivo de la diferencia…' : 'Ej: el resumen no cargó después de varios intentos…'}
                    valor={justificacion} onCambio={setJustificacion} falta={resumenListo && diferenciaCorte < 0}
                  />
                )}
                {avisoError}
                {resumenListo ? (
                  <button type="button" className="pv-btn pv-cobrar" onClick={() => registrarCorte()} disabled={guardando || totalContado === 0 || (hayDiferenciaCorte && !justificacion.trim())}>
                    {guardando ? 'Registrando…' : totalContado === 0 ? 'Cuenta el efectivo' : hayDiferenciaCorte && !justificacion.trim() ? 'Falta explicar la diferencia' : <><Lock size={19} aria-hidden /> Registrar corte</>}
                  </button>
                ) : (
                  <button type="button" className="pv-btn pv-cobrar" onClick={() => registrarCorte({ sinVerificar: true })} disabled={!forzarSinVerificar || guardando || totalContado === 0 || faltaMotivoCorte}>
                    {guardando ? 'Registrando…' : forzarSinVerificar ? 'Registrar corte sin verificar' : 'Registrar corte'}
                  </button>
                )}
                <button type="button" className="pv-claro" onClick={() => setPaso('turno')}>Cancelar</button>
              </section>
            </div>
          </div>
        )}

        {/* CORTE HECHO */}
        {paso === 'corte_hecho' && (
          <section className="pv-vidrio pv-caja" style={{ maxWidth: 480, margin: '24px auto 0' }}>
            <h2 style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 22, fontWeight: 800 }}>
              <span style={{ width: 36, height: 36, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#0b6e4f', color: '#fff' }}><Check size={21} strokeWidth={3} aria-hidden /></span>
              Corte registrado
            </h2>
            <div>
              <div className="pv-suave" style={{ fontSize: 14.5, fontWeight: 700 }}>Fondo que queda en caja</div>
              <div className="pv-total">{fmt(ultimoCorte?.total_contado)}</div>
            </div>
            <Renglon a="Transferencias del turno" b={fmt(ultimoCorte?.total_transferencia)} />
            <Renglon a="Terminal del turno" b={fmt(ultimoCorte?.total_terminal)} />
            <button type="button" className="pv-btn pv-cobrar" onClick={() => {
              setTurnoActual(null)
              setResumenTurno({ efectivo: 0, transferencia: 0, terminal: 0, totalRetiros: 0 })
              abrirNuevoTurno()
            }}>Abrir otro turno</button>
            <button type="button" className="pv-claro" onClick={() => router.push('/admin/inicio')}>Volver al menú</button>
          </section>
        )}

        </div>
      </div>
    </div>
  )
}
