// Render en el servidor (@napi-rs/canvas) de la imagen "tu domicilio quedó
// agendado". Usa las mismas fuentes que el estado de cuenta y el ticket.

import { createCanvas, loadImage } from '@napi-rs/canvas'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { registrarFuentes, FUENTE_SERVIDOR } from '@/lib/estadosCuenta/servidor'
import { dibujarDomicilioAgendado } from './dibujarDomicilioAgendado'

const RUTA_BANNER = path.join(process.cwd(), 'public', 'assets', 'aviso1-cerca-moto.jpg')
const RUTA_LOGO   = path.join(process.cwd(), 'public', 'assets', 'wordmark-v2.png')

const cache = {}
async function cargar(ruta) {
  if (cache[ruta] !== undefined) return cache[ruta]
  try {
    cache[ruta] = await loadImage(await readFile(ruta))
  } catch (e) {
    console.error('[domicilio-agendado] no se pudo cargar', ruta, e.message)
    cache[ruta] = null
  }
  return cache[ruta]
}

// Devuelve el PNG como Buffer.
export async function pngDomicilioAgendado(datos) {
  registrarFuentes()
  const [banner, logo] = await Promise.all([cargar(RUTA_BANNER), cargar(RUTA_LOGO)])
  const canvas = dibujarDomicilioAgendado(datos, {
    crearCanvas: (w, h) => createCanvas(w, h),
    fuente: FUENTE_SERVIDOR,
    banner,
    logo,
  })
  return canvas.encode('png')
}
