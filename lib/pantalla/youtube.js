// El video de YouTube que corre abajo de la publicidad en la pantalla de la
// tienda. Se guarda el enlace tal cual lo copia la persona (Admin → Pantalla)
// y aquí se convierte en la dirección para incrustarlo.
//
// Acepta: youtube.com/watch?v=...&list=...  ·  youtube.com/playlist?list=...
//         youtu.be/...  ·  youtube.com/shorts/...  ·  youtube.com/live/...
// Arranca sin sonido (si no, el navegador no lo deja arrancar solo) y en bucle.

const ID_VIDEO = /^[A-Za-z0-9_-]{11}$/;
const ID_LISTA = /^[A-Za-z0-9_-]{10,64}$/;

// { video, lista } o null si el enlace no es de YouTube.
export function leerYoutube(enlace) {
  let u;
  try { u = new URL(String(enlace || '').trim()); } catch { return null; }
  const host = u.hostname.replace(/^(www|m|music)\./, '');
  let video = null;
  if (host === 'youtu.be') video = u.pathname.slice(1).split('/')[0];
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    const partes = u.pathname.split('/').filter(Boolean);
    if (partes[0] === 'watch') video = u.searchParams.get('v');
    else if (['shorts', 'live', 'embed'].includes(partes[0])) video = partes[1];
  } else return null;
  const lista = u.searchParams.get('list');
  const v = video && ID_VIDEO.test(video) ? video : null;
  const l = lista && ID_LISTA.test(lista) ? lista : null;
  return v || l ? { video: v, lista: l } : null;
}

// Siempre arranca sin sonido (si no, el navegador no lo deja arrancar solo).
// El sonido se prende después con unMute por postMessage (enablejsapi), sin
// recargar el video. Con controles: en el teléfono se puede tocar play y
// quitar el silencio desde el mismo video.
export function embedYoutube({ video, lista }, origen = '') {
  const p = new URLSearchParams({ autoplay: '1', mute: '1', controls: '1', playsinline: '1', rel: '0', modestbranding: '1', iv_load_policy: '3', loop: '1', enablejsapi: '1' });
  if (origen) p.set('origin', origen);
  if (lista) p.set('list', lista);
  else p.set('playlist', video); // un solo video se repite así
  // Los "Mix" de YouTube (listas que empiezan con RD) solo arrancan con su video.
  const ruta = video ? video : 'videoseries';
  return `https://www.youtube.com/embed/${ruta}?${p.toString()}`;
}
