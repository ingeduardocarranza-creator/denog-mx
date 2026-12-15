import { createClient } from '@supabase/supabase-js'
import { NextResponse, after } from 'next/server'
import crypto from 'crypto'
import { clasificarMensaje } from '@/lib/whatsapp/clasificador'
import { a10Digitos } from '@/lib/whatsapp/telefono'
import { descargarYGuardarMedia, urlFirmada } from '@/lib/whatsapp/media'
import { esVendedorVentas } from '@/lib/whatsapp/ventasWhatsapp'
import { encolarMensajeVenta, enriquecerFila } from '@/lib/whatsapp/ventasBandeja'
import { NUMERO_GASTOS, esMensajeGasto, extraerGasto } from '@/lib/whatsapp/gastos'
import { esSolicitudProducto, registrarSolicitud, registrarRespuestaEco } from '@/lib/whatsapp/solicitudes'
import { registrarClienteSale } from '@/lib/whatsapp/enviarAvisosDomicilio'

// Enriquecer un mensaje (bajar el adjunto de Meta, subirlo a Storage,
// mirarlo con la IA) se lleva varios segundos. Con el tope default de 10 s la
// función se cortaba a media descarga en las ráfagas grandes y ese mensaje se
// perdía. El trabajo corre en after(), o sea DESPUÉS de contestarle a Meta.
export const maxDuration = 60

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
)

// Meta llama a esto UNA vez, al guardar la URL del webhook en el panel de
// desarrolladores, para confirmar que el endpoint es tuyo.
// La lista blanca se consulta en CADA mensaje entrante, y en una ráfaga es lo
// primero que corre antes de encolar. Como casi nunca cambia, se guarda en
// memoria unos minutos: así el encolado (que es lo que fija el orden dentro de
// un mismo segundo) empieza sin una ida a la base de por medio.
const CACHE_LISTA_MS = 5 * 60 * 1000
const cacheVendedor = new Map() // "origen:telefono" -> { valor, hasta }

async function esVendedorVentasCacheado(telefono10, origen = 'entrante') {
  if (!telefono10) return false
  const llave = `${origen}:${telefono10}`
  const guardado = cacheVendedor.get(llave)
  if (guardado && guardado.hasta > Date.now()) return guardado.valor
  const valor = await esVendedorVentas(supabase, telefono10, origen)
  cacheVendedor.set(llave, { valor, hasta: Date.now() + CACHE_LISTA_MS })
  return valor
}

export async function GET(req) {
  const { searchParams } = new URL(req.url)
  const modo = searchParams.get('hub.mode')
  const token = searchParams.get('hub.verify_token')
  const challenge = searchParams.get('hub.challenge')

  if (modo === 'subscribe' && token === process.env.WHATSAPP_VERIFY_TOKEN) {
    return new Response(challenge, { status: 200 })
  }
  return new Response('Verificación fallida', { status: 403 })
}

// ¿Viene firmado con NUESTRO App Secret? Ojo: no todo el tráfico legítimo lo
// está. En coexistencia hay dos suscripciones al mismo WABA — la nuestra y la
// del Tech Partner (Dualhook) — y cada una firma con el App Secret de su
// propia app. Los eventos que entrega la suscripción del partner
// (`history`, `smb_message_echoes`) NUNCA van a validar contra el nuestro,
// porque su secreto es a nivel de app y no se comparte.
// Por eso esto ya no es una puerta de entrada global: se usa por campo, según
// lo que esté en juego. Ver el ruteo en POST().
function firmaNuestra(req, cuerpoCrudo) {
  const secreto = process.env.WHATSAPP_APP_SECRET
  if (!secreto) return true // sin secreto configurado, no bloquea (para probar en desarrollo)
  const firma = req.headers.get('x-hub-signature-256') || ''
  const esperada = 'sha256=' + crypto.createHmac('sha256', secreto).update(cuerpoCrudo).digest('hex')
  try {
    return crypto.timingSafeEqual(Buffer.from(firma), Buffer.from(esperada))
  } catch {
    return false
  }
}

