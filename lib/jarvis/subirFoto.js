// Sube la foto con la que se comprueba una tarea y regresa su dirección pública.
export async function subirFoto(file) {
  const res = await fetch('/api/catalogo/subir-imagen', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tipo: file.type, carpeta: 'confirmaciones' }),
  }).then(r => r.json())
  if (!res.ok) throw new Error(res.mensaje || 'No se pudo preparar la subida')
  const fd = new FormData()
  fd.append('', file, file.name)
  const sube = await fetch(res.signedUrl, { method: 'PUT', body: fd })
  if (!sube.ok) throw new Error('No se pudo subir la foto')
  return res.publicUrl
}
