// El texto que acompaña a la imagen del estado de cuenta. Lo usan el envío y la
// vista previa del panel, para que se lea ahí exactamente lo que llega.
import { resumenParaEnvio } from './dibujar'
import { PLANTILLA_ESTADO_CUENTA, fmtFechaPlantilla } from '@/lib/whatsapp/plantillas'

// `libre`: el cliente escribió en las últimas 24 h y se puede mandar cualquier
// texto. Si no, WhatsApp solo deja mandar la plantilla aprobada, que siempre
// dice "liquidar este saldo", aunque ya esté pagado.
export function mensajeEstadoCuenta({ cliente, grupos }, libre) {
  const r = resumenParaEnvio(grupos)
  const [n, saldo, fechaEntrega, fechaLimite] = PLANTILLA_ESTADO_CUENTA.parametros({ nombre: cliente.nombre, ...r })
  const detalle = 'En la imagen adjunta puedes revisar el detalle de tus artículos y abonos aplicados.'
  if (libre && !grupos.length) {
    return [`Hola ${n}, te compartimos cómo va tu pedido con DENOG 📦`, 'Por ahora no tienes nada que pagar ni recoger.', '', 'En la imagen adjunta puedes ver el detalle de tus artículos.'].join('\n')
  }
  if (libre && r.saldo <= 0) {
    return [
      `Hola ${n}, tu pedido con DENOG ya está pagado ✅`,
      `Fecha de entrega: ${fechaEntrega}`,
      ...(r.faltaPorRecoger ? [r.fechaLimite ? `Tienes hasta el ${fmtFechaPlantilla(r.fechaLimite)} para recogerlo.` : 'Ya solo te falta recogerlo.'] : []),
      '', detalle,
    ].join('\n')
  }
  return [
    `Hola ${n}, te compartimos tu estado de cuenta actualizado con DENOG 📦`,
    `Saldo total a pagar: ${saldo}`,
    `Fecha de entrega: ${fechaEntrega}`,
    `Tienes hasta el ${fechaLimite} para recoger y liquidar este saldo.`,
    '', detalle,
  ].join('\n')
}