// Segunda barrera, la que aplica a TODO lo que entra: que el evento sea de
// nuestra cuenta y de nuestro número. No sustituye a la firma, pero descarta
// cualquier payload que no venga de la cuenta que nos interesa.
function identidadEsperada(payload) {
  const wabaEsperado = process.env.WHATSAPP_BUSINESS_ACCOUNT_ID
  const numeroEsperado = process.env.WHATSAPP_PHONE_NUMBER_ID
  if (!wabaEsperado || !numeroEsperado) return true // sin configurar, no bloquea

  const entradas = payload.entry || []
  if (!entradas.length) return false

  for (const entry of entradas) {
    if (entry.id !== wabaEsperado) return false
    for (const change of entry.changes || []) {
      const idNumero = change.value?.metadata?.phone_number_id
      // Algunos eventos de cuenta no traen metadata; sólo validamos si viene.
      if (idNumero && idNumero !== numeroEsperado) return false
    }
  }
  return true
}

export async function POST(req) {
  const cuerpoCrudo = await req.text()
  const firmadoPorNosotros = firmaNuestra(req, cuerpoCrudo)

  let payload
  try {
    payload = JSON.parse(cuerpoCrudo)
  } catch {
    // Respondemos 200 a todo lo que no vamos a procesar: cualquier respuesta
    // de error hace que Meta reintente el mismo evento en bucle.
    return NextResponse.json({ ok: true, ignorado: 'json-invalido' })
  }

  if (!identidadEsperada(payload)) {
    console.warn('[webhook whatsapp] evento de otra cuenta o número, ignorado', {
      cuentaId: payload.entry?.[0]?.id || null,
      phoneNumberId: payload.entry?.[0]?.changes?.[0]?.value?.metadata?.phone_number_id || null,
    })
    return NextResponse.json({ ok: true, ignorado: 'identidad' })
  }

  try {
    for (const entry of payload.entry || []) {
      for (const change of entry.changes || []) {
        const campo = change.field
        const valor = change.value || {}

        // Sincronización de historial de la coexistencia: Meta manda meses de
        // conversaciones viejas en muchos trozos, firmadas por el partner.
        // No las usamos. Descartar en silencio y responder 200 para que Meta
        // deje de reintentarlas.
        if (campo === 'history') continue


        // Mensajes entrantes de clientes: es lo único que crea pendientes
        // (incluidos comprobantes de pago), así que aquí SÍ exigimos que el
        // evento venga firmado con nuestro App Secret. Sin eso, cualquiera que
        // conociera la URL podría inyectar comprobantes falsos.
        //
        // Excepción: los números de la lista blanca de ventas (reenvíos desde
        // el personal de Eduardo). En la prueba real del 30/ago varios de
        // estos mensajes llegaron SIN validar contra nuestro App Secret —
        // mismo patrón que el campo `history` (ver
        // claude/whatsapp-webhook-b8-resuelto.md): en coexistencia no todo el
        // tráfico legítimo se firma con el nuestro. Si se exigiera firma aquí
        // también para estos números, esos mensajes se perdían en silencio —
        // eso explicaba por qué a veces "no leía" el precio de la foto: el
        // mensaje ni siquiera llegaba a procesarMensajeEntrante. Se acepta
        // igual porque (a) identidadEsperada() ya confirmó que el evento es
        // de nuestra cuenta/número, y (b) esto solo crea un borrador en "Por
        // aprobar" — nunca una venta real sin revisión humana.
        if (campo === 'messages') {
          for (const msg of valor.messages || []) {
            const diezRemitente = a10Digitos(msg.from)
            const esVentaWhitelist = await esVendedorVentasCacheado(diezRemitente)

            if (!firmadoPorNosotros && !esVentaWhitelist) {
              console.error('[webhook whatsapp] evento "messages" sin firma válida, descartado', {
                idMensaje: msg.id,
              })
              continue
            }

            if (!firmadoPorNosotros && esVentaWhitelist) {
              console.warn('[webhook whatsapp] mensaje de venta sin firma válida, aceptado por lista blanca', {
                idMensaje: msg.id,
                remitente: diezRemitente,
              })
            }

            // Botón "Ya salgo" del aviso ¡Llegamos!: solo se anota en el domicilio
            // (el panel de Domicilios lo muestra con sonido).
            if (msg.type === 'button' && /ya salgo/i.test(msg.button?.text || msg.button?.payload || '')) {
              try { await registrarClienteSale(supabase, diezRemitente) }
              catch (err) { console.error('[webhook whatsapp] ya salgo:', err.message) }
              continue
            }

            await procesarMensajeEntrante(msg, valor)
          }
          continue
        }

        // Ecos: todo lo que sale del celular de Denog. Llegan por la
        // suscripción del partner (campo `smb_message_echoes`), firmados con SU
        // secreto, así que no se pueden validar con el nuestro; se aceptan
        // apoyados en identidadEsperada() de arriba.
        //
        // Solo interesan los que van a un destino de bitácora (lista blanca
        // con origen 'eco'): ésos son registros de venta y se encolan igual que
        // un reenvío, para terminar en "Por aprobar" — nunca en una venta real
        // sin revisión humana. El resto son el equipo contestándole a clientes
        // y se ignoran: lo único que hacíamos con ellos era alimentar
        // `conversaciones_whatsapp`, que existía para el barrido de "sin
        // responder" — sección eliminada el 1 sep 2026.
        if (campo === 'smb_message_echoes' || campo === 'message_echoes') {
          const ecos = valor.message_echoes || []
          for (const eco of ecos) {
            // Ventas capturadas desde el PROPIO celular de Denog. Si Denog le
            // escribe a un destino autorizado como bitácora (hoy: su propio
            // chat "Mensajéate a ti mismo"), ese mensaje es un registro de
            // venta y sigue exactamente el mismo camino que un reenvío: se
            // encola crudo y el trabajo pesado va a after(). Ver
            // claude/whatsapp-ecos-smb-hallazgo.md.
            //
            // El eco trae los mismos campos que un mensaje entrante (id,
            // timestamp, type, image/text, context), así que se le puede pasar
            // tal cual al encolado.
            const destinoEco = a10Digitos(eco.to)
            if (!(await esVendedorVentasCacheado(destinoEco, 'eco'))) {
              // El equipo contestándole a un cliente: si es el sticker de
              // "Disponible" o un "ya no hay", se anota en su solicitud
              // (lib/whatsapp/solicitudes.js). No cambia nada más.
              after(() => registrarRespuestaEco(supabase, eco, destinoEco))
              continue
            }
            const fila = await encolarMensajeVenta(supabase, eco, destinoEco)
            if (fila) after(() => enriquecerFila(supabase, fila))
          }
          continue
        }

        // Nada lo reclamó. Antes esto se caía en silencio y por eso no se supo
        // durante semanas que los ecos sí llegaban; ahora al menos queda
        // registrado qué entró.
        console.log('[webhook whatsapp] campo sin manejar', {
          campo,
          claves: Object.keys(valor),
        })
      }
    }
  } catch (err) {
    console.error('[webhook whatsapp] error procesando payload:', err)
    // Respondemos 200 aunque algo haya fallado adentro: si Meta ve un error
    // reintenta el mismo webhook varias veces y puede duplicar trabajo.
  }

  return NextResponse.json({ ok: true })
}

