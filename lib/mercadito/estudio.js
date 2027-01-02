// Fotos de estudio del Mercadito: el producto recortado, con su sombra, sobre un
// tono suave que sale de su propio color. Son archivos aparte (public/estudio);
// la foto original del catálogo no se toca.
//
// estudio.json: { id: [archivo de la foto original, tono, 1 si conviene tomarla
// otra vez: se usa, pero no en las portadas ni en las repisas] }. Si el equipo cambia
// la foto de un producto, el archivo ya no coincide y se enseña la foto nueva tal
// cual, hasta que se prepare otra vez.
import ESTUDIO from './estudio.json'
import { miniatura } from '../fotos/miniatura'

// `guardada`: renglones de un pedido ya hecho, que a veces no traen la foto.
export function fotoDe(id, url, guardada = false) {
  const e = ESTUDIO[id]
  if (!url && !(guardada && e)) return null
  if (e && (!url || url.endsWith(`/${e[0]}`))) return { src: `/estudio/${id}-${e[0].split('.')[0].slice(-6)}.webp`, tono: e[1], estudio: true, linda: !e[2] }
  return { src: miniatura(url, 640), original: url, estudio: false }
}
