// Llamadas del Catálogo a su API: regresan los datos o truenan con el mensaje.
export async function api(metodo, cuerpo, ruta = '', extra) {
  const res = await fetch(`/api/admin/catalogo${ruta}`, {
    method: metodo,
    ...(cuerpo ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) } : {}),
    ...extra,
  });
  const datos = await res.json().catch(() => null);
  if (!datos?.ok) throw new Error(datos?.mensaje || 'No hubo conexión con el servidor');
  return datos;
}

// Las fotos que faltan para completar 3, buscadas con el código. Regresa solo
// las nuevas: la portada y las que ya tiene no se tocan.
export const esCodigoReal = (t) => /^\d{7,14}$/.test(String(t || '').trim());
export async function masFotos({ codigo, nombre, tiene }) {
  if (!esCodigoReal(codigo) || tiene.length >= 3) return [];
  return (await api('POST', { codigo: String(codigo).trim(), nombre, tiene }, '/fotos')).fotos;
}

const MB = 1024 * 1024;

// Las fotos del celular pesan mucho: se bajan a 1600 px antes de subir. Si el
// navegador no puede leer el archivo, se sube como viene.
async function aligerar(file) {
  if (file.type === 'image/gif' || (file.size < MB && file.type === 'image/jpeg')) return file;
  try {
    const img = await createImageBitmap(file);
    const e = Math.min(1, 1600 / Math.max(img.width, img.height));
    const lienzo = document.createElement('canvas');
    lienzo.width = Math.round(img.width * e);
    lienzo.height = Math.round(img.height * e);
    const ctx = lienzo.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, lienzo.width, lienzo.height);
    ctx.drawImage(img, 0, 0, lienzo.width, lienzo.height);
    const blob = await new Promise((ok) => lienzo.toBlob(ok, 'image/jpeg', 0.88));
    return blob ? new File([blob], 'foto.jpg', { type: 'image/jpeg' }) : file;
  } catch {
    return file;
  }
}

// El archivo va directo del navegador a Supabase Storage, con una dirección
// firmada: así no choca con el límite de tamaño de las funciones de Vercel.
export async function subirArchivo(archivo, carpeta) {
  const video = carpeta === 'videos';
  if (video && !['video/mp4', 'video/webm'].includes(archivo.type)) throw new Error('El video debe ser MP4 o WEBM. Si es de iPhone, expórtalo como MP4 (CapCut o Fotos lo hacen).');
  if (video && archivo.size > 50 * MB) throw new Error('El video pesa más de 50 MB. Usa uno más corto (10 a 20 segundos).');
  const file = video ? archivo : await aligerar(archivo);
  if (!video && file.size > 15 * MB) throw new Error('La foto pesa más de 15 MB. Usa una más ligera.');
  const r = await fetch('/api/catalogo/subir-imagen', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tipo: file.type, carpeta }),
  }).then((x) => x.json()).catch(() => null);
  if (!r?.ok) throw new Error(r?.mensaje || 'No se pudo preparar la subida.');
  const fd = new FormData();
  fd.append('', file, file.name);
  const s = await fetch(r.signedUrl, { method: 'PUT', body: fd });
  if (!s.ok) throw new Error('No se pudo subir el archivo.');
  return r.publicUrl;
}