async function procesarMensajeEntrante(msg, valor) {
  const telefono = msg.from // wa_id del cliente, ej. "5216625486432"
  const diezEmisor = a10Digitos(telefono)

  // ─── Ventas por WhatsApp: encolar primero, procesar después ──────────────
  // Va ANTES que todo lo demás a propósito. En una ráfaga de ~100 reenvíos, el
  // orden en que se guardan los mensajes es lo único que después permite saber
  // qué texto va con qué foto (el timestamp de WhatsApp solo tiene precisión
  // de un segundo). Cualquier consulta o descarga que se hiciera antes del
  // encolado abre la puerta a que dos mensajes del mismo segundo se guarden
  // al revés.
  //
  // El trabajo pesado (bajar el adjunto, mirarlo con la IA) se manda a
  // after(): Meta recibe su 200 de inmediato y deja de reintentar, y el
  // enriquecimiento sigue corriendo. Ese trabajo solo toca SU PROPIA fila de
  // la bandeja, así que puede correr en paralelo sin pisar a nadie. Quién va
  // con quién lo decide el armado, en orden y con candado
  // (lib/whatsapp/ventasBandeja.js).
  if (await esVendedorVentasCacheado(diezEmisor)) {
    const fila = await encolarMensajeVenta(supabase, msg, diezEmisor)
    if (!fila) return // copia repetida de Meta, o un tipo que no es parte de una venta
    after(() => enriquecerFila(supabase, fila))
    return
  }

  const contacto = (valor.contacts || []).find(c => c.wa_id === telefono)
  const nombre = contacto?.profile?.name || null

  // Ventana de servicio de 24h: de aquí en adelante SÍ es un cliente real
  // escribiéndonos (no un reenvío de ventas). Se guarda para saber, cuando
  // se le mande un ticket o estado de cuenta, si se puede mandar la imagen
  // libre o hay que usar la plantilla aprobada. No bloquea el resto del
  // procesamiento si falla.
  if (diezEmisor) {
    after(() => supabase
      .from('whatsapp_ventana')
      .upsert({ telefono: diezEmisor, nombre, ultimo_mensaje_en: new Date().toISOString() })
      .then(({ error }) => { if (error) console.error('[webhook whatsapp] no se pudo guardar la ventana:', error.message) })
    )
  }

  // OJO: cuando el cliente manda una foto CON texto en el mismo mensaje,
  // WhatsApp no pone ese texto en `text.body` sino en el `caption` del
  // adjunto. Sin esto, un "¿me consigues este artículo?" escrito junto a la
  // foto llegaba como null y el clasificador solo veía una imagen suelta.
  const texto = msg.text?.body
    || msg.image?.caption
    || msg.video?.caption
    || msg.document?.caption
    || msg.button?.text
    || msg.interactive?.button_reply?.title
    || null

  let pathImagen = null
  let urlParaClasificar = null
  let pathDocumento = null
  let urlDocumentoParaClasificar = null

  if (msg.type === 'image' && msg.image?.id) {
    try {
      pathImagen = await descargarYGuardarMedia(msg.image.id, supabase, 'comprobantes')
      urlParaClasificar = await urlFirmada(supabase, pathImagen, 300)
    } catch (err) {
      console.error('[webhook whatsapp] no se pudo descargar la imagen:', err?.message)
    }
  } else if (msg.type === 'document' && msg.document?.id) {
    // Muchos bancos mandan el comprobante como PDF adjunto (documento), no
    // como foto — WhatsApp lo entrega con type "document", no "image". Se
    // descarga igual que una imagen; si es PDF se manda al clasificador como
    // bloque "document" (ver clasificador.js). Si es otro tipo de archivo
    // (docx, xlsx, etc.) se guarda pero no se puede leer visualmente — solo
    // cuenta el texto/caption que traiga el mensaje.
    try {
      pathDocumento = await descargarYGuardarMedia(msg.document.id, supabase)
      if ((msg.document.mime_type || '').startsWith('application/pdf')) {
        urlDocumentoParaClasificar = await urlFirmada(supabase, pathDocumento, 300)
      } else {
        console.warn('[webhook whatsapp] documento no-PDF recibido, no se puede clasificar visualmente', {
          mimeType: msg.document.mime_type,
          nombre: msg.document.filename,
        })
      }
    } catch (err) {
      console.error('[webhook whatsapp] no se pudo descargar el documento:', err?.message)
    }
  }

  // "Lo que te piden": la foto de un producto publicado (con su texto y
  // precio) se anota aparte para Tendencias. No interrumpe nada: el mensaje
  // sigue su camino normal (comprobantes, etc.).
  if (diezEmisor !== NUMERO_GASTOS && esSolicitudProducto(msg)) {
    after(() => registrarSolicitud(supabase, { msg, telefono10: diezEmisor, nombre, imagenPath: pathImagen }))
  }

  // Gastos del negocio (Fase 7): solo el número de Eduardo, y solo si él
  // mismo escribe la palabra "gasto" — ver lib/whatsapp/gastos.js. Nace
  // pendiente; se aprueba a mano en /admin/gastos.
  if (diezEmisor === NUMERO_GASTOS && esMensajeGasto(texto)) {
    const datosGasto = await extraerGasto({ texto, imagenUrl: urlParaClasificar })
    await supabase.from('gastos').insert({
      monto: datosGasto.monto,
      moneda: datosGasto.moneda,
      // monto_mxn solo se puede calcular cuando la moneda es MXN (no hay
      // nada que convertir). Si es USD hace falta el tipo de cambio del
      // día, que Eduardo pone a mano al aprobar — ahí se calcula.
      monto_mxn: datosGasto.moneda === 'MXN' ? datosGasto.monto : null,
      categoria: datosGasto.categoria,
      descripcion: datosGasto.descripcion,
      imagen_url: pathImagen || pathDocumento,
      telefono_whatsapp: telefono,
      mensaje_wa_id: msg.id,
    })
    return
  }

  if (!texto && !urlParaClasificar && !urlDocumentoParaClasificar) return // audio, sticker, ubicación, etc. — nada que clasificar por ahora

  const esReenviada = !!(msg.context?.forwarded || msg.context?.frequently_forwarded)
  const resultado = await clasificarMensaje({
    texto,
    imagenUrl: urlParaClasificar,
    documentoUrl: urlDocumentoParaClasificar,
    esReenviada,
  })

  // Temporal: deja ver en los logs qué recibió realmente la IA y qué decidió,
  // sin tener que adivinar. Quitar cuando la clasificación esté afinada.
  console.log('[clasificador] entrada/salida', {
    tipoMensaje: msg.type,
    texto: texto ? texto.slice(0, 120) : null,
    traeImagen: !!urlParaClasificar,
    traeDocumento: !!urlDocumentoParaClasificar,
    imagenFalló: msg.type === 'image' && !urlParaClasificar,
    documentoFalló: msg.type === 'document' && !!msg.document?.id && !pathDocumento,
    esReenviada,
    decision: resultado?.tipo || 'ninguna',
    resumen: resultado?.resumen || null,
  })

  if (!resultado) return

  let cliente_id = null
  const diez = a10Digitos(telefono)
  if (diez) {
    const { data: cliente } = await supabase.from('clientes').select('id').eq('telefono', diez).maybeSingle()
    cliente_id = cliente?.id || null
  }

  // Si mensaje_wa_id ya existe (Meta reenvió el mismo webhook, pasa
  // seguido), el índice único de pendientes rechaza el insert calladamente
  // y no hace falta manejar el error aquí.
  await supabase.from('pendientes').insert({
    tipo: resultado.tipo,
    telefono_whatsapp: telefono,
    nombre_whatsapp: nombre,
    resumen: resultado.resumen,
    detalle: resultado.detalle,
    monto: resultado.monto,
    // La columna se llama imagen_url por el caso original, pero guarda la
    // ruta de cualquier adjunto — foto o PDF del comprobante.
    imagen_url: pathImagen || pathDocumento,
    mensaje_wa_id: msg.id,
    cliente_id,
  })
}

